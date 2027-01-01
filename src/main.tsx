import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppServicesProvider } from "./app/services";
import { App } from "./app/App";
import { createEsiCharacterSkillsRepo } from "./data/esi/characterSkillsRepo";
import { createEsiCharacterDetailsRepo } from "./data/esi/characterDetailsRepo";
import { createIndexedDbAlertRepository } from "./data/indexedDb/alertRepository";
import "./styles/tokens.css";

const rootElement = document.getElementById("root");
const clock = { now: () => new Date() };
const appServices = {
  characterSkills: createEsiCharacterSkillsRepo(clock),
  characterDetails: createEsiCharacterDetailsRepo(clock),
  alerts: createIndexedDbAlertRepository(),
  clock,
};

if (!rootElement) {
  throw new Error("The application root element is missing.");
}

createRoot(rootElement).render(
  <StrictMode>
    <AppServicesProvider services={appServices}>
      <App />
    </AppServicesProvider>
  </StrictMode>,
);
