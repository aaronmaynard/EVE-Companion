import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { createTestServices } from "../../test/testServices";
import { ApplicationRoutes } from "../../app/App";

function renderIndustry(initialEntry: string) {
  sessionStorage.clear();
  return render(
    <AppServicesProvider services={createTestServices()}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <ApplicationRoutes />
      </MemoryRouter>
    </AppServicesProvider>,
  );
}

describe("industry screens", () => {
  it("links to ESI-backed activity screens", () => {
    renderIndustry("/industry");

    expect(screen.getByRole("link", { name: /Industry jobs/ })).toHaveAttribute(
      "href",
      "/industry/jobs/manufacturing",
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
