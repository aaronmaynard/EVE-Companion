"use strict";

const CLIENT_ID = "8073f6b88ac24b3e844762dcea0c4e31";
const SCOPE = "esi-skills.read_skills.v1";
const ESI_BASE_URL = "https://esi.evetech.net/latest";
const STATE_KEY = "eve-m0-pkce-state";
const VERIFIER_KEY = "eve-m0-pkce-verifier";
const APP_FLOW_KEY = "ecmc:sso:app-flow";
const APP_CALLBACK_KEY = "ecmc:sso:app-callback";
const redirectUri = `${location.origin}${location.pathname}`;
const appReturnUrl = new URL("../../../characters", redirectUri);

const esiStatus = document.querySelector("#esi-status");
const ssoStatus = document.querySelector("#sso-status");
const esiButton = document.querySelector("#test-esi");
const signInButton = document.querySelector("#sign-in");
document.querySelector("#redirect-uri").textContent = redirectUri;

function setStatus(element, message) {
  element.textContent = message;
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function randomToken(byteLength) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

function compatibilityDate() {
  return new Date(Date.now() - 11 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function responseJson(response, service) {
  if (!response.ok) {
    throw new Error(`${service} returned HTTP ${response.status}.`);
  }
  return response.json();
}

function trustedSsoUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.origin !== "https://login.eveonline.com") {
    throw new Error("EVE SSO discovery returned an untrusted endpoint.");
  }
  return url;
}

async function getSsoMetadata() {
  const response = await fetch("https://login.eveonline.com/.well-known/oauth-authorization-server");
  const metadata = await responseJson(response, "EVE SSO discovery");
  trustedSsoUrl(metadata.authorization_endpoint);
  trustedSsoUrl(metadata.token_endpoint);
  trustedSsoUrl(metadata.userinfo_endpoint);
  return metadata;
}

async function testPublicEsi() {
  esiButton.disabled = true;
  setStatus(esiStatus, "Requesting public ESI data...");
  try {
    const response = await fetch(
      `${ESI_BASE_URL}/universe/types/2267/?datasource=tranquility`,
      { headers: { "X-Compatibility-Date": compatibilityDate() } },
    );
    const type = await responseJson(response, "ESI");
    setStatus(
      esiStatus,
      `PASS: ESI returned HTTP ${response.status} for type ${type.type_id || 2267}: ${type.name}.`,
    );
  } catch (error) {
    setStatus(esiStatus, `FAIL: ${error.message}`);
  } finally {
    esiButton.disabled = false;
  }
}

async function startSignIn() {
  signInButton.disabled = true;
  setStatus(ssoStatus, "Preparing a PKCE sign-in request...");
  sessionStorage.removeItem(APP_FLOW_KEY);
  try {
    const metadata = await getSsoMetadata();
    if (!metadata.code_challenge_methods_supported.includes("S256")) {
      throw new Error("EVE SSO discovery does not advertise PKCE S256.");
    }

    const verifier = randomToken(32);
    const challengeBytes = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(verifier),
    );
    const challenge = base64Url(new Uint8Array(challengeBytes));
    const state = randomToken(32);
    sessionStorage.setItem(STATE_KEY, state);
    sessionStorage.setItem(VERIFIER_KEY, verifier);

    const authorization = new URL(metadata.authorization_endpoint);
    authorization.search = new URLSearchParams({
      response_type: "code",
      client_id: CLIENT_ID,
      redirect_uri: redirectUri,
      scope: SCOPE,
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    }).toString();
    location.assign(authorization);
  } catch (error) {
    sessionStorage.removeItem(STATE_KEY);
    sessionStorage.removeItem(VERIFIER_KEY);
    setStatus(ssoStatus, `FAIL: ${error.message}`);
    signInButton.disabled = false;
  }
}

async function finishSignIn(code, returnedState) {
  signInButton.disabled = true;
  let accessToken = "";
  try {
    const expectedState = sessionStorage.getItem(STATE_KEY);
    const verifier = sessionStorage.getItem(VERIFIER_KEY);
    sessionStorage.removeItem(STATE_KEY);
    sessionStorage.removeItem(VERIFIER_KEY);
    if (!expectedState || !verifier || returnedState !== expectedState) {
      throw new Error("The returned state did not match this browser session. Sign-in was stopped.");
    }

    setStatus(ssoStatus, "Exchanging the authorization code using PKCE...");
    const metadata = await getSsoMetadata();
    const tokenResponse = await fetch(metadata.token_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        client_id: CLIENT_ID,
        redirect_uri: redirectUri,
      }),
    });
    const token = await responseJson(tokenResponse, "EVE SSO token endpoint");
    accessToken = token.access_token;
    if (!accessToken) {
      throw new Error("EVE SSO did not return an access token.");
    }

    setStatus(ssoStatus, "Testing the read-only ESI skills endpoint...");
    const identityResponse = await fetch(metadata.userinfo_endpoint, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const identity = await responseJson(identityResponse, "EVE SSO userinfo");
    const characterId = identity.CharacterID || identity.character_id;
    if (!characterId) {
      throw new Error("EVE SSO userinfo did not return a character ID.");
    }

    const skillsResponse = await fetch(
      `${ESI_BASE_URL}/characters/${encodeURIComponent(characterId)}/skills/?datasource=tranquility`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "X-Compatibility-Date": compatibilityDate(),
        },
      },
    );
    const skills = await responseJson(skillsResponse, "ESI skills endpoint");
    setStatus(
      ssoStatus,
      `PASS: PKCE sign-in and authenticated ESI request succeeded. ESI returned ${skills.skills.length} skill records (HTTP ${skillsResponse.status}).`,
    );
  } catch (error) {
    setStatus(ssoStatus, `FAIL: ${error.message}`);
  } finally {
    accessToken = "";
    signInButton.disabled = false;
  }
}

function returnToCompanion(callback) {
  history.replaceState(null, "", redirectUri);
  try {
    sessionStorage.setItem(APP_CALLBACK_KEY, JSON.stringify(callback));
  } catch {
    setStatus(ssoStatus, "The sign-in response could not be relayed to the companion.");
    return;
  }
  location.replace(appReturnUrl);
}

esiButton.addEventListener("click", testPublicEsi);
signInButton.addEventListener("click", startSignIn);

const callback = new URLSearchParams(location.search);
const authorizationCode = callback.get("code");
const returnedState = callback.get("state");
const authorizationError = callback.get("error");
const isAppFlow = sessionStorage.getItem(APP_FLOW_KEY) === "1";
if (isAppFlow && (authorizationCode || authorizationError)) {
  const appCallback = {};
  if (authorizationCode !== null) appCallback.code = authorizationCode;
  if (returnedState !== null) appCallback.state = returnedState;
  if (authorizationError !== null) appCallback.error = authorizationError;
  returnToCompanion(appCallback);
} else if (authorizationCode || authorizationError) {
  history.replaceState(null, "", redirectUri);
  if (authorizationError) {
    sessionStorage.removeItem(STATE_KEY);
    sessionStorage.removeItem(VERIFIER_KEY);
    setStatus(ssoStatus, `Sign-in was not completed: ${authorizationError}.`);
  } else {
    void finishSignIn(authorizationCode, returnedState);
  }
}
