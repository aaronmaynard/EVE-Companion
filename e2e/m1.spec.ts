import { expect, test } from "@playwright/test";

test("primary navigation works at mobile and desktop widths", async ({ page }) => {
  for (const viewport of [
    { width: 360, height: 800 },
    { width: 1280, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("./");

    const navigation = page.getByRole("navigation", { name: "Primary navigation" });
    await expect(navigation).toBeVisible();
    await expect(navigation.getByRole("link", { name: "Wallet" })).toBeVisible();
    await expect(navigation.getByRole("link", { name: "Settings" })).toBeVisible();
    await navigation.getByRole("link", { name: "Industry" }).click();
    await expect(page.getByRole("heading", { name: "Industry", level: 1 })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  }
});

test("the app shell and manifest are available offline", async ({ page, context }) => {
  await page.goto("./");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  const manifest = await page.evaluate(async () => {
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!manifestLink) {
      throw new Error("The PWA manifest link is missing.");
    }

    const response = await fetch(manifestLink.href);
    if (!response.ok) {
      throw new Error(`The PWA manifest returned HTTP ${response.status}.`);
    }
    return response.json();
  });
  expect(manifest.name).toBe("Eagle Company's Mobile Companion");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === "192x192")).toBe(true);
  expect(manifest.icons.some((icon: { sizes: string }) => icon.sizes === "512x512")).toBe(true);

  await page.getByRole("link", { name: "Industry" }).click();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Industry", level: 1 })).toBeVisible();
});

test("the production build includes a GitHub Pages deep-link fallback", async ({ page }) => {
  const response = await page.request.get("./404.html");
  expect(response.ok()).toBeTruthy();
  await expect(response.text()).resolves.toContain(
    "<title>Eagle Company's Mobile Companion</title>",
  );
});

test("the registered M0 redirect bridges only the authorization code and state to the app", async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("ecmc:sso:app-flow", "1");
  });
  await page.route("**/EVE-Companion/characters", (route) =>
    route.fulfill({ contentType: "text/html", body: "<main>callback received</main>" }),
  );

  await page.goto("./docs/spikes/m0/?code=one-time-code&state=expected-state");
  await expect(page).toHaveURL(/\/EVE-Companion\/characters$/);

  const callback = await page.evaluate(() => {
    const raw = sessionStorage.getItem("ecmc:sso:app-callback");
    return raw ? JSON.parse(raw) : null;
  });
  expect(callback).toEqual({
    code: "one-time-code",
    state: "expected-state",
  });
});
