import type { Cells } from "./operations";
import type { Result } from "./report-data";
export function csv(data: Cells[]) {
  return (
    "\uFEFF" +
    data
      .map((row) =>
        row
          .map((v) => {
            let value = String(v);
            if (typeof v === "string" && /^\s*[=+@-]/.test(value))
              value = "'" + value;
            return '"' + value.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
export const display = (x: string | number) =>
  typeof x === "number"
    ? x.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : x;
export async function exportReport(
  format: "csv" | "pdf",
  title: string,
  company: string,
  period: string,
  data: Result,
) {
  const { columns, lines, note } = data;
  const filename =
    title.replace(/[^a-z0-9]+/gi, "-") + "-" + period.slice(-10) + "." + format;
  let file: Blob;
  if (format === "csv")
    file = new Blob([csv([columns, ...lines])], {
      type: "text/csv;charset=utf-8",
    });
  else {
    const [{ jsPDF }, { autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const wide = columns.length > 6;
    const pdf = new jsPDF({
      orientation: wide ? "landscape" : "portrait",
      format: columns.length > 10 ? "a3" : "a4",
    });
    const width = pdf.internal.pageSize.width,
      height = pdf.internal.pageSize.height;
    const numeric = columns.map((_, i) =>
      lines.some((r) => typeof r[i] === "number"),
    );
    autoTable(pdf, {
      head: [columns],
      body: lines.map((row) => row.map(display)),
      theme: "striped",
      margin: { top: 36, bottom: 19, left: 12, right: 12 },
      styles: {
        fontSize: columns.length > 10 ? 8 : 9,
        cellPadding: 2.2,
        textColor: "#203241",
        overflow: "linebreak",
      },
      headStyles: { fillColor: "#116957", textColor: "#ffffff" },
      alternateRowStyles: { fillColor: "#f2f7f6" },
      didParseCell: ({ cell, column }) => {
        if (numeric[column.index]) cell.styles.halign = "right";
      },
      willDrawPage: () => {
        pdf.setFillColor("#116957").rect(0, 0, width, 2, "F");
        pdf
          .setFont("helvetica", "bold")
          .setTextColor("#153532")
          .setFontSize(15)
          .text(title, 12, 13);
        pdf
          .setFont("helvetica", "normal")
          .setFontSize(9)
          .text(company.slice(0, 65), 12, 20, { maxWidth: width - 95 })
          .text(period + "  |  INR", width - 12, 20, { align: "right" });
        if (note)
          pdf
            .setTextColor("#51616a")
            .setFontSize(8)
            .text(note, 12, 29, { maxWidth: width - 24 });
      },
      didDrawPage: ({ pageNumber }) => {
        pdf
          .setTextColor("#526575")
          .setFontSize(8)
          .text("Folio   /   " + title, 12, height - 9)
          .text("Page " + pageNumber, width - 12, height - 9, {
            align: "right",
          });
      },
    });
    if (!lines.length) pdf.text("No entries for this selection", 12, 53);
    file = pdf.output("blob");
  }
  const native = (
    window as Window & {
      ReactNativeWebView?: { postMessage: (data: string) => void };
    }
  ).ReactNativeWebView;
  if (native) {
    const reader = new FileReader();
    const payload = await new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    native.postMessage(
      JSON.stringify({ type: "folio-report", filename, payload }),
    );
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
