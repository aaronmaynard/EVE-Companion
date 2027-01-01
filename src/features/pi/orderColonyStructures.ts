import type { CharacterDetailRecord } from "../../data/ports/repositories";

function structurePriority(title: string): number {
  const name = title.toLowerCase();
  if (name.includes("command center")) return 0;
  if (name.includes("launchpad")) return 1;
  if (name.includes("storage facility")) return 2;
  if (name.includes("extractor")) return 3;
  if (name.includes("industry facility") || name.includes("industrial facility")) {
    if (name.includes("basic")) return 4;
    if (name.includes("advanced")) return 5;
    return 6;
  }
  return 7;
}

export function orderColonyStructures(
  records: readonly CharacterDetailRecord[],
): CharacterDetailRecord[] {
  return records
    .map((record, index) => ({ record, index, priority: structurePriority(record.title) }))
    .sort((left, right) =>
      left.priority - right.priority ||
      left.record.title.localeCompare(right.record.title) ||
      left.index - right.index
    )
    .map(({ record }) => record);
}
