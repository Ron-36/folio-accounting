import { validate } from "./policy";
import { balances } from "./books";
import { inventory } from "./operations";
const line = {
  Item: "A",
  Rate: "100",
  Quantity: "1",
  Tax: "18",
  Account: "Expenses",
};
const source = {
  Type: "Invoices",
  Number: "1",
  Customer: "X",
  Date: "2027-01-01",
  Supply: "Intra-state",
  Lines: JSON.stringify([line]),
  Amount: "118",
  id: "sale",
  SentAt: "1",
};
const bill = {
  ...source,
  Type: "Bills",
  Vendor: "V",
  Pricing: "Tax exclusive",
  id: "purchase",
};
const note = {
  Type: "Credit Notes",
  Invoice: "1",
  Customer: "X",
  id: "note",
  Date: source.Date,
  Supply: source.Supply,
  Reason: "Return",
  Number: "N",
  Lines: source.Lines,
};
const vendor = { ...note, Type: "Vendor Credits", Bill: "1", Vendor: "V" };
const save = (r, rows) => validate(r, rows, "Owner");
const change = (r, l) => ({ ...r, Lines: JSON.stringify([{ ...line, ...l }]) });
test.each([
  [source, note],
  [bill, vendor],
])("enforce linked lines on $Type", (doc, n) => {
  for (const l of [{ Quantity: "100", Rate: "1" }, { Item: "B" }, { Tax: "0" }])
    expect(() => save(change(n, l), [doc])).toThrow();
  const half = save(change(n, { Quantity: "0.5" }), [doc]);
  expect(() =>
    save(change({ ...n, Number: "2", id: "next" }, { Quantity: "0.6" }), [
      doc,
      half,
    ]),
  ).toThrow(/quantity/);
  const last = save(
    change({ ...n, Number: "2", id: "next" }, { Quantity: "0.5" }),
    [doc, half],
  );
  expect(Object.values(balances([doc, half, last]).b).every((v) => !v)).toBe(
    true,
  );
});
test("non-stock adjustment leaves stock unchanged", () => {
  const price = save(
    change({ ...note, Treatment: "Price adjustment" }, { Rate: "5" }),
    [source],
  );
  expect(
    inventory([{ Type: "Items", Name: "A" }, price], "2027-01-01").items[0][3],
  ).toBe(0);
});
test.each([
  [source, "Payments Received", { Customer: "X", Invoice: "1" }],
  [bill, "Payments Made", { Vendor: "V", Bill: "1" }],
])("reject allocations before source", (doc, Type, link) => {
  const p = {
    id: "p",
    Type,
    ...link,
    Amount: "118",
    Method: "Cash",
    Date: "2026-12-31",
  };
  expect(() => save(p, [doc])).toThrow(/before/);
  expect(save({ ...p, Date: source.Date }, [doc]).Amount).toBe("118");
});
