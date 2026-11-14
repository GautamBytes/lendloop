import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { format } from "prettier";

const receiptDirectory = "/home/node/receipts";
const secretConfig = `const crypto = require("crypto");
const secret = $env.LENDLOOP_WEBHOOK_SECRET;
if (typeof secret !== "string" || secret.length < 32) {
  throw new Error("LENDLOOP_WEBHOOK_SECRET must contain at least 32 characters");
}`;

const receiptOutput = `function receiptOutput(type, id, record) {
  const key = crypto.createHash("sha256").update(id).digest("hex");
  return {
    json: { receiptPath: "${receiptDirectory}/" + type + "-" + key + ".json" },
    binary: {
      receipt: {
        data: Buffer.from(JSON.stringify(record) + "\\n", "utf8").toString("base64"),
        mimeType: "application/json",
      },
    },
  };
}`;

const isOpaqueId = `function isOpaqueId(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}`;

const verifyEvent = `${secretConfig}
${receiptOutput}
${isOpaqueId}

const input = $input.first();
const headers = input.json.headers ?? {};
const timestamp = headers["x-lendloop-timestamp"];
const signature = headers["x-lendloop-signature"];
const rawBody = input.binary?.data?.data;
const reject = (responseCode, message) => [{ json: { accepted: false, responseCode, message } }];
if (typeof timestamp !== "string" || !/^\\d{10}$/.test(timestamp) ||
    Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300 ||
    typeof signature !== "string" || !/^[a-f0-9]{64}$/.test(signature) ||
    typeof rawBody !== "string") {
  return reject(401, "Invalid or expired signature");
}

const rawBytes = Buffer.from(rawBody, "base64");
const expected = crypto.createHmac("sha256", secret).update(timestamp + ".").update(rawBytes).digest();
if (!crypto.timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
  return reject(401, "Invalid or expired signature");
}

let event;
try {
  event = JSON.parse(rawBytes.toString("utf8"));
} catch {
  return reject(400, "Invalid event");
}

if (!event || Object.keys(event).length !== 4 ||
    !isOpaqueId(event.eventId) || !isOpaqueId(event.loanId) || !isOpaqueId(event.recipientId) ||
    !["pending", "approved", "declined", "returned"].includes(event.kind)) {
  return reject(400, "Invalid event");
}

const output = receiptOutput("event", event.eventId, {
  eventId: event.eventId,
  loanId: event.loanId,
  kind: event.kind,
  recipientId: event.recipientId,
});
return [{ ...output, json: { ...output.json, accepted: true } }];`;

const signRequest = `${secretConfig}
const baseUrl = $env.LENDLOOP_CONVEX_SITE_URL;
if (typeof baseUrl !== "string" || !/^https?:\\/\\/[^/?#@\\s]+\\/?$/.test(baseUrl)) {
  throw new Error("LENDLOOP_CONVEX_SITE_URL must be an HTTP(S) origin");
}
function signedRequest(path, payload) {
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = crypto.createHmac("sha256", secret).update(timestamp + "." + body).digest("hex");
  return { json: { url: baseUrl.replace(/\\/$/, "") + path, body, timestamp, signature } };
}`;

const prepareReminders = `const crypto = require("crypto");
${receiptOutput}
${isOpaqueId}

const reminders = $input.first().json.reminders;
if (!Array.isArray(reminders)) throw new Error("Convex returned an invalid reminders batch");
return reminders.map((reminder) => {
  if (!reminder || Object.keys(reminder).length !== 4 ||
      !isOpaqueId(reminder.reminderId) || !isOpaqueId(reminder.loanId) ||
      !isOpaqueId(reminder.recipientId) ||
      typeof reminder.dueDate !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(reminder.dueDate)) {
    throw new Error("Convex returned an invalid overdue reminder");
  }
  const output = receiptOutput("reminder", reminder.reminderId, {
    reminderId: reminder.reminderId,
    loanId: reminder.loanId,
    recipientId: reminder.recipientId,
    dueDate: reminder.dueDate,
  });
  return { ...output, json: { ...output.json, reminderId: reminder.reminderId } };
});`;

const types = {
  code: ["code", 2],
  http: ["httpRequest", 4.2],
  write: ["readWriteFile", 1],
  respond: ["respondToWebhook", 1.4],
  if: ["if", 2.2],
  webhook: ["webhook", 2.1],
  schedule: ["scheduleTrigger", 1.2],
  manual: ["manualTrigger", 1],
};

function node(kind, name, x, y, parameters, options = {}) {
  const [type, typeVersion] = types[kind];
  const id = createHash("sha256").update(name).digest("hex").slice(0, 24);
  return {
    parameters,
    id,
    name,
    type: "n8n-nodes-base." + type,
    typeVersion,
    position: [x, y],
    ...options,
  };
}

const retry = { retryOnFail: true, maxTries: 3, waitBetweenTries: 1000 };

function code(name, x, y, jsCode) {
  return node("code", name, x, y, { jsCode });
}

function receipt(name, x, y) {
  return node(
    "write",
    name,
    x,
    y,
    {
      operation: "write",
      fileName: "={{ $json.receiptPath }}",
      dataPropertyName: "receipt",
      options: {},
    },
    retry,
  );
}

function http(name, x, y) {
  return node(
    "http",
    name,
    x,
    y,
    {
      method: "POST",
      url: "={{ $json.url }}",
      sendHeaders: true,
      headerParameters: {
        parameters: [
          { name: "X-LendLoop-Timestamp", value: "={{ $json.timestamp }}" },
          { name: "X-LendLoop-Signature", value: "={{ $json.signature }}" },
        ],
      },
      sendBody: true,
      contentType: "raw",
      rawContentType: "application/json",
      body: "={{ $json.body }}",
      options: {
        timeout: 5000,
        redirect: { redirect: { followRedirects: false } },
      },
    },
    retry,
  );
}

function respond(name, x, y, responseBody, responseCode) {
  return node("respond", name, x, y, {
    respondWith: "json",
    responseBody,
    options: { responseCode },
  });
}

function edge(node) {
  return [{ node, type: "main", index: 0 }];
}

function workflow(id, name, nodes, routes) {
  return {
    id,
    name,
    active: false,
    nodes,
    connections: Object.fromEntries(
      routes.map(([from, ...targets]) => [from, { main: targets.map(edge) }]),
    ),
    settings: {
      executionOrder: "v1",
      timezone: "Etc/UTC",
      saveManualExecutions: true,
    },
    pinData: {},
    tags: [],
  };
}

const events = workflow(
  "lendloop-events",
  "LendLoop · Borrow request notifications",
  [
    node(
      "webhook",
      "Borrow request event",
      0,
      0,
      {
        httpMethod: "POST",
        path: "lendloop-events",
        responseMode: "responseNode",
        options: { rawBody: true },
      },
      { webhookId: "4f14c523-c14b-473f-823d-f281965d0f27" },
    ),
    code("Verify signed event", 240, 0, verifyEvent),
    node("if", "Event accepted?", 480, 0, {
      conditions: {
        options: { caseSensitive: true, typeValidation: "strict", version: 2 },
        conditions: [
          {
            id: "event-accepted",
            leftValue: "={{ $json.accepted }}",
            operator: { type: "boolean", operation: "true", singleValue: true },
          },
        ],
        combinator: "and",
      },
    }),
    receipt("Record event delivery", 720, -100),
    respond("Acknowledge event", 960, -100, '{"ok":true}', 200),
    respond(
      "Reject event",
      720,
      100,
      "={{ { error: $json.message } }}",
      "={{ $json.responseCode }}",
    ),
  ],
  [
    ["Borrow request event", "Verify signed event"],
    ["Verify signed event", "Event accepted?"],
    ["Event accepted?", "Record event delivery", "Reject event"],
    ["Record event delivery", "Acknowledge event"],
  ],
);

const overdue = workflow(
  "lendloop-overdue",
  "LendLoop · Overdue reminders",
  [
    node("schedule", "Daily at 09:00 UTC", 0, -90, {
      rule: {
        interval: [
          {
            field: "days",
            daysInterval: 1,
            triggerAtHour: 9,
            triggerAtMinute: 0,
          },
        ],
      },
    }),
    node("manual", "Run reminder check now", 0, 90, {}),
    code(
      "Sign overdue request",
      240,
      0,
      `${signRequest}
return [signedRequest("/automation/overdue", {})];`,
    ),
    http("Fetch overdue reminders", 480, 0),
    code("Prepare reminder receipts", 720, 0, prepareReminders),
    receipt("Record reminder deliveries", 960, 0),
    code(
      "Sign reminder acknowledgements",
      1200,
      0,
      `${signRequest}
return $input.all().map(({ json }) => signedRequest("/automation/reminder-delivered", {
  reminderId: json.reminderId,
}));`,
    ),
    http("Acknowledge reminders", 1440, 0),
  ],
  [
    ["Daily at 09:00 UTC", "Sign overdue request"],
    ["Run reminder check now", "Sign overdue request"],
    ["Sign overdue request", "Fetch overdue reminders"],
    ["Fetch overdue reminders", "Prepare reminder receipts"],
    ["Prepare reminder receipts", "Record reminder deliveries"],
    ["Record reminder deliveries", "Sign reminder acknowledgements"],
    ["Sign reminder acknowledgements", "Acknowledge reminders"],
  ],
);

for (const [name, value] of [
  ["request-notifications", events],
  ["overdue-reminders", overdue],
]) {
  writeFileSync(
    new URL("./workflows/" + name + ".json", import.meta.url),
    await format(JSON.stringify(value), { parser: "json" }),
  );
}
