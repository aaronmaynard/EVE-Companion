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

The Characters screen uses EVE SSO PKCE. The per-character details page can selectively read character status, skills/clones, wallet, planetary colonies, contracts, jobs, mining, and corporation structures/customs-office data. Its requested ESI scopes are listed in `src/features/characters/ssoScopes.ts` and documented in [docs/SCOPE.md](docs/SCOPE.md). Access tokens are kept in `sessionStorage` for the current browser tab, are never committed, and are removed when a character is disconnected or the tab closes. No refresh tokens are retained; reconnect after an access token expires. Linking additional characters requires a separate EVE SSO authorization for each character. Corporation data may be unavailable when the character lacks the required in-game roles; those failures are reported separately from personal data.

## Demo data

The data layer provides deterministic synthetic records through typed, read-only repositories: two demo accounts, four characters, one corporation, five varied colonies, character and corporation wallets, and a 10,000-entry journal for wallet performance testing. Industry screens include read-only lists for manufacturing, research, copying, invention, reactions, courier contracts, and a 45-day mining ledger. Mining values are synthetic estimates and are not market quotes; older entries remain in the full ledger unless filtered out of view. Notifications are generated from PI snapshots and demo industry jobs, deduplicated, and stored with alert preferences in browser IndexedDB. They are in-app only, not browser push notifications or live EVE telemetry. Wallet balances use integer hundredths of ISK; transfers between owned wallets are excluded from income and spending totals. Records are marked `source: "demo"`; they do not contain real player data and the demo adapter makes no SSO or ESI requests. The models and adapter live in `src/domain` and `src/data/demo`.

The app and generated PWA icons use the Eagle Company corporation mark in `public/corporation-logo.png`.

The PI simulator and its extractor-decay formula assumptions are documented in [docs/PI-SIMULATOR.md](docs/PI-SIMULATOR.md).

The [ESI planetary-colony fields and scope](docs/ESI-PI.md) document which colony fields can be retrieved. Character details display only ESI-returned planet, pin, link, and route data; the demo-backed PI simulator does not infer a colony layout.

Planetary Industry includes an overview, per-character colony list, and planet detail with a seven-day forecast. These simulator screens use synthetic demo inventories, schematics, and a named synthetic price snapshot; their projections are not verified game data. Live PI fields appear only in the selected character's details page.
