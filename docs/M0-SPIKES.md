# Milestone 0 spike results

## Browser SSO and cross-origin ESI

The static browser spike is at [`docs/spikes/m0/`](spikes/m0/). It uses the public-client Authorization Code flow with PKCE S256, checks the returned state, exchanges the code without a client secret, and requests only `esi-skills.read_skills.v1`. In standalone test mode, it keeps the verifier and state in session storage only for the redirect, removes the callback query from browser history, and displays only the number of skill records returned. The access token and character data are not persisted.

The app's live character connection uses the same registered redirect URI as a one-time callback bridge: the page clears the callback query and transfers only the authorization code and state through same-tab `sessionStorage`. The app performs the PKCE token exchange, validates the signed token using EVE SSO's discovered JWKS, keeps access tokens in `sessionStorage`, and stores refresh tokens separately for renewal across browser restarts. Disconnecting a character clears its stored refresh token. See [EVE SSO refresh behavior](ESI-SSO.md).

On 22 December 2026, a browser page served from `https://aaronmaynard.com/EVE-Companion/` successfully fetched the public ESI Base Metals type record (HTTP 200) and EVE SSO OAuth discovery metadata (HTTP 200, PKCE S256 advertised). The ESI skills endpoint path was also checked against ESI and returned HTTP 401 without authorization, as expected for an authenticated route.

The first three browser sign-in attempts reached EVE's authorization endpoint, including one after a one-minute wait, and returned `invalid_request` because the redirect URL did not match a configured value. After the client page was refreshed, the published browser page directly displayed: `PASS: PKCE sign-in and authenticated ESI request succeeded. ESI returned 161 skill records (HTTP 200).` This confirms the end-to-end flow from GitHub Pages.

The successful run used the published redirect URI `https://aaronmaynard.com/EVE-Companion/docs/spikes/m0/` and the read-only `esi-skills.read_skills.v1` scope. The page displays only the skill-record count and does not persist the access token or character data. The EVE client ID in the page is public; no client secret or token is present.

## Static Data Export

`tools/import_sde.py` downloads the current SDE release metadata, then reads `marketGroups`, `types`, and `planetSchematics` from that pinned release. It resolves P0-P4 from the `Planetary Materials` market-group tree rather than hard-coding market-group IDs.

Import verified against SDE release `20261217T111834Z` (build `3857798`, release date 2026-12-17):

| Tier | Item count |
| --- | ---: |
| P0 | 15 |
| P1 | 15 |
| P2 | 24 |
| P3 | 21 |
| P4 | 8 |

The import also yielded 68 planetary schematics. The generated data is not checked into this repository; to reproduce the import from the repository root in PowerShell:

```powershell
python tools\import_sde.py --output "$env:TEMP\planetary-sde.json"
```

The generated records contain CCP SDE data, which is not covered by this repository's MIT code license. Confirm the applicable CCP Developer License Agreement and required notice before distributing generated data.

## Real-colony fixture plan

No player or character data was collected for this spike. When fixture capture is approved, use an owner-controlled test character and capture a snapshot alongside observations from the EVE game client, since colony state may not reflect changes until viewed in-game. Keep credentials and tokens out of fixtures and replace character, planet, and pin identifiers with fixture-local aliases before committing anything.

Capture a small, deliberately varied set:

- A healthy colony with extractor, links, storage, launchpad, routes, and at least one processor chain.
- A constrained colony that demonstrates input starvation, route/link capacity limits, and storage overflow.
- A colony with an expired or near-expiry extractor program, with timestamped in-game readings to assess the decay model.
- One fixture covering each P0-P4 schematic tier, where a representative recipe and required pin types exist.

Record capture time, planet type, pin type and state, link capacities, routes, stored quantities, schematic IDs, cycle times, extractor program duration, and observed output rates. Preserve the full unedited capture outside the repository; commit only minimal, sanitized fixture data after checking it against the CCP license and confirming it contains no identifying player data. Fixture acceptance should verify inventory conservation, starvation/overflow/expiry events, and extractor output against timestamped in-game observations.

## Sources and validation

- [EVE SSO documentation](https://developers.eveonline.com/docs/services/sso/) and [OAuth discovery metadata](https://login.eveonline.com/.well-known/oauth-authorization-server)
- [ESI overview](https://developers.eveonline.com/docs/services/esi/overview/) and [API Explorer](https://developers.eveonline.com/api-explorer)
- [SDE documentation](https://developers.eveonline.com/docs/services/static-data/) and [verified SDE release](https://sde.evetech.net/tranquility/20261217T111834Z/)
- App owner reported successful browser PKCE sign-in, character selection, and authenticated ESI response: HTTP 200, 161 skill records.
- `python -m unittest discover -s tools -p 'test_*.py' -v` — 3 focused importer tests passed.
- `python tools\import_sde.py --output "$env:TEMP\planetary-sde.json"` — completed; all P0-P4 tiers populated and 68 schematics imported.
