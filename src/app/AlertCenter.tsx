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
import { synchronizeAlerts } from "../application/alerts";
import type { AlertPreferences, AppAlert } from "../domain/models";
import { useAppServices } from "./services";

interface AlertCenterValue {
  readonly alerts: readonly AppAlert[];
  readonly preferences: AlertPreferences | null;
  readonly isLoading: boolean;
  readonly error: string | null;
  refresh(): Promise<void>;
  savePreferences(
    update: (current: AlertPreferences) => AlertPreferences,
  ): Promise<void>;
  reset(): Promise<boolean>;
}

const AlertCenterContext = createContext<AlertCenterValue | null>(null);
const refreshIntervalMs = 60_000;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "The alert center could not be updated.";
}

export function AlertCenterProvider({ children }: { readonly children: ReactNode }) {
  const { alerts: alertRepo, clock, industry, pi } = useAppServices();
  const [alerts, setAlerts] = useState<readonly AppAlert[]>([]);
  const [preferences, setPreferences] = useState<AlertPreferences | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const writeQueue = useRef(Promise.resolve());

  const refresh = useCallback(async () => {
    try {
      const result = await synchronizeAlerts({
        alertRepo,
        clock,
        industryRepo: industry,
        piRepo: pi,
      });
      setAlerts(result.alerts);
      setPreferences(result.preferences);
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setIsLoading(false);
    }
  }, [alertRepo, clock, industry, pi]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), refreshIntervalMs);
    return () => window.clearInterval(timer);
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
    () => ({ alerts, preferences, isLoading, error, refresh, savePreferences, reset }),
    [alerts, preferences, isLoading, error, refresh, savePreferences, reset],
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
