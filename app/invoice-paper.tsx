import { money, type Row } from "./model";
import { displayDate } from "./delivery";
import type { invoiceTotal } from "./books";
export function InvoicePaper({
  r,
  org,
  buyer,
  lines,
  totals,
}: {
  r: Row;
  org: Row;
  buyer: Row;
  lines: Row[];
  totals: ReturnType<typeof invoiceTotal>;
}) {
  return (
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
  );
}
