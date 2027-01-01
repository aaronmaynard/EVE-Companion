import type { PiSchematicReading } from "../../domain/piReadings";

const sdeLatestUrl = "https://sde.evetech.net/tranquility/latest/";
const releasePattern = /^\d{8}T\d{6}Z$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredPositiveInteger(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || typeof value !== "number" || value <= 0) {
    throw new Error(`The SDE returned an invalid ${label}.`);
  }
  return value;
}

export async function getLatestSdeRelease(signal: AbortSignal): Promise<string> {
  const response = await fetch(sdeLatestUrl, { signal });
  if (!response.ok) {
    throw new Error(`The SDE release lookup returned HTTP ${response.status}.`);
  }
  const payload: unknown = await response.json();
  if (!isRecord(payload) || typeof payload.release !== "string" ||
      !releasePattern.test(payload.release)) {
    throw new Error("The SDE returned an invalid release identifier.");
  }
  return payload.release;
}

export async function getPiSchematic(
  release: string,
  schematicId: number,
  signal: AbortSignal,
): Promise<PiSchematicReading> {
  if (!releasePattern.test(release)) {
    throw new Error("An invalid SDE release identifier was provided.");
  }
  const id = requiredPositiveInteger(schematicId, "planetary schematic ID");
  const url = `https://sde.evetech.net/tranquility/${release}/planetSchematics/${id}.json`;
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`The SDE schematic lookup returned HTTP ${response.status}.`);
  }
  const payload: unknown = await response.json();
  if (!isRecord(payload) || payload.schematicID !== id) {
    throw new Error("The SDE returned an invalid planetary schematic.");
  }
  const name = isRecord(payload.name) ? payload.name.en : undefined;
  if (typeof name !== "string" || name.length === 0 ||
      !Array.isArray(payload.types) || payload.types.length === 0) {
    throw new Error("The SDE planetary schematic is missing its name or materials.");
  }
  const cycleTimeSeconds = requiredPositiveInteger(payload.cycleTime, "schematic cycle time");
  const inputs: PiSchematicReading["inputs"][number][] = [];
  const outputs: PiSchematicReading["outputs"][number][] = [];
  for (const rawMaterial of payload.types) {
    if (!isRecord(rawMaterial) || typeof rawMaterial.isInput !== "boolean") {
      throw new Error("The SDE returned an invalid planetary schematic material.");
    }
    const typeId = requiredPositiveInteger(rawMaterial.typeID, "schematic material type ID");
    const quantity = requiredPositiveInteger(rawMaterial.quantity, "schematic material quantity");
    const material = { typeId, quantity, name: `Type ${typeId}` };
    (rawMaterial.isInput ? inputs : outputs).push(material);
  }
  if (outputs.length === 0) {
    throw new Error("The SDE planetary schematic has no output materials.");
  }

  return {
    schematicId: id,
    name,
    cycleTimeSeconds,
    inputs,
    outputs,
  };
}
