import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { ApplicationRoutes } from "../../app/App";
import { createInMemoryAlertRepository } from "../../data/demo/createInMemoryAlertRepository";
import { createTestServices } from "../../test/testServices";

describe("notifications screen", () => {
  it("clears legacy demo alerts and reports that live alert sources are unavailable", async () => {
    const alerts = createInMemoryAlertRepository();
    await alerts.upsertAlerts([{
      id: "legacy-demo-alert",
      type: "job-complete",
      severity: "info",
      title: "Synthetic alert",
      message: "Old demo data",
      source: "demo",
      occurredAt: "2026-01-01T00:00:00.000Z",
      href: "/industry",
      location: "Test",
    }], "2026-01-01T00:00:00.000Z");
    const clearAlerts = vi.spyOn(alerts, "clearAlerts");
    const services = { ...createTestServices(), alerts };
    sessionStorage.clear();

    render(
      <AppServicesProvider services={services}>
        <MemoryRouter initialEntries={["/notifications"]}>
          <ApplicationRoutes />
        </MemoryRouter>
      </AppServicesProvider>,
    );

    expect(await screen.findByText("No live notifications are available.")).toBeVisible();
    expect(screen.getByText(/No live notification sources are currently supported/)).toBeVisible();
    expect(screen.queryByText("Synthetic alert")).not.toBeInTheDocument();
    expect(clearAlerts).toHaveBeenCalledOnce();
    expect(await alerts.listAlerts()).toEqual([]);
  });
});
