import type { CharacterDetailSection } from "../../data/ports/repositories";

export const characterDetailSections: readonly {
  readonly id: CharacterDetailSection;
  readonly label: string;
}[] = [
  { id: "status", label: "Character status" },
  { id: "skills", label: "Skills and clones" },
  { id: "wallet", label: "Wallets" },
  { id: "pi", label: "Planetary industry" },
  { id: "contracts", label: "Contracts" },
  { id: "jobs", label: "Industry jobs" },
  { id: "mining", label: "Mining" },
  { id: "corporation", label: "Corporation structures and customs offices" },
];

const sectionIds: ReadonlySet<string> = new Set(characterDetailSections.map(({ id }) => id));

function isSection(value: unknown): value is CharacterDetailSection {
  return typeof value === "string" && sectionIds.has(value);
}

function preferenceKey(characterId: string): string {
  return `eve-companion:character-detail-sections:${characterId}`;
}

export function readCharacterDetailSections(
  characterId: string,
): ReadonlySet<CharacterDetailSection> {
  const saved = window.localStorage.getItem(preferenceKey(characterId));
  if (saved === null) {
    return new Set(characterDetailSections.map(({ id }) => id));
  }

  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch {
    throw new Error("Saved character detail preferences are invalid.");
  }
  if (!Array.isArray(value) || !value.every(isSection)) {
    throw new Error("Saved character detail preferences are invalid.");
  }
  return new Set(value);
}

export function writeCharacterDetailSections(
  characterId: string,
  sections: ReadonlySet<CharacterDetailSection>,
): void {
  window.localStorage.setItem(preferenceKey(characterId), JSON.stringify([...sections]));
}
