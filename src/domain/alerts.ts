import { projectColonies } from "./pi";
import type {
  AlertCandidate,
  AlertPreferences,
  AlertType,
  AppAlert,
  IndustryJob,
} from "./models";
import type { PiColony } from "./pi";
import type { PiStaticData } from "./piSimulator";

const alertTypes: readonly AlertType[] = [
  "extractor-expiry",
  "launchpad-ready",
  "production-interrupted",
  "job-complete",
  "storage-full",
  "factory-input-shortage",
];
const launchpadReadyThreshold = 0.8;
const maximumWarningLeadHours = 168;

export interface AlertGenerationInput {
  readonly colonies: readonly PiColony[];
  readonly jobs: readonly IndustryJob[];
  readonly staticData: PiStaticData;
  readonly preferences: AlertPreferences;
  readonly now: string;
}

export function createDefaultAlertPreferences(): AlertPreferences {
  return {
    enabledByType: {
      "extractor-expiry": true,
      "launchpad-ready": true,
      "production-interrupted": true,
      "job-complete": true,
      "storage-full": true,
      "factory-input-shortage": true,
    },
    warningLeadHours: 24,
  };
}

export function validateAlertPreferences(preferences: AlertPreferences): AlertPreferences {
  if (
    !Number.isSafeInteger(preferences.warningLeadHours) ||
    preferences.warningLeadHours < 0 ||
    preferences.warningLeadHours > maximumWarningLeadHours
  ) {
    throw new RangeError(`Alert warning lead time must be between 0 and ${maximumWarningLeadHours} hours.`);
  }
  const enabledByType = {
    ...createDefaultAlertPreferences().enabledByType,
    ...preferences.enabledByType,
  };
  for (const type of alertTypes) {
    if (typeof enabledByType[type] !== "boolean") {
      throw new TypeError(`Alert preference for ${type} must be a boolean.`);
    }
  }
  return { ...preferences, enabledByType };
}

function alertHref(characterId: string, planetId: string): string {
  return `/industry/pi/${encodeURIComponent(characterId)}/${encodeURIComponent(planetId)}`;
}

function inventoryVolume(
  pin: { readonly inventory: readonly { readonly typeId: number; readonly quantity: number }[] },
  staticData: PiStaticData,
): number {
  const volumeByType = new Map(staticData.commodities.map(({ typeId, volumeM3 }) => [typeId, volumeM3]));
  return pin.inventory.reduce(
    (total, stack) => total + (volumeByType.get(stack.typeId) ?? 0) * stack.quantity,
    0,
  );
}

function addIfEnabled(
  candidates: Map<string, AlertCandidate>,
  preferences: AlertPreferences,
  candidate: AlertCandidate,
): void {
  if (preferences.enabledByType[candidate.type]) {
    candidates.set(candidate.id, candidate);
  }
}

function generateColonyAlerts(
  candidates: Map<string, AlertCandidate>,
  input: AlertGenerationInput,
): void {
  const nowMs = Date.parse(input.now);
  const leadMs = input.preferences.warningLeadHours * 60 * 60 * 1_000;
  const projections = projectColonies(input.colonies, input.staticData, input.now);

  for (const { colony, result } of projections) {
    const href = alertHref(colony.characterId, colony.planet.id);
    const projectedPins = new Map(result.state.pins.map((pin) => [pin.id, pin]));
    const starvedPinIds = new Set(
      result.warnings
        .filter(({ type }) => type === "factory-starved")
        .map(({ pinId }) => pinId)
        .filter((pinId): pinId is string => pinId !== undefined),
    );

    for (const pin of colony.snapshot.pins) {
      if (pin.kind === "extractor" && pin.extractor) {
        const expiryMs = Date.parse(pin.extractor.expiresAt);
        const remainingMs = expiryMs - nowMs;
        if (remainingMs <= leadMs) {
          const expired = remainingMs <= 0;
          addIfEnabled(candidates, input.preferences, {
            id: `extractor-expiry:${colony.id}:${pin.id}:${pin.extractor.expiresAt}`,
            type: "extractor-expiry",
            severity: expired ? "critical" : "warning",
            title: expired ? "Extractor program expired" : "Extractor program expiring",
            message: expired
              ? "The extractor program has expired."
              : `The extractor program expires within ${input.preferences.warningLeadHours} hours.`,
            location: `${colony.planet.name} · Extractor`,
            occurredAt: pin.extractor.expiresAt,
            href,
            source: colony.source,
          });
        }
      }

      const projectedPin = projectedPins.get(pin.id);
      if (
        pin.kind === "launchpad" &&
        projectedPin?.capacityM3 !== null &&
        projectedPin?.capacityM3 !== undefined &&
        projectedPin.capacityM3 > 0
      ) {
        const fill = inventoryVolume(projectedPin, input.staticData) / projectedPin.capacityM3;
        if (fill >= launchpadReadyThreshold) {
          addIfEnabled(candidates, input.preferences, {
            id: `launchpad-ready:${colony.id}:${pin.id}`,
            type: "launchpad-ready",
            severity: "warning",
            title: "Launchpad ready to launch",
            message: `Launchpad is ${Math.floor(fill * 100)}% full. Launch contents manually to the customs office.`,
            location: `${colony.planet.name} · Launchpad`,
            occurredAt: input.now,
            href,
            source: colony.source,
          });
        }
      }

      if (pin.kind === "factory" && pin.factory) {
        const isStarved = starvedPinIds.has(pin.id);
        if (!pin.factory.enabled || isStarved) {
          addIfEnabled(candidates, input.preferences, {
            id: `production-interrupted:${colony.id}:${pin.id}`,
            type: "production-interrupted",
            severity: "critical",
            title: "Production interrupted",
            message: !pin.factory.enabled
              ? "The factory is paused."
              : "The factory stopped because required inputs are missing.",
            location: `${colony.planet.name} · Factory`,
            occurredAt: input.now,
            href,
            source: colony.source,
          });
        }
      }
    }
  }
}

function generateJobAlerts(
  candidates: Map<string, AlertCandidate>,
  input: AlertGenerationInput,
): void {
  const nowMs = Date.parse(input.now);
  const leadMs = input.preferences.warningLeadHours * 60 * 60 * 1_000;

  for (const job of input.jobs) {
    if (job.status === "paused") continue;
    const completesAt = job.completesAt;
    const completesAtMs = completesAt ? Date.parse(completesAt) : null;
    const isComplete = job.status === "ready";
    const isOverdue = job.status === "active" && completesAtMs !== null && completesAtMs <= nowMs;
    const isApproaching =
      job.status === "active" &&
      completesAtMs !== null &&
      completesAtMs > nowMs &&
      completesAtMs - nowMs <= leadMs;
    if (!isComplete && !isOverdue && !isApproaching) continue;

    const occurredAt = completesAt ?? input.now;
    addIfEnabled(candidates, input.preferences, {
      id: `job-complete:${job.id}:${occurredAt}`,
      type: "job-complete",
      severity: isComplete ? "info" : "warning",
      title: isComplete
        ? "Industry job complete"
        : isOverdue
          ? "Industry job past scheduled completion"
          : "Industry job nearing completion",
      message: isComplete
        ? `${job.blueprint} is ready.`
        : isOverdue
          ? `${job.blueprint} passed its scheduled completion time; the current status is not confirmed.`
          : `${job.blueprint} is scheduled to complete within ${input.preferences.warningLeadHours} hours.`,
      location: job.facility,
      occurredAt,
      href: `/industry/jobs/${encodeURIComponent(job.activity)}`,
      source: job.source,
    });
  }
}

export function generateAlertCandidates(
  input: AlertGenerationInput,
): readonly AlertCandidate[] {
  validateAlertPreferences(input.preferences);
  if (!Number.isFinite(Date.parse(input.now))) {
    throw new TypeError("Alert evaluation time must be a valid timestamp.");
  }
  const candidates = new Map<string, AlertCandidate>();
  generateColonyAlerts(candidates, input);
  generateJobAlerts(candidates, input);
  return [...candidates.values()].sort((left, right) =>
    left.occurredAt.localeCompare(right.occurredAt) || left.id.localeCompare(right.id),
  );
}

export function mergeAlertCandidates(
  existing: readonly AppAlert[],
  candidates: readonly AlertCandidate[],
  createdAt: string,
): readonly AppAlert[] {
  if (!Number.isFinite(Date.parse(createdAt))) {
    throw new TypeError("Alert creation time must be a valid timestamp.");
  }
  const existingById = new Map(existing.map((alert) => [alert.id, alert]));
  const merged = new Map<string, AppAlert>();
  for (const candidate of candidates) {
    const previous = existingById.get(candidate.id);
    merged.set(candidate.id, {
      ...candidate,
      createdAt: previous?.createdAt ?? createdAt,
    });
  }
  return [...merged.values()];
}
