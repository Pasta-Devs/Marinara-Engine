import type { PromptOverrideKeyDef } from "../types.js";

export interface CharactersReferenceSheetCtx extends Record<string, string | number | undefined> {
  name: string;
  appearance: string;
}

export interface CharactersLorebookCoverCtx extends Record<string, string | number | undefined> {
  name: string;
  appearance: string;
}

/** The avatar and outfit prompts. `promptMode` and `profileSubjectTags` only pick the built-in text; they are not
 *  template variables, so a saved template reads the same for every prompt grammar. */
export interface CharactersAvatarLeadCtx extends Record<string, string | number | undefined> {
  name: string;
  /** The appearance from the Generate with AI dialog. The route leaves it blank for the built-in text, which it sends
   *  with the appearance kept apart (as before #10752); a saved template places it where `${appearance}` stands. */
  appearance?: string;
  /** The image style profile's prompt grammar: `natural`, `hybrid`, `tagged` or `danbooru`. */
  promptMode: string;
  /** The style profile's avatar subject tags, blank when it has none. */
  profileSubjectTags: string;
}

const isTagGrammar = (promptMode: string) => promptMode === "danbooru" || promptMode === "tagged";

/** The built-in opening line followed by the appearance, joined the way the grammar joins parts. */
const withAppearance = (lead: string, ctx: CharactersAvatarLeadCtx) => {
  const appearance = (ctx.appearance ?? "").trim();
  if (!appearance) return lead;
  if (!lead) return appearance;
  return isTagGrammar(ctx.promptMode) ? `${lead}, ${appearance}` : `${lead} ${appearance}`;
};

const AVATAR_LEAD_EXAMPLE = { name: "Mira", appearance: "auburn braid, green coat, freckles" };

/**
 * An avatar picture. The avatar path has no prompt-writing LLM, so this text goes straight to the image prompt
 * compiler. Prose grammars get a sentence. Tag grammars get nothing when the profile's avatar subject tags already carry
 * the composition, and tags otherwise, so a prose clause never lands inside a tag prompt. A saved template is compiled
 * with `preserveSourcePrompt`, so the compiler keeps it as written instead of distilling it.
 */
export const CHARACTERS_AVATAR_PORTRAIT: PromptOverrideKeyDef<CharactersAvatarLeadCtx> = {
  key: "characters.avatarPortrait",
  label: "Character Avatar Portrait",
  description:
    "Character or Persona avatar → Generate with AI. ${appearance} is the appearance typed in that dialog, and it is sent only where the template puts it. The built-in text follows the image style profile's prompt grammar (a sentence for Natural language, Hybrid and the Off profile, tags for Tags and Danbooru tags, or only ${appearance} when the profile has its own avatar tags); a custom template is sent as written for every grammar, without tags the style profile already adds.",
  variables: [
    { name: "name", description: "Character or Persona name.", example: AVATAR_LEAD_EXAMPLE.name },
    {
      name: "appearance",
      description: "The appearance typed in the Generate with AI dialog.",
      example: AVATAR_LEAD_EXAMPLE.appearance,
    },
  ],
  defaultBuilder: (ctx) => {
    const name = ctx.name.trim() || "Character";
    const hasSubjectTags = ctx.profileSubjectTags.trim().length > 0;
    if (isTagGrammar(ctx.promptMode)) {
      return withAppearance(
        hasSubjectTags ? "" : "solo, portrait, upper body, looking at viewer, centered composition",
        ctx,
      );
    }
    if (hasSubjectTags) return withAppearance(`Create a polished character avatar portrait for ${name}.`, ctx);
    return withAppearance(
      `Create a polished character avatar portrait for ${name}. Composition: centered face-and-shoulders portrait, readable expression, clear silhouette, suitable as a chat avatar.`,
      ctx,
    );
  },
  exampleContext: { ...AVATAR_LEAD_EXAMPLE, promptMode: "natural", profileSubjectTags: "" },
};

/**
 * A wardrobe item's picture (#10462): the whole outfit or Form in view, head to feet. The profile's avatar subject tags
 * ("upper body") are left out for this purpose, so this framing is the only one.
 */
export const CHARACTERS_OUTFIT_PICTURE: PromptOverrideKeyDef<CharactersAvatarLeadCtx> = {
  key: "characters.outfitPicture",
  label: "Wardrobe Outfit Picture",
  description:
    "Wardrobe → an item's Images → Generate with AI. ${appearance} is the appearance in that dialog (the character wearing the item), and it is sent only where the template puts it. The built-in text follows the image style profile's prompt grammar (a sentence for Natural language, Hybrid and the Off profile, tags for Tags and Danbooru tags); a custom template is sent as written for every grammar, without tags the style profile already adds.",
  variables: [
    { name: "name", description: "Character or Persona name.", example: AVATAR_LEAD_EXAMPLE.name },
    {
      name: "appearance",
      description: "The appearance in the Generate with AI dialog: the character wearing this item.",
      example: AVATAR_LEAD_EXAMPLE.appearance,
    },
  ],
  defaultBuilder: (ctx) => {
    const name = ctx.name.trim() || "Character";
    if (isTagGrammar(ctx.promptMode)) {
      return withAppearance("solo, full body, standing, looking at viewer, simple background", ctx);
    }
    return withAppearance(
      `Create a polished full-body character illustration of ${name}. Composition: the whole figure in view from head to feet, standing, clear silhouette, plain background, so the outfit reads completely.`,
      ctx,
    );
  },
  exampleContext: { ...AVATAR_LEAD_EXAMPLE, promptMode: "natural", profileSubjectTags: "" },
};

export const CHARACTERS_LOREBOOK_COVER: PromptOverrideKeyDef<CharactersLorebookCoverCtx> = {
  key: "characters.lorebookCover",
  label: "Lorebook Cover",
  description: "Lorebook editor → cover → Generate with AI: the lorebook's cover illustration.",
  variables: [
    { name: "name", description: "Lorebook title.", example: "The Ashen Marches" },
    {
      name: "appearance",
      description: "What the cover should show.",
      example: "a ruined watchtower above a burning forest at dusk",
    },
  ],
  defaultBuilder: (ctx) =>
    [
      `Cover illustration for a fantasy lore compendium titled "${ctx.name}".`,
      `${ctx.appearance.replace(/[.\s]+$/, "")}.`,
      "Evocative scene or emblem, no text, no lettering.",
    ].join(" "),
  exampleContext: {
    name: "The Ashen Marches",
    appearance: "a ruined watchtower above a burning forest at dusk",
  },
};

export const CHARACTERS_REFERENCE_SHEET: PromptOverrideKeyDef<CharactersReferenceSheetCtx> = {
  key: "characters.referenceSheet",
  label: "Character Reference Sheet",
  description:
    "Character or Persona Character Sheet → Generate with AI, and Gallery → Generate with AI → Character sheet: a reference sheet with several views of the character.",
  variables: [
    { name: "name", description: "Character or Persona name.", example: "Mira" },
    {
      name: "appearance",
      description: "Canonical appearance description.",
      example: "long brown hair, amber eyes, dark travel coat",
    },
  ],
  defaultBuilder: (ctx) =>
    [
      `Create a polished production character design sheet for ${ctx.name}.`,
      `Canonical appearance: ${ctx.appearance.replace(/[.\s]+$/, "")}.`,
      "Show multiple consistent views of the same character: one large full-body hero view, front and back turnaround views in neutral poses, close-up face and costume details, important accessories, and a compact color palette on a clean neutral background.",
      "Keep the same face, body proportions, hairstyle, outfit construction, colors, accessories, and distinguishing features in every view.",
      "Show only this character and keep every body view fully in frame.",
    ].join(" "),
  exampleContext: {
    name: "Mira",
    appearance: "long brown hair, amber eyes, dark travel coat",
  },
};

export interface CharactersGalleryBackgroundCtx extends Record<string, string | number | undefined> {
  name: string;
  appearance: string;
}

export interface CharactersStickerSheetCtx extends Record<string, string | number | undefined> {
  name: string;
  appearance: string;
  count: number;
  cols: number;
  rows: number;
  expressions: string;
}

/** A chat background for a character or Persona's gallery: the place, never the people. */
export const CHARACTERS_GALLERY_BACKGROUND: PromptOverrideKeyDef<CharactersGalleryBackgroundCtx> = {
  key: "characters.galleryBackground",
  label: "Character Gallery Background",
  description:
    "Character or Persona Gallery → Generate with AI → Background: a chat background of a place from their story.",
  variables: [
    { name: "name", description: "Character or Persona the background belongs to.", example: "Mira" },
    {
      name: "appearance",
      description: "The place to paint, or the character's scenario and setting to pick a fitting place from.",
      example: "a cramped alchemy shop above a canal, shelves of glowing bottles, rain on the windows",
    },
  ],
  defaultBuilder: (ctx) =>
    [
      `Wide scenic background art of a location that belongs to ${ctx.name}'s story.`,
      `Scene and context: ${ctx.appearance.replace(/[.\s]+$/, "")}.`,
      "If the context describes people or events, paint only the place where they happen: a fitting, specific location with a clear sense of space, time of day and mood.",
      "Wide-angle environment, full-frame background, detailed but calm enough to sit behind chat messages, with the focal point away from the center.",
      "No people, no characters, no figures, no faces, no text, no lettering, no UI, no borders, no collage.",
    ].join(" "),
  exampleContext: {
    name: "Mira",
    appearance: "a cramped alchemy shop above a canal, shelves of glowing bottles, rain on the windows",
  },
};

/** Blank for a sheet drawn from the character sheet on a connection that gets no words about it (#11975). */
function canonicalAppearance(ctx: CharactersStickerSheetCtx): string[] {
  const appearance = ctx.appearance.replace(/[.\s]+$/, "");
  return appearance ? [`Canonical appearance: ${appearance}.`] : [];
}

function stickerGridLine(ctx: CharactersStickerSheetCtx): string {
  return `Lay out exactly ${ctx.count} separate ${ctx.count === 1 ? "image" : "images"} in an even ${ctx.cols} by ${ctx.rows} grid of equal square cells, reading left to right, top to bottom, in this order: ${ctx.expressions}.`;
}

/** A sheet the client cuts into one gallery sticker per cell. */
export const CHARACTERS_STICKER_SHEET: PromptOverrideKeyDef<CharactersStickerSheetCtx> = {
  key: "characters.stickerSheet",
  label: "Character Sticker Sheet",
  description: "Character or Persona Gallery → Generate with AI → Sticker sheet: each cell becomes its own sticker.",
  variables: [
    { name: "name", description: "Character or Persona name.", example: "Mira" },
    { name: "appearance", description: "Canonical appearance description.", example: "long brown hair, amber eyes" },
    { name: "count", description: "Number of stickers.", example: "9" },
    { name: "cols", description: "Grid columns.", example: "3" },
    { name: "rows", description: "Grid rows.", example: "3" },
    {
      name: "expressions",
      description: "Comma-separated sticker list in grid order.",
      example: "happy, laughing, sad, angry, surprised, love, thinking, sleepy, thumbs up",
    },
  ],
  defaultBuilder: (ctx) =>
    [
      `Create a sticker sheet of expressive chat stickers of ${ctx.name}.`,
      ...canonicalAppearance(ctx),
      stickerGridLine(ctx),
      "Each sticker shows the same character, recognisable in every cell, as a cute, punchy chibi or upper-body pose that acts out its emotion with face, hands and a small prop or effect when it helps.",
      "Every sticker has a thick clean white outline, is centered in its own cell with generous empty space around it, and never touches or overlaps a neighbouring cell.",
      "Plain flat solid pure green (#00FF00) background everywhere, like a green screen, with no green in the stickers themselves; no grid lines, no frames, no shadows on the background, no text, no captions, no speech bubbles, no lettering.",
    ].join(" "),
  exampleContext: {
    name: "Mira",
    appearance: "long brown hair, amber eyes",
    count: 9,
    cols: 3,
    rows: 3,
    expressions: "happy, laughing, sad, angry, surprised, love, thinking, sleepy, thumbs up",
  },
};

/** An emoji sheet: small, face-first icons that read at 32px. */
export const CHARACTERS_EMOJI_SHEET: PromptOverrideKeyDef<CharactersStickerSheetCtx> = {
  key: "characters.emojiSheet",
  label: "Character Emoji Sheet",
  description: "Character or Persona Gallery → Generate with AI → Emoji sheet: each cell becomes its own custom emoji.",
  variables: CHARACTERS_STICKER_SHEET.variables,
  defaultBuilder: (ctx) =>
    [
      `Create a custom emoji sheet of ${ctx.name}'s face.`,
      ...canonicalAppearance(ctx),
      stickerGridLine(ctx),
      "Each emoji is a simple, bold head-and-face icon of the same character with one exaggerated, instantly readable expression, designed to stay clear when shown very small.",
      "Bold shapes, strong outlines, few details, the head filling most of its cell and centered with a small even margin, never touching a neighbouring cell.",
      "Plain flat solid pure green (#00FF00) background everywhere, like a green screen, with no green in the emoji themselves; no grid lines, no frames, no text, no captions, no lettering.",
    ].join(" "),
  exampleContext: CHARACTERS_STICKER_SHEET.exampleContext,
};
