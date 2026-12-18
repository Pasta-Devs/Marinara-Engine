// Game: illustrations in a chat's gallery and the scene videos made from them (#10605). The saved files are read
// through platform/game-illustration-files.ts.
import type { DB } from "../../db/connection.js";
import {
  type SceneIllustrationRequest,
  type ChatImageGenerationRecord,
  bytesToBase64,
  type GeneratedSceneVideo,
  type GameSceneVideoAspectRatio,
  type GameNpc,
} from "@marinara-engine/shared";
import {
  findGeneratedIllustrationFile,
  illustrationFileName,
  readGeneratedIllustrationFile,
} from "../../platform/game-illustration-files.js";
import { readFileBytesSync } from "../../platform/files.js";
import { saveImageToDisk, readNovelAiPngSeed } from "../image/image-generation.js";
import { readImageDimensionsFromFile } from "../../utils/image-metadata.js";
import { logger } from "../../lib/logger.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createGameSceneVideosStorage } from "../storage/game-scene-videos.storage.js";
import type { VideoReferenceImage } from "../video/video-generation.js";
import { toVideoReferenceImage } from "../video/chat-video-generation.js";
import {
  excerptIllustrationPromptForVideo,
  summarizeVideoNarration,
  compactVideoPromptText,
} from "../video/prompt-context.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { trimmedStringOrNull } from "../../utils/large-json.js";
import { stripGmCommandTags } from "./segment-edits.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { parseStoredJson } from "./jsonish.js";
import { parseMeta } from "./game-chat-records.js";

export async function addGeneratedIllustrationToGallery(opts: {
  db: DB;
  chatId: string;
  tag: string;
  illustration: SceneIllustrationRequest;
  model: string;
  prompt?: string | null;
  /** Game NPC portraits are not recorded as references; library characters, persona and location are. */
  generation?: ChatImageGenerationRecord | null;
}): Promise<ChatGalleryImageRow | null> {
  const prefix = "backgrounds:illustrations:";
  if (!opts.tag.startsWith(prefix)) return null;

  const slug = opts.tag.slice(prefix.length);
  if (!/^[a-z0-9-]+$/.test(slug)) return null;

  const assetPath = findGeneratedIllustrationFile(slug);
  if (!assetPath) return null;

  try {
    const { ext, bytes: assetBuffer } = readGeneratedIllustrationFile(assetPath);
    const filePath = saveImageToDisk(opts.chatId, bytesToBase64(assetBuffer), ext);
    const fileSeed = opts.generation?.seed ?? readNovelAiPngSeed(assetBuffer) ?? undefined;
    const generation =
      opts.generation && opts.generation.seed === undefined && fileSeed !== undefined
        ? { ...opts.generation, seed: fileSeed }
        : (opts.generation ?? null);
    const dimensions = await readImageDimensionsFromFile(assetPath).catch((err) => {
      logger.debug(err, "[game/generate-assets] Could not read illustration dimensions for %s", assetPath);
      return null;
    });
    const gallery = createGalleryStorage(opts.db);
    const prompt =
      opts.prompt?.trim() || [opts.illustration.reason, opts.illustration.prompt].filter(Boolean).join("\n\n");
    return await gallery.create({
      chatId: opts.chatId,
      filePath,
      prompt,
      provider: "game_scene_illustration",
      model: opts.model || "unknown",
      ...(dimensions ?? {}),
      generation,
    });
  } catch (err) {
    logger.warn({ err, chatId: opts.chatId, tag: opts.tag }, "Failed to add game illustration to gallery");
    return null;
  }
}

const GENERATED_ILLUSTRATION_TAG_PREFIX = "backgrounds:illustrations:";

export const GAME_SCENE_VIDEO_FILENAME_RE = /^[A-Za-z0-9_-]+\.mp4$/;

type GameSceneVideoRow = NonNullable<Awaited<ReturnType<ReturnType<typeof createGameSceneVideosStorage>["getById"]>>>;

export type ChatGalleryImageRow = NonNullable<Awaited<ReturnType<ReturnType<typeof createGalleryStorage>["getById"]>>>;

function sceneVideoUrl(chatId: string, filePath: string): string {
  const filename = filePath.split(/[\\/]/).pop() ?? "";
  return `/api/game/scene-videos/file/${encodeURIComponent(chatId)}/${encodeURIComponent(filename)}`;
}

export function serializeGameSceneVideo(row: GameSceneVideoRow): GeneratedSceneVideo {
  const aspectRatio: GameSceneVideoAspectRatio = row.aspectRatio === "9:16" ? "9:16" : "16:9";
  return {
    id: row.id,
    chatId: row.chatId,
    filePath: row.filePath,
    url: sceneVideoUrl(row.chatId, row.filePath),
    sourceIllustrationTag: row.sourceIllustrationTag ?? null,
    sourceIllustrationPath: row.sourceIllustrationPath ?? null,
    prompt: row.prompt,
    provider: row.provider,
    model: row.model,
    durationSeconds: row.durationSeconds,
    aspectRatio,
    createdAt: row.createdAt,
  };
}

export function resolveGeneratedIllustrationAssetPath(tag: unknown): string | null {
  if (typeof tag !== "string" || !tag.startsWith(GENERATED_ILLUSTRATION_TAG_PREFIX)) return null;
  const slug = tag.slice(GENERATED_ILLUSTRATION_TAG_PREFIX.length);
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  return findGeneratedIllustrationFile(slug);
}

export async function readOmniReferenceImage(path: string, url?: string | null): Promise<VideoReferenceImage> {
  return toVideoReferenceImage(bytesToBase64(readFileBytesSync(path)), url);
}

function titleCaseSlug(value: string): string {
  return value
    .split(/[-_:\s]+/)
    .map((part) => (part ? `${part[0]!.toUpperCase()}${part.slice(1)}` : ""))
    .filter(Boolean)
    .join(" ");
}

export function sceneTitleFromIllustrationTag(tag: string): string {
  const slug = tag.startsWith(GENERATED_ILLUSTRATION_TAG_PREFIX)
    ? tag.slice(GENERATED_ILLUSTRATION_TAG_PREFIX.length)
    : tag;
  return titleCaseSlug(slug) || "Current scene";
}

export function sceneTitleFromGalleryImage(image: ChatGalleryImageRow): string {
  const promptTitle = excerptIllustrationPromptForVideo(image.prompt, 96);
  if (promptTitle) return promptTitle;
  const filename = illustrationFileName(image.filePath).replace(/\.[^.]+$/, "");
  return titleCaseSlug(filename) || "Selected illustration";
}

export function sourceGalleryImagePathForMetadata(image: ChatGalleryImageRow): string {
  return `gallery/${image.filePath.replace(/\\/g, "/")}`;
}

export async function galleryImageBelongsToGameScope(
  chats: ReturnType<typeof createChatsStorage>,
  chat: Awaited<ReturnType<ReturnType<typeof createChatsStorage>["getById"]>>,
  imageChatId: string,
): Promise<boolean> {
  if (!chat) return false;
  if (imageChatId === chat.id) return true;
  if (chat.mode !== "game") return false;
  const meta = parseMeta(chat.metadata);
  const gameId = trimmedStringOrNull(meta.gameId) || chat.groupId || "";
  if (!gameId) return false;
  const sessions = await chats.listByGroup(gameId).catch(() => []);
  return sessions.some((session) => session.mode === "game" && session.id === imageChatId);
}

export function latestNarrationSummary(
  messages: Array<{ role?: string | null; content?: string | null }>,
  maxLength: number,
): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message || message.role === "user") continue;
    const summary = summarizeVideoNarration(stripGmCommandTags(message.content ?? ""), maxLength);
    if (summary) return summary;
  }
  return "Animate the latest illustrated game scene with motion that fits the reference image.";
}

export function collectOmniCharacterNames(meta: Record<string, unknown>, latestState: unknown): string[] {
  const names = new Set<string>();
  const state = latestState && typeof latestState === "object" ? (latestState as Record<string, unknown>) : {};
  const presentCharacters = parseStoredJson<Array<Record<string, unknown>>>(state.presentCharacters) ?? [];
  for (const character of presentCharacters) {
    const name = trimmedStringOrNull(character.name);
    if (name) names.add(name);
  }
  const gameCards = Array.isArray(meta.gameCharacterCards)
    ? (meta.gameCharacterCards as Record<string, unknown>[])
    : [];
  for (const card of gameCards) {
    const name = trimmedStringOrNull(card.name);
    if (name) names.add(name);
  }
  const gameNpcs = Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [];
  for (const npc of gameNpcs.slice(0, 8)) {
    const name = trimmedStringOrNull(npc.name);
    if (name) names.add(name);
  }
  return Array.from(names).slice(0, 8);
}

export function buildOmniSettingLine(
  setupConfig: Record<string, unknown> | null,
  latestState: unknown,
  meta: Record<string, unknown>,
  maxPartLength: number,
): string {
  const state = latestState && typeof latestState === "object" ? (latestState as Record<string, unknown>) : {};
  const parts = [
    trimmedStringOrNull(setupConfig?.setting),
    trimmedStringOrNull(state.location),
    trimmedStringOrNull(state.weather),
    trimmedStringOrNull(state.time),
    trimmedStringOrNull(meta.gameSceneBackground),
  ].filter((part): part is string => Boolean(part));
  const compactParts = Array.from(
    new Set(parts.map((part) => compactVideoPromptText(part, maxPartLength)).filter(Boolean)),
  );
  return compactParts.length ? compactParts.join("; ") : "Current game scene.";
}

export async function resolveGameVideoConnectionId(
  meta: Record<string, unknown>,
  connections: ReturnType<typeof createConnectionsStorage>,
): Promise<string | null> {
  const chatConnectionId = trimmedStringOrNull(meta.gameVideoConnectionId);
  if (chatConnectionId) return chatConnectionId;

  const setupConfig = meta.gameSetupConfig as Record<string, unknown> | null;
  const setupConnectionId = trimmedStringOrNull(setupConfig?.videoConnectionId);
  if (setupConnectionId) return setupConnectionId;

  const defaultConnection = await connections.getDefaultForVideoGeneration();
  return defaultConnection?.id ?? null;
}

export function sourceIllustrationPathForMetadata(assetPath: string): string {
  return `game-assets/backgrounds/illustrations/${illustrationFileName(assetPath)}`;
}
