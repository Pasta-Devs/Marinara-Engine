// The app's chat cache keeps a chat's summary entries through replies that leave them out (#10629). Entries live in
// their own table on the server, so only `GET /chats/:id` and the summary routes send them; a missing key means "not
// included", and a write without it must neither empty the Summaries panel nor let it show the compiled summary as a
// made-up entry.
import assert from "node:assert/strict";

const { queryClient } = await import("../../../packages/client/src/lib/query-client.ts");
const { chatKeys } = await import("../../../packages/client/src/lib/chat-keys.ts");

const invalidated: unknown[] = [];
const invalidateQueries = queryClient.invalidateQueries.bind(queryClient);
queryClient.invalidateQueries = ((filters: { queryKey?: unknown }) => {
  invalidated.push(filters?.queryKey);
  return invalidateQueries(filters);
}) as typeof queryClient.invalidateQueries;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const entries = [{ id: "a", content: "First." }];
const chat = (id: string, metadata: unknown, extra: Record<string, unknown> = {}) => ({
  id,
  name: id,
  metadata,
  ...extra,
});
const cached = (id: string) =>
  queryClient.getQueryData<{ name: string; metadata: Record<string, unknown> }>(chatKeys.detail(id));

// A reply without the key keeps the cached entries and takes everything else.
queryClient.setQueryData(chatKeys.detail("kept"), chat("kept", { summary: "First.", summaryEntries: entries }));
queryClient.setQueryData(
  chatKeys.detail("kept"),
  chat("kept", { summary: "First.", tags: ["new"] }, { name: "Renamed" }),
);
assert.deepEqual(cached("kept")?.metadata.summaryEntries, entries, "the cached entries stay");
assert.deepEqual(cached("kept")?.metadata.tags, ["new"], "the reply's other metadata is taken");
assert.equal(cached("kept")?.name, "Renamed", "the reply's other fields are taken");

// Metadata sent as a JSON string is read the same way.
queryClient.setQueryData(
  chatKeys.detail("kept"),
  chat("kept", JSON.stringify({ summary: "First.", tags: ["string"] })),
);
assert.deepEqual(cached("kept")?.metadata.summaryEntries, entries, "a JSON string reply keeps the entries too");

// A reply that carries the key wins, so a deletion shows.
queryClient.setQueryData(chatKeys.detail("kept"), chat("kept", { summary: null, summaryEntries: [] }));
assert.deepEqual(cached("kept")?.metadata.summaryEntries, [], "a reply with no entries clears them");

// Nothing cached: the chat is fetched whole, so its summary never reads as a made-up entry and entries that are all
// disabled (no compiled summary) still show.
await settle();
invalidated.length = 0;
queryClient.setQueryData(chatKeys.detail("fresh"), chat("fresh", { summary: "Compiled summary." }));
await settle();
assert.deepEqual(invalidated, [chatKeys.detail("fresh")], "the chat is refetched once");
invalidated.length = 0;
queryClient.setQueryData(chatKeys.detail("disabled"), chat("disabled", { summary: null }));
await settle();
assert.deepEqual(invalidated, [chatKeys.detail("disabled")], "a chat whose entries are all disabled is refetched too");
invalidated.length = 0;
queryClient.setQueryData(chatKeys.detail("whole"), chat("whole", { summary: null, summaryEntries: [] }));
await settle();
assert.deepEqual(invalidated, [], "control: a reply that carries the entries is not refetched");

// Other data under a chat's detail key is left alone.
queryClient.setQueryData(chatKeys.lorebookClaims("kept"), ["claim"]);
assert.deepEqual(queryClient.getQueryData(chatKeys.lorebookClaims("kept")), ["claim"], "lorebook claims are untouched");

queryClient.clear();
console.log("summary entries cache regression passed");
