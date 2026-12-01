#!/usr/bin/env node
import { existsSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
let failed = false;
function report(ok, message) {
  console.log(`${ok ? "PASS" : "FAIL"} ${message}`);
  if (!ok) failed = true;
}
const major = Number(process.versions.node.split(".")[0]);
report(major >= 22, "Node.js 22 or later");

const appUrl = process.env.LENDLOOP_APP_URL ?? "http://localhost:3000";
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const secretKey = process.env.CLERK_SECRET_KEY;
report(
  Boolean(publishableKey && secretKey),
  "Clerk client and server keys are configured",
);
report(Boolean(convexUrl), "Convex client URL is configured");

try {
  const url = new URL(appUrl);
  report(
    ["http:", "https:"].includes(url.protocol),
    "Application origin uses HTTP(S)",
  );
  report(
    !["127.0.0.1", "[::1]"].includes(url.hostname),
    "Local verification uses canonical localhost for Clerk rewrites",
  );
  const response = await fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
  });
  report(response.ok, `Application responds successfully (${response.status})`);
} catch {
  report(
    false,
    "Application did not respond; start npm run dev using localhost",
  );
}

if (convexUrl) {
  try {
    const client = new ConvexHttpClient(convexUrl, {
      fetch: (input, init) =>
        fetch(input, { ...init, signal: AbortSignal.timeout(8000) }),
    });
    const tools = await client.query(
      makeFunctionReference("board:publicListings"),
    );
    report(
      Array.isArray(tools) &&
        tools.every(
          (tool) =>
            tool &&
            typeof tool.id === "string" &&
            typeof tool.name === "string" &&
            typeof tool.category === "string" &&
            Object.keys(tool).length === 3,
        ),
      "Convex public catalog responds with only id, name and category",
    );
  } catch {
    report(false, "Convex catalog unavailable; check convex dev and its URL");
  }
}

if (publishableKey) {
  try {
    if (!/^pk_(test|live)_/.test(publishableKey))
      throw new Error("Invalid key");
    const host = Buffer.from(
      publishableKey.replace(/^pk_(test|live)_/, ""),
      "base64",
    )
      .toString()
      .replace(/\$$/, "");
    if (!/^[a-z0-9.-]+$/i.test(host)) throw new Error("Invalid issuer");
    const response = await fetch(`https://${host}/.well-known/jwks.json`, {
      signal: AbortSignal.timeout(8000),
    });
    report(response.ok, "Clerk public signing keys are reachable");
  } catch {
    report(false, "Clerk signing keys unavailable; check the publishable key");
  }
}

const n8nPort = process.env.LENDLOOP_N8N_PORT ?? "15678";
try {
  const response = await fetch(`http://localhost:${n8nPort}/healthz`, {
    signal: AbortSignal.timeout(5000),
  });
  report(response.ok, "n8n health endpoint is ready");
} catch {
  report(false, "n8n unavailable; start the documented Compose services");
}
process.exitCode = failed ? 1 : 0;
