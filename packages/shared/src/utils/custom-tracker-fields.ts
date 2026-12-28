import type { CustomTrackerField } from "../types/game-state.js";
import type { CharacterTrackerCustomFieldDefault } from "../types/character.js";
import { cutWardrobeText } from "../schemas/wardrobe.schema.js";
import { trackerReplyText } from "./tracker-updates.js";

export function formatCustomTrackerFieldForPrompt(field: unknown): string {
  if (!field || typeof field !== "object" || Array.isArray(field)) return "- Field: ";
  const trackerField = field as Partial<CustomTrackerField>;
  const name = typeof trackerField.name === "string" ? trackerField.name : "Field";
  // Data from before #11762 can hold a bare number.
  const text = trackerReplyText(trackerField.value);
  const value = typeof text === "string" ? text : "";
  const lockLabel = trackerField.locked === true ? " (locked)" : "";
  return `- ${name}: ${value}${lockLabel}`;
}

/** The longest tracking note a card's tracker field keeps. */
export const TRACKING_NOTE_MAX = 2000;

export function normalizeCharacterTrackerCustomFieldDefaults(value: unknown): CharacterTrackerCustomFieldDefault[] {
  if (!Array.isArray(value)) return [];

  const fields: CharacterTrackerCustomFieldDefault[] = [];
  const seenNames = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const record = raw as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name.trim() : "";
    if (!name) continue;
    const comparableName = name.normalize("NFKC").toLocaleLowerCase("en-US").replace(/\s+/gu, " ");
    if (seenNames.has(comparableName)) continue;
    seenNames.add(comparableName);
    const trackingNote =
      typeof record.trackingNote === "string" ? cutWardrobeText(record.trackingNote.trim(), TRACKING_NOTE_MAX) : "";
    fields.push({
      name,
      value: typeof record.value === "string" ? record.value : record.value == null ? "" : String(record.value),
      ...(trackingNote ? { trackingNote } : {}),
    });
  }
  return fields;
}

export function characterTrackerCustomFieldDefaultsToRecord(value: unknown): Record<string, string> {
  return Object.fromEntries(
    normalizeCharacterTrackerCustomFieldDefaults(value).map((field) => [field.name, field.value]),
  );
}
