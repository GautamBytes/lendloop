import { cp, rm, mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { createActors, removeActors } from "./actors.mjs";
import { assertFreePort, command, launch, stop, waitFor } from "./runtime.mjs";

const exec = promisify(execFile);
const root = process.cwd();
for (const file of [process.env.LENDLOOP_ENV_FILE, ".env.local"]) {
  if (file && existsSync(file)) process.loadEnvFile(file);
}
const publishableKey =
  process.env.CLERK_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (
  !publishableKey?.startsWith("pk_test_") ||
  !process.env.CLERK_SECRET_KEY?.startsWith("sk_test_")
) {
  throw new Error(
    "Set Clerk development keys. Browser tests never run with production credentials.",
  );
}
const ports = { app: 3400, convex: 3440, site: 3441, n8n: 3456 };
for (const port of Object.values(ports)) await assertFreePort(port);
const runId = randomBytes(6).toString("hex");
const privateDir = join(root, ".e2e");
await mkdir(privateDir, { recursive: true, mode: 0o700 });
const backendDir = await mkdtemp(join(tmpdir(), "lendloop-browser-"));
const state = {
  runId,
  project: `lendloop-e2e-${runId}`,
  backendDir,
  appUrl: `http://localhost:${ports.app}`,
  convexUrl: `http://127.0.0.1:${ports.convex}`,
  actors: {},
  envFile: join(privateDir, "compose.env"),
};
const statePath = join(privateDir, "run.json");
async function saveState() {
  await writeFile(statePath, JSON.stringify(state, null, 2), { mode: 0o600 });
}
await saveState();
let backend;
let frontend;
let dockerStarted = false;
let closing;
const composeArgs = [
  "compose",
  "-p",
  state.project,
  "-f",
  join(root, "compose.yaml"),
];
if (process.platform === "linux") {
  const override = join(privateDir, "compose.override.yaml");
  await writeFile(
    override,
    'services:\n  n8n:\n    extra_hosts:\n      - "host.docker.internal:host-gateway"\n',
  );
  composeArgs.push("-f", override);
}
composeArgs.push("--env-file", state.envFile);

async function cleanup() {
  if (closing) return closing;
  closing = (async () => {
    await stop(frontend);
    await stop(backend);
    if (dockerStarted) {
      try {
        await exec("docker", [...composeArgs, "down", "--volumes"], {
          timeout: 30_000,
        });
      } finally {
        await removeActors(state);
      }
    } else {
      await removeActors(state);
    }
    await rm(backendDir, { recursive: true, force: true });
  })();
  return closing;
}
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () =>
    cleanup().then(
      () => process.exit(0),
      () => process.exit(1),
    ),
  );
}

try {
  state.actors = await createActors(runId, async (actors) => {
    state.actors = actors;
    await saveState();
  });
  await saveState();
  await cp(join(root, "convex"), join(backendDir, "convex"), {
    recursive: true,
  });
  await cp(join(root, "package.json"), join(backendDir, "package.json"));
  await symlink(
    join(root, "node_modules"),
    join(backendDir, "node_modules"),
    "dir",
  );
  const cli = join(root, "node_modules/convex/bin/main.js");
  const backendEnv = { ...process.env, CONVEX_AGENT_MODE: "anonymous" };
  for (const key of [
    "CONVEX_DEPLOYMENT",
    "CONVEX_DEPLOY_KEY",
    "CONVEX_SELF_HOSTED_URL",
    "CONVEX_SELF_HOSTED_ADMIN_KEY",
    "CLERK_SECRET_KEY",
  ])
    delete backendEnv[key];
  backend = launch(
    process.execPath,
    [
      cli,
      "dev",
      "--local-cloud-port",
      String(ports.convex),
      "--local-site-port",
      String(ports.site),
      "--typecheck",
      "disable",
      "--codegen",
      "disable",
      "--tail-logs",
      "disable",
    ],
    {
      cwd: backendDir,
      env: backendEnv,
      log: join(privateDir, "convex.log"),
    },
  );
  await waitFor(
    async () =>
      existsSync(join(backendDir, ".env.local")) &&
      (
        await fetch(state.convexUrl + "/version", {
          signal: AbortSignal.timeout(2000),
        })
      ).ok,
    "the isolated Convex backend",
  );
  const secret = randomBytes(32).toString("hex");
  const issuer =
    "https://" +
    Buffer.from(publishableKey.slice("pk_test_".length), "base64")
      .toString()
      .replace(/\$$/, "");
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(issuer))
    throw new Error("Invalid Clerk development issuer.");
  for (const [name, value] of [
    ["CLERK_JWT_ISSUER_DOMAIN", issuer],
    ["LENDLOOP_ADMIN_SUBJECTS", state.actors.admin.id],
    ["LENDLOOP_WEBHOOK_SECRET", secret],
    [
      "N8N_WEBHOOK_URL",
      `http://127.0.0.1:${ports.n8n}/webhook/lendloop-events`,
    ],
  ])
    await exec(process.execPath, [cli, "env", "set", name, value], {
      cwd: backendDir,
      env: backendEnv,
    });
  const localClient = new ConvexHttpClient(state.convexUrl, {
    fetch: (input, init) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(2000) }),
  });
  await waitFor(async () => {
    await localClient.query(makeFunctionReference("board:publicListings"), {});
    return true;
  }, "the deployed Convex catalog");
  await exec(
    process.execPath,
    [
      cli,
      "run",
      "fixtures:seed",
      JSON.stringify({ ownerSubject: state.actors.lender.id }),
    ],
    { cwd: backendDir, env: backendEnv },
  );
  await writeFile(
    state.envFile,
    [
      `COMPOSE_PROJECT_NAME=${state.project}`,
      `LENDLOOP_N8N_PORT=${ports.n8n}`,
      `LENDLOOP_CONVEX_SITE_URL=http://host.docker.internal:${ports.site}`,
      `LENDLOOP_WEBHOOK_SECRET=${secret}`,
      `N8N_ENCRYPTION_KEY=${randomBytes(32).toString("hex")}`,
    ].join("\n") + "\n",
    { mode: 0o600 },
  );
  dockerStarted = true;
  for (const args of [
    [
      "run",
      "--rm",
      "--no-deps",
      "n8n",
      "import:workflow",
      "--separate",
      "--input=/workflows",
    ],
    [
      "run",
      "--rm",
      "--no-deps",
      "n8n",
      "publish:workflow",
      "--id=lendloop-events",
    ],
    [
      "run",
      "--rm",
      "--no-deps",
      "n8n",
      "publish:workflow",
      "--id=lendloop-overdue",
    ],
    ["up", "-d"],
  ])
    await command(
      "docker",
      [...composeArgs, ...args],
      { cwd: root, env: process.env, log: join(privateDir, "n8n.log") },
      "n8n setup",
    );
  await waitFor(
    async () =>
      (
        await fetch(`http://localhost:${ports.n8n}/healthz`, {
          signal: AbortSignal.timeout(2000),
        })
      ).ok,
    "n8n health",
  );
  const frontendEnv = {
    ...process.env,
    NEXT_PUBLIC_CONVEX_URL: state.convexUrl,
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: publishableKey,
    LENDLOOP_BUILD_DIR: ".next-browser",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const next = join(root, "node_modules/next/dist/bin/next");
  await command(
    process.execPath,
    [next, "build"],
    { cwd: root, env: frontendEnv, log: join(privateDir, "frontend.log") },
    "the browser-test production build",
  );
  frontend = launch(
    process.execPath,
    [next, "start", "--hostname", "localhost", "--port", String(ports.app)],
    { cwd: root, env: frontendEnv, log: join(privateDir, "frontend.log") },
  );
  await waitFor(
    async () =>
      (await fetch(state.appUrl, { signal: AbortSignal.timeout(5000) })).ok,
    "the production frontend",
  );
  console.log("Browser stack ready with real Clerk, isolated Convex and n8n.");
  await new Promise((resolve) => frontend.once("exit", resolve));
  if (!closing) throw new Error("Browser-test frontend exited unexpectedly.");
} catch (error) {
  await cleanup();
  throw error;
}
