import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  p.setDefaultTimeout(20000);
  p.on("dialog", (d) => {
    console.log(d.message());
    d.dismiss();
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const field = (name) =>
    ["State *", "State", "Payment terms", "Default tax"].includes(name)
      ? p.getByRole("combobox", { name, exact: true })
      : p.getByLabel(name, { exact: true });
  await p.goto((process.env.BASE_URL || "http://127.0.0.1:3000") + "/register");
  await p.locator("form .cta:enabled").waitFor();
  await field("Full name").fill("Test Owner");
  await field("Work email").fill(crypto.randomUUID() + "@example.test");
  await p.locator("[name=password]").fill("temporary-example");
  await click("Create account");
  await p.getByText("Complete company profile").waitFor();
  await click("Menu");
  await click("Sales");
  await click("Invoices");
  assert(await p.getByRole("button", { name: "New Invoice" }).isDisabled());
  await click("Complete company profile");
  await field("Name *").fill("Sample Textiles");
  await field("Address *").fill("Ahmedabad");
  await field("State *").selectOption("Gujarat");
  await click("Save");
  await click("New Invoice");
  await field("Invoice number *").fill("TEST-01");
  await field("customer").selectOption("__new__");
  await field("Display name *").fill("Studio North");
  await p
    .getByRole("combobox", { name: "GST treatment *" })
    .selectOption("Consumer");
  await p
    .getByRole("combobox", { name: "Place of supply *" })
    .selectOption("Gujarat");
  await click("Address");
  await field("Street 1").first().fill("Ahmedabad");
  await click("Other details");
  await field("Payment terms").selectOption("Net 30");
  await field("Default tax").selectOption("GST18 [18%]");
  await click("Save");
  await field("Invoice date *").fill("2026-12-31");
  assert.equal(await field("Due date *").inputValue(), "2027-01-30");
  await field("salesperson").selectOption("__new__");
  await field("Name *").fill("Riya");
  await click("Save");
  await field("item 1").selectOption("__new__");
  await p
    .getByRole("combobox", { name: "Unit", exact: true })
    .selectOption("m");
  for (const [k, v] of Object.entries({
    "Name *": "Fabric",

    "HSN/SAC *": "5208",
  }))
    await field(k).fill(v);
  await click("Save");
  await field("Rate").fill("500");
  await p.getByLabel(/^Quantity/).fill("2");
  assert.equal(await field("tax 1").inputValue(), "GST18 [18%]");
  assert.equal(await field("HSN/SAC 1").inputValue(), "5208");
  await field("HSN/SAC 1").fill("7878");
  await p.getByText(/HSN.*does not match/).waitFor();
  await field("HSN/SAC 1").fill("5208");
  await click("Add line");
  await field("item 2").selectOption("Fabric");
  await p.getByLabel("Rate", { exact: true }).last().fill("500");
  await field("tax 2").selectOption("__new__");
  await field("Name *").fill("Test rate");
  await field("Tax rate (%) *").fill("3");
  await click("Save");
  assert.equal(await field("tax 2").inputValue(), "Test rate");
  assert.equal(await p.locator(".docTotals h3 b").textContent(), "₹1,695");
  for (const width of [320, 390, 768, 1366]) {
    await p.setViewportSize({ width, height: 850 });
    assert(
      await p
        .locator(".invoiceDialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  await click("Save draft");
  await p.getByText("TEST-01").click();
  const action = (name) => p.getByRole("button", { name, exact: true });
  const select = (name) => p.getByRole("combobox", { name, exact: true });
  for (const key of ["Mark as Sent", "Send Invoice", "Download PDF"])
    assert(await action(key).isDisabled());
  await click("Edit draft");
  await field("Order number").fill("PO-42");
  await click("Save changes");
  await click("TEST-01");
  await p.locator(".invoicePaper").getByText("PO-42").waitFor();
  await click("Create purchase bill");
  assert.equal(await field("Quantity").inputValue(), "3");
  await select("Vendor name *").selectOption("__new__");
  await field("Display name *").fill("Weaver");
  await select("GST treatment *").selectOption("Unregistered business");
  await select("Source of supply *").selectOption("Gujarat");
  await click("Save vendor");
  await field("Bill number *").fill("B-42");
  await field("Rate (₹)").fill("240");
  assert.equal(await field("HSN/SAC 1").inputValue(), "5208");
  await field("HSN/SAC 1").fill("7878");
  await p.getByText(/HSN.*does not match/).waitFor();
  await field("HSN/SAC 1").fill("5208");
  await click("Post bill");
  await p.getByText("TEST-01").click();
  const download = p.waitForEvent("download");
  await click("Download PDF");
  assert.equal((await download).suggestedFilename(), "invoice-TEST-01.pdf");
  await click("Mark as Sent");
  await action("Void invoice").waitFor();
  assert.equal(await action("Edit draft").count(), 0);
  await click("Clone invoice");
  assert.match(
    await field("Invoice number *").inputValue(),
    /^INV\/\d{2}-\d{2}\/[1-9]\d*$/,
  );
  await click("Cancel");
  await click("Void invoice");
  await field("Reason for cancellation").fill("Test cancellation");
  await click("Confirm cancellation");
  await p.locator(".invoiceView").getByText("Void", { exact: true }).waitFor();
  console.log(
    "Draft revision, purchase gate, bill creation, PDF, manual dispatch, lock and void passed",
  );
} finally {
  await b.close();
}
