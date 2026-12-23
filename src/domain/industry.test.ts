import { describe, expect, it } from "vitest";
import {
  filterMiningEntries,
  getJobProgressPercent,
  getJobRemainingSeconds,
  summarizeMiningEntries,
} from "./industry";
import type { IndustryJob, MiningEntry } from "./models";

const activeJob: IndustryJob = {
  id: "job-active",
  characterId: "character-a",
  activity: "manufacturing",
  status: "active",
  runs: 10,
  blueprint: "Demo blueprint",
  facility: "Demo facility",
  installerId: "character-a",
  startedAt: "2026-12-22T00:00:00.000Z",
  completesAt: "2026-12-22T02:00:00.000Z",
  pausedProgressPercent: null,
  source: "demo",
};

function miningEntry(
  id: string,
  timestamp: string,
  overrides: Partial<MiningEntry> = {},
): MiningEntry {
  return {
    id,
    characterId: "character-a",
    timestamp,
    solarSystem: "Demo",
    ore: "Synthetic Ore A",
    quantity: 100,
    estimatedIskHundredths: 1_250n,
    basedOn: "Synthetic demo ore prices",
    estimatedFor: timestamp,
    modelVersion: "synthetic-mining-demo-v1",
    warnings: ["Synthetic estimate; not a market quote."],
    source: "demo",
    ...overrides,
  };
}

describe("industry domain helpers", () => {
  it("calculates clamped progress and remaining time for job states", () => {
    expect(getJobProgressPercent(activeJob, "2026-12-22T01:00:00.000Z")).toBe(50);
    expect(getJobRemainingSeconds(activeJob, "2026-12-22T01:00:00.000Z")).toBe(3_600);
    expect(getJobProgressPercent(activeJob, "2026-12-22T03:00:00.000Z")).toBe(100);

    const paused = { ...activeJob, status: "paused" as const, pausedProgressPercent: 37 };
    const ready = { ...activeJob, status: "ready" as const };
    expect(getJobProgressPercent(paused, "2026-12-22T01:00:00.000Z")).toBe(37);
    expect(getJobRemainingSeconds(paused, "2026-12-22T01:00:00.000Z")).toBeNull();
    expect(getJobProgressPercent(ready, "2026-12-22T01:00:00.000Z")).toBe(100);
    expect(getJobRemainingSeconds(ready, "2026-12-22T01:00:00.000Z")).toBe(0);
  });

  it("combines date, character, system, and ore filters while retaining older history", () => {
    const entries = [
      miningEntry("old", "2026-11-01T10:00:00.000Z"),
      miningEntry("recent", "2026-12-21T10:00:00.000Z", {
        characterId: "character-b",
        solarSystem: "Aster",
        ore: "Synthetic Ore B",
        estimatedIskHundredths: 2_500n,
      }),
    ];
    const allHistory = filterMiningEntries(entries, {
      characterId: "all",
      solarSystem: "all",
      ore: "all",
      from: "",
      to: "",
    });
    const filtered = filterMiningEntries(entries, {
      characterId: "character-b",
      solarSystem: "Aster",
      ore: "Synthetic Ore B",
      from: "2026-12-21",
      to: "2026-12-21",
    });

    expect(allHistory).toHaveLength(2);
    expect(filtered.map(({ id }) => id)).toEqual(["recent"]);
    expect(summarizeMiningEntries(filtered)).toEqual({
      quantity: 100,
      estimatedIskHundredths: 2_500n,
    });
  });
});
