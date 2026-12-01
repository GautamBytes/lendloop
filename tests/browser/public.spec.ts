import { test, expect } from "./fixture";
import AxeBuilder from "@axe-core/playwright";

test("public catalog shows tool names and categories without private details", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Cordless drill", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Sign in to lend or borrow",
      exact: true,
    }),
  ).toBeVisible();
  const catalog = page.getByRole("list", { name: "Available tools" });
  await expect(catalog.getByRole("listitem")).toHaveCount(6);
  await expect(catalog).not.toContainText("18 V drill");
  await expect(catalog).not.toContainText("Trusted lender");
  await expect(
    page.getByRole("heading", { name: "Tool board", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "All loans", exact: true }),
  ).toHaveCount(0);
});

test("public page fits the viewport and has no WCAG A/AA violations", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Cordless drill", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
});
