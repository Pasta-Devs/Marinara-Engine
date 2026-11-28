import type { ImagePromptMode } from "@marinara-engine/shared";

const AVATAR_LEAD_TAG_FALLBACK = "solo, portrait, upper body, looking at viewer, centered composition";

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

export type TaggedGalleryPicturePurpose = "character-sheet" | "background" | "cover";

const TAGGED_GALLERY_PICTURE_LEADS: Record<TaggedGalleryPicturePurpose, string> = {
  "character-sheet":
    "solo, character sheet, reference sheet, multiple views, turnaround, full body, front view, back view, close-up, color palette, simple background",
  background: "no humans, scenery, landscape, wide shot, detailed background",
  cover: "cover art, illustration, detailed background",
};

/**
 * Tag-grammar prompt for the gallery's character sheet, background and cover pictures. Their built-in templates
 * are sentences, which a tag model such as NovelAI reads as noise; a tag profile, or any NovelAI connection,
 * gets these tags with the appearance or scene text after them instead.
 */
export function buildTaggedGalleryPicturePrompt(purpose: TaggedGalleryPicturePurpose, appearance: string): string {
  return [TAGGED_GALLERY_PICTURE_LEADS[purpose], appearance.trim().replace(/[.\s]+$/u, "")].filter(Boolean).join(", ");
}
