import samples from "./demo/invoices/samples.json";
import { currentRecords } from "./coverage";
import { postedRows } from "./posting";
import { catalog, report, fyStart } from "./report-data";
import { csv } from "./report-export";
// The invoice-only preview omits vendor payments. Reproduce the two payments from the five-company test.
const rows = postedRows(currentRecords(samples[0])).concat(
  ["590", "90"].map((Amount, i) => ({
    Type: "Payments Made",
    Vendor: "Vendor 1",
    Bill: "B-" + (i + 1),
    Date: "2027-01-01",
    Amount,
    Method: "Bank transfer",
    id: "pay-" + i,
  })),
);
const view = (name, start = "2026-04-01", end = "2027-01-01") =>
  report(name, rows, start, end).lines;
test.each(catalog)(
  "$name has consistent columns including empty books",
  ({ name }) => {
    for (const data of [rows, []]) {
      const { columns, lines } = report(name, data, "2026-04-01", "2027-01-01");
      for (const line of lines) {
        expect(line).toHaveLength(columns.length);
        expect(
          line.every((x) => typeof x === "string" || Number.isFinite(x)),
        ).toBe(true);
      }
    }
  },
);
test("registers and journals agree on the posted amounts", () => {
  expect(
    view("Invoice register")
      .map((x) => x[4])
      .sort(),
  ).toEqual([354, 472]);
  expect(view("Bill register").map((x) => x[4])).toEqual([590, 590]);
  expect(view("Outstanding invoices")[0].at(-1)).toBe(254);
  expect(view("Outstanding bills")[0].at(-1)).toBe(500);
  expect(view("Profit and loss").at(-1)).toEqual(["Net profit", -300]);
  expect(view("Cash movement").at(-1)).toEqual(["Closing balance", -108]);
  const sheet = new Map(view("Balance sheet"));
  expect(sheet.get("Total assets")).toBe(sheet.get("Liabilities and equity"));
  const [, debit, credit] = view("Trial balance").at(-1);
  expect(debit).toBe(credit);
  expect(debit).toBeGreaterThan(0);
  expect(
    view("Stock on hand")
      .map((r) => r[3])
      .sort(),
  ).toEqual([4, 7]);
  expect(view("GST summary")[0]).toEqual(["CGST", 63, 90, -27]);
});
test("balances carry forward and exclude future receipts", () => {
  expect(fyStart("2027-03-31")).toBe("2026-04-01");
  expect(fyStart("2027-04-01")).toBe("2027-04-01");
  expect(
    view("Receivables ageing", "2027-02-01", "2027-02-16")[0].slice(1),
  ).toEqual([0, 0, 254, 0, 0, 254]);
  const later = rows.map((r) =>
    r.Type === "Payments Received" ? { ...r, Date: "2027-02-01" } : r,
  );
  expect(
    report("Outstanding invoices", later, "2027-01-01", "2027-01-31")
      .lines.map((x) => x.at(-1))
      .sort(),
  ).toEqual([354, 472]);
  expect(view("Ledger", "2027-02-01", "2027-02-02")[0].at(-1)).toBe(-108);
});
test("CSV quotes cells and neutralises spreadsheet formula text", () => {
  expect(csv([['a,"b"', "=1+2", -5]])).toBe('\uFEFF"a,""b""","\'=1+2","-5"');
});

test("estimated stock uses saved unit cost after damage and sales", () => {
  expect(view("Estimated stock value").at(-1).at(-1)).toBe(550);
});
