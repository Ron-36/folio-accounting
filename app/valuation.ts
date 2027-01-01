import type { Row } from "./model";
import { check, linePart, paise } from "./books";

export type Movement = {
  item: string;
  qty: number;
  value: number;
  offset: string;
  index: number;
};
export function movements(r: Row): Movement[] {
  return JSON.parse(r.Stock || "[]");
}
function share(value: number, n: number, d: number) {
  const result = Number(
    (BigInt(value) * BigInt(n) + BigInt(Math.floor(d / 2))) / BigInt(d),
  );
  check(Number.isSafeInteger(result), "Stock value exceeds limit");
  return result;
}

// Quantity is in hundredths, value in paise. Never replay a later issue at a
// different cost. Reject backdating across any valued movement for this SKU.
export function valueStock(r: Row, rows: Row[]) {
  if (r.Disposition === "Deleted" || r.Treatment === "Price adjustment") return;
  const changes: Movement[] = [];
  const opening = r.Type === "Items",
    adjust = r.Type === "Inventory Adjustments";
  const purchase = r.Type === "Bills" || r.Type === "Vendor Credits";
  const source = rows.find(
    (x) =>
      x.Type === "Invoices" &&
      x.Number === r.Invoice &&
      x.Customer === r.Customer,
  );
  const lines: Row[] = opening
    ? [{ Item: r.Name, Quantity: r["Opening stock"] || "0" }]
    : adjust
      ? [{ Item: r.Item, Quantity: r["Quantity change"].replace(/^-/, "") }]
      : JSON.parse(r.Lines);
  for (const [index, l] of lines.entries()) {
    const master = opening
      ? r
      : rows.find((x) => x.Type === "Items" && x.Name === l.Item);
    if (
      !master ||
      master.Kind === "Service" ||
      (purchase && l.Account === "Expenses")
    )
      continue;
    const n = paise(l.Quantity);
    if (!n) continue;
    const previous: Movement[] = [];
    for (const x of rows) {
      for (const m of movements(x))
        if (m.item === l.Item) {
          check(
            x.Date <= r.Date,
            "A later stock movement exists for " + l.Item,
          );
          previous.push(m);
        }
    }
    previous.push(...changes.filter((x) => x.item === l.Item));
    const qty = previous.reduce((a, x) => a + x.qty, 0),
      value = previous.reduce((a, x) => a + x.value, 0);
    const issue =
      r.Type === "Invoices" ||
      r.Type === "Vendor Credits" ||
      (adjust && r["Quantity change"].startsWith("-"));
    let cost = 0;
    if (issue) {
      check(
        n <= qty,
        "Insufficient valued stock for " +
          l.Item +
          ". Check dates and opening balances.",
      );
      cost = -share(value, n, qty);
    } else if (r.Type === "Bills") cost = linePart(l, r, index).base;
    else if (r.Type === "Credit Notes") {
      const original =
        source &&
        movements(source).find((m) => m.index === Number(l.SourceLine));
      if (!original) continue; // historical sale had no cost posting
      cost = Number(l.ReturnCost);
      check(Number.isSafeInteger(cost) && cost >= 0, "Missing original cost");
    } else if (qty) cost = share(value, n, qty);
    else {
      check(
        master.Cost && paise(master.Cost) > 0,
        "Enter a unit cost for opening or added stock",
      );
      cost = share(paise(master.Cost), n, 100);
    }
    changes.push({
      item: l.Item,
      qty: issue ? -n : n,
      value: cost,
      index,
      offset: opening
        ? "Capital"
        : adjust
          ? "Expenses"
          : purchase
            ? "Purchases"
            : "COGS",
    });
  }
  if (changes.length || purchase) r.Stock = JSON.stringify(changes);
}

export function postedInvoice(invoice: Row, rows: Row[]) {
  const result: Row = { ...invoice, PostedAt: String(Date.now()) };
  valueStock(result, rows);
  return result;
}
