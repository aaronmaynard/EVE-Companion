import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { CharacterDetailRecord } from "../../data/ports/repositories";
import { formatIsk } from "../../domain/wallet";
import { useLiveCharacterPanels, type LiveCharacterPanelEntry } from "../characters/useLiveCharacterPanels";
import { EveImage } from "../../ui/EveImage";
import styles from "./WalletScreen.module.css";

type WalletTab = "overview" | "wallets" | "transactions";
type OwnerFilter = "all" | string;

interface WalletItem {
  readonly record: CharacterDetailRecord;
  readonly entry: LiveCharacterPanelEntry;
  readonly ownerName: string;
}

interface JournalItem extends WalletItem {
  readonly walletKey: string;
}

function field(record: CharacterDetailRecord, label: string): string {
  return record.entries.find((entry) => entry.label === label)?.value ?? "Not reported";
}

function ownerName(record: CharacterDetailRecord, entry: LiveCharacterPanelEntry): string {
  if (record.ownerType === "corporation") {
    return entry.profile?.corporationName ?? `Corporation ${entry.profile?.corporationId ?? ""}`;
  }
  return entry.profile?.characterName ?? entry.session.characterName;
}

function walletKey(record: CharacterDetailRecord): string {
  return record.ownerType === "corporation"
    ? `corporation:${record.groupId}:${record.divisionId ?? ""}`
    : `character:${record.groupId}`;
}

function uniqueRecords(
  entries: readonly LiveCharacterPanelEntry[],
  kind: "wallet" | "journal",
): WalletItem[] {
  const seen = new Set<string>();
  const items: WalletItem[] = [];
  for (const entry of entries) {
    for (const record of entry.panel?.records ?? []) {
      if (record.kind !== kind) continue;
      const dedupeKey = kind === "wallet"
        ? record.ownerType === "corporation"
          ? `${kind}:${record.groupId}:${record.divisionId ?? record.recordId ?? record.title}`
          : `${kind}:${record.groupId}:${record.recordId ?? record.title}`
        : `${kind}:${record.ownerType}:${record.groupId}:${record.divisionId ?? ""}:${record.recordId ?? record.title}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      items.push({ record, entry, ownerName: ownerName(record, entry) });
    }
  }
  return items;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function displayType(value: string): string {
  return value.replaceAll("_", " ");
}

function TransactionCard({ item }: { readonly item: JournalItem }) {
  const { record } = item;
  const amount = record.amountHundredths;
  const date = field(record, "Date");
  return (
    <article className={styles.transaction}>
      <div className={styles.transactionMain}>
        <div className={styles.transactionText}>
          <h3>{displayType(field(record, "Type"))}</h3>
          <p>{field(record, "Description")}</p>
          <small>{item.ownerName} · {formatDate(date)}</small>
        </div>
        <strong className={amount !== undefined && amount < 0n ? styles.negative : styles.positive}>
          {amount === undefined ? field(record, "Amount") : formatIsk(amount)}
        </strong>
      </div>
      <details>
        <summary>Transaction details</summary>
        <dl className={styles.details}>
          <div><dt>Entry ID</dt><dd>{record.recordId ?? record.title}</dd></div>
          <div><dt>First party</dt><dd>{field(record, "First party ID")}</dd></div>
          <div><dt>Second party</dt><dd>{field(record, "Second party ID")}</dd></div>
          <div><dt>Context</dt><dd>{field(record, "Context ID")}</dd></div>
        </dl>
      </details>
    </article>
  );
}

function WalletTile({
  item,
  onSelect,
}: {
  readonly item: WalletItem;
  readonly onSelect: () => void;
}) {
  const { record } = item;
  const division = record.divisionId;
  const label = record.ownerType === "corporation"
    ? `Division ${division ?? ""}`
    : "Character wallet";
  const imageOwnerId = record.groupId;
  const imageSource = imageOwnerId
    ? record.ownerType === "corporation"
      ? `https://images.evetech.net/corporations/${encodeURIComponent(imageOwnerId)}/logo?size=64`
      : `https://images.evetech.net/characters/${encodeURIComponent(imageOwnerId)}/portrait?size=64`
    : undefined;
  const imageAlt = record.ownerType === "corporation"
    ? `${item.ownerName} corporation logo`
    : `${item.ownerName} character portrait`;
  return (
    <button className={styles.walletTile} onClick={onSelect} type="button">
      <EveImage
        alt={imageAlt}
        className={styles.walletIcon}
        fallback={item.ownerName.slice(0, 1)}
        fallbackClassName={styles.walletIconFallback}
        src={imageSource}
      />
      <span className={styles.walletIdentity}>
        <strong>{label}</strong>
        <small>{item.ownerName}</small>
      </span>
      <span className={styles.walletBalance}>
        {record.amountHundredths === undefined
          ? field(record, "Balance")
          : formatIsk(record.amountHundredths)}
      </span>
    </button>
  );
}

function Metrics({
  wallets,
  corporationWallets,
}: {
  readonly wallets: readonly WalletItem[];
  readonly corporationWallets: readonly WalletItem[];
}) {
  const sumReportedBalances = (items: readonly WalletItem[]): bigint | null => {
    const balances = items.flatMap(({ record }) =>
      record.amountHundredths === undefined ? [] : [record.amountHundredths],
    );
    return balances.length > 0
      ? balances.reduce((sum, balance) => sum + balance, 0n)
      : null;
  };
  const characterTotal = sumReportedBalances(
    wallets.filter(({ record }) => record.ownerType === "character"),
  );
  const corporationTotal = sumReportedBalances(corporationWallets);
  const totalReported = sumReportedBalances(wallets);
  return (
    <div className={styles.metricGrid}>
      <div className={styles.metric}>
        <span>Character wallets</span>
        <strong>{characterTotal === null ? "Not available" : formatIsk(characterTotal)}</strong>
      </div>
      <div className={styles.metric}>
        <span>Corporation divisions returned</span>
        <strong>{corporationTotal === null ? "Not available" : formatIsk(corporationTotal)}</strong>
      </div>
      <div className={styles.metric}>
        <span>Total reported</span>
        <strong>{totalReported === null ? "Not available" : formatIsk(totalReported)}</strong>
      </div>
    </div>
  );
}

export function WalletScreen() {
  const state = useLiveCharacterPanels("wallet");
  const [tab, setTab] = useState<WalletTab>("overview");
  const [selectedWalletKey, setSelectedWalletKey] = useState<string | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(30);
  const entries = useMemo(() => state.status === "ready" ? state.entries : [], [state]);
  const wallets = useMemo(() => uniqueRecords(entries, "wallet"), [entries]);
  const journals = useMemo(
    () => uniqueRecords(entries, "journal").map((item) => ({
      ...item,
      walletKey: walletKey(item.record),
    })),
    [entries],
  );
  const selectedWallet = wallets.find(({ record }) => walletKey(record) === selectedWalletKey);
  const selectedWalletJournal = selectedWallet
    ? journals.filter((item) => walletKey(item.record) === selectedWalletKey)
    : [];
  const journalTypes = [...new Set(journals.map(({ record }) => field(record, "Type")))]
    .filter((type) => type !== "Not reported")
    .sort((left, right) => left.localeCompare(right));
  const filteredJournals = journals
    .filter(({ record, ownerName: name }) => {
      const matchesOwner = ownerFilter === "all" || walletKey(record) === ownerFilter;
      const matchesType = typeFilter === "all" || field(record, "Type") === typeFilter;
      const searchText = `${name} ${record.title} ${record.entries.map((entry) => entry.value).join(" ")}`
        .toLocaleLowerCase();
      return matchesOwner && matchesType && searchText.includes(search.toLocaleLowerCase());
    })
    .sort((left, right) => Date.parse(field(right.record, "Date")) - Date.parse(field(left.record, "Date")));
  const recentJournals = [...journals]
    .sort((left, right) => Date.parse(field(right.record, "Date")) - Date.parse(field(left.record, "Date")))
    .slice(0, 4);
  const characterWallets = wallets.filter(({ record }) => record.ownerType === "character");
  const corporationWallets = wallets.filter(({ record }) => record.ownerType === "corporation");

  function renderTransactions(items: readonly JournalItem[], limit: number) {
    const displayed = items.slice(0, limit);
    return (
      <>
        {displayed.length > 0 ? (
          <div className={styles.transactionList}>
            {displayed.map(({ record, ...item }) => (
              <TransactionCard key={`${record.ownerType}-${record.groupId}-${record.recordId}`} item={{ record, ...item }} />
            ))}
          </div>
        ) : (
          <p className={styles.empty}>No journal entries match these filters.</p>
        )}
        {displayed.length < items.length && (
          <button
            className={styles.moreButton}
            onClick={() => setVisibleCount((count) => count + 30)}
            type="button"
          >
            Show more transactions ({items.length - displayed.length} remaining)
          </button>
        )}
      </>
    );
  }

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>Live ESI data · Read-only</p>
        <h1 className={styles.pageTitle}>Wallet</h1>
        <p className={styles.pageDescription}>
          Wallet summaries, character wallets, corporation divisions, and transaction history returned by ESI.
        </p>
      </header>
      {state.status === "loading" && (
        <p aria-live="polite" className={styles.stateMessage}>Loading connected characters…</p>
      )}
      {state.status === "error" && (
        <p className={styles.error} role="alert">Wallet data could not be loaded: {state.error}</p>
      )}
      {state.status === "ready" && entries.length === 0 && (
        <p className={styles.stateMessage}>
          No characters are connected. <Link to="/characters">Connect a character</Link> to load wallet data.
        </p>
      )}
      {state.status === "ready" && entries.length > 0 && (
        <>
          {entries.flatMap((entry) => entry.panel?.warnings ?? []).length > 0 && (
            <div className={styles.warnings} role="status">
              {entries.flatMap((entry) => entry.panel?.warnings ?? []).map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          )}
          {entries.some((entry) => entry.error) && (
            <div className={styles.warnings} role="alert">
              {entries.filter((entry) => entry.error).map((entry) => (
                <p key={entry.session.characterId}>
                  {entry.session.characterName}: {entry.error}
                  {" "}<Link to={`/characters/${entry.session.characterId}`}>Reconnect or review access</Link>
                </p>
              ))}
            </div>
          )}
          <div aria-label="Wallet sections" className={styles.tabs} role="tablist">
            {(["overview", "wallets", "transactions"] as const).map((nextTab) => (
              <button
                aria-selected={tab === nextTab}
                className={tab === nextTab ? styles.activeTab : styles.tab}
                key={nextTab}
                onClick={() => {
                  setTab(nextTab);
                  setSelectedWalletKey(null);
                }}
                role="tab"
                type="button"
              >
                {nextTab[0].toUpperCase() + nextTab.slice(1)}
              </button>
            ))}
          </div>
          {selectedWallet ? (
            <section className={styles.window}>
              <button className={styles.backButton} onClick={() => setSelectedWalletKey(null)} type="button">
                ‹ Back to wallets
              </button>
              <h2>{selectedWallet.record.ownerType === "corporation" ? `Division ${selectedWallet.record.divisionId}` : "Character wallet"}</h2>
              <p className={styles.ownerLine}>{selectedWallet.ownerName}</p>
              <strong className={styles.largeBalance}>
                {selectedWallet.record.amountHundredths === undefined
                  ? field(selectedWallet.record, "Balance")
                  : formatIsk(selectedWallet.record.amountHundredths)}
              </strong>
              <h3 className={styles.sectionTitle}>Recent transactions</h3>
              {renderTransactions(selectedWalletJournal, visibleCount)}
            </section>
          ) : tab === "overview" ? (
            <div role="tabpanel">
              <Metrics corporationWallets={corporationWallets} wallets={wallets} />
              {corporationWallets.length === 0 && entries.some((entry) =>
                entry.panel?.warnings.some((warning) => warning.includes("Corporation")),
              ) && (
                <p className={styles.note}>
                  Corporation balances are unavailable for one or more characters. Check the per-character access warnings above.
                </p>
              )}
              <section className={styles.window}>
                <div className={styles.windowHeading}>
                  <h2>Wallets</h2>
                  <button className={styles.textButton} onClick={() => setTab("wallets")} type="button">
                    View all
                  </button>
                </div>
                <div className={styles.walletGrid}>
                  {wallets.slice(0, 6).map((item) => (
                    <WalletTile
                      item={item}
                      key={item.record.recordId ?? item.record.title}
                      onSelect={() => setSelectedWalletKey(walletKey(item.record))}
                    />
                  ))}
                </div>
                {wallets.length === 0 && <p className={styles.empty}>ESI returned no wallet balances.</p>}
              </section>
              <section className={styles.window}>
                <h2>Recent transactions</h2>
                {renderTransactions(recentJournals, 4)}
                {journals.length > 4 && (
                  <button className={styles.textButton} onClick={() => setTab("transactions")} type="button">
                    View all transactions
                  </button>
                )}
              </section>
            </div>
          ) : tab === "wallets" ? (
            <div role="tabpanel" className={styles.walletSections}>
              <section className={styles.window}>
                <h2>Character wallets</h2>
                <div className={styles.walletGrid}>
                  {characterWallets.map((item) => (
                    <WalletTile
                      item={item}
                      key={item.record.recordId ?? item.record.title}
                      onSelect={() => setSelectedWalletKey(walletKey(item.record))}
                    />
                  ))}
                </div>
                {characterWallets.length === 0 && <p className={styles.empty}>No character wallets returned.</p>}
              </section>
              <section className={styles.window}>
                <h2>Corporation divisions</h2>
                <div className={styles.walletGrid}>
                  {corporationWallets.map((item) => (
                    <WalletTile
                      item={item}
                      key={item.record.recordId ?? item.record.title}
                      onSelect={() => setSelectedWalletKey(walletKey(item.record))}
                    />
                  ))}
                </div>
                {corporationWallets.length === 0 && <p className={styles.empty}>No corporation wallets returned.</p>}
              </section>
            </div>
          ) : (
            <section role="tabpanel" className={styles.window}>
              <div className={styles.filters}>
                <label>
                  Wallet
                  <select value={ownerFilter} onChange={(event) => {
                    setOwnerFilter(event.target.value);
                    setVisibleCount(30);
                  }}>
                    <option value="all">All wallets</option>
                    {wallets.map((item) => (
                      <option key={walletKey(item.record)} value={walletKey(item.record)}>
                        {item.ownerName} · {item.record.ownerType === "corporation" ? `Division ${item.record.divisionId}` : "Character wallet"}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Type
                  <select value={typeFilter} onChange={(event) => {
                    setTypeFilter(event.target.value);
                    setVisibleCount(30);
                  }}>
                    <option value="all">All types</option>
                    {journalTypes.map((type) => (
                      <option key={type} value={type}>{displayType(type)}</option>
                    ))}
                  </select>
                </label>
                <label className={styles.searchLabel}>
                  Search transactions
                  <input value={search} onChange={(event) => {
                    setSearch(event.target.value);
                    setVisibleCount(30);
                  }} type="search" placeholder="Type, description, or wallet" />
                </label>
              </div>
              <p className={styles.resultCount}>
                Showing {Math.min(visibleCount, filteredJournals.length)} of {filteredJournals.length} matching transactions
              </p>
              {renderTransactions(filteredJournals, visibleCount)}
            </section>
          )}
        </>
      )}
    </section>
  );
}
