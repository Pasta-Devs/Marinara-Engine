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
