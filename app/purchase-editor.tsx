import { Finder, useRecovery, useGuide } from "./guidance";
import { HsnField } from "./hsn";
import { useState } from "react";
import { Row, date, money } from "./model";
import { states, terms, due, taxes, gst } from "./india";
import { billPart, billTax, invoiceTotal } from "./books";
import {
  addressKeys,
  address,
  discountModes,
  expenseAccounts,
  modes,
  treatment,
} from "./purchase";
import { Button } from "./button";
import { Editor } from "./editor";
type Props = React.ComponentProps<typeof Editor> & {
  add: (r: Row) => Promise<void>;
};
const tabs = [
  "Other details",
  "Address",
  "Contact persons",
  "Bank details",
  "Custom fields",
  "Reporting tags",
  "Remarks",
];
const blank = {
  Item: "",
  Quantity: "1",
  Rate: "",
  Code: gst("0"),
  Tax: "0",
  Account: "Purchases",
};
const cash = (n: number) => money(n / 100);
const options = (list: string[], current = "") =>
  [...new Set([...list, current])].filter(Boolean).map((x) => (
    <option key={x} value={x}>
      {x}
    </option>
  ));
function fileData(file: File): Promise<Row> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("Could not read file"));
    reader.onload = () =>
      resolve({ name: file.name, data: String(reader.result) });
    reader.readAsDataURL(file);
  });
}
export function PurchaseEditor({
  initial,
  rows,
  save,
  add,
  close,
  readonly,
}: Props) {
  const isVendor = initial.Type === "Vendors";
  const list = (type: string) => rows.filter((x) => x.Type === type);
  const names = (type: string) =>
    list(type)
      .map((x) => x.Name)
      .sort();
  const [r, set] = useState<Row>({
    Date: date(),
    ...(isVendor
      ? {
          "Payment terms": terms[0],
          "Work code": "+91",
          "Mobile code": "+91",
          "Billing Country": "India",
          "Shipping Country": "India",
        }
      : {
          Destination: list("Company profile")[0]?.State || "",
          Terms: terms[0],
          "Due date": date(),
          Pricing: modes[0],
          DiscountMode: discountModes[0],
        }),
    ...initial,
  });
  const [tab, pick] = useState(tabs[0]),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [inline, open] = useState(""),
    [index, at] = useState(0);
  const [lines, update] = useState<Row[]>(
    initial.Lines ? JSON.parse(initial.Lines) : [blank],
  );
  const [files, attach] = useState<Row[]>(
    JSON.parse(initial.Attachments || "[]"),
  );
  const [contacts, people] = useState<Row[]>(
    JSON.parse(initial.Contacts || "[]"),
  );
  const patch = (values: Row) => set((old) => ({ ...old, ...values }));
  const change = (i: number, data: Row) =>
    update((old) => old.map((l, j) => (i === j ? { ...l, ...data } : l)));
  const vendor: Row | undefined = r.Supplier
    ? JSON.parse(r.Supplier)
    : list("Vendors").find((v) => v.Name === r.Vendor);
  const supply =
    r.Source && r.Destination
      ? r.Source === r.Destination
        ? "Intra-state"
        : "Inter-state"
      : r.Supply || "Intra-state";
  const bill = { ...r, Supply: supply };
  const codes = taxes(rows);
  function chooseVendor(v?: Row) {
    const term = terms.includes(v?.["Payment terms"] || "")
      ? v!["Payment terms"]
      : terms[0];
    patch({
      Vendor: v?.Name || "",
      Source: v?.State || "",
      Terms: term,
      "Due date": due(r.Date, term),
    });
  }
  function chooseItem(i: number, item?: Row) {
    const rate = String(Number(item?.["Tax %"] || 0));
    const code =
      codes.find((t) => t.Name === item?.["Tax preference"]) ||
      codes.find((c) => c.Name === gst(rate)) ||
      codes.find(
        (c) =>
          Number(c.Rate) === +rate &&
          !["Non-taxable", "Out of scope", "Non-GST supply"].includes(c.Name),
      );
    change(i, {
      Item: item?.Name || "",
      Rate: item?.Cost || item?.Rate || "",
      Unit: item?.Unit || "",
      HSN: item?.["HSN/SAC"] || "",
      Code: code?.Name || "",
      Tax: code?.Rate || "0",
    });
  }
  function edit(k: string, v: string) {
    const delta: Row = { [k]: v };
    if (["PAN", "GSTIN", "IFSC"].includes(k)) delta[k] = v.toUpperCase().trim();
    if (k === "GSTIN" && v.length === 15 && !r.PAN)
      delta.PAN = delta[k].slice(2, 12);
    if (k === "Due date") delta.Terms = "Custom";
    if (!isVendor && (k === "Terms" || k === "Date")) {
      const term = k === "Terms" ? v : r.Terms;
      if (term !== "Custom")
        delta["Due date"] = due(k === "Date" ? v : r.Date, term);
    }
    if (k === "Withholding") delta.Percent = "";
    patch(delta);
  }
  function field(
    k: string,
    label = k,
    choices?: string[],
    required = false,
    type = "text",
  ) {
    const value = r[k] || "";
    return (
      <label key={k}>
        {tr(label)}
        {required ? " *" : ""}
        {choices ? (
          <select
            required={required}
            value={value}
            onChange={(e) => edit(k, e.target.value)}
          >
            <option value="">Select…</option>
            {options(choices, value)}
          </select>
        ) : type === "textarea" ? (
          <textarea
            rows={3}
            value={value}
            onChange={(e) => edit(k, e.target.value)}
          />
        ) : (
          <input
            type={type}
            required={required}
            value={value}
            onChange={(e) => edit(k, e.target.value)}
            inputMode={type === "number" ? "decimal" : undefined}
            step={type === "number" ? "0.01" : undefined}
          />
        )}
      </label>
    );
  }
  const numeric = (k: string, label = k) =>
    field(k, label, undefined, false, "number");
  const toggle = (k: string, label: string) => (
    <label className="flex">
      <input
        type="checkbox"
        checked={r[k] === "yes"}
        onChange={(e) => patch({ [k]: e.target.checked ? "" : "yes" })}
      />
      {tr(label)}
    </label>
  );
  const newRecord = (name: string, i = 0) => {
    at(i);
    open(name);
    fail("");
  };
  const { t: tr } = useGuide();
  const recovery = useRecovery(
    !readonly && !isVendor,
    initial,
    r,
    lines,
    (c) => {
      set(c.record);
      update(c.lines);
    },
  );
  if (inline) {
    const Form = inline === "Vendors" ? PurchaseEditor : Editor;
    return (
      <div className="invoiceSub">
        <h3>New {inline.slice(0, -1).toLowerCase()}</h3>
        <Form
          initial={{ Type: inline }}
          add={add}
          rows={rows}
          close={() => open("")}
          save={async (input) => {
            const row: Row = { ...input, Name: input.Name.trim() };
            await add(row);
            if (inline === "Vendors") chooseVendor(row);
            else if (inline === "Items") chooseItem(index, row);
            else change(index, { Code: row.Name, Tax: row.Rate });
            open("");
          }}
        />
      </div>
    );
  }
  async function submit(remove = false) {
    lock(true);
    fail("");
    try {
      if (isVendor) {
        if (!remove && (!r.State || !r["GST treatment"])) {
          pick(tabs[0]);
          throw Error("Choose GST treatment and source of supply.");
        }
        const data = {
          ...r,
          Address: address(r, "Billing"),
          "Shipping address": address(r, "Shipping"),
          Contacts: contacts.length ? JSON.stringify(contacts) : "",
        };
        await save(data, remove);
      } else
        await save({
          ...bill,
          Lines: JSON.stringify(lines),
          Attachments: files.length ? JSON.stringify(files) : "",
        });
      recovery.clear();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const full = [r["First name"], r["Last name"]].filter(Boolean).join(" ");
  const vendorForm = () => {
    const countries = ["+91", "+1", "+44", "+971", "+65", "+61"];
    return (
      <>
        <fieldset className="docFields" disabled={readonly || busy}>
          {field("Salutation", "Salutation", [
            "Mr.",
            "Mrs.",
            "Ms.",
            "Dr.",
            "Prof.",
          ])}
          {field("First name")}
          {field("Last name")}
          {field("Company name")}
          <label>
            Display name *
            <input
              required
              list="vendorNames"
              value={r.Name || ""}
              onChange={(e) => patch({ Name: e.target.value })}
            />
            <datalist id="vendorNames">
              {options([r["Company name"], full])}
            </datalist>
          </label>
          {field("Email", "Email address", undefined, false, "email")}
          <div className="purchasePhone">
            {field("Work code", "Code", countries)}
            {field("Phone", "Work phone")}
          </div>
          <div className="purchasePhone">
            {field("Mobile code", "Code", countries)}
            {field("Mobile")}
          </div>
        </fieldset>
        <div className="purchaseTabs">
          {tabs.map((t) => (
            <button
              type="button"
              key={t}
              aria-pressed={tab === t}
              onClick={() => pick(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <fieldset disabled={readonly || busy}>
          {tab === tabs[0] && (
            <>
              <div className="docFields">
                {field("GST treatment", "GST treatment", treatment, true)}
                {field("GSTIN")}
                {field("State", "Source of supply", states, true)}
                {field("Legal name", "Business legal name")}
                {field("Trade name", "Business trade name")}
                {field("PAN")}
                {toggle("MSME", "MSME registered")}
                {r.MSME === "yes" && field("Udyam number")}
                <label>
                  Currency
                  <input readOnly value="INR · Indian rupee" />
                </label>
                {numeric("Opening balance", "Opening payable (₹)")}
                {field("Date", "Opening date", undefined, false, "date")}
                {field("Payment terms", "Payment terms", terms.slice(0, -1))}
              </div>
              <small>
                Enter GSTIN to fill PAN when blank.{" "}
                <a
                  href="https://services.gst.gov.in/services/searchtp"
                  target="_blank"
                  rel="noreferrer"
                >
                  Verify on GST portal ↗
                </a>
              </small>
            </>
          )}
          {tab === "Address" && (
            <div className="purchaseSplit">
              {["Billing", "Shipping"].map((side) => (
                <div key={side}>
                  <h3>{side} address</h3>
                  {side === "Shipping" && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        patch(
                          Object.fromEntries(
                            addressKeys.map((k) => [
                              "Shipping " + k,
                              r["Billing " + k] || "",
                            ]),
                          ),
                        )
                      }
                    >
                      Copy billing address
                    </Button>
                  )}
                  {addressKeys.map((k) =>
                    field(
                      side + " " + k,
                      k,
                      k === "State" ? states : undefined,
                    ),
                  )}
                </div>
              ))}
            </div>
          )}
          {tab === tabs[2] && (
            <>
              {contacts.map((c, i) => (
                <div className="docFields" key={i}>
                  {["Name", "Email", "Phone"].map((k) => (
                    <label key={k}>
                      {k}
                      <input
                        type={k === "Email" ? "email" : "text"}
                        value={c[k] || ""}
                        onChange={(e) =>
                          people(
                            contacts.map((x, j) =>
                              j === i ? { ...x, [k]: e.target.value } : x,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => people(contacts.filter((_, j) => j !== i))}
                  >
                    Remove contact
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={() => people([...contacts, {}])}
              >
                Add contact
              </Button>
            </>
          )}
          {tab === tabs[3] && (
            <>
              <small>
                Company members can view these details. Use sample data during
                testing.
              </small>
              <div className="docFields">
                {["Bank", "Account holder", "Account number", "IFSC"].map((k) =>
                  field(k),
                )}
              </div>
            </>
          )}
          {tabs.indexOf(tab) >= 4 &&
            field(
              tab,
              tab === "Custom fields"
                ? "Custom fields · one name and value per line"
                : tab,
              undefined,
              false,
              "textarea",
            )}
        </fieldset>
      </>
    );
  };
  function billForm() {
    let totals;
    try {
      const preview = lines.map((l) => ({ ...l, Rate: l.Rate || "0" }));
      totals = { ...billTax(preview, bill), ...invoiceTotal(preview, bill) };
    } catch {}
    const lineMode = r.DiscountMode === discountModes[1];
    const summary = (name: string, n: number) => (
      <div className="between">
        <span>{name}</span>
        <b>{cash(n)}</b>
      </div>
    );
    return (
      <>
        <div className="docTop">
          <Finder
            label="vendor"
            choices={list("Vendors")}
            select={chooseVendor}
          >
            <label>
              {tr("Vendor name")} *
              <select
                required
                value={r.Vendor || ""}
                onChange={(e) =>
                  e.target.value === "__new__"
                    ? newRecord("Vendors")
                    : chooseVendor(
                        list("Vendors").find((v) => v.Name === e.target.value),
                      )
                }
              >
                <option value="">Choose vendor</option>
                {options(names("Vendors"), r.Vendor)}
                <option value="__new__">+ New vendor</option>
              </select>
            </label>
          </Finder>
          <b>INR</b>
        </div>
        {vendor && (
          <div className="party">
            <div>
              <small>Billing address</small>
              {vendor.Address || "—"}
            </div>
            <div>
              <small>Shipping address</small>
              {vendor["Shipping address"] || "—"}
            </div>
            <div>
              <small>GST treatment</small>
              {vendor["GST treatment"] || "—"}
              <br />
              {vendor.GSTIN}
            </div>
          </div>
        )}
        <div className="docFields">
          {field("Source", "Source of supply", states, true)}
          {field("Destination", "Destination of supply", states, true)}
          <div>
            <small>Tax jurisdiction</small>
            {(r.Source && r.Destination) || readonly
              ? supply === "Inter-state"
                ? "Inter-state · IGST"
                : "Intra-state · CGST + SGST"
              : "Select both states"}
          </div>
          {field("Number", "Bill number", undefined, true)}
          {field("Order number")}
          {field("Date", "Bill date", undefined, true, "date")}
          {field("Terms", "Payment terms", terms, true)}
          {field("Due date", "Due date", undefined, true, "date")}
          {toggle("Reverse", "Reverse charge")}
        </div>
        <div className="docFields">
          {field("Pricing", "Prices", modes, true)}
          {field("DiscountMode", "Discount method", discountModes, true)}
          {!readonly && lines.length > 1 && (
            <label>
              Apply tax to all
              <select
                value=""
                onChange={(e) => {
                  const t = codes.find((c) => c.Name === e.target.value);
                  if (t)
                    update(
                      lines.map((l) => ({ ...l, Code: t.Name, Tax: t.Rate })),
                    );
                }}
              >
                <option value="">Choose GST</option>
                {options(codes.map((c) => c.Name))}
              </select>
            </label>
          )}
        </div>
        <h3>Bill items</h3>
        {lines.map((l, i) => {
          let amount = "—";
          try {
            amount = cash(billPart(l, bill).base);
          } catch {}
          const text = (k: string, label = k) => (
            <label>
              {tr(label)}
              <input
                type="number"
                step="0.01"
                min={k === "Quantity" ? "0.01" : "0"}
                required={k !== "Discount"}
                value={l[k] || ""}
                onChange={(e) => change(i, { [k]: e.target.value })}
              />
            </label>
          );
          const taxName =
            l.Code ||
            codes.find((t) => t.Name === gst(l.Tax))?.Name ||
            (readonly ? l.Tax + "%" : "");
          return (
            <div key={i} className="purchaseLine">
              <div className="lineIdentity">
                <Finder
                  label={"item " + (i + 1)}
                  choices={list("Items")}
                  select={(item) => chooseItem(i, item)}
                >
                  <label>
                    Item {i + 1} *
                    <select
                      required
                      value={l.Item}
                      onChange={(e) =>
                        e.target.value === "__new__"
                          ? newRecord("Items", i)
                          : chooseItem(
                              i,
                              list("Items").find(
                                (x) => x.Name === e.target.value,
                              ),
                            )
                      }
                    >
                      <option value="">Select item</option>
                      {options(names("Items"), l.Item)}
                      <option value="__new__">+ New item</option>
                    </select>
                  </label>
                </Finder>
                <HsnField
                  line={l}
                  index={i}
                  item={list("Items").find((x) => x.Name === l.Item)}
                  set={(HSN) => change(i, { HSN })}
                />
              </div>
              <label>
                Account
                <select
                  value={l.Account || "Purchases"}
                  onChange={(e) => change(i, { Account: e.target.value })}
                >
                  {options(expenseAccounts)}
                </select>
              </label>
              {text("Quantity")}
              {text("Rate", "Rate (₹)")}
              <label>
                GST *
                <select
                  required
                  value={taxName}
                  onChange={(e) => {
                    const t = codes.find((c) => c.Name === e.target.value);
                    if (e.target.value === "__new__") newRecord("Taxes", i);
                    else
                      change(i, { Code: t?.Name || "", Tax: t?.Rate || "0" });
                  }}
                >
                  <option value="">Select tax</option>
                  {options(
                    codes.map((x) => x.Name),
                    taxName,
                  )}
                  <option value="__new__">+ New tax</option>
                </select>
              </label>
              <label>
                Customer
                <select
                  value={l.Customer || ""}
                  onChange={(e) => change(i, { Customer: e.target.value })}
                >
                  <option value="">None</option>
                  {options(names("Customers"), l.Customer)}
                </select>
              </label>
              {lineMode && text("Discount", "Discount %")}
              <div>
                <small>Taxable amount</small>
                <b>{amount}</b>
              </div>
              {!readonly && lines.length > 1 && (
                <button
                  type="button"
                  onClick={() => update(lines.filter((_, j) => j !== i))}
                >
                  Remove line {i + 1}
                </button>
              )}
            </div>
          );
        })}
        {!readonly && (
          <Button
            type="button"
            variant="outline"
            onClick={() => update([...lines, blank])}
          >
            + Add line
          </Button>
        )}
        <div className="purchaseSplit">
          <div>
            {field("Notes", "Internal notes", undefined, false, "textarea")}
            {field(
              "Custom fields",
              "Additional fields",
              undefined,
              false,
              "textarea",
            )}
            {!readonly && (
              <label>
                Attach files
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  multiple
                  onChange={async (e) => {
                    const added = Array.from(e.target.files || []);
                    e.target.value = "";
                    lock(true);
                    fail("");
                    try {
                      if (
                        added.length + files.length > 5 ||
                        added.reduce((n, f) => n + f.size, 0) > 500000
                      )
                        throw Error("Select up to five files, 500 KB combined");
                      const next = [
                        ...files,
                        ...(await Promise.all(added.map(fileData))),
                      ];
                      if (JSON.stringify(next).length > 667500)
                        throw Error("Maximum combined size is 500 KB");
                      attach(next);
                    } catch (e) {
                      fail((e as Error).message);
                    } finally {
                      lock(false);
                    }
                  }}
                />
                <small>PDF, JPEG or PNG · 5 files · 500 KB combined</small>
              </label>
            )}
            {files.map((f, i) => (
              <div key={i} className="between">
                <a download={f.name} href={f.data}>
                  {f.name}
                </a>
                {!readonly && (
                  <button
                    type="button"
                    onClick={() => attach(files.filter((_, j) => j !== i))}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="docTotals">
            {!lineMode && numeric("Discount", "Discount %")}
            <div className="docFields">
              {field("Withholding", "TDS / TCS", ["TDS", "TCS"])}
              {r.Withholding && (
                <label>
                  Rate %
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    max="100"
                    required
                    list="deductions"
                    value={r.Percent || ""}
                    onChange={(e) => patch({ Percent: e.target.value })}
                  />
                  <datalist id="deductions">
                    {options(["0.1", "0.5", "1", "2", "5", "10", "20"])}
                  </datalist>
                </label>
              )}
              {numeric("Adjustment", "Adjustment ₹")}
            </div>
            {totals ? (
              <>
                {summary("Subtotal", totals.subtotal)}
                {summary("Discount", -totals.discount)}
                {summary("Taxable value", totals.base)}
                {supply === "Inter-state" ? (
                  summary("IGST", totals.igst)
                ) : (
                  <>
                    {summary("CGST", totals.cgst)}
                    {summary("SGST", totals.sgst)}
                  </>
                )}
                {r.Reverse === "yes" && (
                  <small>
                    Reverse charge GST is payable separately and excluded from
                    the vendor total.
                  </small>
                )}
                {r.Withholding && summary(r.Withholding, totals.withheld)}
                {summary("Adjustment", totals.adjustment)}
                <h3 className="between">
                  Bill total <b>{cash(totals.gross)}</b>
                </h3>
              </>
            ) : (
              <p>Check the quantities, rates and percentages.</p>
            )}
          </div>
        </div>
      </>
    );
  }
  return (
    <form
      className="invoiceForm purchaseForm"
      onSubmit={(e) => {
        e.preventDefault();
        if (!readonly && !busy) void submit();
      }}
    >
      {recovery.banner}
      {isVendor ? (
        vendorForm()
      ) : (
        <fieldset disabled={busy || readonly}>{billForm()}</fieldset>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="actions flex">
        {isVendor && initial.id && !readonly && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              if (confirm("Delete this vendor?")) void submit(true);
            }}
          >
            Delete
          </Button>
        )}
        <Button type="button" variant="outline" onClick={close}>
          {readonly ? "Close" : tr("Cancel")}
        </Button>
        {!readonly && (
          <Button disabled={busy}>
            {busy ? "Saving…" : isVendor ? tr("Save vendor") : tr("Post bill")}
          </Button>
        )}
      </div>
    </form>
  );
}
