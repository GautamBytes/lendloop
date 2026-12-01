# LendLoop

LendLoop is a small app for sharing tools with your neighbors. You can browse what's available without an account. Sign in to list a tool, ask to borrow one, or respond to a request.

The app uses Next.js and TypeScript for the interface, Clerk for sign-in, Convex for the data and backend, and n8n for notifications and overdue reminders.

The code in this repository was developed with LLM assistance.

## Run it locally

You'll need Node.js 22 or newer, Docker with Compose, and a Clerk development app.

### 1. Install the dependencies

```sh
npm ci
```

### 2. Start Convex

Open a terminal in the repo and run:

```sh
export CONVEX_AGENT_MODE=anonymous
npx convex init
npx convex dev
```

Keep this terminal open. Convex adds `NEXT_PUBLIC_CONVEX_URL` to `.env.local`. On a fresh setup, it may ask for the Clerk issuer before it can finish. Set that up next.

### 3. Connect Clerk

Enable the [Clerk integration for Convex](https://docs.convex.dev/auth/clerk). Add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` to `.env.local`.

Copy your Clerk frontend API URL, such as `https://example.clerk.accounts.dev`, and set it on the Convex deployment:

```sh
export CONVEX_AGENT_MODE=anonymous
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://YOUR-CLERK-ISSUER.clerk.accounts.dev
```

To try the admin controls, sign in with a test account and copy its Clerk `user_…` ID. Add that ID to the admin allowlist:

```sh
npx convex env set LENDLOOP_ADMIN_SUBJECTS user_YOUR_ADMIN_ID
```

You can leave this unset if you don't need an admin yet. An empty allowlist means nobody has admin access. The public catalog can run without Clerk keys, but listing and borrowing tools need sign-in. Convex still needs the issuer setting to load this auth configuration.

### 4. Set up n8n

Copy `.env.example` to `.env`. This file is for Docker Compose; Next.js and Clerk use `.env.local`.

Run `openssl rand -hex 32` twice. Use one value for `LENDLOOP_WEBHOOK_SECRET` and the other for `N8N_ENCRYPTION_KEY` in `.env`. The webhook secret must match the value in Convex.

The examples use Convex ports 3210 and 3211, with n8n on port 15678. If your ports differ, update `.env` and the URL below.

Import and publish the workflows **before** starting n8n:

```sh
docker compose run --rm --no-deps n8n import:workflow --separate --input=/workflows
docker compose run --rm --no-deps n8n publish:workflow --id=lendloop-events
docker compose run --rm --no-deps n8n publish:workflow --id=lendloop-overdue
docker compose up -d
npx convex env set N8N_WEBHOOK_URL http://127.0.0.1:15678/webhook/lendloop-events
npx convex env set LENDLOOP_WEBHOOK_SECRET "$(sed -n 's/^LENDLOOP_WEBHOOK_SECRET=//p' .env)"
```

If n8n is already running, stop it before importing an updated workflow. Importing while the service starts can make two processes try to migrate the same database.

Notifications are a **logged mock** for this demo. The workflows save a receipt instead of sending email, Slack messages, or SMS. Each event or reminder gets one receipt, even if it's retried. The [n8n guide](n8n/README.md) explains how to check those receipts.

### 5. Open the app

In another terminal, run:

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000). Use separate Clerk test accounts for the lender and borrower so you can try both sides.

Keep `localhost` as the hostname. Overriding it with `127.0.0.1` can trigger a Next.js rewrite loop when Clerk handles a request. You don't need to change the auth code to avoid it.

To add six example tools, use an existing test lender's Clerk ID:

```sh
npx convex run fixtures:seed '{"ownerSubject":"user_YOUR_LENDER_ID"}'
```

## How the pieces fit together

| Part    | What it handles                                                            |
| ------- | -------------------------------------------------------------------------- |
| Next.js | The public catalog, lending board, and Clerk sign-in UI                    |
| Convex  | The data, permissions, loan states, booking checks, and delivery records   |
| n8n     | Request notifications, daily overdue reminders, and mock delivery receipts |

A borrower picks a tool and a date range. The lender can approve or decline the request. Once an approved loan has started, either person can mark it as returned.

Dates include both the start and end day, and use UTC. When a lender approves a request, Convex checks for overlapping bookings in the same transaction. That keeps two approvals from booking the same dates.

If a loan is overdue and hasn't been returned, the tool can't accept new requests or pending approvals, even for later dates. Returning the loan clears that block.

Removing a listing hides it from the board and declines its pending requests. Approved loans and loan history stay around, so people can still record returns.

## Permissions and privacy

Clerk handles sign-in, and Convex checks the token's issuer and audience. Backend functions use the verified Clerk user ID to decide what someone can do. Admin access comes from the server-side allowlist.

Users can edit and remove their own listings. Admins can also remove other listings, view all loans, and give a lender a trusted badge. The badge is just a label; it doesn't grant extra access.

The public catalog sends only tool names and categories, plus an ID for rendering the list. Loan queries return records only to the people involved or an admin.

Notifications carry event and loan IDs, a recipient reference, and a status. They don't include email addresses, profiles, or tool descriptions.

## What happens if a workflow fails?

A loan update and its notification are saved together in Convex. The notification goes into an outbox first, so it can be retried if delivery is interrupted. A periodic job also looks for queued work that still needs another attempt.

Convex signs requests to n8n. The reminder workflow signs its requests back to Convex too. Both sides check the signature and reject old or changed payloads. Secrets live in environment variables and n8n credentials, not in source code or workflow exports.

Retries reuse the same delivery ID. If a response gets lost, trying again won't create another mock receipt. Repeating a reminder acknowledgement also keeps the original delivery time.

After the notification retry limit, Convex records the failure so it's visible. n8n keeps failed executions for inspection. A reminder that wasn't acknowledged stays pending for a later run.

## Check your setup

Run the code checks with:

```sh
npm run check
```

This runs Prettier, ESLint, TypeScript, the backend tests, and a production build. CI runs the same checks without secrets and also rejects high-severity dependency advisories.

Once the local services are running, check that they're reachable:

```sh
LENDLOOP_APP_URL=http://localhost:3000 npm run doctor
```

The doctor checks the frontend, public Convex catalog, Clerk signing keys, and n8n health. It only reads data and doesn't print secrets. If you're using different ports or a custom Compose env file, export those settings first.

A passing doctor means the services are ready for a walkthrough. It doesn't prove that sign-in or the workflows work. For that, try the actual flow:

1. Browse while signed out. Check that only tool names and categories are visible.
2. Sign in as the borrower and request a tool. Switch to the lender and approve it.
3. Try approving an overlapping request. Convex should reject it.
4. Return the loan and check that the tool becomes available again, unless another loan is active.
5. Sign in as the admin. Try the trusted badge and all-loans view.
6. Check n8n executions and receipts after the loan changes.

Run `node tests/workflows-smoke.mjs .env` to check the live notification workflow. The [workflow guide](n8n/README.md#try-an-overdue-reminder) covers the overdue check. The automated browser checks below cover the main user journeys.

## Automated browser checks

The Playwright suite checks the real app in desktop and mobile Chromium. It covers Clerk sign-in and sign-out, public privacy, search and filters, keyboard focus, lending, admin controls, overdue returns, and n8n reminder receipts. It also runs axe checks for WCAG A and AA issues on the public page and listing dialog.

You'll need Docker and a Clerk development app with email-code sign-in and the Convex integration enabled. Supply the same development keys used for local setup, then run:

```sh
npx playwright install chromium
npm run test:browser
```

If your keys live in another checkout, you can read them without copying the file:

```sh
LENDLOOP_ENV_FILE=/path/to/your/.env.local npm run test:browser
```

Each run creates three clearly named Clerk test users, a separate local Convex backend, and its own n8n containers and volumes. It builds the frontend into `.next-browser` and serves it at `http://localhost:3400`. Ports 3440, 3441, and 3456 are reserved for that test run. The launcher stops if a port is already in use.

The tests use actual Clerk sessions and backend permissions. They don't add a test login route or replace the backend with mocks. Cleanup removes only users and services owned by that run. If a run is interrupted, use `npm run test:browser:cleanup` with the same development keys.

CI runs these checks for pushes and trusted same-repo PRs. Set `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` as encrypted repository secrets. Fork PRs don't receive them, so the authenticated browser job doesn't run for forks. Missing or production keys fail setup for trusted runs.

Browser reports include screenshots of the main UI states. Failed tests also keep screenshots and video. CI retains these reports for seven days. Auth traces and saved browser sessions aren't uploaded, since they can contain tokens or cookies. The test fixture also redacts credential-bearing URLs and known secrets from diagnostic logs. Private setup logs stay in the ignored `.e2e` directory.

## Finding your way around the UI code

`app/board.tsx` owns the data queries, mutations, selected view, filters, dialog state, and feedback. The files in `app/board/` handle the listing grid, loan list, forms, and dialog behavior. Their data types come from the Convex API, so backend changes are checked against the UI at build time.

Search works with the category filter in both Browse tools and My listings. Clear filters resets both. Loan rows show an Overdue label when an approved loan is past its end date. The borrow form spells out the UTC date rule before you send a request.

## What I'd change for production

I'd use separate production Clerk and Convex deployments, HTTPS endpoints, tighter admin management, and restricted access to n8n.

I'd also replace the mock receipts with a notification provider that supports idempotency, so retries can't send the same message twice. Recipient addresses would live behind a service with only the access it needs.

As the data grows, I'd add pagination and rate limits. I'd set up alerts for failed deliveries, decide how long to retain loan and receipt records, and add a process for rotating webhook secrets.

This app doesn't handle patient data. Using the same approach in healthcare would need a separate privacy and regulatory review first.
