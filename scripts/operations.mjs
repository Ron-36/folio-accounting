import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const p = await b.newPage({ viewport: { width: 1366, height: 850 } });
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
p.setDefaultTimeout(6500);
p.setDefaultNavigationTimeout(30000);
const click = (name) => p.getByRole("button", { name, exact: true }).click();
const upload = async (data) =>
  p
    .locator("input[type=file]")
    .setInputFiles({
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(data),
    });
try {
  await p.goto("http://127.0.0.1:3000/demo");
  await click("Inventory");
  for (const name of [
    "Stock ledger",
    "Party statements",
    "Margins",
    "Payment reminders",
    "GSTR-1",
    "GST reconciliation",
    "Bank reconciliation",
  ]) {
    if (name === "Party statements") await click("Business tools");
    await click(name);
    if (name !== "Payment reminders") await click("Financial year to date");
    if (name === "Party statements")
      await p.getByLabel("Account type").selectOption("Vendors");
    if (name === "GSTR-1") {
      const event = p.waitForEvent("download");
      await click("Export CSV");
      assert((await event).suggestedFilename().endsWith(".csv"));
    }
    if (name.includes("reconciliation")) {
      const gst = name.startsWith("GST");
      const d = await p.getByLabel("Through").inputValue();
      const amount = await p
        .locator(".operations tbody tr")
        .first()
        .locator("td")
        .last()
        .innerText();
      await upload(
        gst
          ? "GSTIN,Number,Date,Taxable,CGST,SGST,IGST\n24TEST,B1," +
              d +
              ",100,9,9,0"
          : "Date,Reference,Amount\n" + d + ",Imported," + amount,
      );
      await p.getByText("Import only", { exact: true }).first().waitFor();
      if (!gst) {
        await p.getByLabel("Book entry").selectOption({ index: 1 });
        await p.getByLabel("Bank entry").selectOption({ index: 1 });
        await p.getByText("Manual match", { exact: true }).waitFor();
        await click("Save report to Documents");
        await p.getByText("Saved in Documents.").waitFor();
      }
    }
    for (const width of [320, 390, 600, 768, 1024, 1366]) {
      await p.setViewportSize({ width, height: 800 });
      const ok = await p
        .locator(".operations")
        .evaluate(
          (el) =>
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            el.scrollWidth <= el.clientWidth + 1,
        );
      assert(ok, name + " overflows at " + width);
    }
    console.log(name + " passed");
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(errors, (await p.locator("body").innerText()).slice(0, 660));
  throw e;
} finally {
  await b.close();
}
