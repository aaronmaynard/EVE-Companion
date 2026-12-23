import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { createDefaultAlertPreferences } from "../../domain/alerts";
import { createDemoRepositories } from "../../data/demo/createDemoRepositories";
import { ApplicationRoutes } from "../../app/App";

function renderSettings() {
  const demo = createDemoRepositories();
  render(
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
      <MemoryRouter initialEntries={["/settings"]}>
        <ApplicationRoutes />
      </MemoryRouter>
    </AppServicesProvider>,
  );
  return demo;
}

describe("settings screen", () => {
  it("persists category toggles and warning lead-time preferences", async () => {
    const user = userEvent.setup();
    const demo = renderSettings();

    expect(await screen.findByRole("heading", { name: "Settings" })).toBeVisible();
    await user.click(screen.getByRole("checkbox", { name: "Job complete" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Warning lead time" }), "48");

    await waitFor(async () => {
      expect(await demo.alerts.getPreferences()).toEqual({
        ...createDefaultAlertPreferences(),
        enabledByType: {
          ...createDefaultAlertPreferences().enabledByType,
          "job-complete": false,
        },
        warningLeadHours: 48,
      });
    });
  });

  it("confirms reset and clears only app alert data", async () => {
    const user = userEvent.setup();
    const demo = renderSettings();
    await screen.findByRole("heading", { name: "Settings" });
    await waitFor(async () => expect((await demo.alerts.listAlerts()).length).toBeGreaterThan(0));
    vi.spyOn(window, "confirm").mockReturnValue(true);

    await user.click(screen.getByRole("button", { name: "Reset alert data" }));

    expect(await screen.findByText("Alert history cleared and alert preferences restored to defaults.")).toBeVisible();
    expect(await demo.alerts.listAlerts()).toEqual([]);
    expect(await demo.alerts.getPreferences()).toEqual(createDefaultAlertPreferences());
  });
});
