import {
  balances,
  entries,
  tax,
  nextRun,
  occurrence,
  outstanding,
} from "./books";
import { seed } from "./model";
import { validate, plan } from "./policy";
const lines = [{ Item: "Test", Rate: "100", Quantity: "2", Tax: "18" }];
const base = {
  id: "one",
  Type: "Invoices",
  Customer: "Client",
  Number: "INV1",
  Date: "2026-01-31",
  "Due date": "2026-02-07",
  Supply: "Intra-state",
  Lines: JSON.stringify(lines),
  Amount: "0.01",
};
const inv = validate(base, [], "Accountant");
test("server recomputes invoice and splits local tax", () => {
  expect(inv.Amount).toBe("236");
  expect(tax(lines)).toEqual({
    cgst: 1800,
    sgst: 1800,
    igst: 0,
    base: 20000,
    gross: 23600,
  });
  expect(tax(lines, "Inter-state").igst).toBe(3600);
});
test("line rounding uses paise", () =>
  expect(
    tax([{ ...lines[0], Rate: "1.01", Quantity: "0.50", Tax: "0" }]).gross,
  ).toBe(51));
test("balanced statements across all sample records", () => {
  const all = [...seed(), inv];
  const b = balances(all);
  expect(b.assets).toBe(b.liabilities + b.capital + b.profit);
  for (const r of all)
    expect(entries(r).reduce((s, l) => s + l.value, 0)).toBe(0);
});
test("customer credit reverses GST and revenue", () => {
  const credit = validate(
    {
      ...base,
      id: "credit",
      Type: "Credit Notes",
      Invoice: "INV1",
      Reason: "Return",
    },
    [inv],
    "Owner",
  );
  expect(outstanding(inv, [credit])).toBe(0);
  expect(Object.values(balances([credit, inv]).b).every((n) => !n)).toBe(true);
});
test("refuses excess receipt", () =>
  expect(() =>
    validate(
      {
        id: "p",
        Type: "Payments Received",
        Customer: "Client",
        Invoice: "INV1",
        Amount: "237",
        Method: "Cash",
        Date: base.Date,
      },
      [inv],
      "Owner",
    ),
  ).toThrow(/exceeds/));
test("posting is immutable", () =>
  expect(() => validate(inv, [inv], "Owner", true)).toThrow(/locked/));
test("role protections", () => {
  expect(() => validate(base, [], "Viewer")).toThrow(/Permission/);
  expect(() =>
    validate({ ...base, Type: "Company profile" }, [], "Accountant"),
  ).toThrow(/Permission/);
});
test("journal accounts must differ", () =>
  expect(() =>
    entries({ Type: "Journals", Amount: "1", Debit: "Bank", Credit: "Bank" }),
  ).toThrow());
test("monthly schedule preserves anchor and payment terms", () => {
  expect(nextRun(base.Date, "Monthly", 1)).toBe("2026-02-28");
  expect(nextRun(base.Date, "Monthly", 2)).toBe("2026-03-31");
  const r = { ...base, Frequency: "Monthly", Run: "1" };
  expect(occurrence(r, "2026-02-27")).toBeNull();
  expect(occurrence(r, "2026-02-28")["Due date"]).toBe("2026-03-07");
  expect(
    occurrence({ ...r, "End date": "2026-02-01" }, "2026-03-01"),
  ).toBeNull();
});
test("paid access expires and falls back to trial or free", () => {
  expect(plan({ paidUntil: 3, trial: 2 }, 1).name).toBe("Pro");
  expect(plan({ trial: 2 }, 1).name).toBe("Trial");
  expect(plan({ trial: 2 }, 2).invoices).toBe(5);
});
