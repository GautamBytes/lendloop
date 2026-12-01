---
name: verify-lendloop
description: Verify LendLoop's real Next.js, Clerk, Convex and n8n stack after lending, authentication or automation changes.
---

# Verify LendLoop

## Launch

Use Node.js 22+, Docker Compose, and Clerk development keys. Follow `README.md` from `npm ci` through the Convex issuer, admin allowlist and n8n workflow import/publish steps. Create fresh local data and independent webhook secrets. Never deploy verification data to production. Keep the same webhook secret in Convex and Compose.

Run `CONVEX_AGENT_MODE=anonymous npx convex dev` in one terminal, `docker compose up -d` after importing/publishing workflows, and `npm run dev` in another. The frontend uses `http://localhost:3000`. For an isolated port, use `npm run dev -- --port 3300` and `LENDLOOP_APP_URL=http://localhost:3300`. Do not override `--hostname` with `127.0.0.1`; Next's loopback normalization can repeatedly proxy Clerk rewrites. Keep Clerk enabled when checking authentication.

Readiness requires Convex's functions-ready line, successful workflow activation, and a usable catalog with the sign-in button. A Next ready message alone is insufficient. To seed fictional tools, run the documented `fixtures:seed` command with a dedicated test lender's Clerk subject.

## Doctor

Run `npm run doctor` with the actual app origin and Compose port exported. It performs only reads. It checks Node, required configuration, HTTP readiness, the public Convex projection, Clerk public signing keys and n8n health. It never prints keys or bypasses authentication. Passing the doctor does not prove that a Clerk session or workflow works.

## Drive

Use the available browser-control API for the real interface. Browser locators are grounded in the app's accessible names. Use dedicated Clerk development test users, including a lender, borrower and admin. Configure only that admin's real Clerk subject in `LENDLOOP_ADMIN_SUBJECTS`. Use Clerk's documented `+clerk_test` development email convention and test code; never use personal accounts, disable auth, or enter passwords into scripts.

Start at the public catalog. Click `Sign in to lend or borrow`, fill `Email address`, and click `Continue`. Wait for the `Check your email` heading and the verification preparation to finish before entering the development test code. Wait for `Tool board`. Filling the code while Clerk is still preparing verification can fail independently of the app.

Drive the feature map in `features/README.md`. Sign out through `Open user menu` and `Sign out` before changing actors. The lender and borrower must not see `All loans` or admin trust controls. Never replace a browser journey with a backend identity impersonation and claim browser auth passed.

Run `npm run check` for formatting, lint, type checking, backend regression tests and production build. Run the existing real workflow smoke test with the Compose environment file: `node tests/workflows-smoke.mjs .env`. For overdue reminders, create a synthetic local overdue loan as documented in `n8n/README.md`, then run `node tests/workflows-smoke.mjs .env --overdue`. These tests write synthetic receipts; they are not read-only.

## Evidence

Save commands, exit status, test logs, before/after bug reproductions, browser snapshots or screenshots, and observed database/workflow outcomes under a dedicated verification directory outside source control. Do not save secrets or session tokens in evidence. Record the commit and any uncommitted changes tested.

Prove public privacy, actor-specific controls, request/approval/return transitions, the overdue rejection and return-to-recovery path, and automation receipts/acknowledgements. A mock delivery is allowed by the brief, but it must be an actual n8n receipt. Unit mocks do not prove n8n execution. Preserve failed checks and explain their cause.

## Cleanup

Sign out of test browser sessions. Stop only the frontend and Convex processes started for this run. Stop the run's exact Compose project with `docker compose -p <verification-project> --env-file <verification-env> down`; retain its volumes until proof is reviewed. Never use a broad process-name kill or `down -v` against an existing project. Keep evidence outside the stopped services so it survives cleanup. Do not delete a Clerk user unless this run created it and its exact ID has been recorded.

## Helpers

- `npm run doctor` runs `scripts/doctor.mjs`, the read-only readiness check.
- `npm run check` runs the same local checks as CI.
- `node tests/workflows-smoke.mjs .env --overdue` checks the live n8n and Convex integration using synthetic data.
