import { useState } from "react";
import { money, type Row } from "./model";
import { linkedCredit } from "./debit";
import { displayDate, todayIST } from "./delivery";
import { outstanding, paise } from "./books";
import { Button } from "./button";
import { Editor } from "./editor";

export function DebitView({
  note,
  rows,
  save,
  canWrite,
  close,
  open,
}: {
  note: Row;
  rows: Row[];
  save: (r: Row, remove?: boolean) => Promise<void>;
  canWrite: boolean;
  close: () => void;
  open: (r: Row) => void;
}) {
  const [edit, setEdit] = useState(false),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const linked = linkedCredit(note, rows);
  const bill = rows.find(
    (x) =>
      x.Type === "Bills" && x.Number === note.Bill && x.Vendor === note.Vendor,
  )!;
  const remaining = outstanding(bill, rows);
  const amounts = JSON.parse(note.ClaimTotals);
  const lines: Row[] = JSON.parse(note.Lines);
  const summary: [string, number][] = [
    ["Taxable value", amounts.base],
    ["CGST", amounts.cgst],
    ["SGST", amounts.sgst],
    ["IGST", amounts.igst],
    [
      "Other adjustments",
      amounts.gross - amounts.base - amounts.cgst - amounts.sgst - amounts.igst,
    ],
    ["Claim total", amounts.gross],
  ];
  const details = [
    ["Buyer", rows.find((x) => x.Type === "Company profile")?.Name || ""],
    ["Vendor", note.Vendor],
    ["Debit note", note.Number + " · " + displayDate(note.Date)],
    ["Original bill", note.Bill + " · " + displayDate(bill.Date)],
    ["Treatment", note.Treatment],
    ["Reason", note.Reason],
  ];
  async function download() {
    try {
      const { jsPDF } = await import("jspdf");
      const { autoTable } = await import("jspdf-autotable");
      const pdf = new jsPDF();
      pdf.setFontSize(17).text("Commercial debit note", 14, 19);
      pdf
        .setFontSize(10)
        .text(
          "Buyer claim in INR. This is not a supplier GST debit note.",
          14,
          27,
        );
      autoTable(pdf, {
        startY: 33,
        body: [
          ...details.map(([key, v]) => [key, v, "", ""]),
          [
            "Item / HSN",
            "Quantity",
            note.Treatment === "Return" ? "Rate" : "Reduction / unit",
            "GST",
          ],
          ...lines.map((l) => [
            [l.Item, l.HSN].filter(Boolean).join(" / "),
            l.Quantity + " " + (l.Unit || ""),
            l.Rate,
            l.Tax + "%",
          ]),
          ...summary
            .filter(([, n]) => n)
            .map(([label, n]) => [label, "", "", (n / 100).toFixed(2)]),
        ],
        styles: { cellWidth: "wrap", overflow: "linebreak" },
        columnStyles: {
          0: { cellWidth: 55 },
          1: { cellWidth: 60 },
          2: { cellWidth: 35 },
          3: { cellWidth: 30 },
        },
      });
      pdf.save(note.Number.replace(/[^a-z0-9-]/gi, "-") + ".pdf");
    } catch (e) {
      fail(String(e));
    }
  }
  if (edit && !linked && canWrite)
    return (
      <Editor
        initial={note}
        rows={rows}
        close={() => setEdit(false)}
        save={save}
      />
    );
  return (
    <div className="debitView">
      <div className="between">
        <h3>{note.Number}</h3>
        <span
          className="deliveryBadge"
          data-state={linked ? "Paid" : "Due today"}
        >
          {linked ? "Credit recorded" : "Pending supplier credit"}
        </span>
      </div>
      {details.map(([k, v]) => (
        <div key={k} className="between">
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
      {lines.map((l, i) => (
        <div className="party" key={i}>
          <b>
            {l.Item} {l.HSN}
          </b>
          <span>
            {l.Quantity} {l.Unit} × {money(+l.Rate)}
          </span>
          <span>GST {l.Tax}%</span>
        </div>
      ))}
      {summary
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} className="between">
            <span>{k}</span>
            <b>{money(v / 100)}</b>
          </div>
        ))}
      <div className="flex">
        <Button variant="outline" onClick={download}>
          Download PDF
        </Button>
        {canWrite && !linked && (
          <Button variant="outline" onClick={() => setEdit(true)}>
            Edit claim
          </Button>
        )}
      </div>
      {linked ? (
        <button className="link" onClick={() => open(linked)}>
          View supplier credit {linked.Number}
        </button>
      ) : (
        <>
          <p>
            Bill balance {money(remaining / 100)}. This claim has no ledger,
            stock or GST effect until a matching supplier credit is recorded.
          </p>
          {remaining < paise(note.Claim) ? (
            <p role="status">
              Claim exceeds the unpaid balance. Supplier refunds and advances
              require separate reconciliation.
            </p>
          ) : (
            canWrite && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (busy) return;
                  const form = new FormData(e.currentTarget);
                  lock(true);
                  try {
                    await save({
                      Type: "Vendor Credits",
                      DebitNote: note.id,
                      Number: String(form.get("number")),
                      Date: String(form.get("date")),
                      Vendor: note.Vendor,
                      Bill: note.Bill,
                      Treatment: note.Treatment,
                      Supply: note.Supply,
                      Lines: note.Lines,
                      Reason: note.Reason,
                      Notes: "Buyer debit note " + note.Number,
                    });
                  } catch (e) {
                    fail(String(e));
                    lock(false);
                  }
                }}
              >
                <div className="fields">
                  <label>
                    Supplier credit number *
                    <input name="number" required maxLength={64} />
                  </label>
                  <label>
                    Credit date *
                    <input
                      type="date"
                      name="date"
                      required
                      min={note.Date}
                      max={todayIST()}
                      defaultValue={todayIST()}
                    />
                  </label>
                </div>
                <label className="flex">
                  <input type="checkbox" required />I checked the supplier
                  credit, including GST, against this claim.
                </label>
                <Button disabled={busy}>Post vendor credit</Button>
              </form>
            )
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
