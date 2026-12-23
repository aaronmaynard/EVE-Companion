import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { Character, PinStatus } from "../../domain/models";
import {
  aggregateInventory,
  projectColonies,
  summarizePiInventory,
  valuePiInventory,
  type PiColony,
  type PiColonyProjection,
  type PiInventorySummary,
  type PiPriceSnapshot,
} from "../../domain/pi";
import { formatIsk } from "../../domain/wallet";
import {
  simulateColony,
  type PiColonyHealth,
  type PiInventoryStack,
  type PiSimulationPin,
  type PiSimulationWarning,
  type PiStaticData,
  type PlanetaryTier,
} from "../../domain/piSimulator";
import { useAppServices } from "../../app/services";
import styles from "./PlanetaryIndustryScreen.module.css";

type TierFilter = "all" | PlanetaryTier;

interface PiData {
  readonly characters: readonly Character[];
  readonly colonies: readonly PiColony[];
  readonly staticData: PiStaticData;
  readonly priceSnapshot: PiPriceSnapshot;
}

function usePiData() {
  const { characters: characterRepo, clock, pi } = useAppServices();
  const [targetTime] = useState(() => clock.now().toISOString());
  const [data, setData] = useState<PiData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      characterRepo.listCharacters(),
      pi.listColonies(),
      pi.getStaticData(),
      pi.getPriceSnapshot(),
    ])
      .then(([characters, colonies, staticData, priceSnapshot]) => {
        if (active) {
          setData({ characters, colonies, staticData, priceSnapshot });
          setError(null);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "PI data could not be loaded.");
        }
      });
    return () => {
      active = false;
    };
  }, [characterRepo, pi]);

  const projections = useMemo(
    () => (data ? projectColonies(data.colonies, data.staticData, targetTime) : []),
    [data, targetTime],
  );
  const inventorySummary = useMemo(() => summarizePiInventory(projections), [projections]);

  return { data, error, inventorySummary, projections, targetTime };
}

function formatQuantity(quantity: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(quantity);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatAge(seconds: number): string {
  if (seconds < 60) return "Just now";
  const hours = Math.floor(seconds / 3_600);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h ago`;
}

function formatDuration(seconds: number): string {
  if (seconds <= 0) return "Expired";
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  if (hours === 0) return `${minutes}m remaining`;
  if (minutes === 0) return `${hours}h remaining`;
  return `${hours}h ${minutes}m remaining`;
}

function formatInterval(seconds: number): string {
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  if (hours === 0) return `${minutes}m cycle`;
  if (minutes === 0) return `${hours}h cycle`;
  return `${hours}h ${minutes}m cycle`;
}

function healthLabel(health: PiColonyHealth): string {
  switch (health) {
    case "critical":
      return "Critical";
    case "warning":
      return "Warning";
    case "stale":
      return "Stale";
    case "healthy":
      return "Healthy";
  }
}

function pinLabel(pin: PiSimulationPin): string {
  switch (pin.kind) {
    case "command-center":
      return "Command center";
    case "extractor":
      return "Extractor";
    case "factory":
      return "Factory";
    case "launchpad":
      return "Launchpad";
    case "storage":
      return "Storage";
  }
}

function sourceStatus(
  pin: PiSimulationPin,
  status: PinStatus | undefined,
  targetTime: string,
  starvedPinIds: ReadonlySet<string>,
): PinStatus {
  if (pin.extractor && Date.parse(pin.extractor.expiresAt) <= Date.parse(targetTime)) {
    return "expired";
  }
  if (
    pin.kind === "factory" &&
    (pin.factory?.enabled === false || starvedPinIds.has(pin.id))
  ) {
    return "paused";
  }
  return status ?? "active";
}

function totalQuantity(stacks: readonly PiInventoryStack[]): number {
  return stacks.reduce((sum, { quantity }) => sum + quantity, 0);
}

function condensedWarnings(projection: PiColonyProjection): readonly PiSimulationWarning[] {
  const warnings = projection.result.warnings.filter(({ type }) => type !== "overflow");
  const overflowTotals = new Map<string, { quantity: number; transfers: number }>();
  for (const event of projection.result.events) {
    if (event.type !== "overflow" || !event.pinId) continue;
    const total = overflowTotals.get(event.pinId) ?? { quantity: 0, transfers: 0 };
    total.quantity += event.quantity ?? 0;
    total.transfers += 1;
    overflowTotals.set(event.pinId, total);
  }
  for (const [pinId, total] of overflowTotals) {
    warnings.push({
      type: "overflow",
      pinId,
      message: `${formatQuantity(total.quantity)} units projected lost across ${total.transfers} overflow transfers.`,
    });
  }
  return warnings;
}

function warningMessage(
  warning: PiSimulationWarning,
  pins: readonly PiSimulationPin[],
): string {
  if (!warning.pinId) return warning.message;
  const pin = pins.find(({ id }) => id === warning.pinId);
  if (pin?.kind === "factory" && warning.type === "factory-starved") {
    return "Stopped because required inputs are missing.";
  }
  return pin ? warning.message.split(warning.pinId).join(pinLabel(pin)) : warning.message;
}

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={styles.metric}>
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

function HealthBadge({ health }: { health: PiColonyHealth }) {
  return (
    <span className={`${styles.healthBadge} ${styles[`health${health}`]}`}>
      {healthLabel(health)}
    </span>
  );
}

function PriceNote({ snapshot }: { snapshot: PiPriceSnapshot }) {
  return (
    <p className={styles.priceNote}>
      Value uses <strong>{snapshot.name}</strong> ({snapshot.basis}), captured {formatDate(snapshot.capturedAt)}.
      These synthetic demo prices are not live market quotes.
    </p>
  );
}

function InventoryTable({
  inventory,
  staticData,
  priceSnapshot,
  emptyMessage = "No stored resources.",
}: {
  inventory: readonly PiInventoryStack[];
  staticData: PiStaticData;
  priceSnapshot: PiPriceSnapshot;
  emptyMessage?: string;
}) {
  const commodityById = new Map(staticData.commodities.map((item) => [item.typeId, item]));
  if (!inventory.length) {
    return <p className={styles.emptyState}>{emptyMessage}</p>;
  }

  return (
    <div className={styles.tableScroller}>
      <table className={styles.inventoryTable}>
        <thead>
          <tr>
            <th scope="col">Resource</th>
            <th scope="col">Tier</th>
            <th className={styles.numericCell} scope="col">Quantity</th>
            <th className={styles.numericCell} scope="col">Demo value</th>
          </tr>
        </thead>
        <tbody>
          {inventory.map(({ typeId, quantity }) => {
            const commodity = commodityById.get(typeId);
            const valuation = valuePiInventory([{ typeId, quantity }], priceSnapshot);
            return (
              <tr key={typeId}>
                <th scope="row">{commodity?.name ?? `Unknown resource ${typeId}`}</th>
                <td>{commodity?.tier ?? "Unknown"}</td>
                <td className={styles.numericCell}>{formatQuantity(quantity)}</td>
                <td className={styles.numericCell}>
                  {valuation.missingTypeIds.length
                    ? "Not priced"
                    : formatIsk(valuation.partialValueHundredths)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DataNotice() {
  return (
    <p className={styles.demoNotice}>
      Synthetic demo data · simulated quantities and prices are not live EVE data. This companion is read-only.
    </p>
  );
}

function WarningList({
  projections,
}: {
  projections: readonly PiColonyProjection[];
}) {
  const warnings = projections.flatMap((projection) =>
    condensedWarnings(projection).map((warning, index) => {
      const pin = projection.colony.snapshot.pins.find(({ id }) => id === warning.pinId);
      return {
        id: `${projection.colony.id}-${warning.type}-${warning.pinId ?? ""}-${index}`,
        location: `${projection.colony.planet.name} · ${pin ? pinLabel(pin) : "Colony"}`,
        message: warningMessage(warning, projection.colony.snapshot.pins),
      };
    }),
  );
  if (!warnings.length) return null;

  return (
    <section aria-labelledby="pi-alerts-title" className={styles.panel}>
      <h2 className={styles.sectionTitle} id="pi-alerts-title">Colony alerts</h2>
      <ul className={styles.warningList}>
        {warnings.slice(0, 8).map((warning) => (
          <li key={warning.id}>
            <strong>{warning.location}</strong>
            <span>{warning.message}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProjectionHealth({
  projections,
}: {
  projections: readonly PiColonyProjection[];
}): PiColonyHealth {
  const priorities: readonly PiColonyHealth[] = ["critical", "warning", "stale", "healthy"];
  return priorities.find((health) => projections.some(({ result }) => result.health === health)) ?? "healthy";
}

function PiOverview({
  characters,
  inventorySummary,
  priceSnapshot,
  projections,
  staticData,
  targetTime,
}: {
  characters: readonly Character[];
  inventorySummary: PiInventorySummary;
  priceSnapshot: PiPriceSnapshot;
  projections: readonly PiColonyProjection[];
  staticData: PiStaticData;
  targetTime: string;
}) {
  const navigate = useNavigate();
  const [characterId, setCharacterId] = useState("all");
  const [tier, setTier] = useState<TierFilter>("all");
  const visibleProjections = projections.filter(
    ({ colony }) => characterId === "all" || colony.characterId === characterId,
  );
  const visibleCharacters = characters.filter(
    (character) => characterId === "all" || character.id === characterId,
  );
  const visibleSummary = summarizePiInventory(visibleProjections);
  const visibleInventory = visibleSummary.global.filter((stack) => {
    const commodity = staticData.commodities.find(({ typeId }) => typeId === stack.typeId);
    return tier === "all" || commodity?.tier === tier;
  });
  const visibleDailyOutput = aggregateInventory(
    visibleProjections.flatMap(({ result }) => result.dailyNetOutput),
  ).filter((stack) => {
    const commodity = staticData.commodities.find(({ typeId }) => typeId === stack.typeId);
    return tier === "all" || commodity?.tier === tier;
  });
  const value = valuePiInventory(visibleInventory, priceSnapshot);
  const missingNames = value.missingTypeIds
    .map((typeId) => staticData.commodities.find((item) => item.typeId === typeId)?.name)
    .filter((name): name is string => name !== undefined);
  const totalUnits = totalQuantity(visibleInventory);
  const health = ProjectionHealth({ projections: visibleProjections });

  function handleCharacterChange(nextId: string) {
    setCharacterId(nextId);
    if (nextId !== "all") navigate(`/industry/pi/${nextId}`);
  }

  return (
    <section className={styles.page}>
      <Link className={styles.backLink} to="/industry">Industry</Link>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Extraction · demo forecast</p>
        <h1 className={styles.pageTitle}>Planetary industry</h1>
        <p className={styles.pageDescription}>
          Stored resources and simulated net output across characters and colonies. Snapshot ages are shown from{" "}
          {formatDate(targetTime)}.
        </p>
      </header>
      <DataNotice />
      <div className={styles.filters}>
        <label>
          Character
          <select
            aria-label="Character"
            onChange={(event) => handleCharacterChange(event.currentTarget.value)}
            value={characterId}
          >
            <option value="all">All characters</option>
            {characters.map((character) => (
              <option key={character.id} value={character.id}>{character.name}</option>
            ))}
          </select>
        </label>
        <label>
          Tier
          <select
            aria-label="Planetary product tier"
            onChange={(event) => setTier(event.currentTarget.value as TierFilter)}
            value={tier}
          >
            <option value="all">All tiers</option>
            {(["P0", "P1", "P2", "P3", "P4"] as const).map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
        </label>
      </div>
      <section aria-label="Planetary industry portfolio summary" className={styles.metrics}>
        <Metric label="Colonies" value={formatQuantity(visibleProjections.length)} />
        <Metric label="Stored units" value={formatQuantity(totalUnits)} />
        <Metric label="Partial demo value" value={formatIsk(value.partialValueHundredths)} note={missingNames.length ? `${missingNames.length} unpriced resource types` : "All resources priced in demo snapshot"} />
        <Metric label="Overall health" value={healthLabel(health)} />
      </section>
      <section aria-labelledby="stored-resources-title" className={styles.panel}>
        <h2 className={styles.sectionTitle} id="stored-resources-title">Stored resources</h2>
        <PriceNote snapshot={priceSnapshot} />
        <InventoryTable
          inventory={visibleInventory}
          priceSnapshot={priceSnapshot}
          staticData={staticData}
        />
      </section>
      <section aria-labelledby="daily-output-title" className={styles.panel}>
        <h2 className={styles.sectionTitle} id="daily-output-title">Net output · next 24 hours</h2>
        <p className={styles.mutedCopy}>
          Forecast production minus factory consumption, based on the last colony snapshots.
        </p>
        <InventoryTable
          emptyMessage="No simulated net output for this selection."
          inventory={visibleDailyOutput}
          priceSnapshot={priceSnapshot}
          staticData={staticData}
        />
      </section>
      <section aria-labelledby="character-colonies-title" className={styles.panel}>
        <h2 className={styles.sectionTitle} id="character-colonies-title">Characters and colonies</h2>
        <div className={styles.characterGrid}>
          {visibleCharacters.map((character) => {
            const characterColonies = visibleProjections.filter(
              ({ colony }) => colony.characterId === character.id,
            );
            const characterInventory = visibleSummary.byCharacter.get(character.id) ?? [];
            const characterValue = valuePiInventory(characterInventory, priceSnapshot);
            return (
              <article className={styles.characterCard} key={character.id}>
                <Link className={styles.cardLink} to={`/industry/pi/${character.id}`}>
                  <strong>{character.name}</strong>
                  <span>{characterColonies.length} colonies</span>
                </Link>
                <p>{formatQuantity(totalQuantity(characterInventory))} stored units</p>
                <p>{formatIsk(characterValue.partialValueHundredths)} partial demo value</p>
                {characterColonies.map(({ colony, result }) => (
                  <Link
                    className={styles.colonyLink}
                    key={colony.id}
                    to={`/industry/pi/${character.id}/${colony.planet.id}`}
                  >
                    {colony.planet.name} · updated {formatAge(result.snapshotAgeSeconds)}
                    <HealthBadge health={result.health} />
                  </Link>
                ))}
              </article>
            );
          })}
        </div>
      </section>
      <WarningList projections={visibleProjections} />
      <p className={styles.reconciliationNote}>
        Portfolio totals equal the sum of character totals; each character total equals the sum of their colonies.
        {inventorySummary.global.length > 0 && " Inventory is counted once at its current pin."}
      </p>
    </section>
  );
}

function PinStatusBadge({ status }: { status: PinStatus }) {
  return <span className={`${styles.pinStatus} ${styles[`pin${status}`]}`}>{status}</span>;
}

function PiCharacter({
  character,
  inventorySummary,
  priceSnapshot,
  projections,
  staticData,
  targetTime,
}: {
  character: Character;
  inventorySummary: PiInventorySummary;
  priceSnapshot: PiPriceSnapshot;
  projections: readonly PiColonyProjection[];
  staticData: PiStaticData;
  targetTime: string;
}) {
  const characterProjections = projections.filter(
    ({ colony }) => colony.characterId === character.id,
  );
  const inventory = inventorySummary.byCharacter.get(character.id) ?? [];
  const dailyOutput = aggregateInventory(
    characterProjections.flatMap(({ result }) => result.dailyNetOutput),
  );
  const value = valuePiInventory(inventory, priceSnapshot);

  return (
    <section className={styles.page}>
      <Link className={styles.backLink} to="/industry/pi">All planetary industry</Link>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Character PI · demo data</p>
        <h1 className={styles.pageTitle}>{character.name}</h1>
        <p className={styles.pageDescription}>
          {characterProjections.length} colonies · snapshot age is measured from each colony's last update.
        </p>
      </header>
      <DataNotice />
      <section aria-label="Character planetary industry summary" className={styles.metrics}>
        <Metric label="Colonies" value={formatQuantity(characterProjections.length)} />
        <Metric label="Stored units" value={formatQuantity(totalQuantity(inventory))} />
        <Metric label="Partial demo value" value={formatIsk(value.partialValueHundredths)} note={value.missingTypeIds.length ? `${value.missingTypeIds.length} unpriced resource types` : undefined} />
        <Metric
          label="Overall health"
          value={healthLabel(ProjectionHealth({ projections: characterProjections }))}
        />
      </section>
      <section aria-labelledby="character-inventory-title" className={styles.panel}>
        <h2 className={styles.sectionTitle} id="character-inventory-title">Character inventory</h2>
        <PriceNote snapshot={priceSnapshot} />
        <InventoryTable inventory={inventory} priceSnapshot={priceSnapshot} staticData={staticData} />
      </section>
      <section aria-labelledby="character-output-title" className={styles.panel}>
        <h2 className={styles.sectionTitle} id="character-output-title">Net output · next 24 hours</h2>
        <InventoryTable
          emptyMessage="No simulated net output for this character."
          inventory={dailyOutput}
          priceSnapshot={priceSnapshot}
          staticData={staticData}
        />
      </section>
      <section aria-labelledby="character-colonies-list-title" className={styles.panel}>
        <h2 className={styles.sectionTitle} id="character-colonies-list-title">Colonies</h2>
        {!characterProjections.length ? (
          <p className={styles.emptyState}>No demo colonies are assigned to this character.</p>
        ) : (
          <div className={styles.colonyGrid}>
            {characterProjections.map(({ colony, result }) => {
              const colonyInventory = inventorySummary.byColony.get(colony.id) ?? [];
              const starvedPinIds = new Set(
                result.warnings
                  .filter(({ type }) => type === "factory-starved")
                  .map(({ pinId }) => pinId ?? ""),
              );
              const extractor = result.state.pins.find(({ extractor }) => extractor);
              return (
                <article className={styles.colonyCard} key={colony.id}>
                  <div className={styles.cardHeading}>
                    <div>
                      <p className={styles.eyebrow}>{colony.planet.type} · {colony.planet.solarSystem}</p>
                      <h3>{colony.planet.name}</h3>
                    </div>
                    <HealthBadge health={result.health} />
                  </div>
                  <p className={styles.mutedCopy}>
                    Updated {formatAge(result.snapshotAgeSeconds)} · {colony.snapshot.pins.length} pins ·{" "}
                    {formatQuantity(totalQuantity(colonyInventory))} units
                  </p>
                  <ul aria-label={`${colony.planet.name} pin statuses`} className={styles.pinStatusList}>
                    {result.state.pins.map((pin) => (
                      <li className={styles.pinStatusItem} key={pin.id}>
                        {pinLabel(pin)} <PinStatusBadge
                          status={sourceStatus(
                            pin,
                            colony.pinStatuses[pin.id],
                            targetTime,
                            starvedPinIds,
                          )}
                        />
                      </li>
                    ))}
                  </ul>
                  {extractor?.extractor && (
                    <p className={styles.timer}>
                      Extractor {formatDuration(
                        Math.floor((Date.parse(extractor.extractor.expiresAt) - Date.parse(targetTime)) / 1_000),
                      )}
                    </p>
                  )}
                  <Link
                    className={styles.cardAction}
                    to={`/industry/pi/${character.id}/${colony.planet.id}`}
                  >
                    Open colony details
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}

function pinInventoryVolume(
  pin: PiSimulationPin,
  staticData: PiStaticData,
): number {
  const commodityById = new Map(staticData.commodities.map((item) => [item.typeId, item]));
  return pin.inventory.reduce(
    (volume, stack) => volume + (commodityById.get(stack.typeId)?.volumeM3 ?? 0) * stack.quantity,
    0,
  );
}

function PiPlanet({
  colony,
  priceSnapshot,
  staticData,
  targetTime,
}: {
  colony: PiColony;
  priceSnapshot: PiPriceSnapshot;
  staticData: PiStaticData;
  targetTime: string;
}) {
  const [forecastDay, setForecastDay] = useState(0);
  const forecastTime = useMemo(
    () => new Date(Date.parse(targetTime) + forecastDay * 86_400_000).toISOString(),
    [forecastDay, targetTime],
  );
  const result = useMemo(
    () => simulateColony(colony.snapshot, staticData, forecastTime),
    [colony.snapshot, forecastTime, staticData],
  );
  const displayedWarnings = condensedWarnings({ colony, result });
  const currentResult = useMemo(
    () => simulateColony(colony.snapshot, staticData, targetTime),
    [colony.snapshot, staticData, targetTime],
  );
  const inventory = aggregateInventory(result.state.pins.flatMap((pin) => pin.inventory));
  const currentInventory = aggregateInventory(
    currentResult.state.pins.flatMap((pin) => pin.inventory),
  );
  const inventoryByType = new Map(inventory.map(({ typeId, quantity }) => [typeId, quantity]));
  const currentByType = new Map(
    currentInventory.map(({ typeId, quantity }) => [typeId, quantity]),
  );
  const forecastDelta = aggregateInventory(
    [...new Set([...inventoryByType.keys(), ...currentByType.keys()])].map((typeId) => ({
      typeId,
      quantity: (inventoryByType.get(typeId) ?? 0) - (currentByType.get(typeId) ?? 0),
    })),
  );
  const starvedPinIds = new Set(
    result.warnings
      .filter(({ type }) => type === "factory-starved")
      .map(({ pinId }) => pinId ?? ""),
  );
  const commodityById = new Map(staticData.commodities.map((item) => [item.typeId, item]));
  const schematicById = new Map(staticData.schematics.map((item) => [item.schematicId, item]));

  return (
    <section className={styles.page}>
      <Link className={styles.backLink} to={`/industry/pi/${colony.characterId}`}>
        Back to character colonies
      </Link>
      <header className={styles.header}>
        <p className={styles.eyebrow}>{colony.planet.type} planet · {colony.planet.solarSystem}</p>
        <h1 className={styles.pageTitle}>{colony.planet.name}</h1>
        <p className={styles.pageDescription}>
          Snapshot captured {formatDate(colony.snapshot.capturedAt)} ·{" "}
          {formatAge(result.snapshotAgeSeconds)} old at the selected forecast time.
        </p>
      </header>
      <DataNotice />
      <section aria-label="Colony health and snapshot" className={styles.metrics}>
        <Metric label="Colony health" value={healthLabel(result.health)} />
        <Metric label="Snapshot age" value={formatAge(result.snapshotAgeSeconds)} />
        <Metric label="Stored units" value={formatQuantity(totalQuantity(inventory))} />
        <Metric label="Forecast time" value={formatDate(forecastTime)} />
      </section>
      <section aria-label="Colony forecast" className={styles.panel}>
        <div className={styles.sectionHeading}>
          <h2 className={styles.sectionTitle}>Forecast</h2>
          <output htmlFor="forecast-day">{forecastDay} days</output>
        </div>
        <label className={styles.rangeLabel} htmlFor="forecast-day">
          Select a point up to 7 days after now
        </label>
        <input
          aria-label="Forecast day"
          className={styles.forecastRange}
          id="forecast-day"
          max={7}
          min={0}
          onChange={(event) => setForecastDay(Number(event.currentTarget.value))}
          step={1}
          type="range"
          value={forecastDay}
        />
        <p className={styles.mutedCopy}>
          Simulated estimate from the {formatDate(colony.snapshot.capturedAt)} snapshot. Extractor output follows
          the ESI docs formula; this is a projection, not live EVE data.
        </p>
        {displayedWarnings.length > 0 && (
          <ul className={styles.warningList}>
            {displayedWarnings.map((warning, index) => {
              const pin = result.state.pins.find(({ id }) => id === warning.pinId);
              return (
                <li key={`${warning.type}-${warning.pinId ?? index}`}>
                  <strong>{pin ? pinLabel(pin) : "Colony"}</strong>
                  <span>{warningMessage(warning, result.state.pins)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section aria-labelledby="planet-inventory-title" className={styles.panel}>
        <h2 className={styles.sectionTitle} id="planet-inventory-title">Colony inventory</h2>
        <PriceNote snapshot={priceSnapshot} />
        <InventoryTable inventory={inventory} priceSnapshot={priceSnapshot} staticData={staticData} />
      </section>
      <section aria-labelledby="forecast-delta-title" className={styles.panel}>
        <h2 className={styles.sectionTitle} id="forecast-delta-title">Forecast change from now</h2>
        <p className={styles.mutedCopy}>
          Negative quantities are projected depletion; positive quantities are projected gains.
        </p>
        <InventoryTable
          emptyMessage="No inventory change at this forecast point."
          inventory={forecastDelta}
          priceSnapshot={priceSnapshot}
          staticData={staticData}
        />
      </section>
      <section aria-labelledby="planet-pin-layout-title" className={styles.panel}>
        <h2 className={styles.sectionTitle} id="planet-pin-layout-title">Facilities and storage</h2>
        <div className={styles.pinGrid}>
          {result.state.pins.map((pin) => {
            const status = sourceStatus(
              pin,
              colony.pinStatuses[pin.id],
              forecastTime,
              starvedPinIds,
            );
            const volume = pinInventoryVolume(pin, staticData);
            const fill = pin.capacityM3 === null ? null : Math.min(100, (volume / pin.capacityM3) * 100);
            const inventoryValueResult = valuePiInventory(pin.inventory, priceSnapshot);
            const factorySchematic = pin.factory
              ? schematicById.get(pin.factory.schematicId)
              : undefined;
            return (
              <article className={styles.pinCard} key={pin.id}>
                <div className={styles.cardHeading}>
                  <div>
                    <p className={styles.eyebrow}>{pinLabel(pin)}</p>
                    <h3>{pinLabel(pin)}</h3>
                  </div>
                  <PinStatusBadge status={status} />
                </div>
                {pin.extractor && (
                  <dl className={styles.detailList}>
                    <div><dt>Product</dt><dd>{commodityById.get(pin.extractor.typeId)?.name ?? "Unknown"}</dd></div>
                    <div><dt>Cycle</dt><dd>{formatInterval(pin.extractor.cycleTimeSeconds)}</dd></div>
                    <div>
                      <dt>Program expiry</dt>
                      <dd>{formatDuration(Math.floor((Date.parse(pin.extractor.expiresAt) - Date.parse(forecastTime)) / 1_000))}</dd>
                    </div>
                  </dl>
                )}
                {pin.factory && (
                  <dl className={styles.detailList}>
                    <div><dt>Schematic</dt><dd>{factorySchematic?.name ?? "Unknown schematic"}</dd></div>
                    <div><dt>Factory state</dt><dd>{pin.factory.enabled ? (pin.factory.cycleEndsAt ? "In cycle" : "Waiting for inputs") : "Paused"}</dd></div>
                    {pin.factory.cycleEndsAt && (
                      <div>
                        <dt>Cycle completes</dt>
                        <dd>{formatDuration(Math.floor((Date.parse(pin.factory.cycleEndsAt) - Date.parse(forecastTime)) / 1_000))}</dd>
                      </div>
                    )}
                  </dl>
                )}
                {pin.capacityM3 !== null && (
                  <div className={styles.capacity}>
                    <div className={styles.capacityHeading}>
                      <span>{pin.kind === "launchpad" ? "Launchpad capacity" : "Storage capacity"}</span>
                      <span>{Math.floor(fill ?? 0)}% · {formatQuantity(volume)} / {formatQuantity(pin.capacityM3)} m³</span>
                    </div>
                    <progress
                      aria-label={`${pinLabel(pin)} capacity`}
                      className={styles.capacityTrack}
                      max={100}
                      value={Math.floor(fill ?? 0)}
                    />
                    {pin.kind === "launchpad" && (fill ?? 0) >= 80 && (
                      <p className={styles.launchPrompt}>
                        Launch manually to the customs office when ready. This app will not launch items.
                      </p>
                    )}
                  </div>
                )}
                <p className={styles.pinValue}>
                  {formatQuantity(totalQuantity(pin.inventory))} units ·{" "}
                  {inventoryValueResult.missingTypeIds.length
                    ? "some resources are not priced"
                    : `${formatIsk(inventoryValueResult.partialValueHundredths)} demo value`}
                </p>
                <InventoryTable
                  inventory={pin.inventory}
                  priceSnapshot={priceSnapshot}
                  staticData={staticData}
                />
              </article>
            );
          })}
        </div>
      </section>
      <section aria-labelledby="planet-daily-output-title" className={styles.panel}>
        <h2 className={styles.sectionTitle} id="planet-daily-output-title">Net output after selected forecast</h2>
        <InventoryTable
          emptyMessage="No simulated net output at this forecast point."
          inventory={result.dailyNetOutput}
          priceSnapshot={priceSnapshot}
          staticData={staticData}
        />
      </section>
    </section>
  );
}

export function PlanetaryIndustryScreen() {
  const { characterId, planetId } = useParams();
  const { data, error, inventorySummary, projections, targetTime } = usePiData();

  if (error) {
    return <p className={styles.error} role="alert">PI data could not be loaded: {error}</p>;
  }
  if (!data) {
    return <p aria-live="polite" className={styles.loading}>Loading planetary industry data…</p>;
  }
  if (!characterId) {
    return (
      <PiOverview
        characters={data.characters}
        inventorySummary={inventorySummary}
        priceSnapshot={data.priceSnapshot}
        projections={projections}
        staticData={data.staticData}
        targetTime={targetTime}
      />
    );
  }

  const character = data.characters.find((item) => item.id === characterId);
  if (!character) {
    return (
      <section className={styles.page}>
        <p className={styles.eyebrow}>Character PI</p>
        <h1 className={styles.pageTitle}>Character not found</h1>
        <Link className={styles.backLink} to="/industry/pi">Back to planetary industry</Link>
      </section>
    );
  }
  if (!planetId) {
    return (
      <PiCharacter
        character={character}
        inventorySummary={inventorySummary}
        priceSnapshot={data.priceSnapshot}
        projections={projections}
        staticData={data.staticData}
        targetTime={targetTime}
      />
    );
  }

  const projection = projections.find(
    ({ colony }) => colony.characterId === character.id && colony.planet.id === planetId,
  );
  if (!projection) {
    return (
      <section className={styles.page}>
        <p className={styles.eyebrow}>Planetary industry</p>
        <h1 className={styles.pageTitle}>Colony not found</h1>
        <Link className={styles.backLink} to={`/industry/pi/${character.id}`}>
          Back to {character.name}'s colonies
        </Link>
      </section>
    );
  }

  return (
    <PiPlanet
      colony={projection.colony}
      priceSnapshot={data.priceSnapshot}
      staticData={data.staticData}
      targetTime={targetTime}
    />
  );
}
