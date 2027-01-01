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
test.each([
  ["Payments Received", "Customers", "Customer", "Customer advances", -1000],
  ["Payments Made", "Vendors", "Vendor", "Vendor advances", 1000],
])(
  "unallocated %s is a separate advance",
  (Type, master, party, account, value) => {
    const payment = {
      id: "p",
      Type,
      [party]: "X",
      Amount: "10",
      Method: "Cash",
      Date: "2026-12-31",
    };
    expect(() => save(payment, [])).toThrow(/party/);
    const advance = save(payment, [{ Type: master, Name: "X" }]);
    expect(balances([advance]).b).toMatchObject({
      [account]: value,
      Receivables: 0,
      Payables: 0,
    });
  },
);
test("GST rounding residual clears on last partial return", () => {
  const original = { ...change(source, { Rate: "0.06" }), Amount: "0.08" };
  const first = save(change(note, { Rate: "0.06", Quantity: "0.5" }), [
    original,
  ]);
  const last = save(
    change(
      { ...note, id: "second", Number: "N2" },
      { Rate: "0.06", Quantity: "0.5" },
    ),
    [original, first],
  );
  expect(
    Object.values(balances([original, first, last]).b).every((x) => !x),
  ).toBe(true);
});
import { render, fireEvent, screen } from "@testing-library/react";
import { Editor } from "./editor";
test("credit editor fills original lines and displays quantity errors", async () => {
  const rows = [source, { Type: "Customers", Name: "X", id: "buyer" }];
  const { container } = render(
    <Editor
      initial={{ ...note, id: "", Invoice: "", Lines: "" }}
      rows={rows}
      close={() => {}}
      save={(r) => save({ ...r, id: "credit" }, rows)}
    />,
  );
  fireEvent.change(screen.getByLabelText("Invoice *"), {
    target: { value: "1" },
  });
  expect(screen.getByLabelText("Rate").value).toBe("100");
  fireEvent.change(screen.getByLabelText("Quantity"), {
    target: { value: "100" },
  });
  fireEvent.submit(container.querySelector("form"));
  expect((await screen.findByRole("alert")).textContent).toMatch(/quantity/);
});
