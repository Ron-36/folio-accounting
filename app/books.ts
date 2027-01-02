import { movements } from "./valuation";
import type { Row } from "./model";
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
export function paise(s: string) {
  check(
    /^\d{1,10}(\.\d{1,2})?$/.test(s),
    "Enter a positive number with up to two decimal places",
  );
  return Math.round(Number(s) * 100);
}
const round = (a: number, b: number, div: number) =>
  Number((BigInt(a) * BigInt(b) + BigInt(Math.floor(div / 2))) / BigInt(div));
export function tax(lines: Row[], supply = "Intra-state") {
  check(
    Array.isArray(lines) && lines.length > 0 && lines.length <= 100,
    "Add 1–100 items",
  );
  const parts = lines.map((l) => {
    const qty = paise(l.Quantity),
      rate = paise(l.Rate),
      pct = paise(l.Tax || "0");
    check(qty > 0 && pct <= 10000, "Invalid item, quantity or GST rate");
    const base = round(qty, rate, 100);
    check(base <= 1e12, "Item amount too high");
    const interstate = supply === "Inter-state",
      half = interstate ? 0 : round(base, pct, 20000);
    return {
      base,
      cgst: half,
      sgst: half,
      igst: interstate ? round(base, pct, 10000) : 0,
    };
  });
  const sum = (k: keyof (typeof parts)[number]) =>
    parts.reduce((n, p) => n + p[k], 0);
  const base = sum("base"),
    cgst = sum("cgst"),
    sgst = sum("sgst"),
    igst = sum("igst");
  return { base, cgst, sgst, igst, gross: base + cgst + sgst + igst };
}
export function billPart(l: Row, r: Row) {
  const amount = round(paise(l.Quantity), paise(l.Rate), 100);
  const discount = paise(
      (r.DiscountMode === "Line discount" ? l.Discount : r.Discount) || "0",
    ),
    pct = paise(l.Tax || "0");
  check(
    discount <= 10000 &&
      pct <= 10000 &&
      paise(l.Quantity) > 0 &&
      amount <= 1e12,
    "Check discount, GST and quantity",
  );
  const off = round(amount, discount, 10000),
    net = amount - off;
  const inclusive = r.Pricing === "Tax inclusive";
  const base = inclusive ? round(net, 10000, 10000 + pct) : net;
  const inter = r.Supply === "Inter-state";
  const gst = inclusive
    ? net - base
    : inter
      ? round(base, pct, 10000)
      : 2 * round(base, pct, 20000);
  return {
    amount,
    off,
    base,
    cgst: inter ? 0 : Math.floor(gst / 2),
    sgst: inter ? 0 : Math.ceil(gst / 2),
    igst: inter ? gst : 0,
  };
}
export function billTax(lines: Row[], r: Row) {
  check(lines.length > 0 && lines.length <= 100, "Add 1–100 items");
  const parts = lines.map((l) => billPart(l, r));
  const sum = (k: keyof (typeof parts)[number]) =>
    parts.reduce((n, l) => n + l[k], 0);
  const base = sum("base"),
    cgst = sum("cgst"),
    sgst = sum("sgst"),
    igst = sum("igst");
  return {
    base,
    cgst,
    sgst,
    igst,
    gross: base + (r.Reverse === "yes" ? 0 : cgst + sgst + igst),
    subtotal: sum("amount"),
    discount: sum("off"),
  };
}
export function invoiceTotal(lines: Row[], r: Row) {
  if (r.CreditTotals)
    return JSON.parse(r.CreditTotals) as ReturnType<typeof tax> & {
      withheld: number;
      adjustment: number;
      rounding: number;
    };
  const t =
    r.Type === "Bills" || (r.Type === "Vendor Credits" && r.Pricing)
      ? billTax(lines, r)
      : tax(lines, r.Supply);
  const pct = paise(r.Percent || "0");
  check(
    pct <= 10000 && (!r.Withholding || ["TDS", "TCS"].includes(r.Withholding)),
    "Invalid TDS/TCS",
  );
  const withheld = r.Withholding
    ? round(t.base, pct, 10000) * (r.Withholding === "TDS" ? -1 : 1)
    : 0;
  const adjustment =
    paise((r.Adjustment || "0").replace(/^-/, "")) *
    (r.Adjustment?.startsWith("-") ? -1 : 1);
  const before = t.gross + withheld + adjustment;
  const rounding =
    r.Round === "yes" ? Math.round(before / 100) * 100 - before : 0;
  return { ...t, withheld, adjustment, rounding, gross: before + rounding };
}
export const accounts = [
  "Bank",
  "Receivables",
  "Input CGST",
  "Input SGST",
  "Input IGST",
  "Payables",
  "Output CGST",
  "Output SGST",
  "Output IGST",
  "Capital",
  "Sales",
  "Purchases",
  "Expenses",
  "TDS receivable",
  "TCS payable",
  "TDS payable",
  "TCS receivable",
  "RCM payable",
  "Inventory",
  "COGS",
  "Customer advances",
  "Vendor advances",
];
export const financial = [
  "Invoices",
  "Bills",
  "Payments Received",
  "Payments Made",
  "Expenses",
  "Credit Notes",
  "Vendor Credits",
  "Journals",
];
export function entries(r: Row) {
  const t = r.Type;
  if (
    ["Customers", "Vendors"].includes(t) &&
    r["Opening balance"] &&
    paise(r["Opening balance"])
  )
    return (
      t === "Customers" ? ["Receivables", "Capital"] : ["Capital", "Payables"]
    ).map((account, i) => ({
      account,
      value: paise(r["Opening balance"]) * (i ? -1 : 1),
      date: r.Date,
      ref: r.Name + " opening balance",
      id: r.id,
    }));
  const stock = movements(r).flatMap(
    (m) =>
      [
        ["Inventory", m.value],
        [m.offset, -m.value],
      ] as [string, number][],
  );
  if (!financial.includes(t))
    return stock
      .filter((x) => x[1])
      .map(([account, value]) => ({
        account,
        value,
        date: r.Date,
        ref: r.Name || r.Reason,
        id: r.id,
      }));
  const amount = paise(r.Amount);
  check(amount > 0, "Amount must be greater than zero");
  let pairs: [string, number][] = [];
  if (r.Lines) {
    const { base, cgst, sgst, igst, gross, withheld, adjustment, rounding } =
      invoiceTotal(JSON.parse(r.Lines), r);
    check(gross === amount, "Total mismatch");
    const sale = ["Invoices", "Credit Notes"].includes(t),
      prefix = sale ? "Output " : "Input ",
      sign = (sale ? 1 : -1) * (t.includes("Credit") ? -1 : 1);
    pairs = [
      [sale ? "Receivables" : "Payables", gross * sign],
      [sale ? "Sales" : "Purchases", -(base + adjustment + rounding) * sign],
      [prefix + "CGST", -cgst * sign],
      [prefix + "SGST", -sgst * sign],
      [prefix + "IGST", -igst * sign],
    ];
    if (!sale) {
      const cost =
        (JSON.parse(r.Lines) as Row[]).reduce(
          (sum, l, i) =>
            sum + (l.Account === "Expenses" ? linePart(l, r, i).base : 0),
          0,
        ) * -sign;
      pairs[1][1] -= cost;
      pairs.push(["Expenses", cost]);
      if (r.Reverse === "yes")
        pairs.push(["RCM payable", sign * (cgst + sgst + igst)]);
      if (withheld)
        pairs.push([
          withheld < 0 ? "TDS payable" : "TCS receivable",
          -sign * withheld,
        ]);
    } else if (withheld)
      pairs.push([
        withheld < 0 ? "TDS receivable" : "TCS payable",
        -withheld * sign,
      ]);
  } else {
    const [dr, cr] =
      t === "Payments Received"
        ? ["Bank", r.Advance ? "Customer advances" : "Receivables"]
        : t === "Payments Made"
          ? [r.Advance ? "Vendor advances" : "Payables", "Bank"]
          : t === "Expenses"
            ? ["Expenses", "Bank"]
            : [r.Debit, r.Credit];
    check(
      accounts.includes(dr) && accounts.includes(cr) && dr !== cr,
      "Choose different ledger accounts",
    );
    pairs = [
      [dr, amount],
      [cr, -amount],
    ];
  }
  pairs.push(...stock);
  check(pairs.reduce((s, p) => s + p[1], 0) === 0, "Journal is out of balance");
  return pairs
    .filter((p) => p[1])
    .map(([account, value]) => ({
      account,
      value,
      date: r.Date,
      ref: r.Number || r.Reference || r.Type,
      id: r.id,
    }));
}
export function balances(rows: Row[]) {
  const b: Record<string, number> = Object.fromEntries(
    accounts.map((k) => [k, 0]),
  );
  for (const e of rows.flatMap(entries)) {
    b[e.account] += e.value;
    check(Number.isSafeInteger(b[e.account]), "Ledger limit exceeded");
  }
  const sum = (start: number, end: number) =>
    accounts.slice(start, end).reduce((s, k) => s + b[k], 0);
  return {
    b,
    assets:
      b.Inventory +
      b["Vendor advances"] +
      sum(0, 5) +
      b["TDS receivable"] +
      b["TCS receivable"],
    liabilities:
      -b["Customer advances"] -
      sum(5, 9) -
      b["TCS payable"] -
      b["TDS payable"] -
      b["RCM payable"],
    capital: -b.Capital,
    profit: 0 - b.COGS - sum(10, 13),
  };
}
export function nextRun(start: string, frequency: string, index: number) {
  const d = new Date(start + "T00:00:00Z"),
    day = d.getUTCDate();
  if (frequency === "Weekly") d.setUTCDate(day + 7 * index);
  else {
    d.setUTCDate(1);
    d.setUTCMonth(
      d.getUTCMonth() +
        index *
          (frequency === "Monthly" ? 1 : frequency === "Quarterly" ? 3 : 12),
    );
    const end = new Date(+d);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    d.setUTCDate(Math.min(day, end.getUTCDate()));
  }
  return d.toISOString().slice(0, 10);
}
export function occurrence(r: Row, today: string): Row | null {
  const index = Number(r.Run || 0),
    DateStr = nextRun(r.Date, r.Frequency, index);
  if (DateStr > today || (r["End date"] && DateStr > r["End date"]))
    return null;
  const out: Row = {
    ...r,
    Type: "Invoices",
    Number: r.Number + "-" + (index + 1),
    Date: DateStr,
    id: r.id + "-" + (index + 1),
    "Due date": new Date(
      Date.parse(DateStr) + Date.parse(r["Due date"]) - Date.parse(r.Date),
    )
      .toISOString()
      .slice(0, 10),
  };
  for (const k of ["Run", "Frequency", "End date", "created", "version"])
    delete out[k];
  return out;
}
export function outstanding(r: Row, rows: Row[]) {
  return (
    paise(r.Amount) -
    rows
      .filter((x) =>
        r.Type === "Bills"
          ? ["Payments Made", "Vendor Credits"].includes(x.Type) &&
            x.Bill === r.Number &&
            x.Vendor === r.Vendor
          : ["Payments Received", "Credit Notes"].includes(x.Type) &&
            x.Invoice === r.Number &&
            x.Customer === r.Customer,
      )
      .reduce((s, x) => s + paise(x.Amount), 0)
  );
}

export function linePart(
  l: Row,
  r: Row,
  i: number,
): Pick<ReturnType<typeof tax>, "base" | "cgst" | "sgst" | "igst"> {
  if (r.CreditParts) return JSON.parse(r.CreditParts)[i];
  return r.Type === "Bills" || r.Type === "Vendor Credits"
    ? billPart(l, r)
    : tax([l], r.Supply);
}
