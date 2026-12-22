export type DataSource = "demo" | "esi";
export type AccountId = string;
export type CharacterId = string;
export type CorporationId = string;
export type ColonyId = string;
export type PinId = string;

export interface SourcedRecord {
  readonly source: DataSource;
}

export interface Account extends SourcedRecord {
  readonly id: AccountId;
  readonly label: string;
}

export interface Character extends SourcedRecord {
  readonly id: CharacterId;
  readonly accountId: AccountId;
  readonly name: string;
  readonly corporationId: CorporationId | null;
}

export interface Corporation extends SourcedRecord {
  readonly id: CorporationId;
  readonly name: string;
  readonly ticker: string;
}

export type PlanetType =
  | "barren"
  | "gas"
  | "ice"
  | "oceanic"
  | "storm"
  | "temperate";

export type PinKind = "command-center" | "extractor" | "factory" | "storage" | "launchpad";
export type PinStatus = "active" | "paused" | "expired";

export interface ColonyPlanet extends SourcedRecord {
  readonly id: string;
  readonly name: string;
  readonly type: PlanetType;
  readonly solarSystem: string;
}

export interface ColonyPin extends SourcedRecord {
  readonly id: PinId;
  readonly kind: PinKind;
  readonly status: PinStatus;
}

export interface ColonyLink extends SourcedRecord {
  readonly fromPinId: PinId;
  readonly toPinId: PinId;
  readonly capacityPerHour: number;
}

export interface ColonyRoute extends SourcedRecord {
  readonly fromPinId: PinId;
  readonly toPinId: PinId;
  readonly commodityId: string;
  readonly quantityPerCycle: number;
  readonly cycleSeconds: number;
}

export interface Colony extends SourcedRecord {
  readonly id: ColonyId;
  readonly characterId: CharacterId;
  readonly planet: ColonyPlanet;
  readonly lastUpdate: string;
  readonly pins: readonly ColonyPin[];
  readonly links: readonly ColonyLink[];
  readonly routes: readonly ColonyRoute[];
}

export interface DemoDataset {
  readonly accounts: readonly Account[];
  readonly characters: readonly Character[];
  readonly corporations: readonly Corporation[];
  readonly colonies: readonly Colony[];
}

export interface CharacterSkillsSummary {
  readonly skillCount: number;
  readonly totalSkillPoints: number;
}
