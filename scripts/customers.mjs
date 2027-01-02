import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 860 } });
  p.setDefaultTimeout(10000);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const field = (name) => p.getByLabel(name, { exact: true });
  await p.goto((process.env.BASE_URL || "http://127.0.0.1:3000") + "/demo");
  await click("Sales");
  await click("Customers");
  await click("New Customer");
  const name = "Marigold Industries";
  await field("Company name").fill(name);
  await field("Display name *").fill(name);
  await p
    .getByRole("combobox", { name: "GST treatment *", exact: true })
    .selectOption("Unregistered business");
  await p
    .getByRole("combobox", { name: "Place of supply *", exact: true })
    .selectOption("Gujarat");
  await field("Tax Exempt").check();
  await field("Opening balance (₹)").fill("100");
  await p
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "proof.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-test"),
    });
  await p.getByText("proof.pdf", { exact: true }).first().waitFor();
  const group = (name) => p.getByRole("group", { name, exact: true });
  for (const tab of [
    "Other details",
    "Address",
    "Contact persons",
    "Custom fields",
    "Reporting tags",
    "Remarks",
  ]) {
    await click(tab);
    if (tab === "Address") {
      await group("Billing address")
        .getByLabel("Street 1")
        .fill("24 River Road");
      await click("Copy billing address");
    }
    if (tab === "Contact persons") {
      await click("+ Add contact person");
      await group("Contact 1").getByLabel("First name").fill("Sara");
    }
    if (["Custom fields", "Reporting tags", "Remarks"].includes(tab))
      await p
        .locator("textarea:visible")
        .last()
        .fill("Test " + tab);
    for (const width of [320, 390, 768, 1366]) {
      await p.setViewportSize({ width, height: 840 });
      assert(
        await p
          .locator("form:visible")
          .last()
          .evaluate(
            (el) =>
              el.scrollWidth <= el.clientWidth + 1 &&
              document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        tab + " " + width,
      );
    }
  }
  await click("Save");
  await p.getByText(name, { exact: true }).first().waitFor();
  await p.reload();
  await click("Sales");
  await click("Customers");
  await p.getByText(name, { exact: true }).first().click();
  assert(await field("Tax Exempt").isChecked());
  await click("Address");
  assert.equal(
    await group("Shipping address").getByLabel("Street 1").inputValue(),
    "24 River Road",
  );
  await click("Contact persons");
  assert.equal(
    await group("Contact 1").getByLabel("First name").inputValue(),
    "Sara",
  );
  await click("Remarks");
  assert.equal(
    await p.locator("textarea:visible").last().inputValue(),
    "Test Remarks",
  );
  console.log(
    "Customer registration, responsive layout, persistence and address copy passed",
  );
} finally {
  await browser.close();
}
