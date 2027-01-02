import type { PromptCacheReport, PromptCacheStatus, PromptCacheTarget } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import type { ChatsStorage } from "../chats/chat-records.js";
import type { createConnectionsStorage } from "../storage/connections.storage.js";
import { applyChatModelOverride, readChatModelOverride } from "./connection-resolution.js";
import { createPromptCacheCheck } from "./prompt-cache-check.js";

/** The client asks once a minute while the chat is open; a tab that missed three of those is gone. */
const CHAT_OPEN_WINDOW_MS = 3.5 * 60_000;
const RETRY_WHILE_BUSY_MS = 15_000;

interface ChatCache {
  startedAt: number;
  lifetimeMs: number;
  /** Null when it cannot be kept warm. Dropped once the cache ended, like `check`: both hold the whole prompt. */
  refresh: NonNullable<PromptCacheReport["refresh"]> | null;
  answeredBy: PromptCacheTarget;
  /** How often it may be kept warm: 0 = off, -1 = no limit, null = the next message cannot use it. Read every time. */
  readLimit: () => Promise<number | null>;
  isBusy: () => boolean;
  /** Builds the chat's prompt as it stands now, to notice when it no longer fits the cache. */
  buildPrompt?: () => Promise<string[]>;
  /** Set when somebody sees the timer or the cache is kept warm. */
  check: ReturnType<typeof createPromptCacheCheck> | null;
  changed: boolean;
  refreshes: number;
  stopped: boolean;
  timer: NodeJS.Timeout | null;
}

const caches = new Map<string, ChatCache>();
const seenAt = new Map<string, number>();
/** Chats whose timer is on screen: only those are worth building the prompt for again. */
const timerSeenAt = new Map<string, number>();

/** Early enough for a slow start: 45 seconds for a 5-minute cache, 3 minutes for an hour. */
const leadMs = (lifetimeMs: number) => Math.max(45_000, lifetimeMs * 0.05);
const endsAt = (cache: ChatCache) => cache.startedAt + cache.lifetimeMs;
const seenLately = (seen: Map<string, number>, chatId: string) =>
  Date.now() - (seen.get(chatId) ?? 0) < CHAT_OPEN_WINDOW_MS;

/** Whether the prompt changed inside the cached part. A chat that can't be checked counts as unchanged. */
async function promptChanged(cache: ChatCache): Promise<boolean> {
  // A reply being written is changing the chat, and reports a new cache when it is done.
  if (cache.isBusy()) return cache.changed;
  try {
    const check = await cache.check;
    const changed = check && (await check());
    // A reply that started meanwhile was already changing the chat.
    if (changed !== null && !cache.isBusy()) cache.changed = changed;
  } catch (err) {
    logger.debug(err, "[prompt-cache] Could not check whether the prompt changed");
  }
  return cache.changed;
}

function schedule(chatId: string, cache: ChatCache, at: number): void {
  if (cache.timer) clearTimeout(cache.timer);
  cache.timer = setTimeout(() => void tick(chatId, cache), Math.max(0, at - Date.now()));
  cache.timer.unref?.();
}

async function tick(chatId: string, cache: ChatCache): Promise<void> {
  if (caches.get(chatId) !== cache) return;
  if (Date.now() >= endsAt(cache)) {
    cache.refresh = null;
    cache.check = null;
    return;
  }
  const waitForEnd = () => schedule(chatId, cache, endsAt(cache));
  const soon = () => schedule(chatId, cache, Date.now() + RETRY_WHILE_BUSY_MS);
  const timeToRetry = () => endsAt(cache) - Date.now() > RETRY_WHILE_BUSY_MS + 5_000;
  // The turn being written restarts the time itself, unless its agents take so long that the cache ends first.
  if (cache.isBusy() && timeToRetry()) return soon();
  try {
    const limit = (await cache.readLimit()) ?? 0;
    const open = seenLately(seenAt, chatId);
    const allowed = limit === -1 || cache.refreshes < limit;
    if (cache.stopped || !cache.refresh || !open || !allowed) return waitForEnd();
    const changed = await promptChanged(cache);
    // It can be turned off while the prompt is checked.
    const stillAllowed = !!(await cache.readLimit());
    if (caches.get(chatId) !== cache) return;
    // Not worth paying for, but it can still be changed back.
    if (changed) return timeToRetry() ? soon() : waitForEnd();
    if (!stillAllowed) return waitForEnd();
    // The checks can take longer than the cache had left, and then this would pay for a new one.
    if (Date.now() >= endsAt(cache)) return waitForEnd();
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

/** Each model has a cache of its own, also on the same connection. */
const isSameTarget = (a: PromptCacheTarget, b: PromptCacheTarget) =>
  a.connectionId === b.connectionId && a.provider === b.provider && a.baseUrl === b.baseUrl && a.model === b.model;

/**
 * How often a chat's cache may be kept warm, read again every time. Null once the chat's next message cannot use the
 * cache: the chat was deleted or moved to another Model, only this reply was retried with another connection, the
 * default it follows changed, or the connection that answered no longer caches or now names another model. 0 while that
 * is open: the chat picks a Random connection each time, or a fallback answered and the chat's own is tried first again.
 */
export function createKeepWarmLimit(
  chats: Pick<ChatsStorage, "getById">,
  connections: Pick<ReturnType<typeof createConnectionsStorage>, "getWithKey" | "getDefault">,
  chatId: string,
  sentTo: PromptCacheTarget,
  /** Another one when a fallback connection answered instead. */
  answeredBy: PromptCacheTarget = sentTo,
): () => Promise<number | null> {
  return async () => {
    const current = await chats.getById(chatId);
    if (!current) return null;
    const next = current.connectionId || (await connections.getDefault())?.id;
    if (next === "random") return 0;
    if (!next || next !== sentTo.connectionId) return null;
    const { connectionId } = answeredBy;
    const stored = connectionId ? await connections.getWithKey(connectionId) : null;
    if (!stored || (stored.provider === "anthropic" && stored.enableCaching !== "true")) return null;
    const now = { connectionId, ...applyChatModelOverride(stored, readChatModelOverride(current)) };
    if (!isSameTarget(now, answeredBy)) return null;
    return isSameTarget(answeredBy, sentTo) ? (stored.cacheKeepWarm ?? 0) : 0;
  };
}

/** A reply read or wrote the cache: its time starts over, and so does the count. */
export function recordPromptCache(
  chatId: string,
  report: PromptCacheReport,
  options: Pick<ChatCache, "answeredBy" | "readLimit" | "isBusy" | "buildPrompt">,
): void {
  const previous = caches.get(chatId);
  if (previous?.timer) clearTimeout(previous.timer);
  // A full hit names no time, so the one named when this cache was written still counts.
  const known =
    report.lifetimeAssumed &&
    previous &&
    isSameTarget(previous.answeredBy, options.answeredBy) &&
    report.startedAt < endsAt(previous);
  const cache: ChatCache = {
    startedAt: report.startedAt,
    lifetimeMs: known ? previous.lifetimeMs : report.lifetimeMs,
    refresh: report.refresh ?? null,
    ...options,
    refreshes: 0,
    stopped: false,
    timer: null,
    check: null,
    changed: false,
  };
  caches.set(chatId, cache);
  const startCheck = () => {
    if (cache.check || !cache.buildPrompt || !report.cachedText) return;
    cache.check = createPromptCacheCheck(report.cachedText, cache.buildPrompt);
    // Reported where it is awaited; this only keeps it from counting as unhandled until then.
    cache.check.catch(() => undefined);
  };
  if (seenLately(timerSeenAt, chatId)) startCheck();
  void cache.readLimit().then(
    (limit) => {
      if (limit) startCheck();
      // Not kept warm: let go of the request, which can carry images.
      else cache.refresh = null;
    },
    () => undefined,
  );
  schedule(chatId, cache, endsAt(cache) - leadMs(cache.lifetimeMs));
}

/** What the chat's timer shows. Asking also says the chat is open, which keeping it warm needs. */
export async function readPromptCacheStatus(chatId: string, timerShown = false): Promise<PromptCacheStatus | null> {
  seenAt.set(chatId, Date.now());
  if (timerShown) timerSeenAt.set(chatId, Date.now());
  const cache = caches.get(chatId);
  if (!cache) return null;
  const limit = await cache.readLimit().catch(() => 0);
  if (limit === null) return null;
  const changed = timerShown && Date.now() < endsAt(cache) && (await promptChanged(cache));
  return {
    remainingMs: Math.max(0, endsAt(cache) - Date.now()),
    lifetimeMs: cache.lifetimeMs,
    refreshes: cache.refreshes,
    // Turned on after the reply, keeping warm starts with the next one: this one's request is gone.
    refreshLimit: cache.stopped || !cache.refresh ? 0 : limit,
    changed,
  };
}
