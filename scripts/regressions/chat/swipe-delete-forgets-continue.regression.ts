// QC7 p4-05: deleting the shown swipe after a Continue left the deleted text on screen until a reload. The continued
// text is remembered by swipe number for a few minutes, so the swipe that moved into that number kept showing it.
// Deleting swipes forgets it; the server's text is the message's text again.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

const { rememberRecentMessageContentEdit, preserveRecentMessageContentEdit, forgetMessageContentEditAfterSwipeChange } =
  await import("../../../packages/client/src/hooks/use-chats.js");

const server = (content: string, activeSwipeIndex: number) =>
  ({ id: "m1", chatId: "c1", role: "assistant", content, activeSwipeIndex, swipeCount: 1, extra: {} }) as never;

// Swipe 1 of 2 was continued; deleting it moves the other swipe into number 0.
rememberRecentMessageContentEdit("c1", "m1", "The deleted swipe, continued.", 0);
assert.equal(
  (preserveRecentMessageContentEdit("c1", server("The market square…", 0)) as { content: string }).content,
  "The deleted swipe, continued.",
  "the remembered continue matches by swipe number alone (the cause)",
);
forgetMessageContentEditAfterSwipeChange("c1", "m1");
assert.equal(
  (preserveRecentMessageContentEdit("c1", server("The market square…", 0)) as { content: string }).content,
  "The market square…",
  "after a swipe delete the server's text shows",
);

// Both swipe-delete mutations forget it before they reload the transcript.
const source = readFileSync(new URL("../../../packages/client/src/hooks/use-chats.ts", import.meta.url), "utf8");
for (const hook of ["useDeleteSwipe", "useDeleteOtherSwipes"]) {
  const body = source.slice(source.indexOf(`export function ${hook}(`));
  const onSuccess = body.slice(body.indexOf("onSuccess"), body.indexOf("invalidateQueries"));
  assert.match(onSuccess, /forgetMessageContentEditAfterSwipeChange\(chatId, messageId\)/, `${hook} forgets it`);
}
console.log("swipe-delete-forgets-continue regression passed");
