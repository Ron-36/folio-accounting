import assert from "node:assert/strict";
const base =
  "http://127.0.0.1:8787/v1/projects/demo-folio/databases/(default)/documents/companies";
assert.match(process.argv[2] || "", /^[a-f0-9]{8}$/);
async function read(path) {
  let result = await fetch(base + path + "?pageSize=100", {
    headers: { Authorization: "Bearer owner" },
  });
  assert.equal(result.status, 200);
  return (await result.json()).documents || [];
}
let total = 0;
for (const c of await read("")) {
  const name = c.fields.name.stringValue;
  if (!name.startsWith("Company " + process.argv[2] + "-")) continue;
  const root = "/" + c.name.split("/").pop();
  const journal = await read(root + "/journal"),
    records = await read(root + "/records"),
    audit = await read(root + "/audit");
  assert.equal(journal.length, 9);
  const balances = {};
  for (const entry of journal) {
    let net = 0;
    for (const line of entry.fields.lines.arrayValue.values) {
      const f = line.mapValue.fields,
        account = f.account.stringValue,
        value = Number(f.value.integerValue);
      net += value;
      balances[account] = (balances[account] || 0) + value;
    }
    assert.equal(net, 0);
  }
  assert.equal(balances.Receivables, 25400);
  assert.equal(balances.Payables, -50000);
  assert.equal(balances.Bank, -10800);
  assert.equal(balances.Inventory, 55000);
  assert.equal(balances.COGS, 35000);
  assert.equal(balances.Expenses, 10000);
  assert.equal(
    records.filter((x) => x.fields.Disposition?.stringValue === "Deleted")
      .length,
    1,
  );
  assert(audit.some((x) => x.fields.action.stringValue === "Deleted Items"));
  assert(!records.some((x) => x.fields.Name?.stringValue === "Temporary"));
  console.log(
    name,
    journal.length,
    "balanced postings",
    audit.length,
    "audit events, receivables 254, payables 500, bank -108",
  );
  total++;
}
assert.equal(total, 5);
