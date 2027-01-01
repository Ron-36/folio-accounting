import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
page.setDefaultTimeout(15000);
const click = (name) => page.getByRole("button", { name, exact: true }).click();
const field = (name) => page.getByLabel(name, { exact: true });
async function layout() {
  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    assert(
      await page
        .locator("[role=dialog]")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      String(width),
    );
  }
}
try {
  await page.goto((process.env.BASE_URL || "http://127.0.0.1:3000") + "/demo");
  await page.getByText("Acme Studios").first().waitFor();
  await click("Purchases");
  await click("Vendor Debit Notes");
  await click("New Vendor Debit Note");
  await page.getByRole("combobox", { name: "Vendor *" }).selectOption("WeWork");
  await page
    .getByRole("combobox", { name: "Bill *" })
    .selectOption("BILL-1053");
  await page
    .getByRole("combobox", { name: "Treatment *" })
    .selectOption("Price adjustment");
  await field("Reduction per unit").fill("100");
  await field("Reason *").fill("Incorrect rate");
  await page.getByText("Claim total ₹100").waitFor();
  await layout();
  await click("Save");
  await page.getByText("Pending supplier credit", { exact: true }).click();
  await layout();
  const download = page.waitForEvent("download");
  await click("Download PDF");
  assert.match((await download).suggestedFilename(), /^DN-.*pdf$/);
  await field("Supplier credit number *").fill("CN-123");
  await page.locator(".debitView input[type=checkbox]").check();
  await click("Post vendor credit");
  await page.getByText("Credit recorded", { exact: true }).click();
  await click("View supplier credit CN-123");
  await click("Cancel");
  await click("Bills");
  const row = page.locator("tr").filter({ hasText: "BILL-1053" });
  await row.getByText("₹11,900", { exact: true }).waitFor();
  await row.click();
  await page.getByRole("button", { name: "Create debit note" }).waitFor();
  console.log(
    "Debit claim, PDF, four widths, credit link and bill balance passed",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-550));
  throw e;
} finally {
  await browser.close();
}
