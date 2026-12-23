import { Link } from "react-router-dom";
import { useAlertCenter } from "../../app/AlertCenter";
import type { AlertType } from "../../domain/models";
import styles from "./NotificationsScreen.module.css";

const typeLabels: Record<AlertType, string> = {
  "extractor-expiry": "Extractor expiry",
  "launchpad-ready": "Launchpad ready",
  "production-interrupted": "Production interrupted",
  "job-complete": "Job complete",
};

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
  const { alerts, error, isLoading, refresh } = useAlertCenter();

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>App-generated alerts</p>
        <div className={styles.titleRow}>
          <div>
            <h1 className={styles.title}>Notifications</h1>
            <p className={styles.description}>
              Alerts are evaluated from the saved PI snapshot and demo industry jobs while the app is open.
            </p>
          </div>
          <button className={styles.button} onClick={() => void refresh()} type="button">
            Refresh
          </button>
        </div>
      </header>
      <p className={styles.notice}>
        PI alerts use simulated demo snapshots and industry alerts use demo jobs. They are not live EVE telemetry.
      </p>
      {error && <p className={styles.error} role="alert">Alerts could not be updated: {error}</p>}
      {isLoading ? (
        <p aria-live="polite" className={styles.empty}>Loading alerts…</p>
      ) : alerts.length === 0 ? (
        <p className={styles.empty}>No alert records. The alert list refreshes automatically while the app is open.</p>
      ) : (
        <ul aria-label="App-generated alerts" className={styles.alertList}>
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
