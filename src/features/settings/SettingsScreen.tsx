import { useState } from "react";
import { Link } from "react-router-dom";
import { useAlertCenter } from "../../app/AlertCenter";
import styles from "./SettingsScreen.module.css";

export function SettingsScreen() {
  const { error, isLoading, reset } = useAlertCenter();
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  async function handleReset() {
    const confirmed = window.confirm(
      "Clear locally saved notification history and preferences? EVE SSO sessions will remain connected.",
    );
    if (!confirmed) return;
    setResetMessage(null);
    if (await reset()) {
      setResetMessage("Local notification history cleared and preferences restored.");
    }
  }

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>On-device settings</p>
        <h1 className={styles.title}>Settings</h1>
        <p className={styles.description}>
          EVE Companion reads data from your connected characters. Requests are read-only and do not change game state.
        </p>
      </header>
      <section aria-labelledby="notifications-title" className={styles.panel}>
        <h2 id="notifications-title">Notifications</h2>
        <p className={styles.note}>
          Live notification sources are not currently supported. The app does not create alerts from estimates or sample data.
        </p>
        <Link className={styles.link} to="/notifications">View notifications</Link>
      </section>
      <section aria-labelledby="data-reset-title" className={styles.panel}>
        <h2 id="data-reset-title">Data reset</h2>
        <p className={styles.note}>
          Clear locally saved notification history and preferences. Connected EVE SSO sessions are not removed.
        </p>
        {error && <p className={styles.error} role="alert">Settings could not be updated: {error}</p>}
        <button
          className={styles.resetButton}
          disabled={isLoading}
          onClick={() => void handleReset()}
          type="button"
        >
          Clear local notification data
        </button>
        {resetMessage && <p aria-live="polite" className={styles.success}>{resetMessage}</p>}
      </section>
    </section>
  );
}
