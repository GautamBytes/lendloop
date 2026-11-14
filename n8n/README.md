# LendLoop workflows

The root [setup instructions](../README.md#run-locally) import and activate the two JSON files with a pinned n8n image, then start the service in [workflows](workflows/). The editor is at [localhost:15678](http://127.0.0.1:15678). Keep this demo instance bound to loopback. Only trusted workflow editors should have access because the Code nodes read the environment.

| Workflow              | Trigger and result                                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Request notifications | `POST /webhook/lendloop-events`. Checks the signature over the exact request bytes and validates the payload. Stores a mock receipt before acknowledging.                                  |
| Overdue reminders     | Daily at 09:00 UTC, or manual execution. Fetches overdue loans through a signed Convex HTTP request. Stores a mock receipt for each reminder and signs its acknowledgement back to Convex. |

Both directions sign `timestamp + "." + body` with HMAC-SHA256. Signatures are lowercase hex, sent as `X-LendLoop-Signature` with Unix seconds in `X-LendLoop-Timestamp`. A signed request expires after five minutes. A delivery ID names one receipt file, so retrying the same ID cannot create another record. The files simulate delivery; they contain opaque IDs and operational fields only. Real notification providers need idempotency support too.

HTTP calls to Convex retry failed requests. Failed executions remain visible in the n8n editor for seven days. If a reminder fails before acknowledgement, Convex can return the unacknowledged item again that day or issue the next day's reminder if the loan is still overdue.

## Verify a local setup

```sh
node tests/workflows-smoke.mjs .env
```

For a reminder smoke test, first create a synthetic overdue loan in a **local** Convex deployment:

```sh
npx convex run fixtures:overdue '{"lenderSubject":"demo-lender","borrowerSubject":"demo-borrower"}'
node tests/workflows-smoke.mjs .env --overdue
```

The first run verifies signed fetch, mock delivery, and acknowledgement. The second checks that the same loan does not create a duplicate receipt that day. To inspect receipts without opening the workflow execution payload, run `docker compose exec -T n8n ls /home/node/receipts`. To rebuild the exported workflows, run `node n8n/build-workflows.mjs` from the repo root.
