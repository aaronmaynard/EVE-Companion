import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppServicesProvider } from "../../app/services";
import { ApplicationRoutes } from "../../app/App";
import type { CharacterDetailsRepo } from "../../data/ports/repositories";
import { createTestServices } from "../../test/testServices";
import type { EveCharacterSession } from "../characters/eveSso";
import { readCharacterSessions, verifyCharacterSession } from "../characters/eveSso";

vi.mock("../characters/eveSso", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../characters/eveSso")>();
  return {
    ...actual,
    readCharacterSessions: vi.fn(() => []),
    verifyCharacterSession: vi.fn(async (session: EveCharacterSession) => session),
  };
});

const session: EveCharacterSession = {
  characterId: "101",
  characterName: "Test Character",
  expiresAt: Date.now() + 60_000,
  accessToken: "test-token",
};

function renderWallet(characterDetails?: CharacterDetailsRepo) {
  return render(
    <AppServicesProvider services={createTestServices(characterDetails)}>
      <MemoryRouter initialEntries={["/wallet"]}>
        <ApplicationRoutes />
      </MemoryRouter>
    </AppServicesProvider>,
  );
}

beforeEach(() => {
  vi.mocked(readCharacterSessions).mockReturnValue([]);
  vi.mocked(verifyCharacterSession).mockImplementation(async (storedSession) => storedSession);
});

describe("wallet screens", () => {
  it("does not display wallet demo data when no character is connected", async () => {
    renderWallet();

    expect(await screen.findByText(/No characters are connected/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Connect a character" })).toHaveAttribute(
      "href",
      "/characters",
    );
    expect(screen.queryByText(/Demo data/)).not.toBeInTheDocument();
  });

  it("renders wallet data returned for a verified connected character", async () => {
    vi.mocked(readCharacterSessions).mockReturnValue([session]);
    const characterDetails: CharacterDetailsRepo = {
      async getProfile(characterId) {
        return {
          characterId,
          characterName: "Test Character",
          corporationId: "501",
          corporationName: "Test Corp",
          corporationTicker: "TEST",
          warnings: [],
          source: "esi",
          observedAt: "2026-01-01T00:00:00.000Z",
        };
      },
      async loadPanel() {
        return {
          records: [{
            title: "Character wallet",
            kind: "wallet",
            ownerType: "character",
            entries: [{ label: "Balance", value: "123.45 ISK" }],
          }],
          warnings: [],
          source: "esi",
          observedAt: "2026-01-01T00:00:00.000Z",
        };
      },
    };

    renderWallet(characterDetails);

    expect(await screen.findByText("123.45 ISK")).toBeVisible();
    expect(screen.getByText("Test Corp [TEST]")).toBeVisible();
  });

  it("reports an expired or invalid saved session instead of fabricating wallet data", async () => {
    vi.mocked(readCharacterSessions).mockReturnValue([session]);
    vi.mocked(verifyCharacterSession).mockRejectedValue(
      new Error("The saved character session has expired. Reconnect this character."),
    );

    renderWallet();

    expect(await screen.findByRole("alert")).toHaveTextContent(/session has expired/);
    expect(screen.queryByText("0.00 ISK")).not.toBeInTheDocument();
  });
});
