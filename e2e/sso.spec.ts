import { expect, test } from "@playwright/test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { requestedScopes } from "../src/features/characters/ssoScopes";

test("refreshes access across tabs without persisting access tokens", async ({
  page,
}) => {
  const clientId = "8073f6b88ac24b3e844762dcea0c4e31";
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const publicJwk = {
    ...(await exportJWK(publicKey)),
    kid: "integration-test-key",
    alg: "RS256",
    use: "sig",
  };
  const accessToken = await new SignJWT({
    aud: [clientId, "EVE Online"],
    name: "Synthetic Capsuleer",
    scp: ["publicData", ...requestedScopes].join(" "),
  })
    .setProtectedHeader({ alg: "RS256", kid: "integration-test-key" })
    .setIssuer("https://login.eveonline.com")
    .setSubject("CHARACTER:EVE:123456")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);
  const refreshedAccessToken = await new SignJWT({
    aud: [clientId, "EVE Online"],
    name: "Synthetic Capsuleer",
    scp: ["publicData", ...requestedScopes].join(" "),
  })
    .setProtectedHeader({ alg: "RS256", kid: "integration-test-key" })
    .setIssuer("https://login.eveonline.com")
    .setSubject("CHARACTER:EVE:123456")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);
  let refreshCount = 0;
  const skillAccessTokens: string[] = [];

  await page.context().route(
    "https://login.eveonline.com/.well-known/oauth-authorization-server",
    (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          issuer: "https://login.eveonline.com",
          authorization_endpoint: "https://login.eveonline.com/v2/oauth/authorize",
          token_endpoint: "https://login.eveonline.com/v2/oauth/token",
          jwks_uri: "https://login.eveonline.com/oauth/jwks",
          code_challenge_methods_supported: ["S256"],
        }),
      }),
  );
  await page.context().route("https://login.eveonline.com/v2/oauth/authorize**", async (route) => {
    const authorization = new URL(route.request().url());
    expect(authorization.searchParams.get("scope")).toBe(requestedScopes.join(" "));
    const redirectUri = authorization.searchParams.get("redirect_uri");
    const callback = new URL(redirectUri ?? "");
    callback.searchParams.set("code", "one-time-test-code");
    callback.searchParams.set("state", authorization.searchParams.get("state") ?? "");
    await route.fulfill({ status: 302, headers: { location: callback.toString() } });
  });
  await page.context().route("https://login.eveonline.com/v2/oauth/token", async (route) => {
    const requestBody = new URLSearchParams(route.request().postData() ?? "");
    if (requestBody.get("grant_type") === "refresh_token") {
      refreshCount += 1;
      expect(requestBody.get("refresh_token")).toBe("initial-refresh-token");
      expect(requestBody.get("client_id")).toBe(clientId);
      expect(requestBody.has("client_secret")).toBe(false);
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          access_token: refreshedAccessToken,
          refresh_token: "rotated-refresh-token",
          token_type: "Bearer",
        }),
      });
      return;
    }
    expect(requestBody.get("code_verifier")).toBeTruthy();
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        access_token: accessToken,
        refresh_token: "initial-refresh-token",
        token_type: "Bearer",
      }),
    });
  });
  await page.context().route("https://login.eveonline.com/oauth/jwks", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ keys: [publicJwk] }),
    }),
  );
  await page.context().route(
    (url) =>
      url.hostname === "esi.evetech.net" &&
      url.pathname === "/latest/characters/123456/skills",
    async (route) => {
      skillAccessTokens.push(route.request().headers().authorization ?? "");
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          skills: [{ skill_id: 1 }, { skill_id: 2 }, { skill_id: 3 }],
          total_sp: 15400,
        }),
      });
    },
  );
  await page.context().route(
    (url) =>
      url.hostname === "esi.evetech.net" &&
      [
        "/latest/characters/123456",
        "/latest/corporations/501",
        "/latest/characters/123456/planets",
        "/latest/universe/planets/40009077",
        "/latest/characters/123456/planets/40009077",
        "/latest/universe/names",
        "/latest/universe/types/34/",
        "/latest/universe/types/3061/",
      ].includes(url.pathname),
    async (route) => {
      const { pathname } = new URL(route.request().url());
      const responses: Record<string, unknown> = {
        "/latest/characters/123456": { name: "Synthetic Capsuleer", corporation_id: 501 },
        "/latest/corporations/501": { name: "Synthetic Corporation", ticker: "SYN" },
        "/latest/characters/123456/planets": [{
          planet_id: 40009077,
          planet_type: "barren",
          solar_system_id: 30000142,
          last_update: "2026-12-23T00:00:00.000Z",
          num_pins: 1,
          upgrade_level: 5,
        }],
        "/latest/universe/planets/40009077": {
          name: "Jita I",
          planet_id: 40009077,
          system_id: 30000142,
          type_id: 2016,
        },
        "/latest/characters/123456/planets/40009077": {
          pins: [{
            pin_id: 6001,
            type_id: 3061,
            latitude: 0.1,
            longitude: 0.2,
            contents: [{ type_id: 34, amount: 500 }],
            extractor_details: {
              product_type_id: 34,
              qty_per_cycle: 10,
              cycle_time: 3600,
              head_radius: 0.01,
              heads: [{ head_id: 1, latitude: 0.2, longitude: 0.3 }],
            },
          }],
          links: [],
          routes: [],
        },
      };
      if (pathname === "/latest/universe/names") {
        expect(route.request().method()).toBe("POST");
        const ids = route.request().postDataJSON() as number[];
        const names = [
          { id: 2016, name: "Planet (Barren)" },
          { id: 30000142, name: "Jita" },
          { id: 3061, name: "Ice Extractor Control Unit" },
          { id: 34, name: "Tritanium" },
        ].filter(({ id }) => ids.includes(id));
        await route.fulfill({ contentType: "application/json", body: JSON.stringify(names) });
        return;
      }
      if (pathname === "/latest/universe/types/34/") {
        await route.fulfill({ contentType: "application/json", body: JSON.stringify({ volume: 0.01 }) });
        return;
      }
      if (pathname === "/latest/universe/types/3061/") {
        await route.fulfill({ contentType: "application/json", body: JSON.stringify({ capacity: 500 }) });
        return;
      }
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(responses[pathname]),
      });
    },
  );

  await page.goto("./characters");
  await page.getByRole("button", { name: "Connect a character" }).click();
  await expect(page.getByRole("heading", { name: "Synthetic Capsuleer" })).toBeVisible();
  await expect(page.getByText(/Live ESI: 3 skills/)).toBeVisible();

  const savedSession = await page.evaluate(() => {
    const raw = sessionStorage.getItem("ecmc:sso:character-sessions");
    return raw ? JSON.parse(raw) : [];
  });
  expect(savedSession).toHaveLength(1);
  expect(savedSession[0]).not.toHaveProperty("refreshToken");
  expect(savedSession[0].accessToken).toBe(accessToken);
  expect(await page.evaluate(() => {
    const raw = localStorage.getItem("ecmc:sso:refresh-tokens");
    return raw ? JSON.parse(raw) : [];
  })).toEqual([{
    characterId: "123456",
    characterName: "Synthetic Capsuleer",
    refreshToken: "initial-refresh-token",
  }]);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("./industry/pi/123456/40009077");
  await expect(page.getByRole("heading", { name: "Jita I" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ice Extractor Control Unit" })).toBeVisible();
  const storedTritanium = page.getByRole("listitem").filter({ hasText: "500 units" });
  await expect(storedTritanium.getByText("Tritanium")).toBeVisible();
  await expect(storedTritanium).toBeVisible();
  await expect(page.getByText("#1 (0.2, 0.3)")).toBeVisible();
  await expect(page.getByRole("img", { name: "Planet (Barren) planet portrait" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Synthetic Capsuleer character portrait" })).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);

  const resumedPage = await page.context().newPage();
  await resumedPage.goto("./characters");
  await expect(resumedPage.getByText(/Live ESI: 3 skills/)).toBeVisible();
  expect(refreshCount).toBe(1);
  expect(skillAccessTokens).toContain(`Bearer ${accessToken}`);
  expect(skillAccessTokens).toContain(`Bearer ${refreshedAccessToken}`);
  expect(await resumedPage.evaluate(() => {
    const raw = sessionStorage.getItem("ecmc:sso:character-sessions");
    return raw ? JSON.parse(raw) : [];
  })).toEqual([expect.objectContaining({
    characterId: "123456",
    accessToken: refreshedAccessToken,
  })]);
  expect(await resumedPage.evaluate(() => {
    const raw = localStorage.getItem("ecmc:sso:refresh-tokens");
    return raw ? JSON.parse(raw) : [];
  })).toEqual([{
    characterId: "123456",
    characterName: "Synthetic Capsuleer",
    refreshToken: "rotated-refresh-token",
  }]);

  await resumedPage.getByRole("button", { name: "Remove Synthetic Capsuleer from this tab" }).click();
  await expect(resumedPage.getByText("No characters are connected in this tab.")).toBeVisible();
  await expect(
    resumedPage.evaluate(() => sessionStorage.getItem("ecmc:sso:character-sessions")),
  ).resolves.toBeNull();
  await expect(
    resumedPage.evaluate(() => localStorage.getItem("ecmc:sso:refresh-tokens")),
  ).resolves.toBeNull();
});
