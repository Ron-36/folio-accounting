import { useState, useRef } from "react";
import { type Row } from "./model";
import { states, terms, taxes } from "./india";
import { treatment, addressKeys } from "./purchase";
import { todayIST } from "./delivery";
import { Button } from "./button";
import type { Editor } from "./editor";

const sections = [
  "Other details",
  "Address",
  "Contact persons",
  "Custom fields",
  "Reporting tags",
  "Remarks",
];
const salutations = ["Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "Mx."];
const codes = [
  "+91",
  "+1",
  "+44",
  "+971",
  "+65",
  "+61",
  "+49",
  "+33",
  "+81",
  "+977",
  "+880",
  "+94",
];
const countries = [
  "India",
  "United States",
  "United Kingdom",
  "United Arab Emirates",
  "Singapore",
  "Australia",
  "Canada",
  "Nepal",
  "Bangladesh",
  "Sri Lanka",
];
function unpack(value?: string): Row[] {
  if (!value) return [];
  try {
    const data = JSON.parse(value);
    if (Array.isArray(data) && data.every((x) => x && typeof x === "object"))
      return data;
  } catch {}
  return [{ Name: value }];
}
function fileData(file: File): Promise<Row> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({ name: file.name, data: String(reader.result) });
    reader.onerror = () => reject(Error("Cannot read " + file.name));
    reader.readAsDataURL(file);
  });
}
export function CustomerEditor({
  initial,
  rows,
  save,
  close,
  readonly = false,
}: React.ComponentProps<typeof Editor>) {
  const [r, set] = useState<Row>(() => {
    const data: Row = {
      "Customer type": "Business",
      "Work code": "+91",
      "Mobile code": "+91",
      "Billing Code": "+91",
      "Shipping Code": "+91",
      Communication: "Email",
      Language: "English",
      Currency: "INR",
      "Payment terms": terms[0],
      "Tax preference":
        initial["Default tax"] === "Non-taxable" ? "Tax Exempt" : "Taxable",
      "Place of supply": initial.State || "",
      ...initial,
    };
    for (const side of ["Billing", "Shipping"]) {
      const legacy =
        side === "Billing" ? initial.Address : initial["Shipping address"];
      if (legacy && !addressKeys.some((k) => initial[side + " " + k]))
        data[side + " Street 1"] = legacy;
    }
    return data;
  });
  const [tab, pick] = useState(0),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const patch = (data: Row) => set((old) => ({ ...old, ...data }));
  const change = (k: string, v: string) => {
    if (k === "GSTIN") {
      const id = v.toUpperCase().trim();
      patch({
        GSTIN: id,
        ...(id.length === 15 && (!r.PAN || r.PAN === r.GSTIN?.slice(2, 12))
          ? { PAN: id.slice(2, 12) }
          : {}),
      });
      return;
    }
    patch({ [k]: k === "PAN" ? v.toUpperCase() : v });
  };
  const field = (
    k: string,
    label = k,
    options?: string[],
    required = false,
    type = "text",
  ) => {
    const props = {
      value: r[k] || "",
      required,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        change(k, e.target.value),
    };
    return (
      <label>
        {label}
        {required ? " *" : ""}
        {options ? (
          <select {...props}>
            <option value="">Select…</option>
            {[...new Set([...options, ...(r[k] ? [r[k]] : [])])].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ) : (
          <input
            {...props}
            type={type}
            maxLength={k === "GSTIN" ? 15 : k === "PAN" ? 10 : 250}
          />
        )}
      </label>
    );
  };
  const radios = (key: string, label: string, choices: string[]) => (
    <div className="custChoice" role="group" aria-label={label}>
      <span>{label}</span>
      {choices.map((x) => (
        <label key={x}>
          <input
            name={key}
            type="radio"
            checked={r[key] === x}
            onChange={() =>
              patch({
                [key]: x,
                ...(key === "Tax preference"
                  ? { "Default tax": x === "Tax Exempt" ? "Non-taxable" : "" }
                  : {}),
              })
            }
          />
          {x}
        </label>
      ))}
    </div>
  );
  const contacts = unpack(r["Contact persons"]),
    files = unpack(r.Attachments);
  const saveContacts = (people: Row[]) =>
    patch({ "Contact persons": people.length ? JSON.stringify(people) : "" });
  const channels = (data: Row, update: (row: Row) => void) => (
    <div className="custChoice">
      <span>Communication channels</span>
      {["Email", "SMS"].map((channel) => (
        <label key={channel}>
          <input
            type="checkbox"
            checked={!!data.Communication?.includes(channel)}
            onChange={(e) =>
              update({
                Communication: ["Email", "SMS"]
                  .filter((x) =>
                    x === channel
                      ? e.target.checked
                      : data.Communication?.includes(x),
                  )
                  .join(" and "),
              })
            }
          />
          {channel}
        </label>
      ))}
    </div>
  );
  const phone = (
    data: Row,
    key: string,
    label: string,
    code: string,
    update: (row: Row) => void,
  ) => (
    <div>
      <span>{label}</span>
      <div className="custPhone">
        <select
          aria-label={label + " country code"}
          value={data[code] || "+91"}
          onChange={(e) => update({ [code]: e.target.value })}
        >
          {codes.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <input
          aria-label={label}
          type="tel"
          value={data[key] || ""}
          onChange={(e) => update({ [key]: e.target.value })}
        />
      </div>
    </div>
  );
  const display = [
    r["Company name"],
    [r["First name"], r["Last name"]].filter(Boolean).join(" "),
  ].filter(Boolean);
  const address = (side: string) =>
    addressKeys
      .slice(0, 7)
      .map((k) => r[side + " " + k]?.trim())
      .filter(Boolean)
      .join(", ");
  async function submit(remove = false) {
    if (readonly || busy) return;
    fail("");
    if (!remove) {
      const invalid = form.current?.querySelector<
        HTMLInputElement | HTMLSelectElement
      >("input:invalid,select:invalid");
      if (invalid) {
        const panel = invalid.closest<HTMLElement>("[data-panel]");
        if (panel) pick(Number(panel.dataset.panel));
        requestAnimationFrame(() => invalid.reportValidity());
        return;
      }
    }
    lock(true);
    try {
      const data: Row = {
        ...r,
        Name: r.Name.trim(),
        Address: address("Billing"),
        "Shipping address": address("Shipping"),
        State: r["Billing State"] || r["Place of supply"],
        Date: r["Opening balance"] ? r.Date || todayIST() : "",
        "Contact persons": contacts.length ? JSON.stringify(contacts) : "",
      };
      if (
        !remove &&
        (!data.Name ||
          rows.some(
            (x) =>
              x.Type === "Customers" &&
              x.id !== initial.id &&
              x.Name === data.Name,
          ))
      )
        throw Error("Enter a unique display name.");
      await save(data, remove);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <form
      ref={form}
      className="customerForm"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <fieldset disabled={busy || readonly}>
        <div className="custHint">
          Enter a GSTIN under Other details to fill a blank PAN.{" "}
          <a
            href="https://services.gst.gov.in/services/searchtp"
            target="_blank"
            rel="noreferrer"
          >
            Verify on GST portal ↗
          </a>
        </div>
        {radios("Customer type", "Customer type", ["Business", "Individual"])}
        <h3>Primary contact</h3>
        <div className="custGrid triple">
          {field("Salutation", "Salutation", salutations)}
          {field("First name")}
          {field("Last name")}
        </div>
        <div className="custGrid">
          {field("Company name")}
          <label>
            Display name *
            <input
              required
              aria-label="Display name *"
              list="customerNames"
              placeholder="Select or type a name"
              value={r.Name || ""}
              onChange={(e) => change("Name", e.target.value)}
            />
          </label>
          <datalist id="customerNames">
            {display.map((x, i) => (
              <option key={i} value={x} />
            ))}
          </datalist>
          {field("Email", "Email address", undefined, false, "email")}
          {field("Language", "Customer language", [
            "English",
            "Hindi",
            "Gujarati",
            "Marathi",
            "Tamil",
            "Telugu",
            "Kannada",
            "Bengali",
            "Malayalam",
            "Punjabi",
          ])}
          {phone(r, "Work phone", "Work phone", "Work code", patch)}
          {phone(r, "Phone", "Mobile", "Mobile code", patch)}
        </div>
        {channels(r, patch)}
      </fieldset>
      <div className="custTabs">
        {sections.map((s, i) => (
          <button
            key={s}
            type="button"
            aria-pressed={i === tab}
            onClick={() => pick(i)}
          >
            {s}
          </button>
        ))}
      </div>
      <fieldset disabled={busy || readonly}>
        <div data-panel="0" hidden={tab !== 0}>
          <div className="custGrid">
            {field("GST treatment", "GST treatment", treatment, true)}
            {field("Place of supply", "Place of supply", states, true)}
            {field("GSTIN")}
            {field("PAN")}
          </div>
          {radios("Tax preference", "Tax preference", [
            "Taxable",
            "Tax Exempt",
          ])}
          <div className="custGrid">
            <div>
              {r["Tax preference"] === "Tax Exempt" ? (
                <label>
                  Default tax
                  <input readOnly value="Non-taxable" />
                </label>
              ) : (
                field(
                  "Default tax",
                  "Default tax",
                  taxes(rows)
                    .map((x) => x.Name)
                    .filter((x) => x !== "Non-taxable"),
                )
              )}
            </div>
            <label>
              Currency
              <input readOnly value="INR · Indian rupee" />
            </label>
            <label>
              Opening balance (₹)
              <input
                type="number"
                min="0"
                step=".01"
                readOnly={!!initial["Opening balance"]}
                value={r["Opening balance"] || ""}
                onChange={(e) => change("Opening balance", e.target.value)}
              />
            </label>
            {r["Opening balance"] && (
              <label>
                Opening date
                <input
                  type="date"
                  readOnly={!!initial["Opening balance"]}
                  value={r.Date || todayIST()}
                  onChange={(e) => change("Date", e.target.value)}
                />
              </label>
            )}
            {field("Payment terms", "Payment terms", terms.slice(0, -1))}
          </div>
          <div className="custChoice">
            <label>
              <input
                type="checkbox"
                checked={r.Portal === "yes"}
                onChange={(e) =>
                  change("Portal", e.target.checked ? "yes" : "")
                }
              />
              Allow customer portal access
            </label>
            <small>Preference only. No login or invitation is created.</small>
          </div>
          <label>
            Documents
            <input
              type="file"
              multiple
              accept="application/pdf,image/jpeg,image/png"
              onChange={async (e) => {
                const added = Array.from(e.target.files || []);
                e.target.value = "";
                lock(true);
                fail("");
                try {
                  if (
                    files.length + added.length > 10 ||
                    added.some(
                      (f) =>
                        ![
                          "application/pdf",
                          "image/png",
                          "image/jpeg",
                        ].includes(f.type) ||
                        !f.size ||
                        f.size > 500000,
                    )
                  )
                    throw Error(
                      "Choose up to 10 PDF, PNG or JPEG documents within 500 KB total.",
                    );
                  const value = JSON.stringify([
                    ...files,
                    ...(await Promise.all(added.map(fileData))),
                  ]);
                  if (value.length > 670000)
                    throw Error("Documents exceed 500 KB combined.");
                  change("Attachments", value);
                } catch (e) {
                  fail((e as Error).message);
                } finally {
                  lock(false);
                }
              }}
            />
          </label>
          <small>Up to 10 PDF, PNG or JPEG files · 500 KB combined</small>
          {files.map((file, i) => (
            <div className="between" key={i}>
              <a download={file.name} href={file.data}>
                {file.name}
              </a>
              <button
                type="button"
                onClick={() =>
                  change(
                    "Attachments",
                    JSON.stringify(files.filter((_, j) => j !== i)),
                  )
                }
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <div data-panel="1" hidden={tab !== 1}>
          <div className="custGrid">
            {["Billing", "Shipping"].map((side) => (
              <div key={side} role="group" aria-label={side + " address"}>
                <h3>{side} address</h3>
                {side === "Shipping" && (
                  <button
                    type="button"
                    className="link"
                    onClick={() =>
                      patch(
                        Object.fromEntries(
                          [...addressKeys, "Code"].map((k) => [
                            "Shipping " + k,
                            r["Billing " + k] || "",
                          ]),
                        ),
                      )
                    }
                  >
                    Copy billing address
                  </button>
                )}
                {addressKeys.map((k) => (
                  <div key={k}>
                    {k === "Phone" ? (
                      phone(r, side + " Phone", "Phone", side + " Code", patch)
                    ) : k === "Country" || k === "State" ? (
                      <label>
                        {k}
                        <input
                          list={"cust" + k}
                          value={r[side + " " + k] || ""}
                          onChange={(e) =>
                            change(side + " " + k, e.target.value)
                          }
                        />
                      </label>
                    ) : (
                      field(side + " " + k, k)
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <datalist id="custCountry">
            {countries.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
          <datalist id="custState">
            {states.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
        </div>
        <div data-panel="2" hidden={tab !== 2}>
          {contacts.map((person, i) => {
            const update = (input: Row) =>
              saveContacts(
                contacts.map((p, j) => (i === j ? { ...p, ...input } : p)),
              );
            return (
              <div
                key={i}
                className="custContact"
                role="group"
                aria-label={"Contact " + (i + 1)}
              >
                <div className="between">
                  <h3>Contact {i + 1}</h3>
                  <button
                    type="button"
                    onClick={() =>
                      saveContacts(contacts.filter((_, j) => i !== j))
                    }
                  >
                    Remove contact
                  </button>
                </div>
                <div className="custGrid">
                  <label>
                    Salutation
                    <select
                      value={person.Salutation || ""}
                      onChange={(e) => update({ Salutation: e.target.value })}
                    >
                      <option value="">Select…</option>
                      {salutations.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  {["First name", "Last name", "Email"].map((k) => (
                    <label key={k}>
                      {k}
                      <input
                        type={k === "Email" ? "email" : "text"}
                        value={person[k] || ""}
                        onChange={(e) => update({ [k]: e.target.value })}
                      />
                    </label>
                  ))}
                  {phone(
                    person,
                    "Work phone",
                    "Work phone",
                    "Work code",
                    update,
                  )}
                  {phone(person, "Mobile", "Mobile", "Mobile code", update)}
                </div>
                {channels(person, update)}
              </div>
            );
          })}
          <button
            type="button"
            className="link"
            onClick={() =>
              saveContacts([...contacts, { Communication: "Email" }])
            }
          >
            + Add contact person
          </button>
        </div>
        {["Custom fields", "Reporting tags", "Remarks"].map((k, i) => (
          <div key={k} data-panel={i + 3} hidden={tab !== i + 3}>
            <label>
              {k === "Remarks" ? "Remarks (internal use only)" : k}
              <textarea
                rows={5}
                maxLength={2000}
                placeholder={
                  [
                    "One field per line, e.g. Customer ID = 1001",
                    "Separate tags with commas",
                    "Private customer notes",
                  ][i]
                }
                value={r[k] || ""}
                onChange={(e) => change(k, e.target.value)}
              />
            </label>
          </div>
        ))}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="actions flex">
        {initial.id && !readonly && (
          <Button
            type="button"
            disabled={busy}
            variant="ghost"
            onClick={() => confirm("Delete this customer?") && submit(true)}
          >
            Delete
          </Button>
        )}
        <Button type="button" variant="outline" onClick={close}>
          {readonly ? "Close" : "Cancel"}
        </Button>
        {!readonly && <Button disabled={busy}>Save</Button>}
      </div>
    </form>
  );
}
