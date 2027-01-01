import type { CharacterDetailRecord } from "../../data/ports/repositories";
import type {
  PiNotificationCharacter,
  PiNotificationPin,
} from "../../domain/piNotifications";
import type { LiveCharacterPanelEntry } from "../characters/useLiveCharacterPanels";

function field(record: CharacterDetailRecord, label: string): string {
  return record.entries.find((entry) => entry.label === label)?.value ?? "Not reported";
}

function pinKind(title: string): PiNotificationPin["kind"] | null {
  if (/extractor control unit/i.test(title)) return "extractor";
  if (/industry facility/i.test(title)) return "factory";
  if (/launchpad/i.test(title)) return "launchpad";
  if (/storage facility/i.test(title)) return "storage";
  return null;
}

export function toPiNotificationCharacters(
  entries: readonly LiveCharacterPanelEntry[],
): PiNotificationCharacter[] {
  return entries.flatMap(({ session, profile, panel }) => {
    if (!panel) return [];
    const planets = panel.records.filter((record) => record.kind === "planet");
    return [{
      id: session.characterId,
      name: profile?.characterName ?? session.characterName,
      planets: planets.map((planet) => ({
        id: planet.recordId ?? planet.groupId ?? planet.title,
        name: planet.title,
        lastUpdated: field(planet, "Last update"),
        pins: panel.records
          .filter((record) => record.kind === "pin" && record.groupId === planet.groupId)
          .flatMap((pin) => {
            if (!pin.piPin) return [];
            const kind = pinKind(pin.title);
            return kind === null ? [] : [{
              id: pin.recordId ?? pin.title,
              name: pin.title,
              kind,
              reading: pin.piPin,
            }];
          }),
      })),
    }];
  });
}
