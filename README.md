# Folio accounting

## Local setup

Use Node 22, npm and Java 21. Run these commands from the repository root.

```sh
npm ci
npm ci --prefix functions
npm test
npm run test:rules
npm run build
npm start
```

Open http://localhost:3000. Use `npm run dev` during development. The rules suite builds the functions, starts isolated Auth and Firestore emulators on 9099 and 8787 and checks tenant boundaries and invoice posting. Expected access denials appear in its logs.

The landing page is at /. Use /register for owner and company registration, /login for sign-in, /workspace for authenticated books and /demo for a separate sample company. Without Firebase configuration, the preview simulates accounts in browser storage. Use disposable test credentials and sample data only. The local simulation provides no security boundary. Do not deploy it for customers. Firebase mode uses Firebase Auth and Firestore directly to provision profiles and owner membership in a single Firestore batch.

## Try the workflows

- Click the company name or use Settings → Workspace to create or switch companies, review seats, manage the team, see subscription status or view activity. Personal profiles follow the user. Company profiles control invoice identity, brand colour, and footer.
- Add a customer with an email, then choose Sales → Invoices. Select the customer, enter the number and dates, explicitly check the supply type, and enter lines. Set GST to 18 on INR 100 to see INR 9 each of CGST and SGST locally or INR 18 IGST for interstate supply. Prices exclude tax. Net is rounded to paise per line, then each tax component is rounded separately.
- Save an invoice as a draft. New drafts stay out of sales, receivables, stock and GST until dispatch is confirmed. Drafts and revisions are stored as company documents. Confirmation creates the invoice, journal and delivery receipt atomically. Prior versions remain in history. Existing linked payments and credits count as evidence of posting. Old unlinked drafts are excluded from current reports without modifying historical journal records. Sent, paid, part-paid and credited invoices are locked. Use Clone invoice to start a separate draft with a fresh number and date.
- For goods, save a vendor bill before sending. A purchase order or opening stock alone cannot unlock dispatch. Bill coverage sums posted purchases through today in India, less vendor credits, negative adjustments and quantities allocated to other sent or settled invoices. A full cancellation releases its allocation. Only items explicitly classified as Service are exempt. This is a dispatch check, not a warehouse valuation report.
- Use the missing bill shortcut to prefill the shortfall. Confirm purchase rates, tax and supplier details against an actual bill. Send via your mail client or mark a manual delivery as sent. Email composition alone never records delivery. The Spark client performs these checks. A trusted backend is still needed to enforce them against modified clients.
- Use Journals for balanced debit and credit adjustments. Posted transactions are locked. Use credits for corrections. A manual journal adjusts accounts but does not allocate payments to documents.
- Reports groups 40 reports into nine categories. Search by name or category, star reports or re-open recently viewed reports. Preferences are stored per company and user in the current browser. Period reports default to 1 April through today (IST). Use the as-of date for balance sheets, trial balances, stock and ageing. CSV and PDF use the displayed selection. CSV retains numeric amounts for calculations.
- Ageing uses linked payments and credits up to the cutoff. Unallocated advances, opening payables and manual journals can cause differences from the general ledger. The profit and loss report expenses purchases at posting. Estimated stock value uses current item costs and does not adjust profit. Review closing stock separately before finalising accounts.
- Run `node scripts/reports.mjs` against a running local demo with Playwright Chromium to exercise the catalogue, exports and responsive layouts.
- Dashboard charts show cash movements and net period activity. Bills are purchases, direct expenses are cash outflows and bill payments settle payables. Do not record a direct expense again as a bill.
- Set a start date, due date, frequency and optional end date under Recurring Invoices. Reopen the template and generate a due invoice manually. Recurring expenses and recurring bills remain templates.

## Inventory and business tools

- Invoice numbers follow the April–March financial year, starting at `INV/26-27/1` for FY 2026–27. Existing `INV-4` and `INV/26-27/00004` numbers count towards the same year’s sequence. The next number is suggested on creation or a change of invoice date. Manual overrides are checked for duplicates. The workspace revision guard rejects stale saves. Reopen the form after a concurrent update.
- Under Inventory → Stock ledger, review movements and low-stock alerts. Set the reorder level on the item. Opening units, adjustments, vendor bills, dispatches and returns affect physical stock. Only billed units are eligible for dispatch.
- Business tools → Party statements includes balances before the selected dates, current activity, and overdue documents. Allocate receipts and payments to the original invoice or bill for accurate ageing.
- Margins estimates unit cost from net purchases in the selected period or the saved cost. It excludes GST and does not post COGS or value assets.
- Payment reminders opens the user's email or WhatsApp composer. The user reviews and sends each message. Download a PDF to attach manually. No scheduled messages, delivery verification or external bank connections are enabled.
- GSTR-1 exports review data by document and rate with negative credit lines. It is not a portal filing. Recheck registration type, place of supply, exempt supplies, adjustments and tax classifications with an accountant.
- Download the CSV template under each reconciliation tool. Use dates within the selected period in YYYY-MM-DD format, INR decimal values without thousands separators, and one transaction per row. Bank headers are `Date,Reference,Amount`. Use negative amounts for withdrawals. The GST template uses `GSTIN,Number,Date,Taxable,CGST,SGST,IGST`. Convert the 2B statement to this layout first and use negative credit amounts. Match results are local until saved in Documents. Saving produces a CSV snapshot and never posts transactions or modifies tax credits. Snapshots are visible to company members.
- Run `node scripts/operations.mjs` against a local server on port 3000 to check the sample books and CSV workflows.

## Deployment and operations

See [Operations](OPERATIONS.md) for configuration, verification, limitations and recovery.

## Mobile

Run `npm ci` in mobile, set EXPO_PUBLIC_FOLIO_URL in mobile/.env to your deployed HTTPS site, then run `npm start` there. The Expo WebView uses the responsive web interface. Rebuild the mobile client after installing Expo Sharing and FileSystem to open the native share sheet for report downloads. Validate checkout navigation, downloads, printing and sharing on devices before release.

## Landing page pricing

Set FOLIO_PRO_MONTHLY_INR at build time to the monthly INR amount on the configured Razorpay plan. If unset, the site labels ₹499 as a sample. This setting controls display only.

## Responsive layout checks

After installing dependencies, run `npx playwright install --with-deps chromium firefox webkit` on a supported test machine. Start the built site on port 3000, then run `npm run test:responsive` in a second terminal. Set BASE_URL to target another test instance or ENGINE to select chromium, firefox or webkit. The checks resize each browser, measure page and component overflow, verify dashboard icons fit their badges, and exercise the invoice editor and ledger. Use real devices for virtual keyboard, printing and WebView testing.

## Firebase development

The CLI alias `development` selects `folio-development-cbfca`. Put the Firebase web config in the ignored `.env.development.local` as a single line with `NEXT_PUBLIC_FIREBASE_CONFIG='{"apiKey":"…","authDomain":"…","projectId":"…","storageBucket":"…","messagingSenderId":"…","appId":"…"}'`. Copy the values from the Firebase console. Restart `npm run dev`. For a hosted build, set the variable in that host's build environment. The web configuration is public client metadata. Never include Admin credentials. Analytics collection is not enabled.

Firebase Spark uses Email/Password authentication and the default Firestore database. Team access uses the account ID shown in Workspace → Team. A teammate must register before the owner can add them. A company owner can grant Viewer or Accountant access or remove a teammate.

Use only sample records for development. Client-side checks calculate taxes, enforce plan limits and balance journals. Security rules cannot independently recompute these financial values from JSON line items. See OPERATIONS.md before considering real data.

### Five-company browser regression

Use a separate checkout with dependencies installed and no real Firebase configuration. Start the emulators and a local build in two terminals. The tests use loopback only.

```sh
npx firebase emulators:start --only auth,firestore --project demo-folio
```

```sh
export NEXT_PUBLIC_FIREBASE_CONFIG='{"apiKey":"demo-only","projectId":"demo-folio","appId":"demo","authDomain":"demo-folio.firebaseapp.com"}'
npm run build && npm start -- --hostname 127.0.0.1 --port 3025
```

Run `node scripts/five-companies.mjs` with Playwright Chromium installed or set `CHROMIUM_PATH` to your local Chromium executable. The test registers five independent owners, reuses document numbers across companies, checks partial and full payments, tests damage and deletion, signs in again and checks read isolation with each owner's credentials.

Before stopping the emulators, run `node scripts/check-test-ledgers.mjs RUN_ID` using the eight-character ID printed by the browser test. This independent read-only check uses local emulator administrator access to verify the eight balanced postings per company, remaining receivables and payables, bank movement and deletion audit.
