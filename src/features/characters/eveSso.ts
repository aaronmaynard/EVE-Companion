import { createRemoteJWKSet, jwtVerify } from "jose";
import { requestedScopes } from "./ssoScopes";

const clientId = "8073f6b88ac24b3e844762dcea0c4e31";
const metadataUrl = "https://login.eveonline.com/.well-known/oauth-authorization-server";
const trustedSsoIssuer = "https://login.eveonline.com";
const allowedScopes = new Set<string>([...requestedScopes, "publicData"]);
const flowKey = "ecmc:sso:app-flow";
const callbackKey = "ecmc:sso:app-callback";
const stateKey = "ecmc:sso:app-state";
const verifierKey = "ecmc:sso:app-verifier";
export const characterSessionsKey = "ecmc:sso:character-sessions";
export const refreshTokensKey = "ecmc:sso:refresh-tokens";

export interface EveCharacterSession {
  readonly characterId: string;
  readonly characterName: string;
  readonly expiresAt: number;
  readonly accessToken: string;
  readonly refreshToken?: string;
}

export class EveSessionExpiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EveSessionExpiredError";
  }
}

interface PersistedRefreshToken {
  readonly characterId: string;
  readonly characterName: string;
  readonly refreshToken: string;
}

interface SsoTokens {
  readonly accessToken: string;
  readonly refreshToken?: string;
}

interface SsoMetadata {
  readonly issuer: string;
  readonly authorizationEndpoint: URL;
  readonly tokenEndpoint: URL;
  readonly jwksUri: URL;
  readonly supportsPkceS256: boolean;
}

interface CallbackPayload {
  readonly code?: string;
  readonly state?: string;
  readonly error?: string;
}

let ssoMetadataCache: SsoMetadata | null = null;
let jwksCache: ReturnType<typeof createRemoteJWKSet> | null = null;
const refreshRequests = new Map<string, Promise<EveCharacterSession>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseScopeClaim(value: unknown): string[] | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed.split(/\s+/) : [];
  }
  if (!Array.isArray(value)) {
    return null;
  }
  const scopes = value.filter((scope): scope is string => typeof scope === "string");
  return scopes.length === value.length ? scopes : null;
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`EVE SSO metadata is missing ${key}.`);
  }
  return value;
}

function trustedSsoUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.origin !== "https://login.eveonline.com") {
    throw new Error("EVE SSO metadata returned an untrusted endpoint.");
  }
  return url;
}

async function getSsoMetadata(): Promise<SsoMetadata> {
  if (ssoMetadataCache) {
    return ssoMetadataCache;
  }
  const response = await fetch(metadataUrl);
  if (!response.ok) {
    throw new Error(`EVE SSO discovery returned HTTP ${response.status}.`);
  }

  const payload: unknown = await response.json();
  if (!isRecord(payload)) {
    throw new Error("EVE SSO discovery returned an invalid response.");
  }
  const methods = payload.code_challenge_methods_supported;
  const issuer = requiredString(payload, "issuer");
  if (issuer !== trustedSsoIssuer) {
    throw new Error("EVE SSO metadata returned an untrusted issuer.");
  }
  ssoMetadataCache = {
    issuer,
    authorizationEndpoint: trustedSsoUrl(requiredString(payload, "authorization_endpoint")),
    tokenEndpoint: trustedSsoUrl(requiredString(payload, "token_endpoint")),
    jwksUri: trustedSsoUrl(requiredString(payload, "jwks_uri")),
    supportsPkceS256: Array.isArray(methods) && methods.includes("S256"),
  };
  return ssoMetadataCache;
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function randomToken(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

function getRedirectUri(): string {
  const appBaseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
  return new URL("docs/spikes/m0/", appBaseUrl).toString();
}

export async function beginEveSsoSignIn(): Promise<void> {
  const metadata = await getSsoMetadata();
  if (!metadata.supportsPkceS256) {
    throw new Error("EVE SSO discovery does not advertise PKCE S256.");
  }

  const verifier = randomToken(32);
  const challengeBytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  const challenge = base64Url(new Uint8Array(challengeBytes));
  const state = randomToken(32);
  const redirectUri = getRedirectUri();

  sessionStorage.setItem(stateKey, state);
  sessionStorage.setItem(verifierKey, verifier);
  sessionStorage.setItem(flowKey, "1");

  const authorizationUrl = new URL(metadata.authorizationEndpoint);
  authorizationUrl.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: requestedScopes.join(" "),
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  window.location.assign(authorizationUrl);
}

function parseCallbackPayload(value: unknown): CallbackPayload {
  if (!isRecord(value)) {
    throw new Error("The SSO callback was malformed.");
  }
  const code = value.code;
  const state = value.state;
  const error = value.error;
  if (code !== undefined && typeof code !== "string") {
    throw new Error("The SSO callback contained an invalid authorization code.");
  }
  if (state !== undefined && typeof state !== "string") {
    throw new Error("The SSO callback contained an invalid state value.");
  }
  if (error !== undefined && typeof error !== "string") {
    throw new Error("The SSO callback contained an invalid error code.");
  }
  return { code, state, error };
}

function parseTokenResponse(value: unknown): SsoTokens {
  if (!isRecord(value) || typeof value.access_token !== "string" || value.access_token.length === 0) {
    throw new Error("EVE SSO did not return an access token.");
  }
  if (value.token_type !== "Bearer") {
    throw new Error("EVE SSO returned an unsupported token type.");
  }
  if (value.refresh_token !== undefined &&
      (typeof value.refresh_token !== "string" || value.refresh_token.length === 0)) {
    throw new Error("EVE SSO returned an invalid refresh token.");
  }
  return {
    accessToken: value.access_token,
    refreshToken: typeof value.refresh_token === "string" ? value.refresh_token : undefined,
  };
}

async function validateAccessToken(accessToken: string, metadata: SsoMetadata): Promise<EveCharacterSession> {
  if (!jwksCache) {
    jwksCache = createRemoteJWKSet(metadata.jwksUri);
  }
  const { payload } = await jwtVerify(accessToken, jwksCache, {
    issuer: metadata.issuer,
    audience: clientId,
    requiredClaims: ["exp", "sub"],
  });

  const audiences = typeof payload.aud === "string" ? [payload.aud] : payload.aud ?? [];
  if (!audiences.includes(clientId) || !audiences.includes("EVE Online")) {
    throw new Error("The EVE SSO token audience did not match this application.");
  }
  if (typeof payload.sub !== "string") {
    throw new Error("The EVE SSO token did not identify a character.");
  }
  const characterMatch = /^CHARACTER:EVE:(\d+)$/.exec(payload.sub);
  if (!characterMatch || typeof payload.name !== "string" || payload.name.length === 0) {
    throw new Error("The EVE SSO token contained an invalid character identity.");
  }
  if (typeof payload.exp !== "number") {
    throw new Error("The EVE SSO token did not include an expiration time.");
  }
  const scopes = parseScopeClaim(payload.scp);
  const missingScopes = scopes === null
    ? [...requestedScopes]
    : requestedScopes.filter((scope) => !scopes.includes(scope));
  if (
    scopes === null ||
    missingScopes.length > 0 ||
    scopes.some((scope) => !allowedScopes.has(scope))
  ) {
    const details = scopes !== null
      ? `Granted scopes: ${scopes.join(", ") || "(none)"}. Missing scopes: ${missingScopes.join(", ") || "(none)"}.`
      : `The scp claim is not a supported scope list (${typeof payload.scp}).`;
    throw new Error(`The EVE SSO token granted unexpected permissions. ${details}`);
  }

  return {
    characterId: characterMatch[1],
    characterName: payload.name,
    expiresAt: payload.exp * 1000,
    accessToken,
  };
}

export async function verifyCharacterSession(
  session: EveCharacterSession,
): Promise<EveCharacterSession> {
  if (!session.accessToken || session.expiresAt <= Date.now()) {
    if (!session.refreshToken) {
      throw new EveSessionExpiredError("This sign-in expired. Connect the character again.");
    }
    return refreshCharacterSession(session, session.refreshToken);
  }

  const verified = await validateAccessToken(session.accessToken, await getSsoMetadata());
  if (
    verified.characterId !== session.characterId ||
    verified.characterName !== session.characterName ||
    verified.expiresAt !== session.expiresAt
  ) {
    throw new Error("The saved character session did not match its signed SSO token.");
  }
  return { ...verified, refreshToken: session.refreshToken };
}

async function readSsoErrorCode(response: Response): Promise<string | null> {
  const body = await response.text();
  if (body.length === 0) return null;
  try {
    const payload: unknown = JSON.parse(body);
    return isRecord(payload) && typeof payload.error === "string" ? payload.error : null;
  } catch {
    return null;
  }
}

async function refreshCharacterSession(
  session: EveCharacterSession,
  refreshToken: string,
): Promise<EveCharacterSession> {
  const existing = refreshRequests.get(session.characterId);
  if (existing) return existing;

  const refresh = (async () => {
    const metadata = await getSsoMetadata();
    const response = await fetch(metadata.tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
      }),
    });
    if (!response.ok) {
      const errorCode = await readSsoErrorCode(response);
      if (errorCode === "invalid_grant") {
        writeCharacterSessions(
          readCharacterSessions().filter(({ characterId }) => characterId !== session.characterId),
        );
        throw new EveSessionExpiredError(
          "EVE SSO reports this refresh token is expired or revoked. Connect the character again.",
        );
      }
      throw new Error(`EVE SSO token refresh returned HTTP ${response.status}.`);
    }

    const tokens = parseTokenResponse(await response.json());
    const verified = await validateAccessToken(tokens.accessToken, metadata);
    if (verified.characterId !== session.characterId) {
      throw new Error("The refreshed EVE SSO token identified a different character.");
    }
    const refreshed = {
      ...verified,
      refreshToken: tokens.refreshToken ?? refreshToken,
    };
    const currentSessions = readCharacterSessions().filter(
      ({ characterId }) => characterId !== session.characterId,
    );
    writeCharacterSessions([...currentSessions, refreshed]);
    return refreshed;
  })();

  refreshRequests.set(session.characterId, refresh);
  try {
    return await refresh;
  } finally {
    if (refreshRequests.get(session.characterId) === refresh) {
      refreshRequests.delete(session.characterId);
    }
  }
}

export async function consumeEveSsoCallback(): Promise<EveCharacterSession | null> {
  const serializedCallback = sessionStorage.getItem(callbackKey);
  if (serializedCallback === null) {
    return null;
  }
  sessionStorage.removeItem(callbackKey);

  const expectedState = sessionStorage.getItem(stateKey);
  const verifier = sessionStorage.getItem(verifierKey);
  const wasAppFlow = sessionStorage.getItem(flowKey) === "1";
  sessionStorage.removeItem(stateKey);
  sessionStorage.removeItem(verifierKey);
  sessionStorage.removeItem(flowKey);

  let rawCallback: unknown;
  try {
    rawCallback = JSON.parse(serializedCallback);
  } catch {
    throw new Error("The SSO callback could not be read.");
  }
  const callback = parseCallbackPayload(rawCallback);
  if (!wasAppFlow || !expectedState || !verifier || callback.state !== expectedState) {
    throw new Error("The SSO state check failed; the sign-in was stopped.");
  }
  if (callback.error) {
    throw new Error(`EVE SSO sign-in was not completed (${callback.error}).`);
  }
  if (!callback.code) {
    throw new Error("EVE SSO did not return an authorization code.");
  }

  const metadata = await getSsoMetadata();
  const tokenResponse = await fetch(metadata.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: callback.code,
      code_verifier: verifier,
      client_id: clientId,
      redirect_uri: getRedirectUri(),
    }),
  });
  if (!tokenResponse.ok) {
    throw new Error(`EVE SSO token exchange returned HTTP ${tokenResponse.status}.`);
  }
  const tokenPayload: unknown = await tokenResponse.json();
  const tokens = parseTokenResponse(tokenPayload);
  if (!tokens.refreshToken) {
    throw new Error("EVE SSO did not return a refresh token for persistent sign-in.");
  }
  return {
    ...await validateAccessToken(tokens.accessToken, metadata),
    refreshToken: tokens.refreshToken,
  };
}

function readStoredAccessSessions(): EveCharacterSession[] {
  const raw = sessionStorage.getItem(characterSessionsKey);
  if (raw === null) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("The saved character sessions are invalid. Remove them and reconnect.");
  }
  if (!Array.isArray(value)) {
    throw new Error("The saved character sessions are invalid. Remove them and reconnect.");
  }
  const sessions: EveCharacterSession[] = [];
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.characterId !== "string" ||
      typeof item.characterName !== "string" ||
      typeof item.expiresAt !== "number" ||
      !Number.isFinite(item.expiresAt) ||
      typeof item.accessToken !== "string"
    ) {
      throw new Error("The saved character sessions are invalid. Remove them and reconnect.");
    }
    sessions.push({
      characterId: item.characterId,
      characterName: item.characterName,
      expiresAt: item.expiresAt,
      accessToken: item.accessToken,
    });
  }
  return sessions;
}

function readPersistedRefreshTokens(): PersistedRefreshToken[] {
  const raw = localStorage.getItem(refreshTokensKey);
  if (raw === null) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("The saved refresh tokens are invalid. Remove them and reconnect.");
  }
  if (!Array.isArray(value)) {
    throw new Error("The saved refresh tokens are invalid. Remove them and reconnect.");
  }
  const tokens: PersistedRefreshToken[] = [];
  const characterIds = new Set<string>();
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.characterId !== "string" ||
      typeof item.characterName !== "string" ||
      typeof item.refreshToken !== "string" ||
      item.refreshToken.length === 0 ||
      characterIds.has(item.characterId)
    ) {
      throw new Error("The saved refresh tokens are invalid. Remove them and reconnect.");
    }
    characterIds.add(item.characterId);
    tokens.push({
      characterId: item.characterId,
      characterName: item.characterName,
      refreshToken: item.refreshToken,
    });
  }
  return tokens;
}

export function readCharacterSessions(): EveCharacterSession[] {
  const accessSessions = readStoredAccessSessions();
  const refreshTokens = readPersistedRefreshTokens();
  const refreshByCharacter = new Map(
    refreshTokens.map((token) => [token.characterId, token]),
  );
  const sessions = accessSessions.map((session) => ({
    ...session,
    refreshToken: refreshByCharacter.get(session.characterId)?.refreshToken,
  }));
  const accessCharacterIds = new Set(accessSessions.map(({ characterId }) => characterId));
  for (const token of refreshTokens) {
    if (!accessCharacterIds.has(token.characterId)) {
      sessions.push({
        characterId: token.characterId,
        characterName: token.characterName,
        expiresAt: 0,
        accessToken: "",
        refreshToken: token.refreshToken,
      });
    }
  }
  return sessions;
}

export function writeCharacterSessions(sessions: readonly EveCharacterSession[]): void {
  const accessSessions = sessions.map(({ characterId, characterName, expiresAt, accessToken }) => ({
    characterId,
    characterName,
    expiresAt,
    accessToken,
  }));
  const refreshTokens = sessions.flatMap(({ characterId, characterName, refreshToken }) =>
    refreshToken ? [{ characterId, characterName, refreshToken }] : [],
  );

  if (refreshTokens.length === 0) {
    localStorage.removeItem(refreshTokensKey);
  } else {
    localStorage.setItem(refreshTokensKey, JSON.stringify(refreshTokens));
  }
  if (accessSessions.length === 0) {
    sessionStorage.removeItem(characterSessionsKey);
  } else {
    sessionStorage.setItem(characterSessionsKey, JSON.stringify(accessSessions));
  }
}
