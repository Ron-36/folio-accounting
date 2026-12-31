import { currentRecords, requireCoverage } from "../../app/coverage";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { onCall, onRequest, HttpsError } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret } from "firebase-functions/params";
import { createHmac, timingSafeEqual } from "node:crypto";
import { check, entries, occurrence, outstanding } from "../../app/books";
import { Row } from "../../app/model";
import { setupCheck } from "../../app/india";
import { validate, plan } from "../../app/policy";
import { invoice } from "../../app/invoice";
initializeApp();
const db = getFirestore(),
  companies = db.collection("companies"),
  day = 86400000;
const mail = defineSecret("RESEND_API_KEY"),
  key = defineSecret("RAZORPAY_KEY_SECRET"),
  hook = defineSecret("RAZORPAY_WEBHOOK_SECRET");
function ref(id: string) {
  check(typeof id === "string" && /^[\w-]{1,80}$/.test(id), "Invalid company");
  return companies.doc(id);
}
function audit(actor: string, action: string, record = "") {
  return { actor, action, record, created: Date.now() };
}
const membership = (uid: string, id: string) =>
  db.collection("users").doc(uid).collection("companies").doc(id);
export const workspace = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Sign in");
  const uid = req.auth.uid,
    { id, action, email, role, name, row } = req.data;
  try {
    if (action === "create" || action === "onboard") {
      check(
        typeof name === "string" && name.trim() && name.length <= 100,
        "Enter company name",
      );
      const org = companies.doc(),
        batch = db.batch(),
        owner = { role: "Owner", email: req.auth.token.email || "", name };
      if (action === "onboard") {
        const marker = db.collection("registrations").doc(uid);
        const prior = await marker.get();
        if (prior.exists) return prior.get("company");
        const email = req.auth.token.email;
        check(
          typeof req.data.owner === "string" &&
            req.data.owner.trim() &&
            req.data.owner.length <= 100 &&
            email,
          "Your name and email are required",
        );
        batch.create(marker, { company: org.id });
        batch.create(
          db.collection("users").doc(uid),
          validate(
            {
              Type: "Personal profile",
              id: "personal",
              Name: req.data.owner,
              Email: email,
            },
            [],
            "Owner",
          ),
        );
        batch.create(
          org.collection("records").doc("company"),
          validate(
            {
              Type: "Company profile",
              id: "company",
              Name: name,
              Email: email,
            },
            [],
            "Owner",
          ),
        );
      }
      batch.create(org, { name, trial: Date.now() + 14 * day });
      batch.create(org.collection("members").doc(uid), owner);
      batch.create(membership(uid, org.id), owner);
      batch.create(
        org.collection("audit").doc(),
        audit(uid, "Created company"),
      );
      await batch.commit();
      return org.id;
    }
    const org = ref(id);
    if (action === "member") {
      check(
        (await org.collection("members").doc(uid).get()).get("role") ===
          "Owner",
        "Owner required",
      );
      check(["Accountant", "Viewer", "Remove"].includes(role), "Invalid role");
      const target = await getAuth().getUserByEmail(email);
      check(
        target.emailVerified && target.uid !== uid,
        "Use a verified team account",
      );
      await db.runTransaction(async (tx) => {
        const data = (await tx.get(org)).data() as Row,
          members = await tx.get(org.collection("members")),
          member = org.collection("members").doc(target.uid),
          link = membership(target.uid, id);
        check(
          members.docs.find((d) => d.id === uid)?.get("role") === "Owner",
          "Owner required",
        );
        const prior = members.docs.find((d) => d.id === target.uid);
        check(prior?.get("role") !== "Owner", "Cannot change owner");
        if (role === "Remove") {
          tx.delete(member);
          tx.delete(link);
        } else {
          check(prior || members.size < plan(data).seats, "Seat limit reached");
          const record = { role, email: target.email, name: data.name };
          tx.set(member, record);
          tx.set(link, record);
        }
        tx.create(org.collection("audit").doc(), audit(uid, role, target.uid));
      });
      return null;
    }
    check(action === "save" || action === "remove", "Invalid action");
    await write(id, uid, row, action === "remove");
    return null;
  } catch (e) {
    throw new HttpsError(
      "failed-precondition",
      e instanceof Error ? e.message : "Invalid request",
    );
  }
});
async function write(
  id: string,
  uid: string,
  input: Row,
  remove: boolean,
  today?: string,
) {
  const org = ref(id),
    records = org.collection("records");
  await db.runTransaction(async (tx) => {
    const data = (await tx.get(org)).data() as Row;
    const role = today
      ? "Accountant"
      : (await tx.get(org.collection("members").doc(uid))).get("role");
    check(role, "Membership required");
    if (!today && input.Type === "Personal profile") {
      const profile = db.collection("users").doc(uid),
        old = await tx.get(profile);
      const r = validate(
        { ...input, id: "personal" },
        old.exists ? [old.data() as Row] : [],
        role,
        remove,
      );
      tx.set(profile, r);
      return;
    }
    const rows = (await tx.get(records)).docs.map((d) => d.data() as Row);
    let candidate = input;
    if (today) {
      const template = rows.find(
        (x) => x.id === input.id && x.Type === "Recurring Invoices",
      );
      if (!template) return;
      const next = occurrence(template, today);
      if (!next) return;
      candidate = next;
      tx.update(records.doc(template.id), {
        Run: String(Number(template.Run || 0) + 1),
        version: String(+template.version + 1),
      });
    }
    if (candidate.Type === "Company profile")
      candidate = { ...candidate, id: "company" };
    setupCheck(rows, candidate.Type);
    const r = validate(candidate, rows, role, remove);
    if (r.Type === "Invoices") {
      const period = new Date().toISOString().slice(0, 7);
      check(
        rows.filter(
          (x) =>
            x.Type === "Invoices" &&
            new Date(+x.created).toISOString().startsWith(period),
        ).length < plan(data).invoices,
        "Monthly invoice limit reached",
      );
    }
    const target = records.doc(r.id);
    if (remove) tx.delete(target);
    else tx.set(target, r);
    const lines = entries(r);
    if (lines.length) tx.create(org.collection("journal").doc(r.id), { lines });
    tx.create(
      org.collection("audit").doc(),
      audit(
        uid,
        (remove ? "Deleted " : r.version === "1" ? "Created " : "Updated ") +
          r.Type,
        r.id,
      ),
    );
  });
}
async function deliver(
  id: string,
  actor: string,
  record: string,
  reminder = false,
  token = "",
) {
  const org = ref(id);
  const rows = currentRecords(
    (await org.collection("records").get()).docs.map((d) => d.data() as Row),
  );
  setupCheck(rows, "Invoices");
  const r = rows.find((x) => x.id === record && x.Type === "Invoices"),
    c = rows.find((x) => x.Type === "Company profile");
  check(r && c, "Save company profile and invoice first");
  requireCoverage(r, rows);
  const contact = rows.find(
    (x) => x.Type === "Customers" && x.Name === r.Customer,
  );
  check(
    contact?.Email && process.env.SENDER,
    "Missing customer email or sender",
  );
  const balance = outstanding(r, rows);
  if (reminder && (balance <= 0 || c.Reminders !== "Weekly")) return;
  const refLog = org
    .collection("deliveries")
    .doc(reminder ? record + "-" + Math.floor(Date.now() / (7 * day)) : token);
  if ((await refLog.get()).exists) return;
  const pdf = invoice(r, c, contact);
  const result = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + mail.value(),
      "Content-Type": "application/json",
      "Idempotency-Key": id + "-" + refLog.id,
    },
    body: JSON.stringify({
      from: process.env.SENDER,
      to: [contact.Email],
      subject: (reminder ? "Payment reminder " : "Invoice ") + r.Number,
      text:
        c.Name +
        " · Invoice " +
        r.Number +
        " · Due " +
        r["Due date"] +
        " · Outstanding INR " +
        (balance / 100).toFixed(2),
      attachments: [
        {
          filename: "invoice.pdf",
          content: Buffer.from(pdf.output("arraybuffer")).toString("base64"),
        },
      ],
    }),
  });
  check(result.ok, "Mail provider rejected delivery");
  const batch = db.batch(),
    log = audit(
      actor,
      reminder ? "Reminder submitted" : "Invoice submitted",
      record,
    );
  batch.set(refLog, log);
  batch.create(org.collection("audit").doc(), log);
  await batch.commit();
}
export const sendInvoice = onCall({ secrets: [mail] }, async (req) => {
  const { id, record, token } = req.data;
  if (
    !req.auth?.token.email_verified ||
    !["Owner", "Accountant"].includes(
      (await ref(id).collection("members").doc(req.auth.uid).get()).get("role"),
    )
  )
    throw new HttpsError("permission-denied", "Verify email and permissions");
  check(/^[\w-]{36}$/.test(token), "Invalid request");
  await deliver(id, req.auth.uid, record, false, token);
});
export const daily = onSchedule(
  {
    schedule: "0 9 * * *",
    timeZone: "Asia/Kolkata",
    secrets: [mail],
    timeoutSeconds: 540,
  },
  async () => {
    const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
    let failures = 0;
    for (const org of (await companies.get()).docs) {
      const rows = (await org.ref.collection("records").get()).docs.map(
        (d) => d.data() as Row,
      );
      for (const r of rows)
        try {
          if (r.Type === "Recurring Invoices")
            await write(org.id, "scheduler", r, false, today);
          if (
            r.Type === "Invoices" &&
            r["Due date"] < today &&
            rows.some(
              (x) => x.Type === "Company profile" && x.Reminders === "Weekly",
            ) &&
            outstanding(r, rows) > 0
          )
            await deliver(org.id, "scheduler", r.id, true);
        } catch (e) {
          console.error(org.id, r.id, String(e));
          failures++;
        }
    }
    if (failures) throw Error("Review failed automation jobs");
  },
);
export const subscribe = onCall({ secrets: [key] }, async (req) => {
  const org = ref(req.data.id);
  if (
    !req.auth?.token.email_verified ||
    (await org.collection("members").doc(req.auth.uid).get()).get("role") !==
      "Owner"
  )
    throw new HttpsError("permission-denied", "Verified owner required");
  const link = org.collection("billing").doc("razorpay");
  const existing = await db.runTransaction(async (tx) => {
    const prior = await tx.get(link);
    if (prior.exists) return prior.get("url") || "pending";
    tx.create(link, { created: Date.now() });
    return "";
  });
  if (existing) return existing;
  const response = await fetch("https://api.razorpay.com/v1/subscriptions", {
    method: "POST",
    headers: {
      Authorization:
        "Basic " +
        Buffer.from(process.env.RAZORPAY_KEY_ID + ":" + key.value()).toString(
          "base64",
        ),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      plan_id: process.env.RAZORPAY_PLAN_ID,
      total_count: 120,
      customer_notify: 1,
    }),
  });
  if (!response.ok) {
    if (response.status === 400) await link.delete();
    throw new HttpsError("unavailable", "Check billing configuration");
  }
  const sub = (await response.json()) as Row;
  check(
    sub.id && sub.short_url?.startsWith("https://"),
    "Missing subscription link",
  );
  const batch = db.batch();
  batch.set(link, { url: sub.short_url, subscription: sub.id });
  batch.create(db.collection("subscriptions").doc(sub.id), { company: org.id });
  batch.create(
    org.collection("audit").doc(),
    audit(req.auth.uid, "Checkout created", sub.id),
  );
  await batch.commit();
  return sub.short_url;
});
export const webhook = onRequest({ secrets: [hook] }, async (req, res) => {
  const expected = createHmac("sha256", hook.value())
      .update(req.rawBody)
      .digest(),
    received = Buffer.from(req.get("x-razorpay-signature") || "", "hex");
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  ) {
    res.sendStatus(401);
    return;
  }
  const sub = req.body.payload?.subscription?.entity;
  if (sub && sub.plan_id === process.env.RAZORPAY_PLAN_ID) {
    const map = db.collection("subscriptions").doc(sub.id);
    await db.runTransaction(async (tx) => {
      const id = (await tx.get(map)).get("company");
      if (!id) return;
      const org = ref(id),
        link = org.collection("billing").doc("razorpay");
      if ((await tx.get(link)).get("subscription") !== sub.id) return;
      const prior = Number((await tx.get(org)).get("paidUntil") || 0);
      if (
        req.body.event === "subscription.charged" &&
        sub.current_end * 1000 > prior
      ) {
        tx.update(org, { paidUntil: sub.current_end * 1000 });
        tx.create(
          org.collection("audit").doc(),
          audit("Razorpay", "Pro payment", sub.id),
        );
      }
      if (
        [
          "subscription.cancelled",
          "subscription.completed",
          "subscription.expired",
        ].includes(req.body.event)
      ) {
        tx.delete(link);
        tx.delete(map);
      }
    });
  }
  res.sendStatus(200);
});
