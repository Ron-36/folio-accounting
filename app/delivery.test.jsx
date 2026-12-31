import { status, reverseInvoice } from "./delivery";
import { balances } from "./books";
import { validate } from "./policy";
const r = {
  id: "inv",
  Number: "INV1",
  Type: "Invoices",
  Customer: "A",
  Date: "2026-01-01",
  "Due date": "2026-01-10",
  Amount: "116",
  Supply: "Intra-state",
  Withholding: "TDS",
  Percent: "2",
  Lines: JSON.stringify([{ Item: "A", Rate: "100", Quantity: "1", Tax: "18" }]),
};
const sent = { Type: "Documents", Dispatched: r.id, created: "12345" };
const payment = {
  Type: "Payments Received",
  Invoice: "INV1",
  Customer: "A",
  Amount: "30",
};
test("unsent remains Draft until confirmed", () => {
  expect(status(r, [r], new Date("2026-02-01")).label).toBe("Draft");
});
test.each([
  ["2026-01-08T10:00Z", "Due in 2 days"],
  ["2026-01-10T17:31Z", "Due today · 1h left"],
  ["2026-01-10T18:30Z", "Overdue by 1 day"],
  ["2026-01-13T12:30Z", "Overdue by 3 days"],
])("IST cutoff %s", (d, label) =>
  expect(status(r, [sent], new Date(d)).label).toBe(label),
);
test("partial and complete payments", () => {
  expect(status(r, [sent, payment]).balance).toBe(8600);
  expect(status(r, [sent, { ...payment, Amount: "116" }]).label).toBe("Paid");
  expect(() => reverseInvoice(r, [payment], "cancel")).toThrow(/payments/);
});
test.each([true, false])(
  "reversal offsets every ledger and locks status %s",
  (issued) => {
    const rows = issued ? [r, sent] : [r];
    const credit = validate(
      { ...reverseInvoice(r, rows, "error"), id: "rev" },
      rows,
      "Owner",
    );
    expect(
      Object.values(balances([...rows, credit]).b).every((v) => v === 0),
    ).toBe(true);
    expect(status(r, [...rows, credit]).label).toBe(
      issued ? "Void" : "Deleted",
    );
    expect(() => reverseInvoice(r, [...rows, credit], "duplicate")).toThrow();
  },
);
