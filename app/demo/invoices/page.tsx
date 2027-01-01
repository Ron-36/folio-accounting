"use client";
import { useState, useEffect } from "react";
import { InvoiceList, InvoiceView } from "../../invoice-list";
import { currentRecords } from "../../coverage";
import type { Row } from "../../model";
import samples from "./samples.json";

export default function Examples() {
  const [company, choose] = useState(0),
    [selected, view] = useState<Row>();
  const rows = currentRecords(samples[company] as unknown as Row[]);
  const close = () => view(undefined);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") view(undefined);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  return (
    <main style={{ margin: 0 }}>
      <div className="body">
        <div className="between" style={{ flexWrap: "wrap" }}>
          <a href="/demo" style={{ color: "var(--green)" }}>
            Folio · Back to demo
          </a>
          <label>
            Test company{" "}
            <select
              value={company}
              onChange={(e) => choose(+e.target.value)}
              style={{ padding: 8, border: "var(--border)", borderRadius: 8 }}
            >
              {samples.map((_, i) => (
                <option key={i} value={i}>
                  Company {i + 1}
                </option>
              ))}
            </select>
          </label>
        </div>
        <h1 style={{ marginTop: 24 }}>Sales invoices</h1>
        <p>
          Read-only test records. Select an invoice number to see its items, GST
          and payment status.
        </p>
        <section className="table">
          <InvoiceList
            key={company}
            rows={rows}
            items={rows.filter((x) => x.Type === "Invoices")}
            view={view}
          />
        </section>
        {selected && (
          <div
            className="shade overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) close();
            }}
          >
            <section
              role="dialog"
              className="invoiceDialog"
              aria-modal="true"
              aria-label="Invoice details"
            >
              <div className="between">
                <h2>{selected.Number}</h2>
                <button autoFocus onClick={close}>
                  Close
                </button>
              </div>
              <InvoiceView
                r={selected}
                rows={rows}
                canWrite={false}
                close={close}
                pay={() => {}}
                createBill={() => {}}
                save={async () => {
                  throw Error("Read only");
                }}
              />
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
