import { Link } from "react-router-dom";
import styles from "./IndustryScreen.module.css";

export function IndustryScreen() {
  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Read-only industry data</p>
        <h1 className={styles.pageTitle}>Industry</h1>
        <p className={styles.pageDescription}>
          Production, hauling, and extraction activity. No live ESI requests are made on this screen.
        </p>
      </header>
      <div className={styles.groups}>
        <section aria-labelledby="production-title" className={styles.group}>
          <h2 id="production-title">Production</h2>
          <p>Read-only demo job lists for manufacturing, research, copying, invention, and reactions.</p>
          <nav aria-label="Industry job activities" className={styles.links}>
            <Link className={styles.featureLink} to="/industry/jobs/manufacturing">
              Manufacturing
              <span>Blueprint runs and completion status</span>
            </Link>
            <Link className={styles.featureLink} to="/industry/jobs/research">
              Research
              <span>Research jobs and progress</span>
            </Link>
            <Link className={styles.featureLink} to="/industry/jobs/copying">
              Copying
              <span>Blueprint copying jobs</span>
            </Link>
            <Link className={styles.featureLink} to="/industry/jobs/invention">
              Invention
              <span>Invention jobs and paused work</span>
            </Link>
            <Link className={styles.featureLink} to="/industry/jobs/reactions">
              Reactions
              <span>Reaction jobs and completion status</span>
            </Link>
          </nav>
        </section>
        <section aria-labelledby="hauling-title" className={styles.group}>
          <h2 id="hauling-title">Hauling</h2>
          <Link className={styles.featureLink} to="/industry/courier">
            Courier contracts
            <span>Pending, active, and completed demo contracts</span>
          </Link>
        </section>
        <section aria-labelledby="extraction-title" className={styles.group}>
          <h2 id="extraction-title">Extraction</h2>
          <Link className={styles.featureLink} to="/industry/pi">
            Planetary industry
            <span>Open the demo colony inventory and production forecast</span>
          </Link>
          <Link className={styles.featureLink} to="/industry/mining">
            Mining ledger
            <span>Filter the synthetic mining history and estimated value</span>
          </Link>
        </section>
      </div>
    </section>
  );
}
