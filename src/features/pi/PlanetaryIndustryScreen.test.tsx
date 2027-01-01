import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { ApplicationRoutes } from "../../app/App";
import type { CharacterDetailsRepo } from "../../data/ports/repositories";
import { createTestServices } from "../../test/testServices";
import type { EveCharacterSession } from "../characters/eveSso";
import { readCharacterSessions, verifyCharacterSession } from "../characters/eveSso";

vi.mock("../characters/eveSso", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../characters/eveSso")>();
  return {
    ...actual,
    readCharacterSessions: vi.fn(() => []),
    verifyCharacterSession: vi.fn(async (session: EveCharacterSession) => session),
  };
});

const session: EveCharacterSession = {
  characterId: "101",
  characterName: "Test Character",
  expiresAt: Date.now() + 60_000,
  accessToken: "test-token",
};

const characterDetails: CharacterDetailsRepo = {
  async getProfile(characterId) {
    return {
      characterId,
      characterName: "Test Character",
      corporationId: "501",
      corporationName: "Test Corporation",
      corporationTicker: "TEST",
      warnings: [],
      source: "esi",
      observedAt: "2026-01-01T00:00:00.000Z",
    };
  },
  async loadPanel() {
    return {
      records: [
        {
          title: "Jita I",
          kind: "planet",
          groupId: "40009077",
          recordId: "40009077",
          typeId: 2016,
          entries: [
            { label: "Type", value: "barren" },
            { label: "Planet type name", value: "Planet (Barren)" },
            { label: "Solar system", value: "Jita (30000142)" },
            { label: "Last update", value: "2026-01-01T00:00:00.000Z" },
            { label: "Pins", value: "1" },
            { label: "Upgrade level", value: "5" },
          ],
        },
        {
          title: "Barren Command Center",
          kind: "pin",
          groupId: "40009077",
          recordId: "555",
          typeId: 2254,
          entries: [
            { label: "Pin ID", value: "555" },
            { label: "Type ID", value: "2254" },
            { label: "Contents", value: "Tritanium × 50" },
            { label: "Latitude", value: "0.1" },
            { label: "Longitude", value: "0.2" },
          ],
        },
        { title: "Advanced Industry Facility", kind: "pin", groupId: "40009077", entries: [] },
        { title: "Extractor Control Unit", kind: "pin", groupId: "40009077", entries: [] },
        { title: "Storage Facility", kind: "pin", groupId: "40009077", entries: [] },
        { title: "Launchpad", kind: "pin", groupId: "40009077", entries: [] },
        { title: "Basic Industry Facility", kind: "pin", groupId: "40009077", entries: [] },
        {
          title: "Colony route",
          kind: "route",
          groupId: "40009077",
          entries: [
            { label: "Source pin", value: "555" },
            { label: "Destination pin", value: "555" },
            { label: "Resource", value: "Tritanium" },
            { label: "Quantity", value: "10" },
          ],
        },
      ],
      warnings: [],
      source: "esi",
      observedAt: "2026-01-01T00:00:00.000Z",
    };
  },
};

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(readCharacterSessions).mockReturnValue([]);
  vi.mocked(verifyCharacterSession).mockImplementation(async (storedSession) => storedSession);
});

describe("planetary industry screen", () => {
  it("does not display inferred colony layouts or demo projections", async () => {
    render(
      <AppServicesProvider services={createTestServices()}>
        <MemoryRouter initialEntries={["/industry/pi"]}>
          <ApplicationRoutes />
        </MemoryRouter>
      </AppServicesProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Planetary industry" })).toBeVisible();
    expect(await screen.findByText(/No characters are connected/)).toBeVisible();
    expect(screen.getByText(/No inferred colony map or production forecast/)).toBeVisible();
    expect(screen.queryByText(/Synthetic/i)).not.toBeInTheDocument();
  });

  it("shows character and planet portraits with named, scannable colony details", async () => {
    vi.mocked(readCharacterSessions).mockReturnValue([session]);
    const user = userEvent.setup();
    render(
      <AppServicesProvider services={createTestServices(characterDetails)}>
        <MemoryRouter initialEntries={["/industry/pi"]}>
          <ApplicationRoutes />
        </MemoryRouter>
      </AppServicesProvider>,
    );

    await user.click(await screen.findByRole("link", { name: /Test Character/ }));
    expect(await screen.findByRole("img", { name: "Test Character character portrait" }))
      .toHaveAttribute("src", "https://images.evetech.net/characters/101/portrait?size=64");
    const planetLink = screen.getByRole("link", { name: /Jita I/ });
    expect(screen.getByRole("img", { name: "Planet (Barren) planet portrait" })).toHaveAttribute(
      "src",
      "https://images.evetech.net/types/2016/icon?size=64",
    );
    await user.click(planetLink);

    expect(await screen.findByRole("heading", { name: "Jita I" })).toBeVisible();
    expect(screen.getByRole("img", { name: "Planet (Barren) planet portrait" })).toHaveAttribute(
      "src",
      "https://images.evetech.net/types/2016/icon?size=128",
    );
    expect(screen.getByRole("img", { name: "Test Character character portrait" })).toBeVisible();
    expect(screen.getByText(/Jita \(30000142\)/)).toBeVisible();
    expect(screen.getByRole("heading", { name: "Barren Command Center" })).toBeVisible();
    expect(screen.getByText("Tritanium × 50")).toBeVisible();
    expect(screen.getAllByText("Barren Command Center (#555)")).toHaveLength(2);
    expect(screen.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent)).toEqual([
      "Barren Command Center",
      "Launchpad",
      "Storage Facility",
      "Extractor Control Unit",
      "Basic Industry Facility",
      "Advanced Industry Facility",
      "Colony route",
    ]);
  });
});
