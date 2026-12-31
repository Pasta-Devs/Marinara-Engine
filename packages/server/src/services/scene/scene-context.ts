import { logger } from "../../lib/logger.js";
import { extname } from "../../utils/posix-path.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { resolveGameConnection } from "../game/connection.service.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { listFolderSync, pathExists } from "../../platform/files.js";
import type { ChatMessage } from "../llm/base-provider.js";
import {
  parseChoiceOptions,
  defaultGameRatingGuidelines,
  gameContentBoundariesBlock,
  resolveGameContentBoundaries,
  resolveGameRatingGuidelines,
  sliceTextToLength,
  messageSpeakerId,
} from "@marinara-engine/shared";
import type { ScenePromptPreferences } from "@marinara-engine/shared";
import { matchChoiceValue } from "@marinara-engine/shared";

export const BG_DIR = dataPath(DATA_DIR, "backgrounds");
export const ALLOWED_BG_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);

/**
 * A scene's content rules: the rating guidelines of the rating it was planned with. A scene started from a
 * Game Mode chat follows that game's own settings instead (its rating, rating text, violence level, story
 * style and content boundaries), so a scene never reads a harsher rating than its game.
 */
export function originGameSetup(originMetadata: Record<string, unknown> | null): Record<string, unknown> | null {
  const setup = originMetadata?.gameSetupConfig;
  return setup && typeof setup === "object" && !Array.isArray(setup) ? (setup as Record<string, unknown>) : null;
}

/** The rating a scene plays at: its game's, when it started from one, else the one it was planned with. */
export function sceneRatingFor(plannedRating: unknown, originMetadata: Record<string, unknown> | null): "sfw" | "nsfw" {
  const game = originGameSetup(originMetadata);
  return (game ? game.rating : plannedRating) === "nsfw" ? "nsfw" : "sfw";
}

export function sceneGuidelines(plannedRating: unknown, originMetadata: Record<string, unknown> | null): string {
  const game = originGameSetup(originMetadata);
  const rules = game
    ? resolveGameRatingGuidelines(game)
    : defaultGameRatingGuidelines(plannedRating === "nsfw" ? "nsfw" : "sfw");
  const boundaries = game ? gameContentBoundariesBlock(resolveGameContentBoundaries(game)) : "";
  return [`<guidelines>`, rules, `</guidelines>`, ...(boundaries ? [boundaries] : [])].join("\n");
}

export function areScenePresetChoicesValid(
  choices: Record<string, string | string[]> | null,
  blocks: ReadonlyArray<{ variableName: string; options: unknown; multiSelect: unknown; randomPick: unknown }>,
): boolean {
  if (!choices) return true;
  const variables = new Map(blocks.map((block) => [block.variableName, block]));
  return Object.entries(choices).every(([name, selection]) => {
    const block = variables.get(name);
    if (!block) return false;
    // Shared choice resolution treats either explicit empty shape as OFF, not a fallback.
    if (selection === "" || (Array.isArray(selection) && selection.length === 0)) return true;
    const isMulti = [true, "true", 1, "1"].some((flag) => flag === block.multiSelect);
    const values = new Set(parseChoiceOptions(block.options).map((option) => option.value));
    if (Array.isArray(selection)) {
      // Legacy Random Pick presets may store a candidate array without the multi-select flag.
      const isRandom = [true, "true", 1, "1"].some((flag) => flag === block.randomPick);
      return (
        (isMulti || isRandom) &&
        new Set(selection).size === selection.length &&
        selection.every((value) => matchChoiceValue(value, values) !== undefined)
      );
    }
    return !isMulti && matchChoiceValue(selection, values) !== undefined;
  });
}

export function normalizeScenePromptPreferences(value: unknown): ScenePromptPreferences | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const pov =
    record.pov === "first_person" || record.pov === "second_person" || record.pov === "third_person"
      ? record.pov
      : null;
  const tense =
    record.tense === "past" || record.tense === "present" || record.tense === "future" ? record.tense : null;
  if (!pov || !tense) return null;
  const extraInstructions =
    typeof record.extraInstructions === "string" ? sliceTextToLength(record.extraInstructions.trim(), 2000) : "";
  return { pov, tense, extraInstructions };
}

export function formatScenePromptPreferences(preferences: ScenePromptPreferences | null): string {
  if (!preferences) return "";
  const povLabel: Record<ScenePromptPreferences["pov"], string> = {
    first_person: "First Person",
    second_person: "Second Person",
    third_person: "Third Person",
  };
  const tenseLabel: Record<ScenePromptPreferences["tense"], string> = {
    past: "Past",
    present: "Present",
    future: "Future",
  };
  return [
    `User scene-writing preferences:`,
    `- POV: ${povLabel[preferences.pov]}`,
    `- Tense: ${tenseLabel[preferences.tense]}`,
    preferences.extraInstructions ? `- Extra instructions: ${preferences.extraInstructions}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// Helpers (reused from encounter pattern)

// Same resolution as game mode: random pool, fallback with a notice, the chat's per-chat catalog pick.
export const resolveConnection = resolveGameConnection;

export async function buildCharacterContext(
  chars: ReturnType<typeof createCharactersStorage>,
  characterIds: string[],
  chatId?: string,
) {
  let ctx = "";
  for (const cid of characterIds) {
    const row = await chars.getById(cid, chatId);
    if (!row) continue;
    const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
    const description = typeof data.description === "string" ? data.description : "";
    ctx += `<character="${data.name}" id="${cid}">\n`;
    if (description) ctx += `${description}\n`;
    if (data.personality) ctx += `${data.personality}\n`;
    if (data.extensions?.backstory) ctx += `Backstory: ${data.extensions.backstory}\n`;
    if (data.extensions?.appearance) ctx += `Appearance: ${data.extensions.appearance}\n`;
    ctx += `</character>\n\n`;
  }
  return ctx;
}

/**
 * Build context from the chat's selected Persona or character identity.
 * Chats without an explicit identity remain Persona-less in scene prompts.
 */
export async function buildPersonaContext(
  chars: ReturnType<typeof createCharactersStorage>,
  chatPersonaId?: string | null,
  chatMode?: string | null,
  personaCharacterId?: string | null,
  chatId?: string,
) {
  const persona = await resolveChatUserIdentity(chars, {
    id: chatId,
    personaId: chatPersonaId,
    personaCharacterId,
    mode: chatMode,
  });
  if (!persona) return { personaName: "User", personaCtx: "No persona information available." };
  let ctx = `Name: ${persona.name}\n`;
  if (persona.description) ctx += `${persona.description}\n`;
  if (persona.personality) ctx += `${persona.personality}\n`;
  if (persona.backstory) ctx += `${persona.backstory}\n`;
  if (persona.appearance) ctx += `${persona.appearance}\n`;
  return { personaName: persona.name, personaCtx: ctx };
}

export async function getRecentMessages(
  chats: ReturnType<typeof createChatsStorage>,
  chatId: string,
  limit: number = 30,
): Promise<Array<ChatMessage & { characterId: string | null }>> {
  const allMsgs = await chats.listMessages(chatId);
  return allMsgs
    .sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .slice(-limit)
    .map((m: any) => ({
      role: m.role === "user" ? ("user" as const) : ("assistant" as const),
      content: m.content,
      characterId: messageSpeakerId(m),
    }));
}

/** Resolve a character's display name from its ID. */
export async function getCharacterName(
  chars: ReturnType<typeof createCharactersStorage>,
  charId: string,
  { chatId, fallback = "Character" }: { chatId?: string; fallback?: string } = {},
): Promise<string> {
  const row = await chars.getById(charId, chatId);
  if (!row) return fallback;
  const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
  return data.name ?? fallback;
}

export function listAvailableBackgrounds(): string[] {
  if (!pathExists(BG_DIR)) return [];
  return listFolderSync(BG_DIR).filter((f) => ALLOWED_BG_EXTS.has(extname(f).toLowerCase()));
}

/** Parse chat metadata regardless of whether storage returned JSON text or an object. */
export function parseMetadata(chat: { metadata?: string | Record<string, unknown> | null }): Record<string, unknown> {
  if (!chat.metadata) return {};
  if (typeof chat.metadata !== "string") return chat.metadata;
  try {
    const parsed = JSON.parse(chat.metadata);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    logger.warn({ err: error }, "[scene] Ignoring malformed chat metadata");
    return {};
  }
}

/** Normalize stored character IDs into a string array for copied roleplay chats. */
export function parseCharacterIds(characterIds: unknown): string[] {
  if (Array.isArray(characterIds)) return characterIds.map(String).filter(Boolean);
  if (typeof characterIds === "string") {
    try {
      const parsed = JSON.parse(characterIds);
      return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/** Scene lifecycle keys that must not be copied into standalone roleplay metadata. */
export const SCENE_FORK_METADATA_EXCLUDE = new Set([
  "sceneOriginChatId",
  "scenePackageOrigin",
  "sceneInitiatorCharId",
  "sceneDescription",
  "sceneScenario",
  "sceneSystemPrompt",
  "sceneRating",
  "sceneStatus",
  "sceneConversationContext",
  "sceneRelationshipHistory",
  "sceneBackground",
  "activeSceneChatId",
  "sceneBusyCharIds",
]);

/** Copy only safe non-scene metadata when creating a standalone roleplay fork. */
export function buildRoleplayForkMetadata(sceneMeta: Record<string, unknown>) {
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(sceneMeta)) {
    if (SCENE_FORK_METADATA_EXCLUDE.has(key) || key.startsWith("scene")) continue;
    next[key] = value;
  }
  return next;
}

/** Build hidden continuity context from user-safe scene fields for the forked chat. */
export function buildForkContextMessage(sceneMeta: Record<string, unknown>, includePreSceneSummary: boolean) {
  if (!includePreSceneSummary) return null;

  const parts: string[] = [];
  if (typeof sceneMeta.sceneDescription === "string" && sceneMeta.sceneDescription.trim()) {
    parts.push(`Scene premise:\n${sceneMeta.sceneDescription.trim()}`);
  }
  if (typeof sceneMeta.sceneRelationshipHistory === "string" && sceneMeta.sceneRelationshipHistory.trim()) {
    parts.push(`Relationship continuity:\n${sceneMeta.sceneRelationshipHistory.trim()}`);
  }
  if (typeof sceneMeta.sceneConversationContext === "string" && sceneMeta.sceneConversationContext.trim()) {
    parts.push(`Pre-scene conversation context:\n${sceneMeta.sceneConversationContext.trim()}`);
  }

  if (!parts.length) return null;
  return [`The following continuity was preserved when this scene became a standalone roleplay.`, "", ...parts].join(
    "\n\n",
  );
}
