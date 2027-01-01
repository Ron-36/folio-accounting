const assert = require("node:assert/strict");
if (
  !process.env.FIRESTORE_EMULATOR_HOST ||
  process.env.GCLOUD_PROJECT !== "demo-folio"
)
  throw Error("Emulator only");
const { booksWrite } = require("../functions/lib/functions/src/trusted.js");
const db = require("node:module")
  .createRequire(require.resolve("../functions/package.json"))(
    "firebase-admin/firestore",
  )
  .getFirestore();
async function test() {
  const call = (data, uid = "tester") =>
    booksWrite.run({
      auth: { uid, token: { email: "test@example.com" } },
      data,
    });
  const id = await call({ action: "create", name: "Trusted", owner: "Test" });
  const org = db.doc("companies/" + id);
  const records = org.collection("records");
  const save = async (input, uid) =>
    call(
      {
        action: "save",
        id,
        input,
        revision: (await records.doc("_revision").get()).get("token") || "",
      },
      uid,
    );
  await save({
    ...(await records.doc("company").get()).data(),
    Address: "Ahmedabad",
    State: "Gujarat",
  });
  const input = {
    id: "expense",
    Type: "Expenses",
    Amount: "100",
    Method: "Cash",
    Date: "2026-01-01",
    Category: "Operations",
    lines: [{ value: 10000 }, { value: -1 }],
  };
  await assert.rejects(save(input, "stranger"), /Permission/);
  await org.collection("members").doc("bookkeeper").set({ role: "Accountant" });
  await assert.rejects(save({ ...input, Amount: "0" }, "bookkeeper"));
  await save(input, "bookkeeper");
  await assert.rejects(save(input), /locked/);
  const journal = (await org.collection("journal").doc("expense").get()).data();
  assert.deepEqual(
    journal.lines.map((x) => x.value),
    [10000, -10000],
  );
  assert.equal(
    (
      await org
        .collection("audit")
        .doc((await records.doc("_revision").get()).get("token"))
        .get()
    ).get("actor"),
    "bookkeeper",
  );
  assert.equal((await records.doc("expense").get()).get("lines"), undefined);
  const snapshot = { company: (await org.get()).data() };
  for (const key of ["members", "records", "journal", "audit"])
    snapshot[key] = Object.fromEntries(
      (await org.collection(key).get()).docs.map((d) => [d.id, d.data()]),
    );
  const verify = require("./verify-restore.cjs");

  // Firestore Timestamps are normalized to JSON in offline exports.
  const normalized = JSON.parse(JSON.stringify(snapshot));
  verify(normalized, structuredClone(normalized));
  const copy = structuredClone(normalized);
  delete copy.journal.expense;
  assert.throws(() => verify(normalized, copy));
  const corrupt = structuredClone(normalized);
  corrupt.journal.expense.lines[0].value = 1;
  assert.throws(() => verify(corrupt, corrupt), /Journal/);
  await save({
    id: "customer",
    Name: "Buyer",
    Type: "Customers",
    State: "Gujarat",
  });
  await save({
    id: "item",
    Type: "Items",
    Name: "Work",
    Kind: "Service",
    Rate: "1",
    Unit: "hour",
    SKU: "S",
  });
  await org.update({ started: new Date(0) });
  await db.doc("users/additional-account-123").set({ id: "personal" });
  await assert.rejects(
    call({
      action: "member",
      id,
      target: "additional-account-123",
      access: "Viewer",
    }),
    /Seat limit/,
  );
  const invoice = (i) =>
    save({
      id: "invoice" + i,
      Number: "I" + i,
      Type: "Invoices",
      Customer: "Buyer",
      Date: "2026-01-01",
      "Due date": "2026-01-01",
      Supply: "Intra-state",
      Lines: JSON.stringify([
        { Item: "Work", Rate: "100", Tax: "18", Quantity: "1" },
      ]),
    });
  for (let i = 0; i < 5; i++) await invoice(i);
  await assert.rejects(invoice(5), /Monthly invoice limit/);
  console.log(
    "Trusted posting, membership, amount, duplicate and audit passed",
  );
}
test().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
