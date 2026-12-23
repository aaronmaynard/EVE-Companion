import { Link } from "react-router-dom";
import type { CharacterDetailRecord, CharacterDetailSection } from "../../data/ports/repositories";
import { LiveCharacterPanelCard } from "../characters/LiveCharacterPanelCard";
import { useLiveCharacterPanels } from "../characters/useLiveCharacterPanels";
import styles from "./IndustryListsScreen.module.css";

type RecordFilter = (record: CharacterDetailRecord) => boolean;

function IndustryRecordsScreen({
  section,
  title,
  description,
  filter,
  emptyMessage,
}: {
  readonly section: CharacterDetailSection;
  readonly title: string;
  readonly description: string;
  readonly filter: RecordFilter;
  readonly emptyMessage: string;
}) {
  const state = useLiveCharacterPanels(section);
  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Live ESI data · Read-only</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.description}>{description}</p>
      </header>
      <Link className={styles.backLink} to="/industry">Back to Industry</Link>
      {state.status === "loading" && (
        <p aria-live="polite" className={styles.message}>Loading connected characters…</p>
      )}
      {state.status === "error" && (
        <p className={styles.error} role="alert">Could not load live industry data: {state.error}</p>
      )}
      {state.status === "ready" && state.entries.length === 0 && (
        <p className={styles.message}>
          No characters are connected. <Link className={styles.connectLink} to="/characters">Connect a character</Link> to load industry data.
        </p>
      )}
      {state.status === "ready" && state.entries.length > 0 && (
        <div className={styles.cards}>
          {state.entries.map((entry) => (
            <LiveCharacterPanelCard
              emptyMessage={emptyMessage}
              entry={entry}
              key={entry.session.characterId}
              records={(entry.panel?.records ?? []).filter(filter)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function IndustryJobsScreen() {
  return (
    <IndustryRecordsScreen
      description="Active industry jobs and the activity, status, runs, facility, blueprint, and dates returned by ESI."
      emptyMessage="ESI returned no active industry jobs for this character."
      filter={(record) => record.kind === "job"}
      section="jobs"
      title="Industry jobs"
    />
  );
}

export function CourierContractsScreen() {
  return (
    <IndustryRecordsScreen
      description="Character and corporation courier contracts returned by ESI. ISK values are shown only when ESI provides them."
      emptyMessage="ESI returned no courier contracts for this character."
      filter={(record) =>
        record.kind === "contract" &&
        record.entries.some(({ label, value }) => label === "Type" && value.toLowerCase() === "courier")
      }
      section="contracts"
      title="Courier contracts"
    />
  );
}

export function MiningLedgerScreen() {
  return (
    <IndustryRecordsScreen
      description="Mining ledger entries, moon extraction schedules, and observer records directly returned by ESI. Quantities are not converted to market values."
      emptyMessage="ESI returned no mining ledger or corporation extraction records for this character."
      filter={(record) =>
        record.kind === "mining" ||
        record.kind === "extraction" ||
        record.kind === "observer"
      }
      section="mining"
      title="Mining activity"
    />
  );
}
