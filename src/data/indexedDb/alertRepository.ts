import Dexie, { type Table } from "dexie";
import {
  createDefaultAlertPreferences,
  mergeAlertCandidates,
  validateAlertPreferences,
} from "../../domain/alerts";
import type { AlertPreferences, AppAlert } from "../../domain/models";
import type { AlertRepo } from "../ports/repositories";

interface AlertPreferencesRow extends AlertPreferences {
  readonly id: "default";
}

export class CompanionDatabase extends Dexie {
  readonly preferences!: Table<AlertPreferencesRow, string>;
  readonly alerts!: Table<AppAlert, string>;

  constructor(name = "eagle-company-mobile-companion") {
    super(name);
    this.version(1).stores({
      preferences: "id",
      alerts: "id,type,createdAt",
    });
    this.version(2).stores({
      preferences: "id",
      alerts: "id,type,createdAt,source",
    });
  }
}

export function createIndexedDbAlertRepository(
  database = new CompanionDatabase(),
): AlertRepo {
  return {
    async getPreferences() {
      const row = await database.preferences.get("default");
      if (!row) return createDefaultAlertPreferences();
      return validateAlertPreferences({
        enabledByType: row.enabledByType,
        warningLeadHours: row.warningLeadHours,
      });
    },
    async savePreferences(preferences) {
      const validated = validateAlertPreferences(preferences);
      await database.preferences.put({ id: "default", ...validated });
    },
    async listAlerts() {
      return database.alerts.orderBy("createdAt").reverse().toArray();
    },
    async upsertAlerts(candidates, createdAt) {
      if (candidates.length === 0) return;
      await database.transaction("rw", database.alerts, async () => {
        const existing = (await database.alerts.bulkGet(candidates.map(({ id }) => id)))
          .filter((alert): alert is AppAlert => alert !== undefined);
        const merged = mergeAlertCandidates(existing, candidates, createdAt);
        await database.alerts.bulkPut(merged);
      });
    },
    async replaceAlertsForSource(source, candidates, createdAt) {
      await database.transaction("rw", database.alerts, async () => {
        const previous = await database.alerts.where("source").equals(source).toArray();
        const merged = mergeAlertCandidates(previous, candidates, createdAt);
        await database.alerts.bulkDelete(previous.map(({ id }) => id));
        if (merged.length > 0) await database.alerts.bulkPut(merged);
      });
    },
    async clearAlerts() {
      await database.alerts.clear();
    },
    async reset() {
      await database.transaction(
        "rw",
        database.alerts,
        database.preferences,
        async () => {
          await database.alerts.clear();
          await database.preferences.clear();
        },
      );
    },
  };
}
