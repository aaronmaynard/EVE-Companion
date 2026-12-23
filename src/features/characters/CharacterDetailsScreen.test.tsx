import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { ApplicationRoutes } from "../../app/App";
import { createDemoRepositories } from "../../data/demo/createDemoRepositories";
import type { CharacterDetailsRepo } from "../../data/ports/repositories";
import { characterSessionsKey, type EveCharacterSession } from "./eveSso";

const sessions: EveCharacterSession[] = [
  {
    characterId: "101",
    characterName: "First Character",
    expiresAt: Date.now() + 60_000,
    accessToken: "first-session-token",
  },
  {
    characterId: "202",
    characterName: "Second Character",
    expiresAt: Date.now() + 60_000,
    accessToken: "second-session-token",
  },
];

function renderDetails(characterId: string, characterDetails: CharacterDetailsRepo) {
  const demo = createDemoRepositories();
  return render(
    <AppServicesProvider
      services={{
        characters: demo.characters,
        characterSkills: {
          async getCharacterSkills() {
            return { skillCount: 0, totalSkillPoints: 0 };
          },
        },
        characterDetails,
        clock: { now: () => new Date() },
        alerts: demo.alerts,
        industry: demo.industry,
        pi: demo.pi,
        wallets: demo.wallets,
      }}
    >
      <MemoryRouter initialEntries={[`/characters/${characterId}`]}>
        <ApplicationRoutes />
      </MemoryRouter>
    </AppServicesProvider>,
  );
}

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("character details screen", () => {
  it("loads only the selected character and saves section choices per character", async () => {
    const user = userEvent.setup();
    const characterDetails: CharacterDetailsRepo = {
      async getProfile(characterId) {
        return {
          characterId,
          characterName: `Character ${characterId}`,
          corporationId: characterId === "101" ? "501" : "902",
          corporationName: `Corporation ${characterId}`,
          corporationTicker: "TEST",
          warnings: [],
          source: "esi",
          observedAt: "2026-01-01T00:00:00.000Z",
        };
      },
      async loadPanel(section, characterId, corporationId) {
        return {
          records: [{
            title: `${section}-${characterId}-${corporationId}`,
            entries: [{ label: "Source", value: "Live ESI" }],
          }],
          warnings: [],
          source: "esi",
          observedAt: "2026-01-01T00:00:00.000Z",
        };
      },
    };
    vi.spyOn(await import("./eveSso"), "verifyCharacterSession")
      .mockImplementation(async (session) => session);
    sessionStorage.setItem(characterSessionsKey, JSON.stringify(sessions));

    const first = renderDetails("101", characterDetails);
    expect(await screen.findByText("wallet-101-501")).toBeVisible();
    expect(await screen.findByText("corporation-101-501")).toBeVisible();
    await user.click(screen.getByRole("checkbox", { name: "Wallets" }));
    await waitFor(() => {
      expect(localStorage.getItem("eve-companion:character-detail-sections:101")).not.toContain(
        "\"wallet\"",
      );
    });
    first.unmount();

    renderDetails("202", characterDetails);
    expect(await screen.findByText("wallet-202-902")).toBeVisible();
    expect(screen.getByRole("checkbox", { name: "Wallets" })).toBeChecked();
  });
});
