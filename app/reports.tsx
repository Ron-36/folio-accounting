import { todayIST } from "./delivery";
import { useState } from "react";
import { Row, money } from "./model";
import { accounts, balances, entries } from "./books";
const cash = (value: number) => money(value / 100);
export function Reports({ rows, filtered }: { rows: Row[]; filtered: Row[] }) {
  const [report, pick] = useState("Profit and loss"),
    [account, choose] = useState("Bank");
  const period = balances(filtered),
    all = balances(rows.filter((r) => r.Date <= todayIST())),
    lines = filtered
      .flatMap(entries)
      .sort((a, b) => a.date.localeCompare(b.date));
  const gst = ["CGST", "SGST", "IGST"];
  const reports: Record<string, (string | number)[][]> = {
    "Profit and loss": [
      ["Revenue", cash(-period.b.Sales)],
      ["Purchases", cash(period.b.Purchases)],
      ["Expenses", cash(period.b.Expenses)],
      ["Net profit", cash(period.profit)],
    ],
    "Balance sheet": [
      ...accounts.slice(0, 5).map((a) => [a, cash(all.b[a])]),
      ["TDS receivable", cash(all.b["TDS receivable"])],
      ["TCS receivable", cash(all.b["TCS receivable"])],
      ["Total assets", cash(all.assets)],
      ...accounts.slice(5, 10).map((a) => [a, cash(-all.b[a])]),
      ["TCS payable", cash(-all.b["TCS payable"])],
      ["TDS payable", cash(-all.b["TDS payable"])],
      ["RCM payable", cash(-all.b["RCM payable"])],
      ["Cumulative profit", cash(all.profit)],
      [
        "Liabilities and equity",
        cash(all.capital + all.liabilities + all.profit),
      ],
    ],
    "GST summary": gst.map((k) => [
      k,
      cash(-period.b["Output " + k]),
      cash(period.b["Input " + k]),
      cash(-period.b["Output " + k] - period.b["Input " + k]),
    ]),
    Journal: lines.map((l) => [
      l.date,
      l.ref,
      l.account,
      l.value > 0 ? cash(l.value) : "—",
      l.value < 0 ? cash(-l.value) : "—",
    ]),
    Ledger: lines
      .filter((l) => l.account === account)
      .map((l) => [
        l.date,
        l.ref,
        l.value > 0 ? cash(l.value) : "—",
        l.value < 0 ? cash(-l.value) : "—",
      ]),
  };
  const headings =
    report === "GST summary"
      ? ["Tax", "Output", "Input", "Net"]
      : report === "Journal"
        ? ["Date", "Reference", "Account", "Debit", "Credit"]
        : report === "Ledger"
          ? ["Date", "Reference", "Debit", "Credit"]
          : ["Account", "Amount"];
  return (
    <section className="books">
      <div className="flex">
        <select
          aria-label="Financial statement"
          value={report}
          onChange={(e) => pick(e.target.value)}
        >
          {Object.keys(reports).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {report === "Ledger" && (
          <select
            aria-label="Ledger account"
            value={account}
            onChange={(e) => choose(e.target.value)}
          >
            {accounts.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        )}
        <small>
          {report === "Balance sheet"
            ? "All entries through " + todayIST()
            : "Selected period"}
        </small>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {headings.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {reports[report].map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!reports[report].length && <p>No entries for this selection</p>}
    </section>
  );
}
