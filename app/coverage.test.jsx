import { postedRows } from "./posting";
import { repeatDraft } from "./coverage";
import { canRevise, currentRecords, purchaseCoverage } from "./coverage";
import { validate, reviseDraft } from "./policy";
import { balances } from "./books";
const line = { Item: "Roll", Quantity: "1.25", Rate: "100", Tax: "0" };
const draft = {
  id: "draft",
  Number: "1",
  Type: "Invoices",
  Customer: "A",
  Amount: "250",
  Date: "2026-01-01",
  "Due date": "2026-01-02",
  Supply: "Intra-state",
  Lines: JSON.stringify([line, line]),
  version: "1",
};
const bill = { Type: "Bills", Lines: draft.Lines, Date: "2026-01-01" };
const sent = { Type: "Documents", Dispatched: "draft", created: "123" };
const coverage = (...rows) => purchaseCoverage(rows, "2026-01-03")(draft);
test("requires a posted bill, even with an opening balance", () => {
  expect(
    coverage(
      { ...bill, Type: "Purchase Orders" },
      { Type: "Items", Name: "Roll", "Opening stock": "50" },
    )[0],
  ).toMatchObject({ missing: true, need: 2.5 });
  expect(coverage({ ...bill, Date: "2026-02-01" })[0].missing).toBe(true);
  expect(coverage({ Type: "Items", Name: "Roll", Kind: "Service" })).toEqual(
    [],
  );
});
test("combines quantities, reserves sent goods and releases voids", () => {
  const other = { ...draft, id: "other", Number: "2", SentAt: "123" };
  expect(coverage(bill, other)[0].short).toBe(2.5);
  expect(
    coverage(bill, other, { Type: "Credit Notes", Reversal: "other" }),
  ).toEqual([]);
  expect(
    coverage(bill, {
      ...bill,
      Type: "Vendor Credits",
      Lines: JSON.stringify([line]),
    })[0].short,
  ).toBe(1.25);
  expect(coverage(bill, draft, sent)).toEqual([]);
});
test.each(["Manual", "Email"])(
  "delivery validation blocks %s without a bill",
  (Method) => {
    const receipt = {
      ...sent,
      id: "receipt",
      Method,
      File: "data:text/plain;base64,QQ==",
      Date: "2026-01-01",
      Name: "Sent",
    };
    expect(() => validate(receipt, [draft], "Owner")).toThrow(/Purchase bill/);
    expect(validate(receipt, [draft, bill], "Owner").Dispatched).toBe("draft");
  },
);
test("draft revision changes total once and keeps old data", () => {
  const revised = reviseDraft(
    { ...draft, Lines: JSON.stringify([line]) },
    [draft],
    "Owner",
    "new",
  );
  const rows = currentRecords([draft, revised]);
  expect(balances(postedRows(rows)).b.Receivables).toBe(0);
  expect(
    balances(postedRows([...rows, { ...sent, Dispatched: revised.id }])).b
      .Receivables,
  ).toBe(12500);
  expect(draft.Amount).toBe("250");
  expect(() => reviseDraft(draft, rows, "Owner", "x")).toThrow();
});
test.each([
  sent,
  { Type: "Payments Received", Customer: "A", Invoice: "1", Amount: "1" },
])("linked documents lock edits", (record) => {
  expect(canRevise(draft, [draft, record])).toBe(false);
  expect(() => reviseDraft(draft, [draft, record], "Owner", "next")).toThrow();
});
test("clone has a fresh date and no old identifiers or sent state", () => {
  const copy = repeatDraft(
    { ...draft, Terms: "Net 15", SentAt: "1", File: "private" },
    [],
    "2026-12-31",
  );
  expect(copy).toMatchObject({
    Number: "",
    Date: "2026-12-31",
    "Due date": "2027-01-15",
    Lines: draft.Lines,
  });
  for (const k of ["id", "File", "SentAt", "version"])
    expect(copy[k]).toBeUndefined();
});
