import { test as base } from "@playwright/test";
import { format } from "node:util";
import { redactLog } from "../../scripts/browser/redact.mjs";

export const test = base.extend<{ settledRoutes: void }, { safeLogs: void }>({
  safeLogs: [
    async ({}, run) => {
      const original = {
        log: console.log,
        info: console.info,
        warn: console.warn,
        error: console.error,
        debug: console.debug,
      };
      for (const method of ["log", "info", "warn", "error", "debug"] as const) {
        console[method] = (...args: unknown[]) =>
          original[method](redactLog(format(...args)));
      }
      try {
        await run();
      } finally {
        Object.assign(console, original);
      }
    },
    { scope: "worker", auto: true },
  ],
  settledRoutes: [
    async ({ context }, run, testInfo) => {
      try {
        await run();
      } finally {
        await context.unrouteAll({ behavior: "wait" });
        for (const error of testInfo.errors) {
          if (error.message) error.message = redactLog(error.message);
          if (error.stack) error.stack = redactLog(error.stack);
          if (error.value) error.value = redactLog(error.value);
        }
      }
    },
    { auto: true },
  ],
});
export { expect } from "@playwright/test";
