import { Link } from "react-router-dom";
import styles from "./IndustryScreen.module.css";

export function IndustryScreen() {
  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Read-only industry data</p>
        <h1 className={styles.pageTitle}>Industry</h1>
        <p className={styles.pageDescription}>
          Read-only industry and extraction records returned by ESI for your connected characters.
        </p>
      </header>
      <div className={styles.groups}>
        <section aria-labelledby="production-title" className={styles.group}>
          <h2 id="production-title">Production</h2>
          <p>Active industry jobs reported by ESI.</p>
          <nav aria-label="Industry job activities" className={styles.links}>
            <Link className={styles.featureLink} to="/industry/jobs/manufacturing">
              Industry jobs
              <span>Activity, status, facility, blueprint, and dates returned by ESI</span>
            </Link>
          </nav>
        </section>
        <section aria-labelledby="hauling-title" className={styles.group}>
          <h2 id="hauling-title">Hauling</h2>
          <Link className={styles.featureLink} to="/industry/courier">
            Courier contracts
            <span>Courier contracts returned by ESI</span>
          </Link>
        </section>
        <section aria-labelledby="extraction-title" className={styles.group}>
          <h2 id="extraction-title">Extraction</h2>
          <Link className={styles.featureLink} to="/industry/pi">
            Planetary industry
            <span>Observed planets, pins, links, and routes returned by ESI</span>
          </Link>
          <Link className={styles.featureLink} to="/industry/mining">
            Mining ledger
            <span>Mining ledger and corporation extraction data returned by ESI</span>
          </Link>
        </section>
      </div>
    </section>
  );
}
