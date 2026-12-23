import { Link } from "react-router-dom";
import { LiveCharacterPanelCard } from "../characters/LiveCharacterPanelCard";
import { useLiveCharacterPanels } from "../characters/useLiveCharacterPanels";
import styles from "./WalletScreen.module.css";

export function WalletScreen() {
  const state = useLiveCharacterPanels("wallet");
  const corporationGroups = new Set<string>();
  const panels = state.status === "ready"
    ? state.entries.map((entry) => {
      const corporationId = entry.profile?.corporationId;
      const showCorporationRecords =
        corporationId !== null &&
        corporationId !== undefined &&
        !corporationGroups.has(corporationId);
      if (showCorporationRecords && corporationId) {
        corporationGroups.add(corporationId);
      }
      return {
        entry,
        records: (entry.panel?.records ?? []).filter(
          (record) => record.ownerType !== "corporation" || showCorporationRecords,
        ),
      };
    })
    : [];

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Live ESI data · Read-only</p>
        <h1 className={styles.pageTitle}>Wallet</h1>
        <p className={styles.pageDescription}>
          Character and corporation balances and journal entries returned by ESI. Corporation access depends on your in-game roles.
        </p>
      </header>
      {state.status === "loading" && (
        <p aria-live="polite" className={styles.loading}>Loading connected characters…</p>
      )}
      {state.status === "error" && (
        <p className={styles.error} role="alert">Wallet data could not be loaded: {state.error}</p>
      )}
      {state.status === "ready" && state.entries.length === 0 && (
        <p className={styles.loading}>
          No characters are connected. <Link className={styles.connectLink} to="/characters">Connect a character</Link> to load wallet data.
        </p>
      )}
      {state.status === "ready" && state.entries.length > 0 && (
        <div className={styles.walletGroups}>
          {panels.map(({ entry, records }) => (
              <LiveCharacterPanelCard
                emptyMessage="ESI returned no wallet or journal records for this character."
                entry={entry}
                key={entry.session.characterId}
                records={records}
              />
          ))}
        </div>
      )}
    </section>
  );
}
