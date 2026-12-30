/**
 * The wardrobe item wand (#10461): rewrites one outfit or Form from the author's draft of it, the card and the rest of
 * the wardrobe, on the summary connection like the card field wand. It edits the item it was clicked on;
 * it never makes a new one.
 */
import { z } from "zod";
import {
  WARDROBE_ITEM_DESCRIPTION_MAX,
  WARDROBE_ITEM_NAME_MAX,
  WARDROBE_MODES,
  cutWardrobeText,
} from "@marinara-engine/shared";
import { logDebugOverride } from "../../lib/logger.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import type { ResolvedChatSummaryConnection } from "../chat-summary/connection-resolution.js";
import { parseGameJsonish } from "../game/jsonish.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { SHARED_DRAFT_RULES, completeCardGeneration, draftMessage, loggedMessages } from "./card-field-generation.js";

export const WARDROBE_ITEM_GENERATION_TARGETS = ["prose", "imageTags"] as const;

export const wardrobeItemGenerationSchema = z.object({
  /** The item's open tab: Prose writes name, description and prose; Image tags writes its tag line. */
  target: z.enum(WARDROBE_ITEM_GENERATION_TARGETS),
  item: z.object({
    name: z.string(),
    mode: z.enum(WARDROBE_MODES),
    description: z.string().default(""),
    prose: z.string(),
    imageTags: z.string().default(""),
  }),
  /** The editor's unsaved card, the reference for the same identity. */
  card: z.object({
    name: z.string(),
    description: z.string(),
    appearance: z.string(),
    imageAppearance: z.string().default(""),
    personality: z.string().default(""),
    backstory: z.string().default(""),
    scenario: z.string().default(""),
  }),
  /** The rest of the wardrobe, so a new item gets a name and a look of its own. */
  otherItems: z
    .array(z.object({ name: z.string(), mode: z.enum(WARDROBE_MODES), description: z.string().default("") }))
    .default([]),
  debugMode: z.boolean().optional(),
});

export type WardrobeItemGenerationRequest = z.infer<typeof wardrobeItemGenerationSchema>;
export type WardrobeItemGenerationResult = { name?: string; description?: string; prose?: string; imageTags?: string };

const NAME_RULE =
  'Keep the item\'s name when it already reads as a final name ("Beach bikini set", "Wolf form"). Replace it when it reads as a draft or a placeholder ("outfit a for beach", "Outfit 3", "new form", empty), using what the draft says it is for.';

function buildProseMessages(kind: "character" | "persona", request: WardrobeItemGenerationRequest): ChatMessage[] {
  const outfit = request.item.mode === "outfit";
  const { imageAppearance: _tags, ...card } = request.card;
  return [
    {
      role: "system",
      content: [
        `Write one ${outfit ? "outfit" : "transformation (Form)"} from the wardrobe of a ${kind} card.`,
        outfit
          ? "An outfit is added after the card's Appearance while a chat wears it. Describe only what is worn and carried: garments, materials, colours, fit, footwear, accessories, and how they are worn. Do not repeat the body, face or hair from Appearance."
          : "A Form replaces the card's Appearance while a chat is in it. Describe the whole changed look: body, build, face, hair, skin or fur, markings, and what it wears, if anything. Keep what the draft and Appearance say stays the same.",
        'Return only a JSON object with three string keys, with no code fence or commentary: {"name": "...", "description": "...", "prose": "..."}.',
        `name: at most ${WARDROBE_ITEM_NAME_MAX} characters. ${NAME_RULE}`,
        `description: one line of at most ${WARDROBE_ITEM_DESCRIPTION_MAX} characters that sums the item up, such as "Grey hoodie, jeans, worn sneakers".`,
        "prose: between 40 and 200 words of third-person prose, written to sit inside a character card.",
        "Use the item's draft as the basis: preserve its descriptors, keywords, facts and intended direction while expanding it. Use the card only as reference for the same identity.",
        ...(request.otherItems.length
          ? ["The otherItems field lists what the wardrobe already holds. Do not repeat a name or a look from it."]
          : []),
        SHARED_DRAFT_RULES[0],
        SHARED_DRAFT_RULES[1],
      ].join("\n"),
    },
    draftMessage({
      item: {
        name: request.item.name,
        mode: request.item.mode,
        description: request.item.description,
        prose: request.item.prose,
      },
      ...(request.otherItems.length ? { otherItems: request.otherItems } : {}),
      card,
    }),
  ];
}

/**
 * An outfit's tags are appended to the card's tags, so they are clothing only. A Form's replace them, so a Form's line
 * is a whole look with its own count tag. The author's own tags (LoRA triggers) stay, as on the card's tags wand.
 */
function buildImageTagsMessages(kind: "character" | "persona", request: WardrobeItemGenerationRequest): ChatMessage[] {
  const outfit = request.item.mode === "outfit";
  const { name, description, appearance, imageAppearance } = request.card;
  return [
    {
      role: "system",
      content: [
        `Write only the image tags for one ${outfit ? "outfit" : "transformation (Form)"} from the wardrobe of a ${kind} card: one line of tags that image models read.`,
        "Return only the tag line, with no heading, code fence, or commentary.",
        "Use Danbooru-style tags: lowercase English, spaces instead of underscores, separated by a comma and a space.",
        outfit
          ? "These tags are appended after the card's own image tags, which already describe the body. Tag only what is worn and carried: garments, colours, materials, footwear and accessories. No count tag, no body, face or hair tags."
          : `These tags replace the card's own image tags while the Form is worn. After any of the author's kept tags, give one count tag (1girl, 1boy, or 1other), then the whole changed look: body and build, hair, eyes, skin or fur, markings, and what it wears.`,
        "Every tag must come from something the item's draft or the card states. Never guess or add details neither states. Prefer plain descriptive tags over specific named tags you are not sure exist.",
        "Leave out expressions, poses, and settings that change from scene to scene.",
        "The item's imageTags field holds the author's current tags. Keep every tag there that the draft's prose does not explain, such as LoRA trigger words or the author's own picks, exactly as written and at the start of the line. Do not repeat a tag.",
        SHARED_DRAFT_RULES[0],
      ].join("\n"),
    },
    // A tag has to come from something seen, so the rest of the card stays out.
    draftMessage({ item: request.item, card: { name, description, appearance, imageAppearance } }),
  ];
}

/** Instructions stay separate from the author's draft, which is reference data. */
export function buildWardrobeItemMessages(kind: "character" | "persona", request: WardrobeItemGenerationRequest) {
  return request.target === "imageTags" ? buildImageTagsMessages(kind, request) : buildProseMessages(kind, request);
}

const oneLine = (value: string) => value.replace(/\s*\n+\s*/g, " ").trim();

/**
 * Reads the prose answer leniently: a key the model left out or left empty keeps the item's own value (the client
 * skips it), and every value is cut to what the item takes, as an import would. Nothing usable is an error.
 */
export function parseWardrobeItemProse(raw: string): WardrobeItemGenerationResult {
  let parsed: unknown;
  try {
    parsed = parseGameJsonish(raw);
  } catch {
    parsed = undefined;
  }
  const record =
    parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  const field = (key: string) => (typeof record[key] === "string" ? (record[key] as string).trim() : "");
  const result: WardrobeItemGenerationResult = {};
  const name = cutWardrobeText(oneLine(field("name")), WARDROBE_ITEM_NAME_MAX).trim();
  if (name) result.name = name;
  const description = cutWardrobeText(oneLine(field("description")), WARDROBE_ITEM_DESCRIPTION_MAX).trim();
  if (description) result.description = description;
  const prose = field("prose");
  if (prose) result.prose = prose;
  if (!result.prose && !result.name && !result.description) {
    throw new Error("Wardrobe item generation returned no usable text. Your item was kept; try again.");
  }
  return result;
}

/** One tag line: a model that breaks it over lines still gives one comma-separated list. */
export function parseWardrobeItemTags(raw: string): string {
  const tags = raw
    .replace(/^```[a-z]*\s*|\s*```$/gi, "")
    .split(/\s*\n+\s*/)
    .map((line) => line.replace(/^[,\s]+|[,\s]+$/g, ""))
    .filter(Boolean)
    .join(", ");
  if (!tags) throw new Error("Wardrobe item generation returned no tags. Your item was kept; try again.");
  return tags;
}

export async function generateWardrobeItem(args: {
  kind: "character" | "persona";
  entityId: string;
  request: WardrobeItemGenerationRequest;
  signal?: AbortSignal;
  connection: Extract<ResolvedChatSummaryConnection, { ok: true }>;
}): Promise<WardrobeItemGenerationResult> {
  args.signal?.throwIfAborted();
  const messages = buildWardrobeItemMessages(args.kind, args.request);
  logDebugOverride(
    args.request.debugMode === true || isDebugAgentsEnabled(),
    "[debug/wardrobe-item/%s/%s/%s] prompt:\n%s",
    args.kind,
    args.entityId,
    args.request.target,
    loggedMessages(messages),
  );
  const text = await completeCardGeneration({
    connection: args.connection,
    messages,
    maxTokens: 2048,
    signal: args.signal,
  });
  return args.request.target === "imageTags"
    ? { imageTags: parseWardrobeItemTags(text) }
    : parseWardrobeItemProse(text);
}
