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
 * The portraits picked in a tracker edit (`npcPortraitPicks`: name to avatar path), by normalized name and file. Only
 * the edit that saves a pick lists it, so an upload that finishes late or a mood edit on an old swipe changes nothing.
 */
export function trackerPortraitPicks(chatId: string, picks: unknown): Record<string, string> {
  const prefix = `/api/avatars/npc/${chatId}/`;
  const files = new Map<string, string>();
  for (const [name, path] of isRecord(picks) ? Object.entries(picks) : []) {
    if (typeof path !== "string" || !path.startsWith(prefix)) continue;
    const file = path.slice(prefix.length).split("?")[0];
    if (savedFile(chatId, npcAvatarSlug(name), file)) files.set(normalizeTextForMatch(name), file);
  }
  return Object.fromEntries(files);
}
