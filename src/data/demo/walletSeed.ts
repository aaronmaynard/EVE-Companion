import type { JournalEntry, Wallet } from "../../domain/models";
import { demoDataset } from "./seed";

const observedAt = "2026-12-22T12:00:00.000Z";
const corporation = demoDataset.corporations[0];

export const demoWallets: readonly Wallet[] = [
  ...demoDataset.characters.map((character, index) => ({
    id: `wallet-${character.id}`,
    ownerId: character.id,
    ownerName: character.name,
    ownerType: "character" as const,
    name: "Personal wallet",
    division: null,
    balanceHundredths: BigInt([125_550_250, 81_020_000, 242_500_999, 13_010_050][index]),
    observedAt,
    source: "demo" as const,
  })),
  ...Array.from({ length: 7 }, (_, index) => ({
    id: `wallet-corporation-asterion-${index + 1}`,
    ownerId: corporation.id,
    ownerName: corporation.name,
    ownerType: "corporation" as const,
    name: `Division ${index + 1}`,
    division: index + 1,
    balanceHundredths: BigInt([720_500_000, 32_000_500, 18_250_000, 6_100_000, 55_300_100, 4_000_000, 120_099_999][index]),
    observedAt,
    source: "demo" as const,
  })),
];

function createEntry(
  index: number,
  walletId: string,
  amountHundredths: bigint,
  type: JournalEntry["type"],
  description: string,
  counterpartWalletId: string | null = null,
): JournalEntry {
  const timestamp = new Date(
    Date.UTC(2026, 11, 22, 12) -
      (index % 30) * 24 * 60 * 60 * 1000 -
      (index % 24) * 60 * 60 * 1000,
  ).toISOString();
  return {
    id: `journal-${String(index + 1).padStart(5, "0")}`,
    walletId,
    timestamp,
    type,
    description,
    amountHundredths,
    counterpartWalletId,
    observedAt,
    source: "demo",
  };
}

function createDemoJournal(): readonly JournalEntry[] {
  const entries: JournalEntry[] = [];
  const types = ["bounty", "industry", "market", "mission", "other"] as const;
  let index = 0;

  while (entries.length < 10_000) {
    const wallet = demoWallets[index % demoWallets.length];
    if (index % 23 === 0 && entries.length + 1 < 10_000) {
      const otherWallet = demoWallets[(index + 1) % demoWallets.length];
      const amount = BigInt(((index * 7_919) % 500_000) + 1);
      entries.push(
        createEntry(
          index,
          wallet.id,
          -amount,
          "transfer",
          `Transfer to ${otherWallet.ownerName}`,
          otherWallet.id,
        ),
        createEntry(
          index + 1,
          otherWallet.id,
          amount,
          "transfer",
          `Transfer from ${wallet.ownerName}`,
          wallet.id,
        ),
      );
      index += 2;
      continue;
    }

    const type = types[index % types.length];
    const amount = BigInt(((index * 12_347) % 2_500_000) + 1);
    const isIncome =
      type === "bounty" ||
      type === "mission" ||
      ((type === "market" || type === "other") && index % 2 === 0);
    const descriptions: Record<(typeof types)[number], string> = {
      bounty: "NPC bounty payout",
      industry: "Manufacturing job",
      market: "Market transaction",
      mission: "Mission reward",
      other: "Account adjustment",
    };
    entries.push(
      createEntry(
        index,
        wallet.id,
        isIncome ? amount : -amount,
        type,
        descriptions[type],
      ),
    );
    index += 1;
  }

  return entries.sort((left, right) => right.timestamp.localeCompare(left.timestamp));
}

export const demoJournalEntries = createDemoJournal();
