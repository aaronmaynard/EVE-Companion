import { createInMemoryAlertRepository } from "../data/demo/createInMemoryAlertRepository";
import type { CharacterDetailsRepo, Clock } from "../data/ports/repositories";

export const testCharacterDetails: CharacterDetailsRepo = {
  async getProfile(characterId) {
    return {
      characterId,
      characterName: "Test Character",
      corporationId: null,
      corporationName: null,
      corporationTicker: null,
      warnings: [],
      source: "esi",
      observedAt: "2026-01-01T00:00:00.000Z",
    };
  },
  async loadPanel() {
    return {
      records: [],
      warnings: [],
      source: "esi",
      observedAt: "2026-01-01T00:00:00.000Z",
    };
  },
};

export function createTestServices(
  characterDetails: CharacterDetailsRepo = testCharacterDetails,
  clock: Clock = { now: () => new Date() },
) {
  return {
    characterSkills: {
      async getCharacterSkills() {
        return { skillCount: 0, totalSkillPoints: 0 };
      },
    },
    characterDetails,
    alerts: createInMemoryAlertRepository(),
    clock,
  };
}
