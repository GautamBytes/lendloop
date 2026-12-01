# LendLoop workflows

These two workflows handle borrowing notifications and overdue reminders. Follow the main [setup guide](../README.md#run-it-locally) to import and publish them, then start n8n. The exports are in [workflows/](workflows/).

Open the [n8n editor](http://127.0.0.1:15678) to inspect a run. Keep this demo on your local machine and limit editor access to people you trust. The Code nodes can read environment variables.

## What each workflow does

**Request notifications** start at `POST /webhook/lendloop-events`. The workflow checks the signature against the exact request bytes, validates the payload, and saves a mock receipt. It acknowledges the request only after that receipt is saved.

**Overdue reminders** run daily at 09:00 UTC, or when you start them manually. The workflow makes a signed request to Convex for overdue loans, saves a mock reminder receipt for each one, and sends a signed acknowledgement back.

The receipts simulate delivery. These workflows don't send real email or chat messages.

## How the signing works

Both sides sign `timestamp + "." + body` with HMAC-SHA256. The lowercase hex signature goes in `X-LendLoop-Signature`. `X-LendLoop-Timestamp` holds the Unix timestamp in seconds. Requests expire after five minutes.

Each delivery ID maps to one receipt file. Retrying the same ID reuses that file, so it doesn't add a duplicate receipt. The file contains IDs and delivery fields, without names or contact details. A real notification provider would need the same protection against duplicate sends.

HTTP calls to Convex retry failed requests. Failed executions stay visible in the n8n editor for seven days. If a reminder fails before acknowledgement, Convex can return it again that day. If the loan is still overdue tomorrow, it can issue a new reminder then.

## Check the notification workflow

With the local services running, use:

```sh
node tests/workflows-smoke.mjs .env
```

This checks valid and invalid signatures, expired requests, unexpected personal fields, saved receipts, and replay handling.

## Try an overdue reminder

First, add a fake overdue loan to a **local** Convex deployment:

```sh
npx convex run fixtures:overdue '{"lenderSubject":"demo-lender","borrowerSubject":"demo-borrower"}'
node tests/workflows-smoke.mjs .env --overdue
```

The smoke test runs the reminder workflow twice. The first execution checks the signed fetch, saved receipt, and Convex acknowledgement. The second checks that the same loan doesn't get another receipt that day.

To list the receipt files without opening execution payloads:

```sh
docker compose exec -T n8n ls /home/node/receipts
```

If you change the workflow builder, regenerate the JSON exports from the repo root:

```sh
node n8n/build-workflows.mjs
```
