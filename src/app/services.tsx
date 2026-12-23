import { createContext, useContext, type ReactNode } from "react";
import type {
  CharacterSkillsRepo,
  AlertRepo,
  CharacterDetailsRepo,
} from "../data/ports/repositories";

interface AppServices {
  readonly characterSkills: CharacterSkillsRepo;
  readonly characterDetails: CharacterDetailsRepo;
  readonly alerts: AlertRepo;
}

const AppServicesContext = createContext<AppServices | null>(null);

export function AppServicesProvider({
  children,
  services,
}: {
  readonly children: ReactNode;
  readonly services: AppServices;
}) {
  return <AppServicesContext.Provider value={services}>{children}</AppServicesContext.Provider>;
}

export function useAppServices(): AppServices {
  const services = useContext(AppServicesContext);
  if (!services) {
    throw new Error("App services were not provided.");
  }
  return services;
}
