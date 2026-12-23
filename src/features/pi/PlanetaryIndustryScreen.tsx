import { Link, useNavigate, useParams } from "react-router-dom";
import type { CharacterDetailRecord } from "../../data/ports/repositories";
import { useLiveCharacterPanels, type LiveCharacterPanelEntry } from "../characters/useLiveCharacterPanels";
import styles from "./PlanetaryIndustryScreen.module.css";

function field(record: CharacterDetailRecord, label: string): string {
  return record.entries.find((entry) => entry.label === label)?.value ?? "Not reported";
}

function SectionRecords({
  title,
  records,
}: {
  readonly title: string;
  readonly records: readonly CharacterDetailRecord[];
}) {
  return (
    <section className={styles.window}>
      <h2>{title} <span>{records.length}</span></h2>
      {records.length > 0 ? (
        <div className={styles.recordList}>
          {records.map((record, index) => (
            <article className={styles.record} key={`${record.title}-${index}`}>
              <h3>{record.title}</h3>
              <dl>
                {record.entries.map(({ label, value }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      ) : (
        <p className={styles.empty}>ESI returned no {title.toLowerCase()} for this planet.</p>
      )}
    </section>
  );
}

function PlanetTile({
  characterId,
  record,
}: {
  readonly characterId: string;
  readonly record: CharacterDetailRecord;
}) {
  const planetId = record.groupId ?? record.title.replace("Planet ", "");
  return (
    <Link className={styles.planetTile} to={`/industry/pi/${characterId}/${planetId}`}>
      <span className={styles.planetIcon} aria-hidden="true">PI</span>
      <span className={styles.planetInfo}>
        <strong>{record.title}</strong>
        <small>{field(record, "Type")} · System {field(record, "Solar system ID")}</small>
        <small>{field(record, "Pins")} pins · Updated {field(record, "Last update")}</small>
      </span>
      <span className={styles.chevron} aria-hidden="true">›</span>
    </Link>
  );
}

function CharacterTile({ entry }: { readonly entry: LiveCharacterPanelEntry }) {
  const planets = (entry.panel?.records ?? []).filter((record) => record.kind === "planet");
  return (
    <Link className={styles.characterTile} to={`/industry/pi/${entry.session.characterId}`}>
      <span className={styles.characterIcon} aria-hidden="true">
        {(entry.profile?.characterName ?? entry.session.characterName).slice(0, 1)}
      </span>
      <span className={styles.planetInfo}>
        <strong>{entry.profile?.characterName ?? entry.session.characterName}</strong>
        <small>{entry.profile?.corporationName ?? "Corporation unavailable"}</small>
        <small>{planets.length} planets returned by ESI</small>
      </span>
      <span className={styles.chevron} aria-hidden="true">›</span>
    </Link>
  );
}

export function PlanetaryIndustryScreen() {
  const state = useLiveCharacterPanels("pi");
  const navigate = useNavigate();
  const { characterId: routeCharacterId, planetId: routePlanetId } = useParams();
  const entries = state.status === "ready" ? state.entries : [];
  const selectedEntry = entries.find((entry) => entry.session.characterId === routeCharacterId);
  const allRecords = selectedEntry?.panel?.records ?? [];
  const planets = allRecords.filter((record) => record.kind === "planet");
  const selectedPlanetRecords = routePlanetId
    ? allRecords.filter((record) => record.groupId === routePlanetId)
    : [];
  const selectedPlanet = planets.find((record) => record.groupId === routePlanetId);

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Live ESI data · Read-only</p>
        <h1 className={styles.pageTitle}>Planetary industry</h1>
        <p className={styles.pageDescription}>
          Choose a character, then open a planet to view only its ESI-returned pins, links, routes, and contents. No inferred colony map or production forecast.
        </p>
      </header>
      {state.status === "loading" && <p aria-live="polite" className={styles.message}>Loading planetary data…</p>}
      {state.status === "error" && (
        <p className={styles.error} role="alert">Planetary industry data could not be loaded: {state.error}</p>
      )}
      {state.status === "ready" && entries.length === 0 && (
        <p className={styles.message}>
          No characters are connected. <Link className={styles.connectLink} to="/characters">Connect a character</Link> to load planetary data.
        </p>
      )}
      {state.status === "ready" && entries.length > 0 && !routeCharacterId && (
        <section className={styles.window}>
          <h2>Characters <span>{entries.length}</span></h2>
          <div className={styles.characterList}>
            {entries.map((entry) => (
              <CharacterTile entry={entry} key={entry.session.characterId} />
            ))}
          </div>
        </section>
      )}
      {state.status === "ready" && routeCharacterId && selectedEntry && !routePlanetId && (
        <>
          <Link className={styles.backLink} to="/industry/pi">‹ All characters</Link>
          <div className={styles.windowHeading}>
            <h2>{selectedEntry.profile?.characterName ?? selectedEntry.session.characterName}</h2>
            <label>
              Character
              <select
                aria-label="Character"
                value={selectedEntry.session.characterId}
                onChange={(event) => navigate(`/industry/pi/${event.target.value}`)}
              >
                {entries.map((entry) => (
                  <option key={entry.session.characterId} value={entry.session.characterId}>
                    {entry.session.characterName}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {selectedEntry.error && <p className={styles.error} role="alert">{selectedEntry.error}</p>}
          {selectedEntry.panel?.warnings.map((warning) => (
            <p className={styles.warning} key={warning}>{warning}</p>
          ))}
          <section className={styles.window}>
            <h2>Planets <span>{planets.length}</span></h2>
            <div className={styles.planetList}>
              {planets.map((record) => (
                <PlanetTile
                  characterId={selectedEntry.session.characterId}
                  key={record.groupId ?? record.title}
                  record={record}
                />
              ))}
            </div>
            {planets.length === 0 && <p className={styles.empty}>ESI returned no planets for this character.</p>}
          </section>
        </>
      )}
      {state.status === "ready" && routeCharacterId && !selectedEntry && (
        <p className={styles.error} role="alert">This character is not connected. <Link to="/characters">Manage characters</Link></p>
      )}
      {state.status === "ready" && routeCharacterId && routePlanetId && selectedEntry && (
        <>
          <Link className={styles.backLink} to={`/industry/pi/${routeCharacterId}`}>‹ Back to planets</Link>
          <section className={styles.window}>
            <h2>{selectedPlanet?.title ?? `Planet ${routePlanetId}`}</h2>
            <p className={styles.ownerLine}>
              {selectedEntry.profile?.characterName ?? selectedEntry.session.characterName}
              {selectedPlanet ? ` · ${field(selectedPlanet, "Type")} · System ${field(selectedPlanet, "Solar system ID")}` : ""}
            </p>
            {selectedPlanet && (
              <dl className={styles.planetSummary}>
                <div><dt>Last update</dt><dd>{field(selectedPlanet, "Last update")}</dd></div>
                <div><dt>Pin count</dt><dd>{field(selectedPlanet, "Pins")}</dd></div>
                <div><dt>Upgrade level</dt><dd>{field(selectedPlanet, "Upgrade level")}</dd></div>
              </dl>
            )}
          </section>
          {selectedPlanet && (
            <>
              <SectionRecords title="Pins" records={selectedPlanetRecords.filter((record) => record.kind === "pin")} />
              <SectionRecords title="Links" records={selectedPlanetRecords.filter((record) => record.kind === "link")} />
              <SectionRecords title="Routes" records={selectedPlanetRecords.filter((record) => record.kind === "route")} />
            </>
          )}
          {!selectedPlanet && <p className={styles.error} role="alert">ESI returned no records for this planet.</p>}
          {selectedEntry.panel?.warnings.map((warning) => (
            <p className={styles.warning} key={warning}>{warning}</p>
          ))}
        </>
      )}
    </section>
  );
}
