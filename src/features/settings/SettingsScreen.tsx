import { useState } from "react";
import { Link } from "react-router-dom";
import { useAlertCenter } from "../../app/AlertCenter";
import { createDefaultAlertPreferences } from "../../domain/alerts";
import type { AlertType } from "../../domain/models";
import styles from "./SettingsScreen.module.css";

const alertTypes: readonly { readonly type: AlertType; readonly label: string }[] = [
  { type: "extractor-expiry", label: "Extractor expiry" },
  { type: "launchpad-ready", label: "Launchpad ready" },
  { type: "production-interrupted", label: "Production interrupted" },
  { type: "job-complete", label: "Job complete" },
];

const warningLeadOptions = [
  { value: 0, label: "At event time" },
  { value: 6, label: "6 hours before" },
  { value: 12, label: "12 hours before" },
  { value: 24, label: "24 hours before" },
  { value: 48, label: "48 hours before" },
  { value: 72, label: "72 hours before" },
  { value: 168, label: "7 days before" },
];

export function SettingsScreen() {
  const { error, isLoading, preferences, reset, savePreferences } = useAlertCenter();
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  function setAlertEnabled(type: AlertType, enabled: boolean) {
    setResetMessage(null);
    void savePreferences((current) => ({
      ...current,
      enabledByType: { ...current.enabledByType, [type]: enabled },
    }));
  }

  function setWarningLeadHours(value: string) {
    const warningLeadHours = Number(value);
    if (!Number.isSafeInteger(warningLeadHours)) return;
    setResetMessage(null);
    void savePreferences((current) => ({ ...current, warningLeadHours }));
  }

  async function handleReset() {
    const confirmed = window.confirm(
      "Reset saved alert history and alert preferences on this device? EVE SSO sessions will remain connected.",
    );
    if (!confirmed) return;
    setResetMessage(null);
    if (await reset()) {
      setResetMessage("Alert history cleared and alert preferences restored to defaults.");
    }
  }

  const fallbackPreferences = createDefaultAlertPreferences();

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>On-device preferences</p>
        <h1 className={styles.title}>Settings</h1>
        <p className={styles.description}>
          Alert preferences are saved in this browser. Changing them does not contact EVE or change game state.
        </p>
      </header>
      {error && <p className={styles.error} role="alert">Settings could not be saved: {error}</p>}
      <section aria-labelledby="alert-preferences-title" className={styles.panel}>
        <h2 id="alert-preferences-title">Alert preferences</h2>
        {isLoading && <p aria-live="polite">Loading saved preferences…</p>}
        <fieldset disabled={isLoading || preferences === null}>
          <legend>Notify me about</legend>
          <div className={styles.options}>
            {alertTypes.map(({ type, label }) => (
              <label className={styles.checkbox} key={type}>
                <input
                  checked={(preferences ?? fallbackPreferences).enabledByType[type]}
                  onChange={(event) => setAlertEnabled(type, event.currentTarget.checked)}
                  type="checkbox"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className={styles.leadTime}>
          Warning lead time
          <select
            disabled={isLoading || preferences === null}
            onChange={(event) => setWarningLeadHours(event.currentTarget.value)}
            value={(preferences ?? fallbackPreferences).warningLeadHours}
          >
            {warningLeadOptions.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <p className={styles.note}>
          Disabling a type stops future matching alerts; saved alerts remain in Notifications. PI launch reminders use an 80% capacity threshold.
        </p>
        <Link className={styles.link} to="/notifications">View notifications</Link>
      </section>
      <section aria-labelledby="data-reset-title" className={styles.panel}>
        <h2 id="data-reset-title">Data reset</h2>
        <p className={styles.note}>
          This clears saved alert history and restores alert preferences. Static demo records and EVE SSO sessions are not removed. Active conditions may create new alerts on the next refresh.
        </p>
        <button
          className={styles.resetButton}
          disabled={isLoading}
          onClick={() => void handleReset()}
          type="button"
        >
          Reset alert data
        </button>
        {resetMessage && <p aria-live="polite" className={styles.success}>{resetMessage}</p>}
      </section>
    </section>
  );
}
