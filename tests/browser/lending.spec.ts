import { randomUUID } from "node:crypto";
import { test, expect } from "./fixture";
import { signIn, addTool } from "./helpers";

test("lender, borrower and admin complete the full lending journey", async ({
  page,
}) => {
  const name = "Journey drill " + randomUUID().slice(0, 8);
  await signIn(page, "lender");
  await addTool(page, name);
  let card = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await card.getByRole("button", { name: "Edit listing", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("Updated test drill with two batteries.");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(card).toContainText("Updated test drill with two batteries.");

  await signIn(page, "borrower");
  card = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await expect(
    card.getByRole("button", { name: "Edit listing", exact: true }),
  ).toHaveCount(0);
  await expect(
    card.getByRole("button", { name: "Remove", exact: true }),
  ).toHaveCount(0);
  await card
    .getByRole("button", { name: "Request to borrow", exact: true })
    .click();
  await expect(
    page.getByText("Dates use UTC. Both the start and end day are included.", {
      exact: true,
    }),
  ).toBeVisible();
  const today = new Date().toISOString().slice(0, 10);
  await page.getByLabel("From", { exact: true }).fill(today);
  await page.getByLabel("Through", { exact: true }).fill(today);
  await page.getByRole("button", { name: "Send request", exact: true }).click();
  await page.getByRole("button", { name: "My requests", exact: true }).click();
  let loan = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await expect(loan.getByText("Pending", { exact: true })).toBeVisible();

  await signIn(page, "lender");
  await page.getByRole("button", { name: /^Incoming requests/ }).click();
  loan = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await loan.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(loan.getByText("Approved", { exact: true })).toBeVisible();

  await signIn(page, "borrower");
  await page.getByRole("button", { name: "My requests", exact: true }).click();
  loan = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await loan
    .getByRole("button", { name: "Mark as returned", exact: true })
    .click();
  await expect(loan.getByText("Returned", { exact: true })).toBeVisible();

  await signIn(page, "admin");
  await page.getByRole("button", { name: "All loans", exact: true }).click();
  await expect(
    page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name, exact: true }) })
      .getByText("Returned", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Browse tools", exact: true }).click();
  card = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await card.getByRole("button", { name: "Mark trusted", exact: true }).click();
  await expect(card.getByText("Trusted lender", { exact: true })).toBeVisible();
  await card
    .getByRole("button", { name: "Remove trusted status", exact: true })
    .click();
  await expect(card.getByText("Trusted lender", { exact: true })).toHaveCount(
    0,
  );
  await card.getByRole("button", { name: "Remove", exact: true }).click();
  await page
    .getByRole("button", { name: "Remove listing", exact: true })
    .click();
  await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);
});
