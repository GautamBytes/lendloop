import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { removeActors } from "./actors.mjs";

for (const file of [process.env.LENDLOOP_ENV_FILE, ".env.local"]) {
  if (file && existsSync(file)) process.loadEnvFile(file);
}
const file = resolve(".e2e/run.json");
if (existsSync(file)) {
  const state = JSON.parse(await readFile(file, "utf8"));
  if (
    !/^[a-f0-9]{12}$/.test(state.runId) ||
    state.project !== `lendloop-e2e-${state.runId}`
  ) {
    throw new Error("Refusing cleanup outside this browser-test run.");
  }
  await removeActors(state);
  const args = [
    "compose",
    "-p",
    state.project,
    "--env-file",
    state.envFile,
    "down",
    "--volumes",
  ];
  await promisify(execFile)("docker", args, { timeout: 30_000 });
  console.log("Browser-test users and Docker resources cleaned up.");
}
