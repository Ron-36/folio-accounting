import type { Row } from "./model";
import { check } from "./books";

export function financialYear(day: string) {
  const year = Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 4 ? 1 : 0);
  return [String(year).slice(-2), String(year + 1).slice(-2)].join("-");
}

export function numbering(day: string, rows: Row[]) {
  if (!day) return "";
  const year = financialYear(day);
  const prefix = "INV/" + year + "/";
  const previous = "INV/" + year.replace("-", "/") + "-";
  // Only unqualified legacy numbers need the invoice date to identify their year.
  const last = rows.reduce((max, row) => {
    if (row.Type !== "Invoices" || !row.Number) return max;
    const number = row.Number.trim();
    const suffix = number.startsWith(prefix)
      ? number.slice(prefix.length)
      : number.startsWith(previous)
        ? number.slice(previous.length)
        : number.startsWith("INV-") &&
            row.Date &&
            financialYear(row.Date) === year
          ? number.slice(4)
          : "";
    return /^\d+$/.test(suffix) && Number.isSafeInteger(Number(suffix))
      ? Math.max(max, Number(suffix))
      : max;
  }, 0);
  return prefix + String(last + 1);
}
export function isPosted(r: Row, rows: Row[]) {
  return (
    r.Type !== "Invoices" ||
    !!r.SentAt ||
    rows.some(
      (x) =>
        x.Dispatched === r.id ||
        (["Payments Received", "Credit Notes"].includes(x.Type) &&
          x.Invoice === r.Number &&
          x.Customer === r.Customer &&
          x.Disposition !== "Deleted"),
    )
  );
}
export function postedRows(rows: Row[]) {
  const removed = new Set(
    rows.filter((r) => r.Disposition === "Deleted").map((r) => r.Reversal),
  );
  return rows.filter(
    (r) =>
      r.Type !== "Vendor Debit Notes" &&
      r.Disposition !== "Deleted" &&
      !removed.has(r.id) &&
      isPosted(r, rows),
  );
}
export function checkPosting(r: Row, rows: Row[]) {
  if (r.Invoice && !(r.Type === "Credit Notes" && r.Reversal)) {
    const inv = rows.find(
      (i) =>
        i.Type === "Invoices" &&
        i.Number === r.Invoice &&
        i.Customer === r.Customer,
    );
    check(
      inv && isPosted(inv, rows),
      "Send or mark this invoice as sent before recording a payment or credit",
    );
  }
}
export function draftRecord(r: Row): Row {
  return {
    ...r,
    id: "draft-" + r.id,
    Type: "Documents",
    Name: "Draft " + r.Number,
    DraftId: r.id,
  };
}
export function restoreDraft(r: Row): Row {
  const { DraftId, Name, ...other } = r;
  return { ...other, id: DraftId, Type: "Invoices" };
}
