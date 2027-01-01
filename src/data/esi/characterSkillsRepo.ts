import type { CharacterId, CharacterSkillsSummary } from "../../domain/models";
import { createLocalPageCache } from "../cache/localPageCache";
import type { CharacterSkillsRepo, Clock } from "../ports/repositories";
import { fetchEsiJson } from "./esiClient";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const systemClock: Clock = { now: () => new Date() };

export function createEsiCharacterSkillsRepo(clock: Clock = systemClock): CharacterSkillsRepo {
  const cache = createLocalPageCache<CharacterSkillsSummary>(clock);
  return {
    async getCharacterSkills(
      characterId: CharacterId,
      accessToken: string,
      signal: AbortSignal,
    ): Promise<CharacterSkillsSummary> {
      if (signal.aborted) throw new DOMException("The request was aborted.", "AbortError");
      const cached = cache.get(characterId);
      if (cached) return cached;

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

      const summary = {
        skillCount: payload.skills.length,
        totalSkillPoints: payload.total_sp,
      };
      cache.set(characterId, summary);
      return summary;
    },
  };
}
