// A chat left open on one device picks up turns played on another without acting in it (QC panel 3 #10). While the
// chat is on screen it compares its newest shown line with the server's newest line, on coming back to the front and
// every few seconds, and reloads the transcript only when they differ. Pins the comparison helpers and that the
// transcript hook runs the check; no browser test drives two devices at once.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

const source = readFileSync(new URL("../../../packages/client/src/hooks/use-chats.ts", import.meta.url), "utf8");
assert.match(source, /useRemoteTurnSync\(chatId, !!chatId && enabled\)/u, "the transcript hook runs the remote check");
assert.match(source, /addEventListener\("visibilitychange"/u, "coming back to the app checks at once");
assert.match(
  source,
  /setInterval\(\(\) => void check\(\), REMOTE_TURN_SYNC_INTERVAL_MS\)/u,
  "a visible chat checks on a timer",
);
assert.match(
  source,
  /hasLocalGeneration\(useChatStore\.getState\(\), chatId\)\) return;/u,
  "a local stream is left alone",
);
console.log("An open chat picks up turns written on another device.");
