import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { ApplicationRoutes } from "../../app/App";
import { createDefaultAlertPreferences } from "../../domain/alerts";
import { createInMemoryAlertRepository } from "../../data/demo/createInMemoryAlertRepository";
import { createTestServices } from "../../test/testServices";

describe("settings screen", () => {
  it("explains unsupported notifications and keeps EVE sessions outside the reset", async () => {
    const user = userEvent.setup();
    const alerts = createInMemoryAlertRepository();
    const services = { ...createTestServices(), alerts };
    vi.stubGlobal("confirm", vi.fn(() => true));
    sessionStorage.setItem("eve-companion:character-sessions", "connected-session");

    render(
      <AppServicesProvider services={services}>
        <MemoryRouter initialEntries={["/settings"]}>
          <ApplicationRoutes />
        </MemoryRouter>
      </AppServicesProvider>,
    );

    expect(await screen.findByText(/Live notification sources are not currently supported/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Clear local notification data" }));

    expect(await screen.findByText("Local notification history cleared and preferences restored.")).toBeVisible();
    expect(await alerts.getPreferences()).toEqual(createDefaultAlertPreferences());
    expect(sessionStorage.getItem("eve-companion:character-sessions")).toBe("connected-session");
  });
});
