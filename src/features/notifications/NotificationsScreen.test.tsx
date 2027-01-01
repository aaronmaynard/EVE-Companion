import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { ApplicationRoutes } from "../../app/App";
import { createInMemoryAlertRepository } from "../../data/demo/createInMemoryAlertRepository";
import type { CharacterDetailsRepo } from "../../data/ports/repositories";
import { createTestServices } from "../../test/testServices";
import { characterSessionsKey, type EveCharacterSession } from "../characters/eveSso";

afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("notifications screen", () => {
  it("removes legacy demo alerts and explains the snapshot-based notification limits", async () => {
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

    expect(await screen.findByText("No assistance indicators were found in recent PI snapshots.")).toBeVisible();
    expect(screen.getByText(/evaluated from recent ESI planetary-industry snapshots/)).toBeVisible();
    expect(screen.queryByText("Synthetic alert")).not.toBeInTheDocument();
    expect(clearAlerts).not.toHaveBeenCalled();
    expect(await alerts.listAlerts()).toEqual([]);
  });

  it("shows assistance indicators derived from a fresh connected-character PI snapshot", async () => {
    const session: EveCharacterSession = {
      characterId: "101",
      characterName: "Test Character",
      expiresAt: Date.now() + 60_000,
      accessToken: "test-token",
    };
    sessionStorage.setItem(characterSessionsKey, JSON.stringify([session]));
    vi.spyOn(await import("../characters/eveSso"), "verifyCharacterSession")
      .mockImplementation(async (savedSession) => savedSession);

    const characterDetails: CharacterDetailsRepo = {
      async getProfile(characterId) {
        return {
          characterId,
          characterName: "Test Character",
          corporationId: null,
          corporationName: null,
          corporationTicker: null,
          warnings: [],
          source: "esi",
          observedAt: "2026-01-01T12:00:00.000Z",
        };
      },
      async loadPanel() {
        return {
          records: [
            {
              title: "Test Planet",
              kind: "planet",
              groupId: "9001",
              recordId: "9001",
              entries: [{ label: "Last update", value: "2026-01-01T11:00:00.000Z" }],
            },
            {
              title: "Extractor Control Unit",
              kind: "pin",
              groupId: "9001",
              recordId: "1",
              piPin: {
                contents: [],
                extractorProgram: { expiresAt: "2026-01-01T11:30:00.000Z" },
              },
              entries: [],
            },
            {
              title: "Storage Facility",
              kind: "pin",
              groupId: "9001",
              recordId: "2",
              piPin: {
                contents: [{ typeId: 34, name: "Tritanium", quantity: 100, volumeM3: 1 }],
                capacityM3: 100,
              },
              entries: [],
            },
            {
              title: "Basic Industry Facility",
              kind: "pin",
              groupId: "9001",
              recordId: "3",
              piPin: {
                contents: [],
                schematic: {
                  schematicId: 1,
                  name: "Test schematic",
                  cycleTimeSeconds: 3_600,
                  inputs: [{ typeId: 34, name: "Tritanium", quantity: 10 }],
                  outputs: [],
                },
              },
              entries: [],
            },
          ],
          warnings: [],
          source: "esi",
          observedAt: "2026-01-01T12:00:00.000Z",
        };
      },
    };
    const services = createTestServices(
      characterDetails,
      { now: () => new Date("2026-01-01T12:00:00.000Z") },
    );

    render(
      <AppServicesProvider services={services}>
        <MemoryRouter initialEntries={["/notifications"]}>
          <ApplicationRoutes />
        </MemoryRouter>
      </AppServicesProvider>,
    );

    expect(await screen.findByText("Extractor program expired")).toBeVisible();
    expect(screen.getByText("PI storage at capacity")).toBeVisible();
    expect(screen.getByText("Factory may be waiting for inputs")).toBeVisible();
    expect(screen.getByText(/not a reported facility fault/)).toBeVisible();
  });
});
