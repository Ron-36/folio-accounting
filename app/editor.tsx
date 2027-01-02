import { claimTotals, debitType, nextDebit, sourceLines } from "./debit";
import { todayIST } from "./delivery";
import { UnitSettings } from "./unit-picker";
import { units } from "./units";
import { credit } from "./credits";
import { useGuide } from "./guidance";
import { isPosted } from "./posting";
import { states, terms, taxes } from "./india";
import { outstanding, accounts, tax, invoiceTotal, financial } from "./books";
import { useState } from "react";
import { Row, total, money, forms, date, categories } from "./model";
import { Button } from "./button";
import { Trash2 } from "lucide-react";
const blank = { Item: "", Quantity: "1", Rate: "", Tax: "0" };
import { CustomerEditor } from "./customer-editor";
export function Editor(props: React.ComponentProps<typeof RecordEditor>) {
  return props.initial.Type === "Customers" ? (
    <CustomerEditor {...props} />
  ) : (
    <RecordEditor {...props} />
  );
}
function RecordEditor({
  initial,
  rows,
  save,
  close,
  add,
  readonly = false,
}: {
  initial: Row;
  rows: Row[];
  save: (r: Row, remove?: boolean) => Promise<void>;
  close: () => void;
  add?: (row: Row) => Promise<void>;
  readonly?: boolean;
}) {
  const { Type } = initial;
  const debit = Type === debitType;
  const isCredit = debit || ["Credit Notes", "Vendor Credits"].includes(Type);
  const { t, owner } = useGuide();
  const [configure, showUnits] = useState(false);
  const [problem, warn] = useState("");
  const [r, set] = useState<Row>({
      ...(Type === "Items" ? { Kind: "Goods" } : {}),
      ...(Type === "Company profile"
        ? {
            Country: "India",
            Currency: "INR",
            "Time zone": "Asia/Kolkata",
            "Fiscal year": "April – March",
            "Organisation language": "English",
            "Communication language": "English",
          }
        : {}),
      ...(Type === "Customers"
        ? { "Customer type": "Business", Language: "English" }
        : {}),
      ...(isCredit ? { Treatment: "Return" } : {}),
      Date: date(),
      Supply: "Intra-state",
      ...(debit
        ? { Date: todayIST(), Number: nextDebit(todayIST(), rows) }
        : {}),
      ...initial,
    }),
    [lines, update] = useState<Row[]>(
      JSON.parse(initial.Lines || "null") || [blank],
    ),
    [busy, lock] = useState(false);
  const list = (type: string) => rows.filter((x) => x.Type === type);
  const choices: Record<string, string[]> = {
    Treatment: ["Return", "Price adjustment"],

    Item: list("Items")
      .filter((x) => x.Kind !== "Service")
      .map((x) => x.Name),
    ...(isCredit || Type.startsWith("Payments")
      ? {
          Customer: list("Customers").map((x) => x.Name),
          Vendor: list("Vendors").map((x) => x.Name),
        }
      : {}),
    "Customer type": ["Business", "Individual"],
    Communication: ["Email", "SMS", "Email and SMS", "WhatsApp"],
    "Preferred vendor": list("Vendors").map((x) => x.Name),
    "Tax preference": [
      "Taxable",
      "Non-taxable",
      "Non-GST supply",
      "Out of scope",
    ],
    Country: ["India"],
    Currency: ["INR"],
    "Time zone": ["Asia/Kolkata"],
    "Fiscal year": ["April – March"],
    State: states,
    "Place of supply": states,
    "Payment terms": terms.slice(0, -1),
    "GST treatment": [
      "Registered business",
      "Unregistered business",
      "Consumer",
      "Composition taxpayer",
      "SEZ",
    ],
    "Default tax": taxes(rows).map((x) => x.Name),
    Supply: ["Intra-state", "Inter-state"],
    Debit: accounts,
    Credit: accounts,
    Reminders: ["Off"],
    Frequency: ["Weekly", "Monthly", "Quarterly", "Yearly"],
    Category: categories,
    Method: ["Bank transfer", "Cash", "Card", "UPI", "Cheque"],
    Invoice: list("Invoices")
      .filter(
        (x) =>
          isPosted(x, rows) &&
          x.Customer === r.Customer &&
          (x.Number === initial.Invoice || outstanding(x, rows) > 0),
      )
      .map((x) => x.Number),
    Bill: list("Bills")
      .filter(
        (x) =>
          x.Vendor === r.Vendor &&
          (debit || x.Number === initial.Bill || outstanding(x, rows) > 0),
      )
      .map((x) => x.Number),
  };
  const items = list("Items");
  async function submit(remove = false) {
    lock(true);
    try {
      if (
        !remove &&
        list(Type).some(
          (x) =>
            x.id !== r.id &&
            ((r.Number && x.Number === r.Number) || (r.SKU && x.SKU === r.SKU)),
        )
      )
        throw Error("Number or SKU already exists");
      if (
        !remove &&
        ["Due date", "End date", "Expiry date", "Delivery date"].some(
          (k) => r[k] && r[k] < r.Date,
        )
      )
        throw Error("Check your dates");
      await save(
        forms[Type].includes("Lines")
          ? {
              ...r,
              Lines: JSON.stringify(lines),
              Amount: String(total(lines, r.Supply)),
            }
          : r,
        remove,
      );
    } catch (e) {
      if (remove) alert(String(e));
      else warn(String(e));
    } finally {
      lock(false);
    }
  }
  const company = list("Company profile")[0];
  const catalog = Type === "Items" ? units(company?.Units) : [];
  if (configure && company && add)
    return (
      <UnitSettings
        company={company}
        save={add}
        close={(before, after) => {
          if (before !== after) {
            const index = before.findIndex(([name]) => name === r.Unit);
            const choice =
              after.length > before.length
                ? after[after.length - 1]
                : after[index];
            if (choice && (!initial.id || !r.Unit))
              set({ ...r, Unit: choice[0], UQC: choice[1] });
          }
          showUnits(false);
        }}
      />
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {!readonly && financial.includes(Type) && (
        <p>Posting locks this entry. Review the amounts before you post.</p>
      )}
      {!readonly && Type.startsWith("Payments") && !r.Invoice && !r.Bill && (
        <p>Without a linked document this posts as an unallocated advance.</p>
      )}
      {!readonly && Type === "Company profile" && (
        <p>
          Closed through locks financial entries up to and including that date.
          You can only move it forward.
        </p>
      )}
      {debit && (
        <p>
          Use a return for goods sent back, or a price adjustment for an
          overcharge. Saving a buyer’s claim leaves stock, GST and payables
          unchanged until you record the supplier credit.
        </p>
      )}
      <fieldset className="fields" disabled={readonly}>
        {(Type === "Items"
          ? "Name,Kind,Unit?,HSN/SAC?,Tax preference?,Description?"
          : forms[Type] + (Type.endsWith("profile") ? "" : ",Notes?")
        )
          .split(",")
          .map((raw) => {
            const k = raw.replace("?", ""),
              required =
                k === raw ||
                (k === "HSN/SAC" && r.Kind !== "Service") ||
                (Type === "Company profile" &&
                  ["Address", "State"].includes(k));
            if (k === "DebitNote" || (debit && k === "Supply")) return null;
            if (k === "Reminders" || k === "Units") return null;
            if (Type === "Items" && k === "Kind")
              return (
                <fieldset className="itemKind" key={k}>
                  <legend>Item type *</legend>
                  <div className="flex">
                    {["Goods", "Service"].map((kind) => (
                      <label key={kind}>
                        <input
                          type="radio"
                          name="kind"
                          value={kind}
                          checked={(r.Kind || "Goods") === kind}
                          onChange={() => set({ ...r, Kind: kind })}
                        />
                        {kind}
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            if (Type === "Items" && k === "Unit")
              return (
                <div key={k} className="unitField">
                  <label>
                    {t("Unit")}
                    <select
                      value={r.Unit || ""}
                      onChange={(e) => {
                        const name = e.target.value;
                        set({
                          ...r,
                          Unit: name,
                          UQC:
                            catalog.find((x) => x[0] === name)?.[1] ||
                            (name && initial.UQC) ||
                            "",
                        });
                      }}
                    >
                      <option value="">No unit</option>
                      {r.Unit && !catalog.some((x) => x[0] === r.Unit) && (
                        <option>{r.Unit}</option>
                      )}
                      {catalog.map(([name]) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                  {r.UQC && <small>UQC · {r.UQC}</small>}
                  {owner && add && company && !readonly && (
                    <button
                      type="button"
                      className="link"
                      onClick={() => showUnits(true)}
                    >
                      Configure units
                    </button>
                  )}
                </div>
              );
            if (k === "Lines")
              return (
                <article key={k}>
                  <h3>Line items</h3>
                  {isCredit && (
                    <p>
                      Choose the original document. Remove unaffected lines and
                      enter the quantity being credited. For a price adjustment
                      enter the reduction per unit. Stock stays unchanged.
                    </p>
                  )}
                  {lines.map((line, i) => (
                    <div className="line" key={i}>
                      {["Item", "Quantity", "Rate", "Tax"].map((f) => (
                        <label key={f}>
                          {debit &&
                          f === "Rate" &&
                          r.Treatment === "Price adjustment"
                            ? "Reduction per unit"
                            : f === "Tax"
                              ? "GST %"
                              : f}
                          <input
                            required
                            readOnly={
                              debit &&
                              (f === "Item" ||
                                f === "Tax" ||
                                (f === "Rate" &&
                                  r.Treatment !== "Price adjustment"))
                            }
                            list={f === "Item" ? "Items" : undefined}
                            type={f === "Item" ? "text" : "number"}
                            step=".01"
                            min={f === "Quantity" ? 0.01 : 0}
                            max={f === "Tax" ? 100 : undefined}
                            value={line[f]}
                            onChange={(e) => {
                              let value = e.target.value,
                                item =
                                  f === "Item" &&
                                  items.find((x) => x.Name === value);
                              update(
                                lines.map((l, j) =>
                                  i === j
                                    ? {
                                        ...l,
                                        ...(item
                                          ? {
                                              Rate: item.Rate || "",
                                              HSN: item["HSN/SAC"] || "",
                                              Tax: item["Tax %"] || "0",
                                            }
                                          : {}),
                                        [f]: value,
                                      }
                                    : l,
                                ),
                              );
                            }}
                          />
                        </label>
                      ))}
                      <button
                        type="button"
                        aria-label="Remove line"
                        disabled={lines.length === 1}
                        onClick={() => update(lines.filter((_, j) => i !== j))}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
                  <div className="between">
                    {!debit && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => update([...lines, blank])}
                      >
                        + Add line
                      </Button>
                    )}
                    {(() => {
                      try {
                        const preview = { ...r, Lines: JSON.stringify(lines) };
                        if (debit) {
                          const a = claimTotals(preview, rows).amounts;
                          return (
                            <div className="claimTotal">
                              Base {money(a.base / 100)} ·{" "}
                              {a.igst
                                ? "IGST " + money(a.igst / 100)
                                : "CGST " +
                                  money(a.cgst / 100) +
                                  " · SGST " +
                                  money(a.sgst / 100)}
                              <br />
                              <b>Claim total {money(a.gross / 100)}</b>
                            </div>
                          );
                        }
                        if (isCredit) credit(preview, rows);
                        const t = isCredit
                          ? invoiceTotal(JSON.parse(preview.Lines), preview)
                          : tax(lines, r.Supply);
                        return (
                          <b>
                            {t.igst
                              ? "IGST " + money(t.igst / 100)
                              : "CGST + SGST " +
                                money((t.cgst + t.sgst) / 100)}{" "}
                            · Total {money(t.gross / 100)}
                          </b>
                        );
                      } catch {
                        return <small>Complete each line</small>;
                      }
                    })()}
                  </div>
                </article>
              );
            const type = /date|Closed through/i.test(k)
              ? "date"
              : /^(Rate|Cost|Opening stock|Reorder level|Amount|Tax %|Quantity change)$/.test(
                    k,
                  )
                ? "number"
                : k === "Email"
                  ? "email"
                  : "text";
            const props = {
              required,
              value: r[k] || "",
              onChange: (
                e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
              ) => {
                if (debit) {
                  const v = e.target.value;
                  if (k === "Vendor" || (k === "Bill" && !v)) {
                    update([blank]);
                    set({ ...r, [k]: v, Bill: "" });
                    return;
                  }
                  if (
                    k === "Date" &&
                    !initial.id &&
                    v &&
                    r.Number === nextDebit(r.Date, rows)
                  ) {
                    set({ ...r, Date: v, Number: nextDebit(v, rows) });
                    return;
                  }
                  if (k === "Treatment" && r.Bill) {
                    const b = list("Bills").find(
                      (x) => x.Number === r.Bill && x.Vendor === r.Vendor,
                    );
                    if (b)
                      update(
                        sourceLines(b).map((l) => ({
                          ...l,
                          Rate: v === "Price adjustment" ? "" : l.Rate,
                        })),
                      );
                  }
                }
                if (isCredit && (k === "Invoice" || k === "Bill")) {
                  const source = list(k + "s").find(
                    (x) =>
                      x.Number === e.target.value &&
                      (!debit || x.Vendor === r.Vendor),
                  );
                  if (source) {
                    update(
                      JSON.parse(source.Lines).map((l: Row, i: number) => ({
                        ...l,
                        SourceLine: String(i),
                        ...(debit && r.Treatment === "Price adjustment"
                          ? { Rate: "" }
                          : {}),
                      })),
                    );
                    set({
                      ...r,
                      [k]: source.Number,
                      Supply: source.Supply || "Intra-state",
                    });
                    return;
                  }
                }
                set({
                  ...r,
                  [k]: e.target.value,
                  ...((k === "Invoice" || k === "Bill") &&
                  Type.startsWith("Payments")
                    ? {
                        Amount: String(
                          outstanding(
                            list(k + "s").find(
                              (x) => x.Number === e.target.value,
                            ) || { Amount: "0" },
                            rows,
                          ) / 100 || "",
                        ),
                      }
                    : {}),
                  ...(k === "Customer"
                    ? { Invoice: "", Amount: "" }
                    : k === "Vendor"
                      ? { Bill: "", Amount: "" }
                      : {}),
                });
              },
            };
            return (
              <label key={k}>
                {debit && k === "Number"
                  ? "Debit note number"
                  : k === "Kind"
                    ? "Item type"
                    : k === "Address" && Type === "Customers"
                      ? "Billing address"
                      : k === "Rate" && Type === "Taxes"
                        ? "Tax rate (%)"
                        : t(k)}
                {required ? " *" : ""}
                {choices[k] ? (
                  <select {...props}>
                    <option value="">Select…</option>
                    {choices[k].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                ) : k === "File" ? (
                  <>
                    {r.File && (
                      <a download={r.Filename} href={r.File}>
                        Download {r.Filename}
                      </a>
                    )}
                    <input
                      type="file"
                      required={!r.File}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 650000) {
                          alert("Maximum 650 KB");
                          e.target.value = "";
                          return;
                        }
                        let reader = new FileReader();
                        reader.onload = () =>
                          set((old) => ({
                            ...old,
                            File: String(reader.result),
                            Filename: file.name,
                          }));
                        reader.readAsDataURL(file);
                      }}
                    />
                  </>
                ) : (
                  <input
                    {...props}
                    type={k === "Brand colour" ? "color" : type}
                    step=".01"
                    min={
                      k === "Quantity change"
                        ? undefined
                        : k === "Amount"
                          ? 0.01
                          : 0
                    }
                    pattern={
                      k === "HSN/SAC" ? "[0-9]{4}([0-9]{2}){0,2}" : undefined
                    }
                    inputMode={k === "HSN/SAC" ? "numeric" : undefined}
                    list={k + "s"}
                  />
                )}
                {k === "HSN/SAC" &&
                  r[k] &&
                  !/^\d{4}(?:\d{2}){0,2}$/.test(r[k]) && (
                    <small role="alert">Enter 4, 6 or 8 digits.</small>
                  )}
              </label>
            );
          })}
      </fieldset>
      {["Customers", "Vendors", "Items"].map((t) => (
        <datalist id={t} key={t}>
          {list(t).map((x) => (
            <option key={x.id}>{x.Name}</option>
          ))}
        </datalist>
      ))}
      {problem && <p role="alert">{problem}</p>}
      <div className="actions flex">
        {!readonly && r.id && !Type.endsWith("profile") && (
          <Button
            disabled={busy}
            variant="ghost"
            type="button"
            onClick={() => confirm("Delete this record?") && submit(true)}
          >
            Delete
          </Button>
        )}
        <Button type="button" variant="outline" onClick={close}>
          {t("Cancel")}
        </Button>
        {!readonly && (
          <Button disabled={busy}>
            {financial.includes(Type)
              ? "Post " + (Type === "Journals" ? "journal" : "transaction")
              : t("Save")}
          </Button>
        )}
      </div>
    </form>
  );
}
