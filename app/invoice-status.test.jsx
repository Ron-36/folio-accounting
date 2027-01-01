import { render } from "@testing-library/react";
import { InvoiceList, InvoiceView } from "./invoice-list";
import { todayIST } from "./delivery";
const invoice = {
  Type: "Invoices",
  id: "inv",
  Number: "INV-1",
  Customer: "A",
  Date: "2025-01-01",
  "Due date": "2025-01-02",
  Amount: "10000",
  Lines: JSON.stringify([
    { Item: "Cloth", Quantity: "1", Tax: "0", Rate: "10000", HSN: "5208" },
  ]),
};
const payment = {
  Type: "Payments Received",
  Customer: "A",
  Invoice: "INV-1",
  Amount: "6000",
};
const sent = { SentAt: "1735747200000" };
const reversal = {
  Type: "Credit Notes",
  Reversal: "inv",
  created: "1735747200000",
};
test.each([
  ["Draft", {}, [], true],
  ["Overdue by", sent, [], false],
  ["Due today", { ...sent, "Due date": todayIST() }, [payment], false],
  ["Due in", { ...sent, "Due date": "2099-01-01" }, [payment], false],
  ["Overdue by", {}, [payment], false],
  ["Paid", {}, [{ ...payment, Amount: "10000" }], false],
  ["Void", sent, [{ ...reversal, Disposition: "Void" }], false],
  ["Deleted", {}, [{ ...reversal, Disposition: "Deleted" }], false],
])(
  "%s shows matching status and draft-only warnings",
  (label, changes, entries, draft) => {
    const r = { ...invoice, ...changes };
    const rows = [
      r,
      { Type: "Items", Name: "Cloth", Kind: "Goods", "HSN/SAC": "5208" },
      ...entries,
    ];
    const { container } = render(
      <>
        <InvoiceList rows={rows} items={[r]} />
        <InvoiceView rows={rows} r={r} canWrite />
      </>,
    );
    for (const selector of [".invoiceRow", ".invoiceView"]) {
      const el = container.querySelector(selector);
      expect(el.querySelector(".deliveryBadge").textContent).toContain(label);
      expect(!!el.querySelector(".billBlock,.billGate")).toBe(draft);
      if (entries.includes(payment))
        expect(el.textContent).toContain("Partially paid · ₹4,000 pending");
      else if (label === "Overdue by")
        expect(el.textContent).toContain("₹10,000 pending");
      else expect(el.textContent).not.toContain("pending");
    }
  },
);
