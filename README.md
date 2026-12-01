# LendLoop

LendLoop is a neighborhood tool library. Browse available tools without signing in. Sign in to share a tool, request dates, respond to a neighbor, or mark a loan returned.

## Run locally

You need Node.js 22 or later, Docker with Compose, and a Clerk development application. The public catalog works without Clerk keys; managing tools and loans requires them.

1. Install dependencies with `npm ci`.
2. Set up a local Convex deployment in a terminal:

   ```sh
   export CONVEX_AGENT_MODE=anonymous
   npx convex init
   npx convex dev
   ```

   Leave `convex dev` running. The CLI writes `NEXT_PUBLIC_CONVEX_URL` to `.env.local`. On first startup, it may pause until you set the Clerk issuer in step 3.

3. In Clerk, enable the [Convex integration](https://docs.convex.dev/auth/clerk). Add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` to `.env.local`. Copy your Clerk frontend API URL, such as `https://example.clerk.accounts.dev`, and set it on the Convex deployment. Use a signed-in test user's `user_…` ID to configure the optional admin role. An empty allowlist grants no admin access.

   ```sh
   export CONVEX_AGENT_MODE=anonymous
   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://YOUR-CLERK-ISSUER.clerk.accounts.dev
   npx convex env set LENDLOOP_ADMIN_SUBJECTS user_YOUR_ADMIN_ID
   ```

4. Copy `.env.example` to `.env`. Generate independent values with `openssl rand -hex 32` for `LENDLOOP_WEBHOOK_SECRET` and `N8N_ENCRYPTION_KEY`. The Compose file reads `.env`; also set the same webhook secret in Convex. The example URLs assume Convex ports 3210 and 3211, and n8n port 15678. If Convex chooses other ports, update `.env` and the command below to match.

   ```sh
   docker compose run --rm --no-deps n8n import:workflow --separate --input=/workflows
   docker compose run --rm --no-deps n8n publish:workflow --id=lendloop-events
   docker compose run --rm --no-deps n8n publish:workflow --id=lendloop-overdue
   docker compose up -d
   npx convex env set N8N_WEBHOOK_URL http://127.0.0.1:15678/webhook/lendloop-events
   npx convex env set LENDLOOP_WEBHOOK_SECRET "$(sed -n 's/^LENDLOOP_WEBHOOK_SECRET=//p' .env)"
   npm run dev
   ```

The development command binds to `localhost`. Use `http://localhost:3000`, and do not override the hostname with `127.0.0.1`: Next.js loopback normalization can turn Clerk's same-origin rewrite into a repeated network request. This does not require changing or bypassing Clerk authentication.

5. Open [LendLoop](http://localhost:3000). Create separate Clerk accounts for a lender and borrower to try both sides. To populate the public catalog, seed six fictional tools belonging to an existing test lender:

   ```sh
   npx convex run fixtures:seed '{"ownerSubject":"user_YOUR_LENDER_ID"}'
   ```

Import and publish before starting n8n on a fresh volume so two processes cannot migrate the same database. If n8n is already running, stop it before importing updated workflows.

The two [n8n exports](n8n/) provide request notifications and daily overdue reminders. Delivery is a **logged mock**. It does not send real email, Slack, or SMS. The mock stores one receipt per event or reminder ID. See [n8n setup and troubleshooting](n8n/README.md).

## How the app works

| Component | Owns                                                                    |
| --------- | ----------------------------------------------------------------------- |
| Next.js   | Public catalog, lending board, and Clerk sign-in                        |
| Convex    | Data, access rules, loan state, booking conflicts, and delivery records |
| n8n       | Request notices, the daily reminder run, and mock delivery receipts     |

A borrower requests a date range. The lender can approve or decline it. Either participant can mark an approved, started loan returned. Both dates are inclusive and interpreted as calendar days in UTC. Approval checks the date range again inside the same transaction as the state change, so simultaneous approvals cannot double-book a tool. An overdue, unreturned loan blocks new requests and pending approvals until it is returned, including requests for later dates. Removing a listing hides it and declines pending requests, while retaining approved loans and history so returns can still be recorded.

## Security and delivery

- Convex validates Clerk tokens for the configured issuer and audience. Mutations authorize the verified subject, and role membership comes from a server-side allowlist. The browser never sends a claimed role or owner ID. An admin can remove any listing, inspect loan summaries, and mark a lender trusted. The badge does not grant permissions.
- The public query returns the tool name and category with an opaque render key. Loan queries disclose only the records a participant or admin can see. Notification payloads contain event and loan IDs, a recipient reference, and a status, never an email address, tool description, or personal profile.
- A loan state change writes an outbox record in the same transaction. Convex signs outbound requests and periodically checks for work left pending after an interrupted delivery. Convex also verifies n8n's signed reminder fetch and acknowledgement. Both ends reject stale or tampered requests. Retries reuse the delivery ID, so a lost response does not create another mock receipt. Repeating a reminder acknowledgement does not change the first recorded time.
- n8n stores failed executions for inspection. Convex keeps bounded retry state and an explicit terminal failure for undelivered notifications. A failed reminder stays pending for another run. No secret belongs in workflow JSON or source control.

## Verify

```sh
npm run check
LENDLOOP_APP_URL=http://localhost:3000 npm run doctor
```

`check` runs formatting, lint, TypeScript, backend regression tests, and a production build. CI runs the same checks without secrets. `doctor` is read-only: it checks the running frontend, the public Convex projection, Clerk signing-key availability, and n8n health without printing keys or modifying data. It does not replace a signed-in walkthrough. If using custom Compose environment files or ports, export those settings before running it.

The [verification guide](.agents/skills/verify-lendloop/SKILL.md) maps the required public, lender, borrower, admin, and automation journeys.

For a manual walkthrough, open the public board and confirm it shows only names and categories. Sign in as the borrower, request a tool, then approve it from the lender account. A second overlapping approval must fail. Return the approved loan and confirm it reappears in the public catalog when otherwise available. Sign in as an admin and confirm the trusted badge and loan view are only manageable with that role. Check n8n's execution list and the mock delivery receipts after each state change. Run `node tests/workflows-smoke.mjs .env` for a repeatable check against local n8n. See [the workflow guide](n8n/README.md) for the overdue-loan check.

## Before production

Use dedicated production Clerk and Convex deployments with separate secrets, restricted admin management, HTTPS endpoints, and access-controlled n8n. Store notification destinations behind a least-privilege directory and use an idempotent provider rather than mock receipts. Add paging and rate limits as data grows, alert on failed deliveries, define a receipt and loan retention policy, and rotate webhook credentials. Keep public projections and notification payloads small; a healthcare product would require a separate privacy and regulatory review before processing patient data.
