// Run only with demo-folio Auth/Firestore emulators and a local build on 3025.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const url = "http://127.0.0.1:3025";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const run = crypto.randomUUID().slice(0, 8);
const accounts = [];
async function exercise(n) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    timezoneId: "Asia/Kolkata",
  });
  await context.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
  const p = await context.newPage();
  p.setDefaultTimeout(20000);
  const errors = [],
    dialogs = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", async (d) => {
    if (d.type() !== "confirm") dialogs.push(d.message());
    await d.accept();
  });
  const btn = (name) => p.getByRole("button", { name, exact: true }),
    click = (name) => btn(name).click();
  const field = (name) => p.getByLabel(name, { exact: true }),
    fill = (name, v) => field(name).fill(String(v)),
    select = (name, v) =>
      p.getByRole("combobox", { name, exact: true }).selectOption(v);
  const closed = () => p.locator(".overlay").waitFor({ state: "hidden" });
  async function save(name = "Save") {
    await click(name);
    await closed();
    assert.deepEqual(dialogs, []);
  }
  async function go(group, page) {
    if (!(await btn(page).count())) await click(group);
    await click(page);
  }
  const company = "Company " + run + "-" + n,
    customer = "Buyer " + n,
    vendor = "Vendor " + n,
    email = run + "-" + n + "@example.test",
    password = crypto.randomUUID();
  const row = (name) =>
    p.locator("tr").filter({ has: p.getByText(name, { exact: true }) });
  const stock = async (a, b) => {
    await go("Inventory", "Stock ledger");
    for (const [name, qty] of [
      ["Pencil", a],
      ["Paper", b],
    ])
      assert.equal(
        await row(name).locator('[data-field="On hand"]').innerText(),
        String(qty),
      );
  };
  try {
    await p.goto(url + "/register");
    await p.locator("form .cta:enabled").waitFor();
    await fill("Full name", "Owner " + n);
    await fill("Work email", email);
    await p.locator("[name=company]").fill(company);
    await p.locator("[name=password]").fill(password);
    await click("Create account");
    await p.getByText("Complete company profile").waitFor();
    await click("Items");
    assert(await btn("New Item").isDisabled());
    await go("Sales", "Invoices");
    assert(await btn("New Invoice").isDisabled());
    await click("Complete company profile");
    assert.equal(await field("Name *").inputValue(), company);
    await fill("Address *", "Ahmedabad " + n);
    await select("State *", "Gujarat");
    await save();
    await go("Sales", "Customers");
    await click("New Customer");
    await fill("Display name *", customer);
    await select("GST treatment *", "Consumer");
    await select("Place of supply *", "Gujarat");
    await select("Payment terms", "Net 15");
    await save();
    await go("Purchases", "Vendors");
    await click("New Vendor");
    await fill("Display name *", vendor);
    await select("GST treatment *", "Unregistered business");
    await select("Source of supply *", "Gujarat");
    await save("Save vendor");
    await click("Items");
    for (const [name, hsn] of [
      ["Pencil", "9609"],
      ["Paper", "4802"],
      ["Temporary", "9609"],
    ]) {
      await click("New Item");
      await fill("Name *", name);
      await select("Unit", "pcs");
      await fill("HSN/SAC *", hsn);
      await save();
    }
    await row("Temporary").click();
    await save("Delete");
    await row("Temporary").waitFor({ state: "detached" });
    console.log(
      n,
      "registered, company, parties, items, unused deletion passed",
    );
    const invoice = async (i, name, qty) => {
      await go("Sales", "Invoices");
      await click("New Invoice");
      await fill("Invoice number *", "INV-" + i);
      await field("customer").selectOption(customer);
      await field("item 1").selectOption(name);
      await fill("Rate", 100);
      assert.equal(
        await field("HSN/SAC 1").inputValue(),
        name === "Pencil" ? "9609" : "4802",
      );
      await p.getByLabel(/^Quantity/).fill(String(qty));
      await field("tax 1").selectOption("GST18 [18%]");
      await save("Save draft");
      await p.getByText("INV-" + i, { exact: true }).click();
    };
    await invoice(1, "Pencil", 4);
    assert(await btn("Mark as Sent").isDisabled());
    await click("Close");
    await go("Purchases", "Bills");
    for (const [i, name] of [
      [1, "Pencil"],
      [2, "Paper"],
    ]) {
      await click("New Bill");
      await select("Vendor name *", vendor);
      await fill("Bill number *", "B-" + i);
      await select("Item 1 *", name);
      assert.equal(
        await field("HSN/SAC 1").inputValue(),
        i === 1 ? "9609" : "4802",
      );
      await fill("Quantity", 10);
      await fill("Rate (₹)", 50);
      await select("GST *", "GST18 [18%]");
      await save("Post bill");
      await row("B-" + i).click();
      await click("Record payment");
      assert.equal(await field("Amount *").inputValue(), "590");
      if (i === 2) await fill("Amount *", 90);
      await save("Post transaction");
      await row("B-" + i)
        .getByText(i === 1 ? /Paid/ : /Part paid/)
        .waitFor();
    }
    await stock(10, 10);
    await go("Inventory", "Inventory Adjustments");
    await click("New Inventory adjustment");
    await select("Item *", "Pencil");
    await fill("Quantity change *", -2);
    await fill("Reason *", "Damage");
    await save();
    await stock(8, 10);
    console.log(n, "two bills, vendor payments, stock and damage passed");
    await go("Sales", "Invoices");
    await p.getByText("INV-1", { exact: true }).click();
    for (const i of [1, 2]) {
      if (i === 2) await invoice(2, "Paper", 3);
      await click("Mark as Sent");
      await btn("Record payment").waitFor();
      assert.equal(await btn("Edit draft").count(), 0);
      await click("Record payment");
      assert.equal(
        await field("Amount *").inputValue(),
        i === 1 ? "472" : "354",
      );
      if (i === 2) await fill("Amount *", 100);
      await save("Post transaction");
    }
    await stock(4, 7);
    await invoice(3, "Pencil", 5);
    assert(await btn("Mark as Sent").isDisabled());
    await click("Delete draft");
    await fill("Reason for cancellation", "Test deletion");
    await click("Confirm cancellation");
    await p
      .locator(".invoiceView")
      .getByText("Deleted", { exact: true })
      .waitFor();
    await click("Close");
    await click("Items");
    await row("Pencil").click();
    await click("Delete");
    await p.waitForFunction(
      () => !document.querySelector(".overlay fieldset:disabled"),
    );
    assert.match(dialogs.shift() || "", /Linked items/);
    await click("Cancel");
    await click("Sign out");
    await p.waitForURL("**/login");
    await p.locator("form .cta:enabled").waitFor();
    await fill("Work email", email);
    await p.locator("[name=password]").fill(password);
    await click("Log in");
    await btn("Items").waitFor();
    await stock(4, 7);
    await go("Sales", "Customers");
    assert.deepEqual(await p.locator("tbody tr button").allInnerTexts(), [
      customer,
    ]);
    await go("Sales", "Invoices");
    for (const [i, label] of [
      [1, /Paid/],
      [2, /Partially paid/i],
      [3, /Deleted/],
    ])
      await p
        .locator(".invoiceRow")
        .filter({ hasText: "INV-" + i })
        .getByText(label)
        .first()
        .waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(dialogs, []);
    const auth = await fetch(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-only",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    ).then((r) => r.json());
    assert(auth.idToken);
    accounts.push(auth);
    console.log(
      n,
      "sales, payments, deletion protection, re-login and stock passed",
    );
  } catch (e) {
    console.error(
      n,
      errors,
      dialogs,
      (await p.locator("body").innerText()).slice(-600),
    );
    throw e;
  } finally {
    await context.close();
  }
}
try {
  for (let n = 1; n <= 5; n++) await exercise(n);
  for (const a of accounts)
    for (const b of accounts) {
      const result = await fetch(
        "http://127.0.0.1:8787/v1/projects/demo-folio/databases/(default)/documents/companies/first-" +
          b.localId +
          "/records?pageSize=100",
        { headers: { Authorization: "Bearer " + a.idToken } },
      );
      assert.equal(result.status, a === b ? 200 : 403);
      if (a === b) {
        const records = (await result.json()).documents.map((d) => d.fields);
        for (const [type, count] of Object.entries({
          Items: 2,
          Invoices: 2,
          Bills: 2,
          "Payments Made": 2,
          "Payments Received": 2,
          "Inventory Adjustments": 1,
        }))
          assert.equal(
            records.filter((r) => r.Type?.stringValue === type).length,
            count,
          );
      }
    }
  console.log(run, "5 companies passed, 20 cross-company reads denied");
} finally {
  await browser.close();
}
