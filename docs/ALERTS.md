# Alerts and preferences

The Notifications screen evaluates the current planetary-industry snapshots and industry job records while the app is open. It runs on startup and once per minute, and also supports a manual refresh. Current records are demo data; no ESI calls or operating-system/browser notifications are used.

## Alert rules

| Type | Trigger |
| --- | --- |
| Extractor expiry | An extractor is expired or its recorded expiry is within the configured warning lead time |
| Launchpad ready | Projected launchpad inventory reaches 80% of its recorded capacity; contents must still be launched manually |
| Production interrupted | A factory is disabled or the PI simulator reports it starved for inputs |
| Job complete | A job is ready, its scheduled completion time has passed, or an active job is due within the warning lead time |

When an active job's scheduled completion time has passed but its record is not marked ready, the alert says its status is unconfirmed. Paused jobs without a completion time do not generate completion alerts. Simulator-dependent alerts are estimates from the saved snapshot and are not live game-state confirmations.

Each alert uses a stable identity derived from its source record and event time. Re-evaluating the same condition updates the stored alert rather than adding another copy. First-seen time is retained when an alert is updated.

## Preferences and reset

All four alert types are enabled by default. The warning lead time defaults to 24 hours and can be set to event time, 6, 12, 24, 48, 72, or 168 hours. Launchpad alerts use the fixed 80% capacity threshold.

Alert records and preferences are stored locally in IndexedDB. Turning a type off stops new matching alerts but does not delete existing records. **Reset alert data** requires confirmation, clears saved alert records, and restores defaults. Any condition that is still active may create a new alert on the next evaluation. Reset does not remove static demo data or EVE SSO sessions.

The PI extractor model remains approximate and its real-reading accuracy criterion is still unverified; alerts derived from it should be treated as demo estimates.
