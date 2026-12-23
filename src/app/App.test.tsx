import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppServicesProvider } from "./services";
import { ApplicationRoutes } from "./App";
import { createDemoRepositories } from "../data/demo/createDemoRepositories";

function renderApplication(initialEntry: string) {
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
        characterDetails: {
          async getProfile(characterId) {
            return {
              characterId,
              characterName: "Test Character",
              corporationId: null,
              corporationName: null,
              corporationTicker: null,
              warnings: [],
              source: "esi",
              observedAt: "2026-01-01T00:00:00.000Z",
            };
          },
          async loadPanel() {
            return {
              records: [],
              warnings: [],
              source: "esi",
              observedAt: "2026-01-01T00:00:00.000Z",
            };
          },
        },
        clock: { now: () => new Date("2026-12-22T22:39:00.000Z") },
        industry: demo.industry,
        alerts: demo.alerts,
        pi: demo.pi,
        wallets: demo.wallets,
      }}
    >
      <MemoryRouter initialEntries={[initialEntry]}>
        <ApplicationRoutes />
      </MemoryRouter>
    </AppServicesProvider>,
  );
}

describe("M1 application shell", () => {
  it("renders all five primary destinations", async () => {
    renderApplication("/wallet");

    const navigation = screen.getByRole("navigation", { name: "Primary navigation" });
    expect(navigation.querySelectorAll("a")).toHaveLength(5);
    expect(await screen.findByRole("heading", { name: "Wallet", level: 1 })).toBeVisible();
  });

  it("navigates between sections without loading feature data", async () => {
    const user = userEvent.setup();
    renderApplication("/wallet");

    await user.click(screen.getByRole("link", { name: "Industry" }));

    expect(screen.getByRole("heading", { name: "Industry", level: 1 })).toBeVisible();
    expect(screen.getByText(/No live ESI requests are made on this screen/)).toBeVisible();
  });
});
