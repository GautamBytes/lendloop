import { test, expect } from "./fixture";
import { seedOverdue, signIn, verifyReminderWorkflow } from "./helpers";

test("overdue loans show reminder activity and can be returned", async ({
  page,
}) => {
  await seedOverdue();
  await signIn(page, "borrower");
  await page.getByRole("button", { name: "My requests", exact: true }).click();
  const overdue = page
    .getByRole("listitem")
    .filter({ has: page.getByText("Overdue", { exact: true }) });
  await expect(overdue).toHaveCount(1);
  await verifyReminderWorkflow();
  await expect(overdue).toContainText("Last reminder sent");
  await overdue
    .getByRole("button", { name: "Mark as returned", exact: true })
    .click();
  await expect(page.getByText("Overdue", { exact: true })).toHaveCount(0);
  await signIn(page, "admin");
  const card = page.getByRole("listitem").filter({
    has: page.getByRole("heading", {
      name: "Fixture hedge trimmer",
      exact: true,
    }),
  });
  await expect(card.getByText("Available", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Remove", exact: true }).click();
  await page
    .getByRole("button", { name: "Remove listing", exact: true })
    .click();
});
