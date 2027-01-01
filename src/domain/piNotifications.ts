import {
  assessPiFactoryReadiness,
  calculatePiStorageUsage,
  isPiSnapshotFresh,
  type PiPinReading,
} from "./piReadings";
import type {
  AlertCandidate,
  AlertPreferences,
  AlertType,
} from "./models";

export interface PiNotificationPin {
  readonly id: string;
  readonly name: string;
  readonly kind: "extractor" | "factory" | "launchpad" | "storage";
  readonly reading: PiPinReading;
}

export interface PiNotificationPlanet {
  readonly id: string;
  readonly name: string;
  readonly lastUpdated: string;
  readonly pins: readonly PiNotificationPin[];
}

export interface PiNotificationCharacter {
  readonly id: string;
  readonly name: string;
  readonly planets: readonly PiNotificationPlanet[];
}

const alertTypes: readonly AlertType[] = [
  "extractor-expiry",
  "storage-full",
  "factory-input-shortage",
];

function addIfEnabled(
  candidates: Map<string, AlertCandidate>,
  preferences: AlertPreferences,
  candidate: AlertCandidate,
): void {
  if (preferences.enabledByType[candidate.type]) {
    candidates.set(candidate.id, candidate);
  }
}

export function generatePiSnapshotAlerts(
  characters: readonly PiNotificationCharacter[],
  preferences: AlertPreferences,
  now: Date,
): readonly AlertCandidate[] {
  if (!Number.isFinite(now.getTime())) {
    throw new TypeError("PI notification evaluation time must be a valid date.");
  }
  for (const type of alertTypes) {
    if (typeof preferences.enabledByType[type] !== "boolean") {
      throw new TypeError(`Alert preference for ${type} must be a boolean.`);
    }
  }
  if (!Number.isSafeInteger(preferences.warningLeadHours) ||
    preferences.warningLeadHours < 0 ||
    preferences.warningLeadHours > 168) {
    throw new RangeError("Alert warning lead time must be between 0 and 168 hours.");
  }

  const candidates = new Map<string, AlertCandidate>();
  const nowMs = now.getTime();
  const leadMs = preferences.warningLeadHours * 60 * 60 * 1_000;

  for (const character of characters) {
    for (const planet of character.planets) {
      if (!isPiSnapshotFresh(planet.lastUpdated, now)) continue;
      const href = `/industry/pi/${encodeURIComponent(character.id)}/${encodeURIComponent(planet.id)}`;

      for (const pin of planet.pins) {
        if (pin.kind === "extractor") {
          const expiresAt = pin.reading.extractorProgram?.expiresAt;
          if (typeof expiresAt !== "string") continue;
          const expiresAtMs = expiresAt ? Date.parse(expiresAt) : NaN;
          if (!Number.isFinite(expiresAtMs) || expiresAtMs - nowMs > leadMs) continue;
          const expired = expiresAtMs <= nowMs;
          addIfEnabled(candidates, preferences, {
            id: `pi-extractor-expiry:${character.id}:${planet.id}:${pin.id}:${expiresAt}`,
            type: "extractor-expiry",
            severity: expired ? "critical" : "warning",
            title: expired ? "Extractor program expired" : "Extractor program expiring",
            message: expired
              ? "The recent PI snapshot reports that this extractor program reached its expiry time. Check it in-game; this app cannot restart it."
              : `The recent PI snapshot reports an extractor program expiry within ${preferences.warningLeadHours} hours.`,
            location: `${character.name} · ${planet.name} · ${pin.name}`,
            occurredAt: expiresAt,
            href,
            source: "esi",
          });
        }

        if (pin.kind === "launchpad" || pin.kind === "storage") {
          const usage = calculatePiStorageUsage(
            pin.reading.contents,
            pin.reading.capacityM3,
          );
          if (!usage || usage.percentage < 100) continue;
          addIfEnabled(candidates, preferences, {
            id: `pi-storage-full:${character.id}:${planet.id}:${pin.id}`,
            type: "storage-full",
            severity: "critical",
            title: "PI storage at capacity",
            message: `The recent PI snapshot reports ${Math.floor(usage.percentage)}% storage usage. Review the stored contents in-game.`,
            location: `${character.name} · ${planet.name} · ${pin.name}`,
            occurredAt: planet.lastUpdated,
            href,
            source: "esi",
          });
        }

        if (pin.kind === "factory") {
          const readiness = assessPiFactoryReadiness(
            pin.reading.contents,
            pin.reading.schematic,
          );
          if (!readiness || readiness.missingInputs.length === 0) continue;
          addIfEnabled(candidates, preferences, {
            id: `pi-factory-input-shortage:${character.id}:${planet.id}:${pin.id}`,
            type: "factory-input-shortage",
            severity: "warning",
            title: "Factory may be waiting for inputs",
            message: `The recent PI snapshot shows less stored material than one configured recipe requires: ${readiness.missingInputs.map(({ name }) => name).join(", ")}. This is an estimate, not a reported facility fault.`,
            location: `${character.name} · ${planet.name} · ${pin.name}`,
            occurredAt: planet.lastUpdated,
            href,
            source: "esi",
          });
        }
      }
    }
  }

  return [...candidates.values()].sort((left, right) =>
    left.occurredAt.localeCompare(right.occurredAt) || left.id.localeCompare(right.id),
  );
}
