import { generateAlertCandidates } from "../domain/alerts";
import type { AlertPreferences, AppAlert } from "../domain/models";
import type { AlertRepo, Clock, IndustryRepo, PiRepo } from "../data/ports/repositories";

export interface AlertSyncResult {
  readonly preferences: AlertPreferences;
  readonly alerts: readonly AppAlert[];
  readonly checkedAt: string;
}

export async function synchronizeAlerts({
  alertRepo,
  clock,
  industryRepo,
  piRepo,
}: {
  readonly alertRepo: AlertRepo;
  readonly clock: Clock;
  readonly industryRepo: IndustryRepo;
  readonly piRepo: PiRepo;
}): Promise<AlertSyncResult> {
  const checkedAt = clock.now().toISOString();
  const [preferences, colonies, staticData, jobs] = await Promise.all([
    alertRepo.getPreferences(),
    piRepo.listColonies(),
    piRepo.getStaticData(),
    industryRepo.listJobs(),
  ]);
  const candidates = generateAlertCandidates({
    colonies,
    jobs,
    staticData,
    preferences,
    now: checkedAt,
  });
  await alertRepo.upsertAlerts(candidates, checkedAt);
  return {
    preferences,
    alerts: await alertRepo.listAlerts(),
    checkedAt,
  };
}
