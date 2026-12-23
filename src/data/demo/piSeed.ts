import type { ColonyId, PinStatus } from "../../domain/models";
import type { PiPriceSnapshot } from "../../domain/pi";
import type { PiSimulationSnapshot, PiStaticData } from "../../domain/piSimulator";

export interface DemoPiColonyDetails {
  readonly snapshot: PiSimulationSnapshot;
  readonly pinStatuses: Readonly<Record<string, PinStatus>>;
}

export const demoPiStaticData: PiStaticData = {
  commodities: [
    { typeId: 1001, name: "Demo Raw Ore", tier: "P0", volumeM3: 1 },
    { typeId: 1002, name: "Demo Volatile Gas", tier: "P0", volumeM3: 1 },
    { typeId: 2001, name: "Demo Refined Material", tier: "P1", volumeM3: 1 },
    { typeId: 3001, name: "Demo Alloy", tier: "P2", volumeM3: 1 },
    { typeId: 4001, name: "Demo Component", tier: "P3", volumeM3: 1 },
    { typeId: 5001, name: "Demo Advanced Material", tier: "P4", volumeM3: 1 },
  ],
  schematics: [
    {
      schematicId: 2101,
      name: "Demo P1 processing",
      cycleTimeSeconds: 3_600,
      inputs: [{ typeId: 1001, quantity: 20 }],
      outputs: [{ typeId: 2001, quantity: 5 }],
    },
    {
      schematicId: 2201,
      name: "Demo P2 processing",
      cycleTimeSeconds: 3_600,
      inputs: [{ typeId: 2001, quantity: 10 }],
      outputs: [{ typeId: 3001, quantity: 2 }],
    },
    {
      schematicId: 2301,
      name: "Demo P3 processing",
      cycleTimeSeconds: 7_200,
      inputs: [{ typeId: 3001, quantity: 10 }],
      outputs: [{ typeId: 4001, quantity: 2 }],
    },
    {
      schematicId: 2401,
      name: "Demo P4 processing",
      cycleTimeSeconds: 7_200,
      inputs: [{ typeId: 4001, quantity: 10 }],
      outputs: [{ typeId: 5001, quantity: 1 }],
    },
  ],
};

export const demoPiPriceSnapshot: PiPriceSnapshot = {
  id: "demo-pi-prices-2026-12-22",
  name: "Synthetic PI demo prices",
  basis: "Synthetic demo unit prices",
  capturedAt: "2026-12-22T11:30:00.000Z",
  source: "demo",
  prices: [
    { typeId: 1001, unitPriceHundredths: 125n },
    { typeId: 1002, unitPriceHundredths: null },
    { typeId: 2001, unitPriceHundredths: 2_500n },
    { typeId: 3001, unitPriceHundredths: 18_000n },
    { typeId: 4001, unitPriceHundredths: 90_000n },
    { typeId: 5001, unitPriceHundredths: 420_000n },
  ],
};

export const demoPiColonyDetails: Readonly<Record<ColonyId, DemoPiColonyDetails>> = {
  "colony-ember-temperate": {
    snapshot: {
      capturedAt: "2026-12-22T12:00:00.000Z",
      lastUpdateAt: "2026-12-22T12:00:00.000Z",
      pins: [
        { id: "ember-temp-command", kind: "command-center", inventory: [], capacityM3: null },
        {
          id: "ember-temp-extractor",
          kind: "extractor",
          inventory: [{ typeId: 1001, quantity: 30 }],
          capacityM3: null,
          extractor: {
            typeId: 1001,
            qtyPerCycle: 40,
            cycleTimeSeconds: 900,
            installedAt: "2026-12-19T12:00:00.000Z",
            expiresAt: "2026-12-24T12:00:00.000Z",
            lastCycleAt: "2026-12-22T11:45:00.000Z",
          },
        },
        {
          id: "ember-temp-factory",
          kind: "factory",
          inventory: [{ typeId: 1001, quantity: 120 }],
          capacityM3: null,
          factory: { schematicId: 2101, enabled: true, cycleEndsAt: "2026-12-22T12:30:00.000Z" },
        },
        {
          id: "ember-temp-launchpad",
          kind: "launchpad",
          inventory: [{ typeId: 2001, quantity: 260 }],
          capacityM3: 1_000,
        },
      ],
      links: [
        {
          id: "ember-temp-link-extractor-factory",
          fromPinId: "ember-temp-extractor",
          toPinId: "ember-temp-factory",
          capacityM3PerHour: 600,
          lastTransferAt: "2026-12-22T12:00:00.000Z",
        },
        {
          id: "ember-temp-link-factory-launchpad",
          fromPinId: "ember-temp-factory",
          toPinId: "ember-temp-launchpad",
          capacityM3PerHour: 300,
          lastTransferAt: "2026-12-22T12:00:00.000Z",
        },
      ],
      routes: [
        {
          id: "ember-temp-route-raw",
          linkId: "ember-temp-link-extractor-factory",
          fromPinId: "ember-temp-extractor",
          toPinId: "ember-temp-factory",
          typeId: 1001,
          maxQuantityPerTransfer: 120,
          transferIntervalSeconds: 1_800,
          nextTransferAt: "2026-12-22T12:30:00.000Z",
        },
        {
          id: "ember-temp-route-refined",
          linkId: "ember-temp-link-factory-launchpad",
          fromPinId: "ember-temp-factory",
          toPinId: "ember-temp-launchpad",
          typeId: 2001,
          maxQuantityPerTransfer: 40,
          transferIntervalSeconds: 3_600,
          nextTransferAt: "2026-12-22T13:00:00.000Z",
        },
      ],
    },
    pinStatuses: {
      "ember-temp-command": "active",
      "ember-temp-extractor": "active",
      "ember-temp-factory": "active",
      "ember-temp-launchpad": "active",
    },
  },
  "colony-ember-barren": {
    snapshot: {
      capturedAt: "2026-12-21T18:00:00.000Z",
      lastUpdateAt: "2026-12-21T18:00:00.000Z",
      pins: [
        { id: "ember-barren-command", kind: "command-center", inventory: [], capacityM3: null },
        {
          id: "ember-barren-extractor",
          kind: "extractor",
          inventory: [{ typeId: 1002, quantity: 125 }],
          capacityM3: null,
          extractor: {
            typeId: 1002,
            qtyPerCycle: 2,
            cycleTimeSeconds: 3_600,
            installedAt: "2026-12-20T18:00:00.000Z",
            expiresAt: "2026-12-25T18:00:00.000Z",
            lastCycleAt: "2026-12-21T17:30:00.000Z",
          },
        },
        {
          id: "ember-barren-storage",
          kind: "storage",
          inventory: [{ typeId: 1002, quantity: 770 }],
          capacityM3: 1_000,
        },
        {
          id: "ember-barren-factory",
          kind: "factory",
          inventory: [],
          capacityM3: null,
          factory: { schematicId: 2101, enabled: false, cycleEndsAt: null },
        },
      ],
      links: [
        {
          id: "ember-barren-link-extractor-storage",
          fromPinId: "ember-barren-extractor",
          toPinId: "ember-barren-storage",
          capacityM3PerHour: 450,
          lastTransferAt: "2026-12-21T18:00:00.000Z",
        },
        {
          id: "ember-barren-link-storage-factory",
          fromPinId: "ember-barren-storage",
          toPinId: "ember-barren-factory",
          capacityM3PerHour: 200,
          lastTransferAt: "2026-12-21T18:00:00.000Z",
        },
      ],
      routes: [
        {
          id: "ember-barren-route-storage",
          linkId: "ember-barren-link-extractor-storage",
          fromPinId: "ember-barren-extractor",
          toPinId: "ember-barren-storage",
          typeId: 1002,
          maxQuantityPerTransfer: 100,
          transferIntervalSeconds: 3_600,
          nextTransferAt: "2026-12-21T19:00:00.000Z",
        },
      ],
    },
    pinStatuses: {
      "ember-barren-command": "active",
      "ember-barren-extractor": "active",
      "ember-barren-storage": "active",
      "ember-barren-factory": "paused",
    },
  },
  "colony-lumen-gas": {
    snapshot: {
      capturedAt: "2026-12-20T08:30:00.000Z",
      lastUpdateAt: "2026-12-20T08:30:00.000Z",
      pins: [
        { id: "lumen-gas-command", kind: "command-center", inventory: [], capacityM3: null },
        {
          id: "lumen-gas-factory",
          kind: "factory",
          inventory: [{ typeId: 2001, quantity: 100 }],
          capacityM3: null,
          factory: { schematicId: 2201, enabled: true, cycleEndsAt: "2026-12-20T09:30:00.000Z" },
        },
        {
          id: "lumen-gas-storage",
          kind: "storage",
          inventory: [{ typeId: 3001, quantity: 26 }],
          capacityM3: 500,
        },
        {
          id: "lumen-gas-launchpad",
          kind: "launchpad",
          inventory: [{ typeId: 3001, quantity: 72 }],
          capacityM3: 1_000,
        },
      ],
      links: [
        {
          id: "lumen-gas-link-factory-storage",
          fromPinId: "lumen-gas-factory",
          toPinId: "lumen-gas-storage",
          capacityM3PerHour: 240,
          lastTransferAt: "2026-12-20T08:30:00.000Z",
        },
        {
          id: "lumen-gas-link-storage-launchpad",
          fromPinId: "lumen-gas-storage",
          toPinId: "lumen-gas-launchpad",
          capacityM3PerHour: 240,
          lastTransferAt: "2026-12-20T08:30:00.000Z",
        },
      ],
      routes: [
        {
          id: "lumen-gas-route-alloy",
          linkId: "lumen-gas-link-factory-storage",
          fromPinId: "lumen-gas-factory",
          toPinId: "lumen-gas-storage",
          typeId: 3001,
          maxQuantityPerTransfer: 40,
          transferIntervalSeconds: 3_600,
          nextTransferAt: "2026-12-20T09:30:00.000Z",
        },
      ],
    },
    pinStatuses: {
      "lumen-gas-command": "active",
      "lumen-gas-factory": "active",
      "lumen-gas-storage": "active",
      "lumen-gas-launchpad": "active",
    },
  },
  "colony-orin-ice": {
    snapshot: {
      capturedAt: "2026-12-18T16:15:00.000Z",
      lastUpdateAt: "2026-12-18T16:15:00.000Z",
      pins: [
        { id: "orin-ice-command", kind: "command-center", inventory: [], capacityM3: null },
        {
          id: "orin-ice-extractor",
          kind: "extractor",
          inventory: [{ typeId: 1001, quantity: 65 }],
          capacityM3: null,
          extractor: {
            typeId: 1001,
            qtyPerCycle: 35,
            cycleTimeSeconds: 3_600,
            installedAt: "2026-12-15T16:15:00.000Z",
            expiresAt: "2026-12-19T16:15:00.000Z",
            lastCycleAt: "2026-12-18T15:15:00.000Z",
          },
        },
        {
          id: "orin-ice-factory",
          kind: "factory",
          inventory: [{ typeId: 1001, quantity: 20 }],
          capacityM3: null,
          factory: { schematicId: 2101, enabled: false, cycleEndsAt: null },
        },
        {
          id: "orin-ice-launchpad",
          kind: "launchpad",
          inventory: [{ typeId: 2001, quantity: 550 }],
          capacityM3: 1_000,
        },
      ],
      links: [
        {
          id: "orin-ice-link-extractor-factory",
          fromPinId: "orin-ice-extractor",
          toPinId: "orin-ice-factory",
          capacityM3PerHour: 520,
          lastTransferAt: "2026-12-18T16:15:00.000Z",
        },
        {
          id: "orin-ice-link-factory-launchpad",
          fromPinId: "orin-ice-factory",
          toPinId: "orin-ice-launchpad",
          capacityM3PerHour: 260,
          lastTransferAt: "2026-12-18T16:15:00.000Z",
        },
      ],
      routes: [
        {
          id: "orin-ice-route-refined",
          linkId: "orin-ice-link-factory-launchpad",
          fromPinId: "orin-ice-factory",
          toPinId: "orin-ice-launchpad",
          typeId: 2001,
          maxQuantityPerTransfer: 30,
          transferIntervalSeconds: 3_600,
          nextTransferAt: "2026-12-18T17:15:00.000Z",
        },
      ],
    },
    pinStatuses: {
      "orin-ice-command": "active",
      "orin-ice-extractor": "expired",
      "orin-ice-factory": "paused",
      "orin-ice-launchpad": "active",
    },
  },
  "colony-orin-storm": {
    snapshot: {
      capturedAt: "2026-12-22T06:00:00.000Z",
      lastUpdateAt: "2026-12-22T06:00:00.000Z",
      pins: [
        { id: "orin-storm-command", kind: "command-center", inventory: [], capacityM3: null },
        {
          id: "orin-storm-storage",
          kind: "storage",
          inventory: [{ typeId: 4001, quantity: 12 }],
          capacityM3: 400,
        },
        {
          id: "orin-storm-factory",
          kind: "factory",
          inventory: [{ typeId: 4001, quantity: 20 }],
          capacityM3: null,
          factory: { schematicId: 2401, enabled: true, cycleEndsAt: "2026-12-22T08:00:00.000Z" },
        },
        {
          id: "orin-storm-launchpad",
          kind: "launchpad",
          inventory: [{ typeId: 5001, quantity: 880 }],
          capacityM3: 1_000,
        },
      ],
      links: [
        {
          id: "orin-storm-link-storage-factory",
          fromPinId: "orin-storm-storage",
          toPinId: "orin-storm-factory",
          capacityM3PerHour: 180,
          lastTransferAt: "2026-12-22T06:00:00.000Z",
        },
      ],
      routes: [],
    },
    pinStatuses: {
      "orin-storm-command": "active",
      "orin-storm-storage": "active",
      "orin-storm-factory": "active",
      "orin-storm-launchpad": "active",
    },
  },
};
