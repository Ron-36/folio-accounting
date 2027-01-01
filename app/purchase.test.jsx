import { validate } from "./policy";
import { entries, balances } from "./books";
import { render, screen, fireEvent } from "@testing-library/react";
import { PurchaseEditor } from "./purchase-editor";
const vendor = {
  Type: "Vendors",
  Name: "Textiles",
  State: "Gujarat",
  "Payment terms": "Net 15",
};
const item = {
  Type: "Items",
  "HSN/SAC": "5208",
  Name: "Cloth",
  Rate: "140",
  Cost: "100",
  "Tax %": "18",
};
const rows = [vendor, item, { Type: "Company profile", State: "Gujarat" }];
const line = {
  HSN: "5208",
  Item: "Cloth",
  Rate: "100",
  Tax: "18",
  Code: "GST18 [18%]",
  Quantity: "2",
  Account: "Purchases",
};
function post(changes = {}, l = line) {
  return validate(
    {
      id: "test",
      Type: "Bills",
      Vendor: "Textiles",
      Number: "B1",
      Source: "Gujarat",
      Destination: "Gujarat",
      Date: "2026-12-31",
      "Due date": "2027-01-15",
      Terms: "Net 15",
      Supply: "Intra-state",
      Pricing: "Tax exclusive",
      DiscountMode: "Transaction discount",
      Lines: JSON.stringify([l]),
      ...changes,
    },
    rows,
    "Owner",
  );
}
test.each([
  [{}, 236],
  [{ Destination: "Kerala", Discount: "10" }, 212.4],
  [{ Pricing: "Tax inclusive" }, 200],
  [{ Reverse: "yes" }, 200],
  [{ Withholding: "TDS", Percent: "2", Adjustment: "-1" }, 231],
  [{ Withholding: "TCS", Percent: "1" }, 238],
])("balanced bill %j", (data, amount) => {
  const record = post(data);
  expect(+record.Amount).toBe(amount);
  expect(entries(record).reduce((n, l) => n + l.value, 0)).toBe(0);
  const result = balances([record]);
  expect(result.assets).toBe(result.liabilities + result.profit);
});
test("line discounts, expense account and interstate GST", () => {
  const r = post(
    { DiscountMode: "Line discount", Destination: "Kerala" },
    { ...line, Discount: "10", Account: "Expenses" },
  );
  expect(balances([r]).b).toMatchObject({
    "Input IGST": 3240,
    Expenses: 18000,
    Purchases: 0,
  });
});
test("bill rejects missing records and mismatched rates", () => {
  expect(() => post({ Vendor: "Missing" })).toThrow(/vendor/);
  expect(() => post({}, { ...line, HSN: "5208", Item: "Missing" })).toThrow(
    /item/,
  );
  expect(() => post({}, { ...line, Tax: "12" })).toThrow(/GST/);
});
test("saved vendor and item drive bill defaults", () => {
  render(<PurchaseEditor initial={{ Type: "Bills" }} rows={rows} />);
  const choose = (name, value) =>
    fireEvent.change(screen.getByLabelText(name), { target: { value } });
  choose(/Vendor name/, "Textiles");
  choose(/Item 1/, "Cloth");
  expect(screen.getByLabelText(/Payment terms/).value).toBe("Net 15");
  expect(screen.getByLabelText(/Source of supply/).value).toBe("Gujarat");
  expect(screen.getByLabelText(/Rate/).value).toBe("100");
  expect(screen.getByLabelText(/GST \*/).value).toBe("GST18 [18%]");
});
test("rejects an altered bill code", () =>
  expect(() => post({}, { ...line, HSN: "7878" })).toThrow(/HSN/));
test.each([
  {},
  { Reverse: "yes", Withholding: "TDS", Percent: "2", Adjustment: "-1" },
  { Pricing: "Tax inclusive", Withholding: "TCS", Percent: "1" },
])("vendor credit clears discounted expenses %j", (options) => {
  const bill = post(
    { ...options, DiscountMode: "Line discount" },
    { ...line, Discount: "10", Account: "Expenses" },
  );
  const credit = validate(
    {
      id: "return",
      Type: "Vendor Credits",
      Bill: "B1",
      Vendor: bill.Vendor,
      Date: bill.Date,
      Number: "C1",
      Reason: "Return",
      Supply: bill.Supply,
      Lines: bill.Lines,
    },
    [...rows, bill],
    "Owner",
  );
  expect(Object.values(balances([bill, credit]).b).every((n) => !n)).toBe(true);
});
