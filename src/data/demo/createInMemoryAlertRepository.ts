import {
  createDefaultAlertPreferences,
  mergeAlertCandidates,
  validateAlertPreferences,
} from "../../domain/alerts";
import type { AppAlert } from "../../domain/models";
import type { AlertRepo } from "../ports/repositories";

export function createInMemoryAlertRepository(): AlertRepo {
  let preferences = createDefaultAlertPreferences();
  let alerts: readonly AppAlert[] = [];

  return {
    async getPreferences() {
      return preferences;
    },
    async savePreferences(nextPreferences) {
      preferences = validateAlertPreferences(nextPreferences);
    },
    async listAlerts() {
      return [...alerts].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    },
    async upsertAlerts(candidates, createdAt) {
      alerts = mergeAlertCandidates(alerts, candidates, createdAt);
    },
    async replaceAlertsForSource(source, candidates, createdAt) {
      const previous = alerts.filter((alert) => alert.source === source);
      const retained = alerts.filter((alert) => alert.source !== source);
      alerts = [
        ...retained,
        ...mergeAlertCandidates(previous, candidates, createdAt),
      ];
    },
    async clearAlerts() {
      alerts = [];
    },
    async reset() {
      preferences = createDefaultAlertPreferences();
      alerts = [];
    },
  };
}
