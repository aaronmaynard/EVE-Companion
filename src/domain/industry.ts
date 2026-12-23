import type { IndustryJob, MiningEntry } from "./models";

export interface MiningFilters {
  readonly characterId: string;
  readonly solarSystem: string;
  readonly ore: string;
  readonly from: string;
  readonly to: string;
}

export interface MiningSummary {
  readonly quantity: number;
  readonly estimatedIskHundredths: bigint;
}

function parseTime(value: string, label: string): number {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    throw new TypeError(`${label} must be a valid timestamp.`);
  }
  return parsed;
}

export function getJobProgressPercent(job: IndustryJob, now: string): number | null {
  if (job.status === "ready") return 100;
  if (job.status === "paused") {
    return job.pausedProgressPercent === null
      ? null
      : Math.max(0, Math.min(100, job.pausedProgressPercent));
  }
  if (!job.completesAt) return null;

  const startedAt = parseTime(job.startedAt, "Job start time");
  const completesAt = parseTime(job.completesAt, "Job completion time");
  if (completesAt <= startedAt) return 100;
  const currentTime = parseTime(now, "Current time");
  return Math.max(0, Math.min(100, ((currentTime - startedAt) / (completesAt - startedAt)) * 100));
}

export function getJobRemainingSeconds(job: IndustryJob, now: string): number | null {
  if (job.status === "ready") return 0;
  if (job.status === "paused" || !job.completesAt) return null;
  return Math.max(
    0,
    Math.ceil((parseTime(job.completesAt, "Job completion time") - parseTime(now, "Current time")) / 1_000),
  );
}

export function filterMiningEntries(
  entries: readonly MiningEntry[],
  filters: MiningFilters,
): readonly MiningEntry[] {
  return entries.filter((entry) => {
    const date = entry.timestamp.slice(0, 10);
    return (
      (filters.characterId === "all" || entry.characterId === filters.characterId) &&
      (filters.solarSystem === "all" || entry.solarSystem === filters.solarSystem) &&
      (filters.ore === "all" || entry.ore === filters.ore) &&
      (!filters.from || date >= filters.from) &&
      (!filters.to || date <= filters.to)
    );
  });
}

export function summarizeMiningEntries(entries: readonly MiningEntry[]): MiningSummary {
  return entries.reduce(
    (summary, entry) => ({
      quantity: summary.quantity + entry.quantity,
      estimatedIskHundredths: summary.estimatedIskHundredths + entry.estimatedIskHundredths,
    }),
    { quantity: 0, estimatedIskHundredths: 0n },
  );
}
