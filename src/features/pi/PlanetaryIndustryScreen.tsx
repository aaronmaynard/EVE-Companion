import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { CharacterDetailRecord } from "../../data/ports/repositories";
import {
  assessPiFactoryReadiness,
  calculatePiStorageUsage,
  estimatePiExtractorProgress,
  isPiSnapshotFresh,
  type PiSchematicMaterial,
} from "../../domain/piReadings";
import { requiresImmediatePiAction } from "../../domain/piNotifications";
import { useAppServices } from "../../app/services";
import { useLiveCharacterPanels, type LiveCharacterPanelEntry } from "../characters/useLiveCharacterPanels";
import { toPiNotificationCharacters } from "./notificationSnapshots";
import { orderColonyStructures } from "./orderColonyStructures";
import { EveImage } from "../../ui/EveImage";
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

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function titleCase(value: string): string {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function ImmediateActionIcon() {
  return (
    <svg
      aria-label="Immediate action required"
      className={styles.immediateActionIcon}
      role="img"
      viewBox="0 0 20 20"
    >
      <circle cx="10" cy="10" fill="#d83c48" r="9" />
      <path d="M10 5.2v5.3" fill="none" stroke="#fff" strokeLinecap="round" strokeWidth="2" />
      <circle cx="10" cy="14.1" fill="#fff" r="1" />
    </svg>
  );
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
      <details>
        <summary className={styles.collapsibleSummary}>
          <span className={styles.collapsibleHeading}>
            <strong>{title}</strong>
            <span>{records.length}</span>
          </span>
        </summary>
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
      </details>
    </section>
  );
}

function formatQuantity(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function formatDuration(milliseconds: number): string {
  const totalMinutes = Math.ceil(Math.max(0, milliseconds) / 60_000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  return `${hours}h ${minutes}m`;
}

function MaterialList({
  items,
  emptyMessage,
}: {
  readonly items: readonly { readonly typeId: number; readonly name: string; readonly detail: string }[];
  readonly emptyMessage: string;
}) {
  return items.length > 0 ? (
    <ul className={styles.materialList}>
      {items.map(({ typeId, name, detail }) => (
        <li className={styles.materialItem} key={`${typeId}-${name}`}>
          <EveImage
            alt={`${name} icon`}
            className={styles.materialIcon}
            fallback={name.slice(0, 1)}
            fallbackClassName={styles.imageFallback}
            src={typeIconUrl(typeId, 64)}
          />
          <span>
            <strong>{name}</strong>
            <small>{detail}</small>
          </span>
        </li>
      ))}
    </ul>
  ) : (
    <p className={styles.empty}>{emptyMessage}</p>
  );
}

function PinCard({
  record,
  now,
  snapshotFresh,
}: {
  readonly record: CharacterDetailRecord;
  readonly now: Date;
  readonly snapshotFresh: boolean;
}) {
  const reading = record.piPin;
  const summaryLabels = new Set([
    "Extractor head radius",
    "Extractor heads",
  ]);
  if (reading?.contents === undefined) summaryLabels.add("Contents");
  const summary = record.entries.filter(({ label }) => summaryLabels.has(label));
  const identifiers = record.entries.filter(({ label }) =>
    ["Pin ID", "Type ID", "Latitude", "Longitude"].includes(label),
  );
  const isStorage = /launchpad|storage facility/i.test(record.title);
  const isExtractor = /extractor control unit/i.test(record.title);
  const isFactory = /industry facility/i.test(record.title);
  const storageUsage = isStorage
    ? calculatePiStorageUsage(reading?.contents ?? null, reading?.capacityM3)
    : null;
  const extractorProgram = reading?.extractorProgram;
  const extractorProgress = isExtractor && extractorProgram
    ? estimatePiExtractorProgress(
      extractorProgram.installedAt,
      extractorProgram.expiresAt,
      now,
    )
    : null;
  const readiness = isFactory && snapshotFresh
    ? assessPiFactoryReadiness(reading?.contents ?? null, reading?.schematic)
    : null;
  const storedItems = reading?.contents?.map(({ typeId, name, quantity }) => ({
    typeId,
    name,
    detail: `${formatQuantity(quantity)} units`,
  }));
  const schematicItems = (
    items: readonly PiSchematicMaterial[],
  ) => items.map(({ typeId, name, quantity }) => ({
    typeId,
    name,
    detail: `${formatQuantity(quantity)} / cycle`,
  }));
  return (
    <article className={styles.pinCard}>
      <header className={styles.pinHeader}>
        <EveImage
          alt={`${record.title} type icon`}
          className={styles.structureIcon}
          fallback={record.title.slice(0, 1)}
          fallbackClassName={styles.imageFallback}
          src={typeIconUrl(record.typeId, 64)}
        />
        <div>
          <h3>{record.title}</h3>
          <p>Pin {record.recordId ?? "ID not reported"}</p>
        </div>
      </header>
      {isStorage && (
        <div className={styles.pinReadings}>
          <div className={styles.readingBlock}>
            <h4>Storage</h4>
            {storageUsage ? (
              <>
                <progress
                  aria-label={`${record.title} storage usage`}
                  className={styles.storageProgress}
                  max={100}
                  value={Math.min(100, Math.max(0, storageUsage.percentage))}
                />
                <small>
                  {formatQuantity(storageUsage.usedM3)} / {formatQuantity(storageUsage.capacityM3)} m3
                  {" - "}
                  {formatQuantity(storageUsage.percentage)}% observed
                </small>
                {storageUsage.percentage > 100 && (
                  <p className={styles.statusWarning}>Observed contents exceed the type capacity.</p>
                )}
              </>
            ) : (
              <p className={styles.empty}>
                Storage usage unavailable because ESI contents, type volumes, or capacity were not reported.
              </p>
            )}
          </div>
          <div className={styles.readingBlock}>
            <h4>Stored items</h4>
            <MaterialList
              items={storedItems ?? []}
              emptyMessage={reading?.contents === null || !reading
                ? "Stored items were not reported by ESI."
                : "None"}
            />
          </div>
        </div>
      )}
      {!isStorage && reading?.contents !== null && reading?.contents !== undefined && (
        <div className={styles.readingBlock}>
          <h4>Stored items</h4>
          <MaterialList
            items={storedItems ?? []}
            emptyMessage="None"
          />
        </div>
      )}
      {isExtractor && (
        <div className={styles.readingBlock}>
          <h4>Extractor program</h4>
          {extractorProgram?.product ? (
            <MaterialList
              items={[{
                typeId: extractorProgram.product.typeId,
                name: extractorProgram.product.name,
                detail: extractorProgram.quantityPerCycle === undefined
                  ? "Extracting"
                  : `${formatQuantity(extractorProgram.quantityPerCycle)} per cycle`,
              }]}
              emptyMessage="No extractor output reported."
            />
          ) : (
            <p className={styles.statusWarning}>
              Extractor program details were not reported in this ESI snapshot.
            </p>
          )}
          {extractorProgress ? (
            <>
              <p className={extractorProgress.remainingMs === 0
                ? styles.statusWarning
                : styles.statusText}>
                {extractorProgress.remainingMs === 0
                  ? "Program expiry time has passed in the ESI snapshot"
                  : `${formatDuration(extractorProgress.remainingMs)} remaining`}
              </p>
              <progress
                aria-label="Estimated extractor program completion"
                className={styles.extractorProgress}
                max={100}
                value={extractorProgress.completedPercentage}
              />
              <small>Whole program duration from ESI install and expiry times; not cycle progress.</small>
            </>
          ) : extractorProgram && (
            <p className={styles.empty}>Program timing is unavailable from the ESI snapshot.</p>
          )}
        </div>
      )}
      {isFactory && (
        <div className={styles.readingBlock}>
          <h4>Production</h4>
          {reading?.schematic ? (
            <>
              <p className={styles.schematicName}>{reading.schematic.name}</p>
              <span className={styles.materialLabel}>Configured output</span>
              <MaterialList
                items={schematicItems(reading.schematic.outputs)}
                emptyMessage="No output materials are listed in the SDE schematic."
              />
              <span className={styles.materialLabel}>Inputs per cycle</span>
              <MaterialList
                items={schematicItems(reading.schematic.inputs)}
                emptyMessage="No input materials are listed in the SDE schematic."
              />
              {snapshotFresh && readiness && readiness.missingInputs.length > 0 ? (
                <p className={styles.statusWarning}>
                  Likely waiting for resources. Required inputs missing from this ESI snapshot:
                  {" "}
                  {readiness.missingInputs.map(({ name }) => name).join(", ")}.
                </p>
              ) : snapshotFresh && readiness ? (
                <p className={styles.statusText}>
                  Inputs are present in the ESI snapshot; actual operating status is not reported.
                </p>
              ) : (
                <p className={styles.empty}>
                  Resource status is unknown because this snapshot is stale or contents were not reported.
                </p>
              )}
              <small>Configured recipe output; ESI does not report whether the facility is producing.</small>
            </>
          ) : (
            <p className={styles.empty}>
              Configured production details are unavailable from the ESI schematic and SDE recipe data.
            </p>
          )}
        </div>
      )}
      {summary.length > 0 ? (
        <dl className={styles.pinSummary}>
          {summary.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : !isStorage && !isExtractor && !isFactory && reading?.contents === null ? (
        <p className={styles.empty}>ESI did not report stored contents for this pin.</p>
      ) : !isStorage && !isExtractor && !isFactory && !reading ? (
        <p className={styles.empty}>ESI returned no stored contents or operating details for this pin.</p>
      ) : null}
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
  now,
  snapshotFresh,
}: {
  readonly records: readonly CharacterDetailRecord[];
  readonly unavailable: boolean;
  readonly now: Date;
  readonly snapshotFresh: boolean;
}) {
  return (
    <section className={styles.window}>
      <h2>Colony structures <span>{records.length}</span></h2>
      {records.length > 0 ? (
        <div className={styles.pinList}>
          {records.map((record, index) => (
            <PinCard
              key={`${record.recordId ?? record.title}-${index}`}
              now={now}
              record={record}
              snapshotFresh={snapshotFresh}
            />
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
  requiresImmediateAction,
}: {
  readonly characterId: string;
  readonly record: CharacterDetailRecord;
  readonly requiresImmediateAction: boolean;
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
        fallbackClassName={styles.imageFallback}
        src={typeIconUrl(record.typeId, 64)}
      />
      <span className={styles.planetInfo}>
        <strong className={styles.planetName}>
          <span>{record.title}</span>
          {requiresImmediateAction && <ImmediateActionIcon />}
        </strong>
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
        fallbackClassName={styles.imageFallback}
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
  requiresImmediateAction,
}: {
  readonly planet: CharacterDetailRecord;
  readonly characterId: string;
  readonly characterName: string;
  readonly requiresImmediateAction: boolean;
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
          fallbackClassName={styles.imageFallback}
          src={typeIconUrl(planet.typeId, 128)}
        />
        <div className={styles.heroTitle}>
          <p className={styles.eyebrow}>Planetary colony</p>
          <h2 className={styles.planetName}>
            <span>{planet.title}</span>
            {requiresImmediateAction && <ImmediateActionIcon />}
          </h2>
          <p>{planetType} · {field(planet, "Solar system")}</p>
        </div>
      </div>
      <div className={styles.colonyOwner}>
        <EveImage
          alt={`${characterName} character portrait`}
          className={styles.heroCharacterPortrait}
          fallback={characterName.slice(0, 1)}
          fallbackClassName={styles.imageFallback}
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
  const { clock } = useAppServices();
  const [now, setNow] = useState(() => clock.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(clock.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [clock]);
  const state = useLiveCharacterPanels("pi");
  const navigate = useNavigate();
  const { characterId: routeCharacterId, planetId: routePlanetId } = useParams();
  const entries = state.status === "ready" ? state.entries : [];
  const selectedEntry = entries.find((entry) => entry.session.characterId === routeCharacterId);
  const notificationCharacter = selectedEntry
    ? toPiNotificationCharacters([selectedEntry])[0]
    : undefined;
  const immediatePlanetIds = new Set(
    notificationCharacter?.planets
      .filter((planet) => requiresImmediatePiAction(planet, now))
      .map(({ id }) => id) ?? [],
  );
  const allRecords = selectedEntry?.panel?.records ?? [];
  const planets = allRecords.filter((record) => record.kind === "planet");
  const selectedPlanetRecords = routePlanetId
    ? allRecords.filter((record) => record.groupId === routePlanetId)
    : [];
  const selectedPlanet = planets.find((record) => record.groupId === routePlanetId);
  const snapshotLastUpdate = selectedPlanet ? field(selectedPlanet, "Last update") : "Not reported";
  const snapshotFresh = isPiSnapshotFresh(snapshotLastUpdate, now);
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
          Choose a character and planet to view the ESI snapshot, configured PI recipes, and clearly labeled storage and program estimates.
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
                fallbackClassName={styles.imageFallback}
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
                  requiresImmediateAction={immediatePlanetIds.has(record.recordId ?? record.groupId ?? record.title)}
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
              requiresImmediateAction={immediatePlanetIds.has(
                selectedPlanet.recordId ?? selectedPlanet.groupId ?? selectedPlanet.title,
              )}
            />
          )}
          {selectedPlanet && (
            <p className={styles.snapshotNotice} role="status">
              {snapshotFresh
                ? `Resource indicators use the ESI snapshot from ${formatDate(snapshotLastUpdate)}.`
                : "Resource indicators are unknown because the ESI snapshot is older than seven days or its timestamp is unavailable."}
              {" "}ESI does not report whether a PI facility is running or why it may be stalled.
            </p>
          )}
          {selectedPlanet && (
            <>
              <PinSection
                records={orderColonyStructures(
                  selectedPlanetRecords.filter((record) => record.kind === "pin"),
                )}
                unavailable={layoutUnavailable}
                now={now}
                snapshotFresh={snapshotFresh}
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
