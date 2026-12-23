import type { CourierContract, IndustryJob, MiningEntry } from "../../domain/models";

export const demoIndustryJobs: readonly IndustryJob[] = [
  {
    id: "job-manufacturing-ember",
    characterId: "character-ember",
    activity: "manufacturing",
    status: "active",
    runs: 18,
    blueprint: "Demo Capacitor Assembly Blueprint",
    facility: "Morrow Production Array",
    installerId: "character-ember",
    startedAt: "2026-12-22T20:00:00.000Z",
    completesAt: "2026-12-23T09:00:00.000Z",
    pausedProgressPercent: null,
    source: "demo",
  },
  {
    id: "job-research-lumen",
    characterId: "character-lumen",
    activity: "research",
    status: "active",
    runs: 1,
    blueprint: "Demo Alloy Blueprint",
    facility: "Aster Research Annex",
    installerId: "character-lumen",
    startedAt: "2026-12-22T14:00:00.000Z",
    completesAt: "2026-12-24T02:00:00.000Z",
    pausedProgressPercent: null,
    source: "demo",
  },
  {
    id: "job-copying-orin",
    characterId: "character-orin",
    activity: "copying",
    status: "ready",
    runs: 5,
    blueprint: "Demo Sensor Blueprint",
    facility: "Kestrel Blueprint Lab",
    installerId: "character-orin",
    startedAt: "2026-12-21T18:00:00.000Z",
    completesAt: "2026-12-22T18:00:00.000Z",
    pausedProgressPercent: null,
    source: "demo",
  },
  {
    id: "job-invention-ember",
    characterId: "character-ember",
    activity: "invention",
    status: "paused",
    runs: 4,
    blueprint: "Demo Shield Blueprint",
    facility: "Morrow Research Array",
    installerId: "character-ember",
    startedAt: "2026-12-21T12:00:00.000Z",
    completesAt: null,
    pausedProgressPercent: 47,
    source: "demo",
  },
  {
    id: "job-reaction-orin",
    characterId: "character-orin",
    activity: "reactions",
    status: "active",
    runs: 12,
    blueprint: "Demo Composite Reaction",
    facility: "Kestrel Reactor Complex",
    installerId: "character-orin",
    startedAt: "2026-12-23T00:00:00.000Z",
    completesAt: "2026-12-23T10:00:00.000Z",
    pausedProgressPercent: null,
    source: "demo",
  },
];

export const demoCourierContracts: readonly CourierContract[] = [
  {
    id: "contract-pending-ember",
    characterId: "character-ember",
    status: "pending",
    origin: "Morrow VII - Moon 4",
    destination: "Aster IX - Moon 2",
    volumeM3: 18_500,
    rewardHundredths: 1_250_000_00n,
    collateralHundredths: 85_000_000_00n,
    deadline: "2026-12-26T12:00:00.000Z",
    source: "demo",
  },
  {
    id: "contract-pending-orin",
    characterId: "character-orin",
    status: "pending",
    origin: "Kestrel V - Moon 1",
    destination: "Morrow VII - Moon 4",
    volumeM3: 42_000,
    rewardHundredths: 3_900_000_00n,
    collateralHundredths: 210_000_000_00n,
    deadline: "2026-12-27T18:00:00.000Z",
    source: "demo",
  },
  {
    id: "contract-active-lumen",
    characterId: "character-lumen",
    status: "active",
    origin: "Aster IX - Moon 2",
    destination: "Morrow VII - Moon 4",
    volumeM3: 9_750,
    rewardHundredths: 875_000_00n,
    collateralHundredths: 32_000_000_00n,
    deadline: "2026-12-23T18:00:00.000Z",
    source: "demo",
  },
  {
    id: "contract-active-ember",
    characterId: "character-ember",
    status: "active",
    origin: "Morrow VII - Moon 4",
    destination: "Kestrel V - Moon 1",
    volumeM3: 64_000,
    rewardHundredths: 6_200_000_00n,
    collateralHundredths: 275_000_000_00n,
    deadline: "2026-12-25T06:00:00.000Z",
    source: "demo",
  },
  {
    id: "contract-completed-orin",
    characterId: "character-orin",
    status: "completed",
    origin: "Kestrel V - Moon 1",
    destination: "Aster IX - Moon 2",
    volumeM3: 5_200,
    rewardHundredths: 510_000_00n,
    collateralHundredths: 18_000_000_00n,
    deadline: "2026-12-20T12:00:00.000Z",
    source: "demo",
  },
  {
    id: "contract-completed-lumen",
    characterId: "character-lumen",
    status: "completed",
    origin: "Aster IX - Moon 2",
    destination: "Kestrel V - Moon 1",
    volumeM3: 26_800,
    rewardHundredths: 2_450_000_00n,
    collateralHundredths: 125_000_000_00n,
    deadline: "2026-12-18T12:00:00.000Z",
    source: "demo",
  },
];

const miningCharacters = ["character-ember", "character-lumen", "character-orin"] as const;
const miningSystems = ["Morrow", "Aster", "Kestrel"] as const;
const miningOres = ["Synthetic Ore A", "Synthetic Ore B", "Synthetic Ice"] as const;
const estimatedUnitPricesHundredths = [125, 250, 400] as const;
const miningAnchor = Date.parse("2026-12-22T12:00:00.000Z");
const demoMiningPriceSnapshotId = "synthetic-mining-prices-2026-12-22";

export const demoMiningEntries: readonly MiningEntry[] = Array.from(
  { length: 45 },
  (_, index) => {
    const quantity = 1_200 + (index % 7) * 275;
    const unitPriceHundredths = estimatedUnitPricesHundredths[index % estimatedUnitPricesHundredths.length] ?? 125;
    const solarSystem = miningSystems[index % miningSystems.length] ?? miningSystems[0];
    const ore = miningOres[index % miningOres.length] ?? miningOres[0];
    const characterId = miningCharacters[index % miningCharacters.length] ?? miningCharacters[0];
    return {
      id: `mining-demo-${index + 1}`,
      characterId,
      timestamp: new Date(miningAnchor - index * 86_400_000).toISOString(),
      solarSystem,
      ore,
      quantity,
      estimatedIskHundredths: BigInt(quantity) * BigInt(unitPriceHundredths),
      basedOn: demoMiningPriceSnapshotId,
      estimatedFor: new Date(miningAnchor - index * 86_400_000).toISOString(),
      modelVersion: "synthetic-mining-demo-v1",
      warnings: ["Synthetic demo estimate; not EVE telemetry or a live market quote."],
      source: "demo",
    };
  },
);
