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

/**
 * Lead prompt for a wardrobe item's picture (#10462): the whole outfit or Form in view, head to feet. The profile's
 * avatar subject tags ("upper body") are left out for this purpose, so the framing here is the only one.
 */
export function buildOutfitFullBodyLeadPrompt(args: { name: string; promptMode: ImagePromptMode }): string {
  const name = args.name.trim() || "Character";
  if (args.promptMode === "danbooru" || args.promptMode === "tagged") return OUTFIT_LEAD_TAGS;
  return `Create a polished full-body character illustration of ${name}. Composition: the whole figure in view from head to feet, standing, clear silhouette, plain background, so the outfit reads completely.`;
}
