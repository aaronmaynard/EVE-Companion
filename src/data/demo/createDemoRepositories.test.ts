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

  it("provides complete labelled PI demo snapshots and static data for each colony", async () => {
    const repositories = createDemoRepositories();
    const [characters, colonies, staticData, priceSnapshot] = await Promise.all([
      repositories.characters.listCharacters(),
      repositories.pi.listColonies(),
      repositories.pi.getStaticData(),
      repositories.pi.getPriceSnapshot(),
    ]);
    const characterIds = new Set(characters.map(({ id }) => id));
    const colonyIds = new Set((await repositories.colonies.listColonies()).map(({ id }) => id));
    const typeIds = new Set(staticData.commodities.map(({ typeId }) => typeId));
    const schematicIds = new Set(staticData.schematics.map(({ schematicId }) => schematicId));

    expect(colonies).toHaveLength(colonyIds.size);
    expect(new Set(staticData.commodities.map(({ tier }) => tier))).toEqual(
      new Set(["P0", "P1", "P2", "P3", "P4"]),
    );
    expect(priceSnapshot.source).toBe("demo");
    expect(priceSnapshot.name).toBeTruthy();

    for (const colony of colonies) {
      expect(colony.source).toBe("demo");
      expect(characterIds.has(colony.characterId)).toBe(true);
      expect(colonyIds.has(colony.id)).toBe(true);
      const pinIds = new Set(colony.snapshot.pins.map(({ id }) => id));
      expect(colony.snapshot.pins.every(({ inventory }) =>
        inventory.every(({ typeId }) => typeIds.has(typeId)),
      )).toBe(true);
      expect(colony.snapshot.links.every(
        ({ fromPinId, toPinId }) => pinIds.has(fromPinId) && pinIds.has(toPinId),
      )).toBe(true);
      expect(colony.snapshot.routes.every((route) =>
        pinIds.has(route.fromPinId) &&
        pinIds.has(route.toPinId) &&
        typeIds.has(route.typeId) &&
        colony.snapshot.links.some(({ id }) => id === route.linkId),
      )).toBe(true);
      expect(colony.snapshot.pins.every((pin) =>
        colony.pinStatuses[pin.id] !== undefined,
      )).toBe(true);
      expect(colony.snapshot.pins.every(({ factory }) =>
        !factory || schematicIds.has(factory.schematicId),
      )).toBe(true);
    }
  });

  it("provides ten thousand labelled journal entries and seven corporation wallets", async () => {
    const repositories = createDemoRepositories();
    const [wallets, entries] = await Promise.all([
      repositories.wallets.listWallets(),
      repositories.wallets.listJournalEntries(),
    ]);

    expect(entries).toHaveLength(10_000);
    expect(entries.every(({ source }) => source === "demo")).toBe(true);
    expect(entries.find(({ type }) => type === "bounty")?.amountHundredths).toBeGreaterThan(0n);
    expect(entries.find(({ type }) => type === "industry")?.amountHundredths).toBeLessThan(0n);
    expect(wallets.filter(({ ownerType }) => ownerType === "corporation")).toHaveLength(7);
    expect(wallets.every(({ source, observedAt }) => source === "demo" && observedAt.length > 0)).toBe(
      true,
    );
    expect(
      entries.every((entry) => wallets.some(({ id }) => id === entry.walletId)),
    ).toBe(true);
  });

  it("provides demo industry jobs, supported courier states, and more than 30 days of mining history", async () => {
    const repositories = createDemoRepositories();
    const [characters, jobs, manufacturingJobs, contracts, miningEntries] = await Promise.all([
      repositories.characters.listCharacters(),
      repositories.industry.listJobs(),
      repositories.industry.listJobs("manufacturing"),
      repositories.industry.listCourierContracts(),
      repositories.industry.listMiningEntries(),
    ]);
    const characterIds = new Set(characters.map(({ id }) => id));
    const miningDates = miningEntries.map(({ timestamp }) => Date.parse(timestamp));

    expect(jobs.map(({ activity }) => activity)).toEqual(
      expect.arrayContaining(["manufacturing", "research", "copying", "invention", "reactions"]),
    );
    expect(manufacturingJobs.length).toBeGreaterThan(0);
    expect(manufacturingJobs.every(({ activity }) => activity === "manufacturing")).toBe(true);
    expect(jobs.some(({ status }) => status === "ready")).toBe(true);
    expect(jobs.some(({ status }) => status === "paused")).toBe(true);
    expect(jobs.every(({ characterId, installerId, source }) =>
      characterIds.has(characterId) && characterIds.has(installerId) && source === "demo",
    )).toBe(true);

    expect(contracts.map(({ status }) => status)).toEqual(
      expect.arrayContaining(["pending", "active", "completed"]),
    );
    expect(contracts.every(({ characterId, source }) =>
      characterIds.has(characterId) && source === "demo",
    )).toBe(true);

    expect(miningEntries).toHaveLength(45);
    expect(miningEntries.every(({ source, estimatedIskHundredths, basedOn, warnings }) =>
      source === "demo" &&
      estimatedIskHundredths > 0n &&
      basedOn.length > 0 &&
      warnings.length > 0,
    )).toBe(true);
    expect(Math.max(...miningDates) - Math.min(...miningDates)).toBeGreaterThan(30 * 86_400_000);
    expect(miningEntries.every(({ characterId }) => characterIds.has(characterId))).toBe(true);
  });
});
