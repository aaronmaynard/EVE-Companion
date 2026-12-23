import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAppServices } from "../../app/services";
import {
  filterMiningEntries,
  getJobProgressPercent,
  getJobRemainingSeconds,
  summarizeMiningEntries,
  type MiningFilters,
} from "../../domain/industry";
import type {
  CourierContract,
  CourierContractStatus,
  IndustryActivity,
  IndustryJob,
  MiningEntry,
} from "../../domain/models";
import { formatIsk } from "../../domain/wallet";
import styles from "./IndustryListsScreen.module.css";

const activityLabels: Record<IndustryActivity, string> = {
  manufacturing: "Manufacturing",
  research: "Research",
  copying: "Copying",
  invention: "Invention",
  reactions: "Reactions",
};

const supportedActivities = Object.keys(activityLabels) as IndustryActivity[];

interface IndustryData {
  readonly characters: readonly { readonly id: string; readonly name: string }[];
  readonly jobs: readonly IndustryJob[];
  readonly contracts: readonly CourierContract[];
  readonly miningEntries: readonly MiningEntry[];
}

type IndustryDataState =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly message: string }
  | ({ readonly status: "ready" } & IndustryData);

function useIndustryData() {
  const { characters: characterRepo, clock, industry } = useAppServices();
  const [state, setState] = useState<IndustryDataState>({ status: "loading" });
  const [now, setNow] = useState(() => clock.now().toISOString());

  useEffect(() => {
    let active = true;
    void Promise.all([
      characterRepo.listCharacters(),
      industry.listJobs(),
      industry.listCourierContracts(),
      industry.listMiningEntries(),
    ])
      .then(([characters, jobs, contracts, miningEntries]) => {
        if (active) {
          setState({ status: "ready", characters, jobs, contracts, miningEntries });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: "error",
            message: error instanceof Error ? error.message : "Industry data could not be loaded.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [characterRepo, industry]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(clock.now().toISOString()), 1_000);
    return () => window.clearInterval(timer);
  }, [clock]);

  return { state, now };
}

function Page({
  title,
  description,
  children,
}: {
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}) {
  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Read-only demo industry data</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.description}>{description}</p>
      </header>
      {children}
    </section>
  );
}

function DataStateMessage({ state }: { readonly state: IndustryDataState }) {
  if (state.status === "loading") {
    return <p aria-live="polite" className={styles.message}>Loading demo industry data…</p>;
  }
  if (state.status === "error") {
    return <p className={styles.error} role="alert">Could not load industry data: {state.message}</p>;
  }
  return null;
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatDuration(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainingSeconds = seconds % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${remainingSeconds}s`;
  return `${remainingSeconds}s`;
}

function getActivity(value: string | undefined): IndustryActivity | null {
  return supportedActivities.find((activity) => activity === value) ?? null;
}

function JobCard({
  job,
  now,
  characterName,
}: {
  readonly job: IndustryJob;
  readonly now: string;
  readonly characterName: string;
}) {
  const progress = getJobProgressPercent(job, now);
  const remaining = getJobRemainingSeconds(job, now);
  const statusLabel = job.status === "ready" ? "Ready" : job.status === "paused" ? "Paused" : "Active";
  const completionLabel =
    job.status === "ready"
      ? `Ready since ${job.completesAt ? formatDateTime(job.completesAt) : "time unavailable"}`
      : job.status === "paused"
        ? "Paused; countdown unavailable"
        : remaining === null
          ? "Completion time unavailable"
          : `Completes in ${formatDuration(remaining)}`;

  return (
    <article aria-labelledby={`${job.id}-title`} className={styles.card}>
      <div className={styles.cardHeading}>
        <div>
          <p className={styles.eyebrow}>{activityLabels[job.activity]}</p>
          <h3 id={`${job.id}-title`}>{job.blueprint}</h3>
        </div>
        <span className={`${styles.status} ${styles[`status-${job.status}`]}`}>{statusLabel}</span>
      </div>
      <p className={styles.countdown}>{completionLabel}</p>
      <label className={styles.progressLabel} htmlFor={`${job.id}-progress`}>
        Progress {progress === null ? "unavailable" : `${Math.round(progress)}%`}
      </label>
      <progress
        aria-label={`${job.blueprint} progress`}
        className={styles.progress}
        id={`${job.id}-progress`}
        max={100}
        value={progress ?? undefined}
      />
      <dl className={styles.details}>
        <div><dt>Runs</dt><dd>{job.runs}</dd></div>
        <div><dt>Facility</dt><dd>{job.facility}</dd></div>
        <div><dt>Installer</dt><dd>{characterName}</dd></div>
        <div><dt>Started</dt><dd>{formatDateTime(job.startedAt)}</dd></div>
      </dl>
    </article>
  );
}

export function IndustryJobsScreen() {
  const { activity: activityParam } = useParams();
  const activity = getActivity(activityParam);
  const { state, now } = useIndustryData();

  if (!activity) return <Navigate replace to="/industry" />;

  const jobs =
    state.status === "ready"
      ? state.jobs.filter((job) => job.activity === activity)
      : [];
  const characterNames =
    state.status === "ready"
      ? new Map(state.characters.map((character) => [character.id, character.name]))
      : new Map<string, string>();

  return (
    <Page
      description="Synthetic job records with activity, runs, facility, installer, progress, and estimated completion."
      title={`${activityLabels[activity]} jobs`}
    >
      <Link className={styles.backLink} to="/industry">Back to Industry</Link>
      <DataStateMessage state={state} />
      {state.status === "ready" && (
        jobs.length > 0 ? (
          <div className={styles.cards}>
            {jobs.map((job) => (
              <JobCard
                characterName={characterNames.get(job.installerId) ?? "Unknown character"}
                job={job}
                key={job.id}
                now={now}
              />
            ))}
          </div>
        ) : (
          <p className={styles.message}>No demo {activityLabels[activity].toLocaleLowerCase()} jobs are listed.</p>
        )
      )}
    </Page>
  );
}

const contractStatuses: readonly CourierContractStatus[] = ["pending", "active", "completed"];
const emptyMiningEntries: readonly MiningEntry[] = [];

function CourierCard({
  contract,
  characterName,
}: {
  readonly contract: CourierContract;
  readonly characterName: string;
}) {
  return (
    <article aria-labelledby={`${contract.id}-title`} className={styles.card}>
      <div className={styles.cardHeading}>
        <div>
          <p className={styles.eyebrow}>{characterName}</p>
          <h3 id={`${contract.id}-title`}>{contract.origin} → {contract.destination}</h3>
        </div>
        <span className={`${styles.status} ${styles[`status-${contract.status}`]}`}>
          {contract.status}
        </span>
      </div>
      <dl className={styles.details}>
        <div><dt>Volume</dt><dd>{contract.volumeM3.toLocaleString("en-US")} m3</dd></div>
        <div><dt>Reward</dt><dd>{formatIsk(contract.rewardHundredths)}</dd></div>
        <div><dt>Collateral</dt><dd>{formatIsk(contract.collateralHundredths)}</dd></div>
        <div><dt>Deadline</dt><dd>{formatDateTime(contract.deadline)}</dd></div>
      </dl>
    </article>
  );
}

export function CourierContractsScreen() {
  const { state } = useIndustryData();
  const characterNames =
    state.status === "ready"
      ? new Map(state.characters.map((character) => [character.id, character.name]))
      : new Map<string, string>();

  return (
    <Page
      description="Demo courier contracts grouped by pending, active, and completed status. Failed and cancelled records are excluded."
      title="Courier contracts"
    >
      <Link className={styles.backLink} to="/industry">Back to Industry</Link>
      <DataStateMessage state={state} />
      {state.status === "ready" && (
        <div className={styles.contractGroups}>
          {contractStatuses.map((status) => {
            const contracts = state.contracts.filter((contract) => contract.status === status);
            return (
              <section aria-labelledby={`contracts-${status}`} className={styles.group} key={status}>
                <h2 id={`contracts-${status}`}>{status[0]?.toUpperCase()}{status.slice(1)} ({contracts.length})</h2>
                {contracts.length > 0 ? (
                  <div className={styles.cards}>
                    {contracts.map((contract) => (
                      <CourierCard
                        characterName={characterNames.get(contract.characterId) ?? "Unknown character"}
                        contract={contract}
                        key={contract.id}
                      />
                    ))}
                  </div>
                ) : (
                  <p className={styles.message}>No {status} demo contracts.</p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </Page>
  );
}

const emptyMiningFilters: MiningFilters = {
  characterId: "all",
  solarSystem: "all",
  ore: "all",
  from: "",
  to: "",
};

function uniqueSorted(values: readonly string[]): readonly string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

export function MiningLedgerScreen() {
  const { state } = useIndustryData();
  const [filters, setFilters] = useState<MiningFilters>(emptyMiningFilters);
  const characters =
    state.status === "ready"
      ? state.characters
      : [];
  const entries = state.status === "ready" ? state.miningEntries : emptyMiningEntries;
  const filteredEntries = useMemo(
    () =>
      [...filterMiningEntries(entries, filters)].sort(
        (left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp),
      ),
    [entries, filters],
  );
  const summary = useMemo(() => summarizeMiningEntries(filteredEntries), [filteredEntries]);
  const systems = uniqueSorted(entries.map(({ solarSystem }) => solarSystem));
  const ores = uniqueSorted(entries.map(({ ore }) => ore));
  const characterNames = new Map(characters.map((character) => [character.id, character.name]));

  function updateFilter(key: keyof MiningFilters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  return (
    <Page
      description="The full 45-day synthetic demo ledger is retained; date and category filters only change this view."
      title="Mining ledger"
    >
      <Link className={styles.backLink} to="/industry">Back to Industry</Link>
      <DataStateMessage state={state} />
      {state.status === "ready" && (
        <>
          <p className={styles.notice}>
            Mining quantities and ISK values are synthetic estimates, not live EVE telemetry or market quotes.
          </p>
          <form className={styles.filters} onSubmit={(event) => event.preventDefault()}>
            <label>
              Character
              <select
                aria-label="Character"
                onChange={(event) => updateFilter("characterId", event.currentTarget.value)}
                value={filters.characterId}
              >
                <option value="all">All characters</option>
                {characters.map((character) => (
                  <option key={character.id} value={character.id}>{character.name}</option>
                ))}
              </select>
            </label>
            <label>
              Solar system
              <select
                aria-label="Solar system"
                onChange={(event) => updateFilter("solarSystem", event.currentTarget.value)}
                value={filters.solarSystem}
              >
                <option value="all">All systems</option>
                {systems.map((system) => <option key={system} value={system}>{system}</option>)}
              </select>
            </label>
            <label>
              Ore
              <select
                aria-label="Ore"
                onChange={(event) => updateFilter("ore", event.currentTarget.value)}
                value={filters.ore}
              >
                <option value="all">All ores</option>
                {ores.map((ore) => <option key={ore} value={ore}>{ore}</option>)}
              </select>
            </label>
            <label>
              From
              <input
                aria-label="From date"
                max={filters.to || undefined}
                onChange={(event) => updateFilter("from", event.currentTarget.value)}
                type="date"
                value={filters.from}
              />
            </label>
            <label>
              To
              <input
                aria-label="To date"
                min={filters.from || undefined}
                onChange={(event) => updateFilter("to", event.currentTarget.value)}
                type="date"
                value={filters.to}
              />
            </label>
          </form>
          <div aria-live="polite" className={styles.metrics}>
            <p><strong>{filteredEntries.length}</strong><span>Entries</span></p>
            <p><strong>{summary.quantity.toLocaleString("en-US")}</strong><span>Ore units</span></p>
            <p><strong>{formatIsk(summary.estimatedIskHundredths)}</strong><span>Estimated ISK total</span></p>
          </div>
          {filteredEntries.length > 0 ? (
            <div aria-label="Mining history" className={styles.tableWrap} role="region" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Character</th>
                    <th scope="col">System</th>
                    <th scope="col">Ore</th>
                    <th className={styles.numeric} scope="col">Quantity</th>
                    <th className={styles.numeric} scope="col">Estimated ISK</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{formatDateTime(entry.timestamp)}</td>
                      <td>{characterNames.get(entry.characterId) ?? "Unknown character"}</td>
                      <td>{entry.solarSystem}</td>
                      <td>{entry.ore}</td>
                      <td className={styles.numeric}>{entry.quantity.toLocaleString("en-US")}</td>
                      <td className={styles.numeric}>{formatIsk(entry.estimatedIskHundredths)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={styles.message}>No mining entries match these filters.</p>
          )}
        </>
      )}
    </Page>
  );
}
