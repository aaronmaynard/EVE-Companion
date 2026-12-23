import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ApplicationRoutes } from "../../app/App";
import { AppServicesProvider } from "../../app/services";
import { createDemoRepositories } from "../../data/demo/createDemoRepositories";

function renderPi(initialEntry: string) {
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

describe("planetary industry screens", () => {
  it("opens the PI overview from the Industry destination", async () => {
    const user = userEvent.setup();
    renderPi("/industry");

    await user.click(screen.getByRole("link", { name: /Planetary industry/ }));
    expect(await screen.findByRole("heading", { name: "Planetary industry", level: 1 })).toBeVisible();
  });

  it("shows portfolio inventory, values, tiers, and the synthetic-data notice", async () => {
    renderPi("/industry/pi");

    expect(await screen.findByRole("heading", { name: "Planetary industry", level: 1 })).toBeVisible();
    expect(screen.getByText(/Synthetic demo data/)).toBeVisible();
    expect(screen.getByRole("heading", { name: "Stored resources" })).toBeVisible();
    expect(screen.getAllByText("Demo Raw Ore").length).toBeGreaterThan(0);
    expect(screen.getAllByText("P4").length).toBeGreaterThan(0);
    expect(screen.getByText("Synthetic PI demo prices")).toBeVisible();

    const tierFilter = screen.getByRole("combobox", { name: "Planetary product tier" });
    await userEvent.setup().selectOptions(tierFilter, "P4");
    expect(tierFilter).toHaveValue("P4");
  });

  it("opens character and planet details with pin status, storage, and forecasts", async () => {
    const user = userEvent.setup();
    renderPi("/industry/pi/character-ember");

    expect(await screen.findByRole("heading", { name: "Ember Rhune", level: 1 })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Colonies" })).toBeVisible();
    await user.click(screen.getAllByRole("link", { name: "Open colony details" })[0]!);

    expect(await screen.findByRole("heading", { name: "Ravelin I", level: 1 })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Facilities and storage" })).toBeVisible();
    expect(screen.getByRole("slider", { name: "Forecast day" })).toHaveValue("0");
    expect(screen.getByLabelText(/Launchpad capacity/)).toBeVisible();

    fireEvent.change(screen.getByRole("slider", { name: "Forecast day" }), {
      target: { value: "7" },
    });
    expect(screen.getByRole("slider", { name: "Forecast day" })).toHaveValue("7");
  });

  it("shows a manual launch reminder for a nearly full launchpad", async () => {
    renderPi("/industry/pi/character-orin/planet-orin-storm");

    expect(await screen.findByRole("heading", { name: "Tern VII", level: 1 })).toBeVisible();
    expect(screen.getByText(/Launch manually to the customs office/)).toBeVisible();
    expect(screen.getByText(/This app will not launch items/)).toBeVisible();
  });
});
