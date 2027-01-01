import type { Row } from "./model";
import { check, invoiceTotal } from "./books";
import { credit } from "./credits";
import { financialYear } from "./posting";

export const debitType = "Vendor Debit Notes";
export const linkedCredit = (note: Row, rows: Row[]) =>
  rows.find((x) => x.Type === "Vendor Credits" && x.DebitNote === note.id);
export function nextDebit(day: string, rows: Row[]) {
  const prefix = "DN/" + financialYear(day) + "/";
  return (
    prefix +
    (1 +
      rows.reduce(
        (n, x) =>
          x.Type === debitType && x.Number?.startsWith(prefix)
            ? Math.max(n, Number(x.Number.slice(prefix.length)) || 0)
            : n,
        0,
      ))
  );
}
export function sourceLines(bill: Row): Row[] {
  return (JSON.parse(bill.Lines) as Row[]).map((l, i) => ({
    ...l,
    SourceLine: String(i),
  }));
}
export function pendingNote(bill: Row, rows: Row[]) {
  return rows.find(
    (x) =>
      x.Type === debitType &&
      x.Bill === bill.Number &&
      x.Vendor === bill.Vendor &&
      !linkedCredit(x, rows),
  );
}
export function claimTotals(r: Row, rows: Row[]) {
  const copy: Row = { ...r, Type: "Vendor Credits" };
  delete copy.CreditTotals;
  credit(copy, rows);
  const amounts = invoiceTotal(JSON.parse(copy.Lines), copy);
  check(amounts.gross > 0, "Enter a positive claim amount");
  return { amounts, lines: copy.Lines };
}
export function validateClaim(r: Row, rows: Row[]) {
  const other = pendingNote({ Number: r.Bill, Vendor: r.Vendor }, rows);
  check(
    !other || other.id === r.id,
    "This bill already has a pending debit note. Open " + other?.Number,
  );
  check(
    ["Return", "Price adjustment"].includes(r.Treatment),
    "Choose return or price adjustment",
  );
  const { amounts, lines } = claimTotals(r, rows);
  r.Lines = lines;
  r.Claim = String(amounts.gross / 100);
  r.ClaimTotals = JSON.stringify(amounts);
  return r;
}
export function checkLink(r: Row, rows: Row[]) {
  const pending = pendingNote({ Number: r.Bill, Vendor: r.Vendor }, rows);
  if (!pending && !r.DebitNote) return;
  check(
    pending && pending.id === r.DebitNote,
    "Record the supplier credit from the matching pending debit note",
  );
  check(
    pending.Date <= r.Date &&
      pending.Supply === r.Supply &&
      pending.Treatment === r.Treatment &&
      pending.Lines === r.Lines,
    "Credit must match the debit note and cannot predate it",
  );
}
