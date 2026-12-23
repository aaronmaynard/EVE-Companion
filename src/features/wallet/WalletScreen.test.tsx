import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { createDemoRepositories } from "../../data/demo/createDemoRepositories";
import { ApplicationRoutes } from "../../app/App";

function renderWallet(initialEntry = "/wallet") {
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

describe("wallet screens", () => {
  it("shows cent-precise combined balances and all seven corporation divisions", async () => {
    renderWallet();

    expect(await screen.findAllByText("14,183,318.98 ISK")).toHaveLength(2);
    await userEvent.setup().click(screen.getByRole("tab", { name: "Wallets" }));
    expect(screen.getByRole("heading", { name: "Corporation divisions" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Division 7" })).toBeVisible();
  });

  it("combines transaction filters and virtualizes the 10,000-entry journal", async () => {
    const user = userEvent.setup();
    renderWallet();
    await screen.findAllByText("14,183,318.98 ISK");
    await user.click(screen.getByRole("tab", { name: "Transactions" }));

    const region = screen.getByRole("region", { name: "Journal transactions" });
    const table = region.querySelector("table");
    expect(table).not.toBeNull();
    expect(table).toHaveAttribute("aria-rowcount", "10001");
    expect(region.querySelectorAll("tbody tr[aria-rowindex]").length).toBeLessThan(30);

    region.scrollTop = 500_000;
    fireEvent.scroll(region);
    const visibleIndexes = [...region.querySelectorAll("tbody tr[aria-rowindex]")]
      .map((row) => Number(row.getAttribute("aria-rowindex")));
    expect(Math.max(...visibleIndexes)).toBeGreaterThan(7_000);
    region.scrollTop = 0;
    fireEvent.scroll(region);

    const walletFilter = screen.getByLabelText("Wallet");
    const typeFilter = screen.getByLabelText("Type");
    const searchFilter = screen.getByLabelText("Search");
    await user.selectOptions(walletFilter, "wallet-character-ember");
    await user.selectOptions(typeFilter, "bounty");
    await user.type(searchFilter, "NPC bounty");
    expect(screen.getByText(/\d+ of 10,000 entries/)).toBeVisible();
    expect(screen.getAllByText("NPC bounty payout").length).toBeGreaterThan(0);
  });

  it("renders a wallet-specific balance and journal", async () => {
    renderWallet("/wallet/wallet-character-ember");

    expect(
      await screen.findByRole("heading", {
        name: "Ember Rhune · Personal wallet",
      }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: /Back to wallet overview/ })).toBeVisible();
    expect(screen.getByRole("img", { name: "Thirty-day wallet balance history" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Wallet income and spending" })).toBeVisible();
  });
});
