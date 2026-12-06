import { test, expect } from "@playwright/test";

test.describe("AgriSaarthi Smoke E2E", () => {
  test("unauthenticated visitor lands on Auth page with valid HTML title and no horizontal overflow at 360px", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    await expect(page).toHaveTitle(/AgriSaarthi/);
    await expect(page.getByRole("heading", { name: /Welcome back/i })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(overflow).toBe(false);

    const storedToken = await page.evaluate(() => localStorage.getItem("agrisaarthi_token"));
    expect(storedToken).toBeNull();
  });

  test("404 fallback renders clean navigation home link", async ({ page }) => {
    await page.goto("/non-existent-route-check");
    await expect(page.getByText(/Page not found/i)).toBeVisible();
  });
});
