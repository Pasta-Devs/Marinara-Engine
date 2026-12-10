// QC7 p4-05: deleting the shown swipe after a Continue left the deleted text on screen until a reload. The continued
// text is remembered by swipe number for a few minutes, so the swipe that moved into that number kept showing it.
// Deleting swipes forgets it; the server's text is the message's text again.
import assert from "node:assert/strict";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

const {
  rememberRecentMessageContentEdit,
  preserveRecentMessageContentEdit,
  forgetMessageContentEditAfterSwipeChange,
  reloadAfterSwipesDeleted,
  chatKeys,
} = await import("../../../packages/client/src/hooks/use-chats.js");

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

// Both swipe-delete mutations reload through reloadAfterSwipesDeleted, which forgets it before the transcript reloads.
for (const chatDetail of [true, false]) {
  rememberRecentMessageContentEdit("c1", "m1", "The deleted swipe, continued.", 0);
  const reloads: Array<{ key: unknown; shown: string }> = [];
  const qc = {
    invalidateQueries: ({ queryKey }: { queryKey: unknown }) => {
      const shown = (preserveRecentMessageContentEdit("c1", server("The market square…", 0)) as { content: string })
        .content;
      reloads.push({ key: queryKey, shown });
      return Promise.resolve();
    },
  };
  reloadAfterSwipesDeleted(qc as never, "c1", "m1", { chatDetail });
  const messages = reloads.find((entry) => JSON.stringify(entry.key) === JSON.stringify(chatKeys.messages("c1")));
  assert.ok(messages, "the transcript reloads");
  for (const entry of reloads) assert.equal(entry.shown, "The market square…", "forgotten before any reload");
  assert.equal(
    reloads.some((entry) => JSON.stringify(entry.key) === JSON.stringify(chatKeys.detail("c1"))),
    chatDetail,
    "the chat itself reloads only when asked (deleting the shown swipe)",
  );
}
console.log("swipe-delete-forgets-continue regression passed");
