import type { PromptCacheReport, PromptCacheStatus } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";

/** The client asks once a minute while the chat is open; a tab that missed three of those is gone. */
const CHAT_OPEN_WINDOW_MS = 3.5 * 60_000;
const RETRY_WHILE_BUSY_MS = 15_000;

interface ChatCache {
  startedAt: number;
  lifetimeMs: number;
  /** Dropped once the cache ended: it holds the whole request. */
  refresh: PromptCacheReport["refresh"] | null;
  /** The connection that answered. */
  connectionId: string | null;
  /** How often it may be kept warm: 0 = off, -1 = no limit. Read again every time. */
  readLimit: () => Promise<number>;
  isBusy: () => boolean;
  refreshes: number;
  stopped: boolean;
  timer: NodeJS.Timeout | null;
}

const caches = new Map<string, ChatCache>();
const seenAt = new Map<string, number>();

/** Early enough for a slow start: 45 seconds for a 5-minute cache, 3 minutes for an hour. */
const leadMs = (lifetimeMs: number) => Math.max(45_000, lifetimeMs * 0.05);
const endsAt = (cache: ChatCache) => cache.startedAt + cache.lifetimeMs;

function schedule(chatId: string, cache: ChatCache, at: number): void {
  if (cache.timer) clearTimeout(cache.timer);
  cache.timer = setTimeout(() => void tick(chatId, cache), Math.max(0, at - Date.now()));
  cache.timer.unref?.();
}

async function tick(chatId: string, cache: ChatCache): Promise<void> {
  if (caches.get(chatId) !== cache) return;
  if (Date.now() >= endsAt(cache)) {
    cache.refresh = null;
    return;
  }
  const waitForEnd = () => schedule(chatId, cache, endsAt(cache));
  // The turn being written restarts the time itself, unless its agents take so long that the cache ends first.
  if (cache.isBusy() && endsAt(cache) - Date.now() > RETRY_WHILE_BUSY_MS + 5_000)
    return schedule(chatId, cache, Date.now() + RETRY_WHILE_BUSY_MS);
  try {
    const limit = await cache.readLimit();
    const open = Date.now() - (seenAt.get(chatId) ?? 0) < CHAT_OPEN_WINDOW_MS;
    const allowed = limit === -1 || cache.refreshes < limit;
    if (cache.stopped || !cache.refresh || !open || !allowed) return waitForEnd();
    const startedAt = Date.now();
    const usage = await cache.refresh(AbortSignal.timeout(Math.max(1_000, endsAt(cache) - startedAt)));
    if (caches.get(chatId) !== cache) return;
    const read = usage?.cachedPromptTokens ?? 0;
    const written = usage?.cacheWritePromptTokens ?? 0;
    cache.refreshes++;
    if (read + written > 0) cache.startedAt = startedAt;
    // Writing more than it read means the cache was gone and this paid for a new one. Don't repeat that unasked.
    cache.stopped = written >= read;
    logger.info(
      "[prompt-cache] Kept warm: chat=%s time=%d read=%d written=%d%s",
      chatId,
      cache.refreshes,
      read,
      written,
      cache.stopped ? " (cache was gone; stopping)" : "",
    );
    schedule(chatId, cache, cache.stopped ? endsAt(cache) : endsAt(cache) - leadMs(cache.lifetimeMs));
  } catch (err) {
    if (caches.get(chatId) !== cache) return;
    cache.stopped = true;
    logger.warn(err, "[prompt-cache] Could not keep the cache warm; stopping for chat %s", chatId);
    waitForEnd();
  }
}

/** A reply read or wrote the cache: its time starts over, and so does the count. */
export function recordPromptCache(
  chatId: string,
  report: PromptCacheReport,
  options: Pick<ChatCache, "connectionId" | "readLimit" | "isBusy">,
): void {
  const previous = caches.get(chatId);
  if (previous?.timer) clearTimeout(previous.timer);
  // A full hit names no time, so the one named when this cache was written still counts.
  const known =
    report.lifetimeAssumed && previous?.connectionId === options.connectionId && report.startedAt < endsAt(previous);
  const cache: ChatCache = {
    startedAt: report.startedAt,
    lifetimeMs: known ? previous.lifetimeMs : report.lifetimeMs,
    refresh: report.refresh,
    ...options,
    refreshes: 0,
    stopped: false,
    timer: null,
  };
  caches.set(chatId, cache);
  // Not kept warm: let go of the request, which can carry images.
  void cache.readLimit().then(
    (limit) => limit === 0 && (cache.refresh = null),
    () => undefined,
  );
  schedule(chatId, cache, endsAt(cache) - leadMs(cache.lifetimeMs));
}

/** What the chat's timer shows. Asking also says the chat is open, which keeping it warm needs. */
export async function readPromptCacheStatus(chatId: string): Promise<PromptCacheStatus | null> {
  seenAt.set(chatId, Date.now());
  const cache = caches.get(chatId);
  if (!cache) return null;
  const limit = await cache.readLimit().catch(() => 0);
  return {
    remainingMs: Math.max(0, endsAt(cache) - Date.now()),
    lifetimeMs: cache.lifetimeMs,
    refreshes: cache.refreshes,
    refreshLimit: cache.stopped ? 0 : limit,
  };
}
