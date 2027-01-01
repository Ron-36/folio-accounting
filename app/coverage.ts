import { gst, taxes } from "./india";
import { restoreDraft } from "./posting";
import { due, terms, supplyFor } from "./india";
import type { Row } from "./model";
import { check, paise } from "./books";
import { status, todayIST } from "./delivery";

// Each revision is append-only. Only the latest contributes to current books.
export function currentRecords(records: Row[]) {
  const posted = new Set(
    records.filter((x) => x.Type === "Invoices").map((x) => x.id),
  );
  records = records
    .filter((x) => !x.DraftId || !posted.has(x.DraftId))
    .map((x) => (x.DraftId ? restoreDraft(x) : x));
  const replaced = new Set(
    records
      .filter((x) => x.Type === "Invoices" && x.Replaces)
      .map((x) => x.Replaces),
  );
  return records.filter((x) => !replaced.has(x.id) && x.id !== "_revision");
}
export function canRevise(r: Row, rows: Row[]) {
  const s = status(r, rows);
  return (
    r.Type === "Invoices" &&
    s.group === "Draft" &&
    !s.partial &&
    !rows.some(
      (x) =>
        x.Replaces === r.id ||
        (["Payments Received", "Credit Notes"].includes(x.Type) &&
          x.Customer === r.Customer &&
          x.Invoice === r.Number),
    )
  );
}
function quantities(r: Row, masters?: Map<string, Row>) {
  const amounts = new Map<string, number>();
  for (const l of JSON.parse(r.Lines || "[]") as Row[]) {
    if (
      r.Stock &&
      ["Bills", "Vendor Credits"].includes(r.Type) &&
      l.Account === "Expenses"
    )
      continue;
    if (masters && (masters.get(l.Item)?.["HSN/SAC"] || "") !== (l.HSN || ""))
      continue;
    amounts.set(l.Item, (amounts.get(l.Item) || 0) + paise(l.Quantity));
  }
  return amounts;
}
export function purchaseCoverage(rows: Row[], today = todayIST()) {
  const items = new Map(
    rows.filter((x) => x.Type === "Items").map((x) => [x.Name, x]),
  );
  const bills = new Set<string>(),
    available = new Map<string, number>(),
    reserved = new Set<string>(),
    adjusted = new Map<string, number>();
  const sent = new Set(rows.map((x) => x.Dispatched).filter(Boolean));
  const cancelled = new Set(rows.map((x) => x.Reversal).filter(Boolean));
  const settled = new Set(
    rows
      .filter(
        (x) => x.Type === "Payments Received" || x.Type === "Credit Notes",
      )
      .map((x) => x.Invoice),
  );
  const returned = new Map<string, number>();
  const add = (item: string, n: number) =>
    available.set(item, (available.get(item) || 0) + n);
  for (const x of rows) {
    if (x.Treatment === "Price adjustment") continue;
    if (x.Type === "Invoices") {
      if (
        cancelled.has(x.id) ||
        !(x.SentAt || sent.has(x.id) || settled.has(x.Number))
      )
        continue;
      reserved.add(x.id);
    } else if (x.Date > today) continue;
    else if (x.Type === "Inventory Adjustments") {
      const n = Number(x["Quantity change"]);
      if (Number.isFinite(n))
        adjusted.set(x.Item, (adjusted.get(x.Item) || 0) + Math.round(n * 100));
      continue;
    } else if (x.Type === "Credit Notes" && !x.Reversal && x.Invoice) {
      const ref = rows.find(
        (r) =>
          r.Type === "Invoices" &&
          r.Number === x.Invoice &&
          r.Customer === x.Customer,
      );
      if (ref && !cancelled.has(ref.id))
        for (const [item, n] of quantities(x)) {
          const key = JSON.stringify([ref.id, item]);
          const used = returned.get(key) || 0;
          const restored = Math.min(
            n,
            Math.max(0, (quantities(ref).get(item) || 0) - used),
          );
          returned.set(key, used + restored);
          add(item, restored);
        }
      continue;
    } else if (x.Type !== "Bills" && x.Type !== "Vendor Credits") continue;
    for (const [item, n] of quantities(
      x,
      x.Type === "Bills" ? items : undefined,
    )) {
      if (x.Type === "Bills") bills.add(item);
      add(item, x.Type === "Bills" ? n : -n);
    }
  }
  return (invoice: Row, includeAvailable = false) => {
    const issues = [];
    const matching = quantities(invoice, items);
    for (const [item, qty] of quantities(invoice)) {
      const master = items.get(item);
      if (master?.Kind === "Service") continue;
      const mismatch =
        matching.get(item) !== qty ||
        (master?.Kind === "Goods" && !master["HSN/SAC"]);
      const stock = mismatch
        ? 0
        : Math.max(
            0,
            (available.get(item) || 0) +
              Math.min(0, adjusted.get(item) || 0) +
              (reserved.has(invoice.id) ? qty : 0),
          );
      if (includeAvailable || !bills.has(item) || qty > stock)
        issues.push({
          item,
          unit: master?.Unit || "",
          mismatch,
          missing: !bills.has(item),
          need: qty / 100,
          stock: stock / 100,
          short: Math.max(0, qty - stock) / 100,
        });
    }
    return issues;
  };
}
export function requireCoverage(invoice: Row, rows: Row[]) {
  const issues = purchaseCoverage(rows)(invoice);
  check(
    !issues.some((x) => x.mismatch),
    "HSN/SAC does not match. Edit the invoice and select the item again.",
  );
  check(
    !issues.length,
    "Purchase bill required or quantity insufficient for " +
      issues.map((x) => x.item).join(", "),
  );
}

// Copy commercial details only. Never carry invoice identity, payments,
// attachments, dispatch metadata or an old order number into a repeat order.
export function repeatDraft(source: Row, rows: Row[], today = todayIST()) {
  const copy: Row = { Type: "Invoices", Date: today, Number: "" };
  for (const k of [
    "Customer",
    "Lines",
    "Supply",
    "Salesperson",
    "Conditions",
    "Notes",
    "Withholding",
    "Percent",
    "Round",
  ])
    if (source[k]) copy[k] = source[k];
  const customer = rows.find(
    (x) => x.Type === "Customers" && x.Name === copy.Customer,
  );
  const company = rows.find((x) => x.Type === "Company profile");
  if (company && customer)
    copy.Supply = supplyFor(company, customer) || copy.Supply;
  copy.Terms = terms.slice(0, -1).includes(source.Terms)
    ? source.Terms
    : terms[0];
  copy["Due date"] = due(today, copy.Terms);
  return copy;
}

export function shortageBill(
  rows: Row[],
  issues: ReturnType<ReturnType<typeof purchaseCoverage>>,
  invoiceDate = todayIST(),
): Row {
  const day = invoiceDate < todayIST() ? invoiceDate : todayIST();
  return {
    Date: day,
    "Due date": day,
    Type: "Bills",
    Lines: JSON.stringify(
      issues.map(({ item, short, unit }) => {
        const master = rows.find((x) => x.Type === "Items" && x.Name === item);
        const rate = String(Number(master?.["Tax %"] || 0));
        const tax = taxes(rows).find((t) => t.Name === gst(rate));
        return {
          Item: item,
          HSN: master?.["HSN/SAC"] || "",
          Unit: unit,
          Quantity: String(short),
          Rate: master?.Cost || "",
          Account: "Purchases",
          Tax: tax?.Rate || "0",
          Code: tax?.Name || "",
        };
      }),
    ),
  };
}
