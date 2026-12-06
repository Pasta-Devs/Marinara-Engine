import {
  findChatPlayerCard,
  normalizeTextForMatch,
  resolveChatPersonaCandidate,
  resolveMacros,
  usesLorebookIncludes,
  type MacroContext,
  type Persona,
  type ScopedRegexMode,
} from "@marinara-engine/shared";
import { api, requestTimeoutSignal } from "./api-client";
import { parseChatMetadata } from "./chat-display";

export interface MacroCharacterData {
  id?: string;
  name: string;
  description?: string;
  personality?: string;
  backstory?: string;
  appearance?: string;
  publicFace?: string;
  scenario?: string;
  example?: string;
  systemPrompt?: string;
  postHistoryInstructions?: string;
}

export interface MacroPersonaData {
  personaId?: string;
  name: string;
  description?: string;
  personality?: string;
  backstory?: string;
  appearance?: string;
  publicFace?: string;
  scenario?: string;
}

function getString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function getRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export function getChatCharacterIds(chat: { characterIds?: unknown } | null | undefined): string[] {
  if (!chat) return [];

  const raw = chat.characterIds;
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.filter((value): value is string => typeof value === "string" && value.length > 0)));
  }

  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed)
        ? Array.from(new Set(parsed.filter((value): value is string => typeof value === "string" && value.length > 0)))
        : [];
    } catch {
      return [];
    }
  }

  return [];
}

export function parseCharacterMacroData(
  raw: { id?: string; data: unknown } | null | undefined,
): MacroCharacterData | null {
  if (!raw) return null;

  try {
    const parsed = typeof raw.data === "string" ? JSON.parse(raw.data) : raw.data;
    const data = getRecord(parsed);
    if (!data) return { id: raw.id, name: "Unknown" };
    const extensions = getRecord(data.extensions);
    return {
      id: raw.id,
      name: getString(data.name) || "Unknown",
      description: getString(data.description),
      personality: getString(data.personality),
      backstory: getString(extensions?.backstory),
      appearance: getString(extensions?.appearance),
      publicFace: getString(extensions?.publicFace),
      scenario: getString(data.scenario),
      example: getString(data.mes_example),
      systemPrompt: getString(data.system_prompt),
      postHistoryInstructions: getString(data.post_history_instructions),
    };
  } catch {
    return { id: raw.id, name: "Unknown" };
  }
}

function toMacroPersonaData(persona: Persona): MacroPersonaData {
  return {
    personaId: persona.id,
    name: persona.name || "User",
    description: persona.description,
    personality: persona.personality,
    backstory: persona.backstory,
    appearance: persona.appearance,
    publicFace: persona.publicFace,
    scenario: persona.scenario,
  };
}

function toMacroPersonaDataFromCharacter(character: MacroCharacterData): MacroPersonaData {
  return {
    personaId: character.id,
    name: character.name,
    description: character.description,
    personality: character.personality,
    backstory: character.backstory,
    appearance: character.appearance,
    publicFace: character.publicFace,
    scenario: character.scenario,
  };
}

export function selectChatCharacters(
  chat: { characterIds?: unknown } | null | undefined,
  characters: Array<{ id: string; data: unknown }> | undefined,
): MacroCharacterData[] {
  const chatCharacterIds = getChatCharacterIds(chat);
  if (chatCharacterIds.length === 0 || !characters?.length) return [];

  const byId = new Map<string, MacroCharacterData>();
  for (const character of characters) {
    const parsed = parseCharacterMacroData(character);
    if (parsed) byId.set(character.id, parsed);
  }

  return chatCharacterIds.map((id) => byId.get(id)).filter((value): value is MacroCharacterData => !!value);
}

export function selectActivePersona(
  chat: { personaId?: string | null; mode?: string | null } | null | undefined,
  personas: Persona[] | undefined,
): MacroPersonaData | undefined {
  if (!personas?.length) return undefined;

  const selectedPersona = resolveChatPersonaCandidate(personas, chat?.personaId);

  return selectedPersona ? toMacroPersonaData(selectedPersona) : undefined;
}

export function findCharacterByName(
  characters: Iterable<MacroCharacterData>,
  name: string | null | undefined,
): MacroCharacterData | undefined {
  if (!name) return undefined;
  const needle = normalizeTextForMatch(name);
  if (!needle) return undefined;

  for (const character of characters) {
    if (normalizeTextForMatch(character.name) === needle) {
      return character;
    }
  }

  return undefined;
}

/** What `{{user}}` becomes with no persona name: the name the prompt sends too (the server's macro context). */
export const MACRO_USER_FALLBACK_NAME = "User";

export function buildMessageMacroContext({
  persona,
  primaryCharacter,
  characters = [],
  inactiveCharacterIds,
  userName,
  variables = {},
  chatVariables,
  lastInput,
}: {
  persona?: MacroPersonaData | null;
  primaryCharacter?: MacroCharacterData | null;
  characters?: MacroCharacterData[];
  inactiveCharacterIds?: unknown;
  userName?: string;
  variables?: Record<string, string>;
  /** The chat's own variables (`metadata.macroVariables`). Preset `variables` win over them, as in the prompt. */
  chatVariables?: Record<string, string>;
  lastInput?: string;
}): MacroContext {
  const fallbackCharacter = primaryCharacter ?? characters[0] ?? null;
  const inactiveIds = new Set(Array.isArray(inactiveCharacterIds) ? inactiveCharacterIds : []);

  return {
    user: userName ?? persona?.name ?? MACRO_USER_FALLBACK_NAME,
    char: fallbackCharacter?.name ?? "Character",
    characters: characters.map((character) => character.name).filter((name) => name.trim().length > 0),
    groupCharacters: characters
      .filter((character) => !character.id || !inactiveIds.has(character.id))
      .map((character) => character.name)
      .filter((name) => name.trim().length > 0),
    variables,
    // A copy per context: {{setvar}} writes into localVariables, and showing a
    // message must never change the chat's variables or leak into another message.
    ...(chatVariables ? { localVariables: { ...chatVariables } } : {}),
    lastInput,
    characterFields: fallbackCharacter
      ? {
          description: fallbackCharacter.description ?? "",
          personality: fallbackCharacter.personality ?? "",
          backstory: fallbackCharacter.backstory ?? "",
          appearance: fallbackCharacter.appearance ?? "",
          publicFace: fallbackCharacter.publicFace ?? "",
          scenario: fallbackCharacter.scenario ?? "",
          example: fallbackCharacter.example ?? "",
          systemPrompt: fallbackCharacter.systemPrompt ?? "",
          postHistoryInstructions: fallbackCharacter.postHistoryInstructions ?? "",
        }
      : undefined,
    personaFields: persona
      ? {
          description: persona.description ?? "",
          personality: persona.personality ?? "",
          backstory: persona.backstory ?? "",
          appearance: persona.appearance ?? "",
          publicFace: persona.publicFace ?? "",
          scenario: persona.scenario ?? "",
        }
      : undefined,
  };
}

export function resolveMessageMacros(
  template: string,
  context: Parameters<typeof buildMessageMacroContext>[0],
  options?: { randomSeed?: string },
): string {
  return createMessageMacroResolver(context, options)(template);
}

/**
 * Variable-op macros make resolution order-dependent (writes mutate the shared
 * context; reads observe them), so templates containing them are never cached.
 */
const VARIABLE_OP_MACRO_RE = /\{\{\s*(?:setvar|addvar|addnumvar|incvar|decvar|getvar)\b/i;
/** Macros that change a chat variable. Only the server saves a chat variable's new value. */
/** What resolves a message's macros for text to speech when the message itself isn't the one reading it. */
export interface SpokenMessageMacroOptions {
  mode: string | null | undefined;
  /** The chat's characters, by id (CharacterMap). */
  characters: ReadonlyMap<string, MacroCharacterData>;
  chatCharacterIds?: readonly string[];
  persona?: MacroPersonaData | null;
  chatMetadata?: unknown;
  chatVariables?: Record<string, string>;
  presetVariables?: Record<string, string>;
}

/**
 * Resolve a message's macros the way the chat shows it (ChatMessage in roleplay and game, ConversationMessage in
 * conversations): same user name and fallback, the message's own character first, the persona the user message
 * was sent as, and the same random seed, so autoplay speaks "Hello You" where the chat shows it, never "Hello user".
 */
export function resolveSpokenMessageMacros(
  message: {
    id: string;
    role: string;
    content: string;
    characterId?: string | null;
    activeSwipeIndex?: number | null;
    extra?: unknown;
  },
  options: SpokenMessageMacroOptions,
): string {
  if (!message.content.includes("{{")) return message.content;
  const conversation = options.mode === "conversation";
  const allowed = options.chatCharacterIds?.length ? new Set(options.chatCharacterIds) : null;
  if (allowed && message.characterId) allowed.add(message.characterId);
  const scoped = new Map(Array.from(options.characters).filter(([id]) => !allowed || allowed.has(id)));
  // The message's own character, else the chat's first one (as the display picks {{char}}).
  const orderedIds = options.chatCharacterIds?.length ? options.chatCharacterIds : scoped.keys();
  let primaryCharacter = message.characterId ? scoped.get(message.characterId) : undefined;
  for (const id of orderedIds) {
    if (primaryCharacter) break;
    primaryCharacter = scoped.get(id);
  }

  let persona = options.persona ?? null;
  if (message.role === "user") {
    let extra: unknown = message.extra;
    if (typeof extra === "string") {
      try {
        extra = JSON.parse(extra);
      } catch {
        extra = null;
      }
    }
    const snapshot =
      extra && typeof extra === "object" ? (extra as { personaSnapshot?: unknown }).personaSnapshot : null;
    if (snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)) persona = snapshot as MacroPersonaData;
  }
  const userName = persona?.name || MACRO_USER_FALLBACK_NAME;
  const characters = scoped.size
    ? Array.from(scoped, ([id, character]) => ({ ...character, id }))
    : primaryCharacter
      ? [primaryCharacter]
      : [];

  return resolveMessageMacros(
    message.content,
    {
      variables: options.presetVariables,
      chatVariables: options.chatVariables,
      userName,
      persona: { ...persona, name: userName },
      // With no character at all, the display uses the name in the message header.
      primaryCharacter: primaryCharacter ?? {
        name: conversation && message.role === "user" ? (persona?.name ?? "You") : "Assistant",
      },
      characters,
      inactiveCharacterIds:
        conversation || options.mode === "roleplay"
          ? parseChatMetadata(options.chatMetadata).inactiveCharacterIds
          : undefined,
    },
    { randomSeed: `${message.id}:${message.activeSwipeIndex ?? 0}` },
  );
}

export const VARIABLE_WRITE_MACRO_RE = /\{\{\s*(?:setvar|addvar|addnumvar|incvar|decvar)\b/i;
/** Only short templates (regex replacements, trims, patterns) are worth caching. */
const RESOLVER_CACHE_MAX_TEMPLATE_LENGTH = 2048;

export function createMessageMacroResolver(
  context: Parameters<typeof buildMessageMacroContext>[0],
  options?: { randomSeed?: string },
) {
  const macroContext = buildMessageMacroContext(context);
  // #3164: one resolver instance serves every regex-script replacement / trim /
  // pattern string of a single display computation, and scripts frequently share
  // the same replacement — with a fixed (context, seed), identical templates
  // resolve identically, so repeats are served from a per-instance cache. The
  // cache is disabled from the first variable-write onward: conditionals and the
  // {{name}} catch-all can read variables without matching the var-op pattern,
  // and a write in between would make a cached repeat stale.
  const cache = new Map<string, string>();
  let variablesTouched = false;
  return (template: string) => {
    const touchesVariables = VARIABLE_OP_MACRO_RE.test(template);
    if (touchesVariables) variablesTouched = true;
    const cacheable = !touchesVariables && !variablesTouched && template.length <= RESOLVER_CACHE_MAX_TEMPLATE_LENGTH;
    if (cacheable) {
      const cached = cache.get(template);
      if (cached !== undefined) return cached;
    }
    const resolved = resolveMacros(template, macroContext, { trimResult: false, randomSeed: options?.randomSeed });
    if (cacheable) cache.set(template, resolved);
    return resolved;
  };
}

export function isPromptPreviewMacro(input: string): boolean {
  return /^\{\{\s*(?:prompt|prompt_preview|preview_prompt)\s*\}\}$/i.test(input.trim());
}

/**
 * The persona a chat speaks as: its player card, read as the library it lives in now (#10015, D5), so a card moved to
 * the other library still fills {{user}}.
 */
function selectChatPersona(
  chat: { personaId?: string | null; personaCharacterId?: string | null; mode?: string | null } | null | undefined,
  characters: Array<{ id: string; data: unknown }> | undefined,
  personas: Persona[] | undefined,
): MacroPersonaData | undefined {
  const player = findChatPlayerCard(chat, characters, personas);
  if (player?.library === "persona") return toMacroPersonaData(player.card);
  const characterPersona = player ? parseCharacterMacroData(player.card) : null;
  return characterPersona ? toMacroPersonaDataFromCharacter(characterPersona) : undefined;
}

/** How much of a greeting a choice list shows. */
const GREETING_PREVIEW_MAX_LENGTH = 500;

/**
 * A greeting as the add-character preview shows it: resolved like a displayed
 * message (the chat's variables, `{{user}}` for the chat's persona, `{{char}}`
 * for this card), THEN cut. Cutting first could leave half a `{{tag}}` that no
 * longer resolves. The message the player adds still stores the raw text; it
 * resolves when displayed.
 */
export function resolveGreetingPreview(
  template: string,
  {
    character,
    chat,
    characters,
    personas,
    chatVariables,
  }: {
    /** The card the greeting belongs to. */
    character: { id: string; data: unknown };
    chat: Parameters<typeof createInputMacroResolverForChat>[0];
    characters: Array<{ id: string; data: unknown }> | undefined;
    personas: Persona[] | undefined;
    chatVariables: Record<string, string>;
  },
): { text: string; cut: boolean } {
  const card = parseCharacterMacroData(character);
  const chatCharacters = selectChatCharacters(chat, characters);
  const resolved = resolveMessageMacros(
    template,
    {
      persona: selectChatPersona(chat, characters, personas),
      primaryCharacter: card,
      characters: chatCharacters.some((entry) => entry.id === character.id)
        ? chatCharacters
        : card
          ? [...chatCharacters, card]
          : chatCharacters,
      inactiveCharacterIds: chat?.mode === "game" ? undefined : parseChatMetadata(chat?.metadata).inactiveCharacterIds,
      chatVariables,
    },
    // Fixed per card, so a {{random}} in the preview doesn't re-roll on every render.
    { randomSeed: `greeting:${character.id}` },
  );
  return resolved.length > GREETING_PREVIEW_MAX_LENGTH
    ? { text: resolved.slice(0, GREETING_PREVIEW_MAX_LENGTH), cut: true }
    : { text: resolved, cut: false };
}

export function createInputMacroResolverForChat(
  chat:
    | {
        characterIds?: unknown;
        personaId?: string | null;
        personaCharacterId?: string | null;
        mode?: string | null;
        metadata?: unknown;
      }
    | null
    | undefined,
  characters: Array<{ id: string; data: unknown }> | undefined,
  personas: Persona[] | undefined,
  lastInput?: string,
  variables?: Record<string, string>,
) {
  const chatCharacters = selectChatCharacters(chat, characters);
  return createMessageMacroResolver({
    persona: selectChatPersona(chat, characters, personas),
    primaryCharacter: chatCharacters[0] ?? null,
    characters: chatCharacters,
    inactiveCharacterIds: chat?.mode === "game" ? undefined : parseChatMetadata(chat?.metadata).inactiveCharacterIds,
    lastInput,
    variables,
  });
}

/** How long a send waits for the server to put lorebook entries in before sending the include as written. */
const EXPAND_INCLUDES_TIMEOUT_MS = 10_000;

/**
 * `{{include::...}}` reads lorebooks, which only the server has, so the server puts the
 * entries in and the caller's macro pass then fills in their macros with the rest (#7607).
 * Without a chat, or if the server fails or does not answer in time, the include stays as
 * written and the prompt fills it in, as before. Exported for turns that skip
 * prepareUserInputMessage but fill in macros the same way (Game).
 */
export async function expandMessageIncludes(text: string, chatId: string | null | undefined): Promise<string> {
  // A short-form name is looked up in the chat's lorebooks, so without a chat it would read as empty.
  if (!chatId || !usesLorebookIncludes(text)) return text;
  try {
    const result = await api.post<{ text?: unknown }>(
      "/lorebooks/expand-includes",
      { text, chatId },
      { signal: requestTimeoutSignal(EXPAND_INCLUDES_TIMEOUT_MS) },
    );
    return typeof result?.text === "string" ? result.text : text;
  } catch (error) {
    console.warn("[chat-macros] Could not fill in lorebook includes; sending them as written", error);
    return text;
  }
}

/**
 * What a composer send stores as the user's message: user-input regex scripts that change the
 * saved message (Only Display and Both run as the message is drawn), optional
 * input translation, then the macros. Send, Post Only and /send all store this text, so
 * a stored message holds the resolved macros the chat shows and the model reads (#7585),
 * lorebook includes too (#7607).
 */
export async function prepareUserInputMessage(
  text: string,
  {
    chat,
    characters,
    personas,
    applyToUserInput,
    onTranslationError,
  }: {
    chat:
      | (NonNullable<Parameters<typeof createInputMacroResolverForChat>[0]> & { id?: string; metadata?: unknown })
      | null
      | undefined;
    characters: Array<{ id: string; data: unknown }> | undefined;
    personas: Persona[] | undefined;
    applyToUserInput: (
      text: string,
      options: { resolveMacros: (value: string) => string; scopedMode?: ScopedRegexMode | null },
    ) => string;
    onTranslationError: () => void;
  },
): Promise<string> {
  const resolveInputMacros = createInputMacroResolverForChat(chat, characters, personas, text);
  const chatMeta = parseChatMetadata(chat?.metadata);
  // First pass: resolve macros against raw input, so {{input}} uses the pre-translation text.
  let message = applyToUserInput(text, {
    resolveMacros: resolveInputMacros,
    scopedMode: chatMeta.scopedRegexMode,
  });

  // Input translation: translate user's message before sending
  if (chatMeta.translateInput && message.trim()) {
    try {
      const { translateText } = await import("./translate-text");
      const translated = await translateText(message, "input");
      if (translated.trim()) message = translated;
    } catch {
      onTranslationError();
    }
  }

  // Final pass: resolve macros introduced by translation while {{input}} still points to raw.
  // Lorebook includes go in first, as resolveMacros puts them in before every other macro.
  return resolveInputMacros(await expandMessageIncludes(message, chat?.id));
}
