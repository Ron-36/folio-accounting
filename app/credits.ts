import { movements } from "./valuation";
import { check, invoiceTotal, paise, billPart, tax } from "./books";
import type { Row } from "./model";

// Reprice the remaining source after each return. Differences telescope, including
// inclusive GST, split tax, document rounding and withholding on the final unit.
export function credit(r: Row, rows: Row[]) {
  const purchase = r.Type === "Vendor Credits",
    key = purchase ? "Bill" : "Invoice",
    party = purchase ? "Vendor" : "Customer";
  const ref = rows.find(
    (x) => x.Type === key + "s" && x.Number === r[key] && x[party] === r[party],
  );
  check(ref, "Select the original " + key);
  check(r.Date >= ref.Date, "Credit predates original document");
  check(
    r.Supply === (ref.Supply || "Intra-state"),
    "Use the original place of supply",
  );
  for (const k of [
    "Supplier",
    "Issuer",
    "Recipient",
    "Source",
    "Destination",
    "Pricing",
    "DiscountMode",
    "Discount",
    "Reverse",
    "Withholding",
    "Percent",
    "Adjustment",
    "Round",
  ])
    if (ref[k]) r[k] = ref[k];
  const original: Row[] = JSON.parse(ref.Lines),
    remaining = original.map((l) => paise(l.Quantity));
  const prior = rows.filter(
    (x) => x.Type === r.Type && x[key] === r[key] && x[party] === r[party],
  );
  const price = r.Treatment === "Price adjustment";
  check(
    !r.Treatment || price || r.Treatment === "Return",
    "Select a credit treatment",
  );
  check(!price || !r.Reversal, "Void must reverse stock");
  const used = original.map(() => 0);
  const match = (l: Row, isPrice: boolean) => {
    const indices = original
      .map((_, i) => i)
      .filter((i) => {
        const x = original[i];
        return (
          (l.SourceLine === undefined || String(i) === l.SourceLine) &&
          x.Item === l.Item &&
          paise(x.Tax) === paise(l.Tax) &&
          (isPrice || paise(x.Rate) === paise(l.Rate)) &&
          (!l.HSN || l.HSN === x.HSN) &&
          (!l.Code || l.Code === x.Code)
        );
      });
    check(
      indices.length === 1,
      "Select the original line and keep its item, rate and GST",
    );
    const i = indices[0],
      qty = paise(l.Quantity);
    check(
      qty > 0 && qty <= remaining[i],
      "Return exceeds remaining original quantity",
    );
    if (isPrice) {
      check(
        remaining[i] === paise(original[i].Quantity),
        "Cannot combine a price adjustment and a return on the same line",
      );
      used[i] += paise(l.Rate);
      check(
        used[i] <= paise(original[i].Rate),
        "Adjustment exceeds original rate",
      );
    } else {
      check(!used[i], "Cannot return a price-adjusted line");
      remaining[i] -= qty;
    }
    return i;
  };
  for (const x of prior) {
    check(x.Date <= r.Date, "Credit predates an existing credit");
    for (const l of JSON.parse(x.Lines))
      match(l, x.Treatment === "Price adjustment");
  }
  const line = (i: number, q: number) => ({
    ...original[i],
    Quantity: String(q / 100),
  });
  const total = () => {
    const active = original
      .map((_, i) => line(i, remaining[i]))
      .filter((l) => +l.Quantity);
    return active.length
      ? invoiceTotal(active, ref)
      : {
          base: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          gross: 0,
          withheld: 0,
          adjustment: 0,
          rounding: 0,
        };
  };
  const before = total();
  const parts = [];
  const lines: Row[] = JSON.parse(r.Lines);
  check(
    Array.isArray(lines) && lines.length > 0 && lines.length <= 100,
    "Add 1–100 items",
  );
  for (const [index, l] of lines.entries()) {
    if (r.Reversal) l.SourceLine = String(index);
    const i = match(l, price);
    const clean: Row = {
      ...original[i],
      Quantity: l.Quantity,
      Rate: l.Rate,
      SourceLine: String(i),
    };
    const movement = movements(ref).find((m) => m.index === i);
    if (!purchase && movement && !price) {
      const cost = (qty: number) =>
        (BigInt(-movement.value) * BigInt(qty) +
          BigInt(Math.floor(-movement.qty / 2))) /
        BigInt(-movement.qty);
      clean.ReturnCost = String(
        cost(remaining[i] + paise(l.Quantity)) - cost(remaining[i]),
      );
    }
    lines[index] = clean;
    const part = (qty: number) =>
      !qty
        ? { base: 0, cgst: 0, sgst: 0, igst: 0 }
        : purchase
          ? billPart(line(i, qty), ref)
          : tax([line(i, qty)], ref.Supply);
    const a = part(remaining[i] + paise(l.Quantity)),
      b = part(remaining[i]);
    parts.push({
      base: a.base - b.base,
      cgst: a.cgst - b.cgst,
      sgst: a.sgst - b.sgst,
      igst: a.igst - b.igst,
    });
  }
  r.Lines = JSON.stringify(lines);
  if (price) {
    check(
      !ref.Withholding && !ref.Adjustment && ref.Round !== "yes",
      "Price adjustment requires a simple document",
    );
    return;
  }
  const after = total();
  const amounts = Object.fromEntries(
    (Object.keys(after) as (keyof typeof after)[]).map((k) => [
      k,
      before[k] - after[k],
    ]),
  );
  r.CreditTotals = JSON.stringify(amounts);
  r.CreditParts = JSON.stringify(parts);
}
