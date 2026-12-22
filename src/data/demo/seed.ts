import type { DemoDataset } from "../../domain/models";

export const demoDataset: DemoDataset = {
  accounts: [
    { id: "account-north", label: "Northwind Demo Account", source: "demo" },
    { id: "account-west", label: "Westward Demo Account", source: "demo" },
  ],
  characters: [
    {
      id: "character-ember",
      accountId: "account-north",
      name: "Ember Rhune",
      corporationId: "corporation-asterion",
      source: "demo",
    },
    {
      id: "character-lumen",
      accountId: "account-north",
      name: "Lumen Voss",
      corporationId: "corporation-asterion",
      source: "demo",
    },
    {
      id: "character-orin",
      accountId: "account-west",
      name: "Orin Tal",
      corporationId: "corporation-asterion",
      source: "demo",
    },
    {
      id: "character-sable",
      accountId: "account-west",
      name: "Sable Quill",
      corporationId: null,
      source: "demo",
    },
  ],
  corporations: [
    {
      id: "corporation-asterion",
      name: "Asterion Logistics",
      ticker: "ASTLG",
      source: "demo",
    },
  ],
  colonies: [
    {
      id: "colony-ember-temperate",
      characterId: "character-ember",
      planet: {
        id: "planet-ember-temperate",
        name: "Ravelin I",
        type: "temperate",
        solarSystem: "Morrow",
        source: "demo",
      },
      lastUpdate: "2026-12-22T12:00:00.000Z",
      pins: [
        { id: "ember-temp-command", kind: "command-center", status: "active", source: "demo" },
        { id: "ember-temp-extractor", kind: "extractor", status: "active", source: "demo" },
        { id: "ember-temp-factory", kind: "factory", status: "active", source: "demo" },
        { id: "ember-temp-launchpad", kind: "launchpad", status: "active", source: "demo" },
      ],
      links: [
        {
          fromPinId: "ember-temp-extractor",
          toPinId: "ember-temp-factory",
          capacityPerHour: 600,
          source: "demo",
        },
        {
          fromPinId: "ember-temp-factory",
          toPinId: "ember-temp-launchpad",
          capacityPerHour: 300,
          source: "demo",
        },
      ],
      routes: [
        {
          fromPinId: "ember-temp-factory",
          toPinId: "ember-temp-launchpad",
          commodityId: "demo-refined-material",
          quantityPerCycle: 40,
          cycleSeconds: 3600,
          source: "demo",
        },
      ],
      source: "demo",
    },
    {
      id: "colony-ember-barren",
      characterId: "character-ember",
      planet: {
        id: "planet-ember-barren",
        name: "Ravelin II",
        type: "barren",
        solarSystem: "Morrow",
        source: "demo",
      },
      lastUpdate: "2026-12-21T18:00:00.000Z",
      pins: [
        { id: "ember-barren-command", kind: "command-center", status: "active", source: "demo" },
        { id: "ember-barren-extractor", kind: "extractor", status: "active", source: "demo" },
        { id: "ember-barren-storage", kind: "storage", status: "active", source: "demo" },
        { id: "ember-barren-factory", kind: "factory", status: "paused", source: "demo" },
      ],
      links: [
        {
          fromPinId: "ember-barren-extractor",
          toPinId: "ember-barren-storage",
          capacityPerHour: 450,
          source: "demo",
        },
        {
          fromPinId: "ember-barren-storage",
          toPinId: "ember-barren-factory",
          capacityPerHour: 200,
          source: "demo",
        },
      ],
      routes: [],
      source: "demo",
    },
    {
      id: "colony-lumen-gas",
      characterId: "character-lumen",
      planet: {
        id: "planet-lumen-gas",
        name: "Vesper IV",
        type: "gas",
        solarSystem: "Aster",
        source: "demo",
      },
      lastUpdate: "2026-12-20T08:30:00.000Z",
      pins: [
        { id: "lumen-gas-command", kind: "command-center", status: "active", source: "demo" },
        { id: "lumen-gas-factory", kind: "factory", status: "active", source: "demo" },
        { id: "lumen-gas-storage", kind: "storage", status: "active", source: "demo" },
        { id: "lumen-gas-launchpad", kind: "launchpad", status: "active", source: "demo" },
      ],
      links: [
        {
          fromPinId: "lumen-gas-factory",
          toPinId: "lumen-gas-storage",
          capacityPerHour: 240,
          source: "demo",
        },
        {
          fromPinId: "lumen-gas-storage",
          toPinId: "lumen-gas-launchpad",
          capacityPerHour: 240,
          source: "demo",
        },
      ],
      routes: [
        {
          fromPinId: "lumen-gas-factory",
          toPinId: "lumen-gas-launchpad",
          commodityId: "demo-polymer",
          quantityPerCycle: 20,
          cycleSeconds: 1800,
          source: "demo",
        },
      ],
      source: "demo",
    },
    {
      id: "colony-orin-ice",
      characterId: "character-orin",
      planet: {
        id: "planet-orin-ice",
        name: "Tern VI",
        type: "ice",
        solarSystem: "Kestrel",
        source: "demo",
      },
      lastUpdate: "2026-12-18T16:15:00.000Z",
      pins: [
        { id: "orin-ice-command", kind: "command-center", status: "active", source: "demo" },
        { id: "orin-ice-extractor", kind: "extractor", status: "expired", source: "demo" },
        { id: "orin-ice-factory", kind: "factory", status: "active", source: "demo" },
        { id: "orin-ice-launchpad", kind: "launchpad", status: "active", source: "demo" },
      ],
      links: [
        {
          fromPinId: "orin-ice-extractor",
          toPinId: "orin-ice-factory",
          capacityPerHour: 520,
          source: "demo",
        },
        {
          fromPinId: "orin-ice-factory",
          toPinId: "orin-ice-launchpad",
          capacityPerHour: 260,
          source: "demo",
        },
      ],
      routes: [
        {
          fromPinId: "orin-ice-factory",
          toPinId: "orin-ice-launchpad",
          commodityId: "demo-thermal-composite",
          quantityPerCycle: 30,
          cycleSeconds: 3600,
          source: "demo",
        },
      ],
      source: "demo",
    },
    {
      id: "colony-orin-storm",
      characterId: "character-orin",
      planet: {
        id: "planet-orin-storm",
        name: "Tern VII",
        type: "storm",
        solarSystem: "Kestrel",
        source: "demo",
      },
      lastUpdate: "2026-12-22T06:00:00.000Z",
      pins: [
        { id: "orin-storm-command", kind: "command-center", status: "active", source: "demo" },
        { id: "orin-storm-storage", kind: "storage", status: "active", source: "demo" },
        { id: "orin-storm-factory", kind: "factory", status: "active", source: "demo" },
      ],
      links: [
        {
          fromPinId: "orin-storm-storage",
          toPinId: "orin-storm-factory",
          capacityPerHour: 180,
          source: "demo",
        },
      ],
      routes: [],
      source: "demo",
    },
  ],
};
