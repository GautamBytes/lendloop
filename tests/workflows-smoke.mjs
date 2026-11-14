import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, createHmac, randomUUID } from "node:crypto";

const envFile = process.argv[2];
if (!envFile)
  throw new Error(
    "Usage: node tests/workflows-smoke.mjs <compose-env-file> [--overdue]",
  );
process.loadEnvFile(envFile);

const secret = process.env.LENDLOOP_WEBHOOK_SECRET;
assert.ok(secret?.length >= 32, "Missing LENDLOOP_WEBHOOK_SECRET");
const port = process.env.LENDLOOP_N8N_PORT ?? "15678";
const webhook = "http://127.0.0.1:" + port + "/webhook/lendloop-events";

function compose(...args) {
  const result = spawnSync(
    "docker",
    ["compose", "--env-file", envFile, ...args],
    {
      encoding: "utf8",
      maxBuffer: 8_388_608,
      timeout: 90_000,
    },
  );
  if (result.error) throw result.error;
  assert.equal(result.status, 0, "Docker command failed: " + args[0]);
  return result.stdout;
}

const event = {
  eventId: "smoke-" + randomUUID(),
  kind: "approved",
  loanId: "smoke-loan",
  recipientId: "smoke-recipient",
};
const body = JSON.stringify(event, null, 2);
const receiptName =
  "event-" + createHash("sha256").update(event.eventId).digest("hex") + ".json";
const receiptPath = "/home/node/receipts/" + receiptName;

async function submit(
  payload,
  { sentAt = Math.floor(Date.now() / 1000), signed = payload } = {},
) {
  const timestamp = String(sentAt);
  const signature = createHmac("sha256", secret)
    .update(timestamp + "." + signed)
    .digest("hex");
  return fetch(webhook, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-LendLoop-Timestamp": timestamp,
      "X-LendLoop-Signature": signature,
    },
    body: payload,
    signal: AbortSignal.timeout(12_000),
  });
}

try {
  const tampered = await submit(body.replace("approved", "declined"), {
    signed: body,
  });
  assert.equal(
    tampered.status,
    401,
    "Tampered bytes must fail signature validation",
  );

  const expired = await submit(body, {
    sentAt: Math.floor(Date.now() / 1000) - 301,
  });
  assert.equal(
    expired.status,
    401,
    "A valid signature outside the replay window must expire",
  );

  const unnecessaryData = await submit(
    JSON.stringify({ ...event, email: "example@example.invalid" }),
  );
  assert.equal(
    unnecessaryData.status,
    400,
    "A signed event with an extra personal field must be rejected",
  );

  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await submit(body);
    assert.equal(
      response.status,
      200,
      "Original delivery and replay must both acknowledge",
    );
    assert.deepEqual(await response.json(), { ok: true });
    const receipt = compose("exec", "-T", "n8n", "cat", receiptPath);
    assert.deepEqual(
      JSON.parse(receipt),
      event,
      "The acknowledgement follows a stored mock receipt",
    );
  }
  console.log(
    "Notification workflow passed signature, freshness, payload, receipt, and replay checks.",
  );
} finally {
  compose("exec", "-T", "n8n", "rm", "-f", receiptPath);
}

if (process.argv.includes("--overdue")) {
  function executeReminder() {
    const output = compose(
      "exec",
      "-T",
      "-e",
      "N8N_RUNNERS_BROKER_PORT=5680",
      "n8n",
      "n8n",
      "execute",
      "--id=lendloop-overdue",
    );
    assert.match(output, /Execution was successful/);
    return output;
  }
  const countReminders = () =>
    Number(
      compose(
        "exec",
        "-T",
        "n8n",
        "sh",
        "-ec",
        'find /home/node/receipts -type f -name "reminder-*.json" | wc -l',
      ).trim(),
    );
  const initialCount = countReminders();
  const firstRun = executeReminder();
  assert.match(
    firstRun,
    /"lastNodeExecuted": "Acknowledge reminders"/,
    "Create at least one overdue approved loan before testing reminders",
  );
  const deliveredCount = countReminders();
  assert.ok(
    deliveredCount > initialCount,
    "Each outstanding reminder has a durable mock receipt",
  );
  const replay = executeReminder();
  assert.match(
    replay,
    /"lastNodeExecuted": "Prepare reminder receipts"/,
    "Convex should return no pending reminders after acknowledgements",
  );
  assert.equal(countReminders(), deliveredCount, "Replay adds no receipts");
  console.log(
    "Overdue workflow passed signed fetch, mock receipt, Convex acknowledgement, and replay checks.",
  );
}
