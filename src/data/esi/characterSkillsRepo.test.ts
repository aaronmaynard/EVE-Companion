import { afterEach, describe, expect, it, vi } from "vitest";
import { createEsiCharacterSkillsRepo } from "./characterSkillsRepo";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ESI character skills repository", () => {
  it("caches successful skills pages for ten minutes, then refetches", async () => {
    let currentTime = Date.parse("2026-01-01T00:00:00.000Z");
    const repository = createEsiCharacterSkillsRepo({
      now: () => new Date(currentTime),
    });
    const fetchMock = vi.fn().mockImplementation(
      () => new Response(
        JSON.stringify({ skills: [{ skill_id: 1 }], total_sp: 1000 }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const signal = new AbortController().signal;

    await repository.getCharacterSkills("123456", "test-access-token", signal);
    await repository.getCharacterSkills("123456", "test-access-token", signal);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    currentTime += 10 * 60 * 1_000;
    await repository.getCharacterSkills("123456", "test-access-token", signal);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("requests only the signed-in character's live read-only skills", async () => {
    const repository = createEsiCharacterSkillsRepo();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          skills: [{ skill_id: 1 }, { skill_id: 2 }],
          total_sp: 4200,
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      repository.getCharacterSkills(
        "123456",
        "test-access-token",
        new AbortController().signal,
      ),
    ).resolves.toEqual({ skillCount: 2, totalSkillPoints: 4200 });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://esi.evetech.net/latest/characters/123456/skills?datasource=tranquility",
      expect.objectContaining({
        headers: {
          "X-Compatibility-Date": "2026-11-19",
          Authorization: "Bearer test-access-token",
        },
      }),
    );
  });

  it("surfaces an unsuccessful ESI response instead of returning empty data", async () => {
    const repository = createEsiCharacterSkillsRepo();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));

    await expect(
      repository.getCharacterSkills(
        "123456",
        "test-access-token",
        new AbortController().signal,
      ),
    ).rejects.toThrow("ESI /characters/123456/skills request returned HTTP 401.");
  });
});
