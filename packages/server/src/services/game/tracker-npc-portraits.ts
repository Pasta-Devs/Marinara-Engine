import { normalizeTextForMatch } from "@marinara-engine/shared";
import { openMediaStore } from "../../platform/media-store.js";
import { isRecord } from "../../utils/large-json.js";
import { npcAvatarSlug } from "./npc-avatar-utils.js";

const avatars = openMediaStore("npcAvatars");

// Chat metadata can come from an import. Only accept this NPC's own upload or generated portrait.
function savedFile(chatId: string, slug: string, file: unknown): file is string {
  if (!slug || typeof file !== "string") return false;
  const prefix = `scene-${slug}-`;
  if (
    file !== `${slug}.png` &&
    !(file.startsWith(prefix) && /^[a-f0-9]{8}\.(?:png|jpg|webp|gif|avif)$/.test(file.slice(prefix.length)))
  )
    return false;
  return avatars.existsSync(`${chatId}/${file}`);
}

/** Once an NPC leaves recent tracker history they can receive a new id. Keep the last choice by name. */
export function storedTrackerPortrait(chatId: string, name: string, picks: unknown, gameAvatar?: string) {
  const slug = npcAvatarSlug(name);
  const file = isRecord(picks) ? picks[normalizeTextForMatch(name)] : undefined;
  const root = `/api/avatars/npc/${chatId}/`;
  if (savedFile(chatId, slug, file)) return root + file;
  if (gameAvatar) return gameAvatar;
  const legacy = `${slug}.png`;
  return savedFile(chatId, slug, legacy) ? root + legacy : undefined;
}

/** The picture picked for this NPC since a run read `picksAtStart`, if there is one. */
export function trackerPortraitPickedSince(chatId: string, name: string, picksAtStart: unknown, picks: unknown) {
  const key = normalizeTextForMatch(name);
  const file = isRecord(picks) ? picks[key] : undefined;
  if (file === (isRecord(picksAtStart) ? picksAtStart[key] : undefined)) return undefined;
  return savedFile(chatId, npcAvatarSlug(name), file) ? `/api/avatars/npc/${chatId}/${file}` : undefined;
}

/**
 * Only a saved edit publishes a pick. An upload that finishes late or a mood edit on an old swipe must not. Such an
 * edit also sends the picture its screen shows, which may be an earlier pick filled in for a row without one. Every
 * pick writes a file of its own, so a file older than the current pick's is never a new choice.
 */
export function trackerPortraitEdits(chatId: string, before: unknown, after: unknown, picks: unknown) {
  const savedAt = (file: string) => avatars.statSync(`${chatId}/${file}`)?.lastModified ?? 0;
  const edits = new Map<string, string>();
  const previous = new Map(
    Array.isArray(before) ? before.filter(isRecord).map((row) => [row.characterId, row.avatarPath] as const) : [],
  );
  const prefix = `/api/avatars/npc/${chatId}/`;
  for (const row of Array.isArray(after) ? after : []) {
    if (!isRecord(row) || typeof row.name !== "string" || typeof row.avatarPath !== "string") continue;
    if (previous.get(row.characterId) === row.avatarPath || !row.avatarPath.startsWith(prefix)) continue;
    const file = row.avatarPath.slice(prefix.length).split("?")[0];
    const slug = npcAvatarSlug(row.name);
    if (!savedFile(chatId, slug, file)) continue;
    const name = normalizeTextForMatch(row.name);
    const current = isRecord(picks) ? picks[name] : undefined;
    if (savedFile(chatId, slug, current) && savedAt(file) < savedAt(current)) continue;
    edits.set(name, file);
  }
  return edits;
}
