import { valueStock, postedInvoice } from "./valuation";
import { credit } from "./credits";
import { checkLink, validateClaim, debitType, linkedCredit } from "./debit";
import { units, codes } from "./units";
import { inventory } from "./operations";
import { postedRows } from "./posting";
import { todayIST } from "./delivery";
import { canRevise, requireCoverage } from "./coverage";
import { reverseInvoice, status } from "./delivery";
import { treatment, expenseAccounts, modes, discountModes } from "./purchase";
import { Row, forms, categories } from "./model";
import {
  states,
  taxes,
  terms,
  due,
  categoriesGST,
  supplyFor,
  ready,
} from "./india";
import {
  check,
  invoiceTotal,
  entries,
  financial,
  paise,
  outstanding,
} from "./books";
export const roles = ["Owner", "Accountant", "Viewer"];
export function plan(org: Row, now = Date.now()) {
  return Number(org.paidUntil) > now
    ? { name: "Pro", seats: 10, invoices: 1000 }
    : Number(org.trial) > now
      ? { name: "Trial", seats: 5, invoices: 100 }
      : { name: "Free", seats: 1, invoices: 5 };
}
export function allowed(role: string, type: string) {
  return (
    role === "Owner" ||
    (role === "Accountant" && type !== "Company profile") ||
    type === "Personal profile"
  );
}
export function validate(
  input: Row,
  rows: Row[],
  role: string,
  remove = false,
) {
  const t = input.Type;
  check(
    Object.prototype.hasOwnProperty.call(forms, t) && allowed(role, t),
    "Permission denied",
  );
  check(
    typeof input.id === "string" && /^[\w-]{1,100}$/.test(input.id),
    "Invalid identifier",
  );
  const old = rows.find((x) => x.id === input.id);
  if (old && t === debitType)
    check(!linkedCredit(old, rows), "A matched debit note is locked");
  check(!old?.Dispatched && !old?.Disposition, "Delivery receipts are locked");
  check(!old || old.Type === t, "Type mismatch");
  check(
    !old || !financial.includes(t),
    "Posted entries are locked. Use a credit or correcting journal.",
  );
  check(!old || old.version === input.version, "Reload before saving");
  if (
    old &&
    ["Customers", "Vendors"].includes(t) &&
    (remove || old.Name !== input.Name?.trim())
  ) {
    const party = t === "Customers" ? "Customer" : "Vendor";
    check(
      !rows.some((x) => x[party] === old.Name),
      "This name is linked to records and cannot be removed or renamed",
    );
  }
  if (
    t === "Items" &&
    old &&
    (remove ||
      old.Name !== input.Name?.trim() ||
      (old.Kind || "Goods") !== (input.Kind || "Goods") ||
      old.Unit !== (input.Unit?.trim() || undefined) ||
      (!!old["HSN/SAC"] && old["HSN/SAC"] !== input["HSN/SAC"]?.trim()) ||
      (old["Opening stock"] || "0") !== (input["Opening stock"]?.trim() || "0"))
  ) {
    check(
      !rows.some(
        (x) =>
          x.Item === old.Name ||
          (x.Lines &&
            JSON.parse(x.Lines).some((l: Row) => l.Item === old.Name)),
      ),
      "Linked items must keep their name, unit, type, HSN/SAC and opening stock",
    );
  }
  if (t === "Items" && input.Kind)
    check(["Goods", "Service"].includes(input.Kind), "Choose goods or service");
  if (old && t === "Inventory Adjustments")
    check(false, "Record a correcting adjustment to preserve stock history");
  const closed =
    rows.find((x) => x.Type === "Company profile")?.["Closed through"] || "";
  if (
    old &&
    (old.Stock ||
      (["Customers", "Vendors"].includes(old.Type) && old["Opening balance"]))
  ) {
    check(
      !remove &&
        old.Date ===
          (t === "Items" ? input["Opening date"] || old.Date : input.Date) &&
        old["Opening balance"] === input["Opening balance"] &&
        old.Cost === input.Cost &&
        (!old.Stock ||
          (old.Name === input.Name?.trim() &&
            old["Opening stock"] === input["Opening stock"] &&
            old.Unit === (input.Unit?.trim() || undefined))),
      "Opening entries are locked",
    );
  }
  if (remove) {
    check(old && !t.endsWith("profile"), "Cannot remove");
    return old;
  }
  const r: Row = {
    Type: t,
    id: input.id,
    version: String(Number(old?.version || 0) + 1),
    created: old?.created || String(Date.now()),
  };
  for (const raw of (forms[t] + ",Notes?,Filename?").split(",")) {
    const k = raw.replace("?", ""),
      v = input[k] ?? "";
    check(
      typeof v === "string" &&
        v.length <=
          (k === "Units" || k === "Contact persons"
            ? 20000
            : k === "Attachments"
              ? 700000
              : k === "File"
                ? 880000
                : k === "Lines"
                  ? 80000
                  : 2000),
      "Invalid " + k,
    );
    check(k !== raw || v.trim(), "Required field " + k);
    if (v) r[k] = v.trim();
    if (v && /date/i.test(k))
      check(
        /^\d{4}-\d\d-\d\d$/.test(v) &&
          new Date(v).toISOString().startsWith(v) &&
          (k === "Date" || k === "Opening date" || v >= r.Date),
        "Invalid date",
      );
  }
  if (t === "Company profile") {
    if (r.Units) r.Units = JSON.stringify(units(r.Units));
    const until = r["Closed through"] || "";
    check(
      until >= closed &&
        (!until ||
          (/^\d{4}-\d\d-\d\d$/.test(until) &&
            new Date(until).toISOString().startsWith(until) &&
            until <= todayIST())),
      "Closed through must be a valid date, cannot move backwards or into the future",
    );
  }
  if (t === "Items" && Number(r["Opening stock"])) {
    check(r.Kind !== "Service", "Services cannot carry stock");
    r.Date = r["Opening date"] = r["Opening date"] || old?.Date || todayIST();
    if (old?.Stock) r.Stock = old.Stock;
    else if (!old || !Number(old["Opening stock"])) valueStock(r, rows);
  }
  if (
    closed &&
    (financial.includes(t) ||
      t === "Inventory Adjustments" ||
      (r.Stock && !old?.Stock) ||
      (["Customers", "Vendors"].includes(t) &&
        r["Opening balance"] &&
        !old?.["Opening balance"]))
  )
    check(r.Date > closed, "Financial period is closed");
  if (t === "Journals")
    check(
      ![r.Debit, r.Credit].includes("Inventory"),
      "Use a stock adjustment for Inventory",
    );
  for (const k of ["Name", "SKU", "Number"])
    if (r[k])
      check(
        !rows.some((x) => x.Type === t && x.id !== r.id && x[k] === r[k]),
        "Duplicate " + k,
      );
  if (t === "Taxes")
    check(
      paise(r.Rate) <= 10000 &&
        !taxes(rows.filter((x) => x.id !== r.id)).some(
          (x) => x.Name === r.Name,
        ),
      "Choose a unique tax name and a rate up to 100%",
    );
  if (t === "Customers") {
    if (r["Opening balance"]) {
      if (paise(r["Opening balance"])) check(r.Date, "Enter opening date");
      else delete r["Opening balance"];
    }
    if (r["Tax preference"] === "Tax Exempt") r["Default tax"] = "Non-taxable";
    if (r.PAN) check(/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(r.PAN), "Check PAN format");
    if (r.GSTIN) {
      check(
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(r.GSTIN),
        "Check GSTIN format",
      );
      if (r.PAN) check(r.PAN === r.GSTIN.slice(2, 12), "PAN must match GSTIN");
    }
    if (r.Attachments) {
      const docs: Row[] = JSON.parse(r.Attachments);
      check(
        Array.isArray(docs) &&
          docs.length <= 10 &&
          docs.every(
            (d) =>
              typeof d.name === "string" &&
              /^data:(application\/pdf|image\/(png|jpeg));base64,[a-zA-Z0-9+/=]+$/.test(
                d.data,
              ),
          ),
        "Invalid customer documents",
      );
    }
  }
  if (t === "Customers" && r["Default tax"])
    check(
      taxes(rows).some((x) => x.Name === r["Default tax"]),
      "Invalid default tax",
    );
  if (r.File)
    check(/^data:[^,]*;base64,[a-zA-Z0-9+/=]+$/.test(r.File), "Invalid upload");
  if (r.Number)
    check(
      r.Number.length <= 64 && !/[\r\n]/.test(r.Number),
      "Invalid document number",
    );
  if (t === "Items") {
    if (!r.Unit) delete r.UQC;
    if (r.UQC) check(codes.includes(r.UQC), "Invalid UQC");
    if (r.Kind !== "Service" || r["HSN/SAC"])
      check(
        /^\d{4}(?:\d{2}){0,2}$/.test(r["HSN/SAC"] || ""),
        "Enter a 4, 6 or 8 digit HSN/SAC",
      );
    if (r.Cost) paise(r.Cost);
  }
  if (r.Rate) paise(r.Rate);
  if (r["Reorder level"]) paise(r["Reorder level"]);
  if (r["Opening stock"]) paise(r["Opening stock"]);
  if (r["Quantity change"])
    check(
      /^-?\d+(\.\d{1,2})?$/.test(r["Quantity change"]) &&
        Number(r["Quantity change"]) !== 0 &&
        rows.some(
          (x) =>
            x.Type === "Items" && x.Name === r.Item && x.Kind !== "Service",
        ),
      "Select a goods item and enter a non-zero quantity",
    );
  if (t === "Inventory Adjustments") {
    check(r.Date <= todayIST(), "Cannot adjust future stock");
    const data = inventory([
      ...postedRows(rows.filter((x) => x.id !== r.id)),
      r,
    ]);
    check(
      !data.movements.some(
        (x) => x[1] === r.Item && x[0] >= r.Date && Number(x[6]) < 0,
      ),
      "Adjustment exceeds available stock",
    );
  }
  if (r["Tax %"]) check(paise(r["Tax %"]) <= 10000, "Invalid tax rate");
  if (r.Reminders)
    check(["Off", "Weekly"].includes(r.Reminders), "Invalid reminder schedule");
  if (t === "Documents" && input.Dispatched) {
    const ref = rows.find(
      (x) => x.Type === "Invoices" && x.id === input.Dispatched,
    );
    check(!old && ref, "Unknown invoice");
    check(!closed || ref.Date > closed, "Invoice period is closed");
    requireCoverage(ref, rows);
    postedInvoice(ref, rows);
    const state = status(ref, rows);
    check(!state.reversal && !state.sent, "Invoice already sent or cancelled");
    check(
      ["Manual", "Email"].includes(input.Method),
      "Invalid delivery method",
    );
    r.Dispatched = ref.id;
    r.Method = input.Method;
    r.To = input.To || "";
  }
  if (t === "Credit Notes" && input.Reversal) {
    const ref = rows.find(
      (x) => x.Type === "Invoices" && x.id === input.Reversal,
    );
    check(ref, "Unknown invoice");
    Object.assign(r, reverseInvoice(ref, rows, r.Reason));
  }
  if (t === "Vendors") {
    check(
      treatment.includes(r["GST treatment"]) && states.includes(r.State),
      "Choose GST treatment and source of supply",
    );
    if (r["Opening balance"]) {
      paise(r["Opening balance"]);
      check(r.Date, "Enter the opening date");
    }
    if (r.GSTIN)
      check(
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(r.GSTIN),
        "Check GSTIN format",
      );
    if (r.PAN) check(/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(r.PAN), "Check PAN format");
    if (r.GSTIN && r.PAN)
      check(r.GSTIN.slice(2, 12) === r.PAN, "PAN must match GSTIN");
    if (r.IFSC)
      check(/^[A-Z]{4}0[A-Z0-9]{6}$/.test(r.IFSC), "Check IFSC format");
  }
  if (t === "Bills") {
    const v = rows.find((x) => x.Type === "Vendors" && x.Name === r.Vendor);
    check(v, "Select a saved vendor");
    check(
      states.includes(r.Source) && states.includes(r.Destination),
      "Select both supply states",
    );
    r.Supply = r.Source === r.Destination ? "Intra-state" : "Inter-state";
    check(
      terms.includes(r.Terms) &&
        (r.Terms === "Custom" || due(r.Date, r.Terms) === r["Due date"]),
      "Check payment terms",
    );
    check(
      modes.includes(r.Pricing) && discountModes.includes(r.DiscountMode),
      "Choose a pricing and discount method",
    );
    if (r.Withholding)
      check(r.Percent && paise(r.Percent) > 0, "Enter a withholding rate");
    r.Supplier = JSON.stringify(
      Object.fromEntries(
        [
          "Name",
          "GSTIN",
          "GST treatment",
          "Address",
          "Shipping address",
          "State",
        ].map((k) => [k, v[k] || ""]),
      ),
    );
    const lines: Row[] = JSON.parse(r.Lines);
    for (const l of lines) {
      const item = rows.find((x) => x.Type === "Items" && x.Name === l.Item);
      check(item, "Select a saved item");
      const tax = taxes(rows).find((x) => x.Name === l.Code);
      check(tax && paise(tax.Rate) === paise(l.Tax), "Select a valid GST rate");
      check(expenseAccounts.includes(l.Account), "Select a purchase account");
      check(
        !l.Customer ||
          rows.some((x) => x.Type === "Customers" && x.Name === l.Customer),
        "Choose a saved customer",
      );
      l.Unit = item.Unit || "";
      check(
        item.Kind === "Service" || item["HSN/SAC"],
        "Enter HSN in Items first for " + item.Name,
      );
      check(
        (l.HSN || "") === (item["HSN/SAC"] || ""),
        "HSN/SAC does not match for " + item.Name + ". Check again.",
      );
    }
    r.Lines = JSON.stringify(lines);
    if (r.Attachments) {
      const files: Row[] = JSON.parse(r.Attachments);
      check(
        Array.isArray(files) &&
          files.length <= 5 &&
          files.every(
            (f) =>
              typeof f.name === "string" &&
              /^data:(application\/pdf|image\/(png|jpeg));base64,[a-zA-Z0-9+/=]+$/.test(
                f.data,
              ),
          ),
        "Invalid attachment",
      );
    }
  }
  if (t === "Invoices") {
    const company = rows.find((x) => x.Type === "Company profile"),
      customer = rows.find(
        (x) => x.Type === "Customers" && x.Name === r.Customer,
      );
    if (ready(rows)) {
      check(customer && company, "Choose a saved customer");
      if (r.Terms && r.Terms !== "Custom")
        check(
          terms.includes(r.Terms) && due(r.Date, r.Terms) === r["Due date"],
          "Check payment terms",
        );
      if (r.Salesperson)
        check(
          rows.some(
            (x) => x.Type === "Salespersons" && x.Name === r.Salesperson,
          ),
          "Select a salesperson",
        );
      const expected = supplyFor(company, customer);
      check(
        !expected || r.Supply === expected,
        "Check the customer's place of supply",
      );
      const options = taxes(rows);
      const lines: Row[] = JSON.parse(r.Lines);
      for (const l of lines) {
        const item = rows.find((x) => x.Type === "Items" && x.Name === l.Item);
        check(item, "Choose a saved item");
        l.Unit = item.Unit || "";
        check(
          item.Kind === "Service" || item["HSN/SAC"],
          "Enter HSN in Items first for " + item.Name,
        );
        check(
          (l.HSN || "") === (item["HSN/SAC"] || ""),
          "HSN/SAC does not match for " + item.Name + ". Check again.",
        );
        const code = options.find((x) => x.Name === l.Code);
        if (l.Code)
          check(code && paise(code.Rate) === paise(l.Tax), "Check line tax");
        else
          check(
            options.some((x) => paise(x.Rate) === paise(l.Tax)) ||
              item["Tax %"] === l.Tax,
            "Unknown tax",
          );
        if (categoriesGST.includes(customer["Default tax"]))
          check(
            l.Code === customer["Default tax"] && !paise(l.Tax),
            "Customer tax treatment mismatch",
          );
      }
      r.Lines = JSON.stringify(lines);
    }
    if (company) r.Issuer = JSON.stringify(company);
    if (customer)
      r.Recipient = JSON.stringify(
        Object.fromEntries(
          [
            "Name",
            "Email",
            "Phone",
            "Address",
            "Shipping address",
            "State",
            "GSTIN",
            "GST treatment",
            "Place of supply",
            "Default tax",
            "Company name",
            "Payment terms",
            "Mobile code",
          ]
            .filter((k) => customer[k])
            .map((k) => [k, customer[k]]),
        ),
      );
  }
  if (r.Email)
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.Email), "Invalid email");
  if (r["Brand colour"])
    check(
      /^#[a-fA-F0-9]{6}$/.test(r["Brand colour"]),
      "Use a hex colour like #008560",
    );
  if (r.Frequency)
    check(
      ["Weekly", "Monthly", "Quarterly", "Yearly"].includes(r.Frequency),
      "Invalid frequency",
    );
  if (r.Category) check(categories.includes(r.Category), "Invalid category");
  if (t === debitType) return validateClaim(r, rows);
  if (t === "Vendor Credits") checkLink(r, rows);
  if (t === "Credit Notes" || t === "Vendor Credits") credit(r, rows);
  if (r.Lines) {
    check(
      ["Intra-state", "Inter-state"].includes(r.Supply),
      "Select place of supply",
    );
    check(
      JSON.parse(r.Lines).every(
        (l: Row) =>
          typeof l.Item === "string" &&
          l.Item.trim() &&
          typeof l.Rate === "string" &&
          typeof l.Quantity === "string" &&
          typeof l.Tax === "string",
      ),
      "Enter item details",
    );
    const { gross } = invoiceTotal(JSON.parse(r.Lines), r);
    check(gross > 0, "Total must be positive");
    r.Amount = String(gross / 100);
  }
  if (r.Amount) check(paise(r.Amount) > 0, "Invalid amount");
  if (t === "Recurring Invoices") r.Run = old?.Run || "0";
  for (const k of ["Invoice", "Bill"])
    if (r[k]) {
      const sale = k === "Invoice",
        party = sale ? "Customer" : "Vendor";
      const ref = rows.find(
        (x) => x.Type === k + "s" && x.Number === r[k] && x[party] === r[party],
      );
      check(ref, "Invalid reference");
      check(
        r.Date >= ref.Date,
        "Allocation date cannot be before the original document",
      );
      check(
        !rows.some((x) => x.Reversal === ref.id && x.Disposition),
        "Document is cancelled",
      );
      const remaining = Math.min(
        outstanding(ref, rows),
        outstanding(
          ref,
          rows.filter((x) => x.Date <= r.Date),
        ),
      );
      check(paise(r.Amount) <= remaining, "Amount exceeds outstanding balance");
    }
  if (t.startsWith("Payments") && !r.Invoice && !r.Bill) {
    const sale = t === "Payments Received";
    check(
      rows.some(
        (x) =>
          x.Type === (sale ? "Customers" : "Vendors") &&
          x.Name === r[sale ? "Customer" : "Vendor"],
      ),
      "Choose a saved party for the advance",
    );
    r.Advance = "yes";
  }
  if (
    [
      "Bills",
      "Vendor Credits",
      "Credit Notes",
      "Inventory Adjustments",
    ].includes(t)
  )
    valueStock(r, rows);
  if (t === "Vendor Credits" && r.Treatment !== "Price adjustment") {
    const names = new Set(JSON.parse(r.Lines).map((l: Row) => l.Item));
    check(
      !inventory([...postedRows(rows), r], "9999-12-31").movements.some(
        (x) => names.has(x[1]) && x[0] >= r.Date && Number(x[6]) < 0,
      ),
      "Return exceeds available stock",
    );
  }
  entries(r);
  return r;
}

// Revalidate a clean invoice against current masters. Never mutate a posted document.
export function reviseDraft(input: Row, rows: Row[], role: string, id: string) {
  const old = rows.find((r) => r.id === input.id);
  check(
    old && canRevise(old, rows) && old.version === input.version,
    "Invoice changed or locked. Reopen it to review.",
  );
  check(!rows.some((x) => x.id === id), "Duplicate revision");
  const r = validate(
    { ...input, id },
    rows.filter((x) => x.id !== old.id),
    role,
  );
  r.Replaces = old.id;
  r.Revision = String(Number(old.Revision || 1) + 1);
  r.created = old.created || r.created;
  return r;
}
