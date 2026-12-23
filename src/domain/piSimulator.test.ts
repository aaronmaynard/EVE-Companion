import { describe, expect, it } from "vitest";
import {
  estimateExtractorCycleOutput,
  simulateColony,
  type PiSimulationPin,
  type PiSimulationSnapshot,
  type PiStaticData,
} from "./piSimulator";

const start = Date.parse("2026-01-01T00:00:00.000Z");
const at = (seconds: number) => new Date(start + seconds * 1_000).toISOString();

const staticData: PiStaticData = {
  commodities: [
    { typeId: 1, name: "Raw resource", tier: "P0", volumeM3: 1 },
    { typeId: 2, name: "Processed resource", tier: "P1", volumeM3: 1 },
    { typeId: 3, name: "Refined resource", tier: "P2", volumeM3: 1 },
    { typeId: 4, name: "Specialized resource", tier: "P3", volumeM3: 1 },
    { typeId: 5, name: "Advanced resource", tier: "P4", volumeM3: 1 },
    { typeId: 6, name: "Second input", tier: "P1", volumeM3: 1 },
  ],
  schematics: [
    { schematicId: 101, name: "P1", cycleTimeSeconds: 60, inputs: [{ typeId: 1, quantity: 1 }], outputs: [{ typeId: 2, quantity: 1 }] },
    { schematicId: 102, name: "P2", cycleTimeSeconds: 60, inputs: [{ typeId: 2, quantity: 1 }], outputs: [{ typeId: 3, quantity: 1 }] },
    { schematicId: 103, name: "P3", cycleTimeSeconds: 60, inputs: [{ typeId: 3, quantity: 1 }], outputs: [{ typeId: 4, quantity: 1 }] },
    { schematicId: 104, name: "P4", cycleTimeSeconds: 60, inputs: [{ typeId: 4, quantity: 1 }], outputs: [{ typeId: 5, quantity: 1 }] },
    { schematicId: 105, name: "Two inputs", cycleTimeSeconds: 60, inputs: [{ typeId: 2, quantity: 1 }, { typeId: 6, quantity: 1 }], outputs: [{ typeId: 5, quantity: 1 }] },
  ],
};

function pin(
  id: string,
  kind: PiSimulationPin["kind"],
  inventory: PiSimulationPin["inventory"] = [],
  capacityM3: number | null = null,
  extra: Partial<PiSimulationPin> = {},
): PiSimulationPin {
  return { id, kind, inventory, capacityM3, ...extra };
}

function snapshot(
  pins: readonly PiSimulationPin[],
  options: Partial<PiSimulationSnapshot> = {},
): PiSimulationSnapshot {
  return {
    capturedAt: at(0),
    lastUpdateAt: at(0),
    pins,
    links: [],
    routes: [],
    ...options,
  };
}

function productionChain(): PiSimulationSnapshot {
  const pins: PiSimulationPin[] = [
    pin("extractor", "extractor", [], null, {
      extractor: {
        typeId: 1,
        qtyPerCycle: 1_000,
        cycleTimeSeconds: 900,
        installedAt: at(0),
        expiresAt: at(86_400),
      },
    }),
    ...[1, 2, 3, 4].map((tier) =>
      pin(`factory-${tier}`, "factory", [], null, {
        factory: { schematicId: 100 + tier, enabled: true, cycleEndsAt: null },
      }),
    ),
  ];
  const links = [
    ["extractor", "factory-1"],
    ["factory-1", "factory-2"],
    ["factory-2", "factory-3"],
    ["factory-3", "factory-4"],
  ].map(([fromPinId, toPinId], index) => ({
    id: `link-${index + 1}`,
    fromPinId,
    toPinId,
    capacityM3PerHour: 1_000_000,
    lastTransferAt: at(0),
  }));
  const routes = links.map((link, index) => ({
    id: `route-${index + 1}`,
    linkId: link.id,
    fromPinId: link.fromPinId,
    toPinId: link.toPinId,
    typeId: index + 1,
    maxQuantityPerTransfer: 10_000,
    transferIntervalSeconds: 60,
    nextTransferAt: at(60),
  }));
  return snapshot(pins, { links, routes });
}

function totalByType(
  pins: readonly PiSimulationPin[],
  typeId: number,
): number {
  return pins.reduce(
    (total, current) =>
      total + current.inventory.reduce(
        (sum, stack) => sum + (stack.typeId === typeId ? stack.quantity : 0),
        0,
      ),
    0,
  );
}

describe("PI simulator", () => {
  it("runs a routed P0-to-P4 chain and accounts for every unit", () => {
    const initial = productionChain();
    const result = simulateColony(initial, staticData, at(7_200));

    expect(result.events.some((event) => event.type === "factory-cycle" && event.pinId === "factory-4")).toBe(
      true,
    );
    expect(result.accounting.produced.some(({ typeId }) => typeId === 5)).toBe(true);

    for (const commodity of staticData.commodities) {
      const produced = result.accounting.produced.find(({ typeId }) => typeId === commodity.typeId)?.quantity ?? 0;
      const consumed = result.accounting.consumed.find(({ typeId }) => typeId === commodity.typeId)?.quantity ?? 0;
      const lost = result.accounting.lost.find(({ typeId }) => typeId === commodity.typeId)?.quantity ?? 0;
      expect(totalByType(initial.pins, commodity.typeId) + produced).toBe(
        totalByType(result.state.pins, commodity.typeId) + consumed + lost,
      );
    }
  });

  it("reports net production and consumption over the next 24 hours", () => {
    const productive = snapshot([
      pin("factory", "factory", [{ typeId: 1, quantity: 2_000 }], null, {
        factory: { schematicId: 101, enabled: true, cycleEndsAt: null },
      }),
    ]);

    const result = simulateColony(productive, staticData, at(0));
    const dailyOutput = new Map(result.dailyNetOutput.map(({ typeId, quantity }) => [typeId, quantity]));

    expect(dailyOutput.get(1)).toBe(-1_440);
    expect(dailyOutput.get(2)).toBe(1_440);
  });

  it("records extractor expiry and stops production after the program ends", () => {
    const expired = snapshot([
      pin("extractor", "extractor", [], null, {
        extractor: {
          typeId: 1,
          qtyPerCycle: 1_000,
          cycleTimeSeconds: 3_600,
          installedAt: at(0),
          expiresAt: at(5_400),
        },
      }),
    ]);

    const result = simulateColony(expired, staticData, at(7_200));

    expect(result.events.filter(({ type }) => type === "extractor-cycle")).toHaveLength(1);
    expect(result.events.some(({ type }) => type === "extractor-expired")).toBe(true);
    expect(result.health).toBe("critical");
  });

  it("records factory starvation when a route cannot supply a full recipe", () => {
    const starved = snapshot(
      [
        pin("source", "storage"),
        pin("factory", "factory", [{ typeId: 2, quantity: 1 }], null, {
          factory: { schematicId: 105, enabled: true, cycleEndsAt: null },
        }),
      ],
      {
        links: [{
          id: "link",
          fromPinId: "source",
          toPinId: "factory",
          capacityM3PerHour: 60,
          lastTransferAt: at(0),
        }],
        routes: [{
          id: "route",
          linkId: "link",
          fromPinId: "source",
          toPinId: "factory",
          typeId: 6,
          maxQuantityPerTransfer: 1,
          transferIntervalSeconds: 60,
          nextTransferAt: at(60),
        }],
      },
    );

    const result = simulateColony(starved, staticData, at(120));

    expect(result.events.some(({ type, pinId }) => type === "factory-starved" && pinId === "factory")).toBe(
      true,
    );
    expect(result.health).toBe("critical");
  });

  it("clears current starvation health after a stopped factory receives its inputs", () => {
    const recovering = snapshot(
      [
        pin("unneeded-source", "storage", [{ typeId: 1, quantity: 1 }]),
        pin("input-source", "storage", [{ typeId: 6, quantity: 1 }]),
        pin("factory", "factory", [{ typeId: 2, quantity: 1 }], null, {
          factory: { schematicId: 105, enabled: true, cycleEndsAt: null },
        }),
      ],
      {
        links: [
          {
            id: "unneeded-link",
            fromPinId: "unneeded-source",
            toPinId: "factory",
            capacityM3PerHour: 120,
            lastTransferAt: at(0),
          },
          {
            id: "input-link",
            fromPinId: "input-source",
            toPinId: "factory",
            capacityM3PerHour: 60,
            lastTransferAt: at(0),
          },
        ],
        routes: [
          {
            id: "unneeded-route",
            linkId: "unneeded-link",
            fromPinId: "unneeded-source",
            toPinId: "factory",
            typeId: 1,
            maxQuantityPerTransfer: 1,
            transferIntervalSeconds: 30,
            nextTransferAt: at(30),
          },
          {
            id: "input-route",
            linkId: "input-link",
            fromPinId: "input-source",
            toPinId: "factory",
            typeId: 6,
            maxQuantityPerTransfer: 1,
            transferIntervalSeconds: 60,
            nextTransferAt: at(60),
          },
        ],
      },
    );

    const result = simulateColony(recovering, staticData, at(90));

    expect(result.events.some(({ type, pinId }) => type === "factory-starved" && pinId === "factory")).toBe(
      true,
    );
    expect(result.state.pins.find(({ id }) => id === "factory")?.factory?.cycleEndsAt).toBe(at(120));
    expect(result.warnings.some(({ type }) => type === "factory-starved")).toBe(false);
    expect(result.health).toBe("healthy");
  });

  it("limits routes by link capacity and records lossy overflow for conservation", () => {
    const overflowing = snapshot(
      [
        pin("source", "storage", [{ typeId: 1, quantity: 10 }]),
        pin("target", "storage", [], 1),
      ],
      {
        links: [{
          id: "link",
          fromPinId: "source",
          toPinId: "target",
          capacityM3PerHour: 600,
          lastTransferAt: at(0),
        }],
        routes: [{
          id: "route",
          linkId: "link",
          fromPinId: "source",
          toPinId: "target",
          typeId: 1,
          maxQuantityPerTransfer: 10,
          transferIntervalSeconds: 60,
          nextTransferAt: at(60),
        }],
      },
    );

    const result = simulateColony(overflowing, staticData, at(60));

    expect(totalByType(result.state.pins, 1)).toBe(1);
    expect(result.accounting.lost).toEqual([{ typeId: 1, quantity: 9 }]);
    expect(result.warnings.some(({ type }) => type === "overflow")).toBe(true);
    expect(result.health).toBe("critical");
    expect(totalByType(overflowing.pins, 1)).toBe(
      totalByType(result.state.pins, 1) +
        (result.accounting.consumed.find(({ typeId }) => typeId === 1)?.quantity ?? 0) +
        (result.accounting.lost.find(({ typeId }) => typeId === 1)?.quantity ?? 0),
    );
  });

  it("warns when storage is 80% full and marks snapshots older than seven days stale", () => {
    const almostFull = snapshot([pin("launchpad", "launchpad", [{ typeId: 1, quantity: 80 }], 100)]);
    const crowded = simulateColony(almostFull, staticData, at(0));
    const stale = snapshot([pin("storage", "storage")], {
      lastUpdateAt: at(8 * 86_400),
    });
    const old = simulateColony(stale, staticData, at(8 * 86_400));

    expect(crowded.warnings.some(({ type }) => type === "storage-saturated")).toBe(true);
    expect(crowded.health).toBe("warning");
    expect(old.health).toBe("stale");
    expect(old.snapshotAgeSeconds).toBe(8 * 86_400);
  });

  it("uses the documented extractor model and rejects invalid cycle inputs", () => {
    expect(estimateExtractorCycleOutput(1_000, 900, 0)).toBeGreaterThan(0);
    expect(() => estimateExtractorCycleOutput(0, 900, 0)).toThrow(RangeError);
    expect(() => estimateExtractorCycleOutput(1_000, 900, -1)).toThrow(RangeError);
  });
});
