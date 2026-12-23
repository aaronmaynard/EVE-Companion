import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchEsiPages } from "./esiClient";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ESI client", () => {
  it("requests every response page in order", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const page = url.searchParams.get("page");
      return new Response(JSON.stringify([{ page }]), {
        status: 200,
        headers: { "Content-Type": "application/json", "X-Pages": "2" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      fetchEsiPages("/characters/101/contracts", "session-token", new AbortController().signal),
    ).resolves.toEqual([[{ page: "1" }], [{ page: "2" }]]);
    expect(fetchMock.mock.calls.map(([url]) => new URL(String(url)).searchParams.get("page"))).toEqual([
      "1",
      "2",
    ]);
  });
});
