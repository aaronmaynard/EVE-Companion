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
            { label: "Last update", value: "2027-01-01T00:00:00.000Z" },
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
        {
          title: "Extractor Control Unit",
          kind: "pin",
          groupId: "40009077",
          typeId: 3061,
          entries: [],
          piPin: {
            contents: [],
            extractorProgram: {
              installedAt: "2027-01-01T00:00:00.000Z",
              expiresAt: "2027-01-02T00:00:00.000Z",
              product: { typeId: 34, name: "Tritanium" },
              quantityPerCycle: 15,
            },
          },
        },
        {
          title: "Storage Facility",
          kind: "pin",
          groupId: "40009077",
          entries: [],
          piPin: {
            contents: [{ typeId: 34, name: "Tritanium", quantity: 100, volumeM3: 0.01 }],
            capacityM3: 100,
          },
        },
        {
          title: "Launchpad",
          kind: "pin",
          groupId: "40009077",
          typeId: 2256,
          entries: [],
          piPin: { contents: [], capacityM3: 1_000 },
        },
        {
          title: "Basic Industry Facility",
          kind: "pin",
          groupId: "40009077",
          typeId: 2480,
          entries: [],
          piPin: {
            contents: [],
            schematic: {
              schematicId: 5,
              name: "Coolant",
              cycleTimeSeconds: 3_600,
              inputs: [{ typeId: 36, name: "Pyerite", quantity: 10 }],
              outputs: [{ typeId: 9832, name: "Coolant", quantity: 5 }],
            },
          },
        },
        {
          title: "Colony link",
          kind: "link",
          groupId: "40009077",
          entries: [
            { label: "Source pin", value: "555" },
            { label: "Destination pin", value: "555" },
            { label: "Link level", value: "1" },
          ],
        },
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

function characterDetailsWithImmediateAction(lastUpdated: string): CharacterDetailsRepo {
  return {
    ...characterDetails,
    async loadPanel(section, characterId, corporationId, accessToken, signal) {
      const panel = await characterDetails.loadPanel(
        section,
        characterId,
        corporationId,
        accessToken,
        signal,
      );
      if (section !== "pi") return panel;
      return {
        ...panel,
        records: panel.records.map((record) => {
          if (record.kind === "planet") {
            return {
              ...record,
              entries: record.entries.map((entry) => entry.label === "Last update"
                ? { ...entry, value: lastUpdated }
                : entry),
            };
          }
          if (record.title === "Extractor Control Unit" && record.piPin) {
            return {
              ...record,
              piPin: {
                ...record.piPin,
                extractorProgram: {
                  ...(record.piPin.extractorProgram ?? {}),
                  expiresAt: "2027-01-01T11:00:00.000Z",
                },
              },
            };
          }
          if (record.title === "Storage Facility" && record.piPin) {
            return {
              ...record,
              piPin: {
                ...record.piPin,
                contents: [{ typeId: 34, name: "Tritanium", quantity: 100, volumeM3: 1 }],
              },
            };
          }
          return record;
        }),
      };
    },
  };
}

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
    expect(screen.getByText(/clearly labeled storage and program estimates/)).toBeVisible();
    expect(screen.queryByText(/Synthetic/i)).not.toBeInTheDocument();
  });

  it("shows character and planet portraits with named, scannable colony details", async () => {
    vi.mocked(readCharacterSessions).mockReturnValue([session]);
    const user = userEvent.setup();
    render(
      <AppServicesProvider services={createTestServices(characterDetails, {
        now: () => new Date("2027-01-01T12:00:00.000Z"),
      })}>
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
    expect(screen.queryByRole("img", { name: "Immediate action required" })).not.toBeInTheDocument();
    expect(screen.getByText(/Jita \(30000142\)/)).toBeVisible();
    expect(screen.getByRole("heading", { name: "Barren Command Center" })).toBeVisible();
    expect(screen.getByText("Tritanium × 50")).toBeVisible();
    expect(screen.getAllByText("Barren Command Center (#555)")).toHaveLength(4);
    expect(screen.getAllByRole("heading", { level: 3 }).map(({ textContent }) => textContent)).toEqual([
      "Barren Command Center",
      "Launchpad",
      "Storage Facility",
      "Extractor Control Unit",
      "Basic Industry Facility",
      "Advanced Industry Facility",
      "Colony link",
      "Colony route",
    ]);
    const linksDetails = screen.getByText("Links").closest("details");
    const routesDetails = screen.getByText("Routes").closest("details");
    expect(linksDetails).not.toHaveAttribute("open");
    expect(routesDetails).not.toHaveAttribute("open");

    await user.click(screen.getByText("Links"));
    expect(screen.getByRole("heading", { name: "Colony link" })).toBeVisible();
    await user.click(screen.getByText("Routes"));
    expect(screen.getByRole("heading", { name: "Colony route" })).toBeVisible();
  });

  it("shows observed storage fill, whole-program progress, and configured factory products", async () => {
    vi.mocked(readCharacterSessions).mockReturnValue([session]);
    render(
      <AppServicesProvider services={createTestServices(characterDetails, {
        now: () => new Date("2027-01-01T12:00:00.000Z"),
      })}>
        <MemoryRouter initialEntries={["/industry/pi/101/40009077"]}>
          <ApplicationRoutes />
        </MemoryRouter>
      </AppServicesProvider>,
    );

    expect(await screen.findByRole("progressbar", { name: "Storage Facility storage usage" }))
      .toHaveAttribute("value", "1");
    expect(screen.getByText(/1 \/ 100 m3 - 1% observed/)).toBeVisible();
    expect(screen.getByRole("progressbar", { name: "Estimated extractor program completion" }))
      .toHaveAttribute("value", "50");
    expect(screen.getByText("12h 0m remaining")).toBeVisible();
    expect(screen.getByText("Whole program duration from ESI install and expiry times; not cycle progress."))
      .toBeVisible();
    expect(screen.getByText("Coolant", { selector: "p" })).toBeVisible();
    expect(screen.getByText("Likely waiting for resources. Required inputs missing from this ESI snapshot: Pyerite."))
      .toBeVisible();
    expect(screen.getByRole("img", { name: "Coolant icon" })).toHaveAttribute(
      "src",
      "https://images.evetech.net/types/9832/icon?size=64",
    );
  });

  it("suppresses resource-shortage estimates for snapshots older than seven days", async () => {
    vi.mocked(readCharacterSessions).mockReturnValue([session]);
    render(
      <AppServicesProvider services={createTestServices(characterDetails, {
        now: () => new Date("2027-01-09T00:00:00.000Z"),
      })}>
        <MemoryRouter initialEntries={["/industry/pi/101/40009077"]}>
          <ApplicationRoutes />
        </MemoryRouter>
      </AppServicesProvider>,
    );

    expect(await screen.findByText(/Resource indicators are unknown because the ESI snapshot/))
      .toBeVisible();
    expect(screen.queryByText(/Likely waiting for resources/)).not.toBeInTheDocument();
    expect(screen.getByText(/Resource status is unknown because this snapshot is stale/))
      .toBeVisible();
  });

  it("marks fresh planets needing immediate action in the list and detail header", async () => {
    vi.mocked(readCharacterSessions).mockReturnValue([session]);
    const user = userEvent.setup();
    render(
      <AppServicesProvider services={createTestServices(
        characterDetailsWithImmediateAction("2027-01-01T00:00:00.000Z"),
        { now: () => new Date("2027-01-02T12:00:00.000Z") },
      )}>
        <MemoryRouter initialEntries={["/industry/pi/101"]}>
          <ApplicationRoutes />
        </MemoryRouter>
      </AppServicesProvider>,
    );

    expect(await screen.findByRole("img", { name: "Immediate action required" })).toBeVisible();
    await user.click(screen.getByRole("link", { name: /Jita I/ }));
    expect(await screen.findByRole("heading", { name: /Jita I/ })).toBeVisible();
    expect(screen.getByRole("img", { name: "Immediate action required" })).toBeVisible();
  });

  it("does not show the immediate-action icon for stale planet snapshots", async () => {
    vi.mocked(readCharacterSessions).mockReturnValue([session]);
    render(
      <AppServicesProvider services={createTestServices(
        characterDetailsWithImmediateAction("2027-01-01T00:00:00.000Z"),
        { now: () => new Date("2027-01-09T12:00:00.000Z") },
      )}>
        <MemoryRouter initialEntries={["/industry/pi/101"]}>
          <ApplicationRoutes />
        </MemoryRouter>
      </AppServicesProvider>,
    );

    await screen.findByRole("heading", { name: /Planets/ });
    expect(screen.queryByRole("img", { name: "Immediate action required" })).not.toBeInTheDocument();
  });
});
