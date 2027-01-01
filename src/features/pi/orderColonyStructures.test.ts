import { describe, expect, it } from "vitest";
import type { CharacterDetailRecord } from "../../data/ports/repositories";
import { orderColonyStructures } from "./orderColonyStructures";

function structure(title: string): CharacterDetailRecord {
  return { title, kind: "pin", entries: [] };
}

describe("orderColonyStructures", () => {
  it("orders structure types by the requested priority and facilities by tier", () => {
    const records = [
      structure("Advanced Industry Facility"),
      structure("Extractor Control Unit"),
      structure("Storage Facility"),
      structure("Unknown Pin"),
      structure("Launchpad"),
      structure("Basic Industry Facility"),
      structure("Temperate Command Center"),
    ];

    expect(orderColonyStructures(records).map(({ title }) => title)).toEqual([
      "Temperate Command Center",
      "Launchpad",
      "Storage Facility",
      "Extractor Control Unit",
      "Basic Industry Facility",
      "Advanced Industry Facility",
      "Unknown Pin",
    ]);
  });
});
