import {
  cutWardrobeText,
  wardrobeItemSchema,
  wardrobePickSchema,
  WARDROBE_ITEM_DESCRIPTION_MAX,
  WARDROBE_ITEMS_MAX,
  type WardrobeItem,
  type WardrobePick,
} from "../schemas/wardrobe.schema.js";
import type { WardrobeSpriteLink } from "./wardrobe-sprites.js";
import { testKeyword } from "./lorebook-keyword-matching.js";
import { lorebookEntryImageSchema, MAX_LOREBOOK_ENTRY_IMAGES } from "../schemas/lorebook.schema.js";
import type { LorebookEntryImage } from "../types/lorebook.js";
import type { AvatarCrop } from "../types/avatar-crop.js";
import { trimmedStringOrEmpty } from "./trimmed-string.js";

/** Chat metadata key holding every pick in that chat, keyed by `wardrobePickKey`. */
export const CHAT_WARDROBE_METADATA_KEY = "wardrobe";

export type WardrobeEntityKind = "character" | "persona";

function record(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Joins tag lists or prose pieces with a comma, skipping empty ones. */
function joinTags(...parts: string[]): string {
  return parts.map(trimTagSeparators).filter(Boolean).join(", ");
}

/** Strips commas and whitespace from both ends in linear time (a `[,\s]+$` regex is quadratic on long runs). */
function trimTagSeparators(part: string): string {
  const separator = (char: string) => char === "," || /\s/.test(char);
  let start = 0;
  let end = part.length;
  while (start < end && separator(part[start]!)) start++;
  while (end > start && separator(part[end - 1]!)) end--;
  return part.slice(start, end);
}

/**
 * The card's wardrobe items. Lenient per item: one malformed entry (an import from another
 * frontend, a hand edit) drops alone instead of taking the whole wardrobe with it.
 * Only the first outfit marked `default` keeps the mark (#10170); a transformation never has it. Trigger tags (#10176)
 * stay only where they are also tags, spelled as the tag is; Forms have them too (#10255). One picture per item stays
 * marked as the avatar (#10274), and only it keeps an avatar crop.
 */
export function normalizeWardrobeItems(value: unknown): WardrobeItem[] {
  const items = record(value).items;
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const result: WardrobeItem[] = [];
  let hasDefault = false;
  for (const raw of items) {
    const parsed = wardrobeItemSchema.safeParse(raw);
    if (!parsed.success || seen.has(parsed.data.id)) continue;
    seen.add(parsed.data.id);
    const item = parsed.data;
    if (item.default === true && item.mode === "outfit" && !hasDefault) hasDefault = true;
    else delete item.default;
    const triggers = wardrobeTriggerSubset(item.tags, item.triggerTags);
    if (triggers.length) item.triggerTags = triggers;
    else delete item.triggerTags;
    if (item.images) item.images = keepOneAvatarPicture(item.images);
    result.push(item);
    if (result.length >= WARDROBE_ITEMS_MAX) break;
  }
  return result;
}

function keepOneAvatarPicture(images: LorebookEntryImage[]): LorebookEntryImage[] {
  let marked = false;
  return images.map((image) => {
    const { asAvatar, avatarCrop, notReference, ...flagless } = image;
    const rest = notReference === true ? { ...flagless, notReference } : flagless;
    if (asAvatar !== true || marked) return rest;
    marked = true;
    return avatarCrop ? { ...rest, asAvatar, avatarCrop } : { ...rest, asAvatar };
  });
}

/** The entries of `triggerTags` that are also `tags` (ignoring case), in the tag's spelling and order (#10176). */
export function wardrobeTriggerSubset(tags: readonly string[] | undefined, triggerTags: readonly string[] | undefined) {
  if (!tags?.length || !triggerTags?.length) return [];
  const wanted = new Set(triggerTags.map((tag) => tag.toLocaleLowerCase()));
  return tags.filter((tag) => wanted.has(tag.toLocaleLowerCase()));
}

/** The card's soft default outfit (#10170), or null. */
export function defaultWardrobeOutfit(wardrobe: unknown): WardrobeItem | null {
  return normalizeWardrobeItems(wardrobe).find((item) => item.default === true) ?? null;
}

export function wardrobePickKey(kind: WardrobeEntityKind, entityId: string): string {
  return `${kind}:${entityId}`;
}

/**
 * The key a card's pick sits under in this chat: its own kind's, else the other kind's. A card moved to the other
 * library (#10015) keeps the pick it made before the move, which sits under its old kind.
 */
function storedWardrobePickKey(picks: Record<string, unknown>, kind: WardrobeEntityKind, entityId: string): string {
  const key = wardrobePickKey(kind, entityId);
  if (picks[key] !== undefined) return key;
  const otherKey = wardrobePickKey(kind === "persona" ? "character" : "persona", entityId);
  return picks[otherKey] !== undefined ? otherKey : key;
}

/** This chat's pick for one entity, read from the chat's metadata (object or serialized). */
export function readChatWardrobePick(
  chatMetadata: unknown,
  kind: WardrobeEntityKind,
  entityId: string,
): WardrobePick | null {
  const picks = record(record(chatMetadata)[CHAT_WARDROBE_METADATA_KEY]);
  const parsed = wardrobePickSchema.safeParse(picks[storedWardrobePickKey(picks, kind, entityId)]);
  if (!parsed.success) return null;
  // Only the keys that hold a value.
  const { formId, outfitId, outfitOff } = parsed.data;
  if (!formId && !outfitId && !outfitOff) return null;
  return { ...(formId ? { formId } : {}), ...(outfitId ? { outfitId } : {}), ...(outfitOff ? { outfitOff } : {}) };
}

/** The value `setChatWardrobePick` takes for "no outfit, not even the default" (#10170). Never an item id. */
export const WARDROBE_OUTFIT_OFF = { off: true } as const;

/**
 * The chat metadata with one slot changed (`null` clears it, back to the card's default outfit if it has one;
 * `WARDROBE_OUTFIT_OFF` takes the outfit off, default included). Returns a new object; an entity with both slots
 * cleared leaves the map, and an empty map leaves the metadata.
 */
export function setChatWardrobePick(
  chatMetadata: unknown,
  kind: WardrobeEntityKind,
  entityId: string,
  slot: "form" | "outfit",
  itemId: string | null | typeof WARDROBE_OUTFIT_OFF,
): Record<string, unknown> {
  const metadata = { ...record(chatMetadata) };
  const picks = { ...record(metadata[CHAT_WARDROBE_METADATA_KEY]) };
  // A pick stored under the card's old kind moves to its current one, so clearing a slot can't bring it back.
  const storedKey = storedWardrobePickKey(picks, kind, entityId);
  const current = wardrobePickSchema.safeParse(picks[storedKey]);
  // Both kinds go: a card id names one card, so a pick left under the other kind would come back on a clear.
  delete picks[wardrobePickKey("persona", entityId)];
  delete picks[wardrobePickKey("character", entityId)];
  const key = wardrobePickKey(kind, entityId);
  const next: WardrobePick = { ...(current.success ? current.data : {}) };
  const field = slot === "form" ? "formId" : "outfitId";
  if (slot === "outfit") delete next.outfitOff;
  if (typeof itemId === "string" && itemId) next[field] = itemId;
  else delete next[field];
  if (slot === "outfit" && itemId === WARDROBE_OUTFIT_OFF) next.outfitOff = true;
  if (!next.outfitOff) delete next.outfitOff;
  if (next.formId || next.outfitId || next.outfitOff) picks[key] = next;
  else delete picks[key];
  if (Object.keys(picks).length > 0) metadata[CHAT_WARDROBE_METADATA_KEY] = picks;
  else delete metadata[CHAT_WARDROBE_METADATA_KEY];
  return metadata;
}

/** What a chat is wearing, resolved against the card. Unknown ids and mismatched modes are ignored. */
export interface ActiveWardrobe {
  form: WardrobeItem | null;
  outfit: WardrobeItem | null;
  /** The outfit is the card's soft default (#10170), worn because the chat picked none (or a deleted one). */
  outfitIsDefault?: boolean;
}

/**
 * A Form whose prose replaces Appearance (#10255). It brings its own look, clothes or none, so the card's soft default
 * outfit comes off with it; an outfit over it is an explicit pick. A Form without prose falls through: the card's
 * Appearance and its default stay, plus the Form's line.
 */
export function wardrobeFormReplacesAppearance(form: Pick<WardrobeItem, "prose"> | null | undefined): boolean {
  return !!form && trimmedStringOrEmpty(form.prose).length > 0;
}

export function resolveActiveWardrobe(wardrobe: unknown, pick: WardrobePick | null | undefined): ActiveWardrobe {
  const items = normalizeWardrobeItems(wardrobe);
  const find = (id: string | undefined, mode: WardrobeItem["mode"]) =>
    (id && items.find((item) => item.id === id && item.mode === mode)) || null;
  const form = find(pick?.formId, "transformation");
  const fallback = wardrobeFormReplacesAppearance(form) ? null : (items.find((item) => item.default === true) ?? null);
  const picked = find(pick?.outfitId, "outfit");
  // A pick is a full outfit, the default's own item included (#10286): it gets its reminder line and stays on under
  // any Form. Only no pick wears the quiet default.
  if (picked) return { form, outfit: picked };
  // Taken off in this chat: the card as written, the default too.
  if (pick?.outfitOff) return { form, outfit: null };
  return fallback ? { form, outfit: fallback, outfitIsDefault: true } : { form, outfit: null };
}

/**
 * The text a worn item adds to Appearance (#10255), the same rule for Forms and Outfits: its prose, else its one-line
 * description, else its ticked image tags. "" when it has none of them (the line then names it only).
 */
export function wardrobeItemFullText(
  item: Pick<WardrobeItem, "prose" | "description" | "imageTags" | "imageTagsEnabled">,
): string {
  return (
    trimmedStringOrEmpty(item.prose) ||
    trimmedStringOrEmpty(item.description) ||
    (item.imageTagsEnabled === true ? trimmedStringOrEmpty(item.imageTags) : "")
  );
}

/**
 * The short form of a worn or listed item (#10255): its description, else its prose, else its ticked image tags, cut
 * to the description's length. Used where the full look is already in Appearance: `<current_wardrobe>` and keyword hints.
 */
export function wardrobeItemShortText(
  item: Pick<WardrobeItem, "prose" | "description" | "imageTags" | "imageTagsEnabled">,
): string {
  const full =
    trimmedStringOrEmpty(item.description) ||
    trimmedStringOrEmpty(item.prose) ||
    (item.imageTagsEnabled === true ? trimmedStringOrEmpty(item.imageTags) : "");
  return full.length > WARDROBE_ITEM_DESCRIPTION_MAX
    ? `${cutWardrobeText(full, WARDROBE_ITEM_DESCRIPTION_MAX).trimEnd()}…`
    : full;
}

/**
 * The line a worn item adds to Appearance: `Outfit (Pyjamas): …` / `Form (Wolf): …`. An item with no prose still
 * names itself (`Current outfit: Pyjamas`), so a name with only a picture or sprites behind it reaches the model.
 * Nothing at all without both.
 */
function wardrobeItemLine(label: "Outfit" | "Form", item: Pick<WardrobeItem, "name" | "prose">): string {
  const prose = trimmedStringOrEmpty(item.prose);
  const name = trimmedStringOrEmpty(item.name);
  if (!prose) return name ? `Current ${label.toLowerCase()}: ${name}` : "";
  return name ? `${label} (${name}): ${prose}` : `${label}: ${prose}`;
}

/** The outfit line added to Appearance: `Outfit (Pyjamas): …`, or `Current outfit: Pyjamas` without prose. */
export function wardrobeOutfitLine(outfit: Pick<WardrobeItem, "name" | "prose">): string {
  return wardrobeItemLine("Outfit", outfit);
}

/** The Form line that stands for Appearance: `Form (Wolf): …`, or `Current form: Wolf` without prose. */
export function wardrobeFormLine(form: Pick<WardrobeItem, "name" | "prose">): string {
  return wardrobeItemLine("Form", form);
}

function itemTagsOn(item: WardrobeItem): boolean {
  return item.imageTagsEnabled === true;
}

/**
 * Pure projection of a card (character data or a persona card) through what one chat wears.
 * Runs after Card Field Alternatives, so an Appearance alternative is the base.
 *
 * Both kinds write their line from the same text (#10255, `wardrobeItemFullText`): prose, else description, else
 * ticked image tags, else the name alone (`Current form: Wolf`).
 *
 * - Form (a transformation, a disguise) with prose replaces Appearance with `Form (<name>): <prose>`, and its
 *   image tags and negatives replace the card's. Without its own ticked tags, image prompts fall
 *   back to its prose, never to the card's tags, which describe a different look (same rule as
 *   Appearance alternatives). A Form with no prose keeps the card's Appearance with its line after it, and the
 *   card's tags too unless it ticks its own.
 * - Outfit adds `Outfit (<name>): <text>` after whatever Appearance is active. When that
 *   Appearance is sent as image tags, the outfit's ticked tags (else its prose) are appended;
 *   when it is sent as prose, the outfit line is already in it. Its ticked negatives are merged.
 *
 * - With no outfit picked, the card's default outfit (#10170) applies the same way, marked `default` in
 *   `wardrobeActive` so `currentWardrobeLines` leaves it out, unless a Form with prose is worn (#10255).
 *
 * `extensions.wardrobeActive` records the resolved items for later consumers (`{{outfit}}`,
 * sprite folders). The authored card is never mutated.
 */
export function applyCardWardrobe<T extends Record<string, unknown>>(
  data: T,
  pick: WardrobePick | null | undefined,
): T {
  const extensions = record(data.extensions);
  if (!pick && !record(extensions.wardrobe).items) return data;
  const { form, outfit, outfitIsDefault } = resolveActiveWardrobe(extensions.wardrobe, pick);
  if (!form && !outfit) return data;
  const spriteLink = wardrobeSpriteLink({ form, outfit });

  let appearance = trimmedStringOrEmpty(extensions.appearance) || trimmedStringOrEmpty(data.appearance);
  let tagsOn = extensions.imageAppearanceEnabled === true;
  let tags = trimmedStringOrEmpty(extensions.imageAppearance);
  let negative = trimmedStringOrEmpty(extensions.imageNegativeTags);

  if (form) {
    const formLine = wardrobeFormLine({ name: form.name, prose: wardrobeItemFullText(form) });
    // A Form with no prose is the card's look plus its line (its description or tags, else its name), never no look.
    appearance = wardrobeFormReplacesAppearance(form) ? formLine : [appearance, formLine].filter(Boolean).join("\n\n");
    if (trimmedStringOrEmpty(form.prose) || itemTagsOn(form)) {
      tagsOn = itemTagsOn(form);
      tags = tagsOn ? trimmedStringOrEmpty(form.imageTags) : "";
      negative = tagsOn ? trimmedStringOrEmpty(form.imageNegativeTags) : "";
    }
  }

  // An outfit without prose still has to reach a card that sends prose: its description, else its ticked tags.
  const outfitText = outfit ? wardrobeItemFullText(outfit) : "";
  // The segment appended to the card's tags, kept so the image prompt writer can split it off and label it
  // (splitWardrobeOutfit).
  let outfitTags = "";
  if (outfit) {
    appearance = [appearance, wardrobeOutfitLine({ name: outfit.name, prose: outfitText })]
      .filter(Boolean)
      .join("\n\n");
    const outfitOn = itemTagsOn(outfit);
    if (tagsOn && tags) {
      outfitTags = trimTagSeparators(
        (outfitOn && trimmedStringOrEmpty(outfit.imageTags)) || trimmedStringOrEmpty(outfit.prose),
      );
      tags = joinTags(tags, outfitTags);
    }
    const outfitNegative = outfitOn ? trimmedStringOrEmpty(outfit.imageNegativeTags) : "";
    if (outfitNegative) {
      negative = joinTags(tagsOn ? negative : "", outfitNegative);
      // Negatives only count under the checkmark. Ticking it with empty tags keeps the prose fallback.
      if (!tagsOn) {
        tagsOn = true;
        tags = "";
      }
    }
  }

  const projectedExtensions: Record<string, unknown> = {
    ...extensions,
    appearance,
    imageAppearanceEnabled: tagsOn,
    imageAppearance: tags,
    imageNegativeTags: negative,
    wardrobeActive: {
      form: form
        ? {
            id: form.id,
            name: form.name,
            description: wardrobeItemShortText(form),
            ...(form.images ? { images: form.images } : {}),
          }
        : null,
      // The Form's folder wins over the Outfit's and is locked (#10076): a transformation changes face and body.
      spriteFolderId: spriteLink?.folderId ?? null,
      spriteFolderLocked: spriteLink?.locked ?? false,
      outfit: outfit
        ? {
            id: outfit.id,
            name: outfit.name,
            prose: outfitText,
            description: wardrobeItemShortText(outfit),
            tags: outfitTags,
            ...(outfitIsDefault ? { default: true } : {}),
            ...(outfit.images ? { images: outfit.images } : {}),
          }
        : null,
    },
  };
  const projected: Record<string, unknown> = { ...data, extensions: projectedExtensions };
  // Legacy imports also carry Appearance at the top level; keep older readers on the same text.
  if (Object.hasOwn(data, "appearance")) projected.appearance = appearance;
  return projected as T;
}

/** One outfit a tracker may switch a character into (#10134). */
export interface WardrobeOutfitChoice {
  id: string;
  name: string;
  /** The item's one-line description, else its prose, else its ticked image tags; cut to `maxLength`. */
  description: string;
}

/**
 * The card's Outfits and Forms and the ids of the ones this chat has on, for the Character Tracker's
 * `<wardrobe_options>`. Reads a projected card (`getById` with the chat), whose `wardrobeActive` names the worn ones.
 */
export function wardrobeOutfitChoices(
  data: unknown,
  maxLength: number,
): {
  outfits: WardrobeOutfitChoice[];
  wornOutfitId: string | null;
  /** The worn outfit is the card's soft default (#10170), not a pick. */
  wornOutfitIsDefault: boolean;
  forms: WardrobeOutfitChoice[];
  wornFormId: string | null;
} {
  const extensions = record(record(data).extensions);
  const items = normalizeWardrobeItems(extensions.wardrobe).filter((item) => trimmedStringOrEmpty(item.name));
  const choices = (mode: WardrobeItem["mode"]) =>
    items
      .filter((item) => item.mode === mode)
      .map((item) => {
        const description =
          trimmedStringOrEmpty(item.description) ||
          trimmedStringOrEmpty(item.prose) ||
          (itemTagsOn(item) ? trimmedStringOrEmpty(item.imageTags) : "");
        return {
          id: item.id,
          name: trimmedStringOrEmpty(item.name),
          description: description.length > maxLength ? `${description.slice(0, maxLength).trimEnd()}…` : description,
        };
      });
  const worn = (slot: "outfit" | "form", list: WardrobeOutfitChoice[]) => {
    const id = trimmedStringOrEmpty(record(record(extensions.wardrobeActive)[slot]).id);
    return id && list.some((choice) => choice.id === id) ? id : null;
  };
  const outfits = choices("outfit");
  const forms = choices("transformation");
  const wornOutfitId = worn("outfit", outfits);
  const wornOutfitIsDefault =
    wornOutfitId !== null && record(record(extensions.wardrobeActive).outfit).default === true;
  return { outfits, wornOutfitId, wornOutfitIsDefault, forms, wornFormId: worn("form", forms) };
}

/**
 * What each of a card's wardrobe pictures is, by path (#10229), so a picture re-read by path alone (Regenerate) keeps
 * its NovelAI role: a transformation's picture, or an Outfit picture marked "Only the outfit".
 */
export function wardrobePictureMarks(data: unknown): { formPaths: string[]; outfitOnlyPaths: string[] } {
  const formPaths: string[] = [];
  const outfitOnlyPaths: string[] = [];
  for (const item of normalizeWardrobeItems(record(record(data).extensions).wardrobe)) {
    for (const image of item.images ?? []) {
      if (item.mode === "transformation") formPaths.push(image.path);
      else if (image.outfitOnly) outfitOnlyPaths.push(image.path);
    }
  }
  return { formPaths, outfitOnlyPaths };
}

/** The `{{outfit}}` text for a projected card: the worn outfit's line, or "". */
export function activeWardrobeOutfitText(data: unknown): string {
  const active = record(record(record(data).extensions).wardrobeActive);
  const outfit = record(active.outfit);
  return wardrobeOutfitLine({ name: trimmedStringOrEmpty(outfit.name), prose: trimmedStringOrEmpty(outfit.prose) });
}

/** One worn item's reference pictures, as `activeWardrobeReferenceImages` returns them. */
export interface WardrobeReferenceImages {
  mode: WardrobeItem["mode"];
  name: string;
  images: LorebookEntryImage[];
}

function readActiveImages(value: unknown): LorebookEntryImage[] {
  const images = record(value).images;
  if (!Array.isArray(images)) return [];
  return (
    images
      .map((image) => lorebookEntryImageSchema.safeParse(image))
      .flatMap((parsed) => (parsed.success ? [parsed.data] : []))
      .slice(0, MAX_LOREBOOK_ENTRY_IMAGES)
      // A picture kept out of the references (#10274), e.g. one that is only the avatar.
      .filter((image) => image.notReference !== true)
  );
}

/**
 * The worn Form's and Outfit's reference pictures on a card projected by `applyCardWardrobe` (#10096), Form first.
 * Only pictures that are references (not `notReference`, #10274); items without one are left out, so an empty list
 * means "send the usual reference".
 */
export function activeWardrobeReferenceImages(data: unknown): WardrobeReferenceImages[] {
  const active = record(record(record(data).extensions).wardrobeActive);
  const result: WardrobeReferenceImages[] = [];
  for (const mode of ["transformation", "outfit"] as const) {
    const item = record(mode === "transformation" ? active.form : active.outfit);
    const images = readActiveImages(item);
    if (images.length) result.push({ mode, name: trimmedStringOrEmpty(item.name), images });
  }
  return result;
}

/**
 * The `<current_wardrobe>` lines for a card projected by `applyCardWardrobe` (#10097), placed after the chat history
 * so the narrator doesn't lose what this chat has someone wear under older text. Forms and Outfits alike by their short
 * text (#10255, `wardrobeItemShortText`): `Raven has taken the "Possessed" form: …` and `Raven is wearing the "Cloak"
 * outfit: …`. The full look is in Appearance; this is the reminder. `CURRENT_WARDROBE_HEADER` says once what each
 * kind replaces. Empty when nothing is worn, and the card's default outfit (#10170) adds nothing: it is the usual
 * look, not a rule.
 */
export function currentWardrobeLines(name: string, data: unknown): string[] {
  const active = record(record(record(data).extensions).wardrobeActive);
  const who = trimmedStringOrEmpty(name) || "The character";
  const lines: string[] = [];
  const sentence = (value: string) => (/[.!?…]$/u.test(value) ? value : `${value}.`);
  // A sentence, the name quoted, not an `Outfit (Name)` label.
  const line = (verb: string, kind: "form" | "outfit", item: Record<string, unknown>) => {
    const itemName = trimmedStringOrEmpty(item.name);
    // `description` is the projection's short text; a hand-made `wardrobeActive` may carry prose only.
    const short =
      trimmedStringOrEmpty(item.description) || wardrobeItemShortText({ prose: trimmedStringOrEmpty(item.prose) });
    const label = itemName ? `the "${itemName}" ${kind}` : kind === "form" ? "a form" : "an outfit";
    return `${who} ${verb} ${short ? `${label}: ${sentence(short)}` : `${label}.`}`;
  };
  const form = record(active.form);
  if (trimmedStringOrEmpty(form.name) || trimmedStringOrEmpty(form.description))
    lines.push(line("has taken", "form", form));
  const outfit = record(active.outfit);
  // The soft default (#10170) is the usual look, already in Appearance: no reminder to keep wearing it.
  if (outfit.default !== true && (trimmedStringOrEmpty(outfit.name) || trimmedStringOrEmpty(outfit.description))) {
    lines.push(line("is wearing", "outfit", outfit));
  }
  return lines;
}

/** An outfit or Form (#10255) a trigger tag can bring up in `<current_wardrobe>` (#10176). */
export interface WardrobeTriggerCandidate {
  /** Missing on candidates from before #10255: an outfit. */
  kind?: "outfit" | "form";
  name: string;
  /** The description, else the prose, else the ticked image tags, cut like the tracker's choices. */
  description: string;
  keys: string[];
}

/** At most this many triggered outfits per person and turn (#10176). */
export const WARDROBE_TRIGGER_MAX = 3;

/**
 * The outfits and Forms (#10255) of a projected card (`getById` with the chat) that have trigger tags, minus the ones
 * worn (the soft default included: it is already in Appearance). Wardrobe order.
 */
export function wardrobeTriggerCandidates(data: unknown): WardrobeTriggerCandidate[] {
  const extensions = record(record(data).extensions);
  const active = record(extensions.wardrobeActive);
  const worn = new Set(
    [trimmedStringOrEmpty(record(active.outfit).id), trimmedStringOrEmpty(record(active.form).id)].filter(Boolean),
  );
  return normalizeWardrobeItems(extensions.wardrobe).flatMap((item) => {
    const name = trimmedStringOrEmpty(item.name);
    if (!name || worn.has(item.id) || !item.triggerTags?.length) return [];
    const kind = item.mode === "transformation" ? ("form" as const) : ("outfit" as const);
    return [{ kind, name, description: wardrobeItemShortText(item), keys: item.triggerTags }];
  });
}

/**
 * The candidates whose keys a recent message names, lorebook style (whole words, ignoring case, no regex). More than
 * WARDROBE_TRIGGER_MAX: a window of that many in wardrobe order, starting at `seed` and wrapping, so outfits sharing a
 * key take turns ("a shuffle"). The seed is the chat's message count, which moves by about 2 per turn; a step
 * smaller than the window still shows every match over a few turns.
 */
export function matchWardrobeTriggers(
  candidates: readonly WardrobeTriggerCandidate[],
  scanText: string,
  seed: number,
): WardrobeTriggerCandidate[] {
  if (!scanText.trim()) return [];
  const options = { useRegex: false, matchWholeWords: true, caseSensitive: false } as const;
  const matched = candidates.filter((candidate) => candidate.keys.some((key) => testKeyword(key, scanText, options)));
  if (matched.length <= WARDROBE_TRIGGER_MAX) return matched;
  const start = ((Math.trunc(seed) % matched.length) + matched.length) % matched.length;
  return Array.from({ length: WARDROBE_TRIGGER_MAX }, (_, offset) => matched[(start + offset) % matched.length]!);
}

/**
 * One person's triggered outfits and Forms as a `<current_wardrobe>` group (#10176, Forms #10255), or "" when none
 * matched. Outfits first, then Forms, each under its own line.
 */
export function wardrobeHintBlock(name: string, matched: readonly WardrobeTriggerCandidate[]): string {
  const who = trimmedStringOrEmpty(name) || "The character";
  const item = ({ name: itemName, description }: WardrobeTriggerCandidate) =>
    description ? `- ${itemName}: ${description}` : `- ${itemName}`;
  const outfits = matched.filter((candidate) => candidate.kind !== "form");
  const forms = matched.filter((candidate) => candidate.kind === "form");
  return [
    ...(outfits.length
      ? [
          `Saved outfits ${who} owns that fit the scene, to use only if the story calls for a change:`,
          ...outfits.map(item),
        ]
      : []),
    ...(forms.length
      ? [`Forms ${who} can take that fit the scene, to use only if the story calls for one:`, ...forms.map(item)]
      : []),
  ].join("\n");
}

/** The first line of `<current_wardrobe>`, said once for everyone listed (#10170; Forms #10255). */
export const CURRENT_WARDROBE_HEADER =
  "What these characters wear, or have turned into, in this chat now. A form changes that character's appearance; an outfit replaces the clothing in it.";

/** The sprite folder the worn Form or Outfit links, or null: the Form's wins and is locked (#10076). */
export function wardrobeSpriteLink(active: ActiveWardrobe): WardrobeSpriteLink | null {
  if (active.form?.spriteFolderId) return { folderId: active.form.spriteFolderId, locked: true };
  if (active.outfit?.spriteFolderId) return { folderId: active.outfit.spriteFolderId, locked: false };
  return null;
}

/** Every sprite folder some item of the card's wardrobe links, worn or not (#10095); see `heldBackSpriteFolderIds`. */
export function wardrobeLinkedSpriteFolderIds(data: unknown): string[] {
  const items = normalizeWardrobeItems(record(record(data).extensions).wardrobe);
  return [...new Set(items.flatMap((item) => (item.spriteFolderId ? [item.spriteFolderId] : [])))];
}

/** The sprite link of a card projected by `applyCardWardrobe`, or null. Resolve it against the sprite catalog. */
export function activeWardrobeSpriteLink(data: unknown): WardrobeSpriteLink | null {
  const active = record(record(record(data).extensions).wardrobeActive);
  const folderId = trimmedStringOrEmpty(active.spriteFolderId);
  return folderId ? { folderId, locked: active.spriteFolderLocked === true } : null;
}

/** The sprite link of what this chat has an entity wear, from the chat's pick and the entity's own wardrobe. */
export function chatWardrobeSpriteLink(
  chatMetadata: unknown,
  kind: WardrobeEntityKind,
  entityId: string,
  wardrobe: unknown,
): WardrobeSpriteLink | null {
  return wardrobeSpriteLink(resolveActiveWardrobe(wardrobe, readChatWardrobePick(chatMetadata, kind, entityId)));
}

/** A worn item's picture standing in for the wearer's avatar in one chat (#10274), served from `path`. */
export interface WardrobeAvatar {
  path: string;
  crop: AvatarCrop | null;
}

function itemAvatar(item: WardrobeItem): WardrobeAvatar | null {
  const image = item.images?.find((candidate) => candidate.asAvatar === true);
  return image ? { path: image.path, crop: image.avatarCrop ?? null } : null;
}

/**
 * The picture that stands in for the avatar (#10274), or null for the plain avatar. A worn Form decides: its avatar
 * picture, or none, since an Outfit's picture may show the body the Form changed. An Outfit's shows only without one.
 */
export function wardrobeAvatar(active: ActiveWardrobe): WardrobeAvatar | null {
  if (active.form) return itemAvatar(active.form);
  return active.outfit ? itemAvatar(active.outfit) : null;
}

/** A card's own wardrobe (`extensions.wardrobe`) from its data, an object or the storage column's JSON string. */
export function cardWardrobe(data: unknown): unknown {
  if (typeof data !== "string") return record(record(data).extensions).wardrobe;
  try {
    return record(record(JSON.parse(data)).extensions).wardrobe;
  } catch {
    return undefined;
  }
}

/** The avatar picture of what this chat has an entity wear, from the chat's pick and the entity's own wardrobe. */
export function chatWardrobeAvatar(
  chatMetadata: unknown,
  kind: WardrobeEntityKind,
  entityId: string,
  wardrobe: unknown,
): WardrobeAvatar | null {
  return wardrobeAvatar(resolveActiveWardrobe(wardrobe, readChatWardrobePick(chatMetadata, kind, entityId)));
}

/** The worn outfit's name and the tag segment it appended to the card's image tags, or null. */
export function activeWardrobeOutfitTags(data: unknown): { name: string; tags: string } | null {
  const outfit = record(record(record(record(data).extensions).wardrobeActive).outfit);
  const tags = trimmedStringOrEmpty(outfit.tags);
  return tags ? { name: trimmedStringOrEmpty(outfit.name), tags } : null;
}

/**
 * For the image prompt writer only: splits the worn outfit off the end of a card's appearance,
 * so the writer gets it as its own `[Name] Outfit (<name>): …` line and can drop the card's
 * default clothing for it. Tag cards end with the outfit's tag segment (`outfit.tags`), prose
 * cards with its `Outfit (<name>): …` line (`outfitLine`). Anything that sends the appearance to
 * the image model as it is keeps the plain text; an appearance that does not end with the
 * outfit (a scene override, an edit) comes back whole, with no outfit.
 */
export function splitWardrobeOutfit(
  appearance: string,
  outfit: { name?: string; tags?: string } | null | undefined,
  outfitLine?: string | null,
): { appearance: string; outfit: string } {
  const cut = (value: string, tail: string) => {
    if (!tail || !value.endsWith(tail) || value.length === tail.length) return null;
    // Only at a tag boundary, so an outfit tag "dress" never cuts "sundress" in two.
    const before = value[value.length - tail.length - 1]!;
    if (before !== "," && !/\s/.test(before)) return null;
    const base = trimTagSeparators(value.slice(0, value.length - tail.length));
    return base || null;
  };
  // The image override reaches the writer with whitespace runs collapsed; compare tags the same way.
  const collapse = (value: string) => value.trim().replace(/\s+/g, " ");
  const tags = collapse(trimmedStringOrEmpty(outfit?.tags));
  const tagBase = cut(collapse(appearance), tags);
  if (tagBase)
    return {
      appearance: tagBase,
      outfit: wardrobeOutfitLine({ name: trimmedStringOrEmpty(outfit?.name), prose: tags }),
    };
  const line = trimmedStringOrEmpty(outfitLine);
  const proseBase = cut(appearance.trim(), line);
  if (proseBase) return { appearance: proseBase, outfit: line };
  return { appearance, outfit: "" };
}
