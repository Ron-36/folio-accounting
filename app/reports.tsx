import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  FileDown,
  Files,
  Folder,
  Search,
  Star,
  Table2,
  Printer,
} from "lucide-react";
import { accounts } from "./books";
import type { Row } from "./model";
import { todayIST, stamp } from "./delivery";
import { catalog, groups, report, snapshot, fyStart } from "./report-data";
import { exportReport, display } from "./report-export";
import { Button } from "./button";
import "./reports.css";

type Preferences = { stars: string[]; history: Record<string, string> };
const all = "All reports",
  fav = "Favourites",
  recent = "Recently viewed";
export function Reports({
  rows,
  scope,
  company,
}: {
  rows: Row[];
  scope: string;
  company: string;
}) {
  const today = todayIST(),
    key = "folio-reports-" + scope;
  const [pref, setPref] = useState<Preferences>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch {}
    return { stars: [], history: {} };
  });
  const [group, filter] = useState(all),
    [query, search] = useState(""),
    [name, pick] = useState(""),
    [account, choose] = useState("Bank"),
    [start, from] = useState(fyStart(today)),
    [end, to] = useState(today),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  function remember(next: Preferences) {
    setPref(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      fail("This browser could not save your report preferences.");
    }
  }
  function open(title: string) {
    fail("");
    pick(title);
    if (title)
      remember({
        ...pref,
        history: { ...pref.history, [title]: String(Date.now()) },
      });
  }
  function star(title: string) {
    const active = pref.stars.includes(title);
    return (
      <button
        className="repStar"
        aria-label={"Favourite " + title}
        aria-pressed={active}
        onClick={() =>
          remember({
            ...pref,
            stars: active
              ? pref.stars.filter((x) => x !== title)
              : [...pref.stars, title],
          })
        }
      >
        <Star fill={active ? "currentColor" : "none"} />
      </button>
    );
  }
  const match = (section: string) =>
    catalog.filter(
      (x) =>
        section === all ||
        (section === fav
          ? pref.stars.includes(x.name)
          : section === recent
            ? pref.history[x.name]
            : x.group === section),
    );
  const found = match(group).filter((x) =>
    (x.name + " " + x.group).toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (group === recent)
    found.sort((a, b) => +pref.history[b.name] - +pref.history[a.name]);
  const point = snapshot(name);
  const valid = Boolean(end && (point || (start && start <= end)));
  const data = useMemo(
    () => (name && valid ? report(name, rows, start, end, account) : null),
    [rows, name, start, end, account, valid],
  );
  const title = name === "Ledger" ? name + " - " + account : name;
  const period = point ? "As of " + end : start + " to " + end;
  async function download(kind: "csv" | "pdf") {
    if (!data) return;
    lock(true);
    fail("");
    try {
      await exportReport(kind, title, company, period, data);
    } catch {
      fail("Download failed. Please retry or use Print.");
    } finally {
      lock(false);
    }
  }
  const menu = [all, fav, recent, ...Object.keys(groups)];
  return (
    <div className="repRoot">
      {error && <p role="alert">{error}</p>}
      {!name ? (
        <div className="repGrid">
          <section className="repNav" aria-label="Report categories">
            {menu.map((g, i) => {
              const Icon = [Files, Star, Clock3][i] || Folder;
              return (
                <div key={g}>
                  {i === 3 && <h4>Categories</h4>}
                  <button
                    aria-pressed={group === g}
                    onClick={() => {
                      filter(g);
                      search("");
                    }}
                  >
                    <Icon />
                    {g}
                    <small>{match(g).length}</small>
                  </button>
                </div>
              );
            })}
          </section>
          <section className="repDirectory">
            <div className="repBar">
              <h3>
                {group} <span>{found.length}</span>
              </h3>
              <select
                className="repMobile"
                aria-label="Report category"
                value={group}
                onChange={(e) => {
                  filter(e.target.value);
                  search("");
                }}
              >
                {menu.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
              <label className="repSearch">
                <Search />
                <input
                  type="search"
                  aria-label="Search reports"
                  placeholder="Search reports"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
            </div>
            <div className="repLine repHead">
              <span>Report name</span>
              <span>Category</span>
              <span>Created by</span>
              <span>Last visited · IST</span>
            </div>
            {found.map((x) => (
              <div key={x.name} className="repLine">
                <div className="repName">
                  {star(x.name)}
                  <button onClick={() => open(x.name)}>{x.name}</button>
                </div>
                <span>{x.group}</span>
                <span>System</span>
                <span>
                  {pref.history[x.name]
                    ? stamp(pref.history[x.name]).replace(" IST", "")
                    : "—"}
                </span>
                <button
                  className="repArrow"
                  aria-label={"Open " + x.name}
                  onClick={() => open(x.name)}
                >
                  <ArrowRight />
                </button>
              </div>
            ))}
            {!found.length && (
              <p>
                {query
                  ? "No reports match your search."
                  : group === fav
                    ? "Star a report to add it here."
                    : "Open a report to see it here."}
              </p>
            )}
          </section>
        </div>
      ) : (
        <section className="repDetail">
          <div className="repBar repControls">
            <button className="link" onClick={() => open("")}>
              <ArrowLeft />
              Back to reports
            </button>
            <div className="repActions">
              <Button
                variant="outline"
                disabled={!data || busy}
                onClick={() => download("csv")}
              >
                <Table2 />
                CSV
              </Button>
              <Button disabled={!data || busy} onClick={() => download("pdf")}>
                <FileDown />
                PDF
              </Button>
              <button
                aria-label="Print report"
                disabled={!data}
                onClick={() => window.print()}
              >
                <Printer />
              </button>
            </div>
          </div>
          <div className="repTitle">
            <h2>{title}</h2>
            {star(name)}
          </div>
          <small>
            {company} · {period} · INR
          </small>
          <div className="repFilters repControls">
            <label>
              Report
              <select
                aria-label="Financial statement"
                value={name}
                onChange={(e) => open(e.target.value)}
              >
                {catalog.map((x) => (
                  <option key={x.name}>{x.name}</option>
                ))}
              </select>
            </label>
            {name === "Ledger" && (
              <label>
                Account
                <select
                  aria-label="Ledger account"
                  value={account}
                  onChange={(e) => choose(e.target.value)}
                >
                  {accounts.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
            )}
            {!point && (
              <label>
                From
                <input
                  type="date"
                  value={start}
                  onChange={(e) => from(e.target.value)}
                />
              </label>
            )}
            <label>
              {point ? "As of" : "To"}
              <input
                type="date"
                value={end}
                onChange={(e) => to(e.target.value)}
              />
            </label>
            <button
              className="link"
              onClick={() => {
                from(fyStart(today));
                to(today);
              }}
            >
              {point ? "Today" : "This FY"}
            </button>
          </div>
          {!data ? (
            <p role="alert">
              Choose valid dates with the start on or before the end.
            </p>
          ) : (
            <>
              {data.note && <div className="repNote">{data.note}</div>}
              <div className="scroll" tabIndex={0}>
                <table>
                  <thead>
                    <tr>
                      {data.columns.map((h, i) => (
                        <th
                          key={h}
                          className={
                            data.lines.some((r) => typeof r[i] === "number")
                              ? "repNum"
                              : ""
                          }
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.lines.map((r, i) => (
                      <tr key={i}>
                        {r.map((x, j) => (
                          <td
                            key={j}
                            className={typeof x === "number" ? "repNum" : ""}
                          >
                            {display(x)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!data.lines.length && <p>No entries for this selection</p>}
            </>
          )}
        </section>
      )}
    </div>
  );
}
