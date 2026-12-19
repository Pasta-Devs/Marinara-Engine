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
  const before = pickFor(name, picksAtStart);
  if (!pick || (pick.file === before?.file && pick.pickedAt === before?.pickedAt)) return undefined;
  return savedFile(chatId, npcAvatarSlug(name), pick.file) ? `/api/avatars/npc/${chatId}/${pick.file}` : undefined;
}

let lastUploadAt = 0;

/** Save a picked picture. No two get the same time, which is what orders picks. */
export async function saveTrackerPortrait(path: string, image: Uint8Array) {
  for (;;) {
    avatars.writeSync(path, image);
    const savedAt = avatars.statSync(path)?.lastModified ?? 0;
    if (savedAt !== lastUploadAt) {
      lastUploadAt = savedAt;
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/**
 * The chat's picks with those of a tracker edit added (`npcPortraitPicks`: pairs of name and avatar path). An edit can
 * arrive long after it was made, or twice, so one older than the chat's pick changes nothing. Each pick saves its own
 * picture, so the time the server wrote that file orders the picks however late the edit arrives.
 */
export function mergeTrackerPortraitPicks(chatId: string, picks: unknown, sent: unknown[]) {
  const prefix = `/api/avatars/npc/${chatId}/`;
  // A map, as a plain object would lose an NPC named "__proto__".
  const merged = new Map(Object.entries(isRecord(picks) ? picks : {}));
  for (const pick of sent) {
    const [name, path] = Array.isArray(pick) ? pick : [];
    if (typeof name !== "string" || typeof path !== "string" || !path.startsWith(prefix)) continue;
    const file = path.slice(prefix.length).split("?")[0];
    if (!savedFile(chatId, npcAvatarSlug(name), file)) continue;
    const pickedAt = avatars.statSync(`${chatId}/${file}`)?.lastModified;
    const key = normalizeTextForMatch(name);
    const last = merged.get(key);
    if (pickedAt === undefined || (isRecord(last) && Number(last.pickedAt) > pickedAt)) continue;
    merged.set(key, { file, pickedAt });
  }
  return Object.fromEntries(merged) as Record<string, { file: string; pickedAt: number }>;
}
