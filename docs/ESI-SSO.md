# EVE SSO refresh tokens

The app uses EVE SSO Authorization Code with PKCE S256. CCP's SSO
documentation says the PKCE token request contains the authorization code,
code verifier, and client ID, and returns an access token and refresh token.
It describes refresh tokens as long-lived and usable to obtain new access
tokens until the user revokes application access.

The app keeps access tokens in tab-scoped `sessionStorage` and stores only
refresh tokens plus character ID/name metadata in `localStorage`. When an
access token is expired or absent in a new tab, the app sends the standard
OAuth 2.0 refresh-token grant to EVE SSO's discovered token endpoint, validates
the returned access token against the same issuer, audience, character, and
scope requirements as initial sign-in, then saves any rotated refresh token.
If the response omits a replacement refresh token, the existing one is kept.
An `invalid_grant` response clears the character's saved credentials and
requires a new sign-in. Removing a character also clears its stored refresh
token. No client secret is used or stored.

CCP's documentation does not specify refresh-token rotation behavior or the
refresh request's exact form fields, and the discovery document currently
omits `grant_types_supported`. The implementation therefore uses the standard
OAuth 2.0 refresh-token grant fields (`grant_type`, `refresh_token`, and
`client_id`) and handles both token-rotation and no-rotation responses. The
automated tests mock EVE SSO; they do not use or expose a real player token.
Refresh tokens remain sensitive credentials available to same-origin
application code.

Sources:

- [CCP EVE SSO documentation](https://developers.eveonline.com/docs/services/sso/)
- [EVE SSO discovery metadata](https://login.eveonline.com/.well-known/oauth-authorization-server)
- [RFC 6749, section 6: Refreshing an Access Token](https://www.rfc-editor.org/rfc/rfc6749#section-6)
