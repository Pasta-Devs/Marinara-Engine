/**
 * Conversation replies show their lines one by one after the stream ends. The message box kept no Stop while lines
 * were still appearing, and Stop did nothing to them (p11-04): Stop now shows the rest at once.
 */
import assert from "node:assert/strict";

function memoryStorage(stored: Map<string, string>) {
  return {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, String(value)),
    removeItem: (key: string) => void stored.delete(key),
    clear: () => stored.clear(),
    key: (index: number) => [...stored.keys()][index] ?? null,
    get length() {
      return stored.size;
    },
  };
}
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: memoryStorage(new Map()) });
Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: memoryStorage(new Map()) });

const { useConversationRevealStore } =
  await import("../../../packages/client/src/stores/conversation-reveal.store.js");
const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");

const reveal = useConversationRevealStore.getState();

// Nothing waits: Stop has nothing to flush.
reveal.flush("chat-a");
assert.equal(useConversationRevealStore.getState().flushRequests["chat-a"], undefined);

// Lines wait in chat-a: the chat reads as still replying.
reveal.setRevealing("chat-a", true);
assert.equal(useConversationRevealStore.getState().revealing["chat-a"], true);

// Stop after the stream ended (no generation running) still reaches the waiting lines of that chat.
useChatStore.setState({ activeChatId: "chat-a" });
useChatStore.getState().stopGeneration("chat-a");
assert.equal(useConversationRevealStore.getState().flushRequests["chat-a"], 1);

// Stop with no chat named reaches the open chat's lines too.
useChatStore.getState().stopGeneration();
assert.equal(useConversationRevealStore.getState().flushRequests["chat-a"], 2);

// Another chat's lines are left alone.
reveal.setRevealing("chat-b", true);
useChatStore.getState().stopGeneration("chat-a");
assert.equal(useConversationRevealStore.getState().flushRequests["chat-b"], undefined);

// Once the last line shows, the chat is no longer replying.
reveal.setRevealing("chat-a", false);
assert.equal(useConversationRevealStore.getState().revealing["chat-a"], undefined);

console.log("conversation Stop reaches the lines still showing one by one");
