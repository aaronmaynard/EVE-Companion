import type { CharacterId, Colony, ColonyId, PinStatus } from "./models";
import {
  simulateColony,
  type PiInventoryStack,
  type PiSimulationResult,
  type PiSimulationSnapshot,
  type PiStaticData,
} from "./piSimulator";

export interface PiColony extends Omit<Colony, "pins" | "links" | "routes"> {
  readonly snapshot: PiSimulationSnapshot;
  readonly pinStatuses: Readonly<Record<string, PinStatus>>;
}

export interface PiPrice {
  readonly typeId: number;
  readonly unitPriceHundredths: bigint | null;
}

export interface PiPriceSnapshot {
  readonly id: string;
  readonly name: string;
  readonly basis: string;
  readonly capturedAt: string;
  readonly source: "demo" | "esi";
  readonly prices: readonly PiPrice[];
}

export interface PiColonyProjection {
  readonly colony: PiColony;
  readonly result: PiSimulationResult;
}

export interface PiInventorySummary {
  readonly global: readonly PiInventoryStack[];
  readonly byCharacter: ReadonlyMap<CharacterId, readonly PiInventoryStack[]>;
  readonly byColony: ReadonlyMap<ColonyId, readonly PiInventoryStack[]>;
}

export function projectColonies(
  colonies: readonly PiColony[],
  staticData: PiStaticData,
  targetTime: string,
): readonly PiColonyProjection[] {
  return colonies.map((colony) => ({
    colony,
    result: simulateColony(colony.snapshot, staticData, targetTime),
  }));
}

export function aggregateInventory(stacks: readonly PiInventoryStack[]): readonly PiInventoryStack[] {
  const totals = new Map<number, number>();
  for (const { typeId, quantity } of stacks) {
    totals.set(typeId, (totals.get(typeId) ?? 0) + quantity);
  }
  return [...totals.entries()]
    .filter(([, quantity]) => quantity !== 0)
    .sort(([left], [right]) => left - right)
    .map(([typeId, quantity]) => ({ typeId, quantity }));
}

export function summarizePiInventory(
  projections: readonly PiColonyProjection[],
): PiInventorySummary {
  const byCharacterStacks = new Map<CharacterId, PiInventoryStack[]>();
  const byColony = new Map<ColonyId, readonly PiInventoryStack[]>();
  const globalStacks: PiInventoryStack[] = [];

  for (const { colony, result } of projections) {
    const inventory = aggregateInventory(
      result.state.pins.flatMap((pin) => pin.inventory),
    );
    byColony.set(colony.id, inventory);
    globalStacks.push(...inventory);
    const characterStacks = byCharacterStacks.get(colony.characterId) ?? [];
    characterStacks.push(...inventory);
    byCharacterStacks.set(colony.characterId, characterStacks);
  }

  return {
    global: aggregateInventory(globalStacks),
    byCharacter: new Map(
      [...byCharacterStacks].map(([characterId, stacks]) => [
        characterId,
        aggregateInventory(stacks),
      ]),
    ),
    byColony,
  };
}

export function valuePiInventory(
  inventory: readonly PiInventoryStack[],
  priceSnapshot: PiPriceSnapshot,
): { readonly partialValueHundredths: bigint; readonly missingTypeIds: readonly number[] } {
  const prices = new Map(
    priceSnapshot.prices.map(({ typeId, unitPriceHundredths }) => [
      typeId,
      unitPriceHundredths,
    ]),
  );
  let partialValueHundredths = 0n;
  const missingTypeIds = new Set<number>();

  for (const { typeId, quantity } of inventory) {
    const unitPrice = prices.get(typeId);
    if (unitPrice === undefined || unitPrice === null) {
      missingTypeIds.add(typeId);
      continue;
    }
    partialValueHundredths += BigInt(quantity) * unitPrice;
  }

  return {
    partialValueHundredths,
    missingTypeIds: [...missingTypeIds].sort((left, right) => left - right),
  };
}
