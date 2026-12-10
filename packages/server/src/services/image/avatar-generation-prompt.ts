import type { ImagePromptMode } from "@marinara-engine/shared";

const AVATAR_LEAD_TAG_FALLBACK = "solo, portrait, upper body, looking at viewer, centered composition";
const OUTFIT_LEAD_TAGS = "solo, full body, standing, looking at viewer, simple background";

/**
 * Lead prompt for the avatar "Generate with AI" path, which has no prompt-writing
 * LLM: the compiler keeps this text verbatim. Prose grammars get the classic
 * sentence. Tag grammars (Danbooru, tags) get nothing when the profile's avatar
 * subject tags already carry the composition, and a tag-only fallback otherwise,
 * so a prose clause never lands inside a tag prompt.
 */
export function buildAvatarPortraitLeadPrompt(args: {
  name: string;
  profileSubjectTags: string;
  promptMode: ImagePromptMode;
}): string {
  const name = args.name.trim() || "Character";
  const hasSubjectTags = args.profileSubjectTags.trim().length > 0;
  const taggedGrammar = args.promptMode === "danbooru" || args.promptMode === "tagged";
  if (taggedGrammar) return hasSubjectTags ? "" : AVATAR_LEAD_TAG_FALLBACK;
  if (hasSubjectTags) return `Create a polished character avatar portrait for ${name}.`;
  return `Create a polished character avatar portrait for ${name}. Composition: centered face-and-shoulders portrait, readable expression, clear silhouette, suitable as a chat avatar.`;
}

export type TaggedGalleryPicturePurpose = "character-sheet" | "background" | "cover" | "sticker-sheet" | "emoji-sheet";

const TAGGED_GALLERY_PICTURE_LEADS: Record<TaggedGalleryPicturePurpose, string> = {
  "character-sheet":
    "solo, character sheet, reference sheet, multiple views, turnaround, full body, front view, back view, close-up, color palette, simple background",
  background: "no humans, scenery, landscape, wide shot, detailed background",
  cover: "cover art, illustration, detailed background",
  "sticker-sheet": "chibi, sticker, multiple views, variations, grid, white outline, solo",
  "emoji-sheet": "chibi, emoji, portrait, multiple views, variations, grid, thick outlines, solo",
};

/**
 * Whether a "Create with AI" picture's own template sets its layout, framing and backdrop. Character sheets, covers
 * and sticker or emoji sheets do, so the style profile's per-kind scene tags ("cinematic composition, dramatic
 * lighting") are left out of them: they fight the sheet's "simple background". Avatars and backgrounds keep them.
 */
export function galleryPictureTemplateOwnsLayout(purpose: string | undefined): boolean {
  return (
    purpose === "character-sheet" || purpose === "cover" || purpose === "sticker-sheet" || purpose === "emoji-sheet"
  );
}

const TAGGED_SHEET_BACKGROUND = "green background, simple background, no text";

/**
 * Tag-grammar prompt for the gallery's character sheet, background, cover, sticker and emoji pictures. Their
 * built-in templates are sentences, which a tag model such as NovelAI reads as noise; a tag profile, or any NovelAI
 * connection, gets these tags with the appearance or scene text after them instead. A sheet lists its cells as
 * expression tags in grid order and keeps the green screen the client cuts it from, or `sheetBackground` (the
 * transparency tags) for a see-through sheet.
 */
export function buildTaggedGalleryPicturePrompt(
  purpose: TaggedGalleryPicturePurpose,
  appearance: string,
  sheet?: {
    expressions: readonly string[];
    sheetBackground?: string;
    /** One sticker on its own picture (a tag model can't be held to a grid): no sheet tags. */
    single?: boolean;
  },
): string {
  const isSheet = purpose === "sticker-sheet" || purpose === "emoji-sheet";
  const lead = sheet?.single
    ? TAGGED_GALLERY_PICTURE_LEADS[purpose].replace(/,\s*(multiple views|variations|grid)\b/gu, "")
    : TAGGED_GALLERY_PICTURE_LEADS[purpose];
  return [
    lead,
    appearance.trim().replace(/[.\s]+$/u, ""),
    isSheet
      ? (sheet?.expressions ?? [])
          .map((expression) => expression.trim().toLowerCase())
          .filter(Boolean)
          .join(", ")
      : "",
    isSheet ? sheet?.sheetBackground?.trim() || TAGGED_SHEET_BACKGROUND : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * Lead prompt for a wardrobe item's picture (#10462): the whole outfit or Form in view, head to feet. The profile's
 * avatar subject tags ("upper body") are left out for this purpose, so the framing here is the only one.
 */
export function buildOutfitFullBodyLeadPrompt(args: { name: string; promptMode: ImagePromptMode }): string {
  const name = args.name.trim() || "Character";
  if (args.promptMode === "danbooru" || args.promptMode === "tagged") return OUTFIT_LEAD_TAGS;
  return `Create a polished full-body character illustration of ${name}. Composition: the whole figure in view from head to feet, standing, clear silhouette, plain background, so the outfit reads completely.`;
}
