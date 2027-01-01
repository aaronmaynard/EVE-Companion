import { describe, expect, it } from "vitest";
import { createDefaultAlertPreferences } from "./alerts";
import {
  generatePiSnapshotAlerts,
  type PiNotificationCharacter,
} from "./piNotifications";

const now = new Date("2026-01-01T12:00:00.000Z");

const character: PiNotificationCharacter = {
  id: "101",
  name: "Test Character",
  planets: [{
    id: "9001",
    name: "Test Planet",
    lastUpdated: "2026-01-01T11:00:00.000Z",
    pins: [
      {
        id: "extractor",
        name: "Extractor Control Unit",
        kind: "extractor",
        reading: {
          contents: [],
          extractorProgram: { expiresAt: "2026-01-01T11:30:00.000Z" },
        },
      },
      {
        id: "storage",
        name: "Storage Facility",
        kind: "storage",
        reading: {
          contents: [{ typeId: 34, name: "Tritanium", quantity: 100, volumeM3: 1 }],
          capacityM3: 100,
        },
      },
      {
        id: "factory",
        name: "Basic Industry Facility",
        kind: "factory",
        reading: {
          contents: [],
          schematic: {
            schematicId: 1,
            name: "Test schematic",
            cycleTimeSeconds: 3_600,
            inputs: [{ typeId: 34, name: "Tritanium", quantity: 10 }],
            outputs: [],
          },
        },
      },
    ],
  }],
};

describe("PI snapshot notifications", () => {
  it("generates qualified alerts for expired extractors, full storage, and likely factory shortages", () => {
    const candidates = generatePiSnapshotAlerts(
      [character],
      createDefaultAlertPreferences(),
      now,
    );

    expect(candidates.map(({ type }) => type)).toEqual(expect.arrayContaining([
      "extractor-expiry",
      "storage-full",
      "factory-input-shortage",
    ]));
    expect(candidates.every(({ source }) => source === "esi")).toBe(true);
    expect(candidates.find(({ type }) => type === "factory-input-shortage")?.message)
      .toContain("not a reported facility fault");
  });

  it("does not alert from stale PI snapshots", () => {
    const staleCharacter: PiNotificationCharacter = {
      ...character,
      planets: character.planets.map((planet) => ({
        ...planet,
        lastUpdated: "2025-12-24T11:00:00.000Z",
      })),
    };

    expect(generatePiSnapshotAlerts(
      [staleCharacter],
      createDefaultAlertPreferences(),
      now,
    )).toEqual([]);
  });
});
