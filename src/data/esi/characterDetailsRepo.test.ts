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
});
