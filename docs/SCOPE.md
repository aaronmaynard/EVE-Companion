# Eagle Company's Mobile Companion: Project Scope, revision 2.3 (22 December 2026)

Replaces revision 2.2 (22 December 2026).

## Product
Eagle Company's Mobile Companion is an unofficial, mobile-first EVE Online companion PWA. Installable, no app store, hosted on GitHub Pages, no backend in the first release. **Read-only**: nothing starts, delivers, accepts or changes anything in game. No automation of the game.

## Release scope
In: app shell, PWA, read-only EVE SSO, per-character live ESI details, Wallet, Planetary Industry (PI), industry jobs and contracts, mining activity, Characters, Notifications, Settings, tests, and docs. Runtime gameplay records come only from ESI. Synthetic repositories remain test fixtures and must never be wired into the production application.
Later: backend and push, EVE notification feed, market arbitrage, and live notification sources supported by authoritative ESI data.

The app must not infer colony layouts, production forecasts, market values, mining values, or other gameplay facts not returned by ESI, except for the explicitly approved PI presentation estimates below. When data is missing, show an explicit empty, expired-session, or access-error state instead of substituting examples or estimates. Corporation data is tied to the selected character's current corporation and may be partial when roles are missing.

## Visual design
Photon-inspired: near-black surfaces, thin borders, notched corners, teal/cyan accent, dense rows, tabular numerals. Own line icons, **no emojis**, openly licensed font, no EVE logo. Touch targets at least 44px, WCAG AA, status never by colour alone. `docs/demo/index.html` is the visual reference; its values and simplified simulator are not requirements.

## Navigation and screens
Bottom bar (side rail on wide screens): Wallet, Industry, Characters, Notifications, Settings.

| Route | Contents |
| --- | --- |
| /wallet | ESI-returned character and corporation wallet balances and journal entries; explicit partial-access and empty states |
| /wallet/:id | Wallet detail route; data remains limited to records returned by ESI |
| /industry | Links to active industry jobs, courier contracts, mining, and planetary data |
| /industry/jobs/:activity | ESI-returned active jobs and their reported activity, status, runs, facility, blueprint, installer, and dates; optional time-derived progress is explicitly labeled as an estimate, not ESI telemetry |
| /industry/courier | ESI-returned courier contracts and reported status, route identifiers, volume, reward, collateral, and dates |
| /industry/mining | ESI-returned mining ledger, moon extraction, and observer records; no market valuation |
| /industry/pi | ESI-returned planets, pins, links, routes, and pin contents; observed storage fill, extractor-program time remaining, configured schematic products, and qualified resource-shortage indicators; immediate-action planets are marked with an accessible red alert icon |
| /characters | EVE SSO character connections and live skill summary |
| /characters/:id | Per-character selectable live status, skills/clones, wallet, PI planets and observed pins/links/routes, contracts, jobs, mining, and corporation structures/customs offices. Corporation data uses only the selected character's current corporation |
| /notifications | Snapshot-based PI assistance indicators for extractor expiry, full observed storage, and likely factory input shortages; no game-state changes or claims of confirmed facility faults |
| /settings | Read-only connection information and local notification-data reset; does not change EVE state |

## Architecture
React, TypeScript, Vite. React Router, TanStack Query, Zustand, Dexie, Zod, vite-plugin-pwa, CSS Modules with tokens, Vitest, Testing Library, fast-check, Playwright, MSW.

Layers: UI -> application (queries, view models, alert rules) -> domain (pure TS: money, valuation, PI simulator) -> ports (WalletRepo, ColonyRepo, CharacterRepo, IndustryRepo, PriceProvider, Clock) -> adapters (demo, read-only ESI, IndexedDB).
Domain imports nothing from React or network. Screens never call adapters. Time comes from an injected Clock.

    src/{app,ui,features,domain,data/{ports,demo,esi,cache},static-data}  tools/  docs/

## Data rules
- Every live record identifies ESI as its source and includes the observation time or endpoint warning.
- Successful character profiles, skill summaries, and complete detail panels may be retained in an in-memory browser cache for at most 10 minutes, keyed by character and page section. Errors and partial panels are not cached; explicit refresh bypasses the page cache. Cached gameplay data and tokens are not written to persistent browser storage.
- Render ISK, quantities, statuses, and timestamps only when returned by ESI; do not generate wallet trends, income totals, mining valuations, or production forecasts from incomplete snapshots. Industry-job progress may be estimated from ESI-reported start/end times and the current time only when clearly labeled as estimated; it is not an ESI-reported progress value.
- Show ESI-provided planet, pin, link, route, wallet, journal, job, contract, mining, and corporation records without inventing fields.
- Keep personal and corporation results distinct. Corporation access errors must not hide successfully loaded personal results.
- Test fixtures may exercise historical domain models, but they must not be instantiated by the production entry point.

## PI data policy
The former simulator is not part of the application runtime. ESI colony layout responses may be displayed as returned (including observed pins, links, routes, and contents). The PI screen may also show these bounded, read-only derivations:

- Observed storage volume is the sum of ESI-reported pin contents multiplied by the corresponding official ESI type volumes; launchpad/storage capacity comes from the official ESI type record. Display the content volume, capacity, and snapshot time. Do not extrapolate future inventory or production.
- Extractor-program progress and remaining time may be derived from ESI-reported `install_time` and `expiry_time` and the injected Clock. Label it as a time-based estimate, not ESI telemetry; never substitute cycle progress for whole-program progress.
- A factory's configured inputs and outputs may be resolved from its ESI `factory_details.schematic_id` using the official SDE `planetSchematics` record. This identifies the configured recipe, not proof that the facility is operating or producing.
- A "likely waiting for resources" indicator may compare the configured recipe inputs with ESI-reported contents only when the planet's ESI `last_update` is no more than seven days old. Label it as an estimate based on that snapshot. If the snapshot is stale, recipe/contents data is missing, or the facility has another failure, report the status as unknown. ESI does not provide PI facility fault states or stall reasons.
- The Notifications screen may derive extractor-expiry warnings, full-storage alerts (observed contents at or above reported capacity), and likely factory-input-shortage estimates from the same PI panel snapshots, only when the planet snapshot is no more than seven days old. Each alert links to its planet and explains that it is snapshot-derived; factory input comparisons do not prove a facility fault. Refresh replaces only app-generated ESI PI alerts and removes legacy demo alerts without deleting unrelated live records. This is not an ESI notification feed, background service, or push-notification source.
- The PI planet list and detail header may show an immediate-action alert icon only for a fresh snapshot with an expired extractor program or observed storage at or above capacity. The icon is not shown for stale snapshots or likely factory input shortages, which remain estimates rather than confirmed urgent faults.

The screen must not reconstruct graph geometry, predict production, or claim an actual facility status or failure cause that ESI does not report. Formula documentation may remain for historical reference, but calculations must not be presented as live EVE telemetry.

## ESI constraints (verify against the current OpenAPI spec)
- Colony data updates only when viewed in the game client.
- Token-bucket rate limits per route group; central scheduler honouring cache headers and Retry-After; pin X-Compatibility-Date.
- Wallet group about 150 tokens/15 min; notifications about 15/15 min; jobs, mining and colonies share a group per character.
- Journal, mining ledger and contracts reach back about 30 days: persist history.
- Corporation wallets and jobs need in-game roles.
- Planetary recipes come from the official Static Data Export; item volumes and structure capacities come from official ESI type records.
- Sign-in: EVE SSO, OAuth PKCE, minimum scopes, strict CSP. Keep access tokens session-scoped. Retain EVE SSO refresh tokens in persistent browser storage for automatic renewal; refresh tokens are sensitive credentials accessible to same-origin application code, must never be committed or logged, and must be removed when the user disconnects a character. Never retain client secrets.
- The approved live-character detail sections request: `esi-location.read_location.v1`, `esi-location.read_ship_type.v1`, `esi-skills.read_skills.v1`, `esi-skills.read_skillqueue.v1`, `esi-wallet.read_character_wallet.v1`, `esi-clones.read_clones.v1`, `esi-universe.read_structures.v1`, `esi-planets.manage_planets.v1`, `esi-corporations.read_structures.v1`, `esi-industry.read_character_jobs.v1`, `esi-location.read_online.v1`, `esi-contracts.read_character_contracts.v1`, `esi-clones.read_implants.v1`, `esi-wallet.read_corporation_wallets.v1`, `esi-contracts.read_corporation_contracts.v1`, `esi-industry.read_corporation_jobs.v1`, `esi-industry.read_character_mining.v1`, `esi-industry.read_corporation_mining.v1`, `esi-planets.read_customs_offices.v1`, and `esi-corporations.read_divisions.v1`. The obsolete singular `esi-wallet.read_corporation_wallet.v1` is not requested.
- `esi-planets.manage_planets.v1` is used only for documented GET endpoints. The app does not call ESI write endpoints or change game state.
- Access tokens are session-scoped; refresh tokens are retained in persistent browser storage and used only to renew EVE SSO access tokens. Refresh-token storage is cleared on disconnect. Each section is fetched only when selected; corporation failures are shown separately from personal data because roles and access vary. Paginated ESI lists are read page by page.
- Skill screens use `esi-skills.read_skillqueue.v1`, `esi-skills.read_skills.v1`, and `esi-clones.read_implants.v1`; finished queue entries are filtered by finish date.

## Licence
CCP Developer License Agreement: non-commercial, required proprietary notices, not presented as official, no tracking without consent. MIT covers only our code, not CCP assets or data.

## Milestones
| M | Done when |
| --- | --- |
| M0 Spikes | Browser SSO and cross-origin ESI proven from GitHub Pages; SDE import yields all P0-P4 items and schematics; plan for real colony fixtures |
| M1 Foundation | Installs, opens offline, nav works at 360px and desktop, core components, CI (types, lint, tests, build) |
| M2 Data | Historical deterministic demo adapter; demo fixtures are test-only and not wired into the runtime |
| M2b Live SSO | PKCE links one or more characters, validates token claims, fetches read-only live skills; access tokens remain session-scoped and refresh tokens support renewal across browser restarts |
| M3 Wallet | Live character and corporation balances and journals come from ESI; missing permissions remain visible |
| M4 Simulator | Retired from runtime; no inferred production or market estimates are shown |
| M5 PI screens | ESI-returned planet, pin, link, route, and contents fields, with approved snapshot-based storage, extractor-time, configured-recipe, and qualified resource-shortage indicators |
| M5b Industry lists | Live jobs, contracts, mining, and corporation records come from ESI; names resolve from authoritative ESI data, and any date-derived job progress is clearly marked as estimated |
| M6 Alerts and settings | Fresh-snapshot PI assistance indicators are generated and persisted without changing game state; stale snapshots create no alerts; legacy demo alerts are removed |
| M7 Live character details | Per-character section preferences persist; selected-character and corporation data stay isolated; endpoint and role failures remain visible; only documented GET routes are used |

Release: domain branch coverage 90%+, E2E on mobile and desktop, no serious accessibility violations, first load under 250KB compressed JS. Publishing/deployment remains a separate user-approved action.
