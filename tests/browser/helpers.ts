import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, type Page } from "@playwright/test";

const exec = promisify(execFile);
export type Role = "lender" | "borrower" | "admin";
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function actor(value: unknown) {
  if (
    !record(value) ||
    typeof value.id !== "string" ||
    typeof value.email !== "string"
  )
    throw new Error("Invalid browser-test actor.");
  return { id: value.id, email: value.email };
}
export function state() {
  const value: unknown = JSON.parse(readFileSync(".e2e/run.json", "utf8"));
  if (
    !record(value) ||
    !record(value.actors) ||
    typeof value.runId !== "string" ||
    typeof value.backendDir !== "string" ||
    typeof value.envFile !== "string" ||
    typeof value.project !== "string"
  )
    throw new Error("Browser stack has not produced valid run metadata.");
  return {
    backendDir: value.backendDir,
    envFile: value.envFile,
    project: value.project,
    actors: {
      lender: actor(value.actors.lender),
      borrower: actor(value.actors.borrower),
      admin: actor(value.actors.admin),
    },
  };
}
export async function signIn(page: Page, role: Role) {
  await setupClerkTestingToken({ page });
  await page.goto("/");
  await clerk.loaded({ page });
  await expect(
    page.getByRole("button", { name: "Open user menu", exact: true }).or(
      page.getByRole("button", {
        name: "Sign in to lend or borrow",
        exact: true,
      }),
    ),
  ).toBeVisible();
  if (
    await page
      .getByRole("button", { name: "Open user menu", exact: true })
      .isVisible()
  ) {
    await clerk.signOut({ page });
    await expect(
      page.getByRole("button", {
        name: "Sign in to lend or borrow",
        exact: true,
      }),
    ).toBeVisible();
  }
  await clerk.signIn({ page, emailAddress: state().actors[role].email });
  await expect(
    page.getByRole("heading", { name: "Tool board", exact: true }),
  ).toBeVisible();
}
export async function addTool(page: Page, name: string) {
  await page.getByRole("button", { name: "List a tool", exact: true }).click();
  await page.getByLabel("Tool name", { exact: true }).fill(name);
  await page
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("A test drill with a battery and charger.");
  await page.getByRole("button", { name: "List tool", exact: true }).click();
  await expect(page.getByText("Tool listed.", { exact: true })).toBeVisible();
}
export async function seedOverdue() {
  const run = state();
  await exec(
    process.execPath,
    [
      join(process.cwd(), "node_modules/convex/bin/main.js"),
      "run",
      "fixtures:overdue",
      JSON.stringify({
        lenderSubject: run.actors.lender.id,
        borrowerSubject: run.actors.borrower.id,
      }),
    ],
    {
      cwd: run.backendDir,
      env: { ...process.env, CONVEX_AGENT_MODE: "anonymous" },
      timeout: 30_000,
    },
  );
}
export async function verifyReminderWorkflow() {
  const run = state();
  const result = await exec(
    process.execPath,
    ["tests/workflows-smoke.mjs", run.envFile, "--overdue"],
    {
      env: { ...process.env, COMPOSE_PROJECT_NAME: run.project },
      timeout: 45_000,
    },
  );
  expect(result.stdout).toContain("Overdue workflow passed");
}
