# Eagle Company's Mobile Companion

An unofficial, read-only, mobile-first companion PWA for EVE Online. The project scope and product requirements are in [docs/SCOPE.md](docs/SCOPE.md).

Not affiliated with or endorsed by the makers of EVE Online. EVE Online and its assets belong to their owner; the MIT license covers only this project's code. Add the notice required by the CCP Developer License Agreement before release.

## Development

```sh
npm ci
npm run dev
```

The app is served under `/EVE-Companion/`, matching the GitHub Pages project path.
Pushes to the `live` branch run the checks above and deploy the built `dist` directory to GitHub Pages.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The E2E tests use the production build and verify responsive navigation and offline app-shell loading.

## Live character connection

The Characters screen uses EVE SSO PKCE. The per-character details page can selectively read character status, skills/clones, wallet, planetary colonies, contracts, jobs, mining, and corporation structures/customs-office data. Its requested ESI scopes are listed in `src/features/characters/ssoScopes.ts` and documented in [docs/SCOPE.md](docs/SCOPE.md). Access tokens are kept in `sessionStorage` for the current browser tab; refresh tokens and character ID/name metadata are retained in `localStorage` for automatic renewal across tabs and browser restarts. Disconnecting a character clears both credentials. Refresh tokens are sensitive credentials available to same-origin application code; see [docs/ESI-SSO.md](docs/ESI-SSO.md) for the flow and documented limitations. Linking additional characters requires a separate EVE SSO authorization for each character. Corporation data may be unavailable when the character lacks the required in-game roles; those failures are reported separately from personal data.

## Live data

Wallet balances and journals, industry jobs and contracts, mining activity, and planetary records are loaded from ESI for the connected characters. Corporation records use each character's current corporation and may be unavailable when the character lacks the required in-game roles; failures are shown rather than replaced with sample values. Wallet and industry data are read-only and use explicit loading, empty, expired-session, and access-error states. Character access tokens remain in the current tab's `sessionStorage`.

The application does not show demo records at runtime. Deterministic fixtures in `src/data/demo` remain available to unit tests only. ESI does not provide the app with enough information to safely generate the former PI production forecasts or estimated mining values, so those are not displayed. Planetary Industry shows only the planet, pin, link, route, and contents fields returned by ESI. Live notification sources are not currently supported; previously saved demo alerts are cleared and no estimates or sample records are used to generate new alerts.

The app and generated PWA icons use the Eagle Company corporation mark in `public/corporation-logo.png`.

The former PI simulator and its extractor-decay formula assumptions are documented in [docs/PI-SIMULATOR.md](docs/PI-SIMULATOR.md); that simulator is not part of the live application runtime.

The [ESI planetary-colony fields and scope](docs/ESI-PI.md) document which colony fields can be retrieved. The Planetary Industry screen displays only ESI-returned planet, pin, link, route, and contents fields; it does not infer a colony layout or show simulator forecasts.
