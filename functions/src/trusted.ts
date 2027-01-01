import { postedInvoice } from "../../app/valuation";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { currentRecords } from "../../app/coverage";
import { check, entries, occurrence } from "../../app/books";
import { setupCheck } from "../../app/india";
import { Row } from "../../app/model";
import { plan, validate, reviseDraft } from "../../app/policy";
import {
  draftRecord,
  checkPosting,
  numbering,
  isPosted,
} from "../../app/posting";

initializeApp();
const db = getFirestore();
export const booksWrite = onCall(async ({ auth, data }) => {
  if (!auth) throw new HttpsError("unauthenticated", "Sign in again");
  const uid = auth.uid,
    created = String(Date.now()),
    { action, id, owner, name } = data;
  const companies = db.collection("companies");
  if (
    action !== "create" &&
    (typeof id !== "string" || !/^[\w-]{1,150}$/.test(id))
  )
    throw new HttpsError("invalid-argument", "Invalid company");
  const org =
    action === "create"
      ? owner
        ? companies.doc("first-" + uid)
        : companies.doc()
      : companies.doc(id);
  const records = org.collection("records"),
    members = org.collection("members"),
    audit = org.collection("audit").doc();
  const user = db.collection("users").doc(uid);
  try {
    return await db.runTransaction(async (tx) => {
      const log = (action: string, record: string) =>
        tx.create(audit, { actor: uid, action, record, created });
      const company = (await tx.get(org)).data();
      if (action === "create") {
        if (company) {
          check(company.owner === uid, "Permission denied");
          return org.id;
        }
        check(
          typeof name === "string" && name.trim() && name.length <= 2000,
          "Invalid name",
        );
        const link = { name, role: "Owner" },
          Email = auth.token.email || "";
        tx.create(org, {
          owner: uid,
          name,
          started: FieldValue.serverTimestamp(),
        });
        tx.create(members.doc(uid), link);
        tx.create(user.collection("companies").doc(org.id), link);
        if (owner)
          tx.set(
            user,
            validate(
              { Type: "Personal profile", id: "personal", Name: owner, Email },
              [],
              "Owner",
            ),
          );
        tx.create(records.doc("company"), {
          Type: "Company profile",
          Name: name,
          Email,
          id: "company",
          created,
          version: "1",
        });
        log("Created company", name);
        return org.id;
      }
      const role = (await tx.get(members.doc(uid))).get("role");
      check(
        company && ["Owner", "Accountant"].includes(role),
        "Permission denied",
      );
      const limits = plan({
        ...company,
        trial: String(company.started.toMillis() + 14 * 86400000),
      });
      if (action === "member") {
        const { target, access } = data;
        check(
          company.owner === uid &&
            role === "Owner" &&
            typeof target === "string" &&
            /^[\w-]{20,128}$/.test(target) &&
            target !== uid &&
            ["Accountant", "Viewer", "Remove"].includes(access),
          "Invalid membership",
        );
        const other = db.collection("users").doc(target);
        const team = await tx.get(members);
        if (access !== "Remove") {
          check((await tx.get(other)).exists, "Unknown user");
          check(
            team.docs.some((x) => x.id === target) || team.size < limits.seats,
            "Seat limit reached",
          );
        }
        for (const path of [
          members.doc(target),
          other.collection("companies").doc(id),
        ])
          if (access === "Remove") tx.delete(path);
          else tx.set(path, { role: access, name: company.name });
        log(access, target);
        return true;
      }
      check(action === "save", "Unknown action");
      const raw = (await tx.get(records)).docs.map(
        (d) => ({ ...d.data(), id: d.id }) as Row,
      );
      check(
        (raw.find((x) => x.id === "_revision")?.token || "") === data.revision,
        "Books changed. Review and retry.",
      );
      const rows = currentRecords(raw);
      let input: Row = data.input;
      const remove = data.remove === true;
      check(
        typeof input.Type === "string" &&
          input.Type !== "Personal profile" &&
          typeof input.id === "string" &&
          !/^(personal$|_revision$|draft-)/.test(input.id) &&
          (input.id === "company") === (input.Type === "Company profile"),
        "Invalid record",
      );
      setupCheck(rows, input.Type);
      checkPosting(input, rows);
      const old = rows.find((x) => x.id === input.id);
      if (input.template) {
        const template = rows.find(
          (x) => x.Type === "Recurring Invoices" && x.id === input.template,
        );
        check(template && !remove && !old, "Invalid template");
        const next = occurrence(
          template,
          new Date().toISOString().slice(0, 10),
        );
        check(next && next.id === input.id, "Invalid occurrence");
        input = { ...next, Number: numbering(next.Date, rows) };
        tx.update(records.doc(template.id), {
          Run: String(+template.Run + 1),
          version: String(+template.version + 1),
        });
      }
      const revision = old && input.Type === "Invoices" && !remove;
      let r = revision
        ? reviseDraft(input, rows, role, records.doc().id)
        : validate(input, rows, role, remove);
      check(
        !raw.some((x) => x.id === r.id || x.DraftId === r.id) ||
          (old && !revision),
        "Duplicate identifier",
      );
      if (r.Type === "Invoices" && !revision) {
        const month = new Date().toISOString().slice(0, 7);
        check(
          rows.filter(
            (x) =>
              x.Type === "Invoices" &&
              new Date(+x.created).toISOString().startsWith(month),
          ).length < limits.invoices,
          "Monthly invoice limit reached",
        );
      }
      if (r.Disposition === "Deleted") {
        const inv = rows.find((x) => x.id === r.Reversal);
        check(inv && !isPosted(inv, rows), "Cannot delete posted invoice");
        r = {
          Type: "Documents",
          id: r.id,
          Name: "Deleted draft " + inv.Number,
          Date: r.Date,
          Reason: r.Reason,
          Disposition: "Deleted",
          Reversal: inv.id,
          version: "1",
          created,
        };
      }
      const post = (row: Row) => {
        const lines = entries(row);
        if (lines.length)
          tx.create(org.collection("journal").doc(row.id), {
            lines,
            Date: row.Date,
            Type: row.Type,
          });
      };
      if (r.Dispatched) {
        const invoice = rows.find(
          (x) => x.id === r.Dispatched && x.Type === "Invoices",
        );
        check(
          invoice && raw.some((x) => x.DraftId === invoice.id),
          "Missing draft",
        );
        const posted = postedInvoice(invoice, rows);
        tx.create(records.doc(invoice.id), posted);
        post(posted);
      }
      const stored = r.Type === "Invoices" ? draftRecord(r) : r;
      const target = records.doc(stored.id);
      if (remove) tx.delete(target);
      else {
        tx.set(target, stored);
        if (r.Type !== "Invoices" && (!old || !entries(old).length)) post(r);
      }
      tx.set(records.doc("_revision"), { token: audit.id });
      log(
        (remove
          ? "Deleted "
          : revision
            ? "Revised "
            : old
              ? "Updated "
              : "Created ") + r.Type,
        r.id,
      );
      return true;
    });
  } catch (e) {
    throw new HttpsError(
      "failed-precondition",
      e instanceof Error ? e.message : "Posting failed",
    );
  }
});
