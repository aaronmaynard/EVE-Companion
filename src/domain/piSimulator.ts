export type PlanetaryTier = "P0" | "P1" | "P2" | "P3" | "P4";
export type PiPinKind = "command-center" | "extractor" | "factory" | "launchpad" | "storage";

export interface PiCommodityDefinition {
  readonly typeId: number;
  readonly name: string;
  readonly tier: PlanetaryTier;
  readonly volumeM3: number;
}

export interface PiSchematicIngredient {
  readonly typeId: number;
  readonly quantity: number;
}

export interface PiSchematicDefinition {
  readonly schematicId: number;
  readonly name: string;
  readonly cycleTimeSeconds: number;
  readonly inputs: readonly PiSchematicIngredient[];
  readonly outputs: readonly PiSchematicIngredient[];
}

export interface PiStaticData {
  readonly commodities: readonly PiCommodityDefinition[];
  readonly schematics: readonly PiSchematicDefinition[];
}

export interface PiInventoryStack {
  readonly typeId: number;
  readonly quantity: number;
}

export interface PiExtractorProgram {
  readonly typeId: number;
  readonly qtyPerCycle: number;
  readonly cycleTimeSeconds: number;
  readonly installedAt: string;
  readonly expiresAt: string;
  readonly lastCycleAt?: string;
}

export interface PiFactoryProgram {
  readonly schematicId: number;
  readonly enabled: boolean;
  readonly cycleEndsAt: string | null;
}

export interface PiSimulationPin {
  readonly id: string;
  readonly kind: PiPinKind;
  readonly inventory: readonly PiInventoryStack[];
  readonly capacityM3: number | null;
  readonly extractor?: PiExtractorProgram;
  readonly factory?: PiFactoryProgram;
}

export interface PiSimulationLink {
  readonly id: string;
  readonly fromPinId: string;
  readonly toPinId: string;
  readonly capacityM3PerHour: number;
  readonly lastTransferAt?: string;
}

export interface PiSimulationRoute {
  readonly id: string;
  readonly linkId: string;
  readonly fromPinId: string;
  readonly toPinId: string;
  readonly typeId: number;
  readonly maxQuantityPerTransfer: number;
  readonly transferIntervalSeconds: number;
  readonly nextTransferAt?: string;
}

export interface PiSimulationSnapshot {
  readonly capturedAt: string;
  readonly lastUpdateAt: string;
  readonly pins: readonly PiSimulationPin[];
  readonly links: readonly PiSimulationLink[];
  readonly routes: readonly PiSimulationRoute[];
}

export type PiSimulationEventType =
  | "extractor-cycle"
  | "extractor-expired"
  | "factory-started"
  | "factory-cycle"
  | "factory-starved"
  | "route-transfer"
  | "overflow";

export interface PiSimulationEvent {
  readonly at: string;
  readonly type: PiSimulationEventType;
  readonly pinId?: string;
  readonly routeId?: string;
  readonly typeId?: number;
  readonly quantity?: number;
}

export type PiWarningType =
  | "extractor-expired"
  | "extractor-expiring"
  | "factory-starved"
  | "overflow"
  | "storage-saturated"
  | "stale-snapshot";

export interface PiSimulationWarning {
  readonly type: PiWarningType;
  readonly message: string;
  readonly pinId?: string;
}

export type PiColonyHealth = "critical" | "warning" | "stale" | "healthy";

export interface PiSimulationResult {
  readonly state: PiSimulationSnapshot;
  readonly events: readonly PiSimulationEvent[];
  readonly warnings: readonly PiSimulationWarning[];
  readonly health: PiColonyHealth;
  readonly snapshotAgeSeconds: number;
  readonly dailyNetOutput: readonly PiInventoryStack[];
  readonly accounting: {
    readonly produced: readonly PiInventoryStack[];
    readonly consumed: readonly PiInventoryStack[];
    readonly lost: readonly PiInventoryStack[];
  };
  readonly extractorModel: "approximate-esi-docs-decay-v1";
}

interface MutableRunResult {
  readonly state: PiSimulationSnapshot;
  readonly events: readonly PiSimulationEvent[];
  readonly produced: ReadonlyMap<number, number>;
  readonly consumed: ReadonlyMap<number, number>;
  readonly lost: ReadonlyMap<number, number>;
}

const secondsPerDay = 86_400;
const staleAfterSeconds = 7 * secondsPerDay;
const warningBeforeExpirySeconds = secondsPerDay;

function parseTime(value: string, label: string): number {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    throw new TypeError(`${label} must be a valid timestamp.`);
  }
  return parsed;
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive safe integer.`);
  }
}

function assertUnique(values: readonly string[], label: string): void {
  if (new Set(values).size !== values.length) {
    throw new TypeError(`${label} must be unique.`);
  }
}

function addQuantity(map: Map<number, number>, typeId: number, quantity: number): void {
  map.set(typeId, (map.get(typeId) ?? 0) + quantity);
}

function asStacks(values: ReadonlyMap<number, number>): readonly PiInventoryStack[] {
  return [...values.entries()]
    .filter(([, quantity]) => quantity !== 0)
    .sort(([left], [right]) => left - right)
    .map(([typeId, quantity]) => ({ typeId, quantity }));
}

function validateData(snapshot: PiSimulationSnapshot, data: PiStaticData, targetTime: string): {
  readonly targetMs: number;
  readonly commodityById: ReadonlyMap<number, PiCommodityDefinition>;
  readonly schematicById: ReadonlyMap<number, PiSchematicDefinition>;
} {
  const capturedAt = parseTime(snapshot.capturedAt, "Snapshot capture time");
  const cursorMs = parseTime(snapshot.lastUpdateAt, "Snapshot update time");
  const targetMs = parseTime(targetTime, "Target time");
  if (capturedAt > cursorMs || cursorMs > targetMs) {
    throw new RangeError("Simulation timestamps must be ordered capture, update, then target.");
  }

  const commodityById = new Map(data.commodities.map((item) => [item.typeId, item]));
  const schematicById = new Map(data.schematics.map((item) => [item.schematicId, item]));
  if (commodityById.size !== data.commodities.length || schematicById.size !== data.schematics.length) {
    throw new TypeError("Static data identifiers must be unique.");
  }
  for (const commodity of data.commodities) {
    assertPositiveInteger(commodity.typeId, "Commodity type ID");
    if (!Number.isFinite(commodity.volumeM3) || commodity.volumeM3 <= 0) {
      throw new RangeError(`Commodity ${commodity.typeId} must have a positive volume.`);
    }
  }
  for (const schematic of data.schematics) {
    assertPositiveInteger(schematic.schematicId, "Schematic ID");
    assertPositiveInteger(schematic.cycleTimeSeconds, "Schematic cycle time");
    if (!schematic.inputs.length || !schematic.outputs.length) {
      throw new TypeError(`Schematic ${schematic.schematicId} needs inputs and outputs.`);
    }
    for (const ingredient of [...schematic.inputs, ...schematic.outputs]) {
      assertPositiveInteger(ingredient.typeId, "Schematic commodity type ID");
      assertPositiveInteger(ingredient.quantity, "Schematic ingredient quantity");
      if (!commodityById.has(ingredient.typeId)) {
        throw new TypeError(`Schematic ${schematic.schematicId} references unknown commodity ${ingredient.typeId}.`);
      }
    }
  }

  assertUnique(snapshot.pins.map(({ id }) => id), "Pin IDs");
  assertUnique(snapshot.links.map(({ id }) => id), "Link IDs");
  assertUnique(snapshot.routes.map(({ id }) => id), "Route IDs");
  const pinById = new Map(snapshot.pins.map((pin) => [pin.id, pin]));
  const linkById = new Map(snapshot.links.map((link) => [link.id, link]));

  for (const pin of snapshot.pins) {
    if (pin.capacityM3 !== null && (!Number.isFinite(pin.capacityM3) || pin.capacityM3 <= 0)) {
      throw new RangeError(`Pin ${pin.id} capacity must be positive or null.`);
    }
    for (const stack of pin.inventory) {
      assertPositiveInteger(stack.typeId, "Inventory commodity type ID");
      if (!Number.isSafeInteger(stack.quantity) || stack.quantity < 0 || !commodityById.has(stack.typeId)) {
        throw new RangeError(`Pin ${pin.id} contains an invalid inventory stack.`);
      }
    }
    if (pin.kind === "extractor" && pin.extractor) {
      assertPositiveInteger(pin.extractor.typeId, "Extractor commodity type ID");
      assertPositiveInteger(pin.extractor.qtyPerCycle, "Extractor base quantity");
      assertPositiveInteger(pin.extractor.cycleTimeSeconds, "Extractor cycle time");
      if (!commodityById.has(pin.extractor.typeId)) {
        throw new TypeError(`Extractor ${pin.id} references an unknown commodity.`);
      }
      if (parseTime(pin.extractor.expiresAt, "Extractor expiry") <= parseTime(pin.extractor.installedAt, "Extractor install time")) {
        throw new RangeError(`Extractor ${pin.id} must expire after installation.`);
      }
    }
    if (pin.kind === "factory" && pin.factory) {
      if (!schematicById.has(pin.factory.schematicId)) {
        throw new TypeError(`Factory pin ${pin.id} needs a known schematic.`);
      }
      if (pin.factory.cycleEndsAt) {
        parseTime(pin.factory.cycleEndsAt, "Factory cycle end");
      }
    }
  }

  for (const link of snapshot.links) {
    if (!Number.isFinite(link.capacityM3PerHour) || link.capacityM3PerHour <= 0) {
      throw new RangeError("Link capacity must be positive.");
    }
    if (!pinById.has(link.fromPinId) || !pinById.has(link.toPinId) || link.fromPinId === link.toPinId) {
      throw new TypeError(`Link ${link.id} has invalid pin references.`);
    }
    if (link.lastTransferAt) {
      parseTime(link.lastTransferAt, "Link last transfer time");
    }
  }
  for (const route of snapshot.routes) {
    assertPositiveInteger(route.typeId, "Route commodity type ID");
    assertPositiveInteger(route.maxQuantityPerTransfer, "Route quantity");
    assertPositiveInteger(route.transferIntervalSeconds, "Route transfer interval");
    const link = linkById.get(route.linkId);
    if (
      !commodityById.has(route.typeId) ||
      !pinById.has(route.fromPinId) ||
      !pinById.has(route.toPinId) ||
      !link ||
      link.fromPinId !== route.fromPinId ||
      link.toPinId !== route.toPinId
    ) {
      throw new TypeError(`Route ${route.id} has invalid commodity, pin, or link references.`);
    }
    if (route.nextTransferAt) {
      parseTime(route.nextTransferAt, "Route next transfer time");
    }
  }

  return { targetMs, commodityById, schematicById };
}

export function estimateExtractorCycleOutput(
  qtyPerCycle: number,
  cycleTimeSeconds: number,
  cycleIndex: number,
): number {
  assertPositiveInteger(qtyPerCycle, "Extractor base quantity");
  assertPositiveInteger(cycleTimeSeconds, "Extractor cycle time");
  if (!Number.isSafeInteger(cycleIndex) || cycleIndex < 0) {
    throw new RangeError("Extractor cycle index must be a non-negative safe integer.");
  }

  const barWidth = cycleTimeSeconds / 900;
  const t = (cycleIndex + 0.5) * barWidth;
  const decayValue = qtyPerCycle / (1 + t * 0.012);
  const phaseShift = Math.pow(qtyPerCycle, 0.7);
  const noise = Math.max(
    (Math.cos(phaseShift + t / 12) +
      Math.cos(phaseShift / 2 + t / 5) +
      Math.cos(t / 2)) /
      3,
    0,
  );
  const output = barWidth * decayValue * (1 + 0.8 * noise);
  const roundedDown = Math.trunc(output);
  return output === roundedDown ? Math.max(0, roundedDown - 1) : roundedDown;
}

function inventoryVolume(
  inventory: ReadonlyMap<number, number>,
  commodities: ReadonlyMap<number, PiCommodityDefinition>,
): number {
  let total = 0;
  for (const [typeId, quantity] of inventory) {
    total += (commodities.get(typeId)?.volumeM3 ?? 0) * quantity;
  }
  return total;
}

function addToInventory(
  pinId: string,
  typeId: number,
  quantity: number,
  pins: Map<string, PiSimulationPin>,
  inventories: Map<string, Map<number, number>>,
  commodities: ReadonlyMap<number, PiCommodityDefinition>,
  produced: Map<number, number>,
  lost: Map<number, number>,
  events: PiSimulationEvent[],
  at: number,
): void {
  if (quantity <= 0) return;
  addQuantity(produced, typeId, quantity);
  const pin = pins.get(pinId);
  const inventory = inventories.get(pinId);
  if (!pin || !inventory) throw new Error(`Unknown simulation pin ${pinId}.`);
  const volume = commodities.get(typeId)?.volumeM3;
  if (volume === undefined) throw new Error(`Unknown commodity ${typeId}.`);

  const remainingVolume =
    pin.capacityM3 === null
      ? Number.POSITIVE_INFINITY
      : Math.max(0, pin.capacityM3 - inventoryVolume(inventory, commodities));
  const accepted = Math.min(quantity, Math.floor((remainingVolume + 1e-9) / volume));
  if (accepted > 0) addQuantity(inventory, typeId, accepted);
  const overflow = quantity - accepted;
  if (overflow > 0) {
    addQuantity(lost, typeId, overflow);
    events.push({ at: new Date(at).toISOString(), type: "overflow", pinId, typeId, quantity: overflow });
  }
}

function runTo(
  snapshot: PiSimulationSnapshot,
  targetMs: number,
  commodityById: ReadonlyMap<number, PiCommodityDefinition>,
  schematicById: ReadonlyMap<number, PiSchematicDefinition>,
): MutableRunResult {
  const pins = new Map(snapshot.pins.map((pin) => [pin.id, { ...pin }]));
  const inventories = new Map(
    snapshot.pins.map((pin) => {
      const contents = new Map<number, number>();
      for (const stack of pin.inventory) addQuantity(contents, stack.typeId, stack.quantity);
      return [pin.id, contents];
    }),
  );
  const links = new Map(snapshot.links.map((link) => [link.id, { ...link }]));
  const routes = new Map(snapshot.routes.map((route) => [route.id, { ...route }]));
  const cursorMs = parseTime(snapshot.lastUpdateAt, "Snapshot update time");
  const events: PiSimulationEvent[] = [];
  const produced = new Map<number, number>();
  const consumed = new Map<number, number>();
  const lost = new Map<number, number>();
  const extractorNextAt = new Map<string, number>();
  const routeNextAt = new Map<string, number>();
  const expiredPins = new Set<string>();
  const starvedPins = new Set<string>();

  for (const pin of pins.values()) {
    if (pin.extractor) {
      const expiresAt = parseTime(pin.extractor.expiresAt, "Extractor expiry");
      if (expiresAt <= cursorMs) {
        expiredPins.add(pin.id);
      } else {
        const lastCycle = parseTime(
          pin.extractor.lastCycleAt ?? pin.extractor.installedAt,
          "Extractor cycle time",
        );
        let next = lastCycle + pin.extractor.cycleTimeSeconds * 1_000;
        if (next <= cursorMs) {
          next +=
            (Math.floor((cursorMs - next) / (pin.extractor.cycleTimeSeconds * 1_000)) + 1) *
            pin.extractor.cycleTimeSeconds *
            1_000;
        }
        extractorNextAt.set(pin.id, next);
      }
    }
    if (pin.factory?.cycleEndsAt) {
      const cycleEndsAt = parseTime(pin.factory.cycleEndsAt, "Factory cycle end");
      if (cycleEndsAt <= cursorMs) {
        pins.set(pin.id, { ...pin, factory: { ...pin.factory, cycleEndsAt: null } });
      }
    }
  }

  for (const route of routes.values()) {
    let next = parseTime(
      route.nextTransferAt ??
        new Date(cursorMs + route.transferIntervalSeconds * 1_000).toISOString(),
      "Route next transfer time",
    );
    if (next <= cursorMs) {
      next +=
        (Math.floor((cursorMs - next) / (route.transferIntervalSeconds * 1_000)) + 1) *
        route.transferIntervalSeconds *
        1_000;
    }
    routeNextAt.set(route.id, next);
  }

  function startReadyFactories(at: number, checkStarvationFor: ReadonlySet<string>): void {
    for (const pin of pins.values()) {
      if (pin.kind !== "factory" || !pin.factory?.enabled || pin.factory.cycleEndsAt) continue;
      const schematic = schematicById.get(pin.factory.schematicId);
      const inventory = inventories.get(pin.id);
      if (!schematic || !inventory) throw new Error(`Factory ${pin.id} has invalid simulation data.`);
      const hasInputs = schematic.inputs.every(
        ({ typeId, quantity }) => (inventory.get(typeId) ?? 0) >= quantity,
      );
      if (!hasInputs) {
        if (checkStarvationFor.has(pin.id) && !starvedPins.has(pin.id)) {
          starvedPins.add(pin.id);
          events.push({ at: new Date(at).toISOString(), type: "factory-starved", pinId: pin.id });
        }
        continue;
      }

      for (const input of schematic.inputs) {
        const remaining = (inventory.get(input.typeId) ?? 0) - input.quantity;
        if (remaining === 0) inventory.delete(input.typeId);
        else inventory.set(input.typeId, remaining);
        addQuantity(consumed, input.typeId, input.quantity);
      }
      const cycleEndsAt = new Date(at + schematic.cycleTimeSeconds * 1_000).toISOString();
      pins.set(pin.id, { ...pin, factory: { ...pin.factory, cycleEndsAt } });
      starvedPins.delete(pin.id);
      events.push({ at: new Date(at).toISOString(), type: "factory-started", pinId: pin.id });
    }
  }

  startReadyFactories(cursorMs, new Set());
  let currentMs = cursorMs;
  while (true) {
    let nextEventMs = Number.POSITIVE_INFINITY;
    for (const next of extractorNextAt.values()) {
      if (next <= targetMs) nextEventMs = Math.min(nextEventMs, next);
    }
    for (const next of routeNextAt.values()) {
      if (next <= targetMs) nextEventMs = Math.min(nextEventMs, next);
    }
    for (const pin of pins.values()) {
      if (pin.factory?.cycleEndsAt) {
        const time = parseTime(pin.factory.cycleEndsAt, "Factory cycle end");
        if (time <= targetMs) nextEventMs = Math.min(nextEventMs, time);
      }
      if (pin.extractor) {
        const expiry = parseTime(pin.extractor.expiresAt, "Extractor expiry");
        if (expiry > currentMs && expiry <= targetMs && !expiredPins.has(pin.id)) {
          nextEventMs = Math.min(nextEventMs, expiry);
        }
      }
    }
    if (!Number.isFinite(nextEventMs)) break;
    currentMs = nextEventMs;

    for (const [pinId, next] of extractorNextAt) {
      if (next !== currentMs) continue;
      const pin = pins.get(pinId);
      const program = pin?.extractor;
      if (!pin || !program) throw new Error(`Extractor ${pinId} has invalid simulation data.`);
      if (currentMs <= parseTime(program.expiresAt, "Extractor expiry")) {
        const elapsed = currentMs - parseTime(program.installedAt, "Extractor install time");
        const cycleIndex = Math.max(
          0,
          Math.floor(elapsed / (program.cycleTimeSeconds * 1_000)) - 1,
        );
        const quantity = estimateExtractorCycleOutput(
          program.qtyPerCycle,
          program.cycleTimeSeconds,
          cycleIndex,
        );
        addToInventory(
          pinId,
          program.typeId,
          quantity,
          pins,
          inventories,
          commodityById,
          produced,
          lost,
          events,
          currentMs,
        );
        const lastCycleAt = new Date(currentMs).toISOString();
        pins.set(pinId, { ...pin, extractor: { ...program, lastCycleAt } });
        events.push({
          at: lastCycleAt,
          type: "extractor-cycle",
          pinId,
          typeId: program.typeId,
          quantity,
        });
      }
      const updatedProgram = pins.get(pinId)?.extractor;
      if (updatedProgram) {
        const nextCycle = currentMs + updatedProgram.cycleTimeSeconds * 1_000;
        if (nextCycle <= parseTime(updatedProgram.expiresAt, "Extractor expiry")) {
          extractorNextAt.set(pinId, nextCycle);
        } else {
          extractorNextAt.delete(pinId);
        }
      }
    }

    const completedFactories = new Set<string>();
    for (const pin of pins.values()) {
      if (!pin.factory?.cycleEndsAt || parseTime(pin.factory.cycleEndsAt, "Factory cycle end") !== currentMs) {
        continue;
      }
      const schematic = schematicById.get(pin.factory.schematicId);
      if (!schematic) throw new Error(`Factory ${pin.id} references an unknown schematic.`);
      for (const output of schematic.outputs) {
        addToInventory(
          pin.id,
          output.typeId,
          output.quantity,
          pins,
          inventories,
          commodityById,
          produced,
          lost,
          events,
          currentMs,
        );
      }
      pins.set(pin.id, { ...pin, factory: { ...pin.factory, cycleEndsAt: null } });
      completedFactories.add(pin.id);
      events.push({ at: new Date(currentMs).toISOString(), type: "factory-cycle", pinId: pin.id });
    }

    const dueRoutes = [...routes.values()]
      .filter((route) => routeNextAt.get(route.id) === currentMs)
      .sort((left, right) => left.id.localeCompare(right.id));
    const capacityByLink = new Map<string, number>();
    const touchedFactories = new Set(completedFactories);
    for (const route of dueRoutes) {
      const link = links.get(route.linkId);
      const source = inventories.get(route.fromPinId);
      const target = inventories.get(route.toPinId);
      const targetPin = pins.get(route.toPinId);
      const commodity = commodityById.get(route.typeId);
      if (!link || !source || !target || !targetPin || !commodity) {
        throw new Error(`Route ${route.id} has invalid simulation data.`);
      }

      if (!capacityByLink.has(link.id)) {
        const lastTransferAt = parseTime(
          link.lastTransferAt ?? snapshot.lastUpdateAt,
          "Link last transfer time",
        );
        const hours = Math.max(0, (currentMs - lastTransferAt) / 3_600_000);
        capacityByLink.set(link.id, link.capacityM3PerHour * hours);
      }
      const sourceQuantity = source.get(route.typeId) ?? 0;
      const requested = Math.min(sourceQuantity, route.maxQuantityPerTransfer);
      const linkCapacity = capacityByLink.get(link.id) ?? 0;
      const moved = Math.min(
        requested,
        Math.floor((linkCapacity + 1e-9) / commodity.volumeM3),
      );
      if (moved > 0) {
        const remainingVolume =
          targetPin.capacityM3 === null
            ? Number.POSITIVE_INFINITY
            : Math.max(0, targetPin.capacityM3 - inventoryVolume(target, commodityById));
        const accepted = Math.min(moved, Math.floor((remainingVolume + 1e-9) / commodity.volumeM3));
        const overflow = moved - accepted;
        const remainder = sourceQuantity - moved;
        if (remainder === 0) source.delete(route.typeId);
        else source.set(route.typeId, remainder);
        if (accepted > 0) addQuantity(target, route.typeId, accepted);
        if (overflow > 0) {
          addQuantity(lost, route.typeId, overflow);
          events.push({
            at: new Date(currentMs).toISOString(),
            type: "overflow",
            pinId: route.toPinId,
            routeId: route.id,
            typeId: route.typeId,
            quantity: overflow,
          });
        }
        capacityByLink.set(link.id, Math.max(0, linkCapacity - moved * commodity.volumeM3));
        if (accepted > 0) {
          events.push({
            at: new Date(currentMs).toISOString(),
            type: "route-transfer",
            routeId: route.id,
            typeId: route.typeId,
            quantity: accepted,
          });
        }
      }
      if (targetPin.kind === "factory") touchedFactories.add(targetPin.id);
      routeNextAt.set(route.id, currentMs + route.transferIntervalSeconds * 1_000);
      routes.set(route.id, {
        ...route,
        nextTransferAt: new Date(currentMs + route.transferIntervalSeconds * 1_000).toISOString(),
      });
    }

    for (const linkId of capacityByLink.keys()) {
      const link = links.get(linkId);
      if (link) links.set(linkId, { ...link, lastTransferAt: new Date(currentMs).toISOString() });
    }

    startReadyFactories(currentMs, touchedFactories);

    for (const pin of pins.values()) {
      if (!pin.extractor || expiredPins.has(pin.id)) continue;
      if (parseTime(pin.extractor.expiresAt, "Extractor expiry") === currentMs) {
        expiredPins.add(pin.id);
        extractorNextAt.delete(pin.id);
        events.push({ at: new Date(currentMs).toISOString(), type: "extractor-expired", pinId: pin.id });
      }
    }
  }

  const state: PiSimulationSnapshot = {
    ...snapshot,
    lastUpdateAt: new Date(targetMs).toISOString(),
    pins: [...pins.values()].map((pin) => ({
      ...pin,
      inventory: asStacks(inventories.get(pin.id) ?? new Map()),
    })),
    links: [...links.values()],
    routes: [...routes.values()],
  };
  return { state, events, produced, consumed, lost };
}

function makeWarnings(
  state: PiSimulationSnapshot,
  data: PiStaticData,
  events: readonly PiSimulationEvent[],
  targetMs: number,
): readonly PiSimulationWarning[] {
  const warnings: PiSimulationWarning[] = [];
  const commodityById = new Map(data.commodities.map((item) => [item.typeId, item]));
  const schematicById = new Map(data.schematics.map((item) => [item.schematicId, item]));
  const eventsByType = (type: PiSimulationEventType) => events.filter((event) => event.type === type);
  const starvedPinIds = new Set<string>();

  for (const pin of state.pins) {
    if (pin.extractor) {
      const expiry = parseTime(pin.extractor.expiresAt, "Extractor expiry");
      if (expiry <= targetMs) {
        warnings.push({
          type: "extractor-expired",
          message: `Extractor program on ${pin.id} has expired.`,
          pinId: pin.id,
        });
      } else if (expiry - targetMs <= warningBeforeExpirySeconds * 1_000) {
        warnings.push({
          type: "extractor-expiring",
          message: `Extractor program on ${pin.id} expires within 24 hours.`,
          pinId: pin.id,
        });
      }
    }
    if (pin.capacityM3 !== null) {
      const volume = pin.inventory.reduce(
        (sum, stack) => sum + (commodityById.get(stack.typeId)?.volumeM3 ?? 0) * stack.quantity,
        0,
      );
      if (volume >= pin.capacityM3 * 0.8) {
        warnings.push({
          type: "storage-saturated",
          message: `${pin.id} is at least 80% full.`,
          pinId: pin.id,
        });
      }
    }
  }

  for (const pin of state.pins) {
    if (pin.kind !== "factory" || !pin.factory?.enabled || pin.factory.cycleEndsAt) continue;
    const schematic = schematicById.get(pin.factory.schematicId);
    if (!schematic) continue;
    const inventory = new Map(pin.inventory.map(({ typeId, quantity }) => [typeId, quantity]));
    const hasInputs = schematic.inputs.every(
      ({ typeId, quantity }) => (inventory.get(typeId) ?? 0) >= quantity,
    );
    if (!hasInputs && !starvedPinIds.has(pin.id)) {
      starvedPinIds.add(pin.id);
      warnings.push({
        type: "factory-starved",
        message: `Factory ${pin.id} is stopped because it lacks required inputs.`,
        pinId: pin.id,
      });
    }
  }
  for (const event of eventsByType("overflow")) {
    warnings.push({
      type: "overflow",
      message: `${event.quantity} units were lost to overflow at ${event.pinId}.`,
      pinId: event.pinId,
    });
  }

  const ageSeconds = Math.floor(
    (targetMs - parseTime(state.capturedAt, "Snapshot capture time")) / 1_000,
  );
  if (ageSeconds > staleAfterSeconds) {
    warnings.push({
      type: "stale-snapshot",
      message: "Colony snapshot is older than seven days.",
    });
  }
  return warnings;
}

export function simulateColony(
  snapshot: PiSimulationSnapshot,
  data: PiStaticData,
  targetTime: string,
): PiSimulationResult {
  const { targetMs, commodityById, schematicById } = validateData(
    snapshot,
    data,
    targetTime,
  );
  const run = runTo(snapshot, targetMs, commodityById, schematicById);
  const forecast = runTo(
    run.state,
    targetMs + secondsPerDay * 1_000,
    commodityById,
    schematicById,
  );
  const warnings = makeWarnings(run.state, data, run.events, targetMs);
  const ageSeconds = Math.floor((targetMs - parseTime(snapshot.capturedAt, "Snapshot capture time")) / 1_000);
  const hasCriticalCondition =
    warnings.some((warning) => warning.type === "extractor-expired" || warning.type === "factory-starved") ||
    run.lost.size > 0;
  const hasWarningCondition = warnings.some(
    (warning) => warning.type !== "stale-snapshot" && warning.type !== "extractor-expired" && warning.type !== "factory-starved" && warning.type !== "overflow",
  );
  const health: PiColonyHealth = hasCriticalCondition
    ? "critical"
    : hasWarningCondition || run.lost.size > 0
      ? "warning"
      : ageSeconds > staleAfterSeconds
        ? "stale"
        : "healthy";
  const dailyNetOutput = new Map<number, number>();
  for (const typeId of new Set([
    ...forecast.produced.keys(),
    ...forecast.consumed.keys(),
  ])) {
    dailyNetOutput.set(
      typeId,
      (forecast.produced.get(typeId) ?? 0) - (forecast.consumed.get(typeId) ?? 0),
    );
  }

  return {
    state: run.state,
    events: run.events,
    warnings,
    health,
    snapshotAgeSeconds: ageSeconds,
    dailyNetOutput: asStacks(dailyNetOutput),
    accounting: {
      produced: asStacks(run.produced),
      consumed: asStacks(run.consumed),
      lost: asStacks(run.lost),
    },
    extractorModel: "approximate-esi-docs-decay-v1",
  };
}
