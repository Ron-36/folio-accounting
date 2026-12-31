import { isPosted } from "./posting";
import type { Row } from "./model";
import { outstanding, paise, check } from "./books";

const ist = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const todayIST = (now = new Date()) => ist.format(now);
export const displayDate = (s: string) =>
  s?.split("-").reverse().join("/") || "—";
export const stamp = (s: string) =>
  new Date(+s).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }) + " IST";
export function status(r: Row, rows: Row[], now = new Date()) {
  const receipt = rows.find(
    (x) => x.Type === "Documents" && x.Dispatched === r.id,
  );
  const reversal = rows.find((x) => x.Reversal === r.id && !!x.Disposition);
  const balance = reversal ? 0 : outstanding(r, rows);
  const partial = balance > 0 && balance < paise(r.Amount);
  const sent = receipt?.created || r.SentAt;
  const days = Math.round(
    (Date.parse(r["Due date"]) - Date.parse(todayIST(now))) / 86400000,
  );
  const hours = Math.ceil(
    (Date.parse(r["Due date"] + "T00:00:00+05:30") + 86400000 - now.getTime()) /
      3600000,
  );
  const group = reversal
    ? reversal.Disposition
    : balance <= 0
      ? "Paid"
      : !isPosted(r, rows)
        ? "Draft"
        : days < 0
          ? "Overdue"
          : days === 0
            ? "Due today"
            : "Upcoming";
  const count = Math.abs(days) + " day" + (Math.abs(days) === 1 ? "" : "s");
  const label =
    group === "Upcoming"
      ? "Due in " + count
      : group === "Overdue"
        ? "Overdue by " + count
        : group === "Due today"
          ? "Due today · " + hours + "h left"
          : group;
  return { group, label, partial, balance, sent, receipt, reversal };
}
export function receiptFor(r: Row, method: string, recipient = ""): Row {
  const time = Date.now();
  const name = "Invoice " + r.Number + " · Sent";
  const content = [
    name,
    "Customer: " + r.Customer,
    "Confirmed: " + stamp(String(time)),
    "Method: " + method,
    recipient && "To: " + recipient,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    Type: "Documents",
    Name: name,
    Date: todayIST(new Date(time)),
    Dispatched: r.id,
    Method: method,
    To: recipient,
    Filename: "dispatch-" + r.Number + ".txt",
    File:
      "data:text/plain;base64," +
      btoa(
        Array.from(new TextEncoder().encode(content), (b) =>
          String.fromCharCode(b),
        ).join(""),
      ),
  };
}
export function reverseInvoice(r: Row, rows: Row[], reason: string): Row {
  const state = status(r, rows);
  check(
    state.balance === paise(r.Amount) && !state.reversal,
    "Invoices with payments or credits cannot be cancelled",
  );
  check(reason.trim(), "Enter a reason");
  const disposition = state.sent ? "Void" : "Deleted";
  return {
    Type: "Credit Notes",
    Reversal: r.id,
    Disposition: disposition,
    Customer: r.Customer,
    Invoice: r.Number,
    Number: "CN-" + r.id.slice(-30),
    Reason: reason.trim(),
    Date: r.Date > todayIST() ? r.Date : todayIST(),
    Lines: r.Lines,
    Supply: r.Supply || "Intra-state",
    Withholding: r.Withholding || "",
    Percent: r.Percent || "",
    Adjustment: r.Adjustment || "",
    Round: r.Round || "",
  };
}
