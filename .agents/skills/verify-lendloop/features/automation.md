# Automation

## Sub-features

Request notifications, signed webhook validation, daily overdue reminders, acknowledgement, retries and replay handling.

## How to get to it (user POV)

Create or decide a borrowing request in the UI. For an overdue reminder, use only synthetic local overdue fixture data.

## Driving it with browser control and CLI

Run `node tests/workflows-smoke.mjs .env`. Verify tampered/stale events and extra fields are rejected, valid deliveries produce a stored receipt, and replay adds no duplicate record. Run `node tests/workflows-smoke.mjs .env --overdue` after the synthetic fixture is ready. Verify the signed fetch produces a reminder receipt, the signed acknowledgement updates Convex, and the second execution creates no new reminder. Inspect failed executions in the local n8n editor. The backend tests also check retry and terminal failure states.

## Gotchas

The n8n workflows must be imported and published before service startup. Importing while the same n8n database is active can race migrations. The webhook secret must match on both sides. Logged mock notifications satisfy this brief, but no actual email delivery should be claimed.
