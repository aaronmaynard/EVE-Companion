import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ApplicationRoutes } from "./App";

describe("M1 application shell", () => {
  it("renders all five primary destinations", () => {
    render(
      <MemoryRouter initialEntries={["/wallet"]}>
        <ApplicationRoutes />
      </MemoryRouter>,
    );

    const navigation = screen.getByRole("navigation", { name: "Primary navigation" });
    expect(navigation.querySelectorAll("a")).toHaveLength(5);
    expect(screen.getByRole("heading", { name: "Wallet", level: 1 })).toBeVisible();
  });

  it("navigates between sections without loading feature data", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/wallet"]}>
        <ApplicationRoutes />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("link", { name: "Industry" }));

    expect(screen.getByRole("heading", { name: "Industry", level: 1 })).toBeVisible();
    expect(screen.getByText("No live ESI requests or player data are used in this build.")).toBeVisible();
  });
});
