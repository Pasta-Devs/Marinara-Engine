import assert from "node:assert/strict";

import { runNamedCases } from "../fixtures/named-cases.js";

// An impersonate draft is written into the message box as it streams. Many tokens can arrive in one network chunk,
// and the reader hands them over in one run of microtasks; a store update for each one re-renders the box each time,
// and past about 50 React stops with React error #185 ("Maximum update depth exceeded"), which cut the draft short
// (#10862).

Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
});
const { api } = await import("../../../packages/client/src/lib/api-client.js");
const { startImpersonateDraft, useImpersonateDraftStore } =
  await import("../../../packages/client/src/stores/impersonate-draft.store.js");
const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");

type StreamEvent = { type: string; data: unknown };

/** Runs a draft over the given events and records every text the store showed while it was writing. */
async function draft(chatId: string, events: () => AsyncGenerator<StreamEvent>) {
  const original = api.streamEvents;
  api.streamEvents = events as typeof api.streamEvents;
  const writing: string[] = [];
  const unsubscribe = useImpersonateDraftStore.subscribe((state) => {
    const current = state.drafts[chatId];
    if (current?.status === "writing") writing.push(current.text);
  });
  try {
    const ok = await startImpersonateDraft({ chatId, direction: "", before: "" });
    return { ok, writing, final: useImpersonateDraftStore.getState().drafts[chatId] };
  } finally {
    unsubscribe();
    api.streamEvents = original;
  }
}

const tokens = (count: number) => Array.from({ length: count }, (_, i) => `w${i} `);

await runNamedCases([
  {
    name: "a chunk of 400 tokens is one update, and the draft keeps all of it",
    run: async () => {
      const words = tokens(400);
      const { ok, writing, final } = await draft("burst", async function* () {
        for (const word of words) yield { type: "token", data: word };
        yield { type: "done", data: null };
      });
      assert.equal(ok, true, "the draft finishes without a failure");
      assert.ok(writing.length <= 2, `the burst wrote the store ${writing.length} times, not once or twice`);
      assert.equal(final?.status, "ready");
      assert.equal(final?.text, words.join(""));
      assert.equal(useChatStore.getState().inputDrafts.get("burst"), words.join(""), "the box gets the whole draft");
    },
  },
  {
    name: "tokens that arrive apart still show in the box as they are written",
    run: async () => {
      const words = tokens(6);
      const { writing, final } = await draft("slow", async function* () {
        for (const word of words) {
          await new Promise((resolve) => setTimeout(resolve, 5));
          yield { type: "token", data: word };
        }
        await new Promise((resolve) => setTimeout(resolve, 5));
        yield { type: "done", data: null };
      });
      const shown = writing.filter((text) => text);
      assert.ok(shown.length >= 3, `the box grew only ${shown.length} times while writing`);
      assert.ok(
        shown.every((text, i) => i === 0 || text.length > shown[i - 1]!.length),
        "each update adds text",
      );
      assert.equal(final?.text, words.join(""));
    },
  },
]);
