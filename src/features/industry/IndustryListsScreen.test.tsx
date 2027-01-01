import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppServicesProvider } from "../../app/services";
import type { CharacterDetailsRepo, Clock } from "../../data/ports/repositories";
import { createTestServices } from "../../test/testServices";
import { ApplicationRoutes } from "../../app/App";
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

const jobDetails: CharacterDetailsRepo = {
  async getProfile(characterId) {
    return {
      characterId,
      characterName: "Test Character",
      corporationId: null,
      corporationName: null,
      corporationTicker: null,
      warnings: [],
      source: "esi",
      observedAt: "2026-01-01T00:30:00.000Z",
    };
  },
  async loadPanel() {
    return {
      records: [{
        title: "Character job 123",
        kind: "job",
        groupId: "101",
        recordId: "123",
        activityId: 9,
        entries: [
          { label: "Activity ID", value: "9" },
          { label: "Status", value: "active" },
          { label: "Runs", value: "2" },
          { label: "Blueprint", value: "Phenolic Composites Reaction Formula" },
          { label: "Facility", value: "Test Engineering Complex" },
          { label: "Installer", value: "Test Installer" },
          { label: "Start", value: "2026-01-01T00:00:00.000Z" },
          { label: "End", value: "2026-01-01T01:00:00.000Z" },
        ],
      }],
      warnings: [],
      source: "esi",
      observedAt: "2026-01-01T00:30:00.000Z",
    };
  },
};

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(readCharacterSessions).mockReturnValue([]);
  vi.mocked(verifyCharacterSession).mockImplementation(async (savedSession) => savedSession);
});

function renderIndustry(
  initialEntry: string,
  characterDetails?: CharacterDetailsRepo,
  clock?: Clock,
) {
  return render(
    <AppServicesProvider services={createTestServices(characterDetails, clock)}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <ApplicationRoutes />
      </MemoryRouter>
    </AppServicesProvider>,
  );
}

describe("industry screens", () => {
  it("links to ESI-backed activity screens", () => {
    renderIndustry("/industry");

    expect(screen.getByRole("link", { name: /All industry jobs/ })).toHaveAttribute(
      "href",
      "/industry/jobs/all",
    );
    expect(screen.getByRole("link", { name: /Courier contracts/ })).toHaveAttribute(
      "href",
      "/industry/courier",
    );
    expect(screen.getByRole("link", { name: /Mining ledger/ })).toHaveAttribute(
      "href",
      "/industry/mining",
    );
  });

  it("shows a connect-character empty state instead of fabricated jobs", async () => {
    renderIndustry("/industry/jobs/research");

    expect(await screen.findByRole("heading", { name: "Industry jobs" })).toBeVisible();
    expect(await screen.findByText(/No characters are connected/)).toBeVisible();
    expect(screen.queryByText(/Demo .* Blueprint/)).not.toBeInTheDocument();
  });

  it("shows resolved job names, Reactions, and explicitly estimated progress", async () => {
    vi.mocked(readCharacterSessions).mockReturnValue([session]);
    renderIndustry("/industry/jobs/all", jobDetails, {
      now: () => new Date("2026-01-01T00:30:00.000Z"),
    });

    expect(await screen.findByRole("heading", {
      name: "Phenolic Composites Reaction Formula",
    })).toBeVisible();
    expect(screen.getByText("Reactions", { selector: "span" })).toBeVisible();
    expect(screen.getByText("Test Engineering Complex")).toBeVisible();
    expect(screen.getByText("Test Installer")).toBeVisible();
    expect(screen.getByRole("progressbar", { name: "Estimated job progress" }))
      .toHaveAttribute("value", "50");
    expect(screen.getByText("50%")).toBeVisible();
    expect(screen.getByText(/not ESI telemetry/)).toBeVisible();
    expect(screen.queryByText(/Facility ID|Installer ID|Activity 9/)).not.toBeInTheDocument();
  });

  it("uses explicit live-data empty states for contracts and mining", async () => {
    const contracts = renderIndustry("/industry/courier");
    expect(await screen.findByText(/No characters are connected/)).toBeVisible();
    contracts.unmount();

    renderIndustry("/industry/mining");
    expect(await screen.findByRole("heading", { name: "Mining activity" })).toBeVisible();
    expect(await screen.findByText(/No characters are connected/)).toBeVisible();
    expect(screen.queryByText(/Estimated ISK/)).not.toBeInTheDocument();
  });
});
