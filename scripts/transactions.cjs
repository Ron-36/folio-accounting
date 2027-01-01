const assert = require("node:assert/strict");
if (
  !process.env.FIRESTORE_EMULATOR_HOST ||
  process.env.GCLOUD_PROJECT !== "demo-folio"
)
  throw Error("Emulator only");
const { workspace } = require("../functions/lib/functions/src/index.js");
const { getFirestore } = require("node:module").createRequire(
  require.resolve("../functions/package.json"),
)("firebase-admin/firestore");
const { invoice } = require("../functions/lib/app/invoice.js");
const run = (uid, data) =>
  workspace.run({ auth: { uid, token: { email: "demo@example.com" } }, data });
async function main() {
  const db = getFirestore(),
    id = await run("test-owner", { action: "create", name: "Test company" });
  const signup = { action: "onboard", name: "Empty Books", owner: "Asha" };
  const company = await run("new-owner", signup);
  assert.equal(await run("new-owner", signup), company);
  const tenant = db.collection("companies").doc(company);
  assert.equal(
    (await tenant.collection("members").doc("new-owner").get()).get("role"),
    "Owner",
  );
  const records = await tenant.collection("records").get();
  assert.equal(records.size, 1);
  assert.equal(records.docs[0].get("Name"), "Empty Books");
  assert.equal(
    (await db.collection("users").doc("new-owner").get()).get("Name"),
    "Asha",
  );
  console.log("Owner registration, empty books and idempotent retry passed");
  const org = db.collection("companies").doc(id);
  const row = {
    id: "first",
    Type: "Invoices",
    Customer: "Client",
    Number: "INV1",
    Date: "2026-02-01",
    "Due date": "2026-02-07",
    Supply: "Inter-state",
    Lines: JSON.stringify([
      { HSN: "5208", Item: "Test", Quantity: "2", Rate: "100", Tax: "18" },
    ]),
    Amount: "0.01",
  };
  const data = { id, action: "save", row };
  await assert.rejects(run("unrelated", data));
  await org.collection("members").doc("reader").set({ role: "Viewer" });
  await assert.rejects(run("reader", data));
  await assert.rejects(run("test-owner", data), /company profile/);
  const create = (row) => run("test-owner", { id, action: "save", row });
  await assert.rejects(
    create({ Type: "Customers", id: "client", Name: "Client" }),
    /company profile/,
  );
  await create({
    Type: "Company profile",
    Name: "Test company",
    Email: "owner@example.org",
    Address: "Ahmedabad",
    State: "Gujarat",
  });
  await create({
    Type: "Customers",
    id: "client",
    Name: "Client",
    State: "Maharashtra",
  });
  await create({
    Type: "Items",
    "HSN/SAC": "5208",
    id: "item",
    Name: "Test",
    SKU: "A",
    Unit: "kg",
    Rate: "100",
  });
  await run("test-owner", data);
  await assert.rejects(run("test-owner", data));
  const record = (await org.collection("records").doc("first").get()).data();
  assert.equal(record.Amount, "236");
  assert.equal(
    (await org.collection("journal").doc("first").get()).data().lines.length,
    3,
  );
  assert.equal((await org.collection("audit").get()).size, 5);
  assert.equal(
    invoice(record, { Name: "Test company" }).output().slice(0, 4),
    "%PDF",
  );
  console.log(
    "Callable transaction, audit, role, journal and PDF checks passed",
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
