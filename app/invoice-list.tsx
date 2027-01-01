import { reminderLinks } from "./operations";
import { isPosted } from "./posting";
import { gst, taxes } from "./india";
import { repeatDraft, canRevise, purchaseCoverage } from "./coverage";
import { InvoiceEditor } from "./invoice-editor";
import { useEffect, useState } from "react";
import { Row, money, date } from "./model";
import {
  displayDate,
  status,
  receiptFor,
  reverseInvoice,
  stamp,
} from "./delivery";
import { Button } from "./button";
import { invoiceTotal } from "./books";
function useClock() {
  const [now, set] = useState(() => new Date());
  useEffect(() => {
    const tick = setInterval(() => set(new Date()), 30000);
    return () => clearInterval(tick);
  }, []);
  return now;
}
type State = ReturnType<typeof status>;
function Badge({ state: s }: { state: State }) {
  return (
    <span className="deliveryBadge" data-state={s.group}>
      {s.label}
    </span>
  );
}
export function InvoiceList({
  rows,
  items,
  view,
}: {
  rows: Row[];
  items: Row[];
  view: (r: Row) => void;
}) {
  const now = useClock(),
    [filter, set] = useState("All statuses"),
    [sort, order] = useState("Newest"),
    [chosen, select] = useState<string[]>([]);
  const coverage = purchaseCoverage(rows);
  const list = items
    .map((r) => {
      const s = status(r, rows, now);
      const issues = s.reversal || s.sent ? [] : coverage(r);
      return {
        r,
        s,
        warning: issues.some((x) => x.missing)
          ? "Missing purchase bill"
          : issues.length
            ? "Insufficient billed stock"
            : "",
      };
    })
    .filter(
      ({ s, warning }) =>
        filter === "All statuses" ||
        filter === s.group ||
        filter === warning ||
        (filter === "Part paid" && s.partial),
    )
    .sort(({ r: a }, { r: b }) =>
      sort === "Newest"
        ? b.Date.localeCompare(a.Date)
        : a["Due date"].localeCompare(b["Due date"]) *
          (sort === "Due first" ? 1 : -1),
    );
  const picked = list.filter(({ r }) => chosen.includes(r.id));
  const open = (picked.length ? picked : list).reduce(
    (sum, x) => sum + (isPosted(x.r, rows) ? x.s.balance : 0),
    0,
  );
  return (
    <div className="invoiceList">
      <div className="invoiceFilters">
        <select
          aria-label="Invoice status"
          value={filter}
          onChange={(e) => {
            set(e.target.value);
            select([]);
          }}
        >
          {[
            "All statuses",
            "Draft",
            "Missing purchase bill",
            "Insufficient billed stock",
            "Upcoming",
            "Due today",
            "Overdue",
            "Part paid",
            "Paid",
            "Void",
            "Deleted",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Sort invoices"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {["Newest", "Due first", "Due last"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <small>
          {picked.length ? picked.length + " selected" : list.length + " shown"}{" "}
          · Outstanding <b>{money(open / 100)}</b>
        </small>
      </div>
      <div className="invoiceGrid labelsRow">
        <input
          type="checkbox"
          aria-label="Select visible invoices"
          checked={!!list.length && picked.length === list.length}
          onChange={(e) =>
            select(e.target.checked ? list.map((x) => x.r.id) : [])
          }
        />
        <span>Date</span>
        <span>Invoice #</span>
        <span>Order #</span>
        <span>Customer name</span>
        <span>Status</span>
        <button
          onClick={() => order(sort === "Due first" ? "Due last" : "Due first")}
        >
          Due date {sort === "Due first" ? "↑" : "↓"}
        </button>
        <span>Amount</span>
      </div>
      {list.map(({ r, s, warning }) => (
        <div
          className="invoiceGrid invoiceRow"
          key={r.id}
          onClick={() => view(r)}
          data-selected={chosen.includes(r.id)}
        >
          <input
            type="checkbox"
            aria-label={"Select " + r.Number}
            onClick={(e) => e.stopPropagation()}
            checked={chosen.includes(r.id)}
            onChange={(e) =>
              select(
                e.target.checked
                  ? [...chosen, r.id]
                  : chosen.filter((id) => id !== r.id),
              )
            }
          />
          <span data-title="Date">{displayDate(r.Date)}</span>
          <button className="invoiceNumber">{r.Number}</button>
          <span data-title="Order #">{r["Order number"] || "—"}</span>
          <strong>{r.Customer}</strong>
          <div>
            <Badge state={s} />
            {s.partial && <small>Part paid</small>}
            {warning && <small className="billBlock">{warning}</small>}
          </div>
          <span data-title="Due">{displayDate(r["Due date"])}</span>
          <div>
            <b>{money(+r.Amount)}</b>
            {s.partial && <small>Open {money(s.balance / 100)}</small>}
          </div>
        </div>
      ))}
      {!list.length && <p>No matching invoices</p>}
    </div>
  );
}
export function InvoiceView({
  r,
  rows,
  canWrite,
  save,
  pay,
  close,
  createBill,
}: {
  r: Row;
  rows: Row[];
  canWrite: boolean;
  save: (x: Row) => Promise<void>;
  pay: (x: Row) => void;
  close: () => void;
  createBill: (bill: Row) => void;
}) {
  const state = status(r, rows, useClock());
  const contact = rows.find(
    (x) => x.Type === "Customers" && x.Name === r.Customer,
  );
  const buyer: Row = r.Recipient ? JSON.parse(r.Recipient) : contact || {};
  const org: Row = r.Issuer
    ? JSON.parse(r.Issuer)
    : rows.find((x) => x.Type === "Company profile") || {};
  const [email, set] = useState(contact?.Email || buyer.Email || ""),
    [panel, show] = useState(""),
    [reason, why] = useState(""),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const lines: Row[] = JSON.parse(r.Lines),
    totals = invoiceTotal(lines, r);
  const posted = isPosted(r, rows);
  const cancelled = !!state.reversal;
  const issues = purchaseCoverage(rows)(r);
  const blocked = issues.length > 0;
  const editable = canWrite && canRevise(r, rows);
  if (!rows.some((x) => x.id === r.id))
    return (
      <p>
        This invoice was revised. Close and reopen it to see the latest version.
      </p>
    );
  if (
    (panel === "edit" && editable) ||
    (panel === "clone" && canWrite && !cancelled)
  )
    return (
      <>
        <h3>
          {panel === "clone" ? "New draft from " + r.Number : "Edit draft"}
        </h3>
        <InvoiceEditor
          initial={
            panel === "clone"
              ? repeatDraft(r, rows)
              : { ...r, Recipient: "", Issuer: "" }
          }
          rows={rows}
          close={() => show("")}
          save={async (input) => {
            await save(input);
            close();
          }}
          add={save}
        />
      </>
    );

  const subject = "Invoice " + r.Number + " from " + org.Name;
  const body =
    "Hello " +
    r.Customer +
    ",\n\nPlease find invoice " +
    r.Number +
    " attached. Total: INR " +
    r.Amount +
    ". Balance: INR " +
    state.balance / 100 +
    ". Due: " +
    displayDate(r["Due date"]) +
    ".\n\nThank you,\n" +
    org.Name;
  async function act(fn: () => Promise<void>) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      await fn();
      show("");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function draftEmail() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      fail("Enter a valid customer email.");
      return;
    }
    lock(true);
    fail("");
    try {
      const { invoice } = await import("./invoice");
      const pdf = invoice(r, org, buyer).output("datauristring").split(",")[1];
      const encode = (s: string) =>
        btoa(
          Array.from(new TextEncoder().encode(s), (b) =>
            String.fromCharCode(b),
          ).join(""),
        );
      const wrap = (s: string) => s.match(/.{1,76}/g)?.join("\r\n") || "";
      const mime = [
        "X-Unsent: 1",
        "To: " + email.trim(),
        "Subject: =?UTF-8?B?" + encode(subject) + "?=",
        "MIME-Version: 1.0",
        'Content-Type: multipart/mixed; boundary="FolioInvoice"',
        "",
        "--FolioInvoice",
        "Content-Type: text/plain; charset=utf-8",
        "Content-Transfer-Encoding: base64",
        "",
        wrap(encode(body)),
        "--FolioInvoice",
        "Content-Type: application/pdf",
        'Content-Disposition: attachment; filename="invoice.pdf"',
        "Content-Transfer-Encoding: base64",
        "",
        wrap(pdf),
        "--FolioInvoice--",
        "",
      ].join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([mime], { type: "message/rfc822" }),
      );
      a.download = "invoice.eml";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      show("confirm");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  function download() {
    return act(async () => {
      const { invoice } = await import("./invoice");
      invoice(r, org, buyer).save("invoice-" + r.Number + ".pdf");
    });
  }
  return (
    <div className="invoiceView">
      <div className="dispatch">
        <div className="dispatchBar">
          <Badge state={state} />
          {r.Revision && <small>Revision {r.Revision}</small>}
          <b>
            {posted ? "Outstanding" : "Unposted"} {money(state.balance / 100)}
          </b>
        </div>
        {state.sent && (
          <small>
            Marked sent {stamp(state.sent)} ·{" "}
            {state.receipt?.Method || "Manual"} {state.receipt?.To}
          </small>
        )}
        {cancelled ? (
          <div>
            {state.reversal?.Reason} ·{" "}
            {state.reversal?.Number
              ? "Reversed by " + state.reversal.Number
              : "Removed before posting"}{" "}
            · {stamp(state.reversal!.created)}
          </div>
        ) : (
          <>
            {blocked && (
              <div className="billGate" role="status">
                <strong>
                  {issues.some((x) => x.missing)
                    ? "Missing purchase bill"
                    : "Insufficient billed stock"}
                </strong>
                <div>
                  Sending is blocked until a posted purchase bill covers these
                  quantities.
                </div>
                <ul>
                  {issues.map((x) => (
                    <li key={x.item}>
                      <b>{x.item}</b> · Need {x.need} {x.unit} · Available{" "}
                      {x.mismatch &&
                        "HSN/SAC mismatch. Edit draft and select the item again. "}
                      {x.stock} · Short {x.short} {x.unit}
                    </li>
                  ))}
                </ul>
                {canWrite && !issues.some((x) => x.mismatch) && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      createBill({
                        Type: "Bills",
                        Lines: JSON.stringify(
                          issues.map(({ item, short, unit }) => {
                            const master = rows.find(
                              (x) => x.Type === "Items" && x.Name === item,
                            );
                            const rate = String(Number(master?.["Tax %"] || 0));
                            const tax = taxes(rows).find(
                              (t) => t.Name === gst(rate),
                            );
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
                      })
                    }
                  >
                    Create purchase bill
                  </Button>
                )}
              </div>
            )}
            {canWrite && !blocked && !state.sent && (
              <small>
                Download the PDF to attach when sharing. Confirm delivery with
                Mark as Sent to post this invoice.
              </small>
            )}
            <div className="dispatchBar">
              {canWrite && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => show("clone")}
                >
                  Clone invoice
                </Button>
              )}
              {editable && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => show("edit")}
                >
                  Edit draft
                </Button>
              )}
              {canWrite && (
                <>
                  <Button
                    disabled={busy || blocked}
                    onClick={() => show("email")}
                  >
                    Send Invoice
                  </Button>
                  {!state.sent && (
                    <Button
                      disabled={busy || blocked}
                      variant="outline"
                      onClick={() => act(() => save(receiptFor(r, "Manual")))}
                    >
                      Mark as Sent
                    </Button>
                  )}
                </>
              )}
              <Button
                disabled={busy || blocked}
                variant="outline"
                onClick={download}
              >
                Download PDF
              </Button>
              {canWrite && !blocked && (
                <a
                  href={
                    "https://wa.me/" +
                    (buyer.Phone || contact?.Phone || "")
                      .replace(/\D/g, "")
                      .replace(/^(\d{10})$/, "91$1") +
                    "?text=" +
                    encodeURIComponent(
                      "Hello " +
                        r.Customer +
                        ", invoice " +
                        r.Number +
                        " from " +
                        org.Name +
                        " totals INR " +
                        r.Amount +
                        " and is due " +
                        r["Due date"] +
                        ".",
                    )
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="link"
                >
                  Share via WhatsApp
                </a>
              )}
              {posted && state.balance > 0 && (
                <a href={reminderLinks(r, rows).email} className="link">
                  Email reminder
                </a>
              )}
              {posted && canWrite && state.balance > 0 && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    pay({
                      Type: "Payments Received",
                      Invoice: r.Number,
                      Customer: r.Customer,
                      Amount: String(state.balance / 100),
                      Date: date(),
                      Method: "Bank transfer",
                    })
                  }
                >
                  Record payment
                </Button>
              )}
              {canWrite && !state.partial && state.balance > 0 && (
                <button
                  disabled={busy}
                  className="cancelInvoice"
                  onClick={() => show("cancel")}
                >
                  {state.sent ? "Void invoice" : "Delete draft"}
                </button>
              )}
            </div>
            {!blocked && panel === "email" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  location.href =
                    "mailto:" +
                    encodeURIComponent(email.trim()).replace("%40", "@") +
                    "?subject=" +
                    encodeURIComponent(subject) +
                    "&body=" +
                    encodeURIComponent(body);
                  show("confirm");
                }}
              >
                <label>
                  Customer email
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => set(e.target.value)}
                  />
                </label>
                <small>
                  Download the PDF above, attach it in your mail app, then send.
                  Opening the app does not change the status.
                </small>
                <div className="dispatchBar">
                  <Button>Open mail app</Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={draftEmail}
                  >
                    Download email with PDF
                  </Button>
                </div>
                <small>
                  Open the .eml draft in a compatible mail client to send with
                  the PDF already attached.
                </small>
              </form>
            )}
            {!blocked && panel === "confirm" && (
              <>
                <small>
                  Confirm only after you send the email in your mail app.
                </small>
                {!state.sent && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      act(() => save(receiptFor(r, "Email", email)))
                    }
                  >
                    I sent the email
                  </Button>
                )}
              </>
            )}
            {panel === "cancel" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(() => save(reverseInvoice(r, rows, reason)));
                }}
              >
                <label>
                  Reason for cancellation
                  <input
                    required
                    maxLength={500}
                    value={reason}
                    onChange={(e) => why(e.target.value)}
                  />
                </label>
                <small>
                  {posted
                    ? "This creates a full credit note and reverses the accounting entries."
                    : "The unposted draft will be marked deleted."}{" "}
                  This cannot be undone.
                </small>
                <Button disabled={busy}>Confirm cancellation</Button>
              </form>
            )}
            {panel && (
              <button
                disabled={busy}
                onClick={() => {
                  show("");
                  fail("");
                }}
              >
                Cancel
              </button>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      <article className="invoicePaper">
        <div className="dispatchBar">
          <h2>{org.Name}</h2>
          <strong>
            {org.GSTIN ? "TAX INVOICE" : "INVOICE"} · {r.Number}
          </strong>
        </div>
        <div>{org.Address}</div>
        {org.GSTIN && <small>GSTIN {org.GSTIN}</small>}
        <div className="party">
          <div>
            <small>Bill to</small>
            <b>{r.Customer}</b>
            <div>{buyer.Address}</div>
            {buyer.GSTIN}
          </div>
          <div>
            <small>Invoice date</small>
            {displayDate(r.Date)}
            <small>Order number</small>
            {r["Order number"] || "—"}
          </div>
          <div>
            <small>Due date</small>
            {displayDate(r["Due date"])}
            <small>Terms</small>
            {r.Terms || "Custom"}
          </div>
        </div>
        {lines.map((l, i) => (
          <div key={i} className="paperLine">
            <b>{l.Item}</b>
            <span>
              {l.Quantity} {l.Unit} × {money(+l.Rate)}
            </span>
            <span>GST {l.Tax}%</span>
          </div>
        ))}
        {Object.entries({
          "Taxable amount": totals.base,
          CGST: totals.cgst,
          SGST: totals.sgst,
          IGST: totals.igst,
          [r.Withholding || "Withholding"]: totals.withheld,
          Adjustment: totals.adjustment,
          "Round off": totals.rounding,
          Total: totals.gross,
        }).map(
          ([k, n]) =>
            n !== 0 && (
              <div key={k} className="paperSum">
                {k}
                <b>{money(n / 100)}</b>
              </div>
            ),
        )}
        {r.Notes && <div>{r.Notes}</div>}
        {r.Conditions && <small>{r.Conditions}</small>}
      </article>
    </div>
  );
}
