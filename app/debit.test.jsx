import { validate } from "./policy";
import { entries, outstanding } from "./books";
import { inventory } from "./operations";
import { postedRows } from "./posting";
import { nextDebit, debitType, linkedCredit } from "./debit";
import { valueStock } from "./valuation";
const line = {
  Item: "Steel",
  Quantity: "2",
  Rate: "100",
  Tax: "18",
  Account: "Purchases",
  SourceLine: "0",
};
const item = { Type: "Items", Name: "Steel", Kind: "Goods" };
const bill = {
  id: "bill",
  Type: "Bills",
  Vendor: "Metal",
  Number: "B1",
  Date: "2026-04-01",
  Amount: "236",
  Supply: "Intra-state",
  Pricing: "Tax exclusive",
  Lines: JSON.stringify([line]),
};
valueStock(bill, [item]);
const rows = [bill, item];
const note = {
  id: "dn",
  Type: debitType,
  Number: "DN/26-27/1",
  Vendor: "Metal",
  Bill: "B1",
  Date: bill.Date,
  Reason: "Damaged",
  Treatment: "Return",
  Supply: bill.Supply,
  Lines: JSON.stringify([{ ...line, Quantity: "1" }]),
};
const save = (r, data = rows) => validate(r, data, "Owner");
const supplier = (n) => ({
  ...n,
  Type: "Vendor Credits",
  Number: "CN1",
  id: "credit",
  DebitNote: n.id,
});
test("buyer claim has no posting until a single matching supplier credit", () => {
  const claim = save(note),
    pending = [...rows, claim];
  expect(claim.Claim).toBe("118");
  expect(entries(claim)).toEqual([]);
  expect(postedRows(pending)).toEqual(rows);
  expect(outstanding(bill, pending)).toBe(23600);
  expect(() => save({ ...note, id: "dn2", Number: "DN2" }, pending)).toThrow(
    /pending/,
  );
  expect(() => save({ ...supplier(claim), DebitNote: "" }, pending)).toThrow(
    /pending/,
  );
  expect(() =>
    save({ ...supplier(claim), Lines: bill.Lines }, pending),
  ).toThrow(/match/);
  const cn = save(supplier(claim), pending),
    all = [...pending, cn];
  expect(linkedCredit(claim, all)).toEqual(cn);
  expect(outstanding(bill, all)).toBe(11800);
  expect(inventory(all, "2026-04-02").items[0][3]).toBe(1);
  expect(entries(cn).find((x) => x.account === "Input CGST").value).toBe(-900);
  expect(() =>
    save({ ...supplier(claim), Number: "CN2", id: "credit2" }, all),
  ).toThrow();
  expect(() => validate(claim, all, "Owner", true)).toThrow(/locked/);
});
test("overcharge adjusts amount without returning goods", () => {
  const n = save({
    ...note,
    Treatment: "Price adjustment",
    Lines: JSON.stringify([{ ...line, Rate: "10" }]),
  });
  const cn = save(supplier(n), [...rows, n]);
  expect(cn.Amount).toBe("23.6");
  expect(inventory([...rows, n, cn], "2026-04-02").items[0][3]).toBe(2);
});
test("claim limits, permissions and numbering", () => {
  expect(() => save({ ...note, Vendor: "Wrong" })).toThrow();
  expect(() =>
    save({ ...note, Lines: JSON.stringify([{ ...line, Quantity: "3" }]) }),
  ).toThrow();
  expect(() => validate(note, rows, "Viewer")).toThrow();
  expect(nextDebit("2027-03-31", [note])).toBe("DN/26-27/2");
  expect(nextDebit("2027-04-01", [note])).toBe("DN/27-28/1");
});
