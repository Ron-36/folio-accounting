# Deployment and recovery

## Prepare a separate staging project

1. Create a Firebase project with billing enabled, Firestore and email/password authentication. Configure authorized domains. Use separate provider test keys and a test mailbox. Do not reuse a production database for this first rollout.
2. Add the public Firebase web app configuration to the root .env.local as single-line JSON. Set NEXT_PUBLIC_FIREBASE_CONFIG to that JSON and rebuild. The web app defaults to local demo mode when the variable is absent. Never put private keys into public Next.js variables.
3. Place non-secret RAZORPAY_KEY_ID, RAZORPAY_PLAN_ID and SENDER values in functions/.env.PROJECT_ID using the actual project ID. Use a monthly Razorpay test plan with the intended INR price and a Resend verified sender. The provider checkout shows the actual price. Review the 120-cycle subscription duration before enabling.
4. Install dependencies in both folders and authenticate the Firebase CLI. Set PROJECT_ID in your terminal, then configure these Secret Manager entries interactively. Keep the keys out of Git and logs.

```sh
npx firebase functions:secrets:set RAZORPAY_KEY_SECRET --project "$PROJECT_ID"
npx firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET --project "$PROJECT_ID"
npx firebase functions:secrets:set RESEND_API_KEY --project "$PROJECT_ID"
npm test
npm run test:rules
npm run build
npx firebase deploy --only functions,firestore:rules --project "$PROJECT_ID"
```

5. Configure Razorpay to deliver subscription.charged, subscription.completed, subscription.expired and subscription.cancelled to the deployed webhook HTTPS URL with the same webhook secret. Check raw-body signature verification, retries, failed payments, cancellation and expiry with test subscriptions. A checkout return alone grants no entitlement. A verified charge sets Pro through current_end. Cancellation keeps the paid period. Resolve stuck pending checkouts against provider records before clearing an abandoned lock. Customer self-service cancellation and refund adjustments need an operational process.
6. Deploy the web build to a Next.js host. Create accounts, verify emails through Workspace and sign in again. Add verified users by email. Owners manage billing, members, company settings and audit access. Accountants post records. Viewers can read and maintain their own profile. Every client write goes through callable functions. Company records, journals, audit entries and subscription state reject direct client writes.
7. Confirm test invoices, PDFs, reminder opt-in and payment allocation. Inspect Cloud Scheduler and function logs for the 09:00 Asia/Kolkata job. The sender submits messages to Resend. Inbox delivery and bounces require provider monitoring.

## Recovery

The backup script uses authenticated Google Cloud CLI commands with explicit project selection. Managed backups incur costs. Inspect existing schedules before enabling the daily schedule with 14 days of retention. Use a dedicated drill destination, verify access restrictions, document counts, tenant boundaries and trial balance, then remove the drill database through the cloud console when approved.

```sh
export PROJECT_ID=your-staging-project
bash scripts/backups.sh enable
bash scripts/backups.sh list
export BACKUP=projects/your-staging-project/locations/region/backups/backup-id
bash scripts/backups.sh restore
```

Restore creates a separate timestamped database. It does not switch live traffic or overwrite the active database. Back up Authentication, deployment configuration, indexes and secrets separately. Validate a restore before accepting real data.

## Launch limits

- Old Firestore users/{uid}/records data stays in place and is inaccessible under the new rules. Export and reconcile it in staging before any upgrade. There is no automatic migration. Existing local demo records continue to use the browser's original storage key.
- New companies start with 14 trial days, 5 seats and 100 invoices per UTC creation month. Free allows 1 seat and 5 invoices. Pro allows 10 seats and 1,000 invoices. Limits block additional seats and new invoices. Existing teammates retain access after downgrade. Review excess membership, trial abuse controls and rate limits before launch.
- The initial ledger uses fixed accounts and assumes purchases are expensed. There is no perpetual inventory valuation, period close or statutory GST filing. No e-Way Bills. Review GST treatment, tax eligibility, invoice numbering, rounding and jurisdiction with an accountant. Test PDF font coverage for non-Latin text.
- Company-wide reads and inline documents up to 650 KB suit small datasets only. Introduce indexed lookups, pagination, private object storage, throttling, App Check and monitoring before scaling. Audit records track activity and IDs, without full before-and-after histories. Customer names remain matching keys.
