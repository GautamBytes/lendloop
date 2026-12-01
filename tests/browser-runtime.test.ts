import { spawn } from "node:child_process";
import { once } from "node:events";
import { expect, it } from "vitest";
import { stop } from "../scripts/browser/runtime.mjs";

it("cleanup accepts a child that already exited from a signal", async () => {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {
    stdio: "ignore",
  });
  await once(child, "spawn");
  child.kill("SIGTERM");
  await once(child, "exit");
  expect(child.signalCode).toBe("SIGTERM");
  await stop(child);
}, 1000);
