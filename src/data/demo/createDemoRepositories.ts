import type { Repositories } from "../ports/repositories";
import type { PiColony } from "../../domain/pi";
import { demoDataset } from "./seed";
import { demoJournalEntries, demoWallets } from "./walletSeed";
import { demoPiColonyDetails, demoPiPriceSnapshot, demoPiStaticData } from "./piSeed";
import { demoCourierContracts, demoIndustryJobs, demoMiningEntries } from "./industrySeed";
import { createInMemoryAlertRepository } from "./createInMemoryAlertRepository";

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
    industry: {
      async listJobs(activity) {
        return activity
          ? demoIndustryJobs.filter((job) => job.activity === activity)
          : demoIndustryJobs;
      },
      async listCourierContracts() {
        return demoCourierContracts;
      },
      async listMiningEntries() {
        return demoMiningEntries;
      },
    },
    alerts: createInMemoryAlertRepository(),
    pi: {
      async listColonies(characterId) {
        const colonies = characterId
          ? demoDataset.colonies.filter((colony) => colony.characterId === characterId)
          : demoDataset.colonies;
        return colonies.map((colony): PiColony => {
          const details = demoPiColonyDetails[colony.id];
          if (!details) {
            throw new Error(`PI demo data is missing for colony ${colony.id}.`);
          }
          return {
            id: colony.id,
            characterId: colony.characterId,
            planet: colony.planet,
            lastUpdate: colony.lastUpdate,
            source: colony.source,
            snapshot: details.snapshot,
            pinStatuses: details.pinStatuses,
          };
        });
      },
      async getStaticData() {
        return demoPiStaticData;
      },
      async getPriceSnapshot() {
        return demoPiPriceSnapshot;
      },
    },
    wallets: {
      async listWallets() {
        return demoWallets;
      },
      async listJournalEntries(walletId) {
        return walletId
          ? demoJournalEntries.filter((entry) => entry.walletId === walletId)
          : demoJournalEntries;
      },
    },
  };
}
