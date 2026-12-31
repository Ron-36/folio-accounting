import { jsPDF } from "jspdf";
import type { Row } from "./model";
import { invoiceTotal, tax } from "./books";
export function invoice(r: Row, c: Row, contact?: Row) {
  if (r.Issuer) c = JSON.parse(r.Issuer);
  const buyer: Row = r.Recipient ? JSON.parse(r.Recipient) : contact || {};
  const pdf = new jsPDF({ unit: "mm", format: "a4" }),
    lines: Row[] = JSON.parse(r.Lines),
    t = invoiceTotal(lines, r);
  const amount = (v: number) =>
    (v / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const fmt = (s: string) => s?.split("-").reverse().join("/") || "-";
  const accent = c["Brand colour"] || "#007957",
    ink = "#19332e",
    grey = "#536963";
  let y = 0;
  function text(
    value: string,
    x: number,
    pos: number,
    size = 10,
    bold = false,
    right = false,
    color = ink,
  ) {
    pdf
      .setFont("helvetica", bold ? "bold" : "normal")
      .setFontSize(size)
      .setTextColor(color)
      .text(value, x, pos, { align: right ? "right" : "left" });
  }
  function header() {
    pdf.setFillColor(accent).rect(0, 0, 210, 3, "F");
    text(c.GSTIN ? "TAX INVOICE" : "INVOICE", 14, 17, 16, true);
    text(r.Number, 196, 17, Math.min(12, 440 / r.Number.length), true, true);
    y = 27;
  }
  function space(h: number) {
    if (y + h > 276) {
      pdf.addPage();
      header();
      return true;
    }
    return false;
  }
  function wrap(s: string, width: number) {
    return pdf
      .setFont("helvetica", "normal")
      .setFontSize(10)
      .splitTextToSize(s.replaceAll("₹", "INR "), width) as string[];
  }
  function block(title: string, value: string) {
    if (!value) return;
    space(15);
    text(title, 14, y, 9, true, false, grey);
    y += 6;
    for (const line of wrap(value, 180)) {
      space(6);
      text(line, 14, y);
      y += 5;
    }
    y += 4;
  }
  function rule() {
    pdf.setDrawColor("#dbe6e2").line(14, y, 196, y);
  }
  header();
  block(
    "SELLER",
    [
      c.Name,
      c.Address,
      c.State,
      c.GSTIN && "GSTIN " + c.GSTIN,
      c.Phone,
      c.Email,
    ]
      .filter(Boolean)
      .join("  |  "),
  );
  space(23);
  rule();
  y += 7;
  text("Invoice date   " + fmt(r.Date), 14, y);
  text("Due date   " + fmt(r["Due date"]), 93, y);
  text(r.Terms || "Custom terms", 196, y, 10, false, true);
  y += 7;
  block(
    "ORDER DETAILS",
    [
      r["Order number"] && "Order " + r["Order number"],
      r.Salesperson && "Salesperson " + r.Salesperson,
    ]
      .filter(Boolean)
      .join("   |   "),
  );
  block(
    "BILL TO",
    [
      r.Customer,
      buyer.Address,
      buyer.State,
      buyer.Email,
      buyer.Phone,
      buyer["GST treatment"],
      buyer.GSTIN && "GSTIN " + buyer.GSTIN,
    ]
      .filter(Boolean)
      .join("  |  "),
  );
  block(
    "SHIP TO",
    [
      buyer["Shipping address"] || buyer.Address || r.Customer,
      buyer["Place of supply"] || buyer.State,
      r.Supply || "Intra-state",
    ]
      .filter(Boolean)
      .join("  |  "),
  );
  function columns() {
    pdf.setFillColor("#e8f4ef").rect(14, y - 5, 182, 10, "F");
    text("ITEM / HSN OR SAC", 17, y + 1, 8, true);
    for (const [k, x] of [
      ["QTY", 93],
      ["RATE", 125],
      ["TAX", 155],
      ["NET (INR)", 193],
    ] as const)
      text(k, x, y + 1, 8, true, true);
    y += 12;
  }
  space(25);
  columns();
  for (const [i, l] of lines.entries()) {
    const item = wrap(
      [
        String(i + 1) + ". " + l.Item,
        l.Description,
        l.HSN && "HSN/SAC " + l.HSN,
        l.Unit && "Unit: " + l.Unit,
      ]
        .filter(Boolean)
        .join("\n"),
      57,
    );
    const code = wrap(
      l.Code && !l.Code.startsWith("GST" + l.Tax + " [")
        ? l.Code + " " + l.Tax + "%"
        : l.Tax + "%",
      26,
    );
    const n = Math.max(item.length, code.length);
    if (space(Math.min(5 * n + 8, 210))) columns();
    for (let j = 0; j < n; j++) {
      if (space(8)) columns();
      if (item[j]) text(item[j], 17, y);
      if (code[j]) text(code[j], 155, y, 9, false, true);
      if (!j) {
        text(
          l.Quantity,
          93,
          y,
          Math.min(10, 90 / l.Quantity.length),
          false,
          true,
        );
        text(amount(Math.round(+l.Rate * 100)), 125, y, 8, false, true);
        text(amount(tax([l]).base), 193, y, 9, true, true);
      }
      y += 5;
    }
    rule();
    y += 7;
  }
  const sums: [string, number][] = [["Subtotal", t.base]];
  if (r.Supply === "Inter-state") sums.push(["IGST", t.igst]);
  else sums.push(["CGST", t.cgst], ["SGST", t.sgst]);
  if (t.withheld)
    sums.push([r.Withholding + " " + r.Percent + "%", t.withheld]);
  if (t.adjustment) sums.push(["Adjustment", t.adjustment]);
  if (t.rounding) sums.push(["Round off", t.rounding]);
  space(sums.length * 7 + 20);
  for (const [k, v] of sums) {
    text(k, 110, y, 10, false, false, grey);
    text(amount(v), 193, y, 10, false, true);
    y += 7;
  }
  pdf.setFillColor("#e8f4ef").rect(106, y - 4, 90, 12, "F");
  text("Total INR", 110, y + 4, 11, true);
  text(amount(t.gross), 193, y + 4, 12, true, true);
  y += 17;
  block("CUSTOMER NOTES", r.Notes);
  block("TERMS AND CONDITIONS", r.Conditions);
  block("ADDITIONAL INFORMATION", c["Invoice footer"]);
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    text("Amounts in INR", 14, 287, 8, false, false, grey);
    text("Page " + i + " of " + pages, 196, 287, 8, false, true, grey);
  }
  return pdf;
}
