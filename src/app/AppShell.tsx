import { Link, NavLink, Outlet } from "react-router-dom";
import { AlertCenterProvider } from "./AlertCenter";
import { sections } from "./sections";
import { Icon } from "../ui/Icon";
import styles from "./AppShell.module.css";

const appName = "Eagle Company's Mobile Companion";

export function AppShell() {
  return (
    <AlertCenterProvider>
      <div className={styles.shell}>
        <a className={styles.skipLink} href="#main-content">
          Skip to content
        </a>
        <header className={styles.header}>
          <Link aria-label={appName} className={styles.brand} to="/wallet">
            <img alt="" className={styles.brandLogo} src={`${import.meta.env.BASE_URL}corporation-logo.png`} />
            <span>{appName}</span>
          </Link>
          <span className={styles.readOnly}>Unofficial · Read-only</span>
        </header>
        <div className={styles.frame}>
          <nav aria-label="Primary navigation" className={styles.navigation}>
            {sections.map((section) => (
              <NavLink
                className={({ isActive }) =>
                  [styles.navLink, isActive ? styles.active : ""].filter(Boolean).join(" ")
                }
                key={section.path}
                to={section.path}
              >
                <Icon className={styles.navIcon} name={section.icon} />
                <span>{section.label}</span>
              </NavLink>
            ))}
          </nav>
          <main className={styles.main} id="main-content">
            <Outlet />
          </main>
        </div>
      </div>
    </AlertCenterProvider>
  );
}
