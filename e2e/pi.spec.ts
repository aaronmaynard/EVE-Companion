import { expect, test } from "@playwright/test";

test("PI screen shows only live data and fits mobile and desktop widths", async ({ page }) => {
  for (const viewport of [
    { width: 360, height: 800 },
    { width: 1280, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("./industry/pi");
    await expect(page.getByRole("heading", { name: "Planetary industry", level: 1 })).toBeVisible();
    await expect(page.getByText(/No characters are connected/)).toBeVisible();
    await expect(page.getByText(/production forecasts and market estimates are not shown/)).toBeVisible();
    await expect(page.getByText(/Synthetic/i)).toHaveCount(0);
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  }

  await page.goto("./industry/pi/character-ember/planet-ember-temperate");
  await expect(page.getByRole("heading", { name: "Planetary industry", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Colony layout map" })).toHaveCount(0);
});
