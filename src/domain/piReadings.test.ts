import { describe, expect, it } from "vitest";
import {
  assessPiFactoryReadiness,
  calculatePiStorageUsage,
  estimatePiExtractorProgress,
  isPiSnapshotFresh,
  type PiMaterialReading,
  type PiSchematicReading,
} from "./piReadings";

const contents: PiMaterialReading[] = [
  { typeId: 34, name: "Tritanium", quantity: 100, volumeM3: 0.01 },
  { typeId: 35, name: "Pyerite", quantity: 20, volumeM3: 0.01 },
];

const schematic: PiSchematicReading = {
  schematicId: 1,
  name: "Test schematic",
  cycleTimeSeconds: 3_600,
  inputs: [
    { typeId: 34, name: "Tritanium", quantity: 40 },
    { typeId: 35, name: "Pyerite", quantity: 10 },
  ],
  outputs: [{ typeId: 36, name: "Test product", quantity: 5 }],
};

describe("PI snapshot readings", () => {
  it("computes storage use from observed contents and official type volumes", () => {
    expect(calculatePiStorageUsage(contents, 10)).toEqual({
      usedM3: 1.2,
      capacityM3: 10,
      percentage: 12,
    });
    expect(calculatePiStorageUsage([], 10)?.percentage).toBe(0);
  });

  it("does not calculate storage use when capacity, contents, or a material volume is missing", () => {
    expect(calculatePiStorageUsage(null, 10)).toBeNull();
    expect(calculatePiStorageUsage(contents, undefined)).toBeNull();
    expect(calculatePiStorageUsage([{ typeId: 34, name: "Tritanium", quantity: 1 }], 10))
      .toBeNull();
  });

  it("estimates whole extractor-program time rather than cycle time", () => {
    const now = new Date("2027-01-01T12:00:00.000Z");
    expect(estimatePiExtractorProgress(
      "2027-01-01T00:00:00.000Z",
      "2027-01-02T00:00:00.000Z",
      now,
    )).toEqual({
      totalMs: 24 * 60 * 60 * 1_000,
      remainingMs: 12 * 60 * 60 * 1_000,
      completedPercentage: 50,
    });
  });

  it("clamps expired and not-yet-started extractor programs and rejects invalid intervals", () => {
    const expired = estimatePiExtractorProgress(
      "2027-01-01T00:00:00.000Z",
      "2027-01-02T00:00:00.000Z",
      new Date("2027-01-03T00:00:00.000Z"),
    );
    expect(expired).toMatchObject({ remainingMs: 0, completedPercentage: 100 });
    expect(estimatePiExtractorProgress(
      "2027-01-02T00:00:00.000Z",
      "2027-01-01T00:00:00.000Z",
      new Date("2027-01-01T12:00:00.000Z"),
    )).toBeNull();
  });

  it("reports only input shortages visible in the ESI snapshot", () => {
    expect(assessPiFactoryReadiness(contents, schematic)?.missingInputs).toEqual([]);
    expect(assessPiFactoryReadiness(
      [{ typeId: 34, name: "Tritanium", quantity: 10, volumeM3: 0.01 }],
      schematic,
    )?.missingInputs).toEqual([
      { typeId: 34, name: "Tritanium", quantity: 40 },
      { typeId: 35, name: "Pyerite", quantity: 10 },
    ]);
    expect(assessPiFactoryReadiness(null, schematic)).toBeNull();
    expect(assessPiFactoryReadiness(contents, undefined)).toBeNull();
  });

  it("only treats snapshots up to seven days old as current for status heuristics", () => {
    const now = new Date("2027-01-08T00:00:00.000Z");
    expect(isPiSnapshotFresh("2027-01-01T00:00:00.000Z", now)).toBe(true);
    expect(isPiSnapshotFresh("2026-12-31T23:59:59.000Z", now)).toBe(false);
    expect(isPiSnapshotFresh("2027-01-09T00:00:00.000Z", now)).toBe(false);
  });
});
