"use client";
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
import { financial, outstanding, nextRun } from "./books";
import { allowed } from "./policy";
import { sales, buying, forms, Row, money, month, date, seed } from "./model";
import { InvoiceEditor } from "./invoice-editor";
import { ready } from "./india";
import { Editor } from "./editor";
import { Dashboard } from "./dashboard";
import { Button } from "./button";
const nav: [string, typeof Box, string[]?][] = [
  ["Dashboard", LayoutDashboard],
  ["Items", Box],
  ["Inventory", Warehouse, ["Inventory Adjustments"]],
  ["Sales", ShoppingCart, sales],
  ["Purchases", ShoppingBag, buying],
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
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        open("");
        show(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        open("Search");
        search("");
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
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
  const profile = (Type: string) => rows.find((r) => r.Type === Type);
  const complete = ready(rows);
  const canWrite = complete && w.role !== "Viewer";
  const Form = editing.Type === "Invoices" ? InvoiceEditor : Editor;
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
    filtered = rows.filter(
      (r) => r.Date >= date(month(1 - count)) && r.Date <= date(),
    ),
    transactions = filtered
      .filter((r) => r.Amount && !r.Type.startsWith("Recurring"))
      .sort((a, b) => b.Date.localeCompare(a.Date));
  const visible = dash
    ? transactions.slice(0, 6)
    : reports
      ? transactions
      : page === "Transactions"
        ? transactions
        : rows.filter((r) => r.Type === page);
  const match = (r: Row) =>
    [r.Name, r.Customer, r.Vendor, r.Item, r.Number, r.Type, r.Reference]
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
    <>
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
                onClick={() => (sub ? toggle(group === t ? "" : t) : visit(t))}
              >
                <Icon />
                {t}
                {sub && <ChevronDown className={group === t ? "flip" : ""} />}
              </button>
              {group === t &&
                sub?.map((name) => (
                  <button
                    key={name}
                    className={"sub " + (name === page ? "active" : "")}
                    onClick={() => visit(name)}
                  >
                    {name}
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
              {app ? w.role : prefix ? "Local preview" : "Demo workspace"}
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
            Sign out
          </button>
        )}
      </aside>
      <main>
        <header className="between">
          <button className="hamb" onClick={() => show(true)} aria-label="Menu">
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
            Search anything... <kbd>⌘ K</kbd>
          </button>
          <button onClick={() => visit("Workspace")}>
            <Building2 />
            <span>{company}</span>
            <ChevronDown />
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
          {w.current && !complete && (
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
          <div className="between heading">
            <h1>{page}</h1>
            <div className="flex">
              {(dash || reports || page === "Transactions") && (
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
              {reports ? (
                <Button onClick={() => window.print()}>Print report</Button>
              ) : (
                <Button
                  disabled={!canWrite}
                  onClick={() =>
                    forms[page] ? editor(page) : open("New transaction")
                  }
                >
                  <Plus />
                  New {forms[page] ? title(page) : "transaction"}
                </Button>
              )}
            </div>
          </div>
          {reports && <Reports rows={rows} filtered={filtered} />}
          {(dash || reports) && <Dashboard rows={filtered} count={count} />}
          <section className="table">
            <div className="between">
              <h3>
                {dash
                  ? "Recent transactions"
                  : reports
                    ? "Transaction report"
                    : page + " (" + visible.length + ")"}
              </h3>
              {dash ? (
                <button className="link" onClick={() => visit("Transactions")}>
                  View all <ArrowRight />
                </button>
              ) : (
                <input
                  placeholder="Filter records"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              )}
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {["Name", "Type", "Date", "Reference", "Amount"].map(
                      (s) => (
                        <th key={s}>{s}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visible
                    .filter((r) => dash || match(r))
                    .map((r) => {
                      const Icon =
                        r.Type === "Payments Received"
                          ? ArrowDownLeft
                          : ["Expenses", "Payments Made"].includes(r.Type)
                            ? ArrowUpRight
                            : FileText;
                      return (
                        <tr key={r.id} onClick={() => editor(r.Type, r)}>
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
                          <td>{title(r.Type)}</td>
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
                          <td>
                            {r.Amount || r.Rate
                              ? money(+(r.Amount || r.Rate))
                              : r["Quantity change"] || "—"}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
            {!visible.some(match) && <p>No matching records</p>}
          </section>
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
              modal === "editor" && editing.Type === "Invoices"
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
            {modal === "Workspace" ? (
              <Admin w={w} close={() => open("")} />
            ) : modal === "editor" ? (
              <>
                {editing.id && financial.includes(editing.Type) && (
                  <p>
                    Posted · Use a credit or correcting journal for changes.
                  </p>
                )}
                {editing.id && editing.Type === "Invoices" && (
                  <div className="tools flex">
                    <b>Outstanding {money(outstanding(editing, rows) / 100)}</b>
                    <Button
                      variant="outline"
                      onClick={() =>
                        attempt(async () => {
                          const { invoice } = await import("./invoice");
                          invoice(
                            editing,
                            profile("Company profile") || { Name: company },
                            rows.find(
                              (x) =>
                                x.Type === "Customers" &&
                                x.Name === editing.Customer,
                            ),
                          ).save("invoice-" + editing.Number + ".pdf");
                        })
                      }
                    >
                      Download PDF
                    </Button>
                    <Button
                      disabled={!app || !canWrite}
                      onClick={() =>
                        attempt(async () => {
                          const email = rows.find(
                            (x) =>
                              x.Type === "Customers" &&
                              x.Name === editing.Customer,
                          )?.Email;
                          if (!email) throw Error("Add customer email first");
                          if (confirm("Send invoice to " + email + "?")) {
                            await w.call("sendInvoice", {
                              record: editing.id,
                              token: crypto.randomUUID(),
                            });
                            alert("Submitted for delivery");
                          }
                        })
                      }
                    >
                      Email invoice
                    </Button>
                  </div>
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
                    {!app && canWrite && (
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
                <Form
                  add={w.save}
                  readonly={
                    (!complete && !editing.Type.endsWith("profile")) ||
                    !allowed(w.role, editing.Type) ||
                    (!!editing.id && financial.includes(editing.Type))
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
                  .filter((t) => t.toLowerCase().includes(q.toLowerCase()))
                  .map((t) => (
                    <button key={t} onClick={() => visit(t)}>
                      {t}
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
                    {title(t)}
                  </Button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
