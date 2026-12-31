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
- Save an invoice as a draft. Folio includes drafts in accounting. Each edit creates a revision, keeps the original for audit history and offsets the previous journal. Sent, paid, part-paid and credited invoices are locked. Use Clone invoice to start a separate draft with a fresh number and date.
- For goods, save a vendor bill before sending. A purchase order or opening stock alone cannot unlock dispatch. Bill coverage sums posted purchases through today in India, less vendor credits, negative adjustments and quantities allocated to other sent or settled invoices. A full cancellation releases its allocation. Only items explicitly classified as Service are exempt. This is a dispatch check, not a warehouse valuation report.
- Use the missing bill shortcut to prefill the shortfall. Confirm purchase rates, tax and supplier details against an actual bill. Send via your mail client or mark a manual delivery as sent. Email composition alone never records delivery. The Spark client performs these checks. A trusted backend is still needed to enforce them against modified clients.
- Use Journals for balanced debit and credit adjustments. Posted transactions are locked. Use credits for corrections. A manual journal adjusts accounts but does not allocate payments to documents.
- In Reports select the journal, account ledger, profit and loss, balance sheet or GST summary. The balance sheet covers all activity through today. Other statements use the selected calendar months. Dashboard charts show cash movements and net period activity. Bills are purchases, direct expenses are cash outflows and bill payments settle payables. Do not record a direct expense again as a bill.
- Set a start date, due date, frequency and optional end date under Recurring Invoices. Reopen the template and generate a due invoice manually. Recurring expenses and recurring bills remain templates.

## Deployment and operations

See [Operations](OPERATIONS.md) for configuration, verification, limitations and recovery.

## Mobile

Run `npm ci` in mobile, set EXPO_PUBLIC_FOLIO_URL in mobile/.env to your deployed HTTPS site, then run `npm start` there. The Expo WebView uses the responsive web interface. Validate checkout navigation, downloads, printing and sharing on devices before release.

## Landing page pricing

Set FOLIO_PRO_MONTHLY_INR at build time to the monthly INR amount on the configured Razorpay plan. If unset, the site labels ₹499 as a sample. This setting controls display only.

## Responsive layout checks

After installing dependencies, run `npx playwright install --with-deps chromium firefox webkit` on a supported test machine. Start the built site on port 3000, then run `npm run test:responsive` in a second terminal. Set BASE_URL to target another test instance or ENGINE to select chromium, firefox or webkit. The checks resize each browser, measure page and component overflow, verify dashboard icons fit their badges, and exercise the invoice editor and ledger. Use real devices for virtual keyboard, printing and WebView testing.

## Firebase development

The CLI alias `development` selects `folio-development-cbfca`. Put the Firebase web config in the ignored `.env.development.local` as a single line with `NEXT_PUBLIC_FIREBASE_CONFIG='{"apiKey":"…","authDomain":"…","projectId":"…","storageBucket":"…","messagingSenderId":"…","appId":"…"}'`. Copy the values from the Firebase console. Restart `npm run dev`. For a hosted build, set the variable in that host's build environment. The web configuration is public client metadata. Never include Admin credentials. Analytics collection is not enabled.

Firebase Spark uses Email/Password authentication and the default Firestore database. Team access uses the account ID shown in Workspace → Team. A teammate must register before the owner can add them. A company owner can grant Viewer or Accountant access or remove a teammate.

Use only sample records for development. Client-side checks calculate taxes, enforce plan limits and balance journals. Security rules cannot independently recompute these financial values from JSON line items. See OPERATIONS.md before considering real data.
