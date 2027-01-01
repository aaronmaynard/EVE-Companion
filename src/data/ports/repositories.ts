import type {
  Account,
  AccountId,
  AlertCandidate,
  AlertPreferences,
  AppAlert,
  DataSource,
  Character,
  CharacterId,
  CorporationId,
  CharacterSkillsSummary,
  Colony,
  Corporation,
  CourierContract,
  IndustryActivity,
  IndustryJob,
  JournalEntry,
  MiningEntry,
  Wallet,
  WalletId,
} from "../../domain/models";
import type { PiColony, PiPriceSnapshot } from "../../domain/pi";
import type { PiPinReading } from "../../domain/piReadings";
import type { PiStaticData } from "../../domain/piSimulator";

export interface AccountRepo {
  listAccounts(): Promise<readonly Account[]>;
}

export interface CharacterRepo {
  listCharacters(accountId?: AccountId): Promise<readonly Character[]>;
}

export interface CorporationRepo {
  listCorporations(): Promise<readonly Corporation[]>;
}

export interface ColonyRepo {
  listColonies(characterId?: CharacterId): Promise<readonly Colony[]>;
}

export interface PiRepo {
  listColonies(characterId?: CharacterId): Promise<readonly PiColony[]>;
  getStaticData(): Promise<PiStaticData>;
  getPriceSnapshot(): Promise<PiPriceSnapshot>;
}

export interface IndustryRepo {
  listJobs(activity?: IndustryActivity): Promise<readonly IndustryJob[]>;
  listCourierContracts(): Promise<readonly CourierContract[]>;
  listMiningEntries(): Promise<readonly MiningEntry[]>;
}

export interface AlertRepo {
  getPreferences(): Promise<AlertPreferences>;
  savePreferences(preferences: AlertPreferences): Promise<void>;
  listAlerts(): Promise<readonly AppAlert[]>;
  upsertAlerts(candidates: readonly AlertCandidate[], createdAt: string): Promise<void>;
  replaceAlertsForSource(
    source: DataSource,
    candidates: readonly AlertCandidate[],
    createdAt: string,
  ): Promise<void>;
  clearAlerts(): Promise<void>;
  reset(): Promise<void>;
}

export interface Clock {
  now(): Date;
}

export interface CharacterSkillsRepo {
  getCharacterSkills(
    characterId: CharacterId,
    accessToken: string,
    signal: AbortSignal,
  ): Promise<CharacterSkillsSummary>;
}

export type CharacterDetailSection =
  | "status"
  | "skills"
  | "wallet"
  | "pi"
  | "contracts"
  | "jobs"
  | "mining"
  | "corporation";

export interface CharacterDetailEntry {
  readonly label: string;
  readonly value: string;
}

export interface CharacterDetailRecord {
  readonly title: string;
  readonly entries: readonly CharacterDetailEntry[];
  readonly kind?:
    | "wallet"
    | "journal"
    | "planet"
    | "pin"
    | "link"
    | "route"
    | "contract"
    | "job"
    | "mining"
    | "extraction"
    | "observer"
    | "structure"
    | "customs-office"
    | "other";
  readonly groupId?: string;
  readonly recordId?: string;
  readonly activityId?: number;
  readonly typeId?: number;
  readonly ownerType?: "character" | "corporation";
  readonly divisionId?: number;
  readonly installerId?: string;
  readonly amountHundredths?: bigint;
  readonly piPin?: PiPinReading;
}

export interface CharacterDetailPanelContent {
  readonly records: readonly CharacterDetailRecord[];
  readonly warnings: readonly string[];
}

export interface CharacterDetailPanel extends CharacterDetailPanelContent {
  readonly source: "esi";
  readonly observedAt: string;
}

export interface CharacterDetailsProfile {
  readonly characterId: CharacterId;
  readonly characterName: string;
  readonly corporationId: CorporationId | null;
  readonly corporationName: string | null;
  readonly corporationTicker: string | null;
  readonly warnings: readonly string[];
  readonly source: "esi";
  readonly observedAt: string;
}

export interface CharacterDetailsRepo {
  getProfile(
    characterId: CharacterId,
    signal: AbortSignal,
    forceRefresh?: boolean,
  ): Promise<CharacterDetailsProfile>;
  loadPanel(
    section: CharacterDetailSection,
    characterId: CharacterId,
    corporationId: CorporationId | null,
    accessToken: string,
    signal: AbortSignal,
    forceRefresh?: boolean,
  ): Promise<CharacterDetailPanel>;
}

export interface WalletRepo {
  listWallets(): Promise<readonly Wallet[]>;
  listJournalEntries(walletId?: WalletId): Promise<readonly JournalEntry[]>;
}

export interface Repositories {
  readonly accounts: AccountRepo;
  readonly characters: CharacterRepo;
  readonly corporations: CorporationRepo;
  readonly colonies: ColonyRepo;
  readonly industry: IndustryRepo;
  readonly alerts: AlertRepo;
  readonly pi: PiRepo;
  readonly wallets: WalletRepo;
}
