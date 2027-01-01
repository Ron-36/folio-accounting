import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const p = await b.newPage({ viewport: { width: 1366, height: 850 } });
p.setDefaultTimeout(4000);
p.setDefaultNavigationTimeout(30000);
const click = (name) => p.getByRole("button", { name, exact: true }).click();
const alert = [];
p.on("dialog", async (d) => {
  alert.push(d.message());
  await d.dismiss();
});
try {
  await p.goto("http://127.0.0.1:3000/demo");
  await click("Sales");
  await click("Invoices");
  await p.locator(".invoiceRow").first().waitFor();
  const balance = (number) =>
    p
      .locator(".invoiceRow")
      .filter({ hasText: number })
      .locator('[data-title="Balance Due"]:last-child');
  assert.equal(
    await p.locator(".labelsRow > :last-child").textContent(),
    "Balance Due",
  );
  assert.equal(await p.locator(".labelsRow").getByText("Order #").count(), 0);
  assert.equal(await balance("INV-1055").textContent(), "₹24,000");
  assert.equal(await balance("INV-1054").textContent(), "₹24,000");
  assert.equal(await balance("INV-1051").textContent(), "₹0");
  async function sizes(selector) {
    for (const width of [320, 375, 480, 768, 1024, 1150, 1151, 1366]) {
      await p.setViewportSize({ width, height: 820 });
      if (selector === ".invoiceList") {
        assert(
          await p
            .locator(".invoiceGrid")
            .evaluateAll((grids) =>
              grids.every(
                (grid) => grid.innerText === grid.innerText.toUpperCase(),
              ),
            ),
          "Uppercase invoice text at " + width,
        );
        const name = p.locator(".invoiceRow > strong").first();
        assert.equal(
          await name.evaluate((el) => getComputedStyle(el).fontSize),
          "13px",
        );
        assert(
          await name.evaluate((el) => {
            const sample = el.cloneNode();
            sample.textContent =
              "Lotus School Supplies and Industrial Chemicals Private Limited";
            el.replaceWith(sample);
            const fits = sample.scrollWidth <= sample.clientWidth + 1;
            sample.replaceWith(el);
            return fits;
          }),
          "Customer name overflow at " + width,
        );
      }
      assert(
        await p
          .locator(selector)
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        selector + width,
      );
    }
  }
  await sizes(".invoiceList");
  await click("INV-1054");
  await sizes(".invoiceDialog");
  await click("Send Invoice");
  await p.getByLabel("Customer email").waitFor();
  await p.getByLabel("Customer email").fill("buyer@example.test");
  const event = p.waitForEvent("download");
  await click("Download email with PDF");
  const mime = await readFile(await (await event).path(), "utf8");
  assert(mime.includes("To: buyer@example.test") && mime.includes("JVBER"));
  await click("Cancel");
  await click("Mark as Sent");
  await p.getByText(/Marked sent/).waitFor();
  await click("Record payment");
  await click("Post transaction");
  await p
    .locator(".invoiceRow")
    .filter({ hasText: "INV-1054" })
    .getByText("Paid", { exact: true })
    .waitFor();
  assert.equal(await balance("INV-1054").textContent(), "₹0");
  assert.deepEqual(alert, []);
  console.log(
    "Invoice layouts, mail cancellation, sent confirmation and payment passed",
  );
} catch (e) {
  console.log(alert, (await p.locator("body").innerText()).slice(-370));
  throw e;
} finally {
  await b.close();
}
