import { Row, forms, categories } from "./model";
import { taxes, terms, due, categoriesGST, supplyFor, ready } from "./india";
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
        v.length <= (k === "File" ? 880000 : k === "Lines" ? 80000 : 2000),
      "Invalid " + k,
    );
    check(k !== raw || v.trim(), "Required field " + k);
    if (v) r[k] = v.trim();
    if (v && /date/i.test(k))
      check(
        /^\d{4}-\d\d-\d\d$/.test(v) &&
          new Date(v).toISOString().startsWith(v) &&
          (k === "Date" || v >= r.Date),
        "Invalid date",
      );
  }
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
  if (r.Rate) paise(r.Rate);
  if (r["Tax %"]) check(paise(r["Tax %"]) <= 10000, "Invalid tax rate");
  if (r.Reminders)
    check(["Off", "Weekly"].includes(r.Reminders), "Invalid reminder schedule");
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
        l.HSN = item["HSN/SAC"] || "";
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
    if (customer) r.Recipient = JSON.stringify(customer);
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
      const remaining = sale
        ? outstanding(ref, rows)
        : paise(ref.Amount) -
          rows
            .filter((x) => x.Bill === ref.Number && x.Vendor === ref.Vendor)
            .reduce((n, x) => n + paise(x.Amount), 0);
      check(paise(r.Amount) <= remaining, "Amount exceeds outstanding balance");
    }
  entries(r);
  return r;
}
