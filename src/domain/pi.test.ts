import { describe, expect, it } from "vitest";
import type { PiColonyProjection, PiPriceSnapshot } from "./pi";
import { summarizePiInventory, valuePiInventory } from "./pi";

function projection(
  colonyId: string,
  characterId: string,
  inventory: readonly { typeId: number; quantity: number }[],
): PiColonyProjection {
  return {
    colony: {
      id: colonyId,
      characterId,
      planet: {
        id: `planet-${colonyId}`,
        name: colonyId,
        type: "temperate",
        solarSystem: "Demo",
        source: "demo",
      },
      lastUpdate: "2026-12-22T12:00:00.000Z",
      source: "demo",
      pinStatuses: {},
      snapshot: {
        capturedAt: "2026-12-22T12:00:00.000Z",
        lastUpdateAt: "2026-12-22T12:00:00.000Z",
        pins: [{ id: `pin-${colonyId}`, kind: "storage", inventory, capacityM3: null }],
        links: [],
        routes: [],
      },
    },
    result: {
      state: {
        capturedAt: "2026-12-22T12:00:00.000Z",
        lastUpdateAt: "2026-12-22T12:00:00.000Z",
        pins: [{ id: `pin-${colonyId}`, kind: "storage", inventory, capacityM3: null }],
        links: [],
        routes: [],
      },
      events: [],
      warnings: [],
      health: "healthy",
      snapshotAgeSeconds: 0,
      dailyNetOutput: [],
      accounting: { produced: [], consumed: [], lost: [] },
      extractorModel: "approximate-esi-docs-decay-v1",
    },
  };
}

describe("PI inventory summaries", () => {
  it("reconciles colony, character, and global inventories", () => {
    const summary = summarizePiInventory([
      projection("colony-a", "character-a", [
        { typeId: 1001, quantity: 20 },
        { typeId: 2001, quantity: 5 },
      ]),
      projection("colony-b", "character-a", [{ typeId: 1001, quantity: 10 }]),
      projection("colony-c", "character-b", [{ typeId: 2001, quantity: 15 }]),
    ]);

    expect(summary.byColony.get("colony-a")).toEqual([
      { typeId: 1001, quantity: 20 },
      { typeId: 2001, quantity: 5 },
    ]);
    expect(summary.byCharacter.get("character-a")).toEqual([
      { typeId: 1001, quantity: 30 },
      { typeId: 2001, quantity: 5 },
    ]);
    expect(summary.byCharacter.get("character-b")).toEqual([
      { typeId: 2001, quantity: 15 },
    ]);
    expect(summary.global).toEqual([
      { typeId: 1001, quantity: 30 },
      { typeId: 2001, quantity: 20 },
    ]);
  });

  it("values inventory from one named snapshot and reports missing prices", () => {
    const prices: PiPriceSnapshot = {
      id: "demo-prices",
      name: "Synthetic PI demo prices",
      basis: "Synthetic demo unit prices",
      capturedAt: "2026-12-22T11:30:00.000Z",
      source: "demo",
      prices: [
        { typeId: 1001, unitPriceHundredths: 125n },
        { typeId: 2001, unitPriceHundredths: null },
      ],
    };

    expect(
      valuePiInventory(
        [
          { typeId: 1001, quantity: 20 },
          { typeId: 2001, quantity: 5 },
        ],
        prices,
      ),
    ).toEqual({
      partialValueHundredths: 2_500n,
      missingTypeIds: [2001],
    });
  });
});
