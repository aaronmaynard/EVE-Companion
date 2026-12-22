# Eagle Company's Mobile Companion: Project Scope, revision 2.2 (22 December 2026)

Replaces revision 2.1 (22 December 2026), which replaced revision 2.0 (22 December 2026).

## Product
Eagle Company's Mobile Companion is an unofficial, mobile-first EVE Online companion PWA. Installable, no app store, hosted on GitHub Pages, no backend in the first release. **Read-only**: nothing starts, delivers, accepts or changes anything in game. No automation of the game.

## Release scope
In: app shell, PWA, UI components, deterministic demo data, read-only EVE SSO and live skills, Wallet, Planetary Industry (PI), PI simulator, industry job lists, courier contracts, mining ledger, Characters, in-app alerts, Settings, tests, docs.
Later: additional live ESI endpoints, backend and push, EVE notification feed, market arbitrage.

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
| /industry/pi/:characterId/:planetId | Facilities, extractors, routes, production chain, layout map, forecast slider (7 days), depletion and saturation. **Launchpad and storage shown separately**, with a prompt to launch to the customs office (default 80% full) |
| /characters | Log-in option, portraits, ship, docking, location, balance, online state. No PI links |
| /characters/:id | Attributes, then active-clone implants, then skill queue |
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
Pure, event-driven function: (snapshot, static data, target time) -> state, events, 24h rates, warnings. Move goods along routes limited by quantity and capacity; factories start only with full inputs; record starvation, overflow, saturation, expiry. Extractor decay uses the community formula, validated against real in-game readings and labelled approximate until it matches. Manual hauling and restarts since the snapshot are unknowable: show snapshot age.
Health: Critical (expired, losing goods, stopped), Warning (within 24h), Stale (snapshot older than 7 days), Healthy.

## ESI constraints (verify against the current OpenAPI spec)
- Colony data updates only when viewed in the game client.
- Token-bucket rate limits per route group; central scheduler honouring cache headers and Retry-After; pin X-Compatibility-Date.
- Wallet group about 150 tokens/15 min; notifications about 15/15 min; jobs, mining and colonies share a group per character.
- Journal, mining ledger and contracts reach back about 30 days: persist history.
- Corporation wallets and jobs need in-game roles.
- Recipes, volumes, capacities come from the Static Data Export.
- Sign-in: EVE SSO, OAuth PKCE, minimum scopes, strict CSP. Never commit tokens.
- Initial live-data connection requests only `esi-skills.read_skills.v1`; access tokens are session-scoped and refresh tokens are not retained.
- Skill screens: esi-skills.read_skillqueue.v1, esi-skills.read_skills.v1, esi-clones.read_implants.v1. Filter finished queue entries by finish date.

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
| M4 Simulator | Fixtures for all tiers, expiry, starvation, overflow; goods conserved; extractor within 1% of real readings |
| M5 PI screens | Three levels reconcile; estimates show snapshot age |
| M5b Industry lists | Jobs, courier, mining work from demo data; older ledger entries persist |
| M6 Alerts, release | Alerts fire without duplicates; preferences persist; docs complete |

Release: domain branch coverage 90%+, E2E on mobile and desktop, no serious accessibility violations, first load under 250KB compressed JS, no live authenticated calls.
