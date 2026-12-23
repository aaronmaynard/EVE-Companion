import { useState } from "react";
import type { CharacterDetailRecord } from "../../data/ports/repositories";
import { Link } from "react-router-dom";
import type { LiveCharacterPanelEntry } from "./useLiveCharacterPanels";
import styles from "./LiveCharacterPanelCard.module.css";

export function LiveCharacterPanelCard({
  entry,
  records,
  emptyMessage,
}: {
  readonly entry: LiveCharacterPanelEntry;
  readonly records: readonly CharacterDetailRecord[];
  readonly emptyMessage: string;
}) {
  const [visibleCount, setVisibleCount] = useState(50);
  const { profile, panel, session, error } = entry;
  return (
    <article className={styles.character}>
      <header className={styles.header}>
        <div>
          <h2>{profile?.characterName ?? session.characterName}</h2>
          <p>
            {profile?.corporationName
              ? `${profile.corporationName}${profile.corporationTicker ? ` [${profile.corporationTicker}]` : ""}`
              : profile?.corporationId
                ? `Corporation ID ${profile.corporationId}`
                : "Corporation unavailable"}
          </p>
        </div>
        <Link to={`/characters/${session.characterId}`}>Character details</Link>
      </header>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {profile?.warnings.map((warning) => (
        <p className={styles.warning} key={warning}>{warning}</p>
      ))}
      {panel?.warnings.map((warning) => (
        <p className={styles.warning} key={warning}>{warning}</p>
      ))}
      {panel && (
        <p className={styles.observed}>
          Source: {panel.source.toUpperCase()} · Observed {panel.observedAt}
        </p>
      )}
      {!error && records.length === 0 && (
        <p className={styles.empty}>{panel ? emptyMessage : "Loading live data…"}</p>
      )}
      {records.length > 0 && (
        <div className={styles.records}>
          {records.slice(0, visibleCount).map((record, index) => (
            <section className={styles.record} key={`${record.title}-${index}`}>
              <h3>{record.title}</h3>
              <dl>
                {record.entries.map(({ label, value }) => (
                  <div className={styles.field} key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          {visibleCount < records.length && (
            <button
              className={styles.showMore}
              onClick={() => setVisibleCount((count) => count + 50)}
              type="button"
            >
              Show more records ({records.length - visibleCount} remaining)
            </button>
          )}
        </div>
      )}
    </article>
  );
}
