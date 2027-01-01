import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  for (const width of [360, 1366]) {
    const p = await browser.newPage({ viewport: { width, height: 840 } });
    p.setDefaultTimeout(8000);
    p.setDefaultNavigationTimeout(30000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    async function find(label, text) {
      await click("Search " + label);
      const input = p.getByLabel("Find " + label, { exact: true });
      await input.fill(text);
      await input.press("Enter");
    }
    async function fit() {
      assert.deepEqual(
        await p.evaluate(() =>
          [
            document.documentElement,
            ...document.querySelectorAll(
              ".overlay section,.finder,.setup,.live,.history,.docLine",
            ),
          ]
            .filter((n) => n.scrollWidth > n.clientWidth + 1)
            .map((n) => n.className),
        ),
        [],
      );
    }
    await p.goto((process.env.BASE_URL || "http://127.0.0.1:3000") + "/demo");
    await click("Quick create");
    await click("Invoice");
    await find("customer", "Acme");
    await find("item 1", "5208");
    await p.locator(".scarce").waitFor();
    await p.locator(".live summary").click();
    await p.locator(".invoicePaper").getByText("Cotton roll").waitFor();
    await fit();
    await click("Cancel");
    await p.keyboard.press("Alt+i");
    await click("Restore");
    assert.equal(
      await p.getByLabel("customer", { exact: true }).inputValue(),
      "Acme Studios",
    );
    await click("Create purchase bill");
    await find("vendor", "Fig");
    await fit();
    await click("Cancel");
    await p.locator(".scarce").waitFor();
    await click("Cancel");
    for (const [section, page, party] of [
      ["Sales", "Customers", "Acme Studios"],
      ["Purchases", "Vendors", "Figma"],
    ]) {
      if (width === 360) await click("Menu");
      await click(section);
      await click(page);
      if (!(await p.locator(".refine[open]").count()))
        await p.locator(".refine summary").click();
      await p.getByLabel("Sort records").selectOption("Name");
      await click(party);
      await p.locator(".history").waitFor();
      await fit();
      await click("Close");
    }
    await click("Preferences");
    await p.getByLabel("Dark mode").check();
    await p.getByLabel("Workspace language").selectOption("gu");
    await click("Close");
    await p.reload();
    await p.locator(".night[lang=gu]").waitFor();
    assert.equal(await p.locator("h1").innerText(), "ડેશબોર્ડ");
    await fit();
    await p.evaluate(() => localStorage.setItem("folio", "[]"));
    await p.reload();
    await p.locator(".setup").getByText("40%").waitFor();
    await fit();
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await p.close();
  }
} finally {
  await browser.close();
}
