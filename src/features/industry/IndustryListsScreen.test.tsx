import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { createDemoRepositories } from "../../data/demo/createDemoRepositories";
import { ApplicationRoutes } from "../../app/App";

function renderIndustry(initialEntry: string) {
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

describe("industry list screens", () => {
  it("links to every approved read-only activity list", () => {
    renderIndustry("/industry");

    expect(screen.getByRole("link", { name: /Manufacturing/ })).toHaveAttribute(
      "href",
      "/industry/jobs/manufacturing",
    );
    expect(screen.getByRole("link", { name: /Copying/ })).toHaveAttribute(
      "href",
      "/industry/jobs/copying",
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

  it("shows activity-specific job details and active countdowns", async () => {
    renderIndustry("/industry/jobs/research");

    expect(await screen.findByRole("heading", { name: "Research jobs" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Demo Alloy Blueprint" })).toBeVisible();
    expect(screen.getByText("Aster Research Annex")).toBeVisible();
    expect(screen.getByText("Lumen Voss")).toBeVisible();
    expect(screen.getByText(/Completes in/)).toBeVisible();
    expect(screen.queryByText("Demo Capacitor Assembly Blueprint")).not.toBeInTheDocument();
  });

  it("shows ready and paused job states distinctly", async () => {
    const { unmount } = renderIndustry("/industry/jobs/copying");
    expect(await screen.findByRole("heading", { name: "Copying jobs" })).toBeVisible();
    expect(screen.getByText("Ready")).toBeVisible();
    expect(screen.getByText(/Ready since/)).toBeVisible();
    unmount();

    renderIndustry("/industry/jobs/invention");
    expect(await screen.findByRole("heading", { name: "Invention jobs" })).toBeVisible();
    expect(screen.getByText("Paused")).toBeVisible();
    expect(screen.getByText("Progress 47%")).toBeVisible();
    expect(screen.getByText(/countdown unavailable/)).toBeVisible();
  });

  it("groups courier contracts into supported statuses with route and financial fields", async () => {
    renderIndustry("/industry/courier");

    expect(await screen.findByRole("heading", { name: "Courier contracts" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Pending (2)" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Active (2)" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Completed (2)" })).toBeVisible();
    expect(screen.getByText("18,500 m3")).toBeVisible();
    expect(screen.getAllByText("Reward").length).toBe(6);
    expect(screen.queryByText("failed", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText("cancelled", { exact: true })).not.toBeInTheDocument();
  });

  it("retains older mining history and filters rows and estimated totals", async () => {
    renderIndustry("/industry/mining");

    expect(await screen.findByRole("heading", { name: "Mining ledger" })).toBeVisible();
    const history = screen.getByRole("region", { name: "Mining history" });
    expect(history.querySelectorAll("tbody tr")).toHaveLength(45);
    expect(screen.getByText("Estimated ISK total")).toBeVisible();
    expect(screen.getByText(/not live EVE telemetry/)).toBeVisible();

    fireEvent.change(screen.getByLabelText("Character"), {
      target: { value: "character-orin" },
    });
    fireEvent.change(screen.getByLabelText("Solar system"), {
      target: { value: "Kestrel" },
    });
    fireEvent.change(screen.getByLabelText("Ore"), {
      target: { value: "Synthetic Ice" },
    });
    fireEvent.change(screen.getByLabelText("From date"), {
      target: { value: "2026-11-08" },
    });
    fireEvent.change(screen.getByLabelText("To date"), {
      target: { value: "2026-11-08" },
    });

    const filteredHistory = screen.getByRole("region", { name: "Mining history" });
    expect(filteredHistory.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(within(filteredHistory).getByText("Synthetic Ice")).toBeVisible();
    expect(screen.getByText("1", { selector: "strong" })).toBeVisible();
  });
});
