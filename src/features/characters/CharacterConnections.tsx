import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { CharacterSkillsSummary } from "../../domain/models";
import { useAppServices } from "../../app/services";
import {
  beginEveSsoSignIn,
  consumeEveSsoCallback,
  EveSessionExpiredError,
  readCharacterSessions,
  verifyCharacterSession,
  writeCharacterSessions,
  type EveCharacterSession,
} from "./eveSso";
import { requestedScopes } from "./ssoScopes";
import { EveImage } from "../../ui/EveImage";
import styles from "./CharacterConnections.module.css";

type SkillsState =
  | { readonly status: "loading" }
  | { readonly status: "loaded"; readonly summary: CharacterSkillsSummary }
  | { readonly status: "error"; readonly message: string };

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "The character connection failed.";
}

export function CharacterConnections() {
  const { characterSkills } = useAppServices();
  const initialized = useRef(false);
  const [sessions, setSessions] = useState<EveCharacterSession[]>([]);
  const [skills, setSkills] = useState<Record<string, SkillsState>>({});
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);

  useEffect(() => {
    if (initialized.current) {
      return;
    }
    initialized.current = true;

    async function initialize() {
      let savedSessions: EveCharacterSession[];
      try {
        savedSessions = readCharacterSessions();
      } catch (sessionError) {
        setError(messageOf(sessionError));
        setIsLoading(false);
        return;
      }

      let nextSessions: EveCharacterSession[] = [];
      const verificationErrors = new Map<string, string>();
      for (const savedSession of savedSessions) {
        try {
          nextSessions.push(await verifyCharacterSession(savedSession));
        } catch (verificationError) {
          const message = messageOf(verificationError);
          verificationErrors.set(savedSession.characterId, message);
          setError(message);
          if (!(verificationError instanceof EveSessionExpiredError)) {
            nextSessions.push(savedSession);
          }
        }
      }

      try {
        const connectedCharacter = await consumeEveSsoCallback();
        if (connectedCharacter) {
          nextSessions = [
            ...nextSessions.filter(
              ({ characterId }) => characterId !== connectedCharacter.characterId,
            ),
            connectedCharacter,
          ];
          writeCharacterSessions(nextSessions);
        }
      } catch (callbackError) {
        setError(messageOf(callbackError));
      }
      if (nextSessions.length !== savedSessions.length) {
        try {
          writeCharacterSessions(nextSessions);
        } catch (storageError) {
          setError(messageOf(storageError));
        }
      }

      setSessions(nextSessions);
      setIsLoading(false);
      for (const session of nextSessions) {
        if (session.expiresAt <= Date.now()) {
          setSkills((current) => ({
            ...current,
            [session.characterId]: {
              status: "error",
              message: verificationErrors.get(session.characterId)
                ?? "This sign-in expired. Connect the character again to refresh live data.",
            },
          }));
          continue;
        }
        setSkills((current) => ({
          ...current,
          [session.characterId]: { status: "loading" },
        }));
        try {
          const summary = await characterSkills.getCharacterSkills(
            session.characterId,
            session.accessToken,
            new AbortController().signal,
          );
          setSkills((current) => ({
            ...current,
            [session.characterId]: { status: "loaded", summary },
          }));
        } catch (skillsError) {
          setSkills((current) => ({
            ...current,
            [session.characterId]: {
              status: "error",
              message: messageOf(skillsError),
            },
          }));
        }
      }
    }

    void initialize();
  }, [characterSkills]);

  async function connectCharacter() {
    setError(null);
    setIsConnecting(true);
    try {
      await beginEveSsoSignIn();
      setIsConnecting(false);
    } catch (signInError) {
      setError(messageOf(signInError));
      setIsConnecting(false);
    }
  }

  function disconnectCharacter(characterId: string) {
    const remaining = sessions.filter((session) => session.characterId !== characterId);
    try {
      writeCharacterSessions(remaining);
      setSessions(remaining);
      setSkills((current) => {
        const next = { ...current };
        delete next[characterId];
        return next;
      });
      setError(null);
    } catch (storageError) {
      setError(messageOf(storageError));
    }
  }

  return (
    <div className={styles.connection}>
      <p className={styles.description}>
        Link characters one at a time through EVE SSO to access read-only character and corporation
        data.
      </p>
      <div className={styles.actions}>
        <button
          className={styles.connectButton}
          disabled={isConnecting || isLoading}
          onClick={connectCharacter}
          type="button"
        >
          {isConnecting ? "Opening EVE SSO..." : "Connect a character"}
        </button>
        <details className={styles.scopeDetails}>
          <summary>{requestedScopes.length} ESI scopes requested</summary>
          <ul className={styles.scopeList}>
            {requestedScopes.map((scope) => <li key={scope}>{scope}</li>)}
          </ul>
        </details>
      </div>
      <p className={styles.notice}>
        Access tokens stay in this browser tab and are cleared when it closes. EVE SSO refresh
        tokens are stored on this device for automatic renewal; removing a character clears its
        stored token. To revoke SSO authorization, use EVE&apos;s authorized applications settings.
      </p>
      {error && (
        <p aria-live="polite" className={styles.error}>
          {error}
        </p>
      )}
      {isLoading ? (
        <p aria-live="polite" className={styles.empty}>
          Checking this tab for connected characters…
        </p>
      ) : sessions.length === 0 ? (
        <p className={styles.empty}>No characters are connected in this tab.</p>
      ) : (
        <ul className={styles.characterList}>
          {sessions.map((session) => {
            const result = skills[session.characterId];
            return (
              <li className={styles.character} key={session.characterId}>
                <EveImage
                  alt={`${session.characterName} character portrait`}
                  className={styles.characterPortrait}
                  fallback={session.characterName.slice(0, 1)}
                  fallbackClassName={styles.characterPortraitFallback}
                  src={`https://images.evetech.net/characters/${encodeURIComponent(session.characterId)}/portrait?size=64`}
                />
                <div className={styles.characterIdentity}>
                  <h3 className={styles.characterName}>{session.characterName}</h3>
                  <p className={styles.characterId}>Character ID {session.characterId}</p>
                  {result?.status === "loaded" ? (
                    <p className={styles.skillSummary}>
                      Live ESI: {result.summary.skillCount} skills -{" "}
                      {result.summary.totalSkillPoints.toLocaleString()} skill points
                    </p>
                  ) : result?.status === "loading" ? (
                    <p className={styles.skillSummary}>Loading live skill data…</p>
                  ) : (
                    <p aria-live="polite" className={styles.error}>
                      {result?.status === "error" ? result.message : "Live skill data is unavailable."}
                    </p>
                  )}
                  <Link className={styles.detailsLink} to={`/characters/${session.characterId}`}>
                    Character details
                  </Link>
                </div>
                <button
                  aria-label={`Remove ${session.characterName} from this tab`}
                  className={styles.removeButton}
                  onClick={() => disconnectCharacter(session.characterId)}
                  type="button"
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
