import { chromium, firefox, webkit } from "playwright";
import assert from "node:assert/strict";
const widths = [
  320, 360, 375, 390, 414, 480, 568, 600, 620, 621, 700, 760, 761, 768, 820,
  850, 851, 950, 1024, 1050, 1051, 1074, 1200, 1201, 1280, 1440, 1920,
];
const routes = ["/", "/login", "/register", "/demo"];
const errors = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  if (process.env.ENGINE && name !== process.env.ENGINE) continue;
  const browser = await engine.launch({
    executablePath: name === "chromium" ? process.env.CHROMIUM_PATH : undefined,
  });
  try {
    const page = await browser.newPage({
      baseURL: process.env.BASE_URL || "http://127.0.0.1:3000",
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => errors.push(name + " " + e.message));
    async function check(label, width, height) {
      await page.setViewportSize({ width, height });
      const issues = await page.evaluate(() => {
        const issues = [];
        const root = document.documentElement;
        if (root.scrollWidth > root.clientWidth)
          issues.push("page width " + root.scrollWidth);
        for (const el of document.querySelectorAll(
          ".cards section,.cards .between,.cards .flex,.charts section,.top,.tier,.overlay section,.gate form,.docLine,.docFields,.docTotals,.line,.heading,.table .scroll",
        )) {
          if (el.scrollWidth > el.clientWidth + 1)
            issues.push(
              el.className + " overflow " + (el.scrollWidth - el.clientWidth),
            );
        }
        for (const svg of document.querySelectorAll(".cards i svg")) {
          const icon = svg.getBoundingClientRect(),
            box = svg.parentElement.getBoundingClientRect(),
            text = svg.parentElement.nextElementSibling.getBoundingClientRect();
          if (
            icon.left < box.left ||
            icon.right > box.right ||
            icon.top < box.top ||
            icon.bottom > box.bottom ||
            text.left < box.right + 3
          )
            issues.push("icon overlap");
        }
        return issues;
      });
      if (issues.length) errors.push([name, label, width, issues]);
    }
    for (const route of routes) {
      await page.goto(route);
      if (route === "/demo")
        await page.getByText("Acme Studios").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const w of widths)
        await check(route, w, w === 568 ? 320 : w === 820 ? 390 : 860);
    }
    await page.getByRole("button", { name: "New transaction" }).click();
    for (const w of [320, 390, 768, 1024]) await check("picker", w, 640);
    await page.getByRole("button", { name: "Invoice", exact: true }).click();
    await page.getByRole("button", { name: "Add line" }).click();
    for (const w of widths) await check("invoice", w, w === 568 ? 320 : 720);
    await page.getByRole("button", { name: "Cancel" }).click();
    await check("mobile", 375, 667);
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("button", { name: "Reports", exact: true }).click();
    await page.getByRole("button", { name: "Profit and loss", exact: true }).click();
    await page
      .getByLabel("Financial statement")
      .selectOption({ label: "Ledger" });
    for (const w of [320, 390, 768, 1024, 1440]) await check("ledger", w, 760);
    console.log(name, "checked", widths.length, "widths");
  } finally {
    await browser.close();
  }
}
assert.deepEqual(errors, []);
