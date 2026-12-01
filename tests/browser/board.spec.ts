import { test, expect } from "./fixture";
import AxeBuilder from "@axe-core/playwright";
import { signIn } from "./helpers";

test("search and category filters combine and can be cleared", async ({
  page,
}, testInfo) => {
  await signIn(page, "borrower");
  await page.getByLabel("Search tools", { exact: true }).fill("CORDLESS");
  const grid = page.getByRole("list", { name: "Tools on the board" });
  await expect(grid.getByRole("listitem")).toHaveCount(1);
  await expect(grid).toContainText("Cordless drill");
  await page
    .getByRole("combobox", { name: "Category", exact: true })
    .selectOption("kitchen");
  await expect(
    page.getByText(
      "No tools match these filters. Try another search or clear the filters.",
      { exact: true },
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await expect(grid.getByRole("listitem")).toHaveCount(6);
  await expect(page.getByLabel("Search tools", { exact: true })).toHaveValue(
    "",
  );
  await expect(
    page.getByRole("combobox", { name: "Category", exact: true }),
  ).toHaveValue("all");
  await expect(
    page.getByRole("button", { name: "All loans", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Mark trusted", exact: true }),
  ).toHaveCount(0);
  await testInfo.attach("Board filters", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
});

test("listing dialog supports keyboard focus, cancellation and accessible fields", async ({
  page,
}, testInfo) => {
  await signIn(page, "lender");
  const opener = page.getByRole("button", { name: "List a tool", exact: true });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "List a tool", exact: true });
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel("Tool name", { exact: true })).toBeFocused();
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
  await testInfo.attach("Listing dialog", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(opener).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
