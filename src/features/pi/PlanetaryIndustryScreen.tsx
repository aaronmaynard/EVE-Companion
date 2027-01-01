import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { CharacterDetailRecord } from "../../data/ports/repositories";
import { useLiveCharacterPanels, type LiveCharacterPanelEntry } from "../characters/useLiveCharacterPanels";
import { orderColonyStructures } from "./orderColonyStructures";
import styles from "./PlanetaryIndustryScreen.module.css";

function field(record: CharacterDetailRecord, label: string): string {
  return record.entries.find((entry) => entry.label === label)?.value ?? "Not reported";
}

function characterPortraitUrl(characterId: string): string {
  return `https://images.evetech.net/characters/${encodeURIComponent(characterId)}/portrait?size=64`;
}

function typeIconUrl(typeId: number | undefined, size: number): string | undefined {
  return typeId === undefined
    ? undefined
    : `https://images.evetech.net/types/${typeId}/icon?size=${size}`;
}

function EveImage({
  src,
  alt,
  fallback,
  className,
}: {
  readonly src?: string;
  readonly alt: string;
  readonly fallback: string;
  readonly className: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | undefined>();
  if (!src || failedSrc === src) {
    return <span aria-label={alt} className={`${className} ${styles.imageFallback}`} role="img">{fallback}</span>;
  }
  return (
    <img
      alt={alt}
      className={className}
      decoding="async"
      loading="lazy"
      onError={() => setFailedSrc(src)}
      src={src}
    />
  );
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function titleCase(value: string): string {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function SectionRecords({
  title,
  records,
  pinNames,
  unavailable,
}: {
  readonly title: string;
  readonly records: readonly CharacterDetailRecord[];
  readonly pinNames: ReadonlyMap<string, string>;
  readonly unavailable: boolean;
}) {
  return (
    <section className={styles.window}>
      <h2>{title} <span>{records.length}</span></h2>
      {records.length > 0 ? (
        <div className={styles.relationList}>
          {records.map((record, index) => (
            <article className={styles.relationCard} key={`${record.title}-${index}`}>
              <h3>{record.title}</h3>
              <dl className={styles.recordDetails}>
                {record.entries.map(({ label, value }) => (
                  <div key={label}>
                    <dt>{label === "Source pin" ? "From" : label === "Destination pin" ? "To" : label}</dt>
                    <dd>
                      {label === "Source pin" || label === "Destination pin"
                        ? `${pinNames.get(value) ?? "Pin"} (#${value})`
                        : value}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      ) : (
        <p className={styles.empty}>
          {unavailable
            ? "Colony layout details are unavailable because the ESI request failed."
            : `ESI returned no ${title.toLowerCase()} for this planet.`}
        </p>
      )}
    </section>
  );
}

function PinCard({ record }: { readonly record: CharacterDetailRecord }) {
  const summaryLabels = new Set([
    "Contents",
    "Production schematic ID",
    "Extractor product",
    "Output per cycle",
    "Cycle time (seconds)",
    "Program expires",
    "Expiry",
    "Last cycle start",
    "Extractor head radius",
    "Extractor heads",
  ]);
  const summary = record.entries.filter(({ label }) => summaryLabels.has(label));
  const identifiers = record.entries.filter(({ label }) =>
    ["Pin ID", "Type ID", "Latitude", "Longitude"].includes(label),
  );
  return (
    <article className={styles.pinCard}>
      <header className={styles.pinHeader}>
        <EveImage
          alt={`${record.title} type icon`}
          className={styles.structureIcon}
          fallback={record.title.slice(0, 1)}
          src={typeIconUrl(record.typeId, 64)}
        />
        <div>
          <h3>{record.title}</h3>
          <p>Pin {record.recordId ?? "ID not reported"}</p>
        </div>
      </header>
      {summary.length > 0 ? (
        <dl className={styles.pinSummary}>
          {summary.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className={styles.empty}>ESI returned no stored contents or operating details for this pin.</p>
      )}
      {identifiers.length > 0 && (
        <details className={styles.pinDetails}>
          <summary>Location and pin identifiers</summary>
          <dl className={styles.recordDetails}>
            {identifiers.map(({ label, value }) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        </details>
      )}
    </article>
  );
}

function PinSection({
  records,
  unavailable,
}: {
  readonly records: readonly CharacterDetailRecord[];
  readonly unavailable: boolean;
}) {
  return (
    <section className={styles.window}>
      <h2>Colony structures <span>{records.length}</span></h2>
      {records.length > 0 ? (
        <div className={styles.pinList}>
          {records.map((record, index) => (
            <PinCard key={`${record.recordId ?? record.title}-${index}`} record={record} />
          ))}
        </div>
      ) : (
        <p className={styles.empty}>
          {unavailable
            ? "Colony layout details are unavailable because the ESI request failed."
            : "ESI returned no structures for this planet."}
        </p>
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
  const resolvedType = field(record, "Planet type name");
  const planetType = resolvedType === "Not reported" ? titleCase(field(record, "Type")) : resolvedType;
  return (
    <Link className={styles.planetTile} to={`/industry/pi/${characterId}/${planetId}`}>
      <EveImage
        alt={`${planetType} planet portrait`}
        className={styles.planetPortrait}
        fallback="PI"
        src={typeIconUrl(record.typeId, 64)}
      />
      <span className={styles.planetInfo}>
        <strong>{record.title}</strong>
        <small>{planetType} · {field(record, "Solar system")}</small>
        <small>{field(record, "Pins")} structures · Updated {formatDate(field(record, "Last update"))}</small>
      </span>
      <span className={styles.chevron} aria-hidden="true">›</span>
    </Link>
  );
}

function CharacterTile({ entry }: { readonly entry: LiveCharacterPanelEntry }) {
  const planets = (entry.panel?.records ?? []).filter((record) => record.kind === "planet");
  const name = entry.profile?.characterName ?? entry.session.characterName;
  return (
    <Link className={styles.characterTile} to={`/industry/pi/${entry.session.characterId}`}>
      <EveImage
        alt={`${name} character portrait`}
        className={styles.characterPortrait}
        fallback={name.slice(0, 1)}
        src={characterPortraitUrl(entry.session.characterId)}
      />
      <span className={styles.planetInfo}>
        <strong>{name}</strong>
        <small>{entry.profile?.corporationName ?? "Corporation unavailable"}</small>
        <small>{planets.length} planets returned by ESI</small>
      </span>
      <span className={styles.chevron} aria-hidden="true">›</span>
    </Link>
  );
}

function PlanetHero({
  planet,
  characterId,
  characterName,
}: {
  readonly planet: CharacterDetailRecord;
  readonly characterId: string;
  readonly characterName: string;
}) {
  const resolvedType = field(planet, "Planet type name");
  const planetType = resolvedType === "Not reported" ? titleCase(field(planet, "Type")) : resolvedType;
  return (
    <section className={`${styles.window} ${styles.planetHero}`}>
      <div className={styles.heroIdentity}>
        <EveImage
          alt={`${planetType} planet portrait`}
          className={styles.planetHeroPortrait}
          fallback="PI"
          src={typeIconUrl(planet.typeId, 128)}
        />
        <div className={styles.heroTitle}>
          <p className={styles.eyebrow}>Planetary colony</p>
          <h2>{planet.title}</h2>
          <p>{planetType} · {field(planet, "Solar system")}</p>
        </div>
      </div>
      <div className={styles.colonyOwner}>
        <EveImage
          alt={`${characterName} character portrait`}
          className={styles.heroCharacterPortrait}
          fallback={characterName.slice(0, 1)}
          src={characterPortraitUrl(characterId)}
        />
        <span><small>Character</small><strong>{characterName}</strong></span>
      </div>
      <dl className={styles.planetSummary}>
        <div><dt>Structures</dt><dd>{field(planet, "Pins")}</dd></div>
        <div><dt>Upgrade level</dt><dd>{field(planet, "Upgrade level")}</dd></div>
        <div><dt>Last updated</dt><dd>{formatDate(field(planet, "Last update"))}</dd></div>
      </dl>
    </section>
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
  const layoutUnavailable = selectedEntry?.panel?.warnings.some((warning) =>
    warning.startsWith(`Planet ${routePlanetId} layout:`),
  ) ?? false;
  const pinNames = new Map<string, string>();
  for (const record of selectedPlanetRecords) {
    if (record.kind === "pin" && record.recordId) {
      pinNames.set(record.recordId, record.title);
    }
  }

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Live ESI data · Read-only</p>
        <h1 className={styles.pageTitle}>Planetary industry</h1>
        <p className={styles.pageDescription}>
          Choose a character, then open a planet to view its ESI-reported structures, stored items, and routes. No inferred colony map or production forecast.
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
            <div className={styles.characterHeading}>
              <EveImage
                alt={`${selectedEntry.profile?.characterName ?? selectedEntry.session.characterName} character portrait`}
                className={styles.characterPortrait}
                fallback={(selectedEntry.profile?.characterName ?? selectedEntry.session.characterName).slice(0, 1)}
                src={characterPortraitUrl(selectedEntry.session.characterId)}
              />
              <div>
                <small>Character colonies</small>
                <h2>{selectedEntry.profile?.characterName ?? selectedEntry.session.characterName}</h2>
              </div>
            </div>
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
          {selectedPlanet && (
            <PlanetHero
              characterId={selectedEntry.session.characterId}
              characterName={selectedEntry.profile?.characterName ?? selectedEntry.session.characterName}
              planet={selectedPlanet}
            />
          )}
          {selectedPlanet && (
            <>
              <PinSection
                records={orderColonyStructures(
                  selectedPlanetRecords.filter((record) => record.kind === "pin"),
                )}
                unavailable={layoutUnavailable}
              />
              <SectionRecords
                title="Links"
                pinNames={pinNames}
                records={selectedPlanetRecords.filter((record) => record.kind === "link")}
                unavailable={layoutUnavailable}
              />
              <SectionRecords
                title="Routes"
                pinNames={pinNames}
                records={selectedPlanetRecords.filter((record) => record.kind === "route")}
                unavailable={layoutUnavailable}
              />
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
