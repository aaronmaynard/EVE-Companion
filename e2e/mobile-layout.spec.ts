import { expect, test } from "@playwright/test";

const routes = [
  "./wallet",
  "./wallet/wallet-character-ember",
  "./industry",
  "./industry/jobs/research",
  "./industry/courier",
  "./industry/mining",
  "./industry/pi",
  "./industry/pi/character-ember",
  "./industry/pi/character-ember/planet-ember-temperate",
  "./characters",
  "./characters/123456",
  "./notifications",
  "./settings",
];

test("primary and detail screens fit mobile widths without page-level horizontal scrolling", async ({ page }) => {
  test.setTimeout(60_000);

  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 });

    for (const route of routes) {
      await page.goto(route);
      await expect(page.getByRole("main").getByRole("heading", { level: 1 }).first()).toBeVisible();

      const dimensions = await page.evaluate(() => ({
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: document.documentElement.clientWidth,
        bodyWidth: document.body.scrollWidth,
      }));
      expect(dimensions.documentWidth, `${route} at ${width}px`).toBeLessThanOrEqual(dimensions.viewportWidth);
      expect(dimensions.bodyWidth, `${route} at ${width}px`).toBeLessThanOrEqual(dimensions.viewportWidth);

      const shortNavigationTargets = await page
        .getByRole("navigation", { name: "Primary navigation" })
        .getByRole("link")
        .evaluateAll((links) =>
          links
            .map((link) => link.getBoundingClientRect().height)
            .filter((height) => height < 44),
        );
      expect(shortNavigationTargets, `navigation target size at ${width}px`).toEqual([]);

      const shortControls = await page
        .getByRole("main")
        .locator('a[href], button, select, input:not([type="checkbox"]):not([type="radio"]), textarea')
        .evaluateAll((controls) =>
          controls
            .filter((control) => control.getClientRects().length > 0)
            .filter((control) => control.getBoundingClientRect().height < 44)
            .map((control) => control.textContent?.trim() || control.getAttribute("aria-label") || control.tagName),
        );
      expect(shortControls, `main control target size at ${route} and ${width}px`).toEqual([]);
    }
  }
});
