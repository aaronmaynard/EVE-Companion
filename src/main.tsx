import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppServicesProvider } from "./app/services";
import { App } from "./app/App";
import { createEsiCharacterSkillsRepo } from "./data/esi/characterSkillsRepo";
import "./styles/tokens.css";

const rootElement = document.getElementById("root");
const appServices = {
  characterSkills: createEsiCharacterSkillsRepo(),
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
