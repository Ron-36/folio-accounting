import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 920 },
  });
  let p = await context.newPage();
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto((process.env.BASE_URL || "http://127.0.0.1:3000") + "/demo");
  await click("Reports");
  const check = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      String(p.viewportSize().width),
    );
  const sizes = async () => {
    for (const width of [320, 375, 390, 540, 768, 820, 1024, 1200, 1440]) {
      await p.setViewportSize({ width, height: 920 });
      await check();
    }
  };
  await sizes();
  if (process.env.SNAPSHOT_DIR)
    await p.screenshot({ path: process.env.SNAPSHOT_DIR + "/reports.png" });
  await click("Favourite GST summary");
  await p.locator(".repNav button").filter({ hasText: "Favourites" }).click();
  assert.equal(await p.locator(".repName").count(), 1);
  await p.locator(".repNav button").filter({ hasText: "All reports" }).click();
  await p.getByLabel("Search reports").fill("ageing");
  assert.equal(await p.locator(".repName").count(), 2);
  await p.getByLabel("Search reports").fill("");
  await click("Profit and loss");
  await sizes();
  let menu = p.getByLabel("Financial statement");
  const names = await menu.locator("option").allTextContents();
  for (const [index, name] of names.entries()) {
    // Run downloads in small batches per tab to avoid browser download throttling.
    if (index && index % 4 === 0) {
      const previous = p;
      p = await previous.context().newPage();
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(previous.url());
      await previous.close();
      await click("Reports");
      await click("Profit and loss");
      menu = p.getByLabel("Financial statement");
    }
    await menu.selectOption({ label: name });
    for (const kind of ["PDF", "CSV"]) {
      console.log(name, kind);
      const event = p.waitForEvent("download", { timeout: 20000 });
      await click(kind);
      const file = await event;
      assert(file.suggestedFilename().endsWith("." + kind.toLowerCase()));
      const content = await readFile(await file.path());
      assert(content.length > 5);
      if (kind === "PDF")
        assert.equal(content.subarray(0, 4).toString(), "%PDF");
      else
        assert(
          content
            .toString()
            .includes(await p.locator(".repDetail th").first().innerText()),
        );
      if (process.env.SNAPSHOT_DIR && name === "Invoice register")
        await file.saveAs(
          process.env.SNAPSHOT_DIR + "/invoice-register." + kind.toLowerCase(),
        );
    }
  }
  await sizes();
  await click("Back to reports");
  await p
    .locator(".repNav button")
    .filter({ hasText: "Recently viewed" })
    .click();
  assert.equal(await p.locator(".repName").count(), names.length);
  await p.reload();
  await click("Reports");
  await p.locator(".repNav button").filter({ hasText: "Favourites" }).click();
  await click("GST summary");
  await p.getByText("IGST", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    names.length,
    "reports, both formats, favourites, history, filters and mobile sizes passed",
  );
} finally {
  await browser.close();
}
