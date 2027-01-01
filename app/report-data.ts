import { movements } from "./valuation";
import {
  accounts,
  balances,
  linePart,
  entries,
  outstanding,
  paise,
  tax,
} from "./books";
import {
  chronological,
  inventory,
  register,
  gstColumns,
  gstr,
  gstHeader,
  rupees as rs,
  type Cells,
} from "./operations";
import type { Row } from "./model";

export const groups = {
  "Business overview": [
    "Profit and loss",
    "Balance sheet",
    "Cash movement",
    "Monthly performance",
  ],
  Sales: [
    "Invoice register",
    "Sales by customer",
    "Sales by item",
    "Sales by salesperson",
    "Credit notes",
  ],
  Inventory: [
    "Stock on hand",
    "Low stock",
    "Estimated stock value",
    "Stock movements",
    "Inventory adjustments",
    "Estimated margins by item",
  ],
  Receivables: [
    "Outstanding invoices",
    "Receivables ageing",
    "Overdue invoices",
  ],
  "Purchases and expenses": [
    "Bill register",
    "Purchases by vendor",
    "Purchases by item",
    "Vendor credits",
    "Expense register",
    "Expenses by category",
  ],
  Payables: ["Outstanding bills", "Payables ageing", "Overdue bills"],
  Payments: [
    "Payments received",
    "Payments made",
    "Receipts by method",
    "Disbursements by method",
  ],
  Taxes: [
    "GST summary",
    "GSTR-1 working papers",
    "Purchase GST register",
    "Sales by HSN/SAC",
    "TDS and TCS balances",
  ],
  Accountant: ["Trial balance", "Journal", "Ledger", "Transaction register"],
};
export const catalog = Object.entries(groups).flatMap(([group, names]) =>
  names.map((name) => ({ group, name })),
);
export const snapshot = (name: string) =>
  [
    "Balance sheet",
    "Trial balance",
    "Stock on hand",
    "Low stock",
    "Estimated stock value",
    "TDS and TCS balances",
  ].includes(name) || /ageing|^Outstanding|^Overdue/.test(name);
export function fyStart(day: string) {
  return +day.slice(0, 4) - (+day.slice(5, 7) < 4 ? 1 : 0) + "-04-01";
}
export type Result = { columns: string[]; lines: Cells[]; note: string };
const table = (headers: string, lines: Cells[], note = ""): Result => ({
  columns: headers.split("|"),
  lines,
  note,
});
const profitNote =
  "Moving-average cost applies to valued goods. Legacy purchases retain their posted expense.";
function totals(data: [string, number][], label: string) {
  const sums = new Map<string, number>();
  for (const [key, value] of data) sums.set(key, (sums.get(key) || 0) + value);
  return table(
    label + "|Amount INR",
    Array.from(sums, ([key, n]) => [key, rs(n)]).sort(
      (a, b) => Number(b[1]) - Number(a[1]),
    ),
  );
}
// Input is the company's posted records. Retain masters for inventory and GST.
export function report(
  name: string,
  rows: Row[],
  start: string,
  end: string,
  account = "Bank",
): Result {
  const asOf = rows.filter((x) => x.Date && x.Date <= end).sort(chronological);
  const period = asOf.filter((x) => x.Date >= start);
  const of = (type: string) => period.filter((x) => x.Type === type);
  const through = () => balances(asOf);
  const journal = () => period.flatMap(entries);
  const sale = ![
    ...groups.Payables,
    ...groups["Purchases and expenses"],
    "Payments made",
    "Disbursements by method",
  ].includes(name);
  const party = sale ? "Customer" : "Vendor",
    doc = sale ? "Invoices" : "Bills",
    credit = sale ? "Credit Notes" : "Vendor Credits";
  const payment = sale ? "Payments Received" : "Payments Made";
  const commercial = period.filter((x) => x.Type === doc || x.Type === credit);
  const sign = (x: Row) => (x.Type === credit ? -1 : 1);
  switch (name) {
    case "Profit and loss": {
      const { b, profit } = balances(period);
      return table(
        "Account|Amount INR",
        [
          ["Revenue", rs(-b.Sales)],
          ["Purchases and variances", rs(b.Purchases)],
          ["Cost of goods sold", rs(b.COGS)],
          ["Expenses", rs(b.Expenses)],
          ["Net profit", rs(profit)],
        ],
        profitNote,
      );
    }
    case "Balance sheet": {
      const a = through();
      return table(
        "Account|Amount INR",
        [
          ...[
            ...accounts.slice(0, 5),
            "Inventory",
            "Vendor advances",
            "TDS receivable",
            "TCS receivable",
          ].map((k) => [k, rs(a.b[k])]),
          ["Total assets", rs(a.assets)],
          ...[
            ...accounts.slice(5, 9),
            "Customer advances",
            "TCS payable",
            "TDS payable",
            "RCM payable",
            "Capital",
          ].map((k) => [k, rs(-a.b[k])]),
          ["Cumulative profit", rs(a.profit)],
          ["Liabilities and equity", rs(a.capital + a.liabilities + a.profit)],
        ],
        profitNote,
      );
    }
    case "Cash movement": {
      const opening = balances(asOf.filter((x) => x.Date < start)).b.Bank;
      const flows = journal()
        .filter((x) => x.account === "Bank")
        .map((x) => x.value);
      const incoming = flows.reduce((a, b) => a + Math.max(0, b), 0),
        out = flows.reduce((a, b) => a + Math.max(0, -b), 0);
      return table(
        "Movement|Amount INR",
        [
          ["Opening balance", rs(opening)],
          ["Money in", rs(incoming)],
          ["Money out", rs(out)],
          ["Net movement", rs(incoming - out)],
          ["Closing balance", rs(opening + incoming - out)],
        ],
        "Includes cash and bank transactions posted to the Bank account.",
      );
    }
    case "Monthly performance": {
      const months = [...new Set(journal().map((x) => x.date.slice(0, 7)))];
      return table(
        "Month|Revenue|Purchases and COGS|Expenses|Net profit",
        months.map((m) => {
          const { b, profit } = balances(
            period.filter((x) => x.Date.startsWith(m)),
          );
          return [
            m,
            rs(-b.Sales),
            rs(b.Purchases + b.COGS),
            rs(b.Expenses),
            rs(profit),
          ];
        }),
        profitNote,
      );
    }
    case "Invoice register":
    case "Bill register":
      return table(
        "Date|Number|" + party + "|Due date|Total INR|Open INR",
        of(doc).map((x) => [
          x.Date,
          x.Number,
          x[party],
          x["Due date"],
          +x.Amount,
          rs(outstanding(x, asOf)),
        ]),
        "Open amounts include linked payments and credits through the end date.",
      );
    case "Credit notes":
    case "Vendor credits":
      return table(
        "Date|Number|" + party + "|Against|Reason|Amount INR",
        of(credit).map((x) => [
          x.Date,
          x.Number,
          x[party],
          x.Invoice || x.Bill || "",
          x.Reason,
          +x.Amount,
        ]),
      );
    case "Sales by customer":
    case "Purchases by vendor":
    case "Sales by salesperson": {
      const key = name.endsWith("salesperson") ? "Salesperson" : party;
      return {
        ...totals(
          commercial.map((x) => [
            x[key] ||
              asOf.find((i) => i.Type === doc && i.Number === x.Invoice)?.[
                key
              ] ||
              "Unassigned",
            sign(x) * paise(x.Amount),
          ]),
          key,
        ),
        note: "Document totals including tax, less credits.",
      };
    }
    case "Sales by item":
    case "Purchases by item":
    case "Sales by HSN/SAC": {
      const hsn = name.endsWith("SAC"),
        map = new Map<
          string,
          { key: string; unit: string; qty: number; base: number; gst: number }
        >();
      for (const x of commercial)
        for (const [i, l] of (JSON.parse(x.Lines) as Row[]).entries()) {
          const key = (hsn ? l.HSN : l.Item) || "Unspecified",
            unit = l.Unit || "",
            id = JSON.stringify([key, unit]);
          const sum = map.get(id) || { key, unit, qty: 0, base: 0, gst: 0 };
          const t = linePart(l, x, i);
          if (x.Treatment !== "Price adjustment")
            sum.qty += sign(x) * paise(l.Quantity);
          sum.base += sign(x) * t.base;
          sum.gst += sign(x) * (t.cgst + t.sgst + t.igst);
          map.set(id, sum);
        }
      return table(
        (hsn ? "HSN/SAC" : "Item") + "|Unit|Quantity|Base INR|GST INR",
        [...map.values()].map((x) => [
          x.key,
          x.unit,
          rs(x.qty),
          rs(x.base),
          rs(x.gst),
        ]),
        "Net of credits. Excludes document-level adjustments and withholding.",
      );
    }
    case "Inventory adjustments":
      return table(
        "Date|Item|Quantity change|Reason",
        of("Inventory Adjustments").map((x) => [
          x.Date,
          x.Item,
          +x["Quantity change"],
          x.Reason,
        ]),
      );
    case "Estimated stock value": {
      const valued = asOf.flatMap(movements);
      const costs = new Map(
        rows.filter((x) => x.Type === "Items").map((x) => [x.Name, x.Cost]),
      );
      const lines: Cells[] = inventory(rows, end).items.map(
        ([key, sku, unit, qty]) => {
          const changes = valued.filter((x) => x.item === key);
          if (changes.length) {
            const total = changes.reduce((n, x) => n + x.value, 0);
            const units = changes.reduce((n, x) => n + x.qty, 0);
            return [
              key,
              sku,
              unit,
              qty,
              units === Math.round(+qty * 100)
                ? units
                  ? rs(Math.round((total * 100) / units))
                  : 0
                : "Legacy quantity",
              rs(total),
            ];
          }
          const cost = costs.get(String(key));
          return [
            key,
            sku,
            unit,
            qty,
            cost ? Number(cost) : "Missing cost",
            cost ? rs(Math.round(Number(qty) * paise(cost))) : "",
          ];
        },
      );
      const sum = lines.reduce(
        (total, row) => total + Math.round(Number(row[5]) * 100),
        0,
      );
      if (lines.length)
        lines.push(["Total priced items", "", "", "", "", rs(sum)]);
      return table(
        "Item|SKU|Unit|On hand|Unit cost INR|Value INR",
        lines,
        "Valued items use posted carrying amounts. Unmigrated items use estimated master costs outside the ledger.",
      );
    }
    case "Stock on hand":
    case "Low stock":
    case "Stock movements":
    case "Estimated margins by item": {
      const data = inventory(rows, end, start);
      if (name === "Stock movements")
        return table(
          "Date|Item|Type|Reference|In|Out|Balance|Unit",
          data.movements,
        );
      if (name.startsWith("Estimated"))
        return table(
          "Item|Bought|Net cost|Sold|Revenue|Unit cost|Profit|Margin %",
          data.margins,
          "Posted COGS where available. Other margins use estimated period or item cost. Excludes GST.",
        );
      return table(
        "Item|SKU|Unit|On hand|Reorder level|Status",
        name === "Low stock" ? data.low : data.items,
      );
    }
    case "Outstanding invoices":
    case "Outstanding bills":
    case "Overdue invoices":
    case "Overdue bills":
    case "Receivables ageing":
    case "Payables ageing": {
      const ageing = name.endsWith("ageing"),
        buckets = new Map<string, number[]>(),
        lines: Cells[] = [];
      for (const x of asOf.filter((x) => x.Type === doc)) {
        const left = outstanding(x, asOf),
          days = (Date.parse(end) - Date.parse(x["Due date"])) / 86400000;
        if (left <= 0 || (name.startsWith("Overdue") && days <= 0)) continue;
        const b = buckets.get(x[party]) || [0, 0, 0, 0, 0, 0];
        b[
          days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4
        ] += left;
        b[5] += left;
        buckets.set(x[party], b);
        lines.push([
          x[party],
          x.Number,
          x["Due date"],
          Math.max(0, days),
          +x.Amount,
          rs(left),
        ]);
      }
      const note =
        "Open documents only. Excludes unallocated payments, opening balances and manual journals.";
      return ageing
        ? table(
            party + "|Not overdue|1–30 days|31–60|61–90|91+|Total INR",
            [...buckets].map(([k, b]) => [k, ...b.map(rs)]),
            note,
          )
        : table(
            party + "|Number|Due date|Days late|Total INR|Open INR",
            lines,
            note,
          );
    }
    case "Expense register":
      return table(
        "Date|Vendor|Category|Method|Amount INR",
        of("Expenses").map((x) => [
          x.Date,
          x.Vendor || "",
          x.Category,
          x.Method,
          +x.Amount,
        ]),
      );
    case "Expenses by category":
      return totals(
        of("Expenses").map((x) => [x.Category, paise(x.Amount)]),
        "Category",
      );
    case "Payments made":
    case "Payments received":
      return table(
        "Date|" + party + "|Against|Method|Reference|Amount INR",
        of(payment).map((x) => [
          x.Date,
          x[party],
          x.Invoice || x.Bill || "Unallocated",
          x.Method,
          x.Reference || "",
          +x.Amount,
        ]),
      );
    case "Receipts by method":
    case "Disbursements by method":
      return totals(
        of(payment).map((x) => [x.Method, paise(x.Amount)]),
        "Method",
      );
    case "GST summary": {
      const { b } = balances(period);
      return table(
        "Tax|Output|Input|Difference",
        ["CGST", "SGST", "IGST"].map((k) => [
          k,
          rs(-b["Output " + k]),
          rs(b["Input " + k]),
          rs(-b["Output " + k] - b["Input " + k]),
        ]),
        "Ledger comparison only. Review reverse charge and input credit eligibility before filing.",
      );
    }
    case "GSTR-1 working papers":
      return {
        columns: gstHeader,
        lines: gstr(rows, start, end),
        note: "Review classifications before filing. Document value appears on the first line only.",
      };
    case "Purchase GST register":
      return {
        columns: gstColumns,
        lines: register(rows, true, start, end),
        note: "Bills less vendor credits. Verify against GSTR-2B.",
      };
    case "TDS and TCS balances":
    case "Trial balance": {
      const { b } = through();
      const list = accounts.filter(
        (k) => name === "Trial balance" || /^T[CD]S/.test(k),
      );
      const lines: Cells[] = list.map((k) => [
        k,
        rs(Math.max(0, b[k])),
        rs(Math.max(0, -b[k])),
      ]);
      if (name === "Trial balance")
        lines.push([
          "Total",
          ...[1, -1].map((d) =>
            rs(list.reduce((s, k) => s + Math.max(0, b[k] * d), 0)),
          ),
        ]);
      return table("Account|Debit INR|Credit INR", lines);
    }
    case "Journal":
      return table(
        "Date|Reference|Account|Debit INR|Credit INR",
        journal().map((l) => [
          l.date,
          l.ref,
          l.account,
          rs(Math.max(l.value, 0)),
          rs(Math.max(-l.value, 0)),
        ]),
      );
    case "Ledger": {
      let value = balances(asOf.filter((x) => x.Date < start)).b[account];
      const lines: Cells[] = [[start, "Opening", "", "", rs(value)]];
      for (const l of journal().filter((x) => x.account === account)) {
        value += l.value;
        lines.push([
          l.date,
          l.ref,
          rs(Math.max(0, l.value)),
          rs(Math.max(0, -l.value)),
          rs(value),
        ]);
      }
      return table(
        "Date|Reference|Debit|Credit|Balance INR",
        lines,
        "Debit balances are positive. Credit balances are negative.",
      );
    }
    case "Transaction register":
      return table(
        "Date|Type|Reference|Party|Amount INR",
        period
          .filter((x) => x.Amount && entries(x).length)
          .map((x) => [
            x.Date,
            x.Type,
            x.Number || x.Reference || "",
            x.Customer || x.Vendor || "",
            +x.Amount,
          ]),
      );
    default:
      throw Error("Unknown report");
  }
}
