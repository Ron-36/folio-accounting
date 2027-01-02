import { movements as costMovements } from "./valuation";
import { Row } from "./model";
import { linePart, entries, invoiceTotal, outstanding, paise } from "./books";
import { todayIST } from "./delivery";

export const pages = [
  "Stock ledger",
  "Party statements",
  "Margins",
  "Payment reminders",
  "GST reconciliation",
  "GSTR-1",
  "Bank reconciliation",
];
export type Cells = (string | number)[];
export const rupees = (n: number) => Number((n / 100).toFixed(2));
export const chronological = (a: Row, b: Row) =>
  a.Date.localeCompare(b.Date) ||
  Number(a.PostedAt || a.created || 0) - Number(b.PostedAt || b.created || 0);
const docLines = (r: Row): Row[] => JSON.parse(r.Lines || "[]");
export function inventory(rows: Row[], end = todayIST(), start = "") {
  const movements: Cells[] = [],
    items: Cells[] = [],
    margins: Cells[] = [];
  const docs = rows
    .filter(
      (r) =>
        r.Date <= end &&
        [
          "Bills",
          "Vendor Credits",
          "Invoices",
          "Credit Notes",
          "Inventory Adjustments",
        ].includes(r.Type),
    )
    .sort(chronological);
  for (const item of rows.filter((r) => r.Type === "Items")) {
    const service = item.Kind === "Service";
    let qty = item.Date > end ? 0 : Number(item["Opening stock"] || 0),
      bought = 0,
      cost = 0,
      sold = 0,
      revenue = 0;
    let opening = qty;
    const lines: Cells[] = [];
    for (const r of docs) {
      const purchase = ["Bills", "Vendor Credits"].includes(r.Type);
      const sign = ["Credit Notes", "Vendor Credits"].includes(r.Type) ? -1 : 1;
      const adjustment = r.Type === "Inventory Adjustments";
      let delta = 0;
      if (adjustment && r.Item === item.Name) delta = +r["Quantity change"];
      if (!adjustment)
        for (const [i, l] of docLines(r).entries()) {
          if (
            l.Item !== item.Name ||
            (purchase && r.Stock && l.Account === "Expenses")
          )
            continue;
          const units =
            r.Treatment === "Price adjustment" ? 0 : Number(l.Quantity) * sign;
          delta += purchase ? units : -units;
          if (r.Date >= start) {
            if (purchase) {
              bought += units;
              cost += sign * linePart(l, r, i).base;
            } else {
              sold += units;
              revenue += sign * linePart(l, r, i).base;
            }
          }
        }
      if (!delta || service) continue;
      qty = Math.round((qty + delta) * 100) / 100;
      if (r.Date < start) opening = qty;
      else
        lines.push([
          r.Date,
          item.Name,
          r.Type,
          r.Number || r.Reason,
          Math.max(delta, 0),
          Math.max(-delta, 0),
          qty,
          item.Unit || "",
        ]);
    }
    if (!service) {
      movements.push(
        [
          start || "Opening",
          item.Name,
          "Opening",
          "",
          0,
          0,
          opening,
          item.Unit || "",
        ],
        ...lines,
      );
      const threshold = Number(item["Reorder level"] || 0);
      items.push([
        item.Name,
        item.SKU,
        item.Unit || "",
        qty,
        threshold,
        qty < 0 ? "Negative" : qty <= threshold ? "Low" : "OK",
      ]);
    }
    const costs = docs
      .filter((x) => x.Date >= start)
      .flatMap(costMovements)
      .filter((x) => x.item === item.Name && x.offset === "COGS");
    const actual = costs.reduce((n, m) => n - m.value, 0);
    const unitCost =
      costs.length && sold
        ? actual / sold
        : bought > 0 && cost >= 0
          ? cost / bought
          : item.Cost
            ? paise(item.Cost)
            : null;
    const profit = costs.length
      ? revenue - actual
      : unitCost === null
        ? null
        : revenue - Math.round(sold * unitCost);
    if (sold || bought || revenue || cost)
      margins.push([
        item.Name,
        Number(bought.toFixed(2)),
        rupees(cost),
        Number(sold.toFixed(2)),
        rupees(revenue),
        unitCost === null ? "Missing cost" : rupees(unitCost),
        profit === null ? "—" : rupees(profit),
        profit === null || revenue <= 0
          ? "—"
          : ((profit / revenue) * 100).toFixed(2) + "%",
      ]);
  }
  return { movements, items, margins, low: items.filter((x) => x[5] !== "OK") };
}
export function statement(
  rows: Row[],
  kind: string,
  name: string,
  start: string,
  end: string,
) {
  const sales = kind === "Customers";
  const charge = sales ? "Invoices" : "Bills",
    payment = sales ? "Payments Received" : "Payments Made",
    credit = sales ? "Credit Notes" : "Vendor Credits";
  const party = sales ? "Customer" : "Vendor";
  const records = rows
    .filter(
      (r) =>
        r.Date <= end &&
        ((r[party] === name && [charge, payment, credit].includes(r.Type)) ||
          (r.Type === kind && r.Name === name && r["Opening balance"])),
    )
    .sort(chronological);
  const lines: Cells[] = [],
    open: Cells[] = [];
  let balance = 0,
    opening = 0,
    overdue = 0;
  for (const r of records) {
    const n =
      paise(r.Amount || r["Opening balance"]) *
      (r.Type === payment || r.Type === credit ? -1 : 1);
    balance += n;
    if (r.Date < start) opening = balance;
    else
      lines.push([
        r.Date,
        r.Type === kind
          ? sales
            ? "Opening receivable"
            : "Opening payable"
          : r.Type,
        r.Number || r.Reference || "—",
        r.Invoice || r.Bill || "—",
        rupees(Math.max(0, n)),
        rupees(Math.max(0, -n)),
        rupees(balance),
      ]);
    if (r.Type !== charge) continue;
    const left =
      n -
      records
        .filter((x) => x[sales ? "Invoice" : "Bill"] === r.Number)
        .reduce((a, x) => a + paise(x.Amount), 0);
    if (left <= 0) continue;
    const days = Math.round(
      (Date.parse(end) - Date.parse(r["Due date"])) / 86400000,
    );
    if (days > 0) overdue += left;
    open.push([
      r.Number,
      r.Date,
      r["Due date"],
      days > 0 ? days + " days overdue" : days === 0 ? "Due today" : "Upcoming",
      rupees(left),
    ]);
  }
  return { opening, balance, overdue, lines, open };
}
export function reminders(rows: Row[], today = todayIST()) {
  return rows
    .filter(
      (r) =>
        r.Type === "Invoices" && r.Date <= today && outstanding(r, rows) > 0,
    )
    .sort((a, b) => a["Due date"].localeCompare(b["Due date"]));
}
export function reminderLinks(invoice: Row, rows: Row[]) {
  const buyer =
    rows.find((r) => r.Type === "Customers" && r.Name === invoice.Customer) ||
    JSON.parse(invoice.Recipient || "{}");
  const company = rows.find((r) => r.Type === "Company profile")?.Name || "";
  const amount = rupees(outstanding(invoice, rows)).toFixed(2);
  const message =
    "Hello " +
    invoice.Customer +
    ", a reminder that INR " +
    amount +
    " remains outstanding on invoice " +
    invoice.Number +
    " from " +
    company +
    ", due " +
    invoice["Due date"] +
    ". Please disregard this message if already paid. Thank you.";
  const phone = (buyer.Phone || "").replace(/\D/g, "");
  return {
    message,
    whatsapp:
      "https://wa.me/" +
      (phone.length === 10 ? "91" + phone : phone) +
      "?text=" +
      encodeURIComponent(message),
    email:
      "mailto:" +
      encodeURIComponent(buyer.Email || "").replace("%40", "@") +
      "?subject=" +
      encodeURIComponent("Payment reminder · " + invoice.Number) +
      "&body=" +
      encodeURIComponent(message),
  };
}
export const gstHeader = [
  "Section",
  "Document",
  "Date",
  "Original invoice",
  "Customer",
  "GSTIN",
  "Place of supply",
  "HSN/SAC",
  "Tax code",
  "Rate",
  "Taxable INR",
  "CGST",
  "SGST",
  "IGST",
  "Document value INR",
];
export function gstr(rows: Row[], start: string, end: string) {
  const data: Cells[] = [];
  for (const r of rows
    .filter(
      (x) =>
        ["Invoices", "Credit Notes"].includes(x.Type) &&
        x.Date >= start &&
        x.Date <= end,
    )
    .sort(chronological)) {
    const credit = r.Type === "Credit Notes",
      sign = credit ? -1 : 1;
    const source = credit
      ? rows.find((x) => x.Type === "Invoices" && x.Number === r.Invoice)
      : r;
    const c = source?.Recipient
      ? JSON.parse(source.Recipient)
      : rows.find((x) => x.Type === "Customers" && x.Name === r.Customer) || {};
    const lines = docLines(r);
    const total = invoiceTotal(lines, r);
    const documentValue = rupees(total.gross - total.withheld);
    const section = credit
      ? c.GSTIN
        ? "CDNR"
        : "CDNUR"
      : c.GSTIN
        ? "B2B"
        : r.Supply === "Inter-state" &&
            documentValue > (r.Date >= "2024-08-01" ? 100000 : 250000)
          ? "B2CL"
          : "B2CS";
    for (const [i, l] of lines.entries()) {
      const t = linePart(l, r, i);
      data.push([
        section,
        r.Number,
        r.Date,
        r.Invoice || "",
        r.Customer,
        c.GSTIN || "",
        c["Place of supply"] || c.State || "",
        l.HSN || "",
        l.Code || "",
        l.Tax,
        ...[t.base, t.cgst, t.sgst, t.igst].map((x) => rupees(sign * x)),
        i === 0 ? sign * documentValue : "",
      ]);
    }
  }
  return data;
}
export const gstColumns = [
  "GSTIN",
  "Number",
  "Date",
  "Taxable",
  "CGST",
  "SGST",
  "IGST",
];
export const bankColumns = ["Date", "Reference", "Amount"];
export function register(
  rows: Row[],
  gst: boolean,
  start: string,
  end: string,
) {
  const result: Cells[] = [];
  for (const r of rows
    .filter((x) => x.Date >= start && x.Date <= end)
    .sort(chronological)) {
    if (gst) {
      if (!["Bills", "Vendor Credits"].includes(r.Type)) continue;
      const vendor = r.Supplier
        ? JSON.parse(r.Supplier)
        : rows.find((v) => v.Type === "Vendors" && v.Name === r.Vendor);
      const t = invoiceTotal(docLines(r), r),
        sign = r.Type === "Bills" ? 1 : -1;
      result.push([
        vendor?.GSTIN || "",
        r.Number,
        r.Date,
        ...[t.base, t.cgst, t.sgst, t.igst].map((n) => rupees(n * sign)),
      ]);
    } else if (r.Method !== "Cash") {
      for (const e of entries(r))
        if (e.account === "Bank")
          result.push([r.Date, r.Reference || r.Number || "", rupees(e.value)]);
    }
  }
  return result;
}
export function reconcile(books: Cells[], external: Cells[], gst: boolean) {
  const key = (r: Cells) =>
    gst ? [r[0], r[1]].join("|").toUpperCase() : String(r[1]).toUpperCase();
  const exact = (a: Cells, b: Cells) =>
    key(a) === key(b) &&
    a
      .slice(gst ? 2 : 0)
      .every(
        (v, i) =>
          (!gst && i === 1) || String(v) === String(b[i + (gst ? 2 : 0)]),
      );
  const used = new Set<number>();
  const results: Cells[] = [];
  const render = (label: string, a: Cells, b: Cells) => [
    label,
    ...(a.length ? a : Array(gst ? 7 : 3).fill("")),
    ...(b.length ? b : Array(gst ? 7 : 3).fill("")),
  ];
  const missing: Cells[] = [];
  for (const a of books) {
    const i = external.findIndex((b, j) => !used.has(j) && exact(a, b));
    if (i >= 0) {
      used.add(i);
      results.push(
        render(
          (gst && !a[0]) || (!gst && !a[1]) ? "Review" : "Matched",
          a,
          external[i],
        ),
      );
    } else missing.push(a);
  }
  for (const a of missing) {
    const i = external.findIndex(
      (b, j) => !used.has(j) && !!a[1] && key(a) === key(b),
    );
    if (i >= 0) {
      used.add(i);
      results.push(render("Mismatch", a, external[i]));
    } else results.push(render("Books only", a, []));
  }
  external.forEach((b, i) => {
    if (!used.has(i)) results.push(render("Import only", [], b));
  });
  return results;
}
