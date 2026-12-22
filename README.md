# Eagle Company's Mobile Companion

An unofficial, read-only, mobile-first companion PWA for EVE Online. The project scope and product requirements are in [docs/SCOPE.md](docs/SCOPE.md).

Not affiliated with or endorsed by the makers of EVE Online. EVE Online and its assets belong to their owner; the MIT license covers only this project's code. Add the notice required by the CCP Developer License Agreement before release.

## Development

```sh
npm ci
npm run dev
```

The app is served under `/EVE-Companion/`, matching the GitHub Pages project path.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The E2E tests use the production build and verify responsive navigation and offline app-shell loading.

## Demo data

The M2 data layer provides deterministic synthetic records through typed, read-only repositories: two demo accounts, four characters, one corporation, and five varied colonies. Records are marked `source: "demo"`; they do not contain real player data and the demo adapter makes no SSO or ESI requests. The models and adapter live in `src/domain` and `src/data/demo`.
