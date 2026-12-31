import {
  defaultPersonaBars,
  normalizeAvatarCrop,
  normalizeCardFieldAlternatives,
  normalizeWardrobeItems,
  personaFromCard,
  normalizePersonaStatBarParts,
  PERSONA_STAT_BAR_PARTS,
  personaStatBarSchema,
  type AvatarCrop,
  type CardFieldAlternative,
  type CharacterData,
  type ConvoBehaviorConfig,
  type Persona,
  type PersonaStatBar,
  type PersonaStatBarPart,
  type PersonaStatsConfig,
  type TrackerCardColorConfig,
  type WardrobeItem,
} from "@marinara-engine/shared";
import { formFieldValue } from "../../lib/mari-editor-fields";
import { parseStateDraft, stateValuesEqual } from "../../lib/state-editor/state-editor-json";
import { parseTrackerCardColorConfig } from "../../lib/tracker-card-colors";
import { cardFieldValuesEqual, trackerWithStatIcons } from "../cards/card-editor-fields";

/**
 * The persona's view of a card draft (#10015). The editor holds the card itself (one session for both libraries) and
 * its sections write card paths. This module maps a persona field to its card path, writes one field at a time with
 * the persona's rules (never a whole-persona round trip, so an edit can't move a field the user didn't touch), and
 * derives the flat persona view the editor shell still reads: header, section status, version snapshot, generators.
 */

/** Persona keys and the card `data` key each one is stored under. */
const PERSONA_DATA_KEYS = {
  name: "name",
  description: "description",
  personality: "personality",
  scenario: "scenario",
  summary: "summary",
  mes_example: "mes_example",
  creator: "creator",
  tags: "tags",
  personaVersion: "character_version",
  creatorNotes: "creator_notes",
} as const;

/** Persona keys stored under the same name in `data.extensions`. */
const PERSONA_EXTENSION_KEYS = new Set([
  "phoneticName",
  "versioningEnabled",
  "cardFieldAlternatives",
  "wardrobe",
  "backstory",
  "appearance",
  "publicFace",
  "imageAppearanceEnabled",
  "imageAppearance",
  "imageNegativeTags",
  "characterSheetImageId",
  "useCharacterSheetAsReference",
  "nameColor",
  "dialogueColor",
  "boxColor",
  "trackerCardColors",
  "trackerCustomFieldDefaults",
  "savedStatusOptions",
  "nameAliases",
  "convoDisplayName",
  "aboutMe",
  "convoBehavior",
  "avatarCrop",
]);

/**
 * A persona field's card path: its `data` key (`creatorNotes` -> `creator_notes`), `extensions.<key>`, or `comment`
 * (the row's, sent beside the card). Prof. Mari names persona fields by these flat keys; null for a key with no path.
 */
export function personaFieldCardPath(key: string): string | null {
  if (key === "comment") return "comment";
  if (Object.hasOwn(PERSONA_DATA_KEYS, key)) return PERSONA_DATA_KEYS[key as keyof typeof PERSONA_DATA_KEYS];
  return PERSONA_EXTENSION_KEYS.has(key) ? `extensions.${key}` : null;
}

/** A persona field's text in a card draft, by its flat key; "" when unset or not text. */
export function personaFieldText(draft: { data: CharacterData; comment: string } | null, key: string): string {
  const path = personaFieldCardPath(key);
  if (!draft || !path) return "";
  return path === "comment" ? draft.comment : formFieldValue(draft.data, path);
}

/** The persona as the card draft holds it: the shared projection plus the row's comment. */
export function personaOfCard(data: CharacterData, record: Pick<Persona, "id" | "comment" | "avatarPath">): Persona {
  return { ...personaFromCard(readable(data)), ...record } as Persona;
}

/** An older card may carry no `extensions`: read it as empty (nothing is written back). */
function readable(data: CharacterData): CharacterData {
  return data.extensions ? data : ({ ...data, extensions: {} } as CharacterData);
}

/** The bars part of the projected stats (enabled + bars), or the tab's default for a persona without stats. */
function shownStats(data: CharacterData): Record<string, unknown> {
  return (personaFromCard(readable(data)).personaStats ?? {
    enabled: false,
    bars: defaultPersonaBars(),
  }) as unknown as Record<string, unknown>;
}

function withExtensions(data: CharacterData, entries: Record<string, unknown>): CharacterData {
  const extensions = { ...(data.extensions ?? {}) } as Record<string, unknown>;
  for (const [key, value] of Object.entries(entries)) {
    if (value === undefined) delete extensions[key];
    else extensions[key] = value;
  }
  return { ...data, extensions: extensions as CharacterData["extensions"] };
}

/**
 * The card with one persona field set (the row's `comment` is not card data: the editor sends it beside the card).
 * Values arrive as the editor holds them; the clears follow the persona save: a blank conversation behaviour and a null
 * crop remove the key, null stats remove the stats with their game settings, a null sheet id stays null.
 * The stats tab hands over bars and game settings as one value: only the parts that differ from what it showed are
 * written, so changing the combat icon stores no default bars. Tracker colours take only their stat icons here (the
 * paint is saved in Tracker card settings).
 */
export function withPersonaField(data: CharacterData, key: string, value: unknown): CharacterData {
  if (key in PERSONA_DATA_KEYS) {
    return { ...data, [PERSONA_DATA_KEYS[key as keyof typeof PERSONA_DATA_KEYS]]: value } as CharacterData;
  }
  if (key === "personaStats") {
    if (!value)
      return withExtensions(data, {
        personaStats: undefined,
        rpgStats: undefined,
        combatIcon: undefined,
        rulesetSheets: undefined,
      });
    const { rpgStats, combatIcon, rulesetSheets, ...bars } = value as Record<string, unknown>;
    // What the tab showed: the card's projection, or its default for a persona without stats.
    const {
      rpgStats: shownRpgStats,
      combatIcon: shownCombatIcon,
      rulesetSheets: shownRulesetSheets,
      ...shownBars
    } = shownStats(data);
    const changed: Record<string, unknown> = {};
    const put = (name: string, next: unknown, shown: unknown) => {
      if (!cardFieldValuesEqual(next, shown)) changed[name] = next;
    };
    put("personaStats", bars, shownBars);
    put("rpgStats", rpgStats, shownRpgStats);
    put("combatIcon", combatIcon, shownCombatIcon);
    put("rulesetSheets", rulesetSheets, shownRulesetSheets);
    // Without stored bars the projection derives "on" from the RPG stats: store the bars when a game-settings write
    // would otherwise change what the status bars show.
    if (!("personaStats" in changed)) {
      const {
        rpgStats: _r,
        combatIcon: _c,
        rulesetSheets: _s,
        ...barsAfter
      } = shownStats(withExtensions(data, changed));
      if (!cardFieldValuesEqual(barsAfter, bars)) changed.personaStats = bars;
    }
    return withExtensions(data, changed);
  }
  if (key === "trackerCardColors") {
    const icons = (value as TrackerCardColorConfig | null | undefined)?.statIcons ?? [];
    const stored = (data.extensions as Record<string, unknown> | undefined)?.trackerCardColors;
    return withExtensions(data, { trackerCardColors: trackerWithStatIcons(stored, icons, false) });
  }
  if (key === "convoBehavior") {
    const behavior = value as { instruction?: string } | null | undefined;
    return withExtensions(data, { convoBehavior: behavior?.instruction?.trim() ? behavior : undefined });
  }
  if (key === "avatarCrop") return withExtensions(data, { avatarCrop: value ?? undefined });
  if (PERSONA_EXTENSION_KEYS.has(key)) return withExtensions(data, { [key]: value });
  throw new Error(`persona field "${key}" has no card path`);
}

export type PersonaBarsJsonParse =
  | { ok: true; bars: PersonaStatBar[] }
  | { ok: false; error: "json"; detail: string }
  | { ok: false; error: "notList" }
  | { ok: false; error: "bar"; row: number }
  | { ok: false; error: "part"; row: number; part: PersonaStatBarPart };

/**
 * Status Bars typed or pasted as JSON (#10514): a list of `{ name, value, max, color }` rows. Each row is checked
 * with the schema the persona save uses, and its max must be at least 1, as the Fields view keeps it. An optional
 * part that a reader of the card would drop or cut is a problem here too. The first problem is returned instead of
 * the bars, so a bad paste saves nothing. `row` counts from 1.
 */
export function parsePersonaBarsJson(text: string): PersonaBarsJsonParse {
  const parsed = parseStateDraft(text);
  if (!parsed.ok) return { ok: false, error: "json", detail: parsed.error };
  if (!Array.isArray(parsed.value)) return { ok: false, error: "notList" };
  const bars: PersonaStatBar[] = [];
  for (const [index, row] of parsed.value.entries()) {
    const bar = personaStatBarSchema.safeParse(row);
    if (!bar.success || bar.data.max < 1) return { ok: false, error: "bar", row: index + 1 };
    const read = normalizePersonaStatBarParts<PersonaStatBar>(bar.data);
    const part = PERSONA_STAT_BAR_PARTS.find((key) => !stateValuesEqual(bar.data[key], read[key]));
    if (part) return { ok: false, error: "part", row: index + 1, part };
    bars.push(read);
  }
  return { ok: true, bars };
}

/** The flat persona view of a card draft, read-only: edits go to card paths. */
export interface PersonaFormData {
  name: string;
  comment: string;
  phoneticName: string;
  creator: string;
  personaVersion: string;
  versioningEnabled: boolean;
  creatorNotes: string;
  cardFieldAlternatives: CardFieldAlternative[];
  wardrobe: { items: WardrobeItem[] };
  summary: string;
  mes_example: string;
  description: string;
  personality: string;
  scenario: string;
  backstory: string;
  appearance: string;
  publicFace: string;
  /** Mirrors the card's image-prompt override: `imageAppearance` is used instead of
   *  `appearance` in image prompts while `imageAppearanceEnabled` is on. */
  imageAppearanceEnabled: boolean;
  imageAppearance: string;
  /** Negative image tags (#10009), under the same checkmark. */
  imageNegativeTags: string;
  characterSheetImageId: string | null;
  useCharacterSheetAsReference: boolean;
  nameColor: string;
  dialogueColor: string;
  boxColor: string;
  trackerCardColors: TrackerCardColorConfig;
  /** Status bars + RPG stats, kept decoded in form state; serialized at save/snapshot boundaries. */
  personaStats: PersonaStatsConfig | null;
  /** Persona Stats custom fields the card starts with (#11940). */
  trackerCustomFieldDefaults?: Persona["trackerCustomFieldDefaults"];
  tags: string[];
  /** Saved Conversation mode activity/status options, kept decoded in form state. */
  savedStatusOptions: string[];
  /** Other names the persona goes by (Metadata → Other names): inline name coloring in chats. */
  nameAliases: string[];
  /** Conversation-mode-only fields. */
  convoDisplayName: string;
  aboutMe: string;
  convoBehavior: ConvoBehaviorConfig | null;
  /** Avatar crop region (hydrated from the decoded Persona; kept decoded in form
   *  state and serialized back to JSON at save/snapshot boundaries).
   *  May be the current source-relative shape, the legacy zoom+offset shape (held
   *  through until the user re-edits via the cropper), or null when unset. */
  avatarCrop: AvatarCrop | null;
}

/** The authoritative projected Persona, expressed in the editor's form shape. */
export function personaFormFromPersona(persona: Persona): PersonaFormData {
  return {
    name: persona.name,
    comment: persona.comment ?? "",
    phoneticName: persona.phoneticName ?? "",
    creator: persona.creator ?? "",
    personaVersion: persona.personaVersion ?? "1.0",
    versioningEnabled: persona.versioningEnabled !== false,
    creatorNotes: persona.creatorNotes ?? "",
    cardFieldAlternatives: normalizeCardFieldAlternatives(persona.cardFieldAlternatives),
    wardrobe: { items: normalizeWardrobeItems(persona.wardrobe) },
    summary: persona.summary ?? "",
    mes_example: persona.mes_example ?? "",
    description: persona.description,
    personality: persona.personality ?? "",
    scenario: persona.scenario ?? "",
    backstory: persona.backstory ?? "",
    appearance: persona.appearance ?? "",
    publicFace: persona.publicFace ?? "",
    imageAppearanceEnabled: persona.imageAppearanceEnabled === true,
    imageAppearance: persona.imageAppearance ?? "",
    imageNegativeTags: persona.imageNegativeTags ?? "",
    characterSheetImageId: persona.characterSheetImageId ?? null,
    useCharacterSheetAsReference: persona.useCharacterSheetAsReference === true,
    nameColor: persona.nameColor ?? "",
    dialogueColor: persona.dialogueColor ?? "",
    boxColor: persona.boxColor ?? "",
    trackerCardColors: parseTrackerCardColorConfig(persona.trackerCardColors),
    personaStats: persona.personaStats ?? null,
    trackerCustomFieldDefaults: persona.trackerCustomFieldDefaults,
    tags: persona.tags ?? [],
    savedStatusOptions: persona.savedStatusOptions ?? [],
    nameAliases: persona.nameAliases ?? [],
    convoDisplayName: persona.convoDisplayName ?? "",
    aboutMe: persona.aboutMe ?? "",
    convoBehavior: persona.convoBehavior ?? null,
    // Defensive: accept either the current source-relative shape or the legacy
    // zoom+offset shape (already decoded by the persona projector). Anything
    // malformed is silently dropped so the editor falls back to defaults instead
    // of producing NaN transforms or an off-screen overlay.
    avatarCrop: normalizeAvatarCrop(persona.avatarCrop),
  };
}
