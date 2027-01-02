"use client";
import { DebitView } from "./debit-view";
import { debitType, pendingNote, sourceLines, linkedCredit } from "./debit";
import { ItemList } from "./item-list";
import { demoWrites } from "./spark";
import { Guide, Setup, History, translator } from "./guidance";
import { Globe } from "lucide-react";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Box,
  Warehouse,
  ShoppingCart,
  ShoppingBag,
  ChartNoAxesColumn,
  Folder,
  Settings,
  ChevronDown,
  Plus,
  Search,
  Menu,
  X,
  CalendarDays,
  ArrowRight,
  Building2,
  UserRound,
  Layers,
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
  LogOut,
} from "lucide-react";
import type { FirebaseApp } from "firebase/app";
import { getAuth, signOut } from "firebase/auth";
import { leave } from "./preview";
import { Admin, attempt } from "./admin";
import { Reports } from "./reports";
import { useWorkspace } from "./workspace";
import { financial, nextRun } from "./books";
import { allowed } from "./policy";
import { sales, buying, forms, Row, money, month, date, seed } from "./model";
import { PurchaseEditor } from "./purchase-editor";
import { InvoiceList, InvoiceView } from "./invoice-list";
import { InvoiceEditor } from "./invoice-editor";
import { ready } from "./india";
import { Editor } from "./editor";
import { Dashboard } from "./dashboard";
import { Operations } from "./operations-view";
import { inventory, pages, reminders } from "./operations";
import { status, todayIST } from "./delivery";
import { postedRows } from "./posting";
import { Button } from "./button";
const nav: [string, typeof Box, string[]?][] = [
  ["Dashboard", LayoutDashboard],
  ["Items", Box],
  ["Inventory", Warehouse, ["Stock ledger", "Inventory Adjustments"]],
  ["Sales", ShoppingCart, sales],
  ["Purchases", ShoppingBag, buying],
  ["Business tools", Layers, pages.slice(1)],
  ["Journals", FileText],
  ["Reports", ChartNoAxesColumn],
  ["Documents", Folder],
  [
    "Settings",
    Settings,
    [
      "Workspace",
      "Personal profile",
      "Company profile",
      "Taxes",
      "Salespersons",
    ],
  ],
];
const title = (s: string) =>
  s === "Taxes"
    ? "Tax"
    : s === "Inventory Adjustments"
      ? "Inventory adjustment"
      : s.endsWith("profile")
        ? s
        : s === "Payments Received"
          ? "Payment received"
          : s === "Payments Made"
            ? "Payment made"
            : s.slice(0, -1);
export default function Home({
  app = null,
  prefix = "",
}: {
  app?: FirebaseApp | null;
  prefix?: string;
}) {
  const w = useWorkspace(app, prefix),
    { uid, rows, error, fail } = w;
  useEffect(() => {
    open("");
    go("Dashboard");
    search("");
    show(false);
  }, [w.id, uid]);
  const [page, go] = useState("Dashboard"),
    [group, toggle] = useState(""),
    [menu, show] = useState(false),
    [modal, open] = useState(""),
    [editing, edit] = useState<Row>({}),
    [q, search] = useState(""),
    [count, period] = useState(6);
  const complete = ready(rows);
  const canWrite = complete && w.role !== "Viewer";
  const [lang, language] = useState("en"),
    [dark, theme] = useState(false),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [sort, order] = useState(""),
    [payment, filter] = useState("");
  const tr = translator(lang);
  useEffect(() => {
    language(localStorage.getItem("folio-language") || "en");
    theme(localStorage.getItem("folio-theme") === "dark");
  }, []);
  function resetFilters() {
    start("");
    end("");
    order("");
    filter("");
  }
  useEffect(resetFilters, [page, w.id]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        open("");
        show(false);
      }
      if (modal) return;
      if (e.altKey && canWrite && !e.repeat && !e.ctrlKey) {
        const key = e.key.toLowerCase();
        if (key === "n") open("New transaction");
        if (key === "i") editor("Invoices");
        if (key === "b") editor("Bills");
        if (["n", "i", "b"].includes(key)) {
          show(false);
          e.preventDefault();
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        open("Search");
        search("");
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [modal, canWrite, w.id]);
  if (app && !uid) return <p>Opening your workspace…</p>;
  if (app && !w.current)
    return (
      <main className="login">
        <section>
          <h2>Folio workspace</h2>
          {error}
          {w.ready ? <Admin w={w} close={() => {}} /> : "Loading…"}
          <button onClick={() => signOut(getAuth(app!))}>Sign out</button>
        </section>
      </main>
    );
  if (!w.recordsReady)
    return <p role="status">{error || "Loading company records…"}</p>;
  const profile = (Type: string) => rows.find((r) => r.Type === Type);
  const Form =
    editing.Type === "Invoices"
      ? InvoiceEditor
      : ["Vendors", "Bills"].includes(editing.Type)
        ? PurchaseEditor
        : Editor;
  function editor(Type: string, r?: Row) {
    show(false);
    edit(
      r ||
        (Type.endsWith("profile") && profile(Type)) ||
        (Type === "Company profile"
          ? {
              Type,
              Name: w.current?.name || "",
              Email: profile("Personal profile")?.Email || "",
            }
          : { Type }),
    );
    open("editor");
  }
  function visit(t: string) {
    if (t === "Workspace") {
      show(false);
      open(t);
      return;
    }
    if (t.endsWith("profile")) return editor(t);
    go(t);
    show(false);
    search("");
    open("");
  }
  const dash = page === "Dashboard",
    reports = page === "Reports",
    tool = pages.includes(page),
    posted = postedRows(rows),
    low = dash ? inventory(posted).low.length : 0,
    overdue = dash
      ? reminders(posted).filter((x) => x["Due date"] < todayIST()).length
      : 0,
    filtered = posted.filter(
      (r) => r.Date >= date(month(1 - count)) && r.Date <= todayIST(),
    ),
    transactions = filtered
      .filter((r) => r.Amount && !r.Type.startsWith("Recurring"))
      .sort((a, b) => (b.Date || "").localeCompare(a.Date || ""));
  const source = dash
    ? transactions.slice(0, 6)
    : page === "Transactions"
      ? transactions
      : rows.filter((r) => r.Type === page);
  const visible = dash
    ? source
    : source
        .filter(
          (r) =>
            (!from || r.Date >= from) &&
            (!to || r.Date <= to) &&
            (!payment ||
              page !== "Bills" ||
              (payment === "Part paid"
                ? status(r, rows).partial
                : status(r, rows).group === payment)),
        )
        .sort((a, b) =>
          sort === "Name"
            ? (a.Name || a.Customer || a.Vendor || "").localeCompare(
                b.Name || b.Customer || b.Vendor || "",
              )
            : sort === "Highest amount"
              ? Number(b.Amount || 0) - Number(a.Amount || 0)
              : sort === "Newest"
                ? (b.Date || "").localeCompare(a.Date || "")
                : sort === "Oldest"
                  ? (a.Date || "").localeCompare(b.Date || "")
                  : 0,
        );
  const match = (r: Row) =>
    [
      r.Name,
      r.Customer,
      r.Vendor,
      r.Item,
      r.Number,
      r["Order number"],
      r.Type,
      r.Reference,
      r.Email,
      r.Phone,
      r.GSTIN,
      r.SKU,
      r["HSN/SAC"],
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase());
  const company =
      profile("Company profile")?.Name ||
      w.current?.name ||
      (app ? "My company" : "Studio North"),
    person =
      profile("Personal profile")?.Name || (app ? "My profile" : "Alex Morgan");
  return (
    <Guide.Provider
      value={{
        owner: w.role === "Owner",
        t: tr,
        scope: JSON.stringify([prefix, uid, w.id]),
      }}
    >
      <div lang={lang} className={dark ? "folio night" : "folio"}>
        {menu && <div className="shade" onClick={() => show(false)} />}
        <aside className={menu ? "shown" : ""}>
          <div className="brand flex">
            <i>
              <Layers />
            </i>
            Folio
          </div>
          <nav>
            {nav.map(([t, Icon, sub]) => (
              <div key={t}>
                <button
                  className={page === t || sub?.includes(page) ? "active" : ""}
                  onClick={() =>
                    sub ? toggle(group === t ? "" : t) : visit(t)
                  }
                >
                  <Icon />
                  {tr(t)}
                  {sub && <ChevronDown className={group === t ? "flip" : ""} />}
                </button>
                {group === t &&
                  sub?.map((name) => (
                    <button
                      key={name}
                      className={"sub " + (name === page ? "active" : "")}
                      onClick={() => visit(name)}
                    >
                      {tr(name)}
                    </button>
                  ))}
              </div>
            ))}
          </nav>
          <button className="person" onClick={() => editor("Personal profile")}>
            <i className="avatar">
              {person
                .split(" ")
                .map((s) => s[0])
                .join("")
                .slice(0, 2)}
            </i>
            <span>
              {person}
              <small>
                {app
                  ? demoWrites
                    ? "Spark demo · test data only"
                    : w.role
                  : prefix
                    ? "Local preview"
                    : "Demo workspace"}
              </small>
            </span>
            <ChevronDown />
          </button>
          {!app && !prefix ? (
            <a className="exitDemo" href="/">
              Exit demo
            </a>
          ) : (
            <button
              onClick={() => {
                open("");
                if (app) void signOut(getAuth(app));
                else {
                  leave();
                  location.replace("/login");
                }
              }}
            >
              <LogOut />
              {tr("Sign out")}
            </button>
          )}
        </aside>
        <main>
          <header className="between">
            <button
              className="hamb"
              onClick={() => show(true)}
              aria-label="Menu"
            >
              <Menu />
            </button>
            <button
              className="search"
              onClick={() => {
                search("");
                open("Search");
              }}
            >
              <Search />
              {lang === "en" ? "Search anything..." : tr("Search")}{" "}
              <kbd>⌘ K</kbd>
            </button>
            <button onClick={() => visit("Workspace")}>
              <Building2 />
              <span>{company}</span>
              <ChevronDown />
            </button>
            <button
              className="quick"
              aria-label={tr("Quick create")}
              title="Quick create · Alt+N"
              disabled={!canWrite}
              onClick={() => open("New transaction")}
            >
              <Plus />
            </button>
            <button
              aria-label="Preferences"
              title="Language & appearance"
              onClick={() => open("Preferences")}
            >
              <Globe />
            </button>
            <button
              aria-label="Personal profile"
              onClick={() => editor("Personal profile")}
            >
              <UserRound />
            </button>
          </header>
          <div className="body">
            {error}
            {w.current && !dash && !complete && (
              <div className="lockNotice">
                Browse all modules. Add your company name, email, address and
                state to start recording transactions.
                {w.role === "Owner" ? (
                  <Button onClick={() => editor("Company profile")}>
                    Complete company profile
                  </Button>
                ) : (
                  <b>Ask the owner to finish setup.</b>
                )}
              </div>
            )}
            {!app && !prefix && (dash || page === "Invoices") && (
              <a href="/demo/invoices" className="link">
                View invoices from the five-company test →
              </a>
            )}
            <div className="between heading">
              <h1>{tr(page)}</h1>
              <div className="flex">
                {(dash || page === "Transactions") && (
                  <label className="period flex">
                    <CalendarDays />
                    <select
                      value={count}
                      onChange={(e) => period(+e.target.value)}
                    >
                      {[3, 6, 12].map((n) => (
                        <option key={n} value={n}>
                          Last {n} months
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {reports ? null : tool ? (
                  <Button onClick={() => window.print()}>Print report</Button>
                ) : (
                  <Button
                    disabled={!canWrite}
                    onClick={() =>
                      forms[page] ? editor(page) : open("New transaction")
                    }
                  >
                    <Plus />
                    {lang === "en"
                      ? "New " + (forms[page] ? title(page) : "transaction")
                      : forms[page]
                        ? tr("New") + " " + tr(page)
                        : tr("Quick create")}
                  </Button>
                )}
              </div>
            </div>
            {dash && w.role !== "Viewer" && (
              <Setup
                rows={rows}
                complete={complete}
                owner={w.role === "Owner"}
                action={editor}
              />
            )}
            {dash && (low > 0 || overdue > 0) && (
              <div className="opBar alerts">
                {low > 0 && (
                  <button onClick={() => visit("Stock ledger")}>
                    {low} low-stock items →
                  </button>
                )}
                {overdue > 0 && (
                  <button onClick={() => visit("Payment reminders")}>
                    {overdue} overdue invoices →
                  </button>
                )}
              </div>
            )}
            {reports ? (
              <Reports
                key={w.id + uid}
                scope={JSON.stringify([prefix, uid, w.id])}
                company={company}
                rows={posted}
              />
            ) : tool ? (
              <Operations
                key={w.id + page}
                page={page}
                rows={posted}
                save={canWrite ? w.save : undefined}
                open={(r) => editor(r.Type, r)}
              />
            ) : (
              <>
                {dash && <Dashboard rows={filtered} count={count} />}
                <section className="table">
                  <div className="between">
                    <h3>
                      {dash
                        ? tr("Recent transactions")
                        : tr(page) + " (" + visible.length + ")"}
                    </h3>
                    {dash ? (
                      <button
                        className="link"
                        onClick={() => visit("Transactions")}
                      >
                        {tr("View all")} <ArrowRight />
                      </button>
                    ) : (
                      <input
                        placeholder={tr("Filter records")}
                        value={q}
                        onChange={(e) => search(e.target.value)}
                      />
                    )}
                  </div>
                  {!dash && source.length > 0 && (
                    <details className="refine" key={page}>
                      <summary>
                        Filters & sorting{" "}
                        {from || to || payment || sort ? "· Active" : ""}
                      </summary>
                      <div>
                        {source.some((x) => x.Date) && (
                          <>
                            <label>
                              From
                              <input
                                type="date"
                                max={to || undefined}
                                value={from}
                                onChange={(e) => start(e.target.value)}
                              />
                            </label>
                            <label>
                              Through
                              <input
                                type="date"
                                min={from || undefined}
                                value={to}
                                onChange={(e) => end(e.target.value)}
                              />
                            </label>
                          </>
                        )}
                        {page === "Bills" && (
                          <label>
                            Payment status
                            <select
                              value={payment}
                              onChange={(e) => filter(e.target.value)}
                            >
                              <option value="">All</option>
                              {[
                                "Paid",
                                "Part paid",
                                "Overdue",
                                "Due today",
                                "Upcoming",
                              ].map((x) => (
                                <option key={x}>{x}</option>
                              ))}
                            </select>
                          </label>
                        )}
                        {page !== "Invoices" && (
                          <label>
                            Sort records
                            <select
                              value={sort}
                              onChange={(e) => order(e.target.value)}
                            >
                              <option value="">Default</option>
                              <option>Name</option>
                              {source.every((x) => x.Date) && (
                                <>
                                  <option>Newest</option>
                                  <option>Oldest</option>
                                </>
                              )}
                              {source.some((x) => x.Amount) && (
                                <option>Highest amount</option>
                              )}
                            </select>
                          </label>
                        )}
                        <button
                          className="link"
                          onClick={() => {
                            resetFilters();
                            search("");
                          }}
                        >
                          Reset filters
                        </button>
                      </div>
                    </details>
                  )}
                  {!dash && !source.length && forms[page] && (
                    <div className="empty">
                      <h3>No {tr(page)} yet</h3>
                      <p>
                        {(
                          {
                            Invoices:
                              "Start a draft. Review stock and GST before sending.",
                            Bills:
                              "Record a vendor purchase to add stock and track what you owe.",
                            Customers:
                              "Add billing and GST details once to reuse on invoices.",
                            Items:
                              "Set prices, units and HSN or SAC codes for sales and purchases.",
                            Vendors:
                              "Save supplier details for purchase bills.",
                          } as Record<string, string>
                        )[page] || "Your saved records will appear here."}
                      </p>
                      {canWrite && (
                        <Button onClick={() => editor(page)}>
                          Create first {title(page)}
                        </Button>
                      )}
                    </div>
                  )}
                  {page === "Items" ? (
                    <ItemList
                      key={JSON.stringify([uid, w.id])}
                      items={visible.filter(match)}
                      posted={posted}
                      rows={rows}
                      role={w.role}
                      open={(item) => editor("Items", item)}
                      save={canWrite ? w.save : undefined}
                    />
                  ) : page === "Invoices" ? (
                    <InvoiceList
                      rows={rows}
                      items={visible.filter(match)}
                      view={(r) => editor("Invoices", r)}
                    />
                  ) : (
                    <>
                      <div className="scroll">
                        <table>
                          <thead>
                            <tr>
                              {[
                                "Name",
                                page === debitType ? "Status" : "Type",
                                "Date",
                                "Reference",
                                ...(page === "Bills"
                                  ? ["Due date", "Status", "Balance"]
                                  : []),
                                "Amount",
                              ].map((s) => (
                                <th key={s}>{tr(s)}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {visible
                              .filter((r) => dash || match(r))
                              .map((r) => {
                                const bill =
                                  page === "Bills" ? status(r, rows) : null;
                                const Icon =
                                  r.Type === "Payments Received"
                                    ? ArrowDownLeft
                                    : ["Expenses", "Payments Made"].includes(
                                          r.Type,
                                        )
                                      ? ArrowUpRight
                                      : FileText;
                                return (
                                  <tr
                                    key={r.id}
                                    onClick={() => editor(r.Type, r)}
                                  >
                                    <td>
                                      <button>
                                        <i
                                          className={
                                            Icon === ArrowUpRight
                                              ? "purple"
                                              : Icon === FileText
                                                ? "blue"
                                                : ""
                                          }
                                        >
                                          <Icon />
                                        </i>
                                        {r.Name ||
                                          r.Customer ||
                                          r.Vendor ||
                                          r.Item ||
                                          r.Category}
                                      </button>
                                    </td>
                                    <td>
                                      {r.Type === debitType
                                        ? linkedCredit(r, rows)
                                          ? "Credit recorded"
                                          : "Pending supplier credit"
                                        : title(r.Type)}
                                    </td>
                                    <td>{r.Date || "—"}</td>
                                    <td>
                                      {r.Number ||
                                        r.Reference ||
                                        r.Bill ||
                                        r.Invoice ||
                                        r.SKU ||
                                        r.Email ||
                                        r.Reason ||
                                        "—"}
                                    </td>
                                    {bill && (
                                      <>
                                        <td>{r["Due date"]}</td>
                                        <td>
                                          {bill.partial ? "Part paid · " : ""}
                                          {bill.label}
                                        </td>
                                        <td>{money(bill.balance / 100)}</td>
                                      </>
                                    )}
                                    <td>
                                      {r.Amount || r.Rate || r.Claim
                                        ? money(
                                            +(r.Amount || r.Rate || r.Claim),
                                          )
                                        : r["Quantity change"] || "—"}
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                      {(dash || !!source.length) && !visible.some(match) && (
                        <p>No matching records</p>
                      )}
                    </>
                  )}
                </section>
              </>
            )}
          </div>
        </main>
        {modal && (
          <div
            className="shade overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) open("");
            }}
          >
            <section
              className={
                modal === "editor" &&
                ["Invoices", "Customers", "Vendors", "Bills"].includes(
                  editing.Type,
                )
                  ? "invoiceDialog"
                  : ""
              }
              role="dialog"
              aria-modal="true"
            >
              <div className="between">
                <h2>
                  {modal === "editor"
                    ? (editing.Type.endsWith("profile")
                        ? ""
                        : editing.id
                          ? financial.includes(editing.Type)
                            ? "View "
                            : "Edit "
                          : "New ") + title(editing.Type)
                    : modal}
                </h2>
                <button aria-label="Close" onClick={() => open("")}>
                  <X />
                </button>
              </div>
              {modal === "Preferences" ? (
                <div className="prefs">
                  <label>
                    Workspace language
                    <select
                      value={lang}
                      onChange={(e) => {
                        language(e.target.value);
                        localStorage.setItem("folio-language", e.target.value);
                      }}
                    >
                      <option value="en">English</option>
                      <option value="hi">हिन्दी</option>
                      <option value="gu">ગુજરાતી</option>
                    </select>
                  </label>
                  <small>
                    Navigation and common labels. Some content remains in
                    English.
                  </small>
                  <label>
                    <input
                      type="checkbox"
                      checked={dark}
                      onChange={(e) => {
                        theme(e.target.checked);
                        localStorage.setItem(
                          "folio-theme",
                          e.target.checked ? "dark" : "light",
                        );
                      }}
                    />{" "}
                    Dark mode
                  </label>
                  <h3>Keyboard shortcuts</h3>
                  <p>Ctrl / ⌘ + K · Search</p>
                  <p>Alt + N · Quick create</p>
                  <p>Alt + I · Invoice</p>
                  <p>Alt + B · Bill</p>
                  <p>Esc · Close</p>
                </div>
              ) : modal === "Workspace" ? (
                <Admin w={w} close={() => open("")} />
              ) : modal === "editor" &&
                editing.Type === debitType &&
                editing.id ? (
                <DebitView
                  note={rows.find((x) => x.id === editing.id) || editing}
                  rows={rows}
                  canWrite={canWrite}
                  close={() => open("")}
                  open={(r) => editor(r.Type, r)}
                  save={async (row, remove) => {
                    await w.save(row, remove);
                    open("");
                    search("");
                  }}
                />
              ) : modal === "editor" &&
                editing.Type === "Invoices" &&
                editing.id ? (
                <InvoiceView
                  r={rows.find((x) => x.id === editing.id) || editing}
                  close={() => open("")}
                  createBill={(bill) => editor("Bills", bill)}
                  rows={rows}
                  canWrite={canWrite}
                  save={w.save}
                  pay={(r) => editor(r.Type, r)}
                />
              ) : modal === "editor" ? (
                <>
                  {editing.id && editing.Type === "Bills" && canWrite && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        editor(
                          debitType,
                          pendingNote(editing, rows) || {
                            Type: debitType,
                            Vendor: editing.Vendor,
                            Bill: editing.Number,
                            Supply: editing.Supply || "Intra-state",
                            Lines: JSON.stringify(sourceLines(editing)),
                          },
                        )
                      }
                    >
                      {pendingNote(editing, rows)
                        ? "View pending debit note"
                        : "Create debit note"}
                    </Button>
                  )}
                  {editing.id && financial.includes(editing.Type) && (
                    <p>
                      Posted · Use a credit or correcting journal for changes.
                    </p>
                  )}
                  {editing.id &&
                    editing.Type === "Bills" &&
                    canWrite &&
                    status(editing, rows).balance > 0 && (
                      <Button
                        variant="outline"
                        onClick={() =>
                          editor("Payments Made", {
                            Type: "Payments Made",
                            Vendor: editing.Vendor,
                            Bill: editing.Number,
                            Date: todayIST(),
                            Method: "Bank transfer",
                            Amount: String(status(editing, rows).balance / 100),
                          })
                        }
                      >
                        Record payment
                      </Button>
                    )}
                  {editing.id && editing.Type === "Recurring Invoices" && (
                    <div className="tools flex">
                      <span>
                        Next scheduled date{" "}
                        {nextRun(
                          editing.Date,
                          editing.Frequency,
                          Number(editing.Run || 0),
                        )}
                      </span>
                      {canWrite && (
                        <Button
                          onClick={() =>
                            attempt(async () => {
                              await w.run(editing);
                              open("");
                            })
                          }
                        >
                          Generate due invoice
                        </Button>
                      )}
                    </div>
                  )}
                  {editing.id &&
                    ["Customers", "Vendors"].includes(editing.Type) && (
                      <History
                        party={editing}
                        rows={rows}
                        open={(r) => editor(r.Type, r)}
                      />
                    )}
                  <Form
                    key={editing.Type + editing.id}
                    add={w.save}
                    readonly={
                      (!complete && !editing.Type.endsWith("profile")) ||
                      !!editing.Dispatched ||
                      !allowed(w.role, editing.Type) ||
                      (!!editing.id &&
                        (financial.includes(editing.Type) ||
                          editing.Type === "Inventory Adjustments"))
                    }
                    initial={editing}
                    rows={rows}
                    close={() => open("")}
                    save={async (row, remove) => {
                      await w.save(row, remove);
                      open("");
                      search("");
                    }}
                  />
                </>
              ) : modal === "Search" ? (
                <>
                  <input
                    autoFocus
                    placeholder="Search modules and records"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                  {Object.keys(forms)
                    .filter((t) =>
                      (t + " " + tr(t)).toLowerCase().includes(q.toLowerCase()),
                    )
                    .map((t) => (
                      <button key={t} onClick={() => visit(t)}>
                        {tr(t)}
                      </button>
                    ))}
                  {rows.filter(match).map((r) => (
                    <button key={r.id} onClick={() => editor(r.Type, r)}>
                      {r.Type} · {r.Name || r.Customer || r.Vendor || r.Item}{" "}
                      {r.Number}
                    </button>
                  ))}
                </>
              ) : (
                <div className="fields">
                  {[
                    "Journals",
                    ...sales,
                    ...buying,
                    "Items",
                    "Inventory Adjustments",
                    "Documents",
                  ].map((t) => (
                    <Button variant="outline" key={t} onClick={() => editor(t)}>
                      {lang === "en" ? title(t) : tr(t)}
                    </Button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </Guide.Provider>
  );
}
