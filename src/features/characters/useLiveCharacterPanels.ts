import { useEffect, useState } from "react";
import { useAppServices } from "../../app/services";
import type {
  CharacterDetailPanel,
  CharacterDetailSection,
  CharacterDetailsProfile,
} from "../../data/ports/repositories";
import {
  readCharacterSessions,
  verifyCharacterSession,
  type EveCharacterSession,
} from "./eveSso";

export interface LiveCharacterPanelEntry {
  readonly session: EveCharacterSession;
  readonly profile: CharacterDetailsProfile | null;
  readonly panel: CharacterDetailPanel | null;
  readonly error: string | null;
}

export interface LiveCharacterPanelsState {
  readonly status: "loading" | "ready" | "error";
  readonly entries: readonly LiveCharacterPanelEntry[];
  readonly error: string | null;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "The live ESI data could not be loaded.";
}

export function useLiveCharacterPanels(
  section: CharacterDetailSection,
): LiveCharacterPanelsState {
  const { characterDetails } = useAppServices();
  const [state, setState] = useState<LiveCharacterPanelsState>({
    status: "loading",
    entries: [],
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      let sessions: EveCharacterSession[];
      try {
        sessions = readCharacterSessions();
      } catch (error) {
        setState({ status: "error", entries: [], error: messageOf(error) });
        return;
      }

      const entries = await Promise.all(
        sessions.map(async (session): Promise<LiveCharacterPanelEntry> => {
          try {
            const verifiedSession = await verifyCharacterSession(session);
            if (controller.signal.aborted) {
              return { session, profile: null, panel: null, error: null };
            }
            const profile = await characterDetails.getProfile(
              verifiedSession.characterId,
              controller.signal,
            );
            const panel = await characterDetails.loadPanel(
              section,
              verifiedSession.characterId,
              profile.corporationId,
              verifiedSession.accessToken,
              controller.signal,
            );
            return { session: verifiedSession, profile, panel, error: null };
          } catch (error) {
            if (controller.signal.aborted) {
              return { session, profile: null, panel: null, error: null };
            }
            return { session, profile: null, panel: null, error: messageOf(error) };
          }
        }),
      );

      if (!controller.signal.aborted) {
        setState({ status: "ready", entries, error: null });
      }
    }

    void load();
    return () => controller.abort();
  }, [characterDetails, section]);

  return state;
}
