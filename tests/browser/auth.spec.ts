import { test, expect } from "./fixture";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { state } from "./helpers";

test("real Clerk email-code sign-in reaches the board and can sign out", async ({
  page,
}) => {
  await setupClerkTestingToken({ page });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Sign in to lend or borrow", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Email address", exact: true })
    .fill(state().actors.borrower.email);
  const prepared = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.endsWith("/prepare_first_factor") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  expect((await prepared).ok()).toBe(true);
  await page
    .getByRole("textbox", { name: "Enter verification code", exact: true })
    .fill("424242");
  await expect(
    page.getByRole("heading", { name: "Tool board", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open user menu", exact: true })
    .click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Sign in to lend or borrow",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Tool board", exact: true }),
  ).toHaveCount(0);
});
