import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { createDefaultAlertPreferences } from "../../domain/alerts";
import { CompanionDatabase, createIndexedDbAlertRepository } from "./alertRepository";

const databaseNames = new Set<string>();
const databases: CompanionDatabase[] = [];
let databaseSequence = 0;

function createTestDatabase(name = `companion-alert-test-${++databaseSequence}`): CompanionDatabase {
  const database = new CompanionDatabase(name);
  databaseNames.add(name);
  databases.push(database);
  return database;
}

afterEach(async () => {
  for (const database of databases) database.close();
  for (const name of databaseNames) {
    await new CompanionDatabase(name).delete();
  }
  databases.length = 0;
  databaseNames.clear();
});

describe("IndexedDB alert repository", () => {
  it("persists preferences and deduplicated alerts, and resets app-owned records", async () => {
    const database = createTestDatabase();
    const name = database.name;
    const repository = createIndexedDbAlertRepository(database);
    const defaults = createDefaultAlertPreferences();
    const preferences = {
      ...defaults,
      enabledByType: { ...defaults.enabledByType, "job-complete": false },
      warningLeadHours: 48,
    };
    const candidate = {
      id: "job-complete:demo-job:2026-12-22T12:00:00.000Z",
      type: "job-complete" as const,
      severity: "info" as const,
      title: "Industry job complete",
      message: "Demo blueprint is ready.",
      location: "Demo facility",
      occurredAt: "2026-12-22T12:00:00.000Z",
      href: "/industry/jobs/manufacturing",
      source: "demo" as const,
    };

    await repository.savePreferences(preferences);
    await repository.upsertAlerts([candidate], "2026-12-22T12:30:00.000Z");
    await repository.upsertAlerts([candidate], "2026-12-23T12:30:00.000Z");
    database.close();

    const reopenedDatabase = createTestDatabase(name);
    const reopenedRepository = createIndexedDbAlertRepository(reopenedDatabase);
    expect(await reopenedRepository.getPreferences()).toEqual(preferences);
    const storedAlerts = await reopenedRepository.listAlerts();
    expect(storedAlerts).toHaveLength(1);
    expect(storedAlerts[0]?.createdAt).toBe("2026-12-22T12:30:00.000Z");

    await reopenedRepository.reset();
    expect(await reopenedRepository.listAlerts()).toEqual([]);
    expect(await reopenedRepository.getPreferences()).toEqual(defaults);
  });

  it("replaces alerts for one data source without removing another source", async () => {
    const repository = createIndexedDbAlertRepository(createTestDatabase());
    const demoAlert = {
      id: "demo",
      type: "job-complete" as const,
      severity: "info" as const,
      title: "Demo alert",
      message: "Legacy",
      location: "Test",
      occurredAt: "2026-12-22T12:00:00.000Z",
      href: "/industry",
      source: "demo" as const,
    };
    const previousEsiAlert = {
      ...demoAlert,
      id: "esi-old",
      title: "Old PI alert",
      source: "esi" as const,
    };
    const currentEsiAlert = {
      ...previousEsiAlert,
      id: "esi-current",
      title: "Current PI alert",
    };
    await repository.upsertAlerts(
      [demoAlert, previousEsiAlert],
      "2026-12-22T12:30:00.000Z",
    );

    await repository.replaceAlertsForSource(
      "esi",
      [currentEsiAlert],
      "2026-12-23T12:30:00.000Z",
    );

    const alerts = await repository.listAlerts();
    expect(alerts.map(({ id }) => id)).toEqual(["esi-current", "demo"]);
    expect(alerts.find(({ id }) => id === "demo")?.title).toBe("Demo alert");
  });
});
