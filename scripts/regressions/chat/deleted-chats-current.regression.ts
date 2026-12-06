// Recently deleted lists a chat deleted a moment ago: the delete waits behind its Undo toast, so opening the page
// used to show "No deleted chats." (or the list from before) until a reload (QC Dec 6). Reading the page sends the
// waiting delete first; Restore, Delete now and Empty trash mark the list for a refetch.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
const { QueryClient, QueryClientProvider } =
  await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
const chatsModule = await import("../../../packages/client/src/hooks/use-chats.js");
const { chatKeys, fetchDeletedChats, useDeleteChat, useEmptyChatTrash, usePurgeDeletedChat, useRestoreDeletedChat } =
  chatsModule;
const { api } = await import("../../../packages/client/src/lib/api-client.js");

// The Undo toast listens for the page being left; closing a toast waits a frame.
Object.assign(globalThis, {
  window: { addEventListener: () => {}, removeEventListener: () => {} },
  requestAnimationFrame: (run: () => void) => setTimeout(run, 0),
});

// A server holding the chat list and Recently deleted.
const live = new Set(["wren", "moss"]);
const trash = new Set<string>();
api.delete = (async (path: string) => {
  if (path === "/chats/trash") {
    trash.clear();
    return { purged: 0 };
  }
  const id = decodeURIComponent(path.split("?")[0]!.split("/").pop()!);
  if (path.startsWith("/chats/trash/")) trash.delete(id);
  else if (live.delete(id)) trash.add(id);
  return null;
}) as typeof api.delete;
api.post = (async (path: string) => {
  const id = decodeURIComponent(path.split("/")[3]!);
  trash.delete(id);
  live.add(id);
  return { restored: [id] };
}) as typeof api.post;
api.get = (async (path: string) =>
  path === "/chats/trash"
    ? [...trash].map((id) => ({ id, groupId: null, deletedAt: "2026-12-06T00:00:00Z" }))
    : []) as typeof api.get;

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
let hooks!: {
  deleteChat: ReturnType<typeof useDeleteChat>;
  restore: ReturnType<typeof useRestoreDeletedChat>;
  purge: ReturnType<typeof usePurgeDeletedChat>;
  empty: ReturnType<typeof useEmptyChatTrash>;
};
function Probe() {
  hooks = {
    deleteChat: useDeleteChat(),
    restore: useRestoreDeletedChat(),
    purge: usePurgeDeletedChat(),
    empty: useEmptyChatTrash(),
  };
  return null;
}
renderToStaticMarkup(React.createElement(QueryClientProvider, { client: queryClient }, React.createElement(Probe)));
const ticks = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};
const trashIsStale = () => queryClient.getQueryState(chatKeys.deletedChats())?.isInvalidated === true;
const seedTrashCache = () =>
  queryClient.setQueryData(
    chatKeys.deletedChats(),
    [...trash].map((id) => ({ id })),
  );

// Deleted with Undo: nothing reaches the server while the toast is up, but opening Recently deleted lists it.
seedTrashCache();
const deleting = hooks.deleteChat.mutateAsync({ id: "wren", undo: { name: "Wren" } });
await ticks();
assert.equal(trash.has("wren"), false, "the delete waits behind its Undo toast");
const listed = await fetchDeletedChats();
assert.deepEqual(
  listed.map((chat) => chat.id),
  ["wren"],
  "Recently deleted lists the chat deleted a moment ago",
);
await deleting;
assert.ok(trashIsStale(), "the finished delete marks Recently deleted for a refetch");

// Restore, Delete now and Empty trash each mark the list for a refetch.
for (const [label, run] of [
  ["Restore", () => hooks.restore.mutateAsync({ id: "wren", groupId: null })],
  ["Delete now", () => hooks.purge.mutateAsync({ id: "moss", groupId: null })],
  ["Empty trash", () => hooks.empty.mutateAsync()],
] as const) {
  seedTrashCache();
  assert.equal(trashIsStale(), false);
  await run();
  assert.ok(trashIsStale(), `${label} marks Recently deleted for a refetch`);
}
assert.deepEqual([...live].sort(), ["moss", "wren"]);
queryClient.clear();
console.log("Recently deleted is current after a delete: ok");
process.exit(0);
