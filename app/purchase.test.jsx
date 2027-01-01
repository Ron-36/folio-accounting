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
import { report } from "./report-data";
import { inventory } from "./operations";
test("stock asset, moving average, sale, return and loss roll forward", () => {
  const one = post(),
    two = { ...post({ Number: "B2" }, { ...line, Rate: "200" }), id: "second" };
  const books = [...rows, one, two];
  expect(balances(books)).toMatchObject({ profit: 0, b: { Inventory: 60000 } });
  const sale = require("./valuation").postedInvoice(
    {
      Type: "Invoices",
      id: "sale",
      Number: "I",
      Customer: "X",
      Date: "2027-01-01",
      Supply: one.Supply,
      Amount: "236",
      Lines: one.Lines,
      SentAt: "1",
    },
    books,
  );
  books.push(sale);
  expect(balances(books)).toMatchObject({
    profit: -10000,
    b: { Inventory: 30000, COGS: 30000 },
  });
  expect(
    new Map(
      report("Balance sheet", books, "2026-01-01", "2026-12-31").lines,
    ).get("Inventory"),
  ).toBe(600);
  const credit = validate(
    {
      id: "cn",
      Number: "C1",
      Customer: "X",
      Invoice: "I",
      Type: "Credit Notes",
      Supply: one.Supply,
      Date: sale.Date,
      Lines: JSON.stringify([{ ...line, Quantity: "1" }]),
      Reason: "Return",
    },
    books,
    "Owner",
  );
  books.push(credit);
  expect(balances(books).b).toMatchObject({ COGS: 15000, Inventory: 45000 });
  expect(inventory(books, sale.Date).items[0][3]).toBe(3);
  expect(() =>
    validate(
      {
        id: "back",
        Type: "Inventory Adjustments",
        Item: "Cloth",
        Date: one.Date,
        "Quantity change": "-1",
        Reason: "Damage",
      },
      books,
      "Owner",
    ),
  ).toThrow(/later stock/);
});
test("opening stock, adjustment and period lock", () => {
  const opening = validate(
    {
      ...item,
      Kind: "Goods",
      SKU: "A",
      Unit: "m",
      id: "cloth",
      "Opening stock": "3",
      "Opening date": "2025-01-01",
    },
    [],
    "Owner",
  );
  const loss = validate(
    {
      id: "loss",
      Type: "Inventory Adjustments",
      Date: "2025-01-02",
      Item: "Cloth",
      "Quantity change": "-1",
      Reason: "Damage",
    },
    [opening],
    "Owner",
  );
  expect(balances([opening, loss])).toMatchObject({
    capital: 30000,
    assets: 20000,
    profit: -10000,
  });
  const company = {
    Type: "Company profile",
    Name: "Company",
    Email: "a@example.org",
    id: "company",
    "Closed through": "2025-01-31",
  };
  expect(() =>
    validate({ ...loss, id: "again" }, [opening, company], "Accountant"),
  ).toThrow(/closed/);
  expect(() =>
    validate({ ...company, "Closed through": "" }, [company], "Owner"),
  ).toThrow(/backwards/);
});
test("vendor return cannot take units already issued", () => {
  const bill = post();
  const sale = require("./valuation").postedInvoice(
    {
      Type: "Invoices",
      Customer: "X",
      Number: "I",
      Date: bill.Date,
      Supply: bill.Supply,
      Amount: "236",
      Lines: bill.Lines,
      SentAt: "1",
      id: "sold",
    },
    [...rows, bill],
  );
  expect(() =>
    validate(
      {
        Type: "Vendor Credits",
        id: "vc",
        Bill: "B1",
        Vendor: bill.Vendor,
        Number: "VC",
        Reason: "Return",
        Date: bill.Date,
        Supply: bill.Supply,
        Lines: bill.Lines,
      },
      [...rows, bill, sale],
      "Owner",
    ),
  ).toThrow(/stock/);
});
