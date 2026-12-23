import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { JournalEntry, Wallet, WalletJournalType } from "../../domain/models";
import {
  createBalanceHistory,
  filterJournalEntries,
  formatIsk,
  summarizeWallets,
  type JournalFilters,
} from "../../domain/wallet";
import { useAppServices } from "../../app/services";
import styles from "./WalletScreen.module.css";

type WalletTab = "overview" | "wallets" | "transactions";
const rowHeight = 64;

const journalTypeLabels: Record<WalletJournalType, string> = {
  bounty: "Bounty",
  industry: "Industry",
  market: "Market",
  mission: "Mission",
  other: "Other",
  transfer: "Transfer",
};

function BalanceHistory({
  wallets,
  entries,
}: {
  readonly wallets: readonly Wallet[];
  readonly entries: readonly JournalEntry[];
}) {
  const history = createBalanceHistory(wallets, entries);
  const balances = history.map(({ balanceHundredths }) => balanceHundredths);
  const minimum = balances.reduce((min, value) => (value < min ? value : min), balances[0] ?? 0n);
  const maximum = balances.reduce((max, value) => (value > max ? value : max), balances[0] ?? 0n);
  const range = maximum - minimum || 1n;
  const points = balances
    .map((balance, index) => {
      const x = (index / Math.max(balances.length - 1, 1)) * 100;
      const proportion = Number(((balance - minimum) * 10_000n) / range) / 10_000;
      const y = 38 - proportion * 34;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <figure className={styles.chart}>
      <figcaption className={styles.chartCaption}>
        <span>30-day balance history</span>
        <span>{formatIsk(history.at(-1)?.balanceHundredths ?? 0n)}</span>
      </figcaption>
      <svg
        aria-label="Thirty-day wallet balance history"
        className={styles.chartSvg}
        preserveAspectRatio="none"
        role="img"
        viewBox="0 0 100 40"
      >
        <polyline className={styles.chartLine} points={points} />
      </svg>
      <div aria-hidden="true" className={styles.chartDates}>
        <span>{history[0]?.date}</span>
        <span>{history.at(-1)?.date}</span>
      </div>
    </figure>
  );
}

function VirtualJournalTable({ entries }: { readonly entries: readonly JournalEntry[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const viewportHeight = 360;
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - 5);
  const visibleCount = Math.ceil(viewportHeight / rowHeight) + 10;
  const end = Math.min(entries.length, start + visibleCount);
  const visibleEntries = entries.slice(start, end);

  return (
    <div
      aria-label="Journal transactions"
      className={styles.tableScroller}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      ref={containerRef}
      role="region"
      tabIndex={0}
    >
      <table aria-rowcount={entries.length + 1} className={styles.transactionTable}>
        <thead>
          <tr aria-rowindex={1}>
            <th scope="col">Date</th>
            <th scope="col">Description</th>
            <th scope="col">Type</th>
            <th className={styles.amountCell} scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {start > 0 && (
            <tr aria-hidden="true">
              <td colSpan={4} style={{ height: start * rowHeight, padding: 0 }} />
            </tr>
          )}
          {visibleEntries.map((entry, index) => (
            <tr aria-rowindex={start + index + 2} key={entry.id}>
              <td>{new Date(entry.timestamp).toLocaleDateString()}</td>
              <td className={styles.descriptionCell} title={entry.description}>
                {entry.description}
              </td>
              <td>{journalTypeLabels[entry.type]}</td>
              <td className={`${styles.amountCell} ${entry.amountHundredths < 0n ? styles.negative : styles.positive}`}>
                {formatIsk(entry.amountHundredths)}
              </td>
            </tr>
          ))}
          {end < entries.length && (
            <tr aria-hidden="true">
              <td colSpan={4} style={{ height: (entries.length - end) * rowHeight, padding: 0 }} />
            </tr>
          )}
          {entries.length === 0 && (
            <tr>
              <td className={styles.emptyState} colSpan={4}>No transactions match these filters.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function WalletList({ wallets }: { readonly wallets: readonly Wallet[] }) {
  const characterWallets = wallets.filter(({ ownerType }) => ownerType === "character");
  const corporationWallets = wallets.filter(({ ownerType }) => ownerType === "corporation");

  return (
    <div className={styles.walletGroups}>
      <section aria-labelledby="character-wallets">
        <h2 className={styles.sectionTitle} id="character-wallets">Character wallets</h2>
        <ul className={styles.walletList}>
          {characterWallets.map((wallet) => (
            <WalletRow key={wallet.id} wallet={wallet} />
          ))}
        </ul>
      </section>
      <section aria-labelledby="corporation-wallets">
        <h2 className={styles.sectionTitle} id="corporation-wallets">Corporation divisions</h2>
        <ul className={styles.walletList}>
          {corporationWallets.map((wallet) => (
            <WalletRow key={wallet.id} wallet={wallet} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function WalletRow({ wallet }: { readonly wallet: Wallet }) {
  return (
    <li className={styles.walletRow}>
      <div className={styles.walletIdentity}>
        <span aria-hidden="true" className={styles.walletAvatar}>
          {wallet.ownerName.slice(0, 1).toUpperCase()}
        </span>
        <div>
        <Link className={styles.walletLink} to={`/wallet/${wallet.id}`}>{wallet.name}</Link>
        <p className={styles.walletOwner}>{wallet.ownerName}</p>
        </div>
      </div>
      <strong>{formatIsk(wallet.balanceHundredths)}</strong>
    </li>
  );
}

export function WalletScreen() {
  const { walletId } = useParams();
  const { wallets: walletRepo } = useAppServices();
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  const [entries, setEntries] = useState<readonly JournalEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<WalletTab>("overview");
  const [filters, setFilters] = useState<JournalFilters>({
    walletId: "all",
    type: "all",
    search: "",
    from: "",
    to: "",
  });

  useEffect(() => {
    let active = true;
    Promise.all([walletRepo.listWallets(), walletRepo.listJournalEntries()])
      .then(([nextWallets, nextEntries]) => {
        if (active) {
          setWallets(nextWallets);
          setEntries(nextEntries);
          setError(null);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Wallet data could not be loaded.");
        }
      });
    return () => {
      active = false;
    };
  }, [walletRepo]);

  const filteredEntries = useMemo(
    () => filterJournalEntries(entries, filters),
    [entries, filters],
  );
  const selectedWallet = walletId ? wallets.find((wallet) => wallet.id === walletId) : null;
  const summary = summarizeWallets(wallets, entries);
  const isDetail = walletId !== undefined;

  function updateFilter<K extends keyof JournalFilters>(key: K, value: JournalFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  if (error) {
    return <p className={styles.error} role="alert">Wallet data could not be loaded: {error}</p>;
  }

  if (!wallets.length) {
    return <p aria-live="polite" className={styles.loading}>Loading wallet data…</p>;
  }

  if (isDetail && !selectedWallet) {
    return (
      <section className={styles.page}>
        <p className={styles.eyebrow}>Wallet detail</p>
        <h1 className={styles.pageTitle}>Wallet not found</h1>
        <Link className={styles.backLink} to="/wallet">Back to wallet overview</Link>
      </section>
    );
  }

  if (selectedWallet) {
    const walletEntries = entries.filter((entry) => entry.walletId === selectedWallet.id);
    const walletSummary = summarizeWallets(wallets, walletEntries);
    return (
      <section className={styles.page}>
        <Link className={styles.backLink} to="/wallet">Back to wallet overview</Link>
        <header className={styles.header}>
          <p className={styles.eyebrow}>{selectedWallet.ownerType} wallet</p>
          <h1 className={styles.pageTitle}>{selectedWallet.ownerName} · {selectedWallet.name}</h1>
          <p className={styles.balance}>{formatIsk(selectedWallet.balanceHundredths)}</p>
        </header>
        <section aria-label="Wallet income and spending" className={styles.cashflowGrid}>
          <Metric label="Income" value={formatIsk(walletSummary.incomeHundredths)} />
          <Metric label="Spending" value={formatIsk(walletSummary.spendingHundredths)} />
        </section>
        <BalanceHistory entries={walletEntries} wallets={[selectedWallet]} />
        <h2 className={styles.sectionTitle}>Journal entries</h2>
        <VirtualJournalTable entries={walletEntries} />
      </section>
    );
  }

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Demo data · Read-only</p>
        <h1 className={styles.pageTitle}>Wallet</h1>
        <p className={styles.pageDescription}>
          Balances and journal activity across your characters and corporation.
        </p>
      </header>

      <div aria-label="Wallet sections" className={styles.tabs} role="tablist">
        {(["overview", "wallets", "transactions"] as const).map((nextTab) => (
          <button
            aria-controls="wallet-panel"
            aria-selected={tab === nextTab}
            className={styles.tab}
            id={`wallet-tab-${nextTab}`}
            key={nextTab}
            onClick={() => setTab(nextTab)}
            role="tab"
            type="button"
          >
            {nextTab[0].toUpperCase() + nextTab.slice(1)}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div aria-labelledby="wallet-tab-overview" id="wallet-panel" role="tabpanel">
          <section aria-label="Combined wallet balances" className={styles.balanceGrid}>
            <Metric label="Combined balance" value={formatIsk(summary.totalHundredths)} />
            <Metric label="Character wallets" value={formatIsk(summary.characterHundredths)} />
            <Metric label="Corporation wallets" value={formatIsk(summary.corporationHundredths)} />
          </section>
          <section aria-label="Thirty-day journal totals" className={styles.cashflowGrid}>
            <Metric label="Income" value={formatIsk(summary.incomeHundredths)} />
            <Metric label="Spending" value={formatIsk(summary.spendingHundredths)} />
          </section>
          <BalanceHistory entries={entries} wallets={wallets} />
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Wallets</h2>
            <button className={styles.textButton} onClick={() => setTab("wallets")} type="button">
              View all
            </button>
          </div>
          <WalletList wallets={wallets} />
        </div>
      )}

      {tab === "wallets" && (
        <div aria-labelledby="wallet-tab-wallets" id="wallet-panel" role="tabpanel">
          <WalletList wallets={wallets} />
        </div>
      )}

      {tab === "transactions" && (
        <div aria-labelledby="wallet-tab-transactions" id="wallet-panel" role="tabpanel">
          <div className={styles.filters}>
            <label>
              Wallet
              <select
                onChange={(event) => updateFilter("walletId", event.target.value)}
                value={filters.walletId}
              >
                <option value="all">All wallets</option>
                {wallets.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.ownerName} · {wallet.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Type
              <select
                onChange={(event) =>
                  updateFilter("type", event.target.value as JournalFilters["type"])
                }
                value={filters.type}
              >
                <option value="all">All types</option>
                {Object.entries(journalTypeLabels).map(([type, label]) => (
                  <option key={type} value={type}>{label}</option>
                ))}
              </select>
            </label>
            <label className={styles.searchFilter}>
              Search
              <input
                onChange={(event) => updateFilter("search", event.target.value)}
                placeholder="Description or ID"
                type="search"
                value={filters.search}
              />
            </label>
            <label>
              From
              <input
                onChange={(event) => updateFilter("from", event.target.value)}
                type="date"
                value={filters.from}
              />
            </label>
            <label>
              To
              <input
                onChange={(event) => updateFilter("to", event.target.value)}
                type="date"
                value={filters.to}
              />
            </label>
          </div>
          <p aria-live="polite" className={styles.resultCount}>
            {filteredEntries.length.toLocaleString()} of {entries.length.toLocaleString()} entries
          </p>
          <VirtualJournalTable
            entries={filteredEntries}
            key={`${filters.walletId}:${filters.type}:${filters.search}:${filters.from}:${filters.to}`}
          />
        </div>
      )}
    </section>
  );
}

function Metric({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className={styles.metric}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
