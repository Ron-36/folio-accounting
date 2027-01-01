process.env.NEXT_PUBLIC_SPARK_DEMO = "1";
const assert = require("node:assert/strict");
const { initializeApp } = require("firebase/app");
const {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signOut,
  signInWithEmailAndPassword,
} = require("firebase/auth");
const {
  getFirestore,
  connectFirestoreEmulator,
  getDoc,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  collection,
} = require("firebase/firestore");
const {
  createCompany,
  persist,
  changeMember,
} = require("../functions/lib/app/spark.js");
const { validate } = require("../functions/lib/app/policy.js");
if (process.env.GCLOUD_PROJECT !== "demo-folio") throw Error("Emulator only");
const password = "example-only";
async function client(email, login = false) {
  const app = initializeApp(
    { projectId: "demo-folio", apiKey: "demo-key" },
    crypto.randomUUID(),
  );
  const auth = getAuth(app),
    db = getFirestore(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8787);
  const { user } = await (
    login ? signInWithEmailAndPassword : createUserWithEmailAndPassword
  )(auth, email, password);
  return { app, auth, db, uid: user.uid };
}
async function run() {
  const env =
    await require("@firebase/rules-unit-testing").initializeTestEnvironment({
      projectId: "demo-folio",
      firestore: {
        rules: require("fs").readFileSync("firestore.demo.rules", "utf8"),
      },
    });
  await env.cleanup();
  const email = crypto.randomUUID() + "@example.test";
  const a = await client(email),
    b = await client("other-" + email);
  const id = await createCompany(a.app, "Company", "Owner");
  assert.equal(id, await createCompany(a.app, "Company", "Owner"));
  await createCompany(b.app, "Other", "Other owner");
  const base = "companies/" + id + "/";
  const path = (c, i) => doc(c.db, base + "records/" + i);
  const deny = (p) => assert.rejects(p, (e) => e.code === "permission-denied");
  await deny(getDoc(path(b, "company")));
  const read = async () =>
    (await getDocs(collection(a.db, base + "records"))).docs.map((x) =>
      x.data(),
    );
  const save = async (input, rows, remove = false) => {
    const r = validate(input, rows, "Owner", remove);
    await persist(
      a.app,
      id,
      r,
      rows,
      remove,
      rows.find((x) => x.token)?.token || "",
    );
    return r;
  };
  const customer = {
    Type: "Customers",
    Name: "Client",
    id: "customer",
    State: "Gujarat",
  };
  await deny(save(customer, await read()));
  await save(
    {
      ...(await getDoc(path(a, "company"))).data(),
      Address: "Ahmedabad",
      State: "Gujarat",
    },
    await read(),
  );
  const before = await read();
  await save(customer, before);
  await assert.rejects(
    save({ ...customer, id: "another" }, before),
    /Books changed/,
  );
  await save(
    {
      Type: "Items",
      "HSN/SAC": "5208",
      Name: "Cloth",
      SKU: "C",
      Rate: "100",
      Unit: "m",
      id: "item",
    },
    await read(),
  );
  await save(
    {
      id: "vendor",
      Type: "Vendors",
      Name: "Vendor A",
      State: "Gujarat",
      "GST treatment": "Unregistered business",
      Date: "2026-01-01",
      "Opening balance": "125",
    },
    await read(),
  );
  await save(
    {
      id: "vendorbill",
      Type: "Bills",
      Vendor: "Vendor A",
      Number: "B112",
      Date: "2026-01-01",
      "Due date": "2026-01-01",
      Terms: "Due on receipt",
      Source: "Gujarat",
      Destination: "Kerala",
      Supply: "Inter-state",
      Pricing: "Tax exclusive",
      DiscountMode: "Transaction discount",
      Lines: JSON.stringify([
        {
          HSN: "5208",
          Item: "Cloth",
          Rate: "100",
          Quantity: "2",
          Tax: "18",
          Code: "GST18 [18%]",
          Account: "Purchases",
        },
      ]),
    },
    await read(),
  );
  await deny(getDoc(path(b, "vendorbill")));
  await deny(deleteDoc(path(a, "vendorbill")));
  let invoice = await save(
    {
      Type: "Invoices",
      Number: "INV/1",
      id: "invoice",
      Customer: "Client",
      Date: "2026-01-01",
      "Due date": "2026-01-16",
      Terms: "Net 15",
      Supply: "Intra-state",
      Lines: JSON.stringify([
        { HSN: "5208", Item: "Cloth", Quantity: "2", Rate: "100", Tax: "18" },
      ]),
    },
    await read(),
  );
  assert.equal(invoice.Amount, "236");
  assert.equal(
    (await getDoc(doc(a.db, base + "journal/invoice"))).exists(),
    false,
  );
  assert.equal(
    (await getDoc(path(a, "draft-invoice"))).data().DraftId,
    "invoice",
  );
  const {
    receiptFor,
    reverseInvoice,
    status,
  } = require("../functions/lib/app/delivery.js");
  const { currentRecords } = require("../functions/lib/app/coverage.js");
  const { reviseDraft } = require("../functions/lib/app/policy.js");
  const original = currentRecords(await read()).concat(
    (await read()).filter((x) => x.token),
  );
  invoice = reviseDraft(
    { ...invoice, "Order number": "test revision" },
    original,
    "Owner",
    "revised",
  );
  await persist(
    a.app,
    id,
    invoice,
    original,
    false,
    original.find((x) => x.token).token,
  );
  const active = async () => {
    const rs = await read();
    return currentRecords(rs).concat(rs.filter((r) => r.token));
  };
  assert.equal((await active()).filter((x) => x.Type === "Invoices").length, 1);
  assert.equal(status(invoice, await active()).group, "Draft");
  await save(
    { ...receiptFor(invoice, "Manual"), id: "receipt" },
    await active(),
  );
  const lines = (await getDoc(doc(a.db, base + "journal/revised"))).data()
    .lines;
  assert.equal(
    lines.reduce((n, l) => n + l.value, 0),
    0,
  );
  assert.equal((await active()).filter((r) => r.Type === "Invoices").length, 1);
  assert.ok(status(invoice, await active()).sent);
  await save(
    {
      ...reverseInvoice(invoice, await active(), "test reversal"),
      id: "cancel",
    },
    await active(),
  );
  assert.equal(status(invoice, await active()).group, "Void");
  await save(
    {
      Type: "Inventory Adjustments",
      id: "loss",
      Item: "Cloth",
      Date: require("../functions/lib/app/delivery.js").todayIST(),
      "Quantity change": "-1",
      Reason: "Damage",
    },
    await active(),
  );
  await deny(deleteDoc(path(a, "revised")));
  await deny(
    setDoc(path(a, "revised"), { ...invoice, version: "2", Amount: "1" }),
  );
  await changeMember(a.app, id, b.uid, "Viewer");
  assert.equal((await getDoc(path(b, "revised"))).data().Amount, "236");
  await deny(
    setDoc(path(b, "test"), {
      ...customer,
      id: "test",
      version: "1",
      created: String(Date.now()),
    }),
  );
  await deny(changeMember(b.app, id, a.uid, "Viewer"));
  await changeMember(a.app, id, b.uid, "Accountant");
  const books = await read();
  const second = validate(
    { ...customer, Name: "Second", id: "test" },
    books,
    "Accountant",
  );
  await deny(setDoc(path(b, "test"), second));
  await persist(
    b.app,
    id,
    second,
    books,
    false,
    books.find((r) => r.token).token,
  );
  await save({ ...second, Phone: "123" }, await read());
  await save({ ...second, version: "2" }, await read(), true);
  assert.equal((await getDoc(path(a, "test"))).exists(), false);
  await changeMember(a.app, id, b.uid, "Remove");
  await deny(getDoc(path(b, "revised")));
  await signOut(a.auth);
  const other = await client(email, true);
  assert.equal((await getDoc(path(other, "vendorbill"))).data().Amount, "236");
  assert.equal((await getDoc(path(other, "revised"))).data().Amount, "236");
  console.log(
    "Spark signup, setup gate, concurrency, GST, journal, role changes, revocation and fresh login passed",
  );
}
run().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
