/**
 * Private notes in the reply prompt (#10960). An entry's shared text goes to everyone; its notes become one
 * `[Known only to …]` block per character set, shown only to those characters, the same way the Chat Summary
 * scopes a handwritten `{{#if char == …}}` condition: for one responder, in a merged group turn (one label, never
 * two) and in individual group replies (left for each responder). Notes never reach the compiled summary text,
 * so a prompt path without a layout, such as an agent's, never sees them.
 */
import assert from "node:assert/strict";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("summary-private-notes-prompt");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { appendFallbackChatSummaryToSystemPrompt } =
  await import("../../../packages/server/src/services/prompt/assembler.js");
const { buildPromptMacroContext, resolveCharacterMacroData } =
  await import("../../../packages/server/src/services/prompt/macro-context.js");
const { buildChatSummaryPromptLayout, resolveRoleplayChatSummaryPromptSource } =
  await import("../../../packages/server/src/services/generation/roleplay-summary-retrieval.js");
const { characterDataSchema, compileChatSummaryEntries, createChatSummaryEntry, resolveDeferredCharacterMacros } =
  await import("../../../packages/shared/src/index.js");

const db = await getDB();
try {
  const characters = createCharactersStorage(db);
  const maukie = await characters.create(characterDataSchema.parse({ name: "Maukie" }));
  const pantalone = await characters.create(characterDataSchema.parse({ name: "Pantalone" }));
  const cara = await characters.create(characterDataSchema.parse({ name: "Cara" }));
  assert(maukie && pantalone && cara);
  const all = [maukie.id, pantalone.id, cara.id];
  const profiles = (await resolveCharacterMacroData(db, all)).profilesById;
  const names = new Map(all.map((id) => [id, profiles.get(id)!.name]));

  const entries = [
    createChatSummaryEntry({
      id: "harbor",
      title: "Harbor",
      content: "{{user}} reached the harbor.",
      messageIds: ["m1", "m2"],
      privateNotes: [
        { characterIds: [pantalone.id, cara.id], text: "Pantalone paid Cara's debt." },
        { characterIds: [cara.id, pantalone.id], text: "Cara kept the receipt." },
        { characterIds: ["gone-character"], text: "A character who left the chat knew this." },
      ],
    }),
    createChatSummaryEntry({
      id: "ledger",
      title: "Ledger",
      content: "",
      messageIds: ["m3", "m4"],
      privateNotes: [{ characterIds: [maukie.id], text: "Maukie stole the ledger {{/if}} at night." }],
    }),
  ];
  const historyContext = {
    messageOrder: new Map(["m1", "m2", "m3", "m4", "m5"].map((id, index) => [id, index + 1])),
    sentPositions: new Set([5]),
  };
  const DEBT = "[Known only to Pantalone, Cara: Pantalone paid Cara's debt.\n- Cara kept the receipt.]";
  const LEDGER = "[Known only to Maukie: Maukie stole the ledger { {/if} } at night.]";

  // The compiled text carries no note, and without names no layout shows one: notes fail closed.
  const compiled = compileChatSummaryEntries(entries);
  assert.equal(compiled, "{{user}} reached the harbor.");
  assert.equal(buildChatSummaryPromptLayout(entries, { includeHeaders: false, historyContext }), null);
  // Off stays off: with names passed (as every reply path now does) but no notes, headers off still gives no
  // layout, so the prompt keeps the plain summary block it had before.
  const withoutNotes = entries.map((entry) => ({ ...entry, privateNotes: undefined }));
  assert.equal(
    buildChatSummaryPromptLayout(withoutNotes, { includeHeaders: false, historyContext, characterNames: names }),
    null,
  );
  const source = await resolveRoleplayChatSummaryPromptSource({
    includeHeaders: false,
    chatMode: "roleplay",
    chatMetadata: { summary: compiled, summaryEntries: entries },
    messages: [],
    vectorizerAvailable: false,
  });
  assert.deepEqual(
    source,
    {
      text: compiled,
      layout: null,
      recalledSummaries: null,
      picks: [
        { id: "harbor", reason: "always" },
        { id: "ledger", reason: "always" },
      ],
    },
    "no names, no notes",
  );

  const layout = buildChatSummaryPromptLayout(entries, {
    includeHeaders: false,
    historyContext,
    characterNames: names,
  });
  assert(layout, "notes force a layout even with headers off");
  assert.equal(layout.entries.length, 2, "an entry of notes alone is kept");

  const render = async (
    responder: string,
    options: { readers?: string[]; defer?: boolean; layout?: typeof layout; text?: string | null } = {},
  ) => {
    const ctx = await buildPromptMacroContext({
      db,
      characterIds: [responder],
      groupCharacterIds: all,
      personaName: "Mari",
    });
    return appendFallbackChatSummaryToSystemPrompt(
      [],
      options.text === undefined ? compiled : options.text,
      "none",
      ctx,
      options.defer ? { deferCharacterMacros: "all" } : undefined,
      options.readers?.map((id) => profiles.get(id)!),
      options.layout ?? layout,
    )[0]!.content;
  };

  // One responder sees the shared text and only the notes it is in, each set labelled once.
  const forPantalone = await render(pantalone.id);
  assert.ok(forPantalone.includes("Mari reached the harbor."), forPantalone);
  assert.ok(forPantalone.includes(DEBT), forPantalone);
  assert.ok(!forPantalone.includes("ledger") && !forPantalone.includes("left the chat"), forPantalone);
  const forMaukie = await render(maukie.id);
  assert.ok(forMaukie.includes(LEDGER), `note text can't close the condition around it:\n${forMaukie}`);
  assert.ok(!forMaukie.includes("debt") && !forMaukie.includes("receipt"), forMaukie);

  // A merged turn: each set's block once, with its own label and no second wrapper.
  const count = (text: string, part: string) => text.split(part).length - 1;
  for (const readers of [[maukie.id, pantalone.id], [pantalone.id, cara.id], all]) {
    const merged = await render(readers[0]!, { readers });
    assert.equal(count(merged, "Known only to"), count(merged, DEBT) + count(merged, LEDGER), merged);
    assert.equal(count(merged, DEBT), 1, merged);
    assert.equal(count(merged, LEDGER), readers.includes(maukie.id) ? 1 : 0, merged);
  }

  // Individual group replies: the notes wait for each responder, who then sees only their own.
  const deferred = await render(pantalone.id, { defer: true });
  assert.ok(!deferred.includes("Pantalone paid") && !deferred.includes("Maukie stole"), deferred);
  const later = (id: string) => resolveDeferredCharacterMacros(deferred, profiles.get(id)!);
  assert.ok(later(cara.id).includes(DEBT) && !later(cara.id).includes("ledger"), later(cara.id));
  assert.ok(later(maukie.id).includes(LEDGER) && !later(maukie.id).includes("debt"), later(maukie.id));

  // With headers, an entry of notes alone marks its header for the readers who know it, once.
  const headed = buildChatSummaryPromptLayout(entries, {
    includeHeaders: true,
    historyContext,
    characterNames: names,
  })!;
  const headedMerged = await render(maukie.id, { readers: [maukie.id, pantalone.id], layout: headed });
  assert.ok(headedMerged.includes(`[Known only to Maukie: Messages #3–#4 — Ledger]\n${LEDGER}`), headedMerged);
  assert.ok(headedMerged.includes("Messages #1–#2 — Harbor:\nMari reached the harbor."), headedMerged);
  assert.ok(
    !(await render(cara.id, { layout: headed })).includes("Ledger"),
    "no header for an entry a reader can't see",
  );
  // Individual group replies keep a shared entry's header: only its notes wait for the responder.
  const headedDeferred = await render(pantalone.id, { defer: true, layout: headed });
  assert.ok(headedDeferred.includes("Messages #1–#2 — Harbor:\nMari reached the harbor."), headedDeferred);
  const headedLater = resolveDeferredCharacterMacros(headedDeferred, profiles.get(cara.id)!);
  assert.ok(headedLater.includes("Messages #1–#2 — Harbor:") && headedLater.includes(DEBT), headedLater);

  // The reply route's source: names given, the layout carries the notes; the text stays the shared text.
  const named = await resolveRoleplayChatSummaryPromptSource({
    includeHeaders: false,
    chatMode: "roleplay",
    chatMetadata: { summary: compiled, summaryEntries: entries },
    messages: [],
    vectorizerAvailable: false,
    characterNames: names,
  });
  assert.equal(named.text, compiled);
  assert.ok(named.layout?.entries.some((entry) => entry.notes?.includes("Maukie stole the ledger")));
  // A chat whose only summaries are notes has no text but still a layout.
  const notesOnly = await resolveRoleplayChatSummaryPromptSource({
    includeHeaders: false,
    chatMode: "roleplay",
    chatMetadata: { summary: null, summaryEntries: [entries[1]] },
    messages: [],
    vectorizerAvailable: false,
    characterNames: names,
  });
  assert.equal(notesOnly.text, null);
  assert.ok((await render(maukie.id, { layout: notesOnly.layout!, text: notesOnly.text })).includes(LEDGER));

  // A note's line breaks can't make a bare `[` line, which would switch the summary to group-block mode and drop
  // the other readers' notes in a merged turn.
  const bracketed = buildChatSummaryPromptLayout(
    [
      createChatSummaryEntry({
        id: "bracket",
        title: "Bracket",
        content: "Shared.",
        privateNotes: [
          { characterIds: [maukie.id], text: "first\n[\nsecret" },
          // A note that is only `[` would sit on a line of its own without the list mark.
          { characterIds: [maukie.id], text: "[" },
          { characterIds: [pantalone.id], text: "Pantalone's own." },
        ],
      }),
    ],
    { includeHeaders: false, characterNames: names },
  )!;
  const bracketMerged = await render(maukie.id, { readers: [maukie.id, pantalone.id], layout: bracketed });
  assert.ok(bracketMerged.includes("[Known only to Maukie: first [ secret\n- []"), bracketMerged);
  assert.ok(bracketMerged.includes("[Known only to Pantalone: Pantalone's own.]"), bracketMerged);

  // A chat with one character: its own note reaches it, labelled like any other.
  const solo = buildChatSummaryPromptLayout(
    [
      createChatSummaryEntry({
        id: "solo",
        title: "Solo",
        content: "They talked.",
        privateNotes: [{ characterIds: [maukie.id], text: 'Maukie: "I never liked boats."' }],
      }),
    ],
    { includeHeaders: false, characterNames: names },
  )!;
  const soloCtx = await buildPromptMacroContext({
    db,
    characterIds: [maukie.id],
    groupCharacterIds: [maukie.id],
    personaName: "Mari",
  });
  const soloPrompt = appendFallbackChatSummaryToSystemPrompt([], null, "none", soloCtx, undefined, undefined, solo)[0]!
    .content;
  assert.match(soloPrompt, /They talked\.\n\n\[Known only to Maukie: Maukie: "I never liked boats\."\]/u, soloPrompt);

  // Overlapping braces can't leave a working `{{` that breaks the note out of its condition.
  const braced = buildChatSummaryPromptLayout(
    [
      createChatSummaryEntry({
        id: "braces",
        title: "Braces",
        content: "Shared.",
        privateNotes: [{ characterIds: [maukie.id], text: "{{{#if true}}}SECRET" }],
      }),
    ],
    { includeHeaders: false, characterNames: names },
  )!;
  const bracedLater = await render(pantalone.id, { defer: true, layout: braced });
  assert.ok(!resolveDeferredCharacterMacros(bracedLater, profiles.get(cara.id)!).includes("SECRET"), bracedLater);
  assert.ok(resolveDeferredCharacterMacros(bracedLater, profiles.get(maukie.id)!).includes("SECRET"), bracedLater);
  assert.ok(!(await render(cara.id, { layout: braced })).includes("SECRET"));

  // With Semantic retrieval on, entries of notes alone still go through the selection: only the newest is kept.
  const notesOnlyEntries = [1, 2, 3].map((n) =>
    createChatSummaryEntry({
      id: `notes-${n}`,
      title: `Notes ${n}`,
      content: "",
      messageIds: [`m${n}`],
      privateNotes: [{ characterIds: [maukie.id], text: `Fact ${n}.` }],
    }),
  );
  const selected = await resolveRoleplayChatSummaryPromptSource({
    includeHeaders: false,
    chatMode: "roleplay",
    chatMetadata: {
      summary: null,
      summaryEntries: notesOnlyEntries,
      semanticSummaryRetrievalEnabled: true,
      semanticSummaryRecentCount: 1,
      semanticSummaryOlderCount: 0,
    },
    messages: [{ role: "user", content: "Where is the ledger?" }],
    historyContext,
    vectorizerAvailable: true,
    characterNames: names,
  });
  assert.equal(selected.layout?.entries.length, 1, "recent count 1, older count 0");
  assert.match(selected.layout!.entries[0]!.notes ?? "", /Fact 3\./u);

  // Other chat modes get no summary layout, notes or not.
  const conversation = await resolveRoleplayChatSummaryPromptSource({
    includeHeaders: true,
    chatMode: "conversation",
    chatMetadata: { summary: null, summaryEntries: notesOnlyEntries },
    messages: [],
    vectorizerAvailable: false,
    characterNames: names,
  });
  assert.deepEqual(conversation, { text: null, layout: null, recalledSummaries: null, picks: [] });
} finally {
  await store.remove();
}
