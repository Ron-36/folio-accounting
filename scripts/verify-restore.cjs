// Offline only. Compare independent, normalized snapshots of one trusted tenant.
const assert = require("node:assert/strict");
const { entries, balances } = require("../functions/lib/app/books.js");
const { postedRows } = require("../functions/lib/app/posting.js");
const { currentRecords } = require("../functions/lib/app/coverage.js");
const { inventory } = require("../functions/lib/app/operations.js");
const { movements } = require("../functions/lib/app/valuation.js");
function verify(before, after) {
  assert(
    before.company.owner &&
      before.members[before.company.owner]?.role === "Owner",
    "Owner missing",
  );
  for (const key of ["company", "records", "members", "audit", "journal"])
    assert.deepEqual(after[key], before[key], key + " differs from backup");
  assert(after.audit[after.records._revision?.token], "Missing revision audit");
  const rows = postedRows(
    currentRecords(
      Object.entries(after.records).map(([id, row]) => ({ ...row, id })),
    ),
  );
  const expected = Object.fromEntries(
    rows
      .filter((r) => entries(r).length)
      .map((r) => [r.id, { Type: r.Type, Date: r.Date, lines: entries(r) }]),
  );
  assert.deepEqual(
    after.journal,
    expected,
    "Journal differs from posted records",
  );
  const b = balances(rows);
  assert.equal(b.assets, b.capital + b.liabilities + b.profit);
  const stock = rows.flatMap(movements);
  for (const [name, , , qty] of inventory(rows, "9999-12-31").items) {
    assert.equal(
      stock.filter((x) => x.item === name).reduce((n, m) => n + m.qty, 0),
      Math.round(qty * 100),
      "Stock mismatch",
    );
  }
  assert.equal(
    stock.reduce((n, m) => n + m.value, 0),
    b.b.Inventory,
  );
}
module.exports = verify;
if (require.main === module) {
  const read = (path) =>
    JSON.parse(require("node:fs").readFileSync(path, "utf8"));
  verify(read(process.argv[2]), read(process.argv[3]));
  console.log("Backup and restore agree with posted books");
}
