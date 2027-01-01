import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const p = await b.newPage({ viewport: { width: 1366, height: 850 } });
p.setDefaultTimeout(4000);
p.setDefaultNavigationTimeout(30000);
const click = (name) => p.getByRole("button", { name, exact: true }).click();
const field = (name) =>
  p
    .getByLabel(name, { exact: true })
    .or(p.getByRole("combobox", { name, exact: true }));
async function widths() {
  for (const width of [320, 375, 480, 650, 768, 981, 1024, 1366]) {
    await p.setViewportSize({ width, height: 800 });
    assert(
      await p
        .locator(".invoiceDialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      String(width),
    );
  }
}
try {
  await p.goto("http://127.0.0.1:3000/demo");
  await click("Purchases");
  await click("Vendors");
  await click("New Vendor");
  await field("Display name *").fill("Sample Supply");
  await field("GST treatment *").selectOption("Unregistered business");
  await field("Source of supply *").selectOption("Gujarat");
  await field("Payment terms").selectOption("Net 15");
  await widths();
  await click("Address");
  await field("Street 1").first().fill("Sample Lane");
  await click("Copy billing address");
  assert.equal(await field("Street 1").last().inputValue(), "Sample Lane");
  await widths();
  await click("Save vendor");
  await click("Bills");
  await click("New Bill");
  await field("Vendor name *").selectOption("Sample Supply");
  await field("Bill number *").fill("TEST-BILL-7");
  await field("Bill date *").fill("2026-12-31");
  assert.equal(await field("Due date *").inputValue(), "2027-01-15");
  await field("Item 1 *").selectOption("Design services");
  await field("Rate (₹)").fill("100");
  await field("GST *").selectOption("GST18 [18%]");
  await click("+ Add line");
  await field("Item 2 *").selectOption("Design services");
  await field("Rate (₹)").last().fill("100");
  await field("GST *").last().selectOption("GST5 [5%]");
  await widths();
  assert.equal(await p.locator(".docTotals h3 b").textContent(), "₹223");
  await click("Post bill");
  await p.getByText("TEST-BILL-7").first().click();
  assert.equal(await p.locator(".docTotals h3 b").textContent(), "₹223");
  const row = p.locator("tr").filter({ hasText: "TEST-BILL-7" });
  await click("Record payment");
  assert.equal(await field("Amount *").inputValue(), "223");
  await field("Amount *").fill("100");
  await click("Post transaction");
  await row.getByText(/Part paid/).waitFor();
  await row.click();
  await click("Record payment");
  assert.equal(await field("Amount *").inputValue(), "123");
  await click("Post transaction");
  await row.getByText("Paid", { exact: true }).waitFor();
  console.log(
    "Partial and full vendor settlement, vendor, address copy, saved selections, multiple GST rates, due date, posting, reopening and 8 widths passed",
  );
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(-450));
  throw e;
} finally {
  await b.close();
}
