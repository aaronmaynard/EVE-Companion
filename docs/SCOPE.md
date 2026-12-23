# Eagle Company's Mobile Companion: Project Scope, revision 2.3 (22 December 2026)

Replaces revision 2.2 (22 December 2026).

## Product
Eagle Company's Mobile Companion is an unofficial, mobile-first EVE Online companion PWA. Installable, no app store, hosted on GitHub Pages, no backend in the first release. **Read-only**: nothing starts, delivers, accepts or changes anything in game. No automation of the game.

## Release scope
In: app shell, PWA, UI components, deterministic demo data, read-only EVE SSO and live character details, Wallet, Planetary Industry (PI), PI simulator, industry job lists, courier contracts, mining ledger, Characters, in-app alerts, Settings, tests, docs.
Later: additional ESI endpoints beyond the approved character-detail sections, backend and push, EVE notification feed, market arbitrage.

## Visual design
Photon-inspired: near-black surfaces, thin borders, notched corners, teal/cyan accent, dense rows, tabular numerals. Own line icons, **no emojis**, openly licensed font, no EVE logo. Touch targets at least 44px, WCAG AA, status never by colour alone. `docs/demo/index.html` is the visual reference; its values and simplified simulator are not requirements.

## Navigation and screens
Bottom bar (side rail on wide screens): Wallet, Industry, Characters, Notifications, Settings.

| Route | Contents |
| --- | --- |
| /wallet | Overview, Wallets, Transactions tabs. Total, character and corporation balances, history chart, income and spending, filters. Tiles show portrait, name, ISK; corporation shows seven divisions |
| /wallet/:id | One wallet's chart, breakdown, entries |
| /industry | Production, Hauling, Extraction groups |
| /industry/jobs/:activity | Active jobs (manufacturing, research incl. copying, invention, reactions), styled like the in-game job list: countdown, progress bar, runs, blueprint, facility, installer, activity; ready and paused states |
| /industry/courier | Pending, active, completed courier contracts: route, volume, reward, collateral, deadline. Failed and cancelled not listed |
| /industry/mining | Mining ledger by date, character, system, ore; totals; character filter. ISK values labelled estimates |
| /industry/pi | Stored resources and values, P0-P4 filter, daily output, alerts, character picker |
| /industry/pi/:characterId | Inventory, colonies with pin status rings, timers, storage, rates, health |
| /industry/pi/:characterId/:planetId | Demo-backed facilities, extractors, routes, production chain, forecast slider (7 days), depletion and saturation. **Launchpad and storage shown separately**. No inferred colony layout map |
| /characters | EVE SSO character connections and live skill summary |
| /characters/:id | Per-character selectable live status, skills/clones, wallet, PI planets and observed pins/links/routes, contracts, jobs, mining, and corporation structures/customs offices. Corporation data uses only the selected character's current corporation |
| /notifications | App-generated alerts |
| /settings | Characters, price basis (default Jita highest buy), alerts on/off per type (extractor expiry, launchpad ready, production interrupted, job complete), warning lead time, data reset |

## Architecture
React, TypeScript, Vite. React Router, TanStack Query, Zustand, Dexie, Zod, vite-plugin-pwa, CSS Modules with tokens, Vitest, Testing Library, fast-check, Playwright, MSW.

Layers: UI -> application (queries, view models, alert rules) -> domain (pure TS: money, valuation, PI simulator) -> ports (WalletRepo, ColonyRepo, CharacterRepo, IndustryRepo, PriceProvider, Clock) -> adapters (demo, read-only ESI, IndexedDB).
Domain imports nothing from React or network. Screens never call adapters. Time comes from an injected Clock.

    src/{app,ui,features,domain,data/{ports,demo,esi,cache},static-data}  tools/  docs/

## Data rules
- Every value records source (demo/esi) and whether observed (observedAt, fetchedAt) or estimated (basedOn, estimatedFor, modelVersion, warnings).
- ISK is bigint hundredths; convert at the data boundary, format in UI.
- Value = quantity x price from one named price snapshot; flag missing prices.
- Inventory counts each pin once; global = sum of characters = sum of planets.
- Daily production = net output over the next 24 simulated hours.
- Income/expenditure comes from the journal; exclude transfers between own wallets from totals.
- Balance history: stored balances plus journal running balances; draw gaps as gaps.
- Core models: Character, Wallet, JournalEntry, Trade, Colony (pins, links, routes, lastUpdate), Commodity, Schematic, PriceSnapshot, Alert, IndustryJob, CourierContract, MiningEntry.

## PI simulator
Pure, event-driven function: (snapshot, static data, target time) -> state, events, 24h rates, warnings. Move goods along routes limited by quantity and capacity; factories start only with full inputs; record starvation, overflow, saturation, expiry. Extractor decay follows the formula published in the ESI docs repository; accept it as the project source of truth and label its output approximate. Manual hauling and restarts since the snapshot are unknowable: show snapshot age.
Health: Critical (expired, losing goods, stopped), Warning (within 24h), Stale (snapshot older than 7 days), Healthy.

## ESI constraints (verify against the current OpenAPI spec)
- Colony data updates only when viewed in the game client.
- Token-bucket rate limits per route group; central scheduler honouring cache headers and Retry-After; pin X-Compatibility-Date.
- Wallet group about 150 tokens/15 min; notifications about 15/15 min; jobs, mining and colonies share a group per character.
- Journal, mining ledger and contracts reach back about 30 days: persist history.
- Corporation wallets and jobs need in-game roles.
- Recipes, volumes, capacities come from the Static Data Export.
- Sign-in: EVE SSO, OAuth PKCE, minimum scopes, strict CSP. Never commit tokens.
- The approved live-character detail sections request: `esi-location.read_location.v1`, `esi-location.read_ship_type.v1`, `esi-skills.read_skills.v1`, `esi-skills.read_skillqueue.v1`, `esi-wallet.read_character_wallet.v1`, `esi-clones.read_clones.v1`, `esi-universe.read_structures.v1`, `esi-planets.manage_planets.v1`, `esi-corporations.read_structures.v1`, `esi-industry.read_character_jobs.v1`, `esi-location.read_online.v1`, `esi-contracts.read_character_contracts.v1`, `esi-clones.read_implants.v1`, `esi-wallet.read_corporation_wallets.v1`, `esi-contracts.read_corporation_contracts.v1`, `esi-industry.read_corporation_jobs.v1`, `esi-industry.read_character_mining.v1`, `esi-industry.read_corporation_mining.v1`, `esi-planets.read_customs_offices.v1`, and `esi-corporations.read_divisions.v1`. The obsolete singular `esi-wallet.read_corporation_wallet.v1` is not requested.
- `esi-planets.manage_planets.v1` is used only for documented GET endpoints. The app does not call ESI write endpoints or change game state.
- Access tokens are session-scoped and refresh tokens are not retained. Each section is fetched only when selected; corporation failures are shown separately from personal data because roles and access vary. Paginated ESI lists are read page by page.
- Skill screens use `esi-skills.read_skillqueue.v1`, `esi-skills.read_skills.v1`, and `esi-clones.read_implants.v1`; finished queue entries are filtered by finish date.

## Licence
CCP Developer License Agreement: non-commercial, required proprietary notices, not presented as official, no tracking without consent. MIT covers only our code, not CCP assets or data.

## Milestones
| M | Done when |
| --- | --- |
| M0 Spikes | Browser SSO and cross-origin ESI proven from GitHub Pages; SDE import yields all P0-P4 items and schematics; plan for real colony fixtures |
| M1 Foundation | Installs, opens offline, nav works at 360px and desktop, core components, CI (types, lint, tests, build) |
| M2 Data | Ports and demo adapter: 2+ accounts, 4+ characters, a corporation, varied colonies; labelled demo data |
| M2b Live SSO | PKCE links one or more characters, validates token claims, fetches read-only live skills; tokens remain in the browser tab session |
| M3 Wallet | Aggregates reconcile to 0.01 ISK; filters combine; 10,000 entries scroll smoothly |
| M4 Simulator | Fixtures for all tiers, expiry, starvation, overflow; goods conserved; extractor follows the accepted ESI docs formula and is labelled approximate |
| M5 PI screens | Three levels reconcile; estimates show snapshot age |
| M5b Industry lists | Jobs, courier, mining work from demo data; older ledger entries persist |
| M6 Alerts and settings | Alerts fire without duplicates; preferences persist; docs complete |
| M7 Live character details | Per-character section preferences persist; selected-character and corporation data stay isolated; endpoint and role failures remain visible; only documented GET routes are used |

Release: domain branch coverage 90%+, E2E on mobile and desktop, no serious accessibility violations, first load under 250KB compressed JS. Publishing/deployment remains a separate user-approved action.
