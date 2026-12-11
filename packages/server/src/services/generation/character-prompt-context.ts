import {
  activeWardrobeOutfitTags,
  activeWardrobeSpriteLink,
  wardrobeLinkedSpriteFolderIds,
  wardrobeOutfitChoices,
  TRACKER_WARDROBE_DESCRIPTION_MAX,
  type WardrobeOutfitChoice,
  type WardrobeSpriteLink,
  activeWardrobeOutfitText,
  formatRpgStatsForPrompt,
  nameToXmlTag,
  normalizeNameAliases,
  normalizeRpgStatPools,
  readImageAppearanceOverride,
  readImageNegativeTags,
  resolveMacros,
  templateReferencesAnyMacro,
  type CharacterMacroProfile,
  type MacroContext,
  type RPGStatsConfig,
} from "@marinara-engine/shared";
import { wrapContent } from "../prompt/format-engine.js";
import { sanitizeExampleDialoguePromptLeaf, sanitizePromptLeaf } from "../prompt/prompt-escaping.js";
import { cardPromptText, recordCardText, type PromptCardTexts } from "../prompt/card-text.js";
import { otherPublicFacesSlot } from "../prompt/prompt-slot.js";

export type CharacterPromptInfo = {
  id: string;
  name: string;
  /** Other names the card goes by; the Character Tracker links tracked rows to the card by them. */
  nameAliases?: string[];
  world?: string;
  description: string;
  personality: string;
  scenario: string;
  systemPrompt: string;
  backstory: string;
  appearance: string;
  outfit?: string;
  /** For the {{publicFace}} macro only; never part of the character's own card. */
  publicFace: string;
  /**
   * Image-prompt-only appearance override (#7053). Set when the card enables
   * `extensions.imageAppearanceEnabled` with non-empty `extensions.imageAppearance`.
   * Kept SEPARATE from `appearance` so narrator/roleplay lore, `{{appearance}}`
   * macros and the card-evolution-auditor keep reading the normal appearance.
   */
  imageAppearanceOverride?: string;
  /** The worn outfit's tag segment inside the override, so the prompt writer can label it (#10061). */
  wardrobeOutfitTags?: { name: string; tags: string } | null;
  /** The sprite folder the worn Form or Outfit links (#10076); the Expression Engine picks from it first, only from it for a Form. */
  wardrobeSpriteLink?: WardrobeSpriteLink | null;
  /** Every sprite folder the wardrobe links, worn or not (#10095): unworn ones stay out of a plain roll. */
  wardrobeSpriteFolderIds?: string[];
  /** The card's Outfits and Forms and the worn ones' ids, for a tracker that changes them (#10134, #10153). */
  wardrobeOutfits?: WardrobeOutfitChoice[];
  wardrobeOutfitId?: string | null;
  wardrobeOutfitIsDefault?: boolean;
  wardrobeForms?: WardrobeOutfitChoice[];
  wardrobeFormId?: string | null;
  /** Negative image tags (#10009), under the same checkmark as the override. Image path only. */
  imageNegativeTags?: string;
  mesExample: string;
  firstMes: string;
  postHistoryInstructions: string;
  tags: string[];
  talkativeness: number;
  avatarPath: string | null;
  avatarCrop: unknown | null;
  rpgStats?: RPGStatsConfig;
  /** Conversation-only: cosmetic display name + whether to declare it on the card. */
  convoDisplayName?: string;
  convoDisplayNameInCard?: boolean;
};

type CharactersStore = {
  getById(id: string, chatId?: string): Promise<{ data: unknown; avatarPath?: string | null } | null>;
};

type GenerationPromptMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type WrapFormat = "xml" | "markdown" | "none";

/** Normalize persisted character-card RPG data before prompt consumers access it. */
export function normalizeCharacterRpgStats(value: unknown): RPGStatsConfig | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Partial<RPGStatsConfig>;
  if (raw.enabled !== true) return undefined;
  const pools = normalizeRpgStatPools(raw as RPGStatsConfig);
  const attributes = Array.isArray(raw.attributes)
    ? raw.attributes
        .filter(
          (attribute): attribute is { name: string; value: number } =>
            typeof attribute === "object" &&
            attribute !== null &&
            typeof attribute.name === "string" &&
            !!attribute.name.trim() &&
            typeof attribute.value === "number" &&
            Number.isFinite(attribute.value),
        )
        .map((attribute) => ({ name: attribute.name.trim(), value: attribute.value }))
    : [];
  const hpPool = pools[0] ?? { value: 100, max: 100 };
  return {
    enabled: true,
    attributes,
    hp: { value: hpPool.value, max: hpPool.max },
    pools,
  };
}

type CharacterFallbackFieldKey =
  "description" | "personality" | "scenario" | "backstory" | "appearance" | "systemPrompt" | "mesExample";
type PersonaFallbackFieldKey = "mesExample" | "description" | "personality" | "backstory" | "appearance" | "scenario";

const CHARACTER_FALLBACK_FIELDS: Array<{
  key: CharacterFallbackFieldKey;
  label: string;
  macroAliases: string[];
}> = [
  { key: "description", label: "description", macroAliases: ["description"] },
  { key: "personality", label: "personality", macroAliases: ["personality"] },
  { key: "backstory", label: "backstory", macroAliases: ["backstory"] },
  { key: "appearance", label: "appearance", macroAliases: ["appearance"] },
  { key: "scenario", label: "scenario", macroAliases: ["scenario"] },
  { key: "systemPrompt", label: "system_prompt", macroAliases: ["charSysInfo"] },
  { key: "mesExample", label: "example_dialogue", macroAliases: ["example"] },
];

const PERSONA_FALLBACK_FIELDS: Array<{
  key: PersonaFallbackFieldKey;
  label: string;
  macroAliases: string[];
}> = [
  { key: "description", label: "description", macroAliases: ["personaDescription", "persona"] },
  { key: "personality", label: "personality", macroAliases: ["personaPersonality", "persona"] },
  { key: "backstory", label: "backstory", macroAliases: ["personaBackstory", "persona"] },
  { key: "appearance", label: "appearance", macroAliases: ["personaAppearance", "persona"] },
  { key: "scenario", label: "scenario", macroAliases: ["personaScenario", "persona"] },
  { key: "mesExample", label: "example_dialogue", macroAliases: ["persona"] },
];

function parseRecord(value: unknown): any {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value !== "string") return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export async function loadCharacterPromptInfo({
  chars,
  characterIds,
  chatMode,
  chatId,
}: {
  chars: CharactersStore;
  characterIds: string[];
  chatMode: string;
  chatId?: string;
}): Promise<CharacterPromptInfo[]> {
  const charInfo: CharacterPromptInfo[] = [];
  for (const cid of characterIds) {
    const charRow = await chars.getById(cid, chatId);
    if (!charRow) continue;

    const charData = parseRecord(charRow.data);
    let scenario: string = charData.scenario ?? "";
    if (chatMode !== "conversation" && charData.extensions?.isBuiltInAssistant) {
      scenario = scenario.replace(/<assistant_capabilities>[\s\S]*?<\/assistant_capabilities>/gi, "").trim();
    }
    scenario = cardPromptText(scenario);
    const description = cardPromptText(charData.description);
    const outfitChoices = wardrobeOutfitChoices(charData, TRACKER_WARDROBE_DESCRIPTION_MAX);
    charInfo.push({
      id: cid,
      name: charData.name ?? "Unknown",
      nameAliases: normalizeNameAliases(charData.extensions?.nameAliases),
      world: cardPromptText(charData.extensions?.world) || undefined,
      description,
      personality: cardPromptText(charData.personality),
      scenario,
      systemPrompt: cardPromptText(charData.system_prompt),
      backstory: cardPromptText(charData.extensions?.backstory),
      appearance: cardPromptText(charData.extensions?.appearance),
      outfit: activeWardrobeOutfitText(charData),
      publicFace: cardPromptText(charData.extensions?.publicFace),
      imageAppearanceOverride: readImageAppearanceOverride(charData.extensions, null) ?? undefined,
      wardrobeOutfitTags: activeWardrobeOutfitTags(charData),
      wardrobeSpriteLink: activeWardrobeSpriteLink(charData),
      wardrobeSpriteFolderIds: wardrobeLinkedSpriteFolderIds(charData),
      wardrobeOutfits: outfitChoices.outfits,
      wardrobeOutfitId: outfitChoices.wornOutfitId,
      wardrobeOutfitIsDefault: outfitChoices.wornOutfitIsDefault,
      wardrobeForms: outfitChoices.forms,
      wardrobeFormId: outfitChoices.wornFormId,
      imageNegativeTags: readImageNegativeTags(charData.extensions) ?? undefined,
      mesExample: cardPromptText(charData.mes_example),
      firstMes: cardPromptText(charData.first_mes),
      postHistoryInstructions: cardPromptText(charData.post_history_instructions),
      tags: Array.isArray(charData.tags) ? charData.tags.map(String).filter(Boolean) : [],
      talkativeness: Math.max(0, Math.min(1, Number(charData.extensions?.talkativeness ?? 0.5))),
      avatarPath: (charRow.avatarPath as string) ?? null,
      avatarCrop: charData.extensions?.avatarCrop ?? null,
      rpgStats: normalizeCharacterRpgStats(charData.extensions?.rpgStats),
      convoDisplayName:
        typeof charData.extensions?.convoDisplayName === "string" ? charData.extensions.convoDisplayName : undefined,
      convoDisplayNameInCard: charData.extensions?.convoDisplayNameInCard === true,
    });
  }
  return charInfo;
}

export function buildCharacterMacroProfilesById(charInfo: CharacterPromptInfo[]): Map<string, CharacterMacroProfile> {
  return new Map<string, CharacterMacroProfile>(
    charInfo.map((character) => [
      character.id,
      {
        name: character.name,
        description: character.description,
        personality: character.personality,
        backstory: character.backstory,
        appearance: character.appearance,
        outfit: character.outfit,
        publicFace: character.publicFace,
        scenario: character.scenario,
        example: character.mesExample,
        systemPrompt: character.systemPrompt,
        postHistoryInstructions: character.postHistoryInstructions,
      },
    ]),
  );
}

function wrapFieldEntries(fields: Array<{ label: string; value: string }>, format: WrapFormat): string[] {
  return fields
    .filter(({ value }) => value.trim().length > 0)
    .map(({ label, value }) =>
      wrapContent(
        label === "example_dialogue"
          ? sanitizeExampleDialoguePromptLeaf(value, format)
          : sanitizePromptLeaf(value, format),
        label,
        format,
        2,
      ),
    );
}

/**
 * #9425: what one Individual-group responder may know about the other active characters, from
 * their Public Faces. Each resolves its macros as its own character. Returns "" when none has one.
 * Labels are never a bare character name, because per-responder scoping strips blocks named after
 * other characters.
 */
export function buildOtherPublicFacesBlock(args: {
  profilesById: ReadonlyMap<string, CharacterMacroProfile>;
  activeCharacterIds: readonly string[];
  targetCharacterId: string;
  promptMacroContext: MacroContext;
  wrapFormat: WrapFormat;
}): string {
  const entries = args.activeCharacterIds.flatMap((id) => {
    const profile = args.profilesById.get(id);
    if (id === args.targetCharacterId || !profile?.publicFace?.trim()) return [];
    const text = resolveMacros(profile.publicFace, {
      ...args.promptMacroContext,
      char: profile.name,
      charPhonetic: profile.phoneticName || profile.name,
      characterFields: { ...profile },
    }).trim();
    if (!text) return [];
    const leaf = sanitizePromptLeaf(text, args.wrapFormat);
    // "none" drops wrapper labels, and this block exists to tell the characters apart.
    if (args.wrapFormat === "none") return [`${profile.name}: ${leaf}`];
    return [wrapContent(leaf, `${profile.name} (public face)`, args.wrapFormat, 1)];
  });
  if (entries.length === 0) return "";
  return wrapContent(
    [
      "What the rest of the scene can see or know about the other characters. It is not their full character card: treat anything beyond it as unknown.",
      ...entries,
    ].join("\n"),
    "other characters",
    args.wrapFormat,
  );
}

/** Adds a system message right after the first one, where the character cards usually sit. */
export function insertAfterFirstSystemMessage(messages: GenerationPromptMessage[], content: string): void {
  if (!content) return;
  const firstSystem = messages.findIndex((message) => message.role === "system");
  messages.splice(firstSystem >= 0 ? firstSystem + 1 : 0, 0, { role: "system", content });
}

/**
 * #10253: puts the Others' Public Faces block where the preset's marker left its slot, or right after the first
 * system message without one. An empty block clears the slot. Changes `messages` in place.
 */
export function placeOtherPublicFacesBlock(messages: GenerationPromptMessage[], block: string): void {
  if (block && otherPublicFacesSlot.fill(messages, block)) return;
  if (block) insertAfterFirstSystemMessage(messages, block);
  else messages.splice(0, messages.length, ...otherPublicFacesSlot.strip(messages));
}

function hasNamedProfileBlock(content: string, name: string): boolean {
  const xmlTag = nameToXmlTag(name);
  return (
    content.includes(`<${xmlTag}>`) ||
    content.includes(`<${name}>`) ||
    new RegExp(`^#{1,6} ${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "m").test(content)
  );
}

function contentIncludesResolvedField(content: string, fieldValue: string): boolean {
  const marker = fieldValue.split("\n")[0]?.trim().slice(0, 80) ?? "";
  return marker.length > 0 && content.includes(marker);
}

const trimLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .join("\n");

/**
 * Whether the whole text is already in the content, ignoring the indentation a wrapper adds to each line. For a
 * persona Public Face, which stands in for the whole card: a shared first line, such as the persona's name, must not
 * count as a copy.
 */
export function contentIncludesWholeText(content: string, text: string): boolean {
  const wanted = trimLines(text).trim();
  return wanted.length > 0 && trimLines(content).includes(wanted);
}

function sourceReferencesAnyMacro(sources: readonly string[], aliases: readonly string[]): boolean {
  return sources.some((source) => templateReferencesAnyMacro(source, aliases));
}

export function injectIdentityFallbackMessages(args: {
  messages: GenerationPromptMessage[];
  charInfo: CharacterPromptInfo[];
  promptTargetCharacterId: string | null;
  promptMacroContext: MacroContext;
  wrapFormat: WrapFormat;
  personaName: string;
  personaDescription: string;
  personaFields: {
    example?: string;
    personality?: string;
    scenario?: string;
    backstory?: string;
    appearance?: string;
    publicFace?: string;
  };
  /** #10252: send the persona's Public Face, when it has one, in place of its card fields. */
  sendPersonaPublicFace?: boolean;
  persona?: { personaStats?: unknown } | null;
  personaPoolsLive?: boolean;
  promptTemplateSources?: readonly string[];
  resolvePromptMacros(value: string): string;
  /** Conversation mode only: enables the opt-in per-card convo display-name line.
   *  Gated so the field never reaches RP/VN/Game prompts. */
  isConversation?: boolean;
  /** #9427: an impersonated Roleplay turn, so a card with a Public Face sends only it. */
  impersonatePublicFaces?: boolean;
  /** Collects each character block added here, for Individual group turns (#9904). */
  cardTexts?: PromptCardTexts;
}): void {
  const allContent = args.messages.map((message) => message.content).join("\n");
  const promptTemplateSources = args.promptTemplateSources ?? [];
  const fallbackCharInfo = args.promptTargetCharacterId
    ? args.charInfo.filter((character) => character.id === args.promptTargetCharacterId)
    : args.charInfo;

  for (const character of fallbackCharInfo) {
    const characterMacroContext = {
      ...args.promptMacroContext,
      char: character.name,
      characterFields: {
        description: character.description,
        personality: character.personality,
        scenario: character.scenario,
        backstory: character.backstory,
        appearance: character.appearance,
        outfit: character.outfit,
        publicFace: character.publicFace,
        example: character.mesExample,
        systemPrompt: character.systemPrompt,
        postHistoryInstructions: character.postHistoryInstructions,
      },
    };
    const resolveCharacterMacros = (value: string) => resolveMacros(value, characterMacroContext);
    const publicFace = args.impersonatePublicFaces === true ? character.publicFace.trim() : "";
    if (publicFace) {
      if (hasNamedProfileBlock(allContent, character.name)) continue;
      // Only Roleplay without a preset gets here, always in the xml format, so "none" needs no name line.
      const leaf = sanitizePromptLeaf(resolveCharacterMacros(publicFace), args.wrapFormat).trim();
      if (leaf) {
        const faceBlock = wrapContent(
          wrapContent(leaf, "public_face", args.wrapFormat, 2),
          character.name,
          args.wrapFormat,
          1,
        );
        insertAfterFirstSystemMessage(args.messages, faceBlock);
        recordCardText(args.cardTexts?.cards, character.id, faceBlock);
      }
      continue;
    }
    const resolvedFields: Record<CharacterFallbackFieldKey, string> = {
      description: resolveCharacterMacros(character.description),
      personality: resolveCharacterMacros(character.personality),
      scenario: resolveCharacterMacros(character.scenario),
      backstory: resolveCharacterMacros(character.backstory),
      appearance: resolveCharacterMacros(character.appearance),
      systemPrompt: resolveCharacterMacros(character.systemPrompt),
      mesExample: resolveCharacterMacros(character.mesExample),
    };
    const namedProfilePresent = hasNamedProfileBlock(allContent, character.name);

    // Conversation mode only: when opted in, prefix the card with the character's
    // convo display name so the model can map the display name to this specific
    // card. This is independent from fallback card-field injection so it still
    // appears when normal profile fields are already present.
    const convoName = character.convoDisplayName?.trim();
    const convoNameLine =
      args.isConversation && character.convoDisplayNameInCard && convoName
        ? `Conversation display name: ${sanitizePromptLeaf(convoName, args.wrapFormat)}\n`
        : "";

    const fieldsToInject = CHARACTER_FALLBACK_FIELDS.flatMap((field) => {
      // A custom Conversation prompt may already provide a named profile while
      // omitting the card's Advanced System Prompt. Preserve the custom profile,
      // but never let its presence suppress character-authored instructions.
      if (namedProfilePresent && field.key !== "systemPrompt") return [];
      const value = resolvedFields[field.key];
      if (!value.trim()) return [];
      if (sourceReferencesAnyMacro(promptTemplateSources, field.macroAliases)) return [];
      if (contentIncludesResolvedField(allContent, value)) return [];
      return [{ label: field.label, value }];
    });
    const fieldParts = wrapFieldEntries(fieldsToInject, args.wrapFormat);
    if (fieldParts.length === 0 && !convoNameLine) continue;

    const block = wrapContent(convoNameLine + fieldParts.join("\n"), character.name, args.wrapFormat, 1);
    const firstSysIdx = args.messages.findIndex((message) => message.role === "system");
    const insertAt = firstSysIdx >= 0 ? firstSysIdx + 1 : 0;
    args.messages.splice(insertAt, 0, { role: "system", content: block });
    recordCardText(args.cardTexts?.cards, character.id, block);
  }

  const resolvedPersonaFields: Record<PersonaFallbackFieldKey, string> = {
    mesExample: args.resolvePromptMacros(args.personaFields.example ?? ""),
    description: args.resolvePromptMacros(args.personaDescription),
    personality: args.resolvePromptMacros(args.personaFields.personality ?? ""),
    backstory: args.resolvePromptMacros(args.personaFields.backstory ?? ""),
    appearance: args.resolvePromptMacros(args.personaFields.appearance ?? ""),
    scenario: args.resolvePromptMacros(args.personaFields.scenario ?? ""),
  };

  if (hasNamedProfileBlock(allContent, args.personaName)) return;

  const personaPublicFace =
    args.sendPersonaPublicFace === true ? args.resolvePromptMacros(args.personaFields.publicFace ?? "").trim() : "";
  const personaFieldEntries = personaPublicFace
    ? [{ label: "public_face", macroAliases: ["personaPublicFace"], value: personaPublicFace }]
    : PERSONA_FALLBACK_FIELDS.map((field) => ({ ...field, value: resolvedPersonaFields[field.key] }));
  const fieldParts = wrapFieldEntries(
    personaFieldEntries.flatMap((field) => {
      const value = field.value;
      if (!value.trim()) return [];
      if (sourceReferencesAnyMacro(promptTemplateSources, field.macroAliases)) return [];
      const alreadySent = personaPublicFace
        ? contentIncludesWholeText(allContent, value)
        : contentIncludesResolvedField(allContent, value);
      if (alreadySent) return [];
      return [{ label: field.label, value }];
    }),
    args.wrapFormat,
  );

  if (args.persona?.personaStats) {
    const pStats = parseRecord(args.persona.personaStats);
    if (pStats?.rpgStats?.enabled) {
      const rpgText = formatRpgStatsForPrompt(pStats.rpgStats as RPGStatsConfig, { pools: !args.personaPoolsLive });
      fieldParts.push(wrapContent(sanitizePromptLeaf(rpgText, args.wrapFormat), "rpg_attributes", args.wrapFormat, 2));
    }
  }

  if (fieldParts.length === 0) return;

  const block = wrapContent(fieldParts.join("\n"), args.personaName, args.wrapFormat, 1);
  const firstUserIdx = args.messages.findIndex((message) => message.role === "user" || message.role === "assistant");
  const insertAt = firstUserIdx >= 0 ? firstUserIdx : args.messages.length;
  args.messages.splice(insertAt, 0, { role: "system", content: block });
}
