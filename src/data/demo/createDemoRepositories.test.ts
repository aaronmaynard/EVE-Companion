import { describe, expect, it } from "vitest";
import { createDemoRepositories } from "./createDemoRepositories";

describe("M2 demo repositories", () => {
  it("provides the required multi-account demo dataset with explicit sources", async () => {
    const repositories = createDemoRepositories();
    const [accounts, characters, corporations, colonies] = await Promise.all([
      repositories.accounts.listAccounts(),
      repositories.characters.listCharacters(),
      repositories.corporations.listCorporations(),
      repositories.colonies.listColonies(),
    ]);

    expect(accounts.length).toBeGreaterThanOrEqual(2);
    expect(characters.length).toBeGreaterThanOrEqual(4);
    expect(corporations.length).toBeGreaterThanOrEqual(1);
    expect(colonies.length).toBeGreaterThanOrEqual(3);

    expect(accounts.every(({ source }) => source === "demo")).toBe(true);
    expect(characters.every(({ source }) => source === "demo")).toBe(true);
    expect(corporations.every(({ source }) => source === "demo")).toBe(true);
    expect(
      colonies.every(
        (colony) =>
          colony.source === "demo" &&
          colony.planet.source === "demo" &&
          colony.pins.every(({ source }) => source === "demo") &&
          colony.links.every(({ source }) => source === "demo") &&
          colony.routes.every(({ source }) => source === "demo"),
      ),
    ).toBe(true);
  });

  it("keeps account, corporation, colony, pin, link, and route references valid", async () => {
    const repositories = createDemoRepositories();
    const [accounts, characters, corporations, colonies] = await Promise.all([
      repositories.accounts.listAccounts(),
      repositories.characters.listCharacters(),
      repositories.corporations.listCorporations(),
      repositories.colonies.listColonies(),
    ]);
    const accountIds = new Set(accounts.map(({ id }) => id));
    const corporationIds = new Set(corporations.map(({ id }) => id));
    const characterIds = new Set(characters.map(({ id }) => id));

    expect(characters.every(({ accountId }) => accountIds.has(accountId))).toBe(true);
    expect(
      characters.every(
        ({ corporationId }) => corporationId === null || corporationIds.has(corporationId),
      ),
    ).toBe(true);
    expect(colonies.every(({ characterId }) => characterIds.has(characterId))).toBe(true);

    for (const colony of colonies) {
      const pinIds = new Set(colony.pins.map(({ id }) => id));
      expect(colony.links.every(({ fromPinId, toPinId }) => pinIds.has(fromPinId) && pinIds.has(toPinId))).toBe(
        true,
      );
      expect(
        colony.routes.every(({ fromPinId, toPinId }) => pinIds.has(fromPinId) && pinIds.has(toPinId)),
      ).toBe(true);
    }

    const planetTypes = new Set(colonies.map(({ planet }) => planet.type));
    expect(planetTypes.size).toBeGreaterThanOrEqual(3);
    expect(colonies.some(({ pins }) => pins.some(({ status }) => status === "paused"))).toBe(true);
    expect(colonies.some(({ pins }) => pins.some(({ status }) => status === "expired"))).toBe(true);
  });

  it("filters characters by account and colonies by character", async () => {
    const repositories = createDemoRepositories();
    const accounts = await repositories.accounts.listAccounts();
    const characters = await repositories.characters.listCharacters();

    for (const account of accounts) {
      const accountCharacters = await repositories.characters.listCharacters(account.id);
      expect(accountCharacters.length).toBeGreaterThan(0);
      expect(accountCharacters.every(({ accountId }) => accountId === account.id)).toBe(true);
    }

    for (const character of characters) {
      const characterColonies = await repositories.colonies.listColonies(character.id);
      expect(characterColonies.every(({ characterId }) => characterId === character.id)).toBe(true);
    }
  });
});
