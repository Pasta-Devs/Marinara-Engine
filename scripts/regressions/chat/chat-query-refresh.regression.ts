// A chat change refreshes the chat queries it affects, not every one (#9399 step 9). A generation, a slash command or
// a background remake used to reload every cached chat query, the open transcript included.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const { QueryClient } = require("@tanstack/react-query") as typeof import("@tanstack/react-query");

const { chatKeys, invalidateChatMessages, invalidateChatRecords } =
  await import("../../../packages/client/src/lib/chat-keys.ts");

const seeded = [
  chatKeys.list(),
  chatKeys.professorMari(),
  chatKeys.group("group"),
  chatKeys.branchGraph("group"),
  chatKeys.detail("a"),
  chatKeys.lorebookClaims("a"),
  chatKeys.detail("b"),
  chatKeys.messages("a"),
  chatKeys.summaryStale("a", "entries"),
  chatKeys.messageCount("a"),
  [...chatKeys.messagePeek("a"), 4],
  chatKeys.messageSearch("a"),
  chatKeys.messages("b"),
  chatKeys.messageCount("b"),
  chatKeys.swipes("message"),
  chatKeys.trash("a"),
  chatKeys.memories("a"),
];

async function refreshed(run: (queryClient: InstanceType<typeof QueryClient>) => Promise<unknown>) {
  const queryClient = new QueryClient();
  for (const queryKey of seeded) queryClient.setQueryData(queryKey, []);
  await run(queryClient);
  return seeded.filter((queryKey) => queryClient.getQueryState(queryKey)?.isInvalidated).map((key) => key.join("/"));
}

assert.deepEqual(
  await refreshed((queryClient) => invalidateChatRecords(queryClient, ["a", null])),
  [
    "chats/list",
    "chats/professorMari",
    "chats/group/group",
    "chats/group/group/branchGraph",
    "chats/detail/a",
    "chats/detail/a/lorebookClaims",
  ],
  "a chat's record refreshes the lists that show chats and that chat, not its messages or other chats",
);

assert.deepEqual(
  await refreshed((queryClient) => invalidateChatRecords(queryClient)),
  [
    "chats/list",
    "chats/professorMari",
    "chats/group/group",
    "chats/group/group/branchGraph",
    "chats/detail/a",
    "chats/detail/a/lorebookClaims",
    "chats/detail/b",
  ],
  "a change to every chat's record refreshes every chat, still without their messages",
);

assert.deepEqual(
  await refreshed((queryClient) => invalidateChatMessages(queryClient, "a")),
  [
    "chats/messages/a",
    "chats/messages/a/summaryStale/entries",
    "chats/messageCount/a",
    "chats/messagePeek/a/4",
    "chats/messageSearch/a",
  ],
  "a chat's messages refresh its transcript, count, peeks and search copy, and nothing of other chats",
);

// A multiplayer call refreshes every chat's record and the messages of the session chats and of a chat its answer names.
const { invalidateMultiplayerChats } = await import("../../../packages/client/src/hooks/use-multiplayer.ts");
const multiplayerSeeded = [
  chatKeys.detail("b"),
  chatKeys.messages("room"),
  chatKeys.messages("joined"),
  chatKeys.messages("b"),
];
const multiplayerClient = new QueryClient();
for (const queryKey of multiplayerSeeded) multiplayerClient.setQueryData(queryKey, []);
await invalidateMultiplayerChats(multiplayerClient, { localChatId: "joined" }, ["room", undefined]);
assert.deepEqual(
  multiplayerSeeded.map((queryKey) => multiplayerClient.getQueryState(queryKey)?.isInvalidated === true),
  [true, true, true, false],
  "the hosted room's and the joined chat's messages refresh, another chat's do not",
);

// Which model embeds a chat's memories follows the chat's connection and that connection's embedding settings, so a
// change to either refreshes it. Kept as it was, Memory Recall's note that nothing can be saved outlived its cause.
{
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const { QueryClientProvider } =
    await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
  const { useSetChatModel, useUpdateChat } = await import("../../../packages/client/src/hooks/use-chats.ts");
  const { useUpdateConnection } = await import("../../../packages/client/src/hooks/use-connections.ts");
  const { api } = await import("../../../packages/client/src/lib/api-client.ts");
  const { put, patch } = api;
  api.put = (async () => null) as typeof api.put;
  api.patch = (async () => null) as typeof api.patch;
  try {
    const refreshesSource = async (
      useSave: () => { mutateAsync: (input: never) => Promise<unknown> },
      input: Record<string, unknown>,
    ) => {
      const client = new QueryClient();
      client.setQueryData(chatKeys.memoryEmbeddingSource("a"), { ownSearch: false, model: null });
      let save: ReturnType<typeof useSave>;
      const Probe = () => {
        save = useSave();
        return null;
      };
      renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(Probe)));
      await save!.mutateAsync(input as never);
      const refreshed = client.getQueryState(chatKeys.memoryEmbeddingSource("a"))?.isInvalidated;
      client.clear();
      return refreshed;
    };
    assert.equal(await refreshesSource(useSetChatModel, { chatId: "a", connectionId: "b" }), true, "another Model");
    assert.equal(await refreshesSource(useUpdateChat, { id: "a", connectionId: "b" }), true, "another connection");
    assert.equal(await refreshesSource(useUpdateChat, { id: "a", name: "New" }), false, "a rename changes no model");
    assert.equal(
      await refreshesSource(useUpdateConnection, { id: "b", embeddingModel: "embed" }),
      true,
      "a saved connection may have a new embedding model",
    );
  } finally {
    Object.assign(api, { put, patch });
  }
}
