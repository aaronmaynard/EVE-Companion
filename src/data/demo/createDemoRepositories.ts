import type { Repositories } from "../ports/repositories";
import { demoDataset } from "./seed";

export function createDemoRepositories(): Repositories {
  return {
    accounts: {
      async listAccounts() {
        return demoDataset.accounts;
      },
    },
    characters: {
      async listCharacters(accountId) {
        return accountId
          ? demoDataset.characters.filter((character) => character.accountId === accountId)
          : demoDataset.characters;
      },
    },
    corporations: {
      async listCorporations() {
        return demoDataset.corporations;
      },
    },
    colonies: {
      async listColonies(characterId) {
        return characterId
          ? demoDataset.colonies.filter((colony) => colony.characterId === characterId)
          : demoDataset.colonies;
      },
    },
  };
}
