import { jsPDF } from "jspdf";
import type { Row } from "./model";
import { tax } from "./books";
export function invoice(r: Row, c: Row, contact?: Row) {
  if (r.Issuer) c = JSON.parse(r.Issuer);
  if (r.Recipient) contact = JSON.parse(r.Recipient);
  const pdf = new jsPDF(),
    lines: Row[] = JSON.parse(r.Lines),
    t = tax(lines, r.Supply);
  let y = 0;
  const amount = (n: number) => (n / 100).toFixed(2);
  function header() {
    pdf.setFillColor(c["Brand colour"] || "#008560").rect(0, 0, 210, 30, "F");
    pdf
      .setTextColor(255)
      .setFontSize(17)
      .text((c.Name || "Folio").slice(0, 30), 14, 18)
      .text("INVOICE", 195, 18, { align: "right" });
    pdf.setTextColor(30, 42, 55).setFontSize(10);
    y = 42;
  }
  function row(left: string, right = "") {
    for (const line of pdf.splitTextToSize(left, 125)) {
      if (y > 275) {
        pdf.addPage();
        header();
      }
      pdf.text(line, 14, y);
      if (right) pdf.text(right, 195, y, { align: "right" });
      right = "";
      y += 7;
    }
  }
  header();
  row(
    [c.Address, c.Email, c.GSTIN && "GSTIN " + c.GSTIN]
      .filter(Boolean)
      .join(" | ") || " ",
    r.Date,
  );
  row("Invoice " + r.Number, "Due " + r["Due date"]);
  row(
    "Bill to " +
      [r.Customer, contact?.Address, contact?.GSTIN]
        .filter(Boolean)
        .join(" | "),
  );
  y += 6;
  row("Item / Quantity x Unit rate / GST", "Net INR");
  for (const l of lines)
    row(
      l.Item + " / " + l.Quantity + " x " + l.Rate + " / " + l.Tax + "%",
      amount(tax([l]).base),
    );
  y += 6;
  for (const [k, v] of Object.entries(t))
    if (v) row(k === "gross" ? "Total INR" : k.toUpperCase(), amount(v));
  if (r.Notes) row(r.Notes);
  if (c["Invoice footer"]) row(c["Invoice footer"]);
  return pdf;
}
