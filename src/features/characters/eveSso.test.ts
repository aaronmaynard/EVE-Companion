import { afterEach, describe, expect, it, vi } from "vitest";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { consumeEveSsoCallback } from "./eveSso";

const clientId = "8073f6b88ac24b3e844762dcea0c4e31";
const callbackKey = "ecmc:sso:app-callback";
const stateKey = "ecmc:sso:app-state";
const verifierKey = "ecmc:sso:app-verifier";
const flowKey = "ecmc:sso:app-flow";

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("EVE SSO callback", () => {
  it("stops a callback with a mismatched state before exchanging its code", async () => {
    sessionStorage.setItem(callbackKey, JSON.stringify({ code: "one-time-code", state: "wrong" }));
    sessionStorage.setItem(stateKey, "expected");
    sessionStorage.setItem(verifierKey, "verifier");
    sessionStorage.setItem(flowKey, "1");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(consumeEveSsoCallback()).rejects.toThrow("state check failed");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(verifierKey)).toBeNull();
  });

  it("exchanges PKCE and accepts only a verified character token with the requested scope", async () => {
    const { privateKey, publicKey } = await generateKeyPair("RS256");
    const publicJwk = {
      ...(await exportJWK(publicKey)),
      kid: "test-key",
      alg: "RS256",
      use: "sig",
    };
    const accessToken = await new SignJWT({
      aud: [clientId, "EVE Online"],
      name: "Synthetic Capsuleer",
      scp: ["publicData", "esi-skills.read_skills.v1"],
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer("https://login.eveonline.com")
      .setSubject("CHARACTER:EVE:123456")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);

    sessionStorage.setItem(
      callbackKey,
      JSON.stringify({ code: "one-time-code", state: "expected" }),
    );
    sessionStorage.setItem(stateKey, "expected");
    sessionStorage.setItem(verifierKey, "pkce-verifier");
    sessionStorage.setItem(flowKey, "1");

    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url === "https://login.eveonline.com/.well-known/oauth-authorization-server") {
        return new Response(
          JSON.stringify({
            issuer: "https://login.eveonline.com",
            authorization_endpoint: "https://login.eveonline.com/v2/oauth/authorize",
            token_endpoint: "https://login.eveonline.com/v2/oauth/token",
            jwks_uri: "https://login.eveonline.com/oauth/jwks",
            code_challenge_methods_supported: ["S256"],
          }),
          { status: 200 },
        );
      }
      if (url === "https://login.eveonline.com/v2/oauth/token") {
        return new Response(
          JSON.stringify({ access_token: accessToken, token_type: "Bearer" }),
          { status: 200 },
        );
      }
      if (url === "https://login.eveonline.com/oauth/jwks") {
        return new Response(JSON.stringify({ keys: [publicJwk] }), { status: 200 });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const connected = await consumeEveSsoCallback();

    expect(connected).toEqual({
      characterId: "123456",
      characterName: "Synthetic Capsuleer",
      expiresAt: expect.any(Number),
      accessToken,
    });
    expect(sessionStorage.getItem(stateKey)).toBeNull();
    expect(sessionStorage.getItem(verifierKey)).toBeNull();
    expect(sessionStorage.getItem(flowKey)).toBeNull();
    const tokenRequest = fetchMock.mock.calls.find(
      ([input]) => String(input) === "https://login.eveonline.com/v2/oauth/token",
    );
    expect(String(tokenRequest?.[1]?.body)).toContain("code_verifier=pkce-verifier");

    const tokenWithUnexpectedScope = await new SignJWT({
      aud: [clientId, "EVE Online"],
      name: "Synthetic Capsuleer",
      scp: [
        "publicData",
        "esi-skills.read_skills.v1",
        "esi-wallet.read_character_wallet.v1",
      ],
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer("https://login.eveonline.com")
      .setSubject("CHARACTER:EVE:123456")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);

    sessionStorage.setItem(
      callbackKey,
      JSON.stringify({ code: "second-one-time-code", state: "second-expected" }),
    );
    sessionStorage.setItem(stateKey, "second-expected");
    sessionStorage.setItem(verifierKey, "second-pkce-verifier");
    sessionStorage.setItem(flowKey, "1");
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      if (String(input) === "https://login.eveonline.com/v2/oauth/token") {
        return new Response(
          JSON.stringify({
            access_token: tokenWithUnexpectedScope,
            token_type: "Bearer",
          }),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    });

    await expect(consumeEveSsoCallback()).rejects.toThrow(
      "Granted scopes: publicData, esi-skills.read_skills.v1, esi-wallet.read_character_wallet.v1.",
    );
  });
});
