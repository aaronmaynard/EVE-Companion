import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import {
  characterSessionsKey,
  consumeEveSsoCallback,
  EveSessionExpiredError,
  readCharacterSessions,
  refreshTokensKey,
  verifyCharacterSession,
  writeCharacterSessions,
} from "./eveSso";
import { requestedScopes } from "./ssoScopes";

const clientId = "8073f6b88ac24b3e844762dcea0c4e31";
const callbackKey = "ecmc:sso:app-callback";
const stateKey = "ecmc:sso:app-state";
const verifierKey = "ecmc:sso:app-verifier";
const flowKey = "ecmc:sso:app-flow";
let privateKey: Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];
let publicJwk: Record<string, unknown>;

beforeAll(async () => {
  const keys = await generateKeyPair("RS256");
  privateKey = keys.privateKey;
  publicJwk = {
    ...(await exportJWK(keys.publicKey)),
    kid: "test-key",
    alg: "RS256",
    use: "sig",
  };
});

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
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
    const accessToken = await new SignJWT({
      aud: [clientId, "EVE Online"],
      name: "Synthetic Capsuleer",
      scp: ["publicData", ...requestedScopes],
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
          JSON.stringify({
            access_token: accessToken,
            refresh_token: "test-refresh-token",
            token_type: "Bearer",
          }),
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
      refreshToken: "test-refresh-token",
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
        ...requestedScopes,
        "esi-wallet.read_corporation_wallet.v1",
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
            refresh_token: "test-refresh-token",
            token_type: "Bearer",
          }),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    });

    await expect(consumeEveSsoCallback()).rejects.toThrow(
      /esi-wallet\.read_corporation_wallet\.v1/,
    );
  });

  it("stores refresh tokens persistently but keeps access tokens in session storage", () => {
    const session = {
      characterId: "123456",
      characterName: "Synthetic Capsuleer",
      expiresAt: Date.now() + 300_000,
      accessToken: "session-access-token",
      refreshToken: "persistent-refresh-token",
    };

    writeCharacterSessions([session]);

    expect(JSON.parse(sessionStorage.getItem(characterSessionsKey) ?? "[]")).toEqual([{
      characterId: session.characterId,
      characterName: session.characterName,
      expiresAt: session.expiresAt,
      accessToken: session.accessToken,
    }]);
    expect(JSON.parse(localStorage.getItem(refreshTokensKey) ?? "[]")).toEqual([{
      characterId: session.characterId,
      characterName: session.characterName,
      refreshToken: session.refreshToken,
    }]);

    sessionStorage.clear();
    expect(readCharacterSessions()).toEqual([{
      ...session,
      accessToken: "",
      expiresAt: 0,
    }]);
  });

  it("refreshes an expired session and persists a rotated refresh token", async () => {
    const refreshedAccessToken = await new SignJWT({
      aud: [clientId, "EVE Online"],
      name: "Synthetic Capsuleer",
      scp: ["publicData", ...requestedScopes].join(" "),
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer("https://login.eveonline.com")
      .setSubject("CHARACTER:EVE:123456")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);

    localStorage.setItem(refreshTokensKey, JSON.stringify([{
      characterId: "123456",
      characterName: "Synthetic Capsuleer",
      refreshToken: "old-refresh-token",
    }]));
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://login.eveonline.com/.well-known/oauth-authorization-server") {
        return new Response(JSON.stringify({
          issuer: "https://login.eveonline.com",
          authorization_endpoint: "https://login.eveonline.com/v2/oauth/authorize",
          token_endpoint: "https://login.eveonline.com/v2/oauth/token",
          jwks_uri: "https://login.eveonline.com/oauth/jwks",
          code_challenge_methods_supported: ["S256"],
        }), { status: 200 });
      }
      if (url === "https://login.eveonline.com/v2/oauth/token") {
        const body = new URLSearchParams(String(init?.body));
        expect(body.get("grant_type")).toBe("refresh_token");
        expect(body.get("refresh_token")).toBe("old-refresh-token");
        expect(body.get("client_id")).toBe(clientId);
        expect(body.has("client_secret")).toBe(false);
        return new Response(JSON.stringify({
          access_token: refreshedAccessToken,
          refresh_token: "rotated-refresh-token",
          token_type: "Bearer",
        }), { status: 200 });
      }
      if (url === "https://login.eveonline.com/oauth/jwks") {
        return new Response(JSON.stringify({ keys: [publicJwk] }), { status: 200 });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const session = readCharacterSessions()[0];
    const refreshed = await verifyCharacterSession(session);

    expect(refreshed).toMatchObject({
      characterId: "123456",
      accessToken: refreshedAccessToken,
      refreshToken: "rotated-refresh-token",
    });
    expect(JSON.parse(sessionStorage.getItem(characterSessionsKey) ?? "[]")[0])
      .not.toHaveProperty("refreshToken");
    expect(JSON.parse(localStorage.getItem(refreshTokensKey) ?? "[]")[0].refreshToken)
      .toBe("rotated-refresh-token");
  });

  it("removes persistent credentials when EVE SSO rejects a revoked refresh token", async () => {
    localStorage.setItem(refreshTokensKey, JSON.stringify([{
      characterId: "123456",
      characterName: "Synthetic Capsuleer",
      refreshToken: "revoked-refresh-token",
    }]));
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://login.eveonline.com/.well-known/oauth-authorization-server") {
        return new Response(JSON.stringify({
          issuer: "https://login.eveonline.com",
          authorization_endpoint: "https://login.eveonline.com/v2/oauth/authorize",
          token_endpoint: "https://login.eveonline.com/v2/oauth/token",
          jwks_uri: "https://login.eveonline.com/oauth/jwks",
          code_challenge_methods_supported: ["S256"],
        }), { status: 200 });
      }
      if (url === "https://login.eveonline.com/v2/oauth/token") {
        return new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(verifyCharacterSession(readCharacterSessions()[0]))
      .rejects.toBeInstanceOf(EveSessionExpiredError);
    expect(localStorage.getItem(refreshTokensKey)).toBeNull();
    expect(sessionStorage.getItem(characterSessionsKey)).toBeNull();
  });
});
