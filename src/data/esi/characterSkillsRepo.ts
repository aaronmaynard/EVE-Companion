import type { CharacterId, CharacterSkillsSummary } from "../../domain/models";
import type { CharacterSkillsRepo } from "../ports/repositories";

const esiBaseUrl = "https://esi.evetech.net/latest";
const compatibilityDate = "2026-12-22";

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
      const response = await fetch(
        `${esiBaseUrl}/characters/${encodeURIComponent(characterId)}/skills/?datasource=tranquility`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "X-Compatibility-Date": compatibilityDate,
          },
          signal,
        },
      );
      if (!response.ok) {
        throw new Error(`ESI skills request returned HTTP ${response.status}.`);
      }

      const payload: unknown = await response.json();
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
