// QC7 p11-17: a finished reply must not notify (unread badge, bubble, sound) for a chat you are looking at,
// including the chat shown in the split pane.
import assert from "node:assert/strict";

const store = new Map<string, string>();
(globalThis as any).localStorage ??= {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size;
  },
};

const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");
const { useOverhaulStore } = await import("../../../packages/client/src/stores/overhaul.store.js");
const { isChatOnScreen, shouldNotifyReply } = await import("../../../packages/client/src/lib/chat-on-screen.js");

useChatStore.setState({ activeChatId: "open" });
useOverhaulStore.setState({ libraryPage: null, splitShown: false, split: null } as never);
assert.equal(shouldNotifyReply("open"), false, "open chat does not notify");
assert.equal(shouldNotifyReply("other"), true, "background chat notifies");

useOverhaulStore.setState({ splitShown: true, split: { page: { kind: "chat", id: "side" } } } as never);
assert.equal(isChatOnScreen("side"), true);
assert.equal(shouldNotifyReply("side"), false, "split-pane chat does not notify");

useOverhaulStore.setState({ splitShown: false } as never);
assert.equal(shouldNotifyReply("side"), true, "hidden split chat notifies");

console.log("reply-notify-on-screen: ok");
