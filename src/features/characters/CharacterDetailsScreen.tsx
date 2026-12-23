import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type {
  CharacterDetailPanel,
  CharacterDetailSection,
  CharacterDetailsProfile,
} from "../../data/ports/repositories";
import { useAppServices } from "../../app/services";
import {
  readCharacterSessions,
  verifyCharacterSession,
  type EveCharacterSession,
} from "./eveSso";
import {
  characterDetailSections,
  readCharacterDetailSections,
  writeCharacterDetailSections,
} from "./detailPreferences";
import styles from "./CharacterDetailsScreen.module.css";

type PanelState =
  | { readonly status: "loading" }
  | { readonly status: "loaded"; readonly panel: CharacterDetailPanel }
  | { readonly status: "error"; readonly message: string };

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "The character details could not be loaded.";
}

function initialPreferences(characterId: string): {
  readonly sections: ReadonlySet<CharacterDetailSection>;
  readonly error: string | null;
} {
  try {
    return { sections: readCharacterDetailSections(characterId), error: null };
  } catch (error) {
    return {
      sections: new Set(characterDetailSections.map(({ id }) => id)),
      error: messageOf(error),
    };
  }
}

export function CharacterDetailsScreen({ characterId }: { readonly characterId: string }) {
  const { characterDetails } = useAppServices();
  const [session, setSession] = useState<EveCharacterSession | null>(null);
  const [profile, setProfile] = useState<CharacterDetailsProfile | null>(null);
  const [preferences] = useState(() => initialPreferences(characterId));
  const [sections, setSections] = useState(preferences.sections);
  const [preferenceError, setPreferenceError] = useState<string | null>(preferences.error);
  const [pageError, setPageError] = useState<string | null>(null);
  const [panels, setPanels] = useState<Partial<Record<CharacterDetailSection, PanelState>>>({});
  const loadedSections = useRef(new Set<CharacterDetailSection>());

  useEffect(() => {
    const controller = new AbortController();
    loadedSections.current.clear();

    async function initialize() {
      try {
        const foundSession = readCharacterSessions().find(
          (savedSession) => savedSession.characterId === characterId,
        );
        if (!foundSession) {
          setPageError("This character is not connected in the current browser tab. Connect it again to access details.");
          return;
        }
        if (foundSession.expiresAt <= Date.now()) {
          setPageError("This character sign-in has expired. Connect it again to access live details.");
          return;
        }
        const verifiedSession = await verifyCharacterSession(foundSession);
        if (controller.signal.aborted) return;
        setSession(verifiedSession);
        const loadedProfile = await characterDetails.getProfile(characterId, controller.signal);
        if (!controller.signal.aborted) setProfile(loadedProfile);
      } catch (error) {
        if (!controller.signal.aborted) setPageError(messageOf(error));
      }
    }

    void initialize();
    return () => controller.abort();
  }, [characterDetails, characterId]);

  useEffect(() => {
    if (
      !profile ||
      !session ||
      profile.characterId !== characterId ||
      session.characterId !== characterId
    ) return;
    const activeProfile = profile;
    const activeSession = session;
    const controller = new AbortController();

    async function loadVisiblePanels() {
      for (const { id } of characterDetailSections) {
        if (!sections.has(id) || loadedSections.current.has(id)) continue;
        setPanels((current) => ({ ...current, [id]: { status: "loading" } }));
        try {
          const panel = await characterDetails.loadPanel(
            id,
            characterId,
            activeProfile.corporationId,
            activeSession.accessToken,
            controller.signal,
          );
          if (controller.signal.aborted) return;
          loadedSections.current.add(id);
          setPanels((current) => ({ ...current, [id]: { status: "loaded", panel } }));
        } catch (error) {
          if (controller.signal.aborted) return;
          setPanels((current) => ({
            ...current,
            [id]: { status: "error", message: messageOf(error) },
          }));
        }
      }
    }

    void loadVisiblePanels();
    return () => controller.abort();
  }, [characterDetails, characterId, profile, sections, session]);

  function toggleSection(section: CharacterDetailSection) {
    const next = new Set(sections);
    if (next.has(section)) next.delete(section);
    else next.add(section);
    setSections(next);
    try {
      writeCharacterDetailSections(characterId, next);
      setPreferenceError(null);
    } catch (error) {
      setPreferenceError(messageOf(error));
    }
  }

  return (
    <div className={styles.page}>
      <Link className={styles.backLink} to="/characters">Back to characters</Link>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Read-only live ESI</p>
        <h1 className={styles.title}>
          {profile?.characterName ?? session?.characterName ?? "Character details"}
        </h1>
        {profile && (
          <>
            <p className={styles.subtitle}>
              {profile.corporationName
                ? profile.corporationTicker
                  ? `${profile.corporationName} [${profile.corporationTicker}]`
                  : profile.corporationName
                : profile.corporationId
                  ? `Corporation ID ${profile.corporationId}`
                  : "No current corporation"}
            </p>
            <p className={styles.subtitle}>Source: {profile.source.toUpperCase()} · Observed {profile.observedAt}</p>
          </>
        )}
      </header>

      {pageError && <p aria-live="polite" className={styles.error}>{pageError}</p>}
      {preferenceError && (
        <p aria-live="polite" className={styles.warning}>
          {preferenceError} Changes may not persist in this browser.
        </p>
      )}
      {profile?.warnings.map((warning) => (
        <p className={styles.warning} key={warning}>{warning}</p>
      ))}

      {profile && session && (
        <>
          <fieldset className={styles.preferences}>
            <legend>Choose details to show for this character</legend>
            <div className={styles.checkboxGrid}>
              {characterDetailSections.map(({ id, label }) => (
                <label className={styles.checkboxLabel} key={id}>
                  <input
                    checked={sections.has(id)}
                    onChange={() => toggleSection(id)}
                    type="checkbox"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <p className={styles.preferenceNote}>
              Selection is saved separately for each character in this browser.
            </p>
          </fieldset>

          <div className={styles.panelGrid}>
            {characterDetailSections.filter(({ id }) => sections.has(id)).map(({ id, label }) => (
              <section aria-labelledby={`section-${id}`} className={styles.panel} key={id}>
                <h2 className={styles.panelTitle} id={`section-${id}`}>{label}</h2>
                {renderPanel(panels[id])}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function renderPanel(state: PanelState | undefined) {
  if (!state || state.status === "loading") {
    return <p aria-live="polite" className={styles.muted}>Loading live data…</p>;
  }
  if (state.status === "error") {
    return <p aria-live="polite" className={styles.error}>{state.message}</p>;
  }
  const { panel } = state;
  return (
    <>
      <p className={styles.muted}>Source: {panel.source.toUpperCase()} · Observed {panel.observedAt}</p>
      {panel.warnings.map((warning) => (
        <p className={styles.warning} key={warning}>{warning}</p>
      ))}
      {panel.records.length === 0 ? (
        <p className={styles.muted}>No data was returned for this section.</p>
      ) : (
        <div className={styles.recordList}>
          {panel.records.map((item, index) => (
            <article className={styles.record} key={`${item.title}-${index}`}>
              <h3>{item.title}</h3>
              <dl>
                {item.entries.map(({ label, value }) => (
                  <div className={styles.entry} key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
