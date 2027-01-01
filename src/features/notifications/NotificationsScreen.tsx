import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useAlertCenter } from "../../app/AlertCenter";
import { useAppServices } from "../../app/services";
import type { CharacterDetailRecord } from "../../data/ports/repositories";
import {
  generatePiSnapshotAlerts,
  type PiNotificationCharacter,
  type PiNotificationPin,
} from "../../domain/piNotifications";
import type { AlertType } from "../../domain/models";
import { useLiveCharacterPanels } from "../characters/useLiveCharacterPanels";
import styles from "./NotificationsScreen.module.css";

const typeLabels: Record<AlertType, string> = {
  "extractor-expiry": "Extractor expiry",
  "launchpad-ready": "Launchpad ready",
  "production-interrupted": "Production interrupted",
  "job-complete": "Job complete",
  "storage-full": "PI storage full",
  "factory-input-shortage": "Likely factory input shortage",
};

function field(record: CharacterDetailRecord, label: string): string {
  return record.entries.find((entry) => entry.label === label)?.value ?? "Not reported";
}

function piSnapshotCharacters(
  entries: ReturnType<typeof useLiveCharacterPanels>["entries"],
): PiNotificationCharacter[] {
  return entries.flatMap(({ session, profile, panel }) => {
    if (!panel) return [];
    const planets = panel.records.filter((record) => record.kind === "planet");
    return [{
      id: session.characterId,
      name: profile?.characterName ?? session.characterName,
      planets: planets.map((planet) => ({
        id: planet.recordId ?? planet.groupId ?? planet.title,
        name: planet.title,
        lastUpdated: field(planet, "Last update"),
        pins: panel.records
          .filter((record) => record.kind === "pin" && record.groupId === planet.groupId)
          .flatMap((pin) => {
            if (!pin.piPin) return [];
            const kind: PiNotificationPin["kind"] | null = /extractor control unit/i.test(pin.title)
              ? "extractor"
              : /industry facility/i.test(pin.title)
                ? "factory"
                : /launchpad/i.test(pin.title)
                  ? "launchpad"
                  : /storage facility/i.test(pin.title)
                    ? "storage"
                    : null;
            return kind === null ? [] : [{
              id: pin.recordId ?? pin.title,
              name: pin.title,
              kind,
              reading: pin.piPin,
            }];
          }),
      })),
    }];
  });
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function safeInternalHref(href: string): string {
  return href.startsWith("/") && !href.startsWith("//") ? href : "/notifications";
}

export function NotificationsScreen() {
  const {
    alerts,
    error,
    isLoading,
    replaceAlertsForSource,
    preferences,
  } = useAlertCenter();
  const panels = useLiveCharacterPanels("pi");
  const { clock } = useAppServices();
  const syncedKey = useRef<string | null>(null);

  const snapshotKey = panels.entries
    .map(({ session, panel }) => `${session.characterId}:${panel?.observedAt ?? "unavailable"}`)
    .join("|");
  const preferenceKey = preferences
    ? `${preferences.warningLeadHours}:${JSON.stringify(preferences.enabledByType)}`
    : "";

  useEffect(() => {
    if (panels.status !== "ready" || preferences === null) return;
    if (panels.entries.some(({ panel }) => panel === null || panel.warnings.length > 0)) return;
    const syncKey = `${snapshotKey}::${preferenceKey}`;
    if (syncedKey.current === syncKey) return;
    let active = true;
    const now = clock.now();
    const candidates = generatePiSnapshotAlerts(
      piSnapshotCharacters(panels.entries),
      preferences,
      now,
    );
    void (async () => {
      await replaceAlertsForSource("demo", [], now.toISOString());
      if (active) {
        await replaceAlertsForSource("esi", candidates, now.toISOString());
        syncedKey.current = syncKey;
      }
    })();
    return () => {
      active = false;
    };
  }, [
    clock,
    panels.entries,
    panels.status,
    preferenceKey,
    preferences,
    replaceAlertsForSource,
    snapshotKey,
  ]);

  function refresh() {
    syncedKey.current = null;
    panels.refresh();
  }

  const panelErrors = panels.entries.flatMap(({ session, error: panelError }) =>
    panelError ? [`${session.characterName}: ${panelError}`] : [],
  );
  const panelWarnings = panels.entries.flatMap(({ session, panel }) =>
    (panel?.warnings ?? []).map((warning) => `${session.characterName}: ${warning}`),
  );

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Live notifications</p>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Notifications</h1>
            <p className={styles.description}>
              Assistance indicators are evaluated from recent ESI planetary-industry snapshots. They are not in-game notifications or confirmed facility fault states.
            </p>
          </div>
          <button className={styles.button} onClick={refresh} type="button">
            Refresh
          </button>
        </div>
      </header>
      <p className={styles.notice}>
        Extractor expiry, full observed storage, and likely factory input shortages are shown only when the PI snapshot is no more than seven days old. Verify all indicators in-game; this app cannot change colony state.
      </p>
      {error && <p className={styles.error} role="alert">Alerts could not be updated: {error}</p>}
      {panels.status === "error" && (
        <p className={styles.error} role="alert">PI data could not be refreshed: {panels.error}</p>
      )}
      {panelErrors.map((message) => (
        <p className={styles.error} key={message} role="alert">{message}</p>
      ))}
      {panelWarnings.map((message) => (
        <p className={styles.error} key={message} role="alert">
          {message} Existing alerts are retained until a complete PI panel refresh succeeds.
        </p>
      ))}
      {isLoading || panels.status === "loading" ? (
        <p aria-live="polite" className={styles.empty}>Loading alerts…</p>
      ) : alerts.length === 0 ? (
        <p className={styles.empty}>No assistance indicators were found in recent PI snapshots.</p>
      ) : (
        <ul aria-label="Live notifications" className={styles.alertList}>
          {alerts.map((alert) => (
            <li className={styles.alertCard} key={alert.id}>
              <div className={styles.alertHeading}>
                <span className={`${styles.severity} ${styles[`severity-${alert.severity}`]}`}>
                  {alert.severity}
                </span>
                <span className={styles.type}>{typeLabels[alert.type]}</span>
                <span className={styles.source}>{alert.source} data</span>
              </div>
              <h2>{alert.title}</h2>
              <p className={styles.location}>{alert.location}</p>
              <p className={styles.message}>{alert.message}</p>
              <p className={styles.timestamp}>
                Added {formatDateTime(alert.createdAt)}
                {alert.occurredAt !== alert.createdAt && ` · Event time ${formatDateTime(alert.occurredAt)}`}
              </p>
              <Link className={styles.link} to={safeInternalHref(alert.href)}>View related industry data</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
