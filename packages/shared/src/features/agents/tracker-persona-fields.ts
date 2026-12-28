/**
 * Persona Stats fields (#10479), the persona's side of the Character Tracker's field switches (#10266). Status and the
 * status bars are on by default; RPG pools, outfit and custom fields are opt-in, so a chat changes only once someone
 * switches a field on. A global setting of the built-in Persona Stats agent, saved with its other settings.
 *
 * A field switched off leaves the agent's prompt (its entry in the output schema) and is not saved from its reply.
 * Values saved before stay in the snapshots, so switching the field back on shows them again.
 */
import { parseAgentSettingsRecord } from "../../types/agent.js";
import type { CharacterTrackerCustomFieldDefault } from "../../types/character.js";
import { normalizeCharacterTrackerCustomFieldDefaults } from "../../utils/custom-tracker-fields.js";
import {
  MAX_DEFAULT_CUSTOM_FIELDS,
  comparableFieldName,
  normalizeDefaultCustomFieldNames,
} from "./tracker-character-fields.js";

/** The persona fields, named by their key in the agent's output schema, in display order. */
export const PERSONA_STATS_FIELDS = ["status", "stats", "pools", "outfit", "customFields"] as const;
export type PersonaStatsField = (typeof PERSONA_STATS_FIELDS)[number];

/** What a Persona Stats agent with no saved field settings tracks: what it tracked before the switches existed. */
export const DEFAULT_PERSONA_STATS_FIELDS_ON: readonly PersonaStatsField[] = ["status", "stats"];

const FIELDS_ON_SETTING = "personaFieldsOn";
const CUSTOM_FIELDS_SETTING = "personaCustomFields";

export interface PersonaStatsFieldSettings {
  /** Fields switched on, in display order. */
  fieldsOn: PersonaStatsField[];
  /** The rest, in display order: cut from the prompt and dropped from replies. */
  fieldsOff: PersonaStatsField[];
  /** Custom field names a chat's persona starts with, empty. */
  customFields: string[];
}

function fieldsInOrder(selected: readonly unknown[]): PersonaStatsField[] {
  return PERSONA_STATS_FIELDS.filter((field) => selected.includes(field));
}

/** Custom field names, trimmed and unique; a persona field's own name is skipped. */
export function normalizePersonaCustomFieldNames(value: unknown): string[] {
  return normalizeDefaultCustomFieldNames(value, PERSONA_STATS_FIELDS);
}

/** A persona card's `trackerCustomFieldDefaults` as Persona Stats reads them (#11940), under the names' own limits. */
export function normalizePersonaCardCustomFields(value: unknown): CharacterTrackerCustomFieldDefault[] {
  return normalizeCharacterTrackerCustomFieldDefaults(value)
    .flatMap((field) => normalizePersonaCustomFieldNames([field.name]).map((name) => ({ ...field, name })))
    .slice(0, MAX_DEFAULT_CUSTOM_FIELDS);
}

/** The custom fields a chat without any starts with: the agent's names, then the card's. The card's value wins. */
export function personaCustomFieldSeeds(
  names: readonly string[],
  cardFields: readonly CharacterTrackerCustomFieldDefault[] = [],
): Array<{ name: string; value: string }> {
  const seeds = new Map(names.map((name) => [comparableFieldName(name), { name, value: "" }]));
  for (const { name, value } of cardFields) {
    const key = comparableFieldName(name);
    seeds.set(key, { name: seeds.get(key)?.name ?? name, value });
  }
  return [...seeds.values()];
}

export function resolvePersonaStatsFieldSettings(settings: unknown): PersonaStatsFieldSettings {
  const record = parseAgentSettingsRecord(settings);
  const stored = record[FIELDS_ON_SETTING];
  const fieldsOn = Array.isArray(stored) ? fieldsInOrder(stored) : [...DEFAULT_PERSONA_STATS_FIELDS_ON];
  return {
    fieldsOn,
    fieldsOff: PERSONA_STATS_FIELDS.filter((field) => !fieldsOn.includes(field)),
    customFields: normalizePersonaCustomFieldNames(record[CUSTOM_FIELDS_SETTING]),
  };
}

/** Saved settings keep only what differs from the defaults: status and bars on, no custom field names. */
export function serializePersonaStatsFieldSettings(value: {
  fieldsOn: readonly string[];
  customFields: unknown;
}): Record<string, unknown> {
  const fieldsOn = fieldsInOrder(value.fieldsOn);
  const isDefault =
    fieldsOn.length === DEFAULT_PERSONA_STATS_FIELDS_ON.length &&
    DEFAULT_PERSONA_STATS_FIELDS_ON.every((field) => fieldsOn.includes(field));
  const customFields = normalizePersonaCustomFieldNames(value.customFields);
  return {
    ...(isDefault ? {} : { [FIELDS_ON_SETTING]: fieldsOn }),
    ...(customFields.length > 0 ? { [CUSTOM_FIELDS_SETTING]: customFields } : {}),
  };
}
