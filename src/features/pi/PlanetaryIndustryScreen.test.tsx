import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { ApplicationRoutes } from "../../app/App";
import { createTestServices } from "../../test/testServices";

describe("planetary industry screen", () => {
  it("does not display inferred colony layouts or demo projections", async () => {
    sessionStorage.clear();
    render(
      <AppServicesProvider services={createTestServices()}>
        <MemoryRouter initialEntries={["/industry/pi"]}>
          <ApplicationRoutes />
        </MemoryRouter>
      </AppServicesProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Planetary industry" })).toBeVisible();
    expect(await screen.findByText(/No characters are connected/)).toBeVisible();
    expect(screen.getByText(/Colony layouts are observed data, not inferred maps/)).toBeVisible();
    expect(screen.queryByText(/Synthetic/i)).not.toBeInTheDocument();
  });
});
