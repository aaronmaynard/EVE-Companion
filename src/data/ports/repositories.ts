import type {
  Account,
  AccountId,
  Character,
  CharacterId,
  CharacterSkillsSummary,
  Colony,
  Corporation,
} from "../../domain/models";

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

export interface CharacterSkillsRepo {
  getCharacterSkills(
    characterId: CharacterId,
    accessToken: string,
    signal: AbortSignal,
  ): Promise<CharacterSkillsSummary>;
}

export interface Repositories {
  readonly accounts: AccountRepo;
  readonly characters: CharacterRepo;
  readonly corporations: CorporationRepo;
  readonly colonies: ColonyRepo;
}
