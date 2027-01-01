import {
  inventory,
  statement,
  register,
  reconcile,
  gstr,
  reminders,
  reminderLinks,
} from "./operations";
import { numbering, postedRows, checkPosting } from "./posting";
const item = {
  Type: "Items",
  Name: "Fabric",
  SKU: "A",
  Unit: "m",
  "Opening stock": "2",
  "Reorder level": "3",
};
const line = { Item: "Fabric", Quantity: "2", Rate: "100", Tax: "18" };
const inv = {
  Type: "Invoices",
  Date: "2026-04-02",
  Number: "INV/26-27/00009",
  Customer: "A",
  "Due date": "2026-04-17",
  Amount: "236",
  id: "i",
  Supply: "Intra-state",
  Lines: JSON.stringify([line]),
};
const sent = { Type: "Documents", Dispatched: "i", created: "123" };
const bill = {
  Type: "Bills",
  Number: "B",
  Vendor: "Vendor",
  Date: "2026-04-01",
  Amount: "118",
  Supply: "Intra-state",
  Lines: JSON.stringify([{ ...line, Rate: "50" }]),
};
const pay = {
  Type: "Payments Received",
  Customer: "A",
  Date: "2026-04-15",
  Invoice: inv.Number,
  Amount: "36",
  Reference: "R",
};
const start = "2026-04-01",
  end = "2026-04-30";
test("April numbering resets and skips reserved numbers", () => {
  expect(numbering(start, [inv])).toBe("INV/26-27/10");
  expect(numbering("2027-03-31", [inv])).toBe("INV/26-27/10");
  expect(numbering("2027-04-01", [inv])).toBe("INV/27-28/1");
});
test("draft stays out of all posted reports until dispatch", () => {
  const rows = postedRows([inv, item, bill]);
  expect(rows).not.toContain(inv);
  expect(inventory(rows, end).items[0][3]).toBe(4);
  expect(gstr(rows, start, end)).toHaveLength(0);
  expect(() => checkPosting(pay, [inv])).toThrow();
  expect(postedRows([inv, sent])).toContain(inv);
});
test("stock, alerts, net cost and profit include adjustments", () => {
  const data = inventory(
    [
      item,
      bill,
      inv,
      {
        Type: "Inventory Adjustments",
        Item: "Fabric",
        Date: end,
        "Quantity change": "-1",
      },
    ],
    end,
  );
  expect(data.low[0][3]).toBe(1);
  expect(data.margins[0].slice(2)).toEqual([100, 2, 200, 50, 100, "50.00%"]);
});
test("statements include earlier balances and linked payments", () => {
  const s = statement([inv, pay], "Customers", "A", "2026-04-12", end);
  expect([s.opening, s.balance, s.overdue]).toEqual([23600, 20000, 20000]);
  expect(
    statement(
      [
        bill,
        {
          Type: "Vendors",
          Name: "Vendor",
          Date: start,
          "Opening balance": "2",
        },
      ],
      "Vendors",
      "Vendor",
      start,
      end,
    ).balance,
  ).toBe(12000);
});
test("rate-wise GST totals and bank amounts", () => {
  expect(gstr([inv], start, end)[0].slice(-5)).toEqual([200, 18, 18, 0, 236]);
  expect(register([pay], false, start, end)[0]).toEqual([pay.Date, "R", 36]);
  expect(register([bill], true, start, end)[0].slice(-4)).toEqual([
    100, 9, 9, 0,
  ]);
});
test("each bank line is matched at most once", () => {
  const a = [start, "A", 10],
    b = [start, "B", 15];
  expect(
    reconcile([a, a, b], [a, [start, "B", 20], [end, "C", 4]], false).map(
      (x) => x[0],
    ),
  ).toEqual(["Matched", "Books only", "Mismatch", "Import only"]);
});
test("GST matches require a tax split and GSTIN", () => {
  const a = ["24TEST", "B", start, 100, 9, 9, 0];
  expect(reconcile([a], [[...a.slice(0, 4), 0, 0, 18]], true)[0][0]).toBe(
    "Mismatch",
  );
});
test("reminders only request the remaining balance", () => {
  expect(reminderLinks(inv, [pay]).message).toContain("200.00");
  expect(reminders([inv, { ...pay, Amount: "236" }], end)).toHaveLength(0);
});

test("continues plain invoice IDs in their Indian financial year only", () => {
  const rows = [1, 2, 3, 4].map((n) => ({
    ...inv,
    Date: "2027-01-01",
    Number: "INV-" + n,
  }));
  rows.push(
    { ...inv, Date: "2026-03-31", Number: "INV-50" },
    { ...inv, Type: "Bills", Number: "INV-51" },
  );
  expect(numbering("2027-01-02", rows)).toBe("INV/26-27/5");
  expect(numbering("2027-04-01", rows)).toBe("INV/27-28/1");
  expect(
    numbering("2026-04-01", [...rows, inv, { ...inv, Number: "INV/26-27/10" }]),
  ).toBe("INV/26-27/11");
});

test("counts the previous slash-year format alongside unpadded serials", () => {
  expect(numbering("2027-03-31", [{ ...inv, Number: "INV/26/27-5" }])).toBe(
    "INV/26-27/6",
  );
  expect(
    numbering("2027-04-01", [
      { ...inv, Number: "INV/27-28/1", Date: "2027-04-01" },
    ]),
  ).toBe("INV/27-28/2");
});
test("GST working paper keeps withholding separate from invoice value", () => {
  const invoice = { ...inv, Amount: "232", Withholding: "TDS", Percent: "2" };
  expect(gstr([invoice], start, end)[0].at(-1)).toBe(236);
});
