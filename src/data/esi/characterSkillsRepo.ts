import type { CharacterId, CharacterSkillsSummary } from "../../domain/models";
import type { CharacterSkillsRepo } from "../ports/repositories";
import { fetchEsiJson } from "./esiClient";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createEsiCharacterSkillsRepo(): CharacterSkillsRepo {
  return {
    async getCharacterSkills(
      characterId: CharacterId,
      accessToken: string,
      signal: AbortSignal,
    ): Promise<CharacterSkillsSummary> {
      const payload = await fetchEsiJson(
        `/characters/${encodeURIComponent(characterId)}/skills`,
        accessToken,
        signal,
      );
      if (
        !isRecord(payload) ||
        !Array.isArray(payload.skills) ||
        !payload.skills.every(isRecord) ||
        typeof payload.total_sp !== "number" ||
        !Number.isSafeInteger(payload.total_sp) ||
        payload.total_sp < 0
      ) {
        throw new Error("ESI returned an invalid character skills response.");
      }

      return {
        skillCount: payload.skills.length,
        totalSkillPoints: payload.total_sp,
      };
    },
  };
}
