import { useState } from "react";
import { Row, money } from "./model";
import { todayIST, status } from "./delivery";
import { outstanding } from "./books";
import { Button } from "./button";
import {
  Cells,
  inventory,
  statement,
  reminders,
  reminderLinks,
  gstr,
  gstHeader,
  gstColumns,
  bankColumns,
  register,
  reconcile,
} from "./operations";

function csv(data: Cells[]) {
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
function download(name: string, data: Cells[]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([csv(data)], { type: "text/csv;charset=utf-8" }),
  );
  link.download = name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function Grid({
  title,
  columns,
  lines,
}: {
  title: string;
  columns: string[];
  lines: Cells[];
}) {
  return (
    <section className="opCard">
      <div className="opBar">
        <h3>{title}</h3>
        <Button
          variant="outline"
          disabled={!lines.length}
          onClick={() => download(title, [columns, ...lines])}
        >
          Export CSV
        </Button>
      </div>
      {lines.length ? (
        <div className="scroll" tabIndex={0}>
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((line, i) => (
                <tr key={i}>
                  {line.map((v, j) => (
                    <td key={j} data-field={columns[j]}>
                      {v === "" ? "—" : v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No records for this selection.</p>
      )}
    </section>
  );
}
function Metrics({ values }: { values: Record<string, string | number> }) {
  return (
    <div className="opMetrics">
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <b>{v}</b>
        </div>
      ))}
    </div>
  );
}
function Match({
  rows,
  start,
  end,
  gst,
  save,
}: {
  rows: Row[];
  start: string;
  end: string;
  gst: boolean;
  save?: (r: Row) => Promise<void>;
}) {
  const columns = gst ? gstColumns : bankColumns;
  const source = gst ? "GSTR-2B" : "Bank";
  const books = register(rows, gst, start, end);
  const [uploaded, set] = useState<Cells[]>(),
    [message, say] = useState(""),
    [only, filter] = useState(false),
    [busy, lock] = useState(false);
  const [pairs, link] = useState<[number, number][]>([]);
  const [selected, choose] = useState("");
  const comparison = uploaded ? reconcile(books, uploaded, gst) : [];
  const manual = new Map(
    pairs.filter(
      ([a, b]) =>
        comparison[a]?.[0] === "Books only" &&
        comparison[b]?.[0] === "Import only" &&
        comparison[a][3] === comparison[b][6],
    ),
  );
  const taken = new Set(manual.values());
  const result = comparison.flatMap((row, i) =>
    taken.has(i)
      ? []
      : manual.has(i)
        ? [
            [
              "Manual match",
              ...row.slice(1, 4),
              ...comparison[manual.get(i)!].slice(4),
            ],
          ]
        : [row],
  );
  const sum = (lines: Cells[]) =>
    lines.reduce(
      (n, line) =>
        n +
        (gst ? [4, 5, 6] : [2]).reduce(
          (total, k) => total + Math.round(Number(line[k]) * 100),
          0,
        ),
      0,
    );
  const chosen = selected === "" ? undefined : comparison[Number(selected)];
  const headers = [
    "Result",
    ...columns.map((k) => "Books · " + k),
    ...columns.map((k) => source + " · " + k),
  ];
  const matched = result.filter(
    (x) => x[0] === "Matched" || x[0] === "Manual match",
  ).length;
  async function ingest(file: File) {
    set(undefined);
    link([]);
    choose("");
    say("");
    try {
      if (file.size > 2000000) throw Error("Choose a CSV under 2 MB");
      const { parse } = await import("csv-parse/browser/esm/sync");
      const data: string[][] = parse(await file.text(), {
        bom: true,
        trim: true,
        skip_empty_lines: true,
      });
      if (
        !data.length ||
        data.shift()?.join(",").toLowerCase() !==
          columns.join(",").toLowerCase() ||
        !data.length ||
        data.length > 3000
      )
        throw Error(
          "Use the template with 1–3,000 rows and unchanged headers.",
        );
      const imported = data.map((row, i) => {
        const d = row[gst ? 2 : 0];
        if (
          !/^\d{4}-\d\d-\d\d$/.test(d) ||
          !Number.isFinite(Date.parse(d)) ||
          new Date(d).toISOString().slice(0, 10) !== d ||
          d < start ||
          d > end
        )
          throw Error("Check the date and selected period for row " + (i + 2));
        return row.map((v, j) => {
          if (j < (gst ? 3 : 2)) return v.trim();
          if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(v))
            throw Error("Invalid INR value in row " + (i + 2));
          return Number(v);
        });
      });
      set(imported);
    } catch (e) {
      say((e as Error).message);
    }
  }
  async function archive() {
    lock(true);
    try {
      const name =
        source + " reconciliation " + start + " to " + end + " " + Date.now();
      const bytes = new TextEncoder().encode(csv([headers, ...result]));
      if (bytes.length > 620000)
        throw Error("Use a shorter date range to save this report.");
      await save?.({
        Name: name,
        Date: todayIST(),
        Type: "Documents",
        Filename: name + ".csv",
        File:
          "data:text/csv;base64," +
          btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")),
      });
      say("Saved in Documents.");
    } catch (e) {
      say((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <section className="opCard">
        <h3>Compare with {source}</h3>
        <p>
          {gst
            ? "Use one row per document in the 2B template. Match supplier GSTIN and number, then check the date and tax split. Use negative values for credits."
            : "Use signed INR amounts. Money received is positive and money paid is negative. Match each non-cash entry once by reference, date and amount."}{" "}
          Dates use YYYY-MM-DD. No entries are posted automatically.
        </p>
        <div className="opBar">
          <Button
            variant="outline"
            onClick={() => download(source + " template", [columns])}
          >
            Download template
          </Button>
          <label>
            Import CSV
            <input
              type="file"
              accept=".csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void ingest(file);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {message && <p role="status">{message}</p>}
      </section>
      {uploaded ? (
        <>
          <Metrics
            values={{
              Matched: matched,
              "Needs review": result.length - matched,
              "Books only": result.filter((x) => x[0] === "Books only").length,
              "Import only": result.filter((x) => x[0] === "Import only")
                .length,
            }}
          />
          <Metrics
            values={{
              [gst ? "Book GST" : "Book movement"]: money(sum(books) / 100),
              [gst ? "Imported GST" : "Bank movement"]: money(
                sum(uploaded) / 100,
              ),
              Difference: money((sum(books) - sum(uploaded)) / 100),
            }}
          />
          {!gst && (
            <section className="opCard">
              <h3>Match different references</h3>
              <small>
                Pair an unmatched book entry with a bank line for the same
                signed amount.
              </small>
              <div className="opBar">
                <label>
                  Book entry
                  <select
                    value={selected}
                    onChange={(e) => choose(e.target.value)}
                  >
                    <option value="">Choose entry</option>
                    {comparison.map(
                      (r, i) =>
                        r[0] === "Books only" &&
                        !manual.has(i) && (
                          <option key={i} value={i}>
                            {r.slice(1, 4).join(" · ")} (#{i + 1})
                          </option>
                        ),
                    )}
                  </select>
                </label>
                {chosen && (
                  <label>
                    Bank entry
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) {
                          link([
                            ...pairs,
                            [Number(selected), Number(e.target.value)],
                          ]);
                          choose("");
                        }
                      }}
                    >
                      <option value="">Select to match</option>
                      {comparison.map(
                        (r, i) =>
                          r[0] === "Import only" &&
                          !taken.has(i) &&
                          r[6] === chosen[3] && (
                            <option key={i} value={i}>
                              {r.slice(4).join(" · ")} (#{i + 1})
                            </option>
                          ),
                      )}
                    </select>
                  </label>
                )}
                {!!pairs.length && (
                  <Button
                    variant="outline"
                    onClick={() => link(pairs.slice(0, -1))}
                  >
                    Undo last match
                  </Button>
                )}
              </div>
            </section>
          )}
          <div className="opBar">
            <Button variant="outline" onClick={() => filter(!only)}>
              {only ? "Show all" : "Show exceptions"}
            </Button>
            {save && (
              <Button disabled={busy} onClick={archive}>
                Save report to Documents
              </Button>
            )}
          </div>
          <Grid
            title={source + " reconciliation"}
            columns={headers}
            lines={
              only
                ? result.filter(
                    (r) => r[0] !== "Matched" && r[0] !== "Manual match",
                  )
                : result
            }
          />
        </>
      ) : (
        <Grid title="Book entries" columns={columns} lines={books} />
      )}
    </>
  );
}
export function Operations({
  page,
  rows,
  save,
  open,
}: {
  page: string;
  rows: Row[];
  save?: (r: Row) => Promise<void>;
  open: (r: Row) => void;
}) {
  const today = todayIST();
  const [start, from] = useState(today.slice(0, 8) + "01"),
    [end, to] = useState(today),
    [kind, choose] = useState("Customers"),
    [party, pick] = useState(""),
    [item, select] = useState(""),
    [low, toggle] = useState(false),
    [windowDays, period] = useState("7");
  function content() {
    if (page === "Stock ledger" || page === "Margins") {
      const data = inventory(rows, end, start);
      if (page === "Margins")
        return (
          <>
            <small>
              Estimated gross margin excluding GST. Cost uses net purchase cost
              per unit in this period, falling back to the saved item cost.
              Quantities are net of credits. Missing costs are left blank.
            </small>
            <Grid
              title="Purchase and sales margins"
              columns={[
                "Item",
                "Purchased",
                "Net purchases ₹",
                "Sold",
                "Net sales ₹",
                "Unit cost ₹",
                "Gross profit ₹",
                "Margin",
              ]}
              lines={data.margins}
            />
          </>
        );
      return (
        <>
          <Metrics
            values={{
              "Tracked items": data.items.length,
              "Low or negative": data.low.length,
              "Negative stock": data.items.filter((x) => x[5] === "Negative")
                .length,
            }}
          />
          <div className="opBar">
            <Button variant="outline" onClick={() => toggle(!low)}>
              {low ? "Show all items" : "Low stock only"}
            </Button>
            <small>
              Set the reorder level in Items. Services are excluded.
            </small>
          </div>
          <Grid
            title="Stock on hand"
            columns={[
              "Item",
              "SKU",
              "Unit",
              "On hand",
              "Reorder level",
              "Status",
            ]}
            lines={low ? data.low : data.items}
          />
          <label>
            Movement history
            <select value={item} onChange={(e) => select(e.target.value)}>
              <option value="">All goods</option>
              {data.items.map((x) => (
                <option key={x[0]}>{x[0]}</option>
              ))}
            </select>
          </label>
          <Grid
            title="Stock movements"
            columns={[
              "Date",
              "Item",
              "Source",
              "Reference",
              "In",
              "Out",
              "Balance",
              "Unit",
            ]}
            lines={data.movements.filter((x) => !item || item === x[1])}
          />
        </>
      );
    }
    if (page === "Party statements") {
      const names = rows
        .filter((x) => x.Type === kind)
        .map((x) => x.Name)
        .sort();
      const name = names.includes(party) ? party : names[0] || "";
      const data = statement(rows, kind, name, start, end);
      return (
        <>
          <div className="opBar">
            <label>
              Account type
              <select
                value={kind}
                onChange={(e) => {
                  choose(e.target.value);
                  pick("");
                }}
              >
                <option>Customers</option>
                <option>Vendors</option>
              </select>
            </label>
            <label>
              Account
              <select value={name} onChange={(e) => pick(e.target.value)}>
                {names.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          <Metrics
            values={{
              Opening: money(data.opening / 100),
              [kind === "Customers" ? "Receivable" : "Payable"]: money(
                data.balance / 100,
              ),
              "Overdue documents": money(data.overdue / 100),
            }}
          />
          <Grid
            title={name + " statement"}
            columns={[
              "Date",
              "Type",
              "Reference",
              "Against",
              "Charge ₹",
              "Paid or credited ₹",
              "Balance ₹",
            ]}
            lines={data.lines}
          />
          <Grid
            title={name + " outstanding at " + end}
            columns={["Number", "Date", "Due", "Age", "Outstanding ₹"]}
            lines={data.open}
          />
          <small>
            Unallocated payments affect the account balance but do not settle
            individual documents.
          </small>
        </>
      );
    }
    if (page === "Payment reminders") {
      const queue = reminders(rows).filter(
        (x) =>
          (Date.parse(x["Due date"]) - Date.parse(today)) / 86400000 <=
          +windowDays,
      );
      return (
        <>
          <label>
            Due by
            <select value={windowDays} onChange={(e) => period(e.target.value)}>
              <option value="-1">Overdue only</option>
              <option value="0">Today</option>
              <option value="7">Next 7 days</option>
              <option value="30">Next 30 days</option>
            </select>
          </label>
          <small>
            Review messages in your mail app or WhatsApp before sending. Settled
            invoices leave this list automatically.
          </small>
          {!queue.length && <p>No reminders due.</p>}
          {queue.map((r) => {
            const links = reminderLinks(r, rows);
            return (
              <section className="opCard" key={r.id}>
                <div className="opBar">
                  <button className="link" onClick={() => open(r)}>
                    {r.Number} · {r.Customer}
                  </button>
                  <b>{money(outstanding(r, rows) / 100)}</b>
                  <small>{status(r, rows).label}</small>
                </div>
                <p>{links.message}</p>
                <div className="opBar">
                  <a className="link" href={links.email}>
                    Email reminder
                  </a>
                  <a
                    className="link"
                    href={links.whatsapp}
                    target="_blank"
                    rel="noreferrer"
                  >
                    WhatsApp reminder
                  </a>
                </div>
              </section>
            );
          })}
        </>
      );
    }
    if (page === "GSTR-1") {
      const data = gstr(rows, start, end);
      const sum = (i: number) =>
        money(data.reduce((n, l) => n + Number(l[i]), 0));
      return (
        <>
          <Metrics
            values={{
              Taxable: sum(10),
              CGST: sum(11),
              SGST: sum(12),
              IGST: sum(13),
            }}
          />
          <small>
            Sales and credit note working papers in INR. Review GSTIN, place of
            supply, classifications and exemptions before filing. This CSV is
            for review, not direct GST portal upload.
          </small>
          <Grid
            title={"GSTR-1 " + start + " to " + end}
            columns={gstHeader}
            lines={data}
          />
        </>
      );
    }
    return (
      <Match
        key={
          start +
          end +
          JSON.stringify(
            register(rows, page === "GST reconciliation", start, end),
          )
        }
        gst={page === "GST reconciliation"}
        start={start}
        end={end}
        rows={rows}
        save={save}
      />
    );
  }
  return (
    <div className="operations">
      {page !== "Payment reminders" && (
        <div className="opBar">
          <label>
            From
            <input
              type="date"
              value={start}
              onChange={(e) => from(e.target.value)}
            />
          </label>
          <label>
            Through
            <input
              type="date"
              value={end}
              onChange={(e) => to(e.target.value)}
            />
          </label>
          <Button
            variant="outline"
            onClick={() => {
              from(
                String(+today.slice(0, 4) - (+today.slice(5, 7) < 4 ? 1 : 0)) +
                  "-04-01",
              );
              to(today);
            }}
          >
            Financial year to date
          </Button>
        </div>
      )}
      {!start || !end || start > end ? (
        <p>Choose a valid date range.</p>
      ) : (
        content()
      )}
    </div>
  );
}
