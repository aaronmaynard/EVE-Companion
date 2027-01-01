import { afterEach, describe, expect, it, vi } from "vitest";
import { createEsiCharacterDetailsRepo } from "./characterDetailsRepo";

function jsonResponse(
  value: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

const clock = { now: () => new Date("2026-01-01T00:00:00.000Z") };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ESI character details repository", () => {
  it("caches successful profiles and panels for ten minutes, then refetches them", async () => {
    let currentTime = Date.parse("2026-01-01T00:00:00.000Z");
    const clock = { now: () => new Date(currentTime) };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/latest/characters/101") {
        return jsonResponse({ name: "Test Character", corporation_id: null });
      }
      if (pathname === "/latest/characters/101/location") {
        return jsonResponse({ solar_system_id: 30000142 });
      }
      if (pathname === "/latest/characters/101/ship") {
        return jsonResponse({ ship_name: "Test Ship", ship_type_id: 587 });
      }
      if (pathname === "/latest/characters/101/online") {
        return jsonResponse({ online: true });
      }
      return jsonResponse({ error: "unexpected request" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const repo = createEsiCharacterDetailsRepo(clock);
    const signal = new AbortController().signal;

    await repo.getProfile("101", signal);
    await repo.getProfile("101", signal);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await repo.getProfile("101", signal, true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await repo.loadPanel("status", "101", null, "session-token", signal);
    await repo.loadPanel("status", "101", null, "session-token", signal);
    expect(fetchMock).toHaveBeenCalledTimes(5);

    await repo.loadPanel("status", "101", null, "session-token", signal, true);
    expect(fetchMock).toHaveBeenCalledTimes(8);

    currentTime += 10 * 60 * 1_000;
    await repo.getProfile("101", signal);
    await repo.loadPanel("status", "101", null, "session-token", signal);
    expect(fetchMock).toHaveBeenCalledTimes(12);
  });

  it("uses the selected character's corporation for corporation wallet data", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/latest/characters/101/wallet") return jsonResponse(1234.56);
      if (pathname === "/latest/characters/101/wallet/journal") {
        return jsonResponse([{
          id: 17,
          date: "2026-01-01T00:00:00.000Z",
          ref_type: "player_trading",
          description: "Test trade",
          amount: -12.34,
          first_party_id: 101,
          second_party_id: 202,
          context_id: 303,
        }], 200, { "X-Pages": "1" });
      }
      if (pathname.includes("/wallets/") && pathname.endsWith("/journal")) {
        return jsonResponse([], 200, { "X-Pages": "1" });
      }
      if (pathname === "/latest/corporations/501/wallets") {
        return jsonResponse([{ division: 1, balance: 789.01 }]);
      }
      if (pathname === "/latest/corporations/501/divisions") {
        return jsonResponse({ wallet: [{ division: 1, name: "Main" }] });
      }
      if (pathname.includes("/corporations/902/")) {
        return jsonResponse({ error: "wrong corporation" }, 500);
      }
      return jsonResponse({ error: "unexpected request" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const repo = createEsiCharacterDetailsRepo(clock);

    const panel = await repo.loadPanel(
      "wallet",
      "101",
      "501",
      "session-token",
      new AbortController().signal,
    );

    expect(panel.records.map(({ title }) => title)).toContain("Corporation wallet 1");
    expect(panel.records.map(({ kind }) => kind)).toContain("journal");
    expect(panel.records.flatMap(({ entries }) => entries).map(({ value }) => value)).toContain(
      "−12.34 ISK",
    );
    expect(panel.records.flatMap(({ entries }) => entries).map(({ value }) => value)).toContain(
      "1,234.56 ISK",
    );
    expect(panel.records.flatMap(({ entries }) => entries).map(({ value }) => value)).toContain(
      "789.01 ISK",
    );
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual(
      expect.arrayContaining([
        expect.stringContaining("/characters/101/wallet"),
        expect.stringContaining("/characters/101/wallet/journal"),
        expect.stringContaining("/corporations/501/wallets"),
        expect.stringContaining("/corporations/501/divisions"),
      ]),
    );
    expect(fetchMock.mock.calls.map(([url]) => String(url)).join("\n")).not.toContain(
      "/corporations/902/",
    );
  });

  it("keeps the personal wallet visible when corporation access is denied", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/latest/characters/101/wallet") return jsonResponse(1234.56);
      if (pathname === "/latest/corporations/501/wallets") return jsonResponse({}, 403);
      if (pathname === "/latest/corporations/501/divisions") {
        return jsonResponse({ wallet: [{ division: 1, name: "Main" }] });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const repo = createEsiCharacterDetailsRepo(clock);

    const panel = await repo.loadPanel(
      "wallet",
      "101",
      "501",
      "session-token",
      new AbortController().signal,
    );

    expect(panel.records.map(({ title }) => title)).toContain("Character wallet");
    expect(panel.warnings).toContain("Corporation wallets: ESI /corporations/501/wallets request returned HTTP 403.");
  });

  it("resolves ESI planet, structure, item, and system names for readable PI details", async () => {
    const resolvedNames = [
      { category: "inventory_type", id: 2016, name: "Planet (Barren)" },
      { category: "solar_system", id: 30000142, name: "Jita" },
      { category: "inventory_type", id: 2254, name: "Temperate Command Center" },
      { category: "inventory_type", id: 3061, name: "Ice Extractor Control Unit" },
      { category: "inventory_type", id: 34, name: "Tritanium" },
      { category: "inventory_type", id: 36, name: "Pyerite" },
      { category: "inventory_type", id: 9832, name: "Coolant" },
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname, hostname } = new URL(String(input));
      if (hostname === "sde.evetech.net" && pathname === "/tranquility/latest/") {
        return jsonResponse({ release: "20261217T111834Z" });
      }
      if (hostname === "sde.evetech.net" &&
          pathname === "/tranquility/20261217T111834Z/planetSchematics/5.json") {
        return jsonResponse({
          schematicID: 5,
          name: { en: "Coolant" },
          cycleTime: 3_600,
          types: [
            { typeID: 36, isInput: true, quantity: 10 },
            { typeID: 9832, isInput: false, quantity: 5 },
          ],
        });
      }
      if (pathname === "/latest/characters/101/planets") {
        return jsonResponse([{
          planet_id: 40009077,
          planet_type: "barren",
          solar_system_id: 30000142,
          last_update: "2026-01-01T00:00:00.000Z",
          num_pins: 2,
          upgrade_level: 5,
        }]);
      }
      if (pathname === "/latest/universe/planets/40009077") {
        return jsonResponse({ name: "Jita I", planet_id: 40009077, system_id: 30000142, type_id: 2016 });
      }
      if (pathname === "/latest/characters/101/planets/40009077") {
        return jsonResponse({
          pins: [{
            pin_id: 555,
            type_id: 3061,
            latitude: 0.1,
            longitude: 0.2,
            contents: [{ type_id: 34, amount: 50 }],
            extractor_details: {
              product_type_id: 34,
              qty_per_cycle: 10,
              cycle_time: 3600,
              head_radius: 0.01,
              heads: [
                { head_id: 1, latitude: 0.2, longitude: 0.3 },
                { head_id: 2, latitude: 0.4, longitude: 0.5 },
              ],
            },
          }, {
            pin_id: 556,
            type_id: 2254,
            latitude: 0.3,
            longitude: 0.4,
            factory_details: { schematic_id: 5 },
          }],
          links: [{ source_pin_id: 555, destination_pin_id: 556, link_level: 1 }],
          routes: [{
            source_pin_id: 555,
            destination_pin_id: 556,
            content_type_id: 34,
            quantity: 10,
            waypoints: [555, 556],
          }],
        });
      }
      if (pathname === "/latest/universe/names") {
        expect(init?.method).toBe("POST");
        const ids = JSON.parse(String(init?.body)) as number[];
        return jsonResponse(resolvedNames.filter(({ id }) => ids.includes(id)));
      }
      if (pathname === "/latest/universe/types/34/") return jsonResponse({ volume: 0.01 });
      if (pathname === "/latest/universe/types/3061/") return jsonResponse({ capacity: 500 });
      if (pathname === "/latest/universe/types/2254/") return jsonResponse({ capacity: 0 });
      return jsonResponse({ error: "unexpected request" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const repo = createEsiCharacterDetailsRepo(clock);

    const panel = await repo.loadPanel(
      "pi",
      "101",
      "501",
      "session-token",
      new AbortController().signal,
    );

    const planet = panel.records.find(({ kind }) => kind === "planet");
    const pin = panel.records.find(({ kind }) => kind === "pin");
    const commandCenter = panel.records.find(({ recordId }) => recordId === "556");
    const route = panel.records.find(({ kind }) => kind === "route");
    expect(planet).toMatchObject({ title: "Jita I", typeId: 2016 });
    expect(planet?.entries).toEqual(expect.arrayContaining([
      { label: "Planet type name", value: "Planet (Barren)" },
      { label: "Solar system", value: "Jita (30000142)" },
    ]));
    expect(pin).toMatchObject({
      title: "Ice Extractor Control Unit",
      typeId: 3061,
      recordId: "555",
    });
    expect(pin?.entries).toEqual(expect.arrayContaining([
      { label: "Contents", value: "Tritanium × 50" },
      { label: "Extractor product", value: "Tritanium" },
      { label: "Cycle time (seconds)", value: "3600" },
      { label: "Extractor heads", value: "#1 (0.2, 0.3); #2 (0.4, 0.5)" },
    ]));
    expect(pin?.piPin).toMatchObject({
      contents: [{ typeId: 34, name: "Tritanium", quantity: 50, volumeM3: 0.01 }],
      capacityM3: 500,
      extractorProgram: {
        product: { typeId: 34, name: "Tritanium" },
        quantityPerCycle: 10,
        cycleTimeSeconds: 3600,
      },
    });
    expect(commandCenter).toMatchObject({
      title: "Temperate Command Center",
      typeId: 2254,
    });
    expect(commandCenter?.entries).toEqual(expect.arrayContaining([
      { label: "Contents", value: "Not reported" },
      { label: "Production schematic ID", value: "5" },
    ]));
    expect(commandCenter?.piPin?.schematic).toMatchObject({
      schematicId: 5,
      name: "Coolant",
      inputs: [{ typeId: 36, name: "Pyerite", quantity: 10 }],
      outputs: [{ typeId: 9832, name: "Coolant", quantity: 5 }],
    });
    expect(route?.entries).toEqual(expect.arrayContaining([
      { label: "Resource", value: "Tritanium" },
      { label: "Waypoints", value: "555 → 556" },
    ]));
    expect(panel.warnings).toEqual([]);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual(expect.arrayContaining([
      expect.stringContaining("/universe/types/34/"),
      expect.stringContaining("/universe/types/3061/"),
      expect.stringContaining("/planetSchematics/5.json"),
    ]));
  });

  it("resolves job blueprint, installer, and facility names from ESI", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/latest/characters/101/industry/jobs") {
        return jsonResponse([{
          job_id: 123,
          activity_id: 9,
          blueprint_type_id: 46210,
          installer_id: 101,
          facility_id: 60003760,
          station_id: 60003760,
          runs: 2,
          status: "active",
          start_date: "2026-01-01T00:00:00.000Z",
          end_date: "2026-01-01T01:00:00.000Z",
        }]);
      }
      if (pathname === "/latest/universe/names") {
        const ids = JSON.parse(String(init?.body)) as number[];
        expect(ids).toEqual(expect.arrayContaining([46210, 101, 60003760]));
        return jsonResponse([
          { category: "inventory_type", id: 46210, name: "Phenolic Composites Reaction Formula" },
          { category: "character", id: 101, name: "Test Installer" },
          { category: "station", id: 60003760, name: "Test Facility" },
        ]);
      }
      return jsonResponse({ error: "unexpected request" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const repo = createEsiCharacterDetailsRepo(clock);

    const panel = await repo.loadPanel(
      "jobs",
      "101",
      null,
      "session-token",
      new AbortController().signal,
    );

    expect(panel.records).toHaveLength(1);
    expect(panel.records[0].activityId).toBe(9);
    expect(panel.records[0].entries).toEqual(expect.arrayContaining([
      { label: "Blueprint", value: "Phenolic Composites Reaction Formula" },
      { label: "Installer", value: "Test Installer" },
      { label: "Facility", value: "Test Facility" },
    ]));
    expect(panel.warnings).toEqual([]);
  });

  it("falls back to the ESI type and character endpoints when job names are absent", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/latest/characters/101/industry/jobs") {
        return jsonResponse([{
          job_id: 125,
          activity_id: 1,
          blueprint_type_id: 4313,
          installer_id: 101,
          facility_id: 60003760,
          station_id: 60003760,
          runs: 1,
          status: "active",
          start_date: "2026-01-01T00:00:00.000Z",
          end_date: "2026-01-01T01:00:00.000Z",
        }]);
      }
      if (pathname === "/latest/universe/names") return jsonResponse([]);
      if (pathname === "/latest/universe/types/4313/") {
        return jsonResponse({ name: "Oxygen Fuel Block Blueprint" });
      }
      if (pathname === "/latest/characters/101") {
        return jsonResponse({ name: "Test Installer" });
      }
      if (pathname === "/latest/universe/stations/60003760") {
        return jsonResponse({ name: "Test Facility" });
      }
      return jsonResponse({ error: "unexpected request" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const repo = createEsiCharacterDetailsRepo(clock);

    const panel = await repo.loadPanel(
      "jobs",
      "101",
      null,
      "session-token",
      new AbortController().signal,
    );

    expect(panel.records[0].installerId).toBe("101");
    expect(panel.records[0].entries).toEqual(expect.arrayContaining([
      { label: "Blueprint", value: "Oxygen Fuel Block Blueprint" },
      { label: "Installer", value: "Test Installer" },
      { label: "Facility", value: "Test Facility" },
    ]));
    expect(panel.warnings).toEqual([]);
  });

  it("resolves a private job structure through the scoped ESI structure endpoint", async () => {
    const structureId = 1_000_000_001;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { pathname } = new URL(String(input));
      if (pathname === "/latest/characters/101/industry/jobs") {
        return jsonResponse([{
          job_id: 124,
          activity_id: 1,
          blueprint_type_id: 4313,
          installer_id: 101,
          facility_id: structureId,
          runs: 1,
          status: "active",
          start_date: "2026-01-01T00:00:00.000Z",
          end_date: "2026-01-01T01:00:00.000Z",
        }]);
      }
      if (pathname === "/latest/universe/names") {
        return jsonResponse([
          { category: "inventory_type", id: 4313, name: "Oxygen Fuel Block Blueprint" },
          { category: "character", id: 101, name: "Test Installer" },
        ]);
      }
      if (pathname === `/latest/universe/structures/${structureId}`) {
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer session-token");
        return jsonResponse({ name: "Test Engineering Complex" });
      }
      return jsonResponse({ error: "unexpected request" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const repo = createEsiCharacterDetailsRepo(clock);

    const panel = await repo.loadPanel(
      "jobs",
      "101",
      null,
      "session-token",
      new AbortController().signal,
    );

    expect(panel.records[0].entries).toEqual(expect.arrayContaining([
      { label: "Blueprint", value: "Oxygen Fuel Block Blueprint" },
      { label: "Facility", value: "Test Engineering Complex" },
      { label: "Installer", value: "Test Installer" },
    ]));
    expect(panel.warnings).toEqual([]);
  });
});
