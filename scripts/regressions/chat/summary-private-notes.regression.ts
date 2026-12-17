// Chat Summary private notes (#10960): facts only some characters know, returned by the summary model as data next
// to the shared summary, stored on the entry with the chat's character ids, and carried unchanged through a combine.
// Off by default: with the toggle off, requests and saved entries are what they were.
import assert from "node:assert/strict";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("summary-private-notes");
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
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const shared = await import("../../../packages/shared/src/index.js");
const {
  CHAT_SUMMARY_PROMPT_SETTINGS_KEY,
  DEFAULT_LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT,
  LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID,
  characterDataSchema,
  compileChatSummaryEntries,
  normalizeChatSummaryEntry,
  normalizeChatSummaryPromptSettings,
  resolveChatSummaryPrivateNotesPrompt,
  createLorebookSchema,
  createLorebookEntrySchema,
  resolveEffectiveChatSummaryPrivateNotes,
  DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT,
} = shared;
const notesModule = await import("../../../packages/server/src/services/generation/summary-private-notes.js");
const {
  CHAT_SUMMARY_PRIVATE_NOTES_FORMAT,
  mapPrivateNotesToCharacters,
  summaryEmbeddingText,
  withPrivateNotesInstruction,
} = notesModule;
const { formatSummaryEntryForPrompt, parseChatSummaryResult } =
  await import("../../../packages/server/src/services/generation/roleplay-summary-runtime.js");

// --- Stored shape -------------------------------------------------------------------------------------------------
{
  const base = { id: "e1", kind: "rolling", origin: "manual", title: "T", enabled: true, tokenEstimate: 1 };
  const entry = normalizeChatSummaryEntry({
    ...base,
    content: "Shared.",
    privateNotes: [
      { characterIds: [" a ", "a", "b"], text: "  Ayla hid the key.  ", source: "  Messages #1–#4\n — Vault " },
      { characterIds: ["b", "a"], text: "Ayla hid the key." },
      { characterIds: [], text: "Nobody knows this." },
      { characterIds: ["a"], text: "   " },
      "junk",
    ],
  });
  assert(entry);
  assert.deepEqual(
    entry.privateNotes,
    [{ characterIds: ["a", "b"], text: "Ayla hid the key.", source: "Messages #1–#4 — Vault" }],
    "notes are trimmed, ids made unique, and notes without text or characters (or repeats) dropped",
  );
  const notesOnly = normalizeChatSummaryEntry({
    ...base,
    content: "",
    privateNotes: [{ characterIds: ["a"], text: "Only Ayla saw it." }],
  });
  assert(notesOnly, "an entry may be private notes alone");
  assert.equal(
    normalizeChatSummaryEntry({ ...base, content: " ", privateNotes: [] }),
    null,
    "an empty entry is dropped",
  );
  assert.equal(
    normalizeChatSummaryEntry({ ...base, content: "Shared." })?.privateNotes,
    undefined,
    "an entry without notes has no privateNotes field",
  );
  // The compiled string (agents, Advanced Memory, the plain prompt path) never carries a note.
  assert.equal(compileChatSummaryEntries([entry, notesOnly]), "Shared.");
}

// --- Toggle -------------------------------------------------------------------------------------------------------
assert.equal(normalizeChatSummaryPromptSettings(null).privateNotes, false, "off by default");
assert.equal(resolveEffectiveChatSummaryPrivateNotes({}, undefined), false);
assert.equal(resolveEffectiveChatSummaryPrivateNotes({}, JSON.stringify({ privateNotes: true })), true);
assert.equal(
  resolveEffectiveChatSummaryPrivateNotes({ summaryPrivateNotes: false }, JSON.stringify({ privateNotes: true })),
  false,
);
assert.equal(
  resolveEffectiveChatSummaryPrivateNotes({ summaryPrivateNotes: null }, JSON.stringify({ privateNotes: true })),
  true,
);
assert.equal(resolveEffectiveChatSummaryPrivateNotes({ summaryPrivateNotes: true }, undefined), true);

// --- Instruction, parsing, names → ids ----------------------------------------------------------------------------
assert.equal(withPrivateNotesInstruction("Prompt", "Prompt", false), "Prompt", "off: the prompt is unchanged");
assert.equal(
  withPrivateNotesInstruction("Prompt", "Prompt", true),
  `Prompt\n\n${DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT}\n\n${CHAT_SUMMARY_PRIVATE_NOTES_FORMAT}`,
);
assert.equal(
  withPrivateNotesInstruction("Prompt", "Prompt", true, "  Write recollections.  "),
  `Prompt\n\nWrite recollections.\n\n${CHAT_SUMMARY_PRIVATE_NOTES_FORMAT}`,
  "a custom private-notes prompt replaces the built-in one, and the reply format still follows",
);
assert.equal(resolveChatSummaryPrivateNotesPrompt(undefined), DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT);
assert.equal(
  resolveChatSummaryPrivateNotesPrompt({ privateNotesPrompt: "   " }),
  DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT,
);
assert.equal(resolveChatSummaryPrivateNotesPrompt({ privateNotesPrompt: " Mine. " }), "Mine.");
assert.equal(
  normalizeChatSummaryPromptSettings({ privateNotesPrompt: DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT })
    .privateNotesPrompt,
  "",
  "saving the built-in text stores nothing, so the default can change with the app",
);
assert.equal(
  withPrivateNotesInstruction("LTM", DEFAULT_LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT, true),
  "LTM",
  "the Long-term memory import prompt never gets the extra field",
);
{
  const parsed = parseChatSummaryResult(
    '```json\n{"summary":"They met.","private":[{"characters":["ayla"," Bram "],"text":"Ayla gave Bram the map."},{"characters":"Bram","text":"Bram kept a copy."},{"characters":[],"text":"x"}]}\n```',
  );
  assert.deepEqual(parsed.privateNotes, [
    { characters: ["ayla", "Bram"], text: "Ayla gave Bram the map." },
    { characters: ["Bram"], text: "Bram kept a copy." },
  ]);
  assert.deepEqual(parseChatSummaryResult('{"summary":"Plain."}').privateNotes, []);
  const names = new Map([
    ["id-ayla", "Ayla"],
    ["id-bram", "Bram"],
    ["id-bram-2", "bram"],
  ]);
  assert.deepEqual(
    mapPrivateNotesToCharacters(
      [
        { characters: ["AYLA", "Stranger"], text: "Ayla knows." },
        { characters: ["Bram"], text: "Both Brams match the name." },
        { characters: ["Stranger", "Mari"], text: "Nobody here knows this." },
      ],
      names,
    ),
    [
      { characterIds: ["id-ayla"], text: "Ayla knows." },
      { characterIds: ["id-bram", "id-bram-2"], text: "Both Brams match the name." },
    ],
    "names match case-insensitively; unknown names are dropped, and a note left without a character is dropped",
  );
}

// --- The summary model sees earlier notes; Combine does not --------------------------------------------------------
{
  const entry = normalizeChatSummaryEntry({
    id: "p",
    kind: "rolling",
    origin: "manual",
    title: "Vault",
    content: "They opened the vault.",
    enabled: true,
    tokenEstimate: 1,
    privateNotes: [{ characterIds: ["id-ayla"], text: "Ayla pocketed a ring." }],
  });
  assert(entry);
  const names = new Map([["id-ayla", "Ayla"]]);
  assert.equal(
    formatSummaryEntryForPrompt(entry, undefined, names),
    "Vault:\nThey opened the vault.\n\nPrivate notes:\n- Known only to Ayla: Ayla pocketed a ring.",
  );
  assert.equal(formatSummaryEntryForPrompt(entry), "Vault:\nThey opened the vault.", "without names: shared text only");
}

// --- Embedded text: shared text only ------------------------------------------------------------------------------
assert.equal(summaryEmbeddingText({ content: "Plain summary." }), "Plain summary.");
assert.equal(
  summaryEmbeddingText({
    content:
      'They met at the inn.\n\n{{#if char == "Ayla"}}Ayla saw the knife.{{else}}Nobody noticed.{{/if}}\n\nThey left at dawn.',
  }),
  "They met at the inn.\n\nThey left at dawn.",
  "handwritten character conditions leave the embedded text, every branch of them",
);
assert.equal(
  summaryEmbeddingText({ content: '{{#if char == "Ayla"}}Only Ayla.{{/if}}' }),
  "",
  "an all-private macro summary embeds nothing",
);
assert.equal(
  summaryEmbeddingText({
    content: 'Open. {{#if char == "Ayla"}}SECRET{{else if user == "Mari"}}Shared{{else}}Others{{/if}}',
  }),
  'Open. {{#if char == "Ayla"}}{{else if user == "Mari"}}Shared{{else}}{{/if}}',
  "a chain mixing character and other conditions keeps only the other branches' text",
);
assert.equal(
  summaryEmbeddingText({ content: '{{#if user == "Mari"}}Hi.{{else}}Bye.{{/if}}' }),
  '{{#if user == "Mari"}}Hi.{{else}}Bye.{{/if}}',
  "a chain without character conditions stays whole",
);
for (const operand of ["char", "speaker", "character"]) {
  assert.equal(
    summaryEmbeddingText({
      content: `Open.\n\n{{#if user == "Mari"}}Shared. {{#if ${operand} == "Ayla"}}SECRET{{/if}}{{/if}}`,
    }),
    'Open.\n\n{{#if user == "Mari"}}Shared. {{/if}}',
    `a ${operand} condition inside another condition leaves the embedded text; the text around it stays`,
  );
}

// --- Routes: a range summary with the toggle off and on, then a combine -------------------------------------------
const db = await getDB();
const chats = createChatsStorage(db);
const characters = createCharactersStorage(db);
const appSettings = createAppSettingsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });

const seen: Array<{ system: string; user: string }> = [];
let reply = "";
/** Runs while the model "thinks", before it replies. */
let beforeReply: (() => Promise<void>) | null = null;
const provider = await startFakeProvider((_request, response, body) => {
  const parsed = JSON.parse(body) as { messages: Array<{ role: string; content: string }> };
  seen.push({
    system: String(parsed.messages.find((message) => message.role === "system")?.content ?? ""),
    user: String(parsed.messages.at(-1)?.content ?? ""),
  });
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
  const ayla = await characters.create(characterDataSchema.parse({ name: "Ayla", description: "A courier." }));
  const bram = await characters.create(characterDataSchema.parse({ name: "Bram", description: "A guard." }));
  assert(ayla && bram);
  const chat = await chats.create({
    name: "Private notes",
    mode: "roleplay",
    characterIds: [ayla.id, bram.id],
    connectionId: connection.id,
  });
  assert(chat);
  // Bram left the scene; a note about him still maps (all chat characters count, disabled ones too).
  await chats.patchMetadata(chat.id, { automaticSummaryEnabled: false, inactiveCharacterIds: [bram.id] });
  for (let turn = 1; turn <= 8; turn++) {
    const message = await chats.createMessage({
      chatId: chat.id,
      role: turn % 2 ? "user" : "assistant",
      characterId: turn % 2 ? null : ayla.id,
      content: `Turn ${turn}.`,
    });
    assert(message);
  }
  const summarize = async (rangeStartIndex: number, rangeEndIndex: number) => {
    const response = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/generate-summary`,
      payload: { rangeStartIndex, rangeEndIndex },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json() as { entry: { id: string; content: string; privateNotes?: unknown } };
  };
  const modelReply = (summary: string) =>
    JSON.stringify({
      summary,
      title: `Title ${summary}`,
      private: [{ characters: ["Ayla", "Bram", "Nobody"], text: `Secret of ${summary}` }],
    });

  // Off: the request is today's and a returned `private` list is ignored.
  reply = modelReply("One");
  const off = await summarize(1, 2);
  assert.doesNotMatch(seen.at(-1)!.system, /Private notes:/u, "off: no instruction");
  assert.equal(off.entry.privateNotes, undefined, "off: nothing is stored");

  // On (global default): the instruction is sent and notes are stored with character ids.
  await appSettings.set(CHAT_SUMMARY_PROMPT_SETTINGS_KEY, JSON.stringify({ privateNotes: true }));
  reply = modelReply("Two");
  const on = await summarize(3, 4);
  assert.match(seen.at(-1)!.system, /Private notes: some events/u);
  assert.match(
    seen.at(-1)!.user,
    /Messages #1–#2[^\n]*:\nOne\n/u,
    "previous summaries reach the summary model as before",
  );
  assert.deepEqual(on.entry.privateNotes, [{ characterIds: [ayla.id, bram.id], text: "Secret of Two" }]);

  // The next request shows the stored note to the summary model, naming who knows it.
  reply = JSON.stringify({ summary: "", private: [{ characters: ["Ayla"], text: "Only Ayla went down." }] });
  const notesOnly = await summarize(5, 6);
  assert.match(seen.at(-1)!.user, /- Known only to Ayla, Bram: Secret of Two/u);
  assert.equal(notesOnly.entry.content, "", "a scene known only to some characters saves as notes alone");
  assert.deepEqual(notesOnly.entry.privateNotes, [{ characterIds: [ayla.id], text: "Only Ayla went down." }]);

  // The Long-term memory prompt gets no instruction, so earlier notes stay away from it too.
  await chats.patchMetadata(chat.id, { enableAgents: true, activeAgentIds: ["long-term-memory"] });
  reply = JSON.stringify({ summary: "Imported.", title: "Import" });
  const imported = await app.inject({
    method: "POST",
    url: `/api/chats/${chat.id}/generate-summary`,
    payload: { rangeStartIndex: 7, rangeEndIndex: 8, promptTemplateId: LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID },
  });
  assert.equal(imported.statusCode, 200, imported.body);
  assert.doesNotMatch(seen.at(-1)!.system, /Private notes:/u);
  assert.doesNotMatch(seen.at(-1)!.user, /Known only to|Secret of Two/u, "no earlier notes without the instruction");
  const importDeleted = await app.inject({
    method: "PATCH",
    url: `/api/chats/${chat.id}/summary-entries`,
    payload: { operation: "delete", entryId: imported.json().entry.id },
  });
  assert.equal(importDeleted.statusCode, 200, importDeleted.body);
  await chats.patchMetadata(chat.id, { enableAgents: false, activeAgentIds: [] });

  // A custom private-notes prompt (macros resolved) replaces the built-in one; the reply format still follows.
  // A lorebook macro only it uses still gets its data.
  const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
  const lorebooks = createLorebooksStorage(db);
  const book = await lorebooks.create(createLorebookSchema.parse({ name: "Notes book" }));
  assert(book);
  for (const name of ["One", "Two"]) {
    await lorebooks.createEntry(
      createLorebookEntrySchema.parse({ lorebookId: book.id, name, content: name, keys: [name] }),
    );
  }
  await appSettings.set(
    CHAT_SUMMARY_PROMPT_SETTINGS_KEY,
    JSON.stringify({
      privateNotes: true,
      privateNotesPrompt: `Recollections for {{user}}: one memory per knower. Book size {{lorebooksize::${book.id}}}.`,
    }),
  );
  reply = JSON.stringify({ summary: "Custom.", private: [{ characters: ["Ayla"], text: "I remember the stairs." }] });
  const custom = await summarize(7, 8);
  assert.match(
    seen.at(-1)!.system,
    /Recollections for (?!\{\{)\S+: one memory per knower\. Book size 2\.\n\nReturn private notes/u,
  );
  assert.doesNotMatch(seen.at(-1)!.system, /Private notes: some events/u);
  assert.deepEqual(custom.entry.privateNotes, [{ characterIds: [ayla.id], text: "I remember the stairs." }]);
  const customDeleted = await app.inject({
    method: "PATCH",
    url: `/api/chats/${chat.id}/summary-entries`,
    payload: { operation: "delete", entryId: custom.entry.id },
  });
  assert.equal(customDeleted.statusCode, 200, customDeleted.body);
  await appSettings.set(CHAT_SUMMARY_PROMPT_SETTINGS_KEY, JSON.stringify({ privateNotes: true }));

  // A chat with one character gets notes too, such as a recollection only that character keeps.
  const solo = await chats.create({
    name: "One character",
    mode: "roleplay",
    characterIds: [ayla.id],
    connectionId: connection.id,
  });
  assert(solo);
  await chats.patchMetadata(solo.id, { automaticSummaryEnabled: false });
  for (let turn = 1; turn <= 2; turn++) {
    const message = await chats.createMessage({
      chatId: solo.id,
      role: turn % 2 ? "user" : "assistant",
      characterId: turn % 2 ? null : ayla.id,
      content: `Solo ${turn}.`,
    });
    assert(message);
  }
  reply = JSON.stringify({
    summary: "They talked.",
    private: [{ characters: ["Ayla"], text: 'Ayla: "I never liked boats."' }],
  });
  const soloSummary = await app.inject({
    method: "POST",
    url: `/api/chats/${solo.id}/generate-summary`,
    payload: { rangeStartIndex: 1, rangeEndIndex: 2 },
  });
  assert.equal(soloSummary.statusCode, 200, soloSummary.body);
  assert.deepEqual(soloSummary.json().entry.privateNotes, [
    { characterIds: [ayla.id], text: 'Ayla: "I never liked boats."' },
  ]);

  // An empty summary with no usable note is still an error.
  reply = JSON.stringify({ summary: "", private: [{ characters: ["Stranger"], text: "x" }] });
  const empty = await app.inject({
    method: "POST",
    url: `/api/chats/${chat.id}/generate-summary`,
    payload: { rangeStartIndex: 7, rangeEndIndex: 8 },
  });
  assert.equal(empty.statusCode, 500, empty.body);

  // The per-chat override wins over the global default.
  // One previous summary: the latest with shared text, not the newer entry of notes alone.
  await chats.patchMetadata(chat.id, { summaryPrivateNotes: false, summaryPreviousCount: 1 });
  reply = modelReply("Three");
  const overridden = await summarize(7, 8);
  assert.equal(overridden.entry.privateNotes, undefined);
  assert.doesNotMatch(seen.at(-1)!.system, /Private notes: some events/u);
  assert.doesNotMatch(seen.at(-1)!.user, /Secret of Two|Known only to/u, "earlier notes stay out with the setting off");
  assert.match(seen.at(-1)!.user, /Messages #3–#4[^\n]*:\nTwo\n/u, "notes alone don't take the previous-summary slot");
  await chats.patchMetadata(chat.id, { summaryPreviousCount: null });

  // An empty reply can't stand in for shared text, even when the summaries carry notes: nothing changes.
  const beforeEmpty = await chats.getSummaryEntries(chat.id);
  reply = JSON.stringify({ summary: "", title: "Empty" });
  const emptied = await app.inject({
    method: "POST",
    url: `/api/chats/${chat.id}/generate-summary`,
    payload: { summaryEntryIds: [on.entry.id, notesOnly.entry.id] },
  });
  assert.equal(emptied.statusCode, 500, emptied.body);
  assert.deepEqual(await chats.getSummaryEntries(chat.id), beforeEmpty);

  // A fact moved out of the shared text while the model ran would come back as shared: the combine stops instead.
  reply = JSON.stringify({ summary: "Combined. Secret of Two.", title: "Combined" });
  const beforeRace = await chats.getSummaryEntries(chat.id);
  beforeReply = async () => {
    beforeReply = null;
    const moved = await app.inject({
      method: "PATCH",
      url: `/api/chats/${chat.id}/summary-entries`,
      payload: { operation: "replace", entry: { id: on.entry.id, content: "Two, minus a secret." } },
    });
    assert.equal(moved.statusCode, 200, moved.body);
  };
  const raced = await app.inject({
    method: "POST",
    url: `/api/chats/${chat.id}/generate-summary`,
    payload: { summaryEntryIds: [on.entry.id, notesOnly.entry.id] },
  });
  assert.ok(raced.statusCode >= 400, raced.body);
  const afterRace = await chats.getSummaryEntries(chat.id);
  assert.equal(afterRace.length, beforeRace.length, "no combined entry");
  assert.ok(afterRace.every((entry) => entry.enabled === beforeRace.find((b) => b.id === entry.id)?.enabled));
  const restored = await app.inject({
    method: "PATCH",
    url: `/api/chats/${chat.id}/summary-entries`,
    payload: { operation: "replace", entry: { id: on.entry.id, content: on.entry.content } },
  });
  assert.equal(restored.statusCode, 200, restored.body);

  // Switching a source off while the model runs stops the combine too, so its notes don't move into the result.
  beforeReply = async () => {
    beforeReply = null;
    const off = await app.inject({
      method: "PATCH",
      url: `/api/chats/${chat.id}/summary-entries`,
      payload: { operation: "toggle", entryId: notesOnly.entry.id, enabled: false },
    });
    assert.equal(off.statusCode, 200, off.body);
  };
  const switchedOff = await app.inject({
    method: "POST",
    url: `/api/chats/${chat.id}/generate-summary`,
    payload: { summaryEntryIds: [on.entry.id, notesOnly.entry.id] },
  });
  assert.ok(switchedOff.statusCode >= 400, switchedOff.body);
  assert.equal((await chats.getSummaryEntries(chat.id)).length, beforeRace.length, "no combined entry");
  const backOn = await app.inject({
    method: "PATCH",
    url: `/api/chats/${chat.id}/summary-entries`,
    payload: { operation: "toggle", entryId: notesOnly.entry.id, enabled: true },
  });
  assert.equal(backOn.statusCode, 200, backOn.body);

  // Combine shortens the shared text only: the model never sees the notes, a `private` list it returns is ignored,
  // and every note is carried over with a label of the summary it was written for.
  reply = JSON.stringify({
    summary: "Combined.",
    title: "Combined",
    private: [{ characters: ["Ayla"], text: "Invented." }],
  });
  const combined = await app.inject({
    method: "POST",
    url: `/api/chats/${chat.id}/generate-summary`,
    payload: { summaryEntryIds: [on.entry.id, notesOnly.entry.id] },
  });
  assert.equal(combined.statusCode, 200, combined.body);
  assert.doesNotMatch(seen.at(-1)!.user, /Secret of Two|Only Ayla went down/u, "combine input has no notes");
  assert.deepEqual(combined.json().entry.privateNotes, [
    { characterIds: [ayla.id, bram.id], text: "Secret of Two", source: "Messages #3–#4 — Title Two" },
    { characterIds: [ayla.id], text: "Only Ayla went down.", source: "Messages #5–#6" },
  ]);

  // Editing keeps notes unless the edit sends its own list; [] clears them.
  const patch = (entry: Record<string, unknown>) =>
    app.inject({
      method: "PATCH",
      url: `/api/chats/${chat.id}/summary-entries`,
      payload: { operation: "replace", entry },
    });
  const kept = await patch({ id: on.entry.id, title: "Renamed", content: "Two." });
  assert.equal(kept.statusCode, 200, kept.body);
  const afterKeep = (await chats.getSummaryEntries(chat.id)).find((entry) => entry.id === on.entry.id);
  assert.deepEqual(afterKeep?.privateNotes, [{ characterIds: [ayla.id, bram.id], text: "Secret of Two" }]);
  const cleared = await patch({ id: on.entry.id, content: "Two.", privateNotes: [] });
  assert.equal(cleared.statusCode, 200, cleared.body);
  assert.equal(
    (await chats.getSummaryEntries(chat.id)).find((entry) => entry.id === on.entry.id)?.privateNotes,
    undefined,
  );
  const noText = await patch({ id: on.entry.id, content: " ", privateNotes: [] });
  assert.equal(noText.statusCode, 400, "an entry needs text or a note");

  // A combine whose notes would pass the cap is refused before the model runs, so no note is dropped.
  const manyNotes = (prefix: string) =>
    Array.from({ length: 26 }, (_, index) => ({ characterIds: [ayla.id], text: `${prefix} fact ${index}` }));
  for (const id of ["many-a", "many-b"]) {
    const saved = await patch({
      id,
      kind: "rolling",
      origin: "manual",
      sourceMode: "last",
      title: id,
      content: "",
      enabled: true,
      privateNotes: manyNotes(id),
    });
    assert.equal(saved.statusCode, 200, saved.body);
  }
  const callsBefore = seen.length;
  const tooMany = await app.inject({
    method: "POST",
    url: `/api/chats/${chat.id}/generate-summary`,
    payload: { summaryEntryIds: ["many-a", "many-b"] },
  });
  assert.equal(tooMany.statusCode, 400, tooMany.body);
  assert.equal(seen.length, callsBefore, "the model is not asked");
  const removed = await app.inject({
    method: "PATCH",
    url: `/api/chats/${chat.id}/summary-entries`,
    payload: { operation: "delete", entryIds: ["many-a", "many-b"] },
  });
  assert.equal(removed.statusCode, 200, removed.body);

  // Vectors come from shared text only: an entry of notes alone has nothing to embed and never counts as missing.
  const added = await patch({
    id: "fresh-notes",
    kind: "rolling",
    origin: "manual",
    sourceMode: "last",
    title: "Notes",
    content: "",
    enabled: true,
    privateNotes: [{ characterIds: [ayla.id], text: "Ayla counted the coins twice." }],
  });
  assert.equal(added.statusCode, 200, added.body);
  await chats.patchMetadata(chat.id, { semanticSummaryRetrievalEnabled: true });
  const status = await app.inject({ method: "GET", url: `/api/chats/${chat.id}/summaries/vector-status` });
  assert.equal(status.statusCode, 200, status.body);
  const enabledWithText = (await chats.getSummaryEntries(chat.id)).filter(
    (entry) => entry.enabled && entry.content.trim(),
  );
  assert.ok(
    (await chats.getSummaryEntries(chat.id)).some((entry) => entry.enabled && !entry.content.trim()),
    "the chat still has an enabled entry of notes alone",
  );
  assert.equal(status.json().total, new Set(enabledWithText.map((entry) => entry.content)).size);
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
