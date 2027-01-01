import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  AlertCandidate,
  AlertPreferences,
  AppAlert,
  DataSource,
} from "../domain/models";
import { useAppServices } from "./services";

interface AlertCenterValue {
  readonly alerts: readonly AppAlert[];
  readonly preferences: AlertPreferences | null;
  readonly isLoading: boolean;
  readonly error: string | null;
  refresh(): Promise<void>;
  replaceAlertsForSource(
    source: DataSource,
    candidates: readonly AlertCandidate[],
    createdAt: string,
  ): Promise<void>;
  savePreferences(
    update: (current: AlertPreferences) => AlertPreferences,
  ): Promise<void>;
  reset(): Promise<boolean>;
}

const AlertCenterContext = createContext<AlertCenterValue | null>(null);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The alert center could not be updated.";
}

export function AlertCenterProvider({ children }: { readonly children: ReactNode }) {
  const { alerts: alertRepo } = useAppServices();
  const [alerts, setAlerts] = useState<readonly AppAlert[]>([]);
  const [preferences, setPreferences] = useState<AlertPreferences | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const writeQueue = useRef(Promise.resolve());

  const refresh = useCallback(async () => {
    try {
      const [nextAlerts, nextPreferences] = await Promise.all([
        alertRepo.listAlerts(),
        alertRepo.getPreferences(),
      ]);
      setAlerts(nextAlerts);
      setPreferences(nextPreferences);
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setIsLoading(false);
    }
  }, [alertRepo]);

  const replaceAlertsForSource = useCallback(
    (source: DataSource, candidates: readonly AlertCandidate[], createdAt: string) => {
      const operation = writeQueue.current.then(async () => {
        try {
          await alertRepo.replaceAlertsForSource(source, candidates, createdAt);
          setAlerts(await alertRepo.listAlerts());
          setError(null);
        } catch (reason) {
          setError(errorMessage(reason));
        }
      });
      writeQueue.current = operation;
      return operation;
    },
    [alertRepo],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const savePreferences = useCallback(
    (update: (current: AlertPreferences) => AlertPreferences) => {
      const operation = writeQueue.current.then(async () => {
        try {
          const current = await alertRepo.getPreferences();
          await alertRepo.savePreferences(update(current));
          await refresh();
        } catch (reason) {
          setError(errorMessage(reason));
        }
      });
      writeQueue.current = operation;
      return operation;
    },
    [alertRepo, refresh],
  );

  const reset = useCallback(() => {
    const operation = writeQueue.current.then(async () => {
      try {
        await alertRepo.reset();
        setAlerts([]);
        setPreferences(await alertRepo.getPreferences());
        setError(null);
        return true;
      } catch (reason) {
        setError(errorMessage(reason));
        return false;
      }
    });
    writeQueue.current = operation.then(() => undefined);
    return operation;
  }, [alertRepo]);

  const value = useMemo(
    () => ({
      alerts,
      preferences,
      isLoading,
      error,
      refresh,
      replaceAlertsForSource,
      savePreferences,
      reset,
    }),
    [alerts, preferences, isLoading, error, refresh, replaceAlertsForSource, savePreferences, reset],
  );

  return <AlertCenterContext.Provider value={value}>{children}</AlertCenterContext.Provider>;
}

export function useAlertCenter(): AlertCenterValue {
  const value = useContext(AlertCenterContext);
  if (!value) {
    throw new Error("The alert center was not provided.");
  }
  return value;
}
