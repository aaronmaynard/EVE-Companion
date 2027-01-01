export type DataSource = "demo" | "esi";
export type AccountId = string;
export type CharacterId = string;
export type CorporationId = string;
export type ColonyId = string;
export type PinId = string;
export type WalletId = string;

export type WalletOwnerType = "character" | "corporation";
export type WalletJournalType =
  | "bounty"
  | "industry"
  | "market"
  | "mission"
  | "other"
  | "transfer";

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

export interface Wallet extends SourcedRecord {
  readonly id: WalletId;
  readonly ownerId: string;
  readonly ownerName: string;
  readonly ownerType: WalletOwnerType;
  readonly name: string;
  readonly division: number | null;
  readonly balanceHundredths: bigint;
  readonly observedAt: string;
}

export interface JournalEntry extends SourcedRecord {
  readonly id: string;
  readonly walletId: WalletId;
  readonly timestamp: string;
  readonly type: WalletJournalType;
  readonly description: string;
  readonly amountHundredths: bigint;
  readonly counterpartWalletId: WalletId | null;
  readonly observedAt: string;
}

export type IndustryActivity =
  | "manufacturing"
  | "research"
  | "copying"
  | "invention"
  | "reactions";
export type IndustryJobStatus = "active" | "ready" | "paused";

export interface IndustryJob extends SourcedRecord {
  readonly id: string;
  readonly characterId: CharacterId;
  readonly activity: IndustryActivity;
  readonly status: IndustryJobStatus;
  readonly runs: number;
  readonly blueprint: string;
  readonly facility: string;
  readonly installerId: CharacterId;
  readonly startedAt: string;
  readonly completesAt: string | null;
  readonly pausedProgressPercent: number | null;
}

export type CourierContractStatus = "pending" | "active" | "completed";

export interface CourierContract extends SourcedRecord {
  readonly id: string;
  readonly characterId: CharacterId;
  readonly status: CourierContractStatus;
  readonly origin: string;
  readonly destination: string;
  readonly volumeM3: number;
  readonly rewardHundredths: bigint;
  readonly collateralHundredths: bigint;
  readonly deadline: string;
}

export interface MiningEntry extends SourcedRecord {
  readonly id: string;
  readonly characterId: CharacterId;
  readonly timestamp: string;
  readonly solarSystem: string;
  readonly ore: string;
  readonly quantity: number;
  readonly estimatedIskHundredths: bigint;
  readonly basedOn: string;
  readonly estimatedFor: string;
  readonly modelVersion: string;
  readonly warnings: readonly string[];
}

export type AlertType =
  | "extractor-expiry"
  | "launchpad-ready"
  | "production-interrupted"
  | "job-complete"
  | "storage-full"
  | "factory-input-shortage";
export type AlertSeverity = "info" | "warning" | "critical";

export interface AlertPreferences {
  readonly enabledByType: Readonly<Record<AlertType, boolean>>;
  readonly warningLeadHours: number;
}

export interface AlertCandidate extends SourcedRecord {
  readonly id: string;
  readonly type: AlertType;
  readonly severity: AlertSeverity;
  readonly title: string;
  readonly message: string;
  readonly location: string;
  readonly occurredAt: string;
  readonly href: string;
}

export interface AppAlert extends AlertCandidate {
  readonly createdAt: string;
}
