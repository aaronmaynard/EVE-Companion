import { createContext, useContext, type ReactNode } from "react";
import type {
  CharacterRepo,
  CharacterSkillsRepo,
  Clock,
  AlertRepo,
  CharacterDetailsRepo,
  IndustryRepo,
  PiRepo,
  WalletRepo,
} from "../data/ports/repositories";

interface AppServices {
  readonly characters: CharacterRepo;
  readonly characterSkills: CharacterSkillsRepo;
  readonly characterDetails: CharacterDetailsRepo;
  readonly clock: Clock;
  readonly alerts: AlertRepo;
  readonly industry: IndustryRepo;
  readonly pi: PiRepo;
  readonly wallets: WalletRepo;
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
