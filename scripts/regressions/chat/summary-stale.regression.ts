// Chat Summary entries that know when their messages changed (#10996): each entry stores a fingerprint of its
// messages' text when it is written, so an edit, swipe or partial delete since then shows as "Messages changed".
// A hand edit is marked, so Re-summarize can ask before it overwrites one.
import assert from "node:assert/strict";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("summary-stale");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { characterDataSchema, normalizeChatSummaryEntry } = await import("../../../packages/shared/src/index.js");
const {
  STALE_SUMMARY_SOURCE_FINGERPRINT,
  fingerprintSummaryMessages,
  isSummaryEntryStale,
  summaryEntryTextChanged,
  summarySourceFingerprint,
  summarySourceTexts,
} = await import("../../../packages/server/src/services/generation/summary-source-fingerprint.js");

type StoredEntry = {
  id: string;
  content: string;
  title: string;
  enabled: boolean;
  messageIds?: string[];
  hiddenMessageIds?: string[];
  sourceFingerprint?: string;
  editedByHand?: boolean;
  privateNotes?: unknown;
};

// --- Fingerprint ---------------------------------------------------------------------------------------------------
{
  const messages = [
    { id: "a", content: "Ayla hides the key." },
    { id: "b", content: "Bram looks away." },
  ];
  const print = fingerprintSummaryMessages(messages);
  assert.match(print, /^v1:[0-9a-f]{64}$/u);
  assert.equal(print, fingerprintSummaryMessages(messages.map((message) => ({ ...message }))), "repeatable");
  const texts = summarySourceTexts(messages);
  const entry = { sourceFingerprint: print, messageIds: ["a", "b"] };
  assert.equal(isSummaryEntryStale(entry, texts), false);
  assert.equal(
    isSummaryEntryStale(entry, summarySourceTexts([messages[0]!, { id: "b", content: "Bram stares." }])),
    true,
    "an edit or a swipe changes the text",
  );
  assert.equal(isSummaryEntryStale(entry, summarySourceTexts([messages[0]!])), true, "a deleted message counts");
  assert.equal(
    isSummaryEntryStale(entry, summarySourceTexts([messages[1]!, messages[0]!])),
    false,
    "the entry's own order counts, not the chat's list order",
  );
  // A branch or an import gives the messages new ids: the copied entry lists the new ids and still matches.
  assert.equal(
    summarySourceFingerprint(
      ["x", "y"],
      new Map([
        ["x", messages[0]!.content],
        ["y", messages[1]!.content],
      ]),
    ),
    print,
    "only the texts are hashed",
  );
  assert.equal(isSummaryEntryStale({ messageIds: ["a"] }, new Map()), false, "no fingerprint: never stale");
  assert.equal(isSummaryEntryStale({ sourceFingerprint: print }, texts), false, "no messages: never stale");
  assert.equal(
    isSummaryEntryStale({ sourceFingerprint: STALE_SUMMARY_SOURCE_FINGERPRINT, messageIds: ["a"] }, texts),
    true,
  );

  const base = { id: "e1", content: "Shared.", title: "T" };
  assert.deepEqual(
    [
      normalizeChatSummaryEntry({ ...base, sourceFingerprint: ` ${print} `, editedByHand: true }),
      normalizeChatSummaryEntry({ ...base, sourceFingerprint: 7, editedByHand: "yes" }),
    ].map((saved) => [saved?.sourceFingerprint, saved?.editedByHand]),
    [
      [print, true],
      [undefined, undefined],
    ],
    "the normalizer keeps both fields, and only real values",
  );

  const read = { title: "T", content: "Text.", privateNotes: [{ characterIds: ["a"], text: "Note." }] };
  assert.equal(summaryEntryTextChanged(read, { ...read }), false);
  assert.equal(summaryEntryTextChanged(read, { ...read, timeframe: "" }), false, "an empty timeframe is none");
  assert.equal(summaryEntryTextChanged(read, { ...read, title: "U" }), true);
  assert.equal(summaryEntryTextChanged(read, { ...read, timeframe: "Day 2" }), true);
  assert.equal(summaryEntryTextChanged(read, { ...read, content: "Other." }), true);
  assert.equal(summaryEntryTextChanged(read, { ...read, privateNotes: [] }), true);
}

// --- Routes: what each writer stores --------------------------------------------------------------------------------
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });

let reply = "";
/** Runs while the model "thinks", before it replies. */
let beforeReply: (() => Promise<void>) | null = null;
/** The last prompt the model was sent, as one text. */
let lastPrompt = "";
const provider = await startFakeProvider((_request, response, body) => {
  lastPrompt = (JSON.parse(body) as { messages: Array<{ content: string }> }).messages
    .map((message) => message.content)
    .join("\n");
  void Promise.resolve(beforeReply?.()).then(() => {
    response.setHeader("content-type", "application/json");
    response.end(
      JSON.stringify({ choices: [{ message: { role: "assistant", content: reply }, finish_reason: "stop" }] }),
    );
  });
});

try {
  const connection = await createConnectionsStorage(db).create({
    name: "Summary fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: `${provider.origin}/v1`,
    maxContext: 32768,
  });
  assert(connection);
  const ayla = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Ayla" }));
  assert(ayla);
  const chat = await chats.create({
    name: "Stale summaries",
    mode: "roleplay",
    characterIds: [ayla.id],
    connectionId: connection.id,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, { automaticSummaryEnabled: false, hideSummarisedMessages: true });
  const ids: string[] = [];
  for (let turn = 1; turn <= 12; turn++) {
    const message = await chats.createMessage({
      chatId: chat.id,
      role: turn % 2 ? "user" : "assistant",
      characterId: turn % 2 ? null : ayla.id,
      content: `Turn ${turn}.`,
    });
    assert(message);
    ids.push(message.id);
  }
  const entries = async () => (await chats.getSummaryEntries(chat.id)) as StoredEntry[];
  const entry = async (id: string) => (await entries()).find((candidate) => candidate.id === id);
  const stale = async (saved: StoredEntry | undefined) => {
    assert(saved);
    return isSummaryEntryStale(saved, summarySourceTexts(await chats.listMessages(chat.id)));
  };
  const summarize = async (rangeStartIndex: number, rangeEndIndex: number) => {
    const response = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/generate-summary`,
      payload: { rangeStartIndex, rangeEndIndex },
    });
    assert.equal(response.statusCode, 200, response.body);
    return (response.json() as { entry: StoredEntry }).entry;
  };
  const patch = (body: Record<string, unknown>) =>
    app.inject({ method: "PATCH", url: `/api/chats/${chat.id}/summary-entries`, payload: body });

  // Generate stamps the messages it summarized; hiding them afterwards leaves the entry current.
  reply = JSON.stringify({ summary: "One to four.", title: "Opening" });
  const first = await summarize(1, 4);
  assert.match(first.sourceFingerprint ?? "", /^v1:/u);
  assert.equal(first.editedByHand, undefined, "a generated summary is not a hand edit");
  assert.equal(await stale(await entry(first.id)), false, "hiding the summarized messages is not a change");

  // An edit while the model writes shows at once: the fingerprint is of what the model read.
  reply = JSON.stringify({ summary: "Five to six.", title: "Middle" });
  beforeReply = async () => {
    await chats.updateMessageContent(ids[4]!, "Turn 5, rewritten.");
  };
  const raced = await summarize(5, 6);
  beforeReply = null;
  assert.equal(await stale(await entry(raced.id)), true);

  // An edit after the summary makes it stale, and so does deleting one of its messages.
  assert.equal(await stale(await entry(first.id)), false);
  await chats.updateMessageContent(ids[1]!, "Turn 2, rewritten.");
  assert.equal(await stale(await entry(first.id)), true, "an edited message");

  // A summary written by hand for a range is stamped and marked as a hand edit; the client's values are ignored.
  const handWritten = await patch({
    operation: "replace",
    entry: {
      id: "by-hand",
      kind: "rolling",
      origin: "manual",
      sourceMode: "range",
      title: "By hand",
      content: "Seven to eight, by hand.",
      enabled: true,
      rangeStartIndex: 7,
      rangeEndIndex: 8,
      sourceFingerprint: "v1:forged",
      editedByHand: false,
    },
  });
  assert.equal(handWritten.statusCode, 200, handWritten.body);
  const byHand = await entry("by-hand");
  assert.deepEqual(byHand?.messageIds, ids.slice(6, 8));
  assert.equal(byHand?.editedByHand, true);
  assert.equal(byHand?.sourceFingerprint, fingerprintSummaryMessages((await chats.listMessages(chat.id)).slice(6, 8)));

  // Editing an entry marks it only when what a person reads changed; the fingerprint stays the server's.
  const untouched = await patch({
    operation: "replace",
    entry: { id: first.id, title: first.title, content: first.content, sourceFingerprint: "v1:forged" },
  });
  assert.equal(untouched.statusCode, 200, untouched.body);
  assert.deepEqual(
    [(await entry(first.id))?.editedByHand, (await entry(first.id))?.sourceFingerprint],
    [undefined, first.sourceFingerprint],
    "saving unchanged text is no hand edit, and a client fingerprint is ignored",
  );
  const edited = await patch({
    operation: "replace",
    entry: { id: first.id, title: first.title, content: "One to four, fixed by hand." },
  });
  assert.equal(edited.statusCode, 200, edited.body);
  assert.equal((await entry(first.id))?.editedByHand, true);
  const clientCleared = await patch({
    operation: "replace",
    entry: { id: first.id, title: first.title, content: "One to four, fixed by hand.", editedByHand: false },
  });
  assert.equal(clientCleared.statusCode, 200, clientCleared.body);
  assert.equal((await entry(first.id))?.editedByHand, true, "only Re-summarize clears the mark");

  // An approved proposal stores the fingerprint taken when it was written, and an edited proposal is a hand edit.
  const proposalPrint = `v1:${"a".repeat(64)}`;
  const approve = (text: string, proposedText: string, sourceFingerprint = proposalPrint) =>
    app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/agent-write-approval/commit`,
      payload: {
        kind: "summary_update",
        text,
        payload: {
          messageIds: ids.slice(8, 10),
          messageCount: 2,
          sourceFingerprint,
          proposedText,
          rangeStartIndex: 9,
          rangeEndIndex: 10,
        },
      },
    });
  const accepted = await approve("Nine to ten.", "Nine to ten.");
  assert.equal(accepted.statusCode, 200, accepted.body);
  const acceptedEntry = (accepted.json() as { entry: StoredEntry }).entry;
  assert.deepEqual([acceptedEntry.sourceFingerprint, acceptedEntry.editedByHand], [proposalPrint, undefined]);
  const forged = await approve("Nine to ten, again.", "Nine to ten, again.", "stale");
  assert.equal(forged.statusCode, 200, forged.body);
  assert.equal(
    (forged.json() as { entry: StoredEntry }).entry.sourceFingerprint,
    undefined,
    "only a well-formed fingerprint is stored",
  );
  const changed = await approve("Nine to ten, my words.", "Nine to ten.");
  assert.equal(changed.statusCode, 200, changed.body);
  assert.equal((changed.json() as { entry: StoredEntry }).entry.editedByHand, true);

  // Combine: current summaries give a current combined one; one that was already stale keeps it stale.
  reply = JSON.stringify({ summary: "Eleven to twelve.", title: "End" });
  const last = await summarize(11, 12);
  reply = JSON.stringify({ summary: "Combined.", title: "Combined" });
  const combine = async (entryIds: string[]) => {
    const response = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/generate-summary`,
      payload: { summaryEntryIds: entryIds },
    });
    assert.equal(response.statusCode, 200, response.body);
    return (response.json() as { entry: StoredEntry }).entry;
  };
  const fresh = await combine(["by-hand", last.id]);
  assert.equal(await stale(fresh), false);
  assert.match(fresh.sourceFingerprint ?? "", /^v1:/u);
  assert.equal(fresh.editedByHand, true, "a hand-written source makes the combined entry a hand edit too");
  const fromStale = await combine([first.id, raced.id]);
  assert.equal(fromStale.sourceFingerprint, STALE_SUMMARY_SOURCE_FINGERPRINT);
  assert.equal(await stale(fromStale), true, "a combine does not make a stale summary current");

  // --- Routes: the panel's status check, Keep as is, Re-summarize --------------------------------------------------
  const staleIds = async (chatId: string) => {
    const response = await app.inject({ method: "GET", url: `/api/chats/${chatId}/summary-entries/stale` });
    assert.equal(response.statusCode, 200, response.body);
    return (response.json() as { staleEntryIds: string[] }).staleEntryIds;
  };
  const listed = await staleIds(chat.id);
  assert(listed.includes(fromStale.id) && !listed.includes(fresh.id), "the status check lists the stale entries");

  const story = await chats.create({
    name: "Re-summarize",
    mode: "roleplay",
    characterIds: [ayla.id],
    connectionId: connection.id,
  });
  assert(story);
  await chats.patchMetadata(story.id, {
    automaticSummaryEnabled: false,
    hideSummarisedMessages: true,
    summaryPreviousCount: 3,
  });
  const lines: string[] = [];
  for (let turn = 1; turn <= 8; turn++) {
    const message = await chats.createMessage({
      chatId: story.id,
      role: turn % 2 ? "user" : "assistant",
      characterId: turn % 2 ? null : ayla.id,
      content: `Line ${turn}.`,
    });
    assert(message);
    lines.push(message.id);
  }
  // Later turns, so the entries below are out of the recent messages that summaries leave visible.
  for (let turn = 9; turn <= 30; turn++) {
    const message = await chats.createMessage({
      chatId: story.id,
      role: "user",
      characterId: null,
      content: `Later ${turn}.`,
    });
    assert(message);
  }
  const storyEntries = async () => (await chats.getSummaryEntries(story.id)) as StoredEntry[];
  const storyEntry = async (id: string) => (await storyEntries()).find((candidate) => candidate.id === id);
  const summarizeStory = async (rangeStartIndex: number, rangeEndIndex: number, text: string) => {
    reply = JSON.stringify({ summary: text, title: text });
    const response = await app.inject({
      method: "POST",
      url: `/api/chats/${story.id}/generate-summary`,
      payload: { rangeStartIndex, rangeEndIndex },
    });
    assert.equal(response.statusCode, 200, response.body);
    return (response.json() as { entry: StoredEntry }).entry;
  };
  const storyPatch = (body: Record<string, unknown>) =>
    app.inject({ method: "PATCH", url: `/api/chats/${story.id}/summary-entries`, payload: body });
  const resummarize = (entryId: string, handEditConfirmed = false) =>
    app.inject({
      method: "POST",
      url: `/api/chats/${story.id}/summary-entries/${entryId}/resummarize`,
      payload: { handEditConfirmed },
    });

  const opening = await summarizeStory(1, 4, "Opening text.");
  const middle = await summarizeStory(5, 6, "Middle text.");
  const ending = await summarizeStory(7, 8, "Ending text.");
  assert.deepEqual(await staleIds(story.id), [], "hidden by their own summaries, nothing changed");

  // Entries from before fingerprints get one on the first check: tracking starts there, so an edit made before it
  // doesn't show, and one made after it does.
  await chats.patchMetadata(
    story.id,
    (meta) => ({
      summaryEntries: (meta.summaryEntries as StoredEntry[]).map(({ sourceFingerprint: _print, ...rest }) =>
        rest.id === ending.id ? rest : { ...rest, sourceFingerprint: _print },
      ),
    }),
    { withSummaryEntries: true },
  );
  assert.equal((await storyEntry(ending.id))?.sourceFingerprint, undefined);
  await chats.updateMessageContent(lines[6]!, "Line 7, before tracking.");
  assert.deepEqual(await staleIds(story.id), []);
  assert.match((await storyEntry(ending.id))?.sourceFingerprint ?? "", /^v1:/u, "stamped on the first check");
  assert.equal((await storyEntry(ending.id))?.editedByHand, true, "nobody knows how it was written: a hand edit");
  await chats.updateMessageContent(lines[6]!, "Line 7, after tracking.");
  assert.deepEqual(await staleIds(story.id), [ending.id]);

  // Keep as is: the entry takes the messages as they read now; its text and its date stay.
  const beforeKeep = await storyEntry(ending.id);
  const kept = await storyPatch({ operation: "keep", entryId: ending.id });
  assert.equal(kept.statusCode, 200, kept.body);
  const afterKeep = await storyEntry(ending.id);
  assert.deepEqual(await staleIds(story.id), []);
  assert.notEqual(afterKeep?.sourceFingerprint, beforeKeep?.sourceFingerprint);
  assert.deepEqual(
    { ...afterKeep, sourceFingerprint: undefined },
    { ...beforeKeep, sourceFingerprint: undefined },
    "Keep changes only the fingerprint",
  );
  assert.equal((await storyPatch({ operation: "keep", entryId: "missing" })).statusCode, 200, "a gone entry: no-op");
  const legacyRedo = await resummarize(ending.id);
  assert.deepEqual(
    [legacyRedo.statusCode, (legacyRedo.json() as { code?: string }).code],
    [409, "confirm"],
    "an entry from before tracking: Re-summarize asks first",
  );
  // One no check has stamped yet is the same: Re-summarize asks before the check, and Keep marks it like the check.
  const forgetTracking = (entryId: string) =>
    chats.patchMetadata(
      story.id,
      (meta) => ({
        summaryEntries: (meta.summaryEntries as StoredEntry[]).map((candidate) => {
          if (candidate.id !== entryId) return candidate;
          const { sourceFingerprint: _print, editedByHand: _hand, ...unchecked } = candidate;
          return unchecked;
        }),
      }),
      { withSummaryEntries: true },
    );
  await forgetTracking(ending.id);
  const uncheckedRedo = await resummarize(ending.id);
  assert.deepEqual(
    [uncheckedRedo.statusCode, (uncheckedRedo.json() as { code?: string }).code],
    [409, "confirm"],
    "never checked: Re-summarize asks first",
  );
  assert.equal((await storyPatch({ operation: "keep", entryId: ending.id })).statusCode, 200);
  assert.deepEqual(await storyEntry(ending.id), afterKeep, "Keep on a never-checked entry marks it as the check does");
  // Rewritten after the user said yes, with a reply that leaves the title out: the old title stays, so does the mark.
  await forgetTracking(ending.id);
  reply = JSON.stringify({ summary: "Ending, written again." });
  const uncheckedConfirmed = await resummarize(ending.id, true);
  assert.equal(uncheckedConfirmed.statusCode, 200, uncheckedConfirmed.body);
  const rewrittenEnding = await storyEntry(ending.id);
  assert.deepEqual(
    [rewrittenEnding?.content, rewrittenEnding?.title, rewrittenEnding?.editedByHand],
    ["Ending, written again.", ending.title, true],
    "a title kept from an unchecked entry may be a hand edit",
  );

  // Re-summarize writes the entry again from its own messages, hidden ones included, in its place.
  await chats.updateMessageContent(lines[5]!, "Line 6, rewritten.");
  assert.deepEqual(await staleIds(story.id), [middle.id]);
  assert.equal((await storyPatch({ operation: "toggle", entryId: middle.id, enabled: false })).statusCode, 200);
  const handEdited = await storyPatch({
    operation: "replace",
    entry: { id: middle.id, title: middle.title, content: "Middle, fixed by hand." },
  });
  assert.equal(handEdited.statusCode, 200, handEdited.body);
  const beforeRedo = await storyEntry(middle.id);
  assert.equal(beforeRedo?.editedByHand, true);
  assert.deepEqual(beforeRedo?.hiddenMessageIds, lines.slice(4, 6));
  reply = JSON.stringify({ summary: "Middle, written again.", title: "Middle again" });
  const promptBeforeAsking = lastPrompt;
  const unconfirmed = await resummarize(middle.id);
  assert.deepEqual([unconfirmed.statusCode, (unconfirmed.json() as { code?: string }).code], [409, "confirm"]);
  assert.equal(lastPrompt, promptBeforeAsking, "it asks before the model runs");
  assert.equal((await storyEntry(middle.id))?.content, "Middle, fixed by hand.");
  const redone = await resummarize(middle.id, true);
  assert.equal(redone.statusCode, 200, redone.body);
  assert.match(lastPrompt, /Line 6, rewritten\./u, "the hidden, edited message is in the prompt");
  assert.match(lastPrompt, /Opening text\./u, "earlier summaries are in the prompt");
  assert.doesNotMatch(lastPrompt, /Middle, fixed by hand\./u, "the entry itself is not one of them");
  const order = (await storyEntries()).map((candidate) => candidate.id);
  assert.deepEqual(order, [opening.id, middle.id, ending.id], "same id, same place");
  const afterRedo = await storyEntry(middle.id);
  assert.equal(afterRedo?.content, "Middle, written again.");
  assert.equal(afterRedo?.title, "Middle again");
  assert.equal(afterRedo?.enabled, false, "still off");
  assert.deepEqual(afterRedo?.hiddenMessageIds, beforeRedo?.hiddenMessageIds, "its hidden messages stay");
  assert.equal(afterRedo?.editedByHand, undefined, "no longer a hand edit");
  assert.deepEqual(await staleIds(story.id), []);
  const redoneChat = redone.json() as { metadata?: unknown };
  assert(redoneChat.metadata !== undefined, "answers with the chat");

  // An edit to the entry while the model writes wins: the new text is not saved over it.
  reply = JSON.stringify({ summary: "Lost.", title: "Lost" });
  beforeReply = async () => {
    const response = await storyPatch({
      operation: "replace",
      entry: { id: opening.id, title: opening.title, content: "Opening, edited meanwhile." },
    });
    assert.equal(response.statusCode, 200, response.body);
    chatDateBeforeRefusal = (await chats.getById(story.id))?.updatedAt;
  };
  let chatDateBeforeRefusal: string | undefined;
  const raceRedo = await resummarize(opening.id);
  beforeReply = null;
  assert.equal(raceRedo.statusCode, 409, raceRedo.body);
  assert.equal((raceRedo.json() as { code?: string }).code, "changed");
  assert.equal((await storyEntry(opening.id))?.content, "Opening, edited meanwhile.");
  assert.equal(
    (await chats.getById(story.id))?.updatedAt,
    chatDateBeforeRefusal,
    "a refused Re-summarize writes nothing, so the chat keeps its place among recent chats",
  );

  // Private notes: with the setting off the stored notes stay; with it on the new ones replace them.
  const notes = [{ characterIds: [ayla.id], text: "Ayla kept the map." }];
  const withNotes = await storyPatch({
    operation: "replace",
    entry: { id: opening.id, title: opening.title, content: "Opening, edited meanwhile.", privateNotes: notes },
  });
  assert.equal(withNotes.statusCode, 200, withNotes.body);
  reply = JSON.stringify({ summary: "Opening again.", title: "Opening" });
  assert.equal((await resummarize(opening.id, true)).statusCode, 200);
  assert.deepEqual((await storyEntry(opening.id))?.privateNotes, notes, "notes off: kept");
  assert.equal((await storyEntry(opening.id))?.editedByHand, true, "kept notes keep the hand-edit mark");
  await chats.patchMetadata(story.id, { summaryPrivateNotes: true });
  reply = JSON.stringify({
    summary: "Opening, third time.",
    title: "Opening",
    private: [{ characters: ["Ayla"], text: "Ayla burned the map." }],
  });
  assert.equal((await resummarize(opening.id, true)).statusCode, 200);
  assert.deepEqual(
    (await storyEntry(opening.id))?.privateNotes,
    [{ characterIds: [ayla.id], text: "Ayla burned the map." }],
    "notes on: the new notes replace the old",
  );
  assert.equal((await storyEntry(opening.id))?.editedByHand, undefined, "nothing by hand is left");
  await chats.patchMetadata(story.id, { summaryPrivateNotes: false });

  // Advanced Memory turned on while the model writes: the entry is left as it is.
  const beforeMemory = JSON.stringify(await storyEntry(opening.id));
  reply = JSON.stringify({ summary: "Lost to Advanced Memory.", title: "Lost" });
  beforeReply = async () => {
    await chats.patchMetadata(story.id, { advancedMemory: { enabled: true } });
  };
  const memoryRace = await resummarize(opening.id);
  beforeReply = null;
  assert.deepEqual([memoryRace.statusCode, (memoryRace.json() as { code?: string }).code], [409, "unsupported"]);
  assert.equal(JSON.stringify(await storyEntry(opening.id)), beforeMemory);
  await chats.patchMetadata(story.id, { advancedMemory: { enabled: false } });

  // A deleted message makes the entry stale; Re-summarize then covers the messages that are left.
  await chats.removeMessage(lines[0]!);
  assert.deepEqual(await staleIds(story.id), [opening.id]);
  reply = JSON.stringify({ summary: "Opening, without line 1.", title: "Opening" });
  assert.equal((await resummarize(opening.id)).statusCode, 200);
  const trimmed = await storyEntry(opening.id);
  assert.deepEqual(trimmed?.messageIds, lines.slice(1, 4));
  assert.deepEqual(trimmed?.hiddenMessageIds, lines.slice(1, 4));
  assert.deepEqual(await staleIds(story.id), []);

  // A message hidden by hand stays out of the rewrite, as Generate leaves it out, and the entry stops covering it.
  const hiddenByHand = await app.inject({
    method: "PATCH",
    url: `/api/chats/${story.id}/messages/${lines[1]}/extra`,
    payload: { hiddenFromAI: true },
  });
  assert.equal(hiddenByHand.statusCode, 200, hiddenByHand.body);
  assert.deepEqual((await storyEntry(opening.id))?.hiddenMessageIds, lines.slice(2, 4), "the summary let go of it");
  reply = JSON.stringify({ summary: "Opening, lines 3 and 4.", title: "Opening" });
  assert.equal((await resummarize(opening.id)).statusCode, 200);
  assert.doesNotMatch(lastPrompt, /Line 2\./u, "the hand-hidden message is not in the prompt");
  assert.match(lastPrompt, /Line 3\./u);
  assert.deepEqual((await storyEntry(opening.id))?.messageIds, lines.slice(2, 4));

  // A rewrite that keeps a hand-written title (the reply had none) keeps the mark, so the next one still asks.
  const retitled = await storyPatch({
    operation: "replace",
    // No notes, so only the kept title can hold the mark.
    entry: { id: opening.id, title: "Opening, my title", content: "Opening, by hand.", privateNotes: [] },
  });
  assert.equal(retitled.statusCode, 200, retitled.body);
  reply = JSON.stringify({ summary: "Opening, no title in the reply." });
  assert.equal((await resummarize(opening.id, true)).statusCode, 200);
  const keptTitle = await storyEntry(opening.id);
  assert.deepEqual([keptTitle?.title, keptTitle?.editedByHand], ["Opening, my title", true]);

  // Accepted limit: an entry from before hiddenMessageIds with only hidden messages is refused.
  // A message hidden by hand is never sent to the model.
  await chats.patchMetadata(
    story.id,
    (meta) => ({
      summaryEntries: (meta.summaryEntries as StoredEntry[]).map((candidate) => {
        if (candidate.id !== opening.id) return candidate;
        const { hiddenMessageIds: _hidden, ...legacy } = candidate as StoredEntry & { hiddenMessageIds?: string[] };
        return legacy;
      }),
    }),
    { withSummaryEntries: true },
  );
  reply = JSON.stringify({ summary: "Opening, legacy.", title: "Opening" });
  const beforeLegacyHidden = JSON.stringify(await storyEntry(opening.id));
  const legacyHidden = await resummarize(opening.id, true);
  assert.equal(legacyHidden.statusCode, 400, legacyHidden.body);
  assert.equal((legacyHidden.json() as { code?: string }).code, "noMessages");
  assert.equal(JSON.stringify(await storyEntry(opening.id)), beforeLegacyHidden);

  // Refused: an entry none of whose messages are left, an entry over 500 messages, a missing entry.
  await chats.patchMetadata(
    story.id,
    (meta) => ({
      summaryEntries: [
        ...(meta.summaryEntries as StoredEntry[]),
        { id: "orphan", kind: "rolling", title: "Orphan", content: "Gone.", enabled: true, messageIds: ["gone"] },
        {
          id: "huge",
          kind: "rolling",
          title: "Huge",
          content: "Huge.",
          enabled: true,
          messageIds: Array.from({ length: 501 }, (_, index) => `m${index}`),
        },
      ],
    }),
    { withSummaryEntries: true },
  );
  const orphan = await resummarize("orphan");
  assert.deepEqual([orphan.statusCode, (orphan.json() as { code?: string }).code], [400, "noMessages"]);
  assert.equal((await resummarize("missing")).statusCode, 404);
  const bulk = await Promise.all(
    Array.from({ length: 501 }, (_, index) =>
      chats.createMessage({ chatId: story.id, role: "user", characterId: null, content: `Bulk ${index}.` }),
    ),
  );
  await chats.patchMetadata(
    story.id,
    (meta) => ({
      summaryEntries: (meta.summaryEntries as StoredEntry[]).map((candidate) =>
        candidate.id === "huge" ? { ...candidate, messageIds: bulk.map((message) => message!.id) } : candidate,
      ),
    }),
    { withSummaryEntries: true },
  );
  const huge = await resummarize("huge");
  assert.deepEqual([huge.statusCode, (huge.json() as { code?: string }).code], [400, "tooLarge"]);

  // Advanced Memory owns its summaries: nothing is listed, stamped, kept or written again there.
  const memoryChat = await chats.create({
    name: "Advanced Memory",
    mode: "roleplay",
    characterIds: [ayla.id],
    connectionId: connection.id,
  });
  assert(memoryChat);
  const memoryMessage = await chats.createMessage({
    chatId: memoryChat.id,
    role: "user",
    characterId: null,
    content: "Remembered.",
  });
  assert(memoryMessage);
  await chats.patchMetadata(
    memoryChat.id,
    () => ({
      advancedMemory: { enabled: true },
      summaryEntries: [
        {
          id: "amr",
          kind: "rolling",
          title: "AMR",
          content: "Kept by AMR.",
          enabled: true,
          messageIds: [memoryMessage.id],
        },
      ],
    }),
    { withSummaryEntries: true },
  );
  const memoryBefore = JSON.stringify(await chats.getSummaryEntries(memoryChat.id));
  const memoryStale = await app.inject({ method: "GET", url: `/api/chats/${memoryChat.id}/summary-entries/stale` });
  assert.deepEqual(memoryStale.json(), { staleEntryIds: [] });
  const memoryKeep = await app.inject({
    method: "PATCH",
    url: `/api/chats/${memoryChat.id}/summary-entries`,
    payload: { operation: "keep", entryId: "amr" },
  });
  assert.equal(memoryKeep.statusCode, 409, memoryKeep.body);
  const memoryRedo = await app.inject({
    method: "POST",
    url: `/api/chats/${memoryChat.id}/summary-entries/amr/resummarize`,
    payload: {},
  });
  assert.equal(memoryRedo.statusCode, 409, memoryRedo.body);
  assert.equal(JSON.stringify(await chats.getSummaryEntries(memoryChat.id)), memoryBefore, "AMR entries untouched");
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
