export interface PiMaterialReading {
  readonly typeId: number;
  readonly name: string;
  readonly quantity: number;
  readonly volumeM3?: number;
}

export interface PiSchematicMaterial {
  readonly typeId: number;
  readonly name: string;
  readonly quantity: number;
}

export interface PiSchematicReading {
  readonly schematicId: number;
  readonly name: string;
  readonly cycleTimeSeconds: number;
  readonly inputs: readonly PiSchematicMaterial[];
  readonly outputs: readonly PiSchematicMaterial[];
}

export interface PiPinReading {
  readonly contents: readonly PiMaterialReading[] | null;
  readonly capacityM3?: number;
  readonly extractorProgram?: {
    readonly installedAt?: string;
    readonly expiresAt?: string;
    readonly product?: {
      readonly typeId: number;
      readonly name: string;
    };
    readonly quantityPerCycle?: number;
    readonly cycleTimeSeconds?: number;
  };
  readonly schematic?: PiSchematicReading;
}

export interface PiStorageUsage {
  readonly usedM3: number;
  readonly capacityM3: number;
  readonly percentage: number;
}

export interface PiExtractorProgress {
  readonly totalMs: number;
  readonly remainingMs: number;
  readonly completedPercentage: number;
}

export interface PiFactoryReadiness {
  readonly missingInputs: readonly PiSchematicMaterial[];
}

const staleSnapshotMs = 7 * 24 * 60 * 60 * 1_000;

export function calculatePiStorageUsage(
  contents: readonly PiMaterialReading[] | null,
  capacityM3: number | undefined,
): PiStorageUsage | null {
  if (
    contents === null ||
    capacityM3 === undefined ||
    !Number.isFinite(capacityM3) ||
    capacityM3 <= 0
  ) {
    return null;
  }

  let usedM3 = 0;
  for (const item of contents) {
    if (
      !Number.isFinite(item.quantity) ||
      item.quantity < 0 ||
      item.volumeM3 === undefined ||
      !Number.isFinite(item.volumeM3) ||
      item.volumeM3 < 0
    ) {
      return null;
    }
    usedM3 += item.quantity * item.volumeM3;
  }

  return {
    usedM3,
    capacityM3,
    percentage: (usedM3 / capacityM3) * 100,
  };
}

export function estimatePiExtractorProgress(
  installedAt: string | undefined,
  expiresAt: string | undefined,
  now: Date,
): PiExtractorProgress | null {
  if (!installedAt || !expiresAt || !Number.isFinite(now.getTime())) {
    return null;
  }
  const start = Date.parse(installedAt);
  const end = Date.parse(expiresAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return null;
  }

  const totalMs = end - start;
  const remainingMs = Math.max(0, end - now.getTime());
  const completedMs = Math.min(totalMs, Math.max(0, now.getTime() - start));
  return {
    totalMs,
    remainingMs,
    completedPercentage: (completedMs / totalMs) * 100,
  };
}

export function assessPiFactoryReadiness(
  contents: readonly PiMaterialReading[] | null,
  schematic: PiSchematicReading | undefined,
): PiFactoryReadiness | null {
  if (contents === null || schematic === undefined) {
    return null;
  }

  const availableByType = new Map<number, number>();
  for (const item of contents) {
    if (!Number.isFinite(item.quantity) || item.quantity < 0) {
      return null;
    }
    availableByType.set(
      item.typeId,
      (availableByType.get(item.typeId) ?? 0) + item.quantity,
    );
  }
  const missingInputs = schematic.inputs.filter((input) =>
    (availableByType.get(input.typeId) ?? 0) < input.quantity,
  );
  return { missingInputs };
}

export function isPiSnapshotFresh(lastUpdate: string, now: Date): boolean {
  const updatedAt = Date.parse(lastUpdate);
  const nowMs = now.getTime();
  return Number.isFinite(updatedAt) &&
    Number.isFinite(nowMs) &&
    updatedAt <= nowMs &&
    nowMs - updatedAt <= staleSnapshotMs;
}
