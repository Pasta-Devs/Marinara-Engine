// A chat left open on one device picks up turns played on another without acting in it (QC panel 3 #10). While the
// chat is on screen it compares its newest shown line with the server's newest line, on coming back to the front and
// every few seconds, and reloads the transcript only when they differ. Pins the comparison helpers and drives the
// check itself; no browser test drives two devices at once.
import assert from "node:assert/strict";
import { newestCachedMessage, newestMessageSignature } from "../../../packages/client/src/lib/message-page-cache";

const line = (id: string, content: string, extra: { activeSwipeIndex?: number; swipeCount?: number } = {}) => ({
  id,
  content,
  activeSwipeIndex: extra.activeSwipeIndex ?? 0,
  swipeCount: extra.swipeCount ?? 1,
});

// The newest page comes first, and each page runs oldest to newest.
const cached = {
  pages: [
    [line("m3", "c"), line("m4", "d")],
    [line("m1", "a"), line("m2", "b")],
  ],
  pageParams: [],
};
assert.equal(newestCachedMessage(cached)?.id, "m4");
assert.equal(newestCachedMessage({ pages: [], pageParams: [] }), undefined);
assert.equal(newestCachedMessage(undefined), undefined);

const shown = newestMessageSignature(line("m4", "d"));
assert.equal(newestMessageSignature(line("m4", "d")), shown, "the same line reads the same");
assert.notEqual(newestMessageSignature(line("m5", "e")), shown, "a new turn from another device differs");
assert.notEqual(newestMessageSignature(line("m4", "d edited")), shown, "an edit of the newest line differs");
assert.notEqual(newestMessageSignature(line("m4", "d", { swipeCount: 2 })), shown, "a new swipe differs");
assert.notEqual(newestMessageSignature(line("m4", "d", { activeSwipeIndex: 1 })), shown, "a swipe change differs");
assert.equal(newestMessageSignature(null), "");

// The check itself, against a real query cache: coming back to the front compares the newest lines and reloads the
// transcript only when the server has a different one, and leaves a chat that is streaming here alone.
{
  const stored = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    },
  });
  const intervals: number[] = [];
  const win = Object.assign(new EventTarget(), {
    setInterval: (_run: () => void, ms: number) => intervals.push(ms),
    clearInterval() {},
    setTimeout,
    clearTimeout,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  });
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  let serverNewest = line("m4", "d");
  let fetched = 0;
  globalThis.fetch = (async () => {
    fetched += 1;
    return new Response(JSON.stringify([serverNewest]), { headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;

  const { QueryClient } =
    await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
  const { startRemoteTurnSync, chatKeys, REMOTE_TURN_SYNC_INTERVAL_MS } =
    await import("../../../packages/client/src/hooks/use-chats.js");
  const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");
  // The app's window and document, set once the modules have loaded (sonner reads a real document at load).
  Object.defineProperty(globalThis, "window", { configurable: true, value: win });
  Object.defineProperty(globalThis, "document", { configurable: true, value: doc });
  const queryClient = new QueryClient();
  queryClient.setQueryData(chatKeys.messages("c1"), cached);
  const reloads: unknown[] = [];
  queryClient.invalidateQueries = ((filters: { queryKey: unknown }) => {
    reloads.push(filters.queryKey);
    return Promise.resolve();
  }) as typeof queryClient.invalidateQueries;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

  const stop = startRemoteTurnSync("c1", queryClient, { current: null });
  assert.deepEqual(intervals, [REMOTE_TURN_SYNC_INTERVAL_MS], "a visible chat checks on a timer");
  doc.dispatchEvent(new Event("visibilitychange"));
  await settle();
  assert.equal(fetched, 1, "coming back to the app checks at once");
  assert.equal(reloads.length, 0, "the same newest line reloads nothing");

  serverNewest = line("m5", "e");
  doc.dispatchEvent(new Event("visibilitychange"));
  await settle();
  assert.deepEqual(reloads[0], chatKeys.messages("c1"), "a turn from another device reloads the transcript");

  reloads.length = 0;
  serverNewest = line("m6", "f");
  useChatStore.setState({ isStreaming: true, streamingChatId: "c1" });
  doc.dispatchEvent(new Event("visibilitychange"));
  await settle();
  assert.equal(reloads.length, 0, "a local stream is left alone");
  useChatStore.setState({ isStreaming: false, streamingChatId: null });

  stop();
  doc.dispatchEvent(new Event("visibilitychange"));
  await settle();
  assert.equal(reloads.length, 0, "a closed chat stops checking");
}
console.log("An open chat picks up turns written on another device.");
