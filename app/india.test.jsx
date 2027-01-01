import { due, setupCheck, ready } from "./india";
import { validate } from "./policy";
import { entries, invoiceTotal, balances } from "./books";
const company = {
  Type: "Company profile",
  State: "Gujarat",
  Name: "Studio",
  Address: "Ahmedabad",
  Email: "demo@example.com",
};
const customer = { Type: "Customers", Name: "Buyer", State: "Gujarat" };
const item = { Type: "Items", "HSN/SAC": "5208", Name: "Fabric", Unit: "kg" };
const line = {
  HSN: "5208",
  Item: "Fabric",
  Quantity: "2",
  Rate: "500",
  Tax: "18",
  Code: "GST18 [18%]",
};
const row = {
  Type: "Invoices",
  id: "test",
  Number: "I-01",
  Customer: "Buyer",
  Date: "2028-02-14",
  Terms: "Net 15",
  "Due date": "2028-02-29",
  Lines: JSON.stringify([line]),
  Supply: "Intra-state",
};
const save = (changes = {}, contact = customer) =>
  validate({ ...row, ...changes }, [company, contact, item], "Owner");
test("profile gate", () => {
  expect(ready([company])).toBe(true);
  for (const type of [
    "Customers",
    "Items",
    "Invoices",
    "Payments Received",
    "Bills",
    "Inventory Adjustments",
  ])
    expect(() => setupCheck([{ ...company, Address: "" }], type)).toThrow();
});
test("terms cross calendar boundaries", () => {
  expect(due("2028-02-14", "Net 15")).toBe("2028-02-29");
  expect(due("2026-12-31", "Net 30")).toBe("2027-01-30");
  expect(due(row.Date, "Due on receipt")).toBe(row.Date);
  expect(() => save({ "Due date": row.Date })).toThrow(/terms/);
});
test("supply, stored customer and item checks", () => {
  expect(save().Amount).toBe("1180");
  expect(() => save({ Customer: "Unknown" })).toThrow();
  expect(() =>
    save({
      Lines: JSON.stringify([{ ...line, HSN: "5208", Item: "Unknown" }]),
    }),
  ).toThrow();
  expect(() => save({ Supply: "Inter-state" })).toThrow();
  expect(() =>
    save({}, { ...customer, "Default tax": "Non-taxable" }),
  ).toThrow();
});
test.each(["TDS", "TCS"])(
  "balanced %s with adjustment and rounding",
  (Withholding) => {
    const posted = save({
      Withholding,
      Percent: "1",
      Adjustment: "-1.65",
      Round: "yes",
    });
    expect(posted.Amount).toBe(Withholding === "TDS" ? "1168" : "1188");
    expect(entries(posted).reduce((n, l) => n + l.value, 0)).toBe(0);
    const b = balances([posted]);
    expect(b.assets).toBe(b.liabilities + b.profit);
  },
);
test("two line totals", () =>
  expect(invoiceTotal([line, { ...line, Tax: "5" }], row).gross).toBe(223000));
test("rejects an altered invoice code", () =>
  expect(() =>
    save({ Lines: JSON.stringify([{ ...line, HSN: "7878" }]) }),
  ).toThrow(/HSN/));
