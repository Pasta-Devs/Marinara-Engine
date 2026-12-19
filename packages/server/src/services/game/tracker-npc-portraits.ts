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

function pickFor(name: string, picks: unknown) {
  const pick = isRecord(picks) ? picks[normalizeTextForMatch(name)] : undefined;
  return isRecord(pick) ? pick : undefined;
}

/** Once an NPC leaves recent tracker history they can receive a new id. Keep the last choice by name. */
export function storedTrackerPortrait(chatId: string, name: string, picks: unknown, gameAvatar?: string) {
  const slug = npcAvatarSlug(name);
  const file = pickFor(name, picks)?.file;
  const root = `/api/avatars/npc/${chatId}/`;
  if (savedFile(chatId, slug, file)) return root + file;
  if (gameAvatar) return gameAvatar;
  const legacy = `${slug}.png`;
  return savedFile(chatId, slug, legacy) ? root + legacy : undefined;
}

/** The picture picked for this NPC since a run read `picksAtStart`, if there is one. */
export function trackerPortraitPickedSince(chatId: string, name: string, picksAtStart: unknown, picks: unknown) {
  const pick = pickFor(name, picks);
  if (!pick || pick.pickedAt === pickFor(name, picksAtStart)?.pickedAt) return undefined;
  return savedFile(chatId, npcAvatarSlug(name), pick.file) ? `/api/avatars/npc/${chatId}/${pick.file}` : undefined;
}

/**
 * The chat's picks with those of a tracker edit added (`npcPortraitPicks`: name to avatar path and time). An edit can
 * be sent again long after it was made, so one older than the chat's pick changes nothing.
 * ponytail: the time is the browser's. A device whose clock is behind loses to a newer-looking pick until it catches
 * up; a server-issued sequence would fix that.
 */
export function mergeTrackerPortraitPicks(chatId: string, picks: unknown, sent: Record<string, unknown>) {
  const prefix = `/api/avatars/npc/${chatId}/`;
  const merged = new Map(Object.entries(isRecord(picks) ? picks : {}));
  for (const [name, pick] of Object.entries(sent)) {
    if (!isRecord(pick) || typeof pick.path !== "string" || !pick.path.startsWith(prefix)) continue;
    if (typeof pick.pickedAt !== "number" || !Number.isFinite(pick.pickedAt)) continue;
    const file = pick.path.slice(prefix.length).split("?")[0];
    if (!savedFile(chatId, npcAvatarSlug(name), file)) continue;
    const pickedAt = Math.min(pick.pickedAt, Date.now());
    if (Number(pickFor(name, picks)?.pickedAt ?? 0) > pickedAt) continue;
    merged.set(normalizeTextForMatch(name), { file, pickedAt });
  }
  return Object.fromEntries(merged) as Record<string, { file: string; pickedAt: number }>;
}
