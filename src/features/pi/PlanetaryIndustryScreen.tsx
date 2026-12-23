import { Link } from "react-router-dom";
import { LiveCharacterPanelCard } from "../characters/LiveCharacterPanelCard";
import { useLiveCharacterPanels } from "../characters/useLiveCharacterPanels";
import styles from "./PlanetaryIndustryScreen.module.css";

export function PlanetaryIndustryScreen() {
  const state = useLiveCharacterPanels("pi");
  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Live ESI data · Read-only</p>
        <h1 className={styles.pageTitle}>Planetary industry</h1>
        <p className={styles.pageDescription}>
          Displays only planets, pins, links, routes, and contents returned by ESI. Colony layouts are observed data, not inferred maps; production forecasts and market estimates are not shown.
        </p>
      </header>
      {state.status === "loading" && (
        <p aria-live="polite">Loading connected characters…</p>
      )}
      {state.status === "error" && (
        <p className={styles.error} role="alert">Planetary industry data could not be loaded: {state.error}</p>
      )}
      {state.status === "ready" && state.entries.length === 0 && (
        <p>
          No characters are connected. <Link className={styles.connectLink} to="/characters">Connect a character</Link> to load planetary data.
        </p>
      )}
      {state.status === "ready" && state.entries.length > 0 && (
        <div className={styles.colonyList}>
          {state.entries.map((entry) => (
            <LiveCharacterPanelCard
              emptyMessage="ESI returned no planetary records for this character."
              entry={entry}
              key={entry.session.characterId}
              records={(entry.panel?.records ?? []).filter((record) =>
                record.kind === "planet" ||
                record.kind === "pin" ||
                record.kind === "link" ||
                record.kind === "route",
              )}
            />
          ))}
        </div>
      )}
    </section>
  );
}
