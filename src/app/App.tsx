import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { AppShell } from "./AppShell";
import { CharacterConnections } from "../features/characters/CharacterConnections";
import { CharacterDetailsScreen } from "../features/characters/CharacterDetailsScreen";
import { IndustryScreen } from "../features/industry/IndustryScreen";
import {
  CourierContractsScreen,
  IndustryJobsScreen,
  MiningLedgerScreen,
} from "../features/industry/IndustryListsScreen";
import { PlanetaryIndustryScreen } from "../features/pi/PlanetaryIndustryScreen";
import { WalletScreen } from "../features/wallet/WalletScreen";
import { NotificationsScreen } from "../features/notifications/NotificationsScreen";
import { SettingsScreen } from "../features/settings/SettingsScreen";
import { sections, type Section } from "./sections";
import styles from "./AppShell.module.css";

function CharacterDetailsRoute() {
  const { characterId = "" } = useParams();
  return <CharacterDetailsScreen characterId={characterId} key={characterId} />;
}

function SectionScreen({ section }: { section: Section }) {
  return (
    <>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>
          {section.path === "/characters" ? "Read-only live data" : "EVE Companion"}
        </p>
        <h1 className={styles.pageTitle}>{section.label}</h1>
        <p className={styles.pageDescription}>{section.description}</p>
      </header>
      <section aria-labelledby="foundation-panel-title" className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle} id="foundation-panel-title">
            {section.path === "/characters" ? "Character skills" : "App shell ready"}
          </h2>
          <span className={styles.panelLabel}>Read-only</span>
        </div>
        {section.path === "/characters" ? (
          <CharacterConnections />
        ) : (
          <>
            <p className={styles.panelCopy}>
              Connect an EVE character to view live, read-only character information.
            </p>
            <p className={styles.panelCopy}>
              Character data is requested from ESI only after a character is connected.
            </p>
          </>
        )}
      </section>
    </>
  );
}

export function ApplicationRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />} path="/">
        <Route element={<Navigate replace to="/wallet" />} index />
        <Route element={<WalletScreen />} path="wallet" />
        <Route element={<WalletScreen />} path="wallet/:walletId" />
        <Route element={<IndustryScreen />} path="industry" />
        <Route element={<IndustryJobsScreen />} path="industry/jobs/:activity" />
        <Route element={<CourierContractsScreen />} path="industry/courier" />
        <Route element={<MiningLedgerScreen />} path="industry/mining" />
        <Route element={<NotificationsScreen />} path="notifications" />
        <Route element={<SettingsScreen />} path="settings" />
        <Route element={<PlanetaryIndustryScreen />} path="industry/pi" />
        <Route element={<PlanetaryIndustryScreen />} path="industry/pi/:characterId" />
        <Route element={<PlanetaryIndustryScreen />} path="industry/pi/:characterId/:planetId" />
        <Route element={<CharacterDetailsRoute />} path="characters/:characterId" />
        {sections
          .filter(
            (section) =>
              section.path !== "/wallet" &&
              section.path !== "/industry" &&
              section.path !== "/notifications" &&
              section.path !== "/settings",
          )
          .map((section) => (
          <Route
            element={<SectionScreen section={section} />}
            key={section.path}
            path={section.path.slice(1)}
          />
          ))}
        <Route element={<Navigate replace to="/wallet" />} path="*" />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ApplicationRoutes />
    </BrowserRouter>
  );
}
