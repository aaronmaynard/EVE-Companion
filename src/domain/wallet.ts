import type { JournalEntry, Wallet, WalletId, WalletJournalType } from "./models";

export interface WalletSummary {
  readonly totalHundredths: bigint;
  readonly characterHundredths: bigint;
  readonly corporationHundredths: bigint;
  readonly incomeHundredths: bigint;
  readonly spendingHundredths: bigint;
}

export interface JournalFilters {
  readonly walletId: WalletId | "all";
  readonly type: WalletJournalType | "all";
  readonly search: string;
  readonly from: string;
  readonly to: string;
}

export function summarizeWallets(
  wallets: readonly Wallet[],
  entries: readonly JournalEntry[],
): WalletSummary {
  const ownedWalletIds = new Set(wallets.map(({ id }) => id));
  let totalHundredths = 0n;
  let characterHundredths = 0n;
  let corporationHundredths = 0n;
  let incomeHundredths = 0n;
  let spendingHundredths = 0n;

  for (const wallet of wallets) {
    totalHundredths += wallet.balanceHundredths;
    if (wallet.ownerType === "character") {
      characterHundredths += wallet.balanceHundredths;
    } else {
      corporationHundredths += wallet.balanceHundredths;
    }
  }

  for (const entry of entries) {
    if (
      entry.counterpartWalletId !== null &&
      ownedWalletIds.has(entry.counterpartWalletId)
    ) {
      continue;
    }
    if (entry.amountHundredths > 0n) {
      incomeHundredths += entry.amountHundredths;
    } else {
      spendingHundredths += -entry.amountHundredths;
    }
  }

  return {
    totalHundredths,
    characterHundredths,
    corporationHundredths,
    incomeHundredths,
    spendingHundredths,
  };
}

export function filterJournalEntries(
  entries: readonly JournalEntry[],
  filters: JournalFilters,
): readonly JournalEntry[] {
  const search = filters.search.trim().toLocaleLowerCase();
  const from = filters.from ? Date.parse(`${filters.from}T00:00:00.000Z`) : null;
  const to = filters.to ? Date.parse(`${filters.to}T23:59:59.999Z`) : null;

  return entries.filter((entry) => {
    const time = Date.parse(entry.timestamp);
    return (
      (filters.walletId === "all" || entry.walletId === filters.walletId) &&
      (filters.type === "all" || entry.type === filters.type) &&
      (!search ||
        entry.description.toLocaleLowerCase().includes(search) ||
        entry.id.toLocaleLowerCase().includes(search)) &&
      (from === null || time >= from) &&
      (to === null || time <= to)
    );
  });
}

export function formatIsk(hundredths: bigint): string {
  const sign = hundredths < 0n ? "−" : "";
  const absolute = hundredths < 0n ? -hundredths : hundredths;
  const whole = absolute / 100n;
  const fraction = String(absolute % 100n).padStart(2, "0");
  return `${sign}${whole.toLocaleString("en-US")}.${fraction} ISK`;
}

export function createBalanceHistory(
  wallets: readonly Wallet[],
  entries: readonly JournalEntry[],
  days = 30,
): readonly { readonly date: string; readonly balanceHundredths: bigint }[] {
  const total = wallets.reduce((sum, wallet) => sum + wallet.balanceHundredths, 0n);
  const latestObservation = wallets.reduce(
    (latest, wallet) => Math.max(latest, Date.parse(wallet.observedAt)),
    0,
  );
  const anchor = new Date(latestObservation);
  const netByDate = new Map<string, bigint>();

  for (const entry of entries) {
    const date = entry.timestamp.slice(0, 10);
    netByDate.set(date, (netByDate.get(date) ?? 0n) + entry.amountHundredths);
  }

  const dates = Array.from({ length: days }, (_, index) => {
    const date = new Date(
      Date.UTC(
        anchor.getUTCFullYear(),
        anchor.getUTCMonth(),
        anchor.getUTCDate() - (days - index - 1),
      ),
    );
    return date.toISOString().slice(0, 10);
  });
  let balance = total;
  for (const date of [...dates].reverse()) {
    balance -= netByDate.get(date) ?? 0n;
  }
  return dates.map((date) => {
    balance += netByDate.get(date) ?? 0n;
    return { date, balanceHundredths: balance };
  });
}
