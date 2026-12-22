import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./AppShell";
import { CharacterConnections } from "../features/characters/CharacterConnections";
import { sections, type Section } from "./sections";
import styles from "./AppShell.module.css";

function SectionScreen({ section }: { section: Section }) {
  return (
    <>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>
          {section.path === "/characters" ? "Read-only live data" : "M1 Foundation"}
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
              This screen is a foundation placeholder. Feature data and interactions belong to later milestones.
            </p>
            <p className={styles.panelCopy}>
              No live ESI requests are made on this screen.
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
        {sections.map((section) => (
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
