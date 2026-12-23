import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { createDemoRepositories } from "../../data/demo/createDemoRepositories";
import { ApplicationRoutes } from "../../app/App";

function renderNotifications() {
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
      <MemoryRouter initialEntries={["/notifications"]}>
        <ApplicationRoutes />
      </MemoryRouter>
    </AppServicesProvider>,
  );
  return demo;
}

describe("notifications screen", () => {
  it("shows simulator and industry alerts and refreshes without duplicates", async () => {
    const user = userEvent.setup();
    renderNotifications();

    expect(await screen.findByRole("heading", { name: "Notifications" })).toBeVisible();
    expect((await screen.findAllByRole("heading", { name: "Production interrupted" })).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Industry job complete" })).toBeVisible();
    expect(screen.getByText(/not live EVE telemetry/)).toBeVisible();

    const alertList = screen.getByRole("list", { name: "App-generated alerts" });
    const initialCount = alertList.querySelectorAll("li").length;
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(alertList.querySelectorAll("li")).toHaveLength(initialCount));
    expect(screen.getAllByRole("link", { name: "View related industry data" }).length).toBe(initialCount);
  });

  it("creates an extractor reminder when it enters the configured lead window", async () => {
    const demo = renderNotifications();
    const preferences = await demo.alerts.getPreferences();
    await demo.alerts.savePreferences({ ...preferences, warningLeadHours: 48 });
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    expect(await screen.findByRole("heading", { name: "Extractor program expiring" })).toBeVisible();
  });
});
