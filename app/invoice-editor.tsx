import { purchaseCoverage, shortageBill } from "./coverage";
import { PurchaseEditor } from "./purchase-editor";
import { InvoicePaper } from "./invoice-paper";
import { Finder, useRecovery, useGuide } from "./guidance";
import { HsnField } from "./hsn";
import { todayIST } from "./delivery";
import { numbering } from "./posting";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Row, money } from "./model";
import { tax, invoiceTotal } from "./books";
import { categoriesGST, terms, taxes, due, supplyFor, gst } from "./india";
import { Button } from "./button";
import { Editor } from "./editor";
const blank: Row = { Item: "", Rate: "", Tax: "0", Quantity: "1" };
const unit = (value: number) => money(value / 100);
const names: Row = {
  Customers: "customer",
  Items: "item",
  Taxes: "tax",
  Salespersons: "salesperson",
};
export function InvoiceEditor({
  initial,
  rows,
  save,
  close,
  readonly = false,
  add,
}: React.ComponentProps<typeof Editor> & { add: (r: Row) => Promise<void> }) {
  const [r, set] = useState<Row>({
    Terms: terms[0],
    Date: todayIST(),
    "Due date": todayIST(),
    Supply: "Intra-state",
    ...initial,
    Number: initial.Number || numbering(initial.Date || todayIST(), rows),
  });
  const [lines, update] = useState<Row[]>(
    initial.Lines ? JSON.parse(initial.Lines) : [blank],
  );
  const [inline, create] = useState(""),
    [idx, index] = useState(0),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const list = (type: string) => rows.filter((x) => x.Type === type);
  const company = list("Company profile")[0] || {};
  const customer: Row | undefined = r.Recipient
    ? JSON.parse(r.Recipient)
    : list("Customers").find((x) => x.Name === r.Customer);
  const options = taxes(rows);
  const treatment = customer?.["Default tax"] || "";
  const fixed = categoriesGST.includes(treatment);
  const findItem = (name: string) => list("Items").find((x) => x.Name === name);
  function patch(data: Row) {
    set((old) => ({ ...old, ...data }));
  }
  function change(i: number, data: Row) {
    update((old) => old.map((l, j) => (i === j ? { ...l, ...data } : l)));
  }
  function lineTax(c?: Row, item?: Row) {
    const code = categoriesGST.includes(c?.["Default tax"] || "")
      ? c?.["Default tax"]
      : categoriesGST.includes(item?.["Tax preference"] || "")
        ? item?.["Tax preference"]
        : c?.["Default tax"];
    const rate = String(Number(item?.["Tax %"] || 0));
    const opt =
      options.find((x) => x.Name === code) ||
      options.find((x) => x.Name === gst(rate)) ||
      options.find((x) => +x.Rate === +rate);
    return { Code: opt?.Name || "", Tax: opt?.Rate || rate };
  }
  function pickCustomer(c?: Row) {
    const term = terms.includes(c?.["Payment terms"] || "")
      ? c!["Payment terms"]
      : terms[0];
    patch({
      Customer: c?.Name || "",
      Terms: term,
      "Due date": due(r.Date, term),
      Supply: supplyFor(company, c) || "Intra-state",
    });
    update((old) =>
      old.map((l) => ({ ...l, ...lineTax(c, findItem(l.Item)) })),
    );
  }
  function pickItem(i: number, item?: Row) {
    change(i, {
      Item: item?.Name || "",
      Rate: item?.Rate || "",
      Unit: item?.Unit || "",
      HSN: item?.["HSN/SAC"] || "",
      Description: item?.Description || "",
      ...lineTax(customer, item),
    });
  }
  function select(type: string, value: string, at = 0) {
    if (value === "__new__") {
      index(at);
      create(type);
      return;
    }
    const record = list(type).find((x) => x.Name === value);
    if (type === "Customers") pickCustomer(record);
    if (type === "Items") pickItem(at, record);
    if (type === "Salespersons") patch({ Salesperson: value });
    if (type === "Taxes")
      change(at, {
        Code: value,
        Tax: options.find((x) => x.Name === value)?.Rate || "0",
      });
  }
  function picker(type: string, value: string, i = 0) {
    const items = type === "Taxes" ? options : list(type);
    return (
      <select
        aria-label={
          names[type] +
          (type === "Taxes" || type === "Items" ? " " + (i + 1) : "")
        }
        required={type !== "Salespersons"}
        disabled={type === "Taxes" && fixed}
        value={value || ""}
        onChange={(e) => select(type, e.target.value, i)}
      >
        <option value="">Select {names[type]}</option>
        {value && !items.some((x) => x.Name === value) && (
          <option>{value}</option>
        )}
        {items.map((x) => (
          <option key={x.Name} value={x.Name}>
            {x.Name}
            {type === "Taxes" && "Type" in x
              ? " (" + x.Rate + "%)"
              : type === "Items" && "SKU" in x
                ? " · " + x.SKU
                : ""}
          </option>
        ))}
        <option value="__new__">+ Create new {names[type]}</option>
      </select>
    );
  }
  const { t: tr } = useGuide();
  const recovery = useRecovery(!readonly, initial, r, lines, (c) => {
    set(c.record);
    update(c.lines);
  });
  const [purchase, startPurchase] = useState<Row>();
  if (purchase)
    return (
      <>
        <h3>Purchase bill · Return to invoice after posting</h3>
        <PurchaseEditor
          initial={purchase}
          rows={rows}
          add={add}
          close={() => startPurchase(undefined)}
          save={async (data) => {
            await add(data);
            startPurchase(undefined);
          }}
        />
      </>
    );
  const availability = purchaseCoverage(rows)(
    {
      Lines: JSON.stringify(
        lines.filter(
          (x) =>
            x.Item &&
            /^\d{1,10}(\.\d{1,2})?$/.test(x.Quantity) &&
            +x.Quantity > 0,
        ),
      ),
    },
    true,
  );
  const shortages = availability.filter((x) => x.short && !x.mismatch);
  if (inline)
    return (
      <div className="invoiceSub">
        <h3>New {names[inline]}</h3>
        <Editor
          add={add}
          key={inline}
          initial={{ Type: inline }}
          rows={rows}
          close={() => create("")}
          save={async (data) => {
            const record = { ...data, Name: data.Name.trim() };
            await add(record);
            if (inline === "Customers") pickCustomer(record);
            if (inline === "Items") pickItem(idx, record);
            if (inline === "Taxes")
              change(idx, { Tax: data.Rate, Code: record.Name });
            if (inline === "Salespersons") patch({ Salesperson: record.Name });
            create("");
          }}
        />
      </div>
    );
  let amounts: ReturnType<typeof invoiceTotal> | undefined;
  try {
    amounts = invoiceTotal(
      lines.filter((x) => x.Item && x.Rate && +x.Quantity > 0),
      r,
    );
  } catch {}
  const amountRows = amounts
    ? [
        ["Subtotal", amounts.base],
        ...(r.Supply === "Inter-state"
          ? [["IGST", amounts.igst]]
          : [
              ["CGST", amounts.cgst],
              ["SGST", amounts.sgst],
            ]),
        ...(r.Withholding ? [[r.Withholding, amounts.withheld]] : []),
        ["Adjustment", amounts.adjustment],
        ["Round off", amounts.rounding],
      ]
    : [];
  return (
    <form
      className="invoiceForm"
      onSubmit={async (e) => {
        e.preventDefault();
        if (readonly || busy) return;
        try {
          fail("");
          lock(true);
          invoiceTotal(lines, r);
          await save({ ...r, Lines: JSON.stringify(lines) });
          recovery.clear();
        } catch (err) {
          fail(String(err));
        } finally {
          lock(false);
        }
      }}
    >
      {recovery.banner}
      <fieldset disabled={readonly || busy}>
        <div className="docTop">
          <Finder
            label="customer"
            choices={list("Customers")}
            select={pickCustomer}
          >
            <label>
              {tr("Customer name")} *{picker("Customers", r.Customer)}
            </label>
          </Finder>
          <b>INR</b>
        </div>
        {customer && (
          <div className="party">
            <div>
              <small>Billing address</small>
              {customer.Address || "Not specified"}
              <br />
              {customer.State}
            </div>
            <div>
              <small>Shipping address</small>
              {customer["Shipping address"] ||
                customer.Address ||
                "Not specified"}
              <br />
              {customer["Place of supply"] || customer.State}
            </div>
            <div>
              <small>GST details</small>
              {[customer["GST treatment"], customer.GSTIN, treatment]
                .filter(Boolean)
                .join(" · ") || "Not specified"}
            </div>
          </div>
        )}
        <div className="docFields">
          <label>
            {tr("Invoice number")} *
            <input
              required
              maxLength={64}
              value={r.Number || ""}
              onChange={(e) => patch({ Number: e.target.value })}
            />
          </label>
          <label>
            {tr("Order number")}
            <input
              value={r["Order number"] || ""}
              onChange={(e) => patch({ "Order number": e.target.value })}
            />
          </label>
          <label>Salesperson{picker("Salespersons", r.Salesperson)}</label>
          <label>
            {tr("Invoice date")} *
            <input
              type="date"
              required
              value={r.Date}
              onChange={(e) =>
                patch({
                  Date: e.target.value,
                  ...(!initial.id && r.Number === numbering(r.Date, rows)
                    ? { Number: numbering(e.target.value, rows) }
                    : {}),
                  "Due date":
                    r.Terms === "Custom"
                      ? r["Due date"]
                      : due(e.target.value, r.Terms),
                })
              }
            />
          </label>
          <label>
            Terms
            <select
              value={r.Terms}
              onChange={(e) =>
                patch({
                  Terms: e.target.value,
                  "Due date":
                    e.target.value === "Custom"
                      ? r["Due date"]
                      : due(r.Date, e.target.value),
                })
              }
            >
              {terms.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            {tr("Due date")} *
            <input
              type="date"
              required
              min={r.Date}
              value={r["Due date"]}
              onChange={(e) =>
                patch({ "Due date": e.target.value, Terms: "Custom" })
              }
            />
          </label>
          <label>
            GST supply
            <select
              value={r.Supply}
              disabled={!!supplyFor(company, customer)}
              onChange={(e) => patch({ Supply: e.target.value })}
            >
              <option>Intra-state</option>
              <option>Inter-state</option>
            </select>
          </label>
        </div>
        <div className="docHead">
          <h3>{tr("Invoice items")}</h3>
          <small>Rates exclude tax</small>
        </div>
        {lines.map((l, i) => {
          const info = availability.find((x) => x.item === l.Item);
          let base = 0;
          try {
            base = tax([l]).base;
          } catch {}
          return (
            <div className="docLine" key={i}>
              <div className="lineIdentity">
                <Finder
                  label={"item " + (i + 1)}
                  choices={list("Items")}
                  select={(item) => pickItem(i, item)}
                >
                  <label>
                    {tr("Item details")}
                    {picker("Items", l.Item, i)}
                    <input
                      aria-label={"Description " + (i + 1)}
                      placeholder="Description"
                      value={l.Description || ""}
                      onChange={(e) =>
                        change(i, { Description: e.target.value })
                      }
                    />
                  </label>
                </Finder>
                <HsnField
                  line={l}
                  index={i}
                  item={list("Items").find((x) => x.Name === l.Item)}
                  set={(HSN) => change(i, { HSN })}
                />
                {info && !info.mismatch && (
                  <small className={info.short ? "scarce" : "enough"}>
                    {tr("Available")} · {info.stock} {info.unit}
                    {!!info.short && (
                      <>
                        {" "}
                        ·{" "}
                        {info.missing
                          ? tr("Purchase bill required")
                          : tr("Short by") + " " + info.short}
                        <button
                          type="button"
                          onClick={(e) => {
                            if (+l.Quantity > info.short)
                              change(i, {
                                Quantity: String(
                                  Math.round((+l.Quantity - info.short) * 100) /
                                    100,
                                ),
                              });
                            else
                              e.currentTarget
                                .closest(".docLine")
                                ?.querySelector<HTMLInputElement>(
                                  'input[type="number"]',
                                )
                                ?.focus();
                          }}
                        >
                          {tr("Adjust quantity")}
                        </button>
                      </>
                    )}
                  </small>
                )}
              </div>
              {["Quantity", "Rate"].map((k) => (
                <label key={k}>
                  {tr(k)}
                  <input
                    type="number"
                    required
                    step=".01"
                    min={k === "Quantity" ? 0.01 : 0}
                    value={l[k]}
                    onChange={(e) => change(i, { [k]: e.target.value })}
                  />
                  {k === "Quantity" && <small>{l.Unit}</small>}
                </label>
              ))}
              <label>Tax{picker("Taxes", l.Code || gst(l.Tax), i)}</label>
              <div className="net">
                Amount<b>{unit(base)}</b>
              </div>
              <button
                type="button"
                aria-label={"Remove item " + (i + 1)}
                disabled={lines.length === 1}
                onClick={() => update(lines.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </button>
            </div>
          );
        })}
        {!readonly && (
          <Button
            variant="outline"
            type="button"
            disabled={lines.length >= 100}
            onClick={() =>
              update([...lines, { ...blank, ...lineTax(customer) }])
            }
          >
            <Plus />
            {tr("Add line")}
          </Button>
        )}
        {!!shortages.length && (
          <div className="recovery">
            Save a draft now or record the missing stock before sending.
            <button
              type="button"
              onClick={() => startPurchase(shortageBill(rows, shortages))}
            >
              {tr("Create purchase bill")}
            </button>
          </div>
        )}
        <div className="docBottom">
          <div>
            <label>
              Customer notes
              <textarea
                rows={3}
                value={r.Notes || ""}
                onChange={(e) => patch({ Notes: e.target.value })}
              />
            </label>
            <label>
              Terms &amp; conditions
              <textarea
                rows={4}
                value={r.Conditions || ""}
                onChange={(e) => patch({ Conditions: e.target.value })}
              />
            </label>
            {!readonly && (
              <label>
                Attach a file · 650 KB maximum
                <input
                  type="file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    patch({ Filename: "", File: "" });
                    if (!f) return;
                    if (f.size > 650000) {
                      e.target.value = "";
                      fail("Maximum attachment size is 650 KB");
                      return;
                    }
                    lock(true);
                    fail("");
                    const reader = new FileReader();
                    reader.onload = () =>
                      patch({ Filename: f.name, File: String(reader.result) });
                    reader.onerror = () => fail("File could not be read");
                    reader.onloadend = () => lock(false);
                    reader.readAsDataURL(f);
                  }}
                />
              </label>
            )}
            {r.File && (
              <a href={r.File} download={r.Filename}>
                {r.Filename}
              </a>
            )}
          </div>
          <div className="docTotals">
            <div className="docFields">
              <label>
                Tax on subtotal
                <select
                  value={r.Withholding || ""}
                  onChange={(e) =>
                    patch({ Withholding: e.target.value, Percent: "" })
                  }
                >
                  <option value="">None</option>
                  <option>TDS</option>
                  <option>TCS</option>
                </select>
              </label>
              <label>
                Rate %
                <input
                  type="number"
                  min=".01"
                  max="100"
                  step=".01"
                  disabled={!r.Withholding}
                  required={!!r.Withholding}
                  value={r.Percent || ""}
                  onChange={(e) => patch({ Percent: e.target.value })}
                />
              </label>
              <label>
                Adjustment
                <input
                  type="number"
                  step=".01"
                  value={r.Adjustment || ""}
                  onChange={(e) => patch({ Adjustment: e.target.value })}
                />
              </label>
            </div>
            <label className="flex">
              <input
                type="checkbox"
                checked={r.Round === "yes"}
                onChange={(e) =>
                  patch({ Round: e.target.checked ? "yes" : "" })
                }
              />
              Round to nearest rupee
            </label>
            {amountRows.map(([key, v]) => (
              <div className="between" key={key}>
                {key}
                <span>{unit(Number(v))}</span>
              </div>
            ))}
            <h3 className="between">
              {tr("Total")} <b>{unit(amounts?.gross || 0)}</b>
            </h3>
          </div>
        </div>
        <details className="live">
          <summary>
            {tr("Preview")} · {r.Customer || "Invoice"}
          </summary>
          {amounts &&
          lines.every((l) => l.Item && l.Rate && +l.Quantity > 0) ? (
            <InvoicePaper
              r={r}
              org={company}
              buyer={customer || {}}
              lines={lines}
              totals={amounts}
            />
          ) : (
            <p>Complete the item, quantity and rate for each line.</p>
          )}
        </details>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="actions flex">
        <Button type="button" variant="outline" onClick={close}>
          {readonly ? "Close invoice" : tr("Cancel")}
        </Button>
        {!readonly && (
          <Button disabled={busy}>
            {initial.id ? "Save changes" : tr("Save draft")}
          </Button>
        )}
      </div>
    </form>
  );
}
