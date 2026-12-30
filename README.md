# Folio accounting MVP

Use Node 22 or 24. Run `npm ci` and `npm run dev` in this folder. Visit http://localhost:3000. Run `npm test` for Jest and React Testing Library. Use `npm run build` then `npm start` for production.

Without Firebase configuration, sample records and edits stay in the browser's local storage. Use sample data only. Click a row to edit or delete. Create a customer and an item, enter an invoice, then record a payment using the same customer name and invoice number. Dashboard periods include the current calendar month. Income counts receipts. Expenses combine payments made and direct expenses. Enter each outflow once. Receivables and payables show net activity in the period excluding opening balances. Bill payments are grouped under Operations. Recurring forms store templates only. Inventory adjustments are a register only. Documents are limited to 650 KB per file and browser quotas apply.

## Firebase

Create a Firebase web app, enable email/password authentication and provision Firestore. Put the public web configuration as one line of valid JSON in .env.local, for example

    NEXT_PUBLIC_FIREBASE_CONFIG='{"apiKey":"...","authDomain":"...","projectId":"...","appId":"..."}'

Never include service credentials. Review firestore.rules and deploy to a dedicated project using Firebase CLI with `firebase deploy --only firestore:rules --project PROJECT_ID`. Rebuild after setting the variable. Each user owns one private workspace. Demo records are separate. Before launch test rules using two users in the emulator, enforce server-side validation and add tenant memberships.

## Mobile

Deploy the Next app over HTTPS. In mobile/.env set EXPO_PUBLIC_FOLIO_URL to its URL. Run `cd mobile && npm ci && npm start` and open with a compatible Expo development client. The React Native WebView shares the Next interface. Test authentication, device navigation, file handling and printing on both platforms before distribution.

## Production priorities

1. Define organizations, invitations, roles, subscription entitlements and audit trails. Replace name-based links with stable IDs.
2. Post balanced journals through trusted server transactions using integer paise, idempotency keys, immutable reversals, period locks and unique document sequences. Reconcile partial payments, credits and opening balances. Validate GST jurisdiction, tax splits and rounding with an accountant.
3. Implement scheduled recurring generation, stock movements and valuation, document storage with private access, backups and restore drills.
4. Add emulator isolation tests, Playwright flows, device tests and invoice PDFs. Exclude e-Way Bills from this phase.
