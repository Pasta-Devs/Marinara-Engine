import type { ImageGenerationDefaultsProfile, NovelAiReferenceRole } from "@marinara-engine/shared";

/**
 * What a reference picture is, for a NovelAI reference budget (#10227). The order here is the drop order's reverse:
 * a cut removes a lorebook picture first and a main picture of a character the writer named last.
 */
export type ReferencePictureKind = "requested" | "cast" | "persona" | "outfit" | "form" | "location" | "lorebook";

const DROP_RANK: Record<ReferencePictureKind, number> = {
  requested: 0,
  cast: 1,
  persona: 2,
  outfit: 3,
  form: 4,
  location: 5,
  lorebook: 6,
};

export interface ReferencePicture {
  /** Raw base64, as image requests take it. */
  image: string;
  /** Who or what the picture shows, for the prompt's reference line. */
  name: string;
  kind: ReferencePictureKind;
  /** A wardrobe picture's stored path, recorded so Regenerate sends it again. */
  wardrobePath?: string;
  /** Set on a worn Form's picture that took this owner's main slot. */
  replacesId?: string;
  /** A lorebook picture's stored path. */
  lorebookPath?: string;
  /** The character or persona a main picture shows, so a record can name only those whose picture went out. */
  ownerId?: string;
  /** A wardrobe Outfit picture of someone else wearing the clothes (#10229). */
  outfitOnly?: true;
}

/**
 * How NovelAI V5 should read a picture (#10229): a main or Form picture shows who the character is, so the prompt
 * may dress them; a worn outfit's picture keeps its outfit, or gives only the clothes when someone else wears them.
 * Location and lorebook pictures get no role.
 */
export function referenceRoleOf(picture: Pick<ReferencePicture, "kind" | "outfitOnly">): NovelAiReferenceRole | null {
  switch (picture.kind) {
    case "requested":
    case "cast":
    case "persona":
    case "form":
      return "identity";
    case "outfit":
      return picture.outfitOnly ? "outfit-only" : "outfit";
    default:
      return null;
  }
}

/** The most pictures a chat picture sends at all. */
export const CHAT_REFERENCE_PICTURE_CAP = 6;

/**
 * How many pictures a caller may send to this image connection, or null for no budget. Only NovelAI has one (it
 * bills each Precise Reference); its style reference goes out on top of the caller's list, so it takes one.
 */
export function referencePictureRoom(imageDefaults: ImageGenerationDefaultsProfile | null | undefined): number | null {
  if (imageDefaults?.service !== "novelai") return null;
  const budget = imageDefaults.novelai?.referenceBudget;
  if (typeof budget !== "number") return null;
  return Math.max(0, budget - (budget > 0 && imageDefaults.novelai?.styleReferenceImage ? 1 : 0));
}

/**
 * Keeps at most `room` pictures, in their order. Over the room, the lowest-priority picture goes first (the last of
 * its kind when several tie), so a cut drops lorebook, then location, then wardrobe, then main pictures.
 */
export function fitReferencesToBudget<T extends { kind: ReferencePictureKind }>(
  pictures: readonly T[],
  room: number | null,
): T[] {
  const kept = [...pictures];
  if (room === null) return kept;
  while (kept.length > Math.max(0, room)) {
    let drop = kept.length - 1;
    for (let index = kept.length - 1; index >= 0; index--) {
      if (DROP_RANK[kept[index]!.kind] > DROP_RANK[kept[drop]!.kind]) drop = index;
    }
    kept.splice(drop, 1);
  }
  return kept;
}

/** The wardrobe fields of a generation record, from the pictures that went out (Form pictures first, in pairs). */
export function wardrobeRecordOf(pictures: readonly ReferencePicture[]): {
  wardrobeImagePaths: string[];
  wardrobeReplacedIds: string[];
} {
  const forms = pictures.filter((picture) => picture.wardrobePath && picture.replacesId);
  const extras = pictures.filter((picture) => picture.wardrobePath && !picture.replacesId);
  return {
    wardrobeImagePaths: [...forms, ...extras].map((picture) => picture.wardrobePath!),
    wardrobeReplacedIds: forms.map((picture) => picture.replacesId!),
  };
}

export function castReferenceLine(names: readonly string[]): string | null {
  return names.length > 0
    ? `Attached are reference images of ${names.join(", ")}. Use them only to preserve character likeness and visual identity; the written scene prompt is authoritative for composition, setting, action, mood, framing, and whether any text appears.`
    : null;
}

export function lorebookReferenceLine(labels: readonly string[]): string | null {
  return labels.length > 0
    ? `Attached are reference images for ${labels.join("; ")}. Use them to match how those look; the written scene prompt is authoritative.`
    : null;
}

export interface AssembledReferencePictures {
  /** What the request sends, in order: location, cast, lorebook. */
  images: string[];
  /** Each picture's NovelAI role, index-aligned with `images` (`ImageGenRequest.referenceRoles`). */
  roles: Array<NovelAiReferenceRole | null>;
  cast: ReferencePicture[];
  castLine: string | null;
  locationKept: boolean;
  lorebook: ReferencePicture[];
  lorebookLine: string | null;
  wardrobeImagePaths: string[];
  wardrobeReplacedIds: string[];
  /** Characters whose main picture was kept, in order (persona left out). */
  keptCharacterIds: string[];
  /** Whether the persona's main picture was kept. */
  personaKept: boolean;
}

/**
 * The reference ids a generation record keeps (#10227). Without a budget, every selected id as before; with one,
 * only those whose main picture went out, so Regenerate re-reads the same faces instead of the first in cast order.
 * Likewise when only character sheets went (#11975): Regenerate would add the others' avatars.
 */
export function recordedReferenceIds(
  references: Pick<AssembledReferencePictures, "keptCharacterIds" | "personaKept">,
  selected: { characterIds: string[]; personaId: string | null },
  room: number | null,
  sheetsOnly = false,
): { referenceCharacterIds: string[]; referencePersonaId: string | null } {
  if (room === null && !sheetsOnly)
    return { referenceCharacterIds: selected.characterIds, referencePersonaId: selected.personaId };
  return {
    referenceCharacterIds: references.keptCharacterIds,
    referencePersonaId: references.personaKept ? selected.personaId : null,
  };
}

/**
 * One chat picture's references: the Maps location picture, the cast's (main pictures, then wardrobe extras) and
 * activated lorebook entries' pictures, which fill what the cap leaves. Without a budget the location goes first,
 * the list is cut at six from the end, and lorebook pictures follow; with one, `fitReferencesToBudget` picks what
 * stays. `readLorebook` gets the free room and returns the pictures it read.
 */
export async function assembleReferencePictures(args: {
  location: string | null;
  cast: readonly ReferencePicture[];
  readLorebook?: ((room: number) => Promise<ReferencePicture[]>) | null;
  room: number | null;
}): Promise<AssembledReferencePictures> {
  const candidates: ReferencePicture[] = [
    ...(args.location ? [{ image: args.location, name: "location", kind: "location" as const }] : []),
    ...args.cast,
  ];
  // Lorebook pictures go first in a cut, so read only what the cap (or a smaller budget) leaves after the rest.
  const cap = Math.min(CHAT_REFERENCE_PICTURE_CAP, args.room ?? CHAT_REFERENCE_PICTURE_CAP);
  const lorebookRoom = Math.max(0, cap - candidates.length);
  const lorebook = args.readLorebook && lorebookRoom > 0 ? await args.readLorebook(lorebookRoom) : [];
  const kept =
    args.room === null
      ? [...candidates.slice(0, CHAT_REFERENCE_PICTURE_CAP), ...lorebook]
      : fitReferencesToBudget([...candidates, ...lorebook], Math.min(CHAT_REFERENCE_PICTURE_CAP, args.room));
  const cast = kept.filter((picture) => picture.kind !== "location" && picture.kind !== "lorebook");
  const keptLorebook = kept.filter((picture) => picture.kind === "lorebook");
  return {
    images: kept.map((picture) => picture.image),
    roles: kept.map(referenceRoleOf),
    cast,
    castLine: castReferenceLine(cast.map((picture) => picture.name)),
    locationKept: kept.some((picture) => picture.kind === "location"),
    lorebook: keptLorebook,
    lorebookLine: lorebookReferenceLine(keptLorebook.map((picture) => picture.name)),
    ...wardrobeRecordOf(cast),
    keptCharacterIds: cast
      .filter((picture) => (picture.kind === "requested" || picture.kind === "cast") && picture.ownerId)
      .map((picture) => picture.ownerId!),
    personaKept: cast.some((picture) => picture.kind === "persona"),
  };
}

/** `readLorebookReferenceImages`' result as tagged pictures. */
export function lorebookPictures(
  read: { images: string[]; paths: string[]; labels: string[] } | null | undefined,
): ReferencePicture[] {
  if (!read) return [];
  return read.images.map((image, index) => ({
    image,
    name: read.labels[index] ?? "",
    kind: "lorebook" as const,
    lorebookPath: read.paths[index],
  }));
}
