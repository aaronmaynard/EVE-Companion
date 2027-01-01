import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAppServices } from "../../app/services";
import type {
  CharacterDetailRecord,
} from "../../data/ports/repositories";
import { estimateIndustryJobProgress } from "../../domain/industryProgress";
import { useLiveCharacterPanels, type LiveCharacterPanelEntry } from "../characters/useLiveCharacterPanels";
import styles from "./IndustryListsScreen.module.css";

type ActivityFilter = "all" | "manufacturing" | "research" | "copying" | "invention" | "reactions";
type ContractFilter = "pending" | "active" | "completed" | "other";
type MiningView = "ledger" | "extractions" | "observers";

interface LiveRecord {
  readonly record: CharacterDetailRecord;
  readonly entry: LiveCharacterPanelEntry;
}

const activityTabs: readonly {
  readonly id: ActivityFilter;
  readonly label: string;
  readonly activityIds: readonly number[];
}[] = [
  { id: "all", label: "All", activityIds: [] },
  { id: "manufacturing", label: "Manufacturing", activityIds: [1] },
  { id: "research", label: "Research", activityIds: [3, 4] },
  { id: "copying", label: "Copying", activityIds: [5] },
  { id: "invention", label: "Invention", activityIds: [8] },
  { id: "reactions", label: "Reactions", activityIds: [9] },
];

function field(record: CharacterDetailRecord, label: string): string {
  return record.entries.find((entry) => entry.label === label)?.value ?? "Not reported";
}

function ownerName({ record, entry }: LiveRecord): string {
  return record.ownerType === "corporation"
    ? entry.profile?.corporationName ?? "Corporation"
    : entry.profile?.characterName ?? entry.session.characterName;
}

function installerName({ record, entry }: LiveRecord): string {
  const resolvedName = field(record, "Installer");
  if (resolvedName !== "Installer name unavailable") return resolvedName;
  return record.installerId === entry.session.characterId
    ? entry.profile?.characterName ?? entry.session.characterName
    : resolvedName;
}

function collectRecords(
  entries: readonly LiveCharacterPanelEntry[],
  kind: CharacterDetailRecord["kind"],
): LiveRecord[] {
  const seen = new Set<string>();
  const records: LiveRecord[] = [];
  for (const entry of entries) {
    for (const record of entry.panel?.records ?? []) {
      if (record.kind !== kind) continue;
      const ownerId = record.ownerType === "corporation"
        ? record.groupId
        : entry.session.characterId;
      const key = `${record.ownerType}:${ownerId}:${record.recordId ?? record.title}`;
      if (seen.has(key)) continue;
      seen.add(key);
      records.push({ record, entry });
    }
  }
  return records;
}

function LiveState({
  status,
  error,
  entries,
}: {
  readonly status: "loading" | "ready" | "error";
  readonly error: string | null;
  readonly entries: readonly LiveCharacterPanelEntry[];
}) {
  if (status === "loading") {
    return <p aria-live="polite" className={styles.stateMessage}>Loading live ESI records…</p>;
  }
  if (status === "error") {
    return <p className={styles.error} role="alert">Industry data could not be loaded: {error}</p>;
  }
  if (entries.length === 0) {
    return (
      <p className={styles.stateMessage}>
        No characters are connected. <Link className={styles.connectLink} to="/characters">Connect a character</Link> to load industry data.
      </p>
    );
  }
  return null;
}

function PanelWarnings({ entries }: { readonly entries: readonly LiveCharacterPanelEntry[] }) {
  const warnings = entries.flatMap((entry) => [
    ...(entry.panel?.warnings ?? []).map((warning) => `${entry.session.characterName}: ${warning}`),
    ...(entry.error ? [`${entry.session.characterName}: ${entry.error}`] : []),
  ]);
  if (warnings.length === 0) return null;
  return (
    <div className={styles.warnings} role="status">
      {warnings.map((warning, index) => <p key={`${index}-${warning}`}>{warning}</p>)}
    </div>
  );
}

function PageHeader({
  title,
  description,
}: {
  readonly title: string;
  readonly description: string;
}) {
  return (
    <header className={styles.header}>
      <p className={styles.eyebrow}>Live ESI data · Read-only</p>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.description}>{description}</p>
      <Link className={styles.backLink} to="/industry">‹ Back to Industry</Link>
    </header>
  );
}

function JobCard({ item, now }: { readonly item: LiveRecord; readonly now: Date }) {
  const { record } = item;
  const activityId = record.activityId;
  const activity = activityTabs.find(({ activityIds }) => activityIds.includes(activityId ?? -1))?.label
    ?? `Activity ${field(record, "Activity ID")}`;
  const progress = field(record, "Status") === "active"
    ? estimateIndustryJobProgress(field(record, "Start"), field(record, "End"), now)
    : null;
  return (
    <article className={styles.jobCard}>
      <div className={styles.jobHeading}>
        <div>
          <p className={styles.ownerLine}>{ownerName(item)}</p>
          <h3>{field(record, "Blueprint")}</h3>
        </div>
        <span className={styles.activityTag}>{activity}</span>
      </div>
      <dl className={styles.detailGrid}>
        <div><dt>Status</dt><dd>{field(record, "Status")}</dd></div>
        <div><dt>Runs</dt><dd>{field(record, "Runs")}</dd></div>
        <div><dt>Facility</dt><dd>{field(record, "Facility")}</dd></div>
        <div><dt>Installer</dt><dd>{installerName(item)}</dd></div>
        <div><dt>Start</dt><dd>{field(record, "Start")}</dd></div>
        <div><dt>End</dt><dd>{field(record, "End")}</dd></div>
      </dl>
      {progress !== null && (
        <div className={styles.jobProgress}>
          <div className={styles.progressHeading}>
            <span>Estimated progress</span>
            <strong>{progress}%</strong>
          </div>
          <progress
            aria-label="Estimated job progress"
            className={styles.progressBar}
            max={100}
            value={progress}
          />
          <small>Estimate from ESI-reported start and end times, not ESI telemetry.</small>
        </div>
      )}
    </article>
  );
}

function activityHref(activity: ActivityFilter): string {
  return `/industry/jobs/${activity}`;
}

export function IndustryJobsScreen() {
  const { clock } = useAppServices();
  const [now, setNow] = useState(() => clock.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(clock.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [clock]);
  const { activity: routeActivity } = useParams();
  const selectedActivity = activityTabs.find(({ id }) => id === routeActivity)?.id ?? "all";
  const state = useLiveCharacterPanels("jobs");
  const entries = useMemo(() => state.status === "ready" ? state.entries : [], [state]);
  const jobs = useMemo(() => collectRecords(entries, "job"), [entries]);
  const filteredJobs = selectedActivity === "all"
    ? jobs
    : jobs.filter(({ record }) =>
      activityTabs.find(({ id }) => id === selectedActivity)?.activityIds.includes(record.activityId ?? -1),
    );

  return (
    <section className={styles.page}>
      <PageHeader
        description="Select an industry activity to view only the matching active jobs returned by ESI."
        title="Industry jobs"
      />
      <LiveState status={state.status} error={state.error} entries={state.entries} />
      {state.status === "ready" && state.entries.length > 0 && (
        <>
          <PanelWarnings entries={entries} />
          <nav aria-label="Industry job activities" className={styles.tabs}>
            {activityTabs.map(({ id, label }) => {
              const count = id === "all"
                ? jobs.length
                : jobs.filter(({ record }) =>
                  activityTabs.find((tab) => tab.id === id)?.activityIds.includes(record.activityId ?? -1),
                ).length;
              return (
                <Link
                  aria-current={selectedActivity === id ? "page" : undefined}
                  className={selectedActivity === id ? styles.activeTab : styles.tab}
                  key={id}
                  to={activityHref(id)}
                >
                  {label}<small>{count}</small>
                </Link>
              );
            })}
          </nav>
          <section aria-label={`${selectedActivity} industry jobs`} className={styles.window}>
            <h2>{activityTabs.find(({ id }) => id === selectedActivity)?.label} jobs</h2>
            {filteredJobs.length > 0 ? (
              <div className={styles.cards}>
                {filteredJobs.map((item, index) => (
                  <JobCard
                    item={item}
                    now={now}
                    key={`${item.record.ownerType}-${item.record.groupId}-${item.record.recordId ?? index}`}
                  />
                ))}
              </div>
            ) : (
              <p className={styles.empty}>ESI returned no jobs for this activity.</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}

const contractTabs: readonly { readonly id: ContractFilter; readonly label: string }[] = [
  { id: "pending", label: "Pending" },
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "other", label: "Other" },
];

function contractStatus(record: CharacterDetailRecord): ContractFilter {
  const status = field(record, "Status").toLowerCase();
  if (status === "outstanding" || status === "pending") return "pending";
  if (status === "in_progress" || status === "active") return "active";
  if (["finished", "finished_issuer", "finished_contractor", "completed"].includes(status)) {
    return "completed";
  }
  return "other";
}

function ContractCard({ item }: { readonly item: LiveRecord }) {
  const { record } = item;
  const reward = field(record, "Reward");
  const collateral = field(record, "Collateral");
  const volume = field(record, "Volume m³");
  return (
    <article className={styles.contractCard}>
      <div className={styles.contractHeading}>
        <div>
          <p className={styles.ownerLine}>{ownerName(item)} · {field(record, "Availability")}</p>
          <h3>{field(record, "Start location ID")} → {field(record, "End location ID")}</h3>
        </div>
        <span className={styles.statusTag}>{field(record, "Status")}</span>
      </div>
      <dl className={styles.detailGrid}>
        <div><dt>Volume</dt><dd>{volume === "Not reported" ? volume : `${volume} m³`}</dd></div>
        <div><dt>Reward</dt><dd>{reward}</dd></div>
        <div><dt>Collateral</dt><dd>{collateral}</dd></div>
        <div><dt>Issued</dt><dd>{field(record, "Issued")}</dd></div>
        <div><dt>Expires</dt><dd>{field(record, "Expires")}</dd></div>
      </dl>
      {field(record, "Title") !== "Not reported" && (
        <p className={styles.contractTitle}>{field(record, "Title")}</p>
      )}
    </article>
  );
}

export function CourierContractsScreen() {
  const [selectedStatus, setSelectedStatus] = useState<ContractFilter>("pending");
  const state = useLiveCharacterPanels("contracts");
  const entries = useMemo(() => state.status === "ready" ? state.entries : [], [state]);
  const contracts = useMemo(
    () => collectRecords(entries, "contract").filter(({ record }) =>
      field(record, "Type").toLowerCase() === "courier",
    ),
    [entries],
  );
  const visibleContracts = contracts.filter(({ record }) => contractStatus(record) === selectedStatus);

  return (
    <section className={styles.page}>
      <PageHeader
        description="Browse courier contracts by status. Locations and financial terms are shown as ESI reports them."
        title="Courier contracts"
      />
      <LiveState status={state.status} error={state.error} entries={state.entries} />
      {state.status === "ready" && state.entries.length > 0 && (
        <>
          <PanelWarnings entries={entries} />
          <nav aria-label="Courier contract status" className={styles.tabs}>
            {contractTabs.map(({ id, label }) => {
              const count = contracts.filter(({ record }) => contractStatus(record) === id).length;
              return (
                <button
                  aria-pressed={selectedStatus === id}
                  className={selectedStatus === id ? styles.activeTab : styles.tab}
                  key={id}
                  onClick={() => setSelectedStatus(id)}
                  type="button"
                >
                  {label}<small>{count}</small>
                </button>
              );
            })}
          </nav>
          <section className={styles.window}>
            <h2>{contractTabs.find(({ id }) => id === selectedStatus)?.label} contracts</h2>
            {visibleContracts.length > 0 ? (
              <div className={styles.cards}>
                {visibleContracts.map((item, index) => (
                  <ContractCard
                    item={item}
                    key={`${item.record.ownerType}-${item.record.groupId}-${item.record.recordId ?? index}`}
                  />
                ))}
              </div>
            ) : (
              <p className={styles.empty}>ESI returned no {selectedStatus} courier contracts.</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}

const miningTabs: readonly { readonly id: MiningView; readonly label: string; readonly kind: CharacterDetailRecord["kind"] }[] = [
  { id: "ledger", label: "Ledger", kind: "mining" },
  { id: "extractions", label: "Moon extractions", kind: "extraction" },
  { id: "observers", label: "Observers", kind: "observer" },
];

function MiningCard({ item, view }: { readonly item: LiveRecord; readonly view: MiningView }) {
  const { record } = item;
  if (view === "ledger") {
    return (
      <article className={styles.miningRow}>
        <div>
          <h3>Ore type {field(record, "Ore type ID")}</h3>
          <p>{ownerName(item)} · System {field(record, "Solar system ID")}</p>
          <small>{field(record, "Date")}</small>
        </div>
        <strong>{field(record, "Quantity")}</strong>
      </article>
    );
  }
  if (view === "extractions") {
    return (
      <article className={styles.miningRow}>
        <div>
          <h3>Moon {record.title.replace("Extraction ", "")}</h3>
          <p>{ownerName(item)} · Structure {field(record, "Structure ID")}</p>
          <small>Chunk arrival: {field(record, "Chunk arrival")}</small>
        </div>
        <span>{field(record, "Start")}</span>
      </article>
    );
  }
  return (
    <article className={styles.miningRow}>
      <div>
        <h3>{record.title}</h3>
        <p>Character ID {field(record, "Character ID")}</p>
        <small>Updated {field(record, "Last updated")}</small>
      </div>
      <strong>{field(record, "Quantity")}</strong>
    </article>
  );
}

export function MiningLedgerScreen() {
  const [view, setView] = useState<MiningView>("ledger");
  const [characterId, setCharacterId] = useState("all");
  const state = useLiveCharacterPanels("mining");
  const entries = useMemo(() => state.status === "ready" ? state.entries : [], [state]);
  const filteredEntries = characterId === "all"
    ? entries
    : entries.filter((entry) => entry.session.characterId === characterId);
  const records = useMemo(
    () => collectRecords(filteredEntries, miningTabs.find((tab) => tab.id === view)?.kind ?? "mining"),
    [filteredEntries, view],
  );

  return (
    <section className={styles.page}>
      <PageHeader
        description="Review the mining ledger and corporation moon records separately. Quantities are not converted to market values."
        title="Mining activity"
      />
      <LiveState status={state.status} error={state.error} entries={state.entries} />
      {state.status === "ready" && state.entries.length > 0 && (
        <>
          <PanelWarnings entries={entries} />
          <div className={styles.miningControls}>
            <label>
              Character
              <select value={characterId} onChange={(event) => setCharacterId(event.target.value)}>
                <option value="all">All characters</option>
                {state.entries.map((entry) => (
                  <option key={entry.session.characterId} value={entry.session.characterId}>
                    {entry.session.characterName}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <nav aria-label="Mining data windows" className={styles.tabs}>
            {miningTabs.map(({ id, label }) => (
              <button
                aria-pressed={view === id}
                className={view === id ? styles.activeTab : styles.tab}
                key={id}
                onClick={() => setView(id)}
                type="button"
              >
                {label}
              </button>
            ))}
          </nav>
          <section className={styles.window}>
            <h2>{miningTabs.find(({ id }) => id === view)?.label}</h2>
            {records.length > 0 ? (
              <div className={styles.cards}>
                {records.map((item, index) => (
                  <MiningCard
                    item={item}
                    key={`${item.record.ownerType}-${item.record.groupId}-${item.record.recordId ?? index}`}
                    view={view}
                  />
                ))}
              </div>
            ) : (
              <p className={styles.empty}>ESI returned no records for this window and character filter.</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
