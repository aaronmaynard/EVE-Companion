# Instructions
- `docs/SCOPE.md` is the source of truth. Ask before deviating from it.
- Work one milestone at a time. Propose a plan and wait for approval before writing code; stop when the milestone's criteria are met.
- TypeScript strict. Keep domain logic pure and tested. Screens use ports, never adapters.
- Read-only product: never add calls or scopes that change game state.
- No emojis in the UI or code. No EVE logo.
- Never commit secrets, tokens or real player data. The repo may be public.
- Do not invent ESI behaviour: check the official spec and record findings in `docs/`.
- `docs/demo/index.html` shows look and flow only; do not copy its code.
