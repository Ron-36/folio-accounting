# Folio posting and recovery

## Choose an isolated environment

- Local preview works without Firebase or billing. Use /register and /demo for disposable data. Browser storage is editable.
- Spark demo uses a separate development project, NEXT_PUBLIC_SPARK_DEMO=1 and firestore.demo.rules. It is labelled in the workspace. Use only synthetic data and trusted testers. Direct financial writes rely on client checks and can be forged. Keep this project separate from trusted books. The demo rules are never the default. The local rules test loads them only after the protected tests finish.
- Trusted Firebase mode uses NEXT_PUBLIC_FIREBASE_CONFIG with NEXT_PUBLIC_SPARK_DEMO unset. firestore.rules denies all direct tenant writes, including owner writes. The authenticated booksWrite callable is the only active Functions entry point. functions/src/index.ts remains archived for historical tests. Never deploy its handlers alongside this code. Never point a trusted build at demo rules or treat a frontend switch as access control.

No cloud deployment is needed to test. Run both npm installs per README, then npm run test:rules. For a trusted browser session run these in separate terminals after the tests stop.

```sh
npm --prefix functions run build
npx firebase emulators:start --project demo-folio --only auth,firestore,functions
```

```sh
NEXT_PUBLIC_FIREBASE_CONFIG='{"projectId":"demo-folio","apiKey":"demo-key","appId":"demo","authDomain":"demo-folio.firebaseapp.com"}' npm run dev
BASE_URL=http://127.0.0.1:3000 node scripts/invoice-flow.mjs
```

On systems without Unix sockets, use firebase emulators:exec for auth,firestore with project demo-folio and run node scripts/local-callable.cjs within its environment. This loopback adapter mounts the callable on port 5001 with token validation. It is for tests only.

Cloud Functions deployment requires a billing-enabled Firebase project. Obtain separate approval for billing, deployment, provider setup and any real-data work. In a fresh staging project, build the functions, pair the protected rules with booksWrite, verify isolation and only then switch the client. Do not relax rules to restore access. If staging fails, freeze writes and retain the verified prior books. No provider payments, scheduled mail or checkout are enabled. Staff still send invoices manually.

## Posting controls

The transaction reads role, company and records, checks the revision, validates source documents, derives journals and writes an audit and revision marker atomically. Concurrent changes require refresh. It reads the whole tenant, so limit use to small workspaces until indexed reads, payload limits, rate limiting, App Check, monitoring and load tests are in place. Invoice drafts become posted records on first dispatch. Revisions retain creation month. Trial is 14 days with five seats and 100 invoices per UTC creation month. Free permits one seat and five invoices. A server-managed paidUntil can enable ten seats and 1,000 invoices. Downgrades block additions and preserve existing access. Review excess memberships manually.

- Link payments to the matching party and document on or after its date. Existing later allocations reserve their amounts. Leaving the reference blank posts a distinct advance against Bank. Customer advances are liabilities and vendor advances are assets. They remain unapplied. There is no automatic later allocation.
- For returns select the original document, remove unaffected lines and edit quantity. Original GST, supply, discounts and expense allocations apply. Partial returns reverse the difference between the remaining source before and after the return. This assigns residual rounding and fixed adjustments to the last return. Payments and credits cannot exceed the outstanding amount. Use a price adjustment for a per-unit reduction without stock movement. It is limited to simple documents without withholding, rounding or adjustments. Mixing returns and price adjustments on one line is blocked.
- Goods billed to Purchases debit Inventory at net discounted line cost excluding GST. Expenses lines are consumed immediately. Services never move stock. Fixed document adjustments and rounding stay in Purchases. Issues use perpetual moving average rounded to paise, with the final issue clearing the residual. Sales returns restore original COGS. Vendor returns remove current average cost and post the difference from original cost to Purchases. Vendor price adjustments affect Purchases or Expenses only. Review material variances at close.
- Enter opening units, cost and opening date in Items. Opening value offsets Capital. Positive adjustments use average cost or saved cost at zero stock. Losses credit Inventory against Expenses. Existing bill coverage remains required for dispatch. Confirm the actual vendor date when using the shortage shortcut. Post in date order per item. Later valued movements block backdating. Same-day issues use posting order.
- Before closing, reconcile stock quantities and Inventory, open documents, advances, bank, GST, withholding, trial balance and audit. Resolve drafts first. The owner sets Closed through in Company profile. This inclusive lock only advances. It covers posting dates, invoice dispatch and new opening entries. Use open-period corrections. No in-app reopening.
- GST exports are working papers. Check source snapshots, supplier registrations, place of supply, HSN, credit classifications, exemptions, reverse charge, eligibility against GSTR-2B, document adjustments and rounding with a CA. GSTR-1 document values exclude withholding. The ledger comparison does not determine ITC eligibility. No statutory filing or signoff is included.

## Migration and recovery

Existing journals, browser storage and historical samples are never rewritten. Legacy purchases remain expenses. Historical estimated stock can use current master cost and is outside the ledger. Do not mix legacy units and valued units for production. Start a fresh sample workspace to exercise the new path.

For a migration, freeze the old tenant, independently verify every source, audit and balance, and preserve a read-only archive. Quarantine invalid or missing journals and duplicate references. Rehearse in an isolated new tenant by replaying verified documents chronologically through trusted validation, including dispatch, credits and settlements. Import opening stock once at verified cost. Avoid double counting assets previously expensed. Reconcile prior and new balances with a documented conversion bridge approved by the accountant. Opening-only migration cannot satisfy the purchase-bill dispatch gate. No automated legacy conversion is provided.

Before any real use, arrange approved backups for Firestore, Auth, rules, indexes and configuration. scripts/backups.sh requires explicit project selection, may incur costs and restores into a separate drill database. Never point the application at that database. For a trusted tenant with postings, export independent normalized JSON snapshots at the backup cutoff and from the drill. Each file contains company and four objects keyed by document ID named members, records, journal and audit. Preserve all fields, normalize timestamps identically and keep files outside Git. Run after building functions.

```sh
node scripts/verify-restore.cjs /secure/before.json /secure/restored.json
```

This compares snapshots, checks ownership and the revision audit, rebuilds journals and checks stock quantities, carrying value and the balance sheet. It does not parse native backup files. Separately verify user mirrors, login, isolation, attachments and sample reports. Record the recovery point, elapsed time, exceptions and approval before any cutover. Repeat after schema changes. Synthetic tests exercise corruption detection only.
