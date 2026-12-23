import { expect, test } from "@playwright/test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { requestedScopes } from "../src/features/characters/ssoScopes";

test("connects a character through PKCE and fetches live skills without retaining refresh tokens", async ({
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

  await page.route(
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
  await page.route("https://login.eveonline.com/v2/oauth/authorize**", async (route) => {
    const authorization = new URL(route.request().url());
    expect(authorization.searchParams.get("scope")).toBe(requestedScopes.join(" "));
    const redirectUri = authorization.searchParams.get("redirect_uri");
    const callback = new URL(redirectUri ?? "");
    callback.searchParams.set("code", "one-time-test-code");
    callback.searchParams.set("state", authorization.searchParams.get("state") ?? "");
    await route.fulfill({ status: 302, headers: { location: callback.toString() } });
  });
  await page.route("https://login.eveonline.com/v2/oauth/token", async (route) => {
    const requestBody = new URLSearchParams(route.request().postData() ?? "");
    expect(requestBody.get("code_verifier")).toBeTruthy();
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        access_token: accessToken,
        refresh_token: "must-not-be-retained",
        token_type: "Bearer",
      }),
    });
  });
  await page.route("https://login.eveonline.com/oauth/jwks", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ keys: [publicJwk] }),
    }),
  );
  await page.route(
    (url) =>
      url.hostname === "esi.evetech.net" &&
      url.pathname === "/latest/characters/123456/skills",
    (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          skills: [{ skill_id: 1 }, { skill_id: 2 }, { skill_id: 3 }],
          total_sp: 15400,
        }),
      }),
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
  expect(savedSession[0]).not.toHaveProperty("refresh_token");
  expect(savedSession[0].accessToken).toBe(accessToken);

  await page.getByRole("button", { name: "Remove Synthetic Capsuleer from this tab" }).click();
  await expect(page.getByText("No characters are connected in this tab.")).toBeVisible();
  await expect(
    page.evaluate(() => sessionStorage.getItem("ecmc:sso:character-sessions")),
  ).resolves.toBeNull();
});
