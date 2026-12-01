# Notifications and reminders

## Sub-features

Request notifications, signed webhooks, daily overdue reminders, acknowledgements, retries, and protection against duplicate deliveries.

## How to get to it (user POV)

Create a borrowing request or respond to one in the app. For reminders, use a fake overdue loan in a local deployment.

## Driving it with browser control and CLI

Run `node tests/workflows-smoke.mjs .env`. Check that changed or expired requests and unexpected fields are rejected. Valid deliveries should save a receipt. Replaying the same event should not add another one.

Once the overdue fixture is ready, run `node tests/workflows-smoke.mjs .env --overdue`. Check that the signed fetch produces a receipt and that the signed acknowledgement updates Convex. The second execution should create no new reminder.

Look at failed executions in the local n8n editor when something goes wrong. The backend tests also cover retries and the final failure state.

The browser suite also runs the real reminder smoke test and checks that its timestamp appears on the loan. It uses its own n8n project and fake local data.

## Gotchas

Import and publish the workflows before starting n8n. Importing while the same database is active can make migrations race. Set the same webhook secret on both sides. This demo saves mock receipts, so a passing check doesn't mean a real email was sent.
