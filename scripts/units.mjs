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
  await click("Items");
  await click("New Item");
  assert(await field("Goods").isChecked());
  for (const x of [
    "SKU",
    "Rate",
    "Cost",
    "Opening stock",
    "Opening date",
    "Reorder level",
    "Tax %",
    "Purchase description",
    "Preferred vendor",
    "Notes",
  ])
    assert.equal(
      await p
        .locator("form")
        .getByLabel(new RegExp("^" + x))
        .count(),
      0,
    );
  await field("Name *").fill("Labour");
  await field("Service").check();
  await click("Configure units");
  assert.equal(await p.locator(".unitRow select").count(), 13);
  await field("Unit 1").fill("carton");
  await field("UQC 1").selectOption("CTN");
  await click("+ Add new");
  await field("Unit 14").fill("KG");
  await click("Save units");
  await p.getByText(/Duplicate unit/).waitFor();
  await field("Unit 14").fill("hour");
  async function fit() {
    for (const width of [320, 390, 768, 1366]) {
      await p.setViewportSize({ width, height: 760 });
      assert(
        await p
          .locator("[role=dialog]")
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
        String(width),
      );
    }
  }
  await fit();
  await click("Save units");
  assert.equal(
    await p.getByRole("combobox", { name: "Unit *", exact: true }).inputValue(),
    "hour",
  );
  assert(await field("Service").isChecked());
  await fit();
  await click("Save");
  await click("Labour");
  assert.equal(
    await p.getByRole("combobox", { name: "Unit *", exact: true }).inputValue(),
    "hour",
  );
  await click("Cancel");
  await p.reload();
  await click("Items");
  await click("New Item");
  await p
    .getByRole("combobox", { name: "Unit *", exact: true })
    .selectOption("carton");
  await p.getByText("UQC · CTN").waitFor();
  await p
    .getByRole("combobox", { name: "Unit *", exact: true })
    .selectOption("hour");
  await p.getByText("UQC · OTH").waitFor();
  await field("Name *").fill("Nails");
  await p
    .getByRole("combobox", { name: "Unit *", exact: true })
    .selectOption("kg");
  await field("HSN/SAC *").fill("7317");
  await click("Save");
  await click("Nails");
  await click("Cancel");
  for (const shortcut of ["Alt+i", "Alt+b"]) {
    await p.keyboard.press(shortcut);
    await p.locator(".lineIdentity select").first().selectOption("Nails");
    assert.equal(await field("HSN/SAC 1").inputValue(), "7317");
    await click("Cancel");
  }
  console.log(
    "Item fields, unit settings, persistence, invoices, bills and four widths passed",
  );
} finally {
  await browser.close();
}
