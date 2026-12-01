---
name: verify-lendloop
description: Check LendLoop's real Next.js, Clerk, Convex and n8n setup after changes to lending, sign-in or automation.
---

# Verify LendLoop

## Launch

You'll need Node.js 22 or newer, Docker Compose, and Clerk development keys. Follow `README.md` to install dependencies, connect the Clerk issuer, set the admin allowlist, and import the n8n workflows.

Use fresh local test data and new webhook secrets. Keep the webhook secret the same in Convex and Compose. Don't send test data to a production deployment.

Start `CONVEX_AGENT_MODE=anonymous npx convex dev` in one terminal. After importing and publishing the workflows, run `docker compose up -d`. Start the frontend in another terminal with `npm run dev`.

Open `http://localhost:3000`. If that port is in use, run `npm run dev -- --port 3300` and set `LENDLOOP_APP_URL=http://localhost:3300` for the checks. Keep the hostname as `localhost`; using `127.0.0.1` can trigger a Next.js rewrite loop with Clerk. Leave Clerk enabled when you test sign-in.

Before you start clicking, check that Convex reports its functions are ready, the workflows are active, and the catalog loads with a sign-in button. A Next.js ready message only tells you the server has started. Use `fixtures:seed` with a test lender's Clerk ID if you need example tools.

## Doctor

Run `npm run doctor` with the app URL and Compose port you're actually using. The check only reads data. It looks at Node, the config, the frontend response, the public Convex catalog, Clerk signing keys, and n8n health. It doesn't print secrets.

A passing doctor means the services are reachable. You still need to try sign-in and the workflows themselves.

## Drive

Use browser control to walk through the real app. The button and field names below match the interface. Create separate Clerk development test users for the lender, borrower, and admin. Add only the test admin's Clerk ID to `LENDLOOP_ADMIN_SUBJECTS`.

Use Clerk's documented `+clerk_test` email convention and development test code. Don't use personal accounts or put passwords in scripts.

Start at the public catalog. Click `Sign in to lend or borrow`, fill `Email address`, and click `Continue`. Wait for `Check your email` and for Clerk to finish preparing verification before entering the test code. You should then see `Tool board`.

Follow the [feature map](features/README.md) for the rest. Use `Open user menu` and `Sign out` before switching accounts. Lenders and borrowers must not see `All loans` or the admin trust controls.

Use a real Clerk sign-in for this check. A CLI identity override can check Convex permissions, but it doesn't test browser authentication.

Run `npm run check` for formatting, lint, TypeScript, backend tests, and the production build. Run `node tests/workflows-smoke.mjs .env` against the running services to check notifications. For overdue reminders, create a fake local overdue loan as described in `n8n/README.md`, then run `node tests/workflows-smoke.mjs .env --overdue`. These smoke tests write test receipts.

## Automated browser suite

Run `npx playwright install chromium` once, then `npm run test:browser` with development keys available. Use `LENDLOOP_ENV_FILE` if the keys are in another checkout. Read the README's browser section before running it: the suite creates and cleans up its own Clerk users, local Convex backend, and n8n project.

The suite runs the actual production frontend in desktop and mobile Chromium. It checks real sign-in, role-specific journeys, overdue reminders, keyboard behavior, layout overflow, and selected WCAG A/AA rules. Failures save screenshots and video, without token-bearing traces or auth state. CI secrets are available only to trusted runs. Don't describe skipped fork-only auth jobs as passes.

Use the manual journeys below when investigating a failure or checking behavior the suite doesn't cover. The board's query and state owner is `app/board.tsx`; view and form components live in `app/board/`.

## Evidence

Save the commands, exit codes, logs, before-and-after reproductions, browser snapshots or screenshots, and workflow results outside source control. Record the commit and any local changes you tested. Keep secrets and session tokens out of these files.

Check both what the user sees and what changed in the backend. Cover public privacy, role-specific controls, requests, decisions, returns, and the overdue block. Confirm that returning an overdue loan clears that block.

A mock notification is fine for this brief, but verify that n8n actually saved the receipt and Convex recorded the acknowledgement. Unit-test mocks don't check that integration. Keep failed results too, with a short explanation of what happened.

## Cleanup

Sign out of the test accounts. Stop only the frontend and Convex processes you started. Stop your Compose project with `docker compose -p <verification-project> --env-file <verification-env> down`.

Keep the volumes until you've reviewed the results. Don't kill processes by a broad name or run `down -v` on an existing project. Store the evidence outside these services so stopping them won't remove it.

Only delete a Clerk user if this run created it and you recorded its exact ID.

## Helpers

- `npm run doctor` runs the read-only readiness check in `scripts/doctor.mjs`.
- `npm run check` runs the same code checks as CI.
- `npm run test:browser` runs the real authenticated desktop/mobile suite.
- `npm run test:browser:cleanup` retries cleanup for an interrupted browser run.
- `node tests/workflows-smoke.mjs .env --overdue` checks the real n8n and Convex integration with test data.
