import { postedInvoice } from "./valuation";
import { draftRecord, restoreDraft } from "./posting";
import type { FirebaseApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  writeBatch,
  serverTimestamp,
  runTransaction,
} from "firebase/firestore";
import type { Row } from "./model";
import { check, entries, financial } from "./books";

import { getFunctions, httpsCallable } from "firebase/functions";
export const demoWrites = process.env.NEXT_PUBLIC_SPARK_DEMO === "1";
export async function trusted(app: FirebaseApp, data: object) {
  return (
    await httpsCallable<object, string>(getFunctions(app), "booksWrite")(data)
  ).data;
}
function context(app: FirebaseApp) {
  const user = getAuth(app).currentUser;
  check(user, "Sign in again");
  return { db: getFirestore(app), uid: user.uid, email: user.email || "" };
}
export async function createCompany(
  app: FirebaseApp,
  name: string,
  owner?: string,
) {
  const { db, uid, email } = context(app);
  if (!demoWrites)
    return trusted(app, { action: "create", name, owner: owner || "" });
  const ref = owner
    ? doc(db, "companies", "first-" + uid)
    : doc(collection(db, "companies"));
  const mirror = doc(db, "users", uid, "companies", ref.id);
  if (owner && (await getDoc(mirror)).exists()) return ref.id;
  const batch = writeBatch(db),
    created = String(Date.now());
  name = name.trim() || "My company";
  batch.set(ref, { name, owner: uid, started: serverTimestamp() });
  const membership = { name, role: "Owner" };
  batch.set(doc(ref, "members", uid), membership);
  batch.set(mirror, membership);
  if (owner)
    batch.set(doc(db, "users", uid), {
      Type: "Personal profile",
      id: "personal",
      Name: owner,
      Email: email,
      created,
      version: "1",
    });
  batch.set(doc(ref, "records", "company"), {
    Type: "Company profile",
    Name: name,
    Email: email,
    id: "company",
    created,
    version: "1",
  });
  batch.set(doc(collection(ref, "audit")), {
    actor: uid,
    action: "Created company",
    record: name,
    created,
  });
  await batch.commit();
  return ref.id;
}
export async function changeMember(
  app: FirebaseApp,
  id: string,
  target: string,
  role: string,
) {
  const { db, uid } = context(app);
  check(
    target !== uid && /^[a-zA-Z0-9_-]{20,128}$/.test(target),
    "Enter another Folio account ID",
  );
  if (!demoWrites) {
    await trusted(app, { action: "member", id, target, access: role });
    return;
  }
  const ref = doc(db, "companies", id),
    batch = writeBatch(db);
  const name = (await getDoc(ref)).data()?.name;
  for (const path of [
    doc(ref, "members", target),
    doc(db, "users", target, "companies", id),
  ]) {
    if (role === "Remove") batch.delete(path);
    else batch.set(path, { role, name });
  }
  batch.set(doc(collection(ref, "audit")), {
    actor: uid,
    action: role,
    record: target,
    created: String(Date.now()),
  });
  await batch.commit();
}
export async function persist(
  app: FirebaseApp,
  id: string,
  r: Row,
  rows: Row[],
  remove: boolean,
  revision: string,
  template?: string,
) {
  const { db, uid } = context(app),
    ref = doc(db, "companies", id);
  const personal = r.Type === "Personal profile";
  check(personal || demoWrites, "Use trusted posting");
  const draft = r.Type === "Invoices";
  const stored = draft ? draftRecord(r) : r;
  const target = personal
    ? doc(db, "users", uid)
    : doc(ref, "records", stored.id);
  const marker = doc(ref, "records", "_revision"),
    audit = doc(collection(ref, "audit"));
  await runTransaction(db, async (tx) => {
    const previous = (await tx.get(target)).data();
    check(
      previous?.version === rows.find((x) => x.id === r.id)?.version,
      "Record changed. Reload before saving.",
    );
    if (personal) {
      tx.set(target, r);
      return;
    }
    // A single records snapshot includes this marker and all balances used in validation.
    check(
      ((await tx.get(marker)).data()?.token || "") === revision,
      "Books changed. Review and retry.",
    );
    // First dispatch creates the immutable invoice and journal in the same commit as its receipt.
    const source = r.Dispatched
      ? (await tx.get(doc(ref, "records", "draft-" + r.Dispatched))).data()
      : undefined;
    if (source) {
      const invoice = postedInvoice(restoreDraft(source as Row), rows);
      const lines = entries(invoice);
      tx.set(doc(ref, "records", invoice.id), invoice);
      tx.set(doc(ref, "journal", invoice.id), {
        lines,
        Date: invoice.Date,
        Type: "Invoices",
      });
    }
    tx.set(marker, { token: audit.id });
    if (remove) tx.delete(target);
    else tx.set(target, stored);
    const lines = draft ? [] : entries(r);
    if (lines.length && financial.includes(r.Type))
      tx.set(doc(ref, "journal", r.id), { lines, Date: r.Date, Type: r.Type });
    if (template) {
      const source = rows.find(
        (x) => x.id === template && x.Type === "Recurring Invoices",
      );
      check(source, "Missing recurring invoice");
      tx.update(doc(ref, "records", template), {
        Run: String(Number(source.Run || 0) + 1),
        version: String(Number(source.version) + 1),
      });
    }
    tx.set(audit, {
      actor: uid,
      record: r.Number || r.Name || r.id,
      action:
        (remove
          ? "Deleted "
          : r.Replaces
            ? "Revised draft "
            : previous
              ? "Updated "
              : "Created ") + r.Type,
      created: String(Date.now()),
    });
  });
}
