import { describe, expect, it } from "vitest";
import { createDemoRepositories } from "../data/demo/createDemoRepositories";
import {
  createDefaultAlertPreferences,
  generateAlertCandidates,
  mergeAlertCandidates,
  validateAlertPreferences,
} from "./alerts";
import type { AppAlert } from "./models";
import type { PiColony } from "./pi";

const now = "2026-12-22T22:39:00.000Z";

describe("app alert rules", () => {
  it("generates one stable candidate for each active alert type", async () => {
    const demo = createDemoRepositories();
    const [colonies, staticData, jobs] = await Promise.all([
      demo.pi.listColonies(),
      demo.pi.getStaticData(),
      demo.industry.listJobs(),
    ]);
    const sourceColony = colonies.find(({ id }) => id === "colony-ember-temperate");
    if (!sourceColony) throw new Error("Expected demo colony is missing.");
    const colony: PiColony = {
      ...sourceColony,
      snapshot: {
        ...sourceColony.snapshot,
        pins: sourceColony.snapshot.pins.map((pin) => {
          if (pin.kind === "extractor" && pin.extractor) {
            return {
              ...pin,
              extractor: { ...pin.extractor, expiresAt: "2026-12-23T12:00:00.000Z" },
            };
          }
          if (pin.kind === "launchpad") {
            return { ...pin, capacityM3: 300 };
          }
          return pin;
        }),
      },
    };

    const input = {
      colonies: [...colonies.filter(({ id }) => id !== colony.id), colony],
      jobs,
      staticData,
      preferences: createDefaultAlertPreferences(),
      now,
    };
    const candidates = generateAlertCandidates(input);
    const repeatedCandidates = generateAlertCandidates(input);

    expect(new Set(candidates.map(({ type }) => type)).size).toBe(4);
    expect(candidates.map(({ id }) => id)).toEqual(repeatedCandidates.map(({ id }) => id));
    expect(candidates.map(({ id }) => id).length).toBe(new Set(candidates.map(({ id }) => id)).size);
    expect(candidates.find(({ id }) => id.startsWith(`extractor-expiry:${colony.id}:`))?.title).toBe(
      "Extractor program expiring",
    );
    expect(candidates.find(({ type }) => type === "launchpad-ready")?.message).toContain("Launch contents manually");
    expect(candidates.find(({ type }) => type === "production-interrupted")?.message).toContain("factory");
    expect(candidates.find(({ type }) => type === "job-complete")?.title).toBe("Industry job complete");
  });

  it("honors category toggles and configured warning lead time", async () => {
    const demo = createDemoRepositories();
    const [colonies, staticData, jobs] = await Promise.all([
      demo.pi.listColonies(),
      demo.pi.getStaticData(),
      demo.industry.listJobs(),
    ]);
    const preferences = createDefaultAlertPreferences();
    const candidates = generateAlertCandidates({
      colonies,
      jobs,
      staticData,
      now,
      preferences: {
        ...preferences,
        warningLeadHours: 1,
        enabledByType: { ...preferences.enabledByType, "job-complete": false },
      },
    });

    expect(candidates.every(({ type }) => type !== "job-complete")).toBe(true);
    expect(validateAlertPreferences(preferences)).toEqual(preferences);
    expect(() => validateAlertPreferences({ ...preferences, warningLeadHours: 169 })).toThrow(
      "between 0 and 168 hours",
    );
  });

  it("merges repeated candidates without resetting their first-seen time", () => {
    const candidate = {
      id: "job-complete:job-1:2026-12-22T12:00:00.000Z",
      type: "job-complete" as const,
      severity: "info" as const,
      title: "Industry job complete",
      message: "Blueprint is ready.",
      location: "Demo facility",
      occurredAt: "2026-12-22T12:00:00.000Z",
      href: "/industry/jobs/manufacturing",
      source: "demo" as const,
    };
    const first = mergeAlertCandidates([], [candidate], now);
    const updated = mergeAlertCandidates(first, [{ ...candidate, message: "Updated detail." }], "2026-12-23T00:00:00.000Z");
    const existing = first[0] as AppAlert;

    expect(first).toHaveLength(1);
    expect(updated).toHaveLength(1);
    expect(updated[0]?.createdAt).toBe(existing.createdAt);
    expect(updated[0]?.message).toBe("Updated detail.");
  });
});
