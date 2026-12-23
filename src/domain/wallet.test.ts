import { describe, expect, it } from "vitest";
import type { JournalEntry, Wallet } from "./models";
import { filterJournalEntries, formatIsk, summarizeWallets } from "./wallet";

const wallet = (
  id: string,
  ownerType: Wallet["ownerType"],
  balanceHundredths: bigint,
): Wallet => ({
  id,
  ownerId: id,
  ownerName: id,
  ownerType,
  name: "Test wallet",
  division: null,
  balanceHundredths,
  observedAt: "2026-12-22T12:00:00.000Z",
  source: "demo",
});

const entry = (
  id: string,
  walletId: string,
  amountHundredths: bigint,
  type: JournalEntry["type"],
  description: string,
  counterpartWalletId: string | null = null,
): JournalEntry => ({
  id,
  walletId,
  timestamp: "2026-12-22T12:00:00.000Z",
  type,
  description,
  amountHundredths,
  counterpartWalletId,
  observedAt: "2026-12-22T12:00:00.000Z",
  source: "demo",
});

describe("wallet domain", () => {
  it("sums wallet balances exactly to hundredths and separates owners", () => {
    const summary = summarizeWallets(
      [wallet("character-1", "character", 10_001n), wallet("corp-1", "corporation", 20_099n)],
      [],
    );

    expect(summary.totalHundredths).toBe(30_100n);
    expect(summary.characterHundredths).toBe(10_001n);
    expect(summary.corporationHundredths).toBe(20_099n);
    expect(formatIsk(summary.totalHundredths)).toBe("301.00 ISK");
  });

  it("excludes transfers between owned wallets from income and spending", () => {
    const summary = summarizeWallets(
      [wallet("one", "character", 0n), wallet("two", "corporation", 0n)],
      [
        entry("owned-out", "one", -900n, "transfer", "Internal transfer", "two"),
        entry("owned-in", "two", 900n, "transfer", "Internal transfer", "one"),
        entry("external-in", "one", 1_234n, "bounty", "Bounty"),
        entry("external-out", "two", -678n, "market", "Purchase"),
      ],
    );

    expect(summary.incomeHundredths).toBe(1_234n);
    expect(summary.spendingHundredths).toBe(678n);
  });

  it("applies wallet, type, text, and date filters together", () => {
    const entries = [
      entry("match", "wallet-a", 100n, "market", "Plex sale"),
      entry("wrong-wallet", "wallet-b", 200n, "market", "Plex sale"),
      entry("wrong-type", "wallet-a", 300n, "bounty", "Plex sale"),
      {
        ...entry("wrong-date", "wallet-a", 400n, "market", "Plex sale"),
        timestamp: "2026-12-20T12:00:00.000Z",
      },
    ];

    expect(
      filterJournalEntries(entries, {
        walletId: "wallet-a",
        type: "market",
        search: "plex",
        from: "2026-12-22",
        to: "2026-12-22",
      }).map(({ id }) => id),
    ).toEqual(["match"]);
  });
});
