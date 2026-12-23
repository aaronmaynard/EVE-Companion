import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AppServicesProvider } from "./services";
import { ApplicationRoutes } from "./App";
import { createTestServices } from "../test/testServices";

function renderApplication(initialEntry: string) {
  return render(
    <AppServicesProvider services={createTestServices()}>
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

  it("navigates between sections and shows live data routes", async () => {
    const user = userEvent.setup();
    renderApplication("/wallet");

    await user.click(screen.getByRole("link", { name: "Industry" }));

    expect(screen.getByRole("heading", { name: "Industry", level: 1 })).toBeVisible();
    expect(screen.getByText(/Active jobs grouped by activity using the ESI job activity value/)).toBeVisible();
  });
});
