// What a SillyTavern import used to lose: every message got the import time (ST's "March 1, 2025 12:00pm"
// send_date never parsed), the Author's Note and the persona were dropped, and a preset's samplers were thrown
// away. Single-file and folder imports go through the same code, so both are checked.
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeDB, getDB } from "../../../packages/server/src/db/connection.js";
import { parseTrustedTimestamp } from "../../../packages/server/src/services/import/import-timestamps.js";
import {
  importSTChat,
  stChatFileFingerprint,
  stChatNameFromFileName,
} from "../../../packages/server/src/services/import/st-chat.importer.js";
import {
  importSTPreset,
  readSTPresetParameters,
} from "../../../packages/server/src/services/import/st-prompt.importer.js";
import { runSTBulkImport } from "../../../packages/server/src/services/import/st-bulk.importer.js";
import { linkSTBookToCards, stLinkedBookName } from "../../../packages/server/src/services/import/st-world-links.js";
import { buildCompatibleCharacterExport } from "../../../packages/server/src/services/characters/card-export.js";
import { createChatsStorage } from "../../../packages/server/src/services/storage/chats.storage.js";
import { createCharactersStorage } from "../../../packages/server/src/services/storage/characters.storage.js";
import { createPromptsStorage } from "../../../packages/server/src/services/storage/prompts.storage.js";
import { createAppSettingsStorage } from "../../../packages/server/src/services/storage/app-settings.storage.js";
import { IMPERSONATE_PROMPT_TEMPLATES_SETTINGS_KEY } from "../../../packages/shared/src/schemas/impersonate-prompt-templates.schema.js";
import { importSTLorebook } from "../../../packages/server/src/services/import/st-lorebook.importer.js";
import { createLorebooksStorage } from "../../../packages/server/src/services/storage/lorebooks.storage.js";
import { createRegexScriptsStorage } from "../../../packages/server/src/services/storage/regex-scripts.storage.js";
import { createLibraryFoldersStorage } from "../../../packages/server/src/services/storage/library-folders.storage.js";
import { importSTCharacter } from "../../../packages/server/src/services/import/st-character.importer.js";

// ── SillyTavern's dates, read in local time like SillyTavern wrote them ──
const local = (...parts: [number, number, number, number, number, number?]) =>
  new Date(parts[0], parts[1], parts[2], parts[3], parts[4], parts[5] ?? 0).toISOString();
assert.equal(parseTrustedTimestamp("March 1, 2025 12:00pm"), local(2025, 2, 1, 12, 0), "noon");
assert.equal(parseTrustedTimestamp("March 1, 2025 12:00am"), local(2025, 2, 1, 0, 0), "midnight");
assert.equal(parseTrustedTimestamp("March 1, 2025 1:05am"), local(2025, 2, 1, 1, 5));
assert.equal(parseTrustedTimestamp("December 31, 2024 11:59 PM"), local(2024, 11, 31, 23, 59));
assert.equal(parseTrustedTimestamp("Sept 3, 2024 4:07pm"), local(2024, 8, 3, 16, 7), "a short month name");
assert.equal(parseTrustedTimestamp("March 1, 2025 13:00"), local(2025, 2, 1, 13, 0), "a 24-hour clock");
assert.equal(parseTrustedTimestamp("2025-03-01@12h00m00s"), local(2025, 2, 1, 12, 0), "ST's create_date");
assert.equal(parseTrustedTimestamp("February 31, 2024 1:00pm"), null, "no roll-over into March");
assert.equal(parseTrustedTimestamp("March 1, 2025 13:00pm"), null, "13 pm is not a time");
assert.equal(parseTrustedTimestamp("March 1, 2025 1:99pm"), null, "no minute roll-over");
assert.equal(parseTrustedTimestamp("March 1, 2025 1:05:60pm"), null, "no second roll-over");
assert.equal(parseTrustedTimestamp("February 31, 2024 1:00 PM"), null, "not handed to new Date() either");
assert.equal(parseTrustedTimestamp("2024-05-02T10:00:00.000Z"), "2024-05-02T10:00:00.000Z", "ISO still works");

// ── Preset samplers ──
const presetRead = readSTPresetParameters({
  temperature: 0.85,
  top_p: 0.95,
  top_k: 0,
  min_p: 0.05,
  frequency_penalty: 0.2,
  presence_penalty: 0,
  top_a: 0.1,
  repetition_penalty: 1.1,
  openai_max_tokens: 800,
  openai_max_context: 32000,
  reasoning_effort: "medium",
});
assert.deepEqual(
  presetRead.parameters,
  { temperature: 0.85, topP: 0.95, minP: 0.05, frequencyPenalty: 0.2, reasoningEffort: "medium" },
  "the samplers that differ from Marinara's defaults come in",
);
assert.deepEqual(new Set(presetRead.leftOut), new Set(["maxTokens", "maxContext", "topA", "repetitionPenalty"]));
assert.deepEqual(readSTPresetParameters({ temperature: 9 }).leftOut, ["outOfRange"], "out of range is reported");
assert.deepEqual(readSTPresetParameters({ reasoning_effort: "auto" }).parameters, {}, "auto leaves it to the provider");
assert.deepEqual(
  readSTPresetParameters({ temp: 0.7, rep_pen: 1.2, genamt: 300 }),
  {
    parameters: { temperature: 0.7 },
    leftOut: ["maxTokens", "repetitionPenalty"],
    leftOutValues: { maxTokens: 300, repetitionPenalty: 1.2 },
  },
  "Text Completion preset names",
);

const db = await getDB();
const chats = createChatsStorage(db);
const characters = createCharactersStorage(db);
const scratch = await mkdtemp(join(tmpdir(), "st-import-fidelity-"));

const jsonl = (header: Record<string, unknown>, messages: Array<Record<string, unknown>>) =>
  [header, ...messages].map((line) => JSON.stringify(line)).join("\n");
const withoutPresetNote = (notes: Array<{ kind: string }> | undefined) =>
  notes?.filter((note) => note.kind !== "preset" && note.kind !== "presetNone");
const sampleMessages = [
  { name: "Alice", is_user: false, send_date: "March 1, 2025 12:00pm", mes: "Hello there." },
  { name: "Sam", is_user: true, send_date: "March 1, 2025 12:01pm", mes: "Hi!" },
  { name: "Alice", is_user: false, send_date: "March 1, 2025 12:01pm", mes: "Same minute." },
];
const metadataOf = async (chatId: string) => {
  const row = await chats.getById(chatId);
  return JSON.parse(String(row?.metadata ?? "{}")) as Record<string, unknown>;
};

try {
  const sam = await characters.createPersona({ persona: { name: "Sam", description: "The user." } });
  assert.ok(sam);

  // ── One chat file: dates, Author's Note, persona ──
  const single = await importSTChat(
    jsonl(
      {
        user_name: "Sam",
        character_name: "Alice",
        chat_metadata: { note_prompt: "Keep it short.", note_depth: 2, note_interval: 1, note_position: 1 },
      },
      sampleMessages,
    ),
    db,
    {},
  );
  assert.ok("chatId" in single && single.chatId, JSON.stringify(single));
  const messages = await chats.listMessages(single.chatId!);
  assert.equal(messages[0]!.createdAt, local(2025, 2, 1, 12, 0), "the first message keeps ST's date");
  assert.equal(messages[1]!.createdAt, local(2025, 2, 1, 12, 1));
  assert.ok(messages[2]!.createdAt > messages[1]!.createdAt, "a shared minute still keeps file order");
  const singleChat = await chats.getById(single.chatId!);
  assert.equal(singleChat?.personaId, sam!.id, "the persona named like ST's user is attached");
  const singleMeta = await metadataOf(single.chatId!);
  assert.equal(singleMeta.authorNotes, "Keep it short.");
  assert.equal(singleMeta.authorNotesDepth, 2);
  assert.equal(singleMeta.sillyTavernAuthorsNote, undefined, "a default placement needs no note");
  assert.deepEqual(single.importNotes, [
    { kind: "authorsNote" },
    { kind: "persona", name: "Sam" },
    { kind: "presetNone" },
  ]);
  assert.equal(singleChat?.promptPresetId ?? null, null, "with no default preset the chat has none, and says so");

  // With a default preset, an imported chat gets it as a new chat does, and the report names it.
  const defaultPreset = await createPromptsStorage(db).create({ name: "My Default" });
  assert.ok(defaultPreset);
  await createPromptsStorage(db).setDefault(defaultPreset.id);
  const withDefault = await importSTChat(jsonl({ user_name: "Sam", character_name: "Alice" }, sampleMessages), db, {});
  assert.ok("chatId" in withDefault && withDefault.chatId);
  assert.equal((await chats.getById(withDefault.chatId!))?.promptPresetId, defaultPreset.id);
  assert.ok(withDefault.importNotes?.some((note) => note.kind === "preset" && note.name === "My Default"));
  const chosenPreset = await importSTChat(jsonl({ user_name: "Sam", character_name: "Alice" }, sampleMessages), db, {
    promptPresetId: null,
  });
  assert.ok("chatId" in chosenPreset && chosenPreset.chatId);
  assert.equal((await chats.getById(chosenPreset.chatId!))?.promptPresetId ?? null, null, "a chosen preset is kept");
  assert.ok(!chosenPreset.importNotes?.some((note) => note.kind === "preset" || note.kind === "presetNone"));

  // The note's frequency and role come over (owner call 5); a note placed outside the chat comes in and says so; one
  // SillyTavern turned off stays off.
  const placed = await importSTChat(
    jsonl(
      {
        user_name: "Nobody Here",
        character_name: "Alice",
        chat_metadata: { note_prompt: "Odd.", note_interval: 3, note_role: 2, note_position: 0 },
      },
      sampleMessages,
    ),
    db,
    {},
  );
  assert.ok("chatId" in placed && placed.chatId);
  const placedMeta = await metadataOf(placed.chatId!);
  assert.equal(placedMeta.authorNotes, "Odd.");
  assert.equal(placedMeta.authorNotesDepth, 4, "ST's default depth");
  assert.equal(placedMeta.authorNotesInterval, 3, "every 3 messages, as in SillyTavern");
  assert.equal(placedMeta.authorNotesRole, "assistant", "note_role 2 is the assistant role");
  assert.deepEqual(placedMeta.sillyTavernAuthorsNote, { prompt: "Odd.", position: 0 });
  assert.equal((await chats.getById(placed.chatId!))?.personaId ?? null, null, "no persona of that name");
  assert.deepEqual(withoutPresetNote(placed.importNotes), [
    { kind: "authorsNotePlacement" },
    { kind: "personaMissing", name: "Nobody Here" },
  ]);
  const everyThird = await importSTChat(
    jsonl(
      { user_name: "User", character_name: "Alice", chat_metadata: { note_prompt: "Third.", note_interval: 3 } },
      sampleMessages,
    ),
    db,
    {},
  );
  assert.ok("chatId" in everyThird && everyThird.chatId);
  assert.equal((await metadataOf(everyThird.chatId!)).sillyTavernAuthorsNote, undefined, "in-chat needs no note");
  assert.deepEqual(withoutPresetNote(everyThird.importNotes), [{ kind: "authorsNote" }], "frequency is kept as is");

  const off = await importSTChat(
    jsonl(
      { user_name: "User", character_name: "Alice", chat_metadata: { note_prompt: "Off.", note_interval: 0 } },
      sampleMessages,
    ),
    db,
    {},
  );
  assert.ok("chatId" in off && off.chatId);
  const offMeta = await metadataOf(off.chatId!);
  assert.equal(offMeta.authorNotes, "Off.");
  assert.equal(offMeta.authorNotesInterval, 0, "a note turned off in ST is not switched on");
  assert.deepEqual(
    withoutPresetNote(off.importNotes),
    [{ kind: "authorsNoteOff" }],
    "the default 'User' name is not reported",
  );

  // SillyTavern 1.16 writes "unused" in the header; the user's own messages name them.
  const unused = await importSTChat(jsonl({ user_name: "unused", character_name: "Alice" }, sampleMessages), db, {});
  assert.ok("chatId" in unused && unused.chatId);
  assert.equal((await chats.getById(unused.chatId!))?.personaId, sam!.id, '"unused" falls back to the messages');
  const lateUser = await importSTChat(
    jsonl({ user_name: "unused", character_name: "Alice" }, [
      ...Array.from({ length: 199 }, (_, index) => ({
        name: "Alice",
        is_user: false,
        send_date: "March 1, 2025 12:00pm",
        mes: `Line ${index}.`,
      })),
      { name: "Sam", is_user: true, send_date: "March 1, 2025 12:05pm", mes: "Finally." },
    ]),
    db,
    {},
  );
  assert.ok("chatId" in lateUser && lateUser.chatId);
  assert.equal((await chats.getById(lateUser.chatId!))?.personaId, sam!.id, "a late first user message still counts");
  assert.deepEqual(withoutPresetNote(lateUser.importNotes), [{ kind: "persona", name: "Sam" }]);

  // An explicit persona (a chat imported into an existing group) is kept, even when it is none.
  const explicit = await importSTChat(jsonl({ user_name: "Sam", character_name: "Alice" }, sampleMessages), db, {
    personaId: null,
  });
  assert.ok("chatId" in explicit && explicit.chatId);
  assert.equal((await chats.getById(explicit.chatId!))?.personaId ?? null, null);

  // ── One preset file ──
  const preset = await importSTPreset({ name: "Samplers", temperature: 0.6, top_p: 0.9, prompts: [] }, db);
  assert.ok("presetId" in preset && preset.presetId);
  assert.deepEqual(preset.parametersImported, ["temperature", "topP"]);
  const storedPreset = await createPromptsStorage(db).getById(preset.presetId!);
  const storedParameters = JSON.parse(String(storedPreset?.parameters ?? "{}")) as Record<string, unknown>;
  assert.equal(storedParameters.temperature, 0.6);
  assert.equal(storedParameters.topP, 0.9);

  // ── A preset's own regexes come along, linked to it, in its own folder ──
  const regexStorage = createRegexScriptsStorage(db);
  const regexFolders = createLibraryFoldersStorage(db);
  assert.equal(preset.regexImported, 0, "a preset without regexes brings none");
  assert.equal(preset.regexSkipped, 0);
  assert.deepEqual(await regexStorage.list(), []);
  assert.deepEqual(await regexFolders.list("regex"), [], "and makes no folder");
  await regexStorage.create({ name: "Mine", findRegex: "a", placement: ["ai_output"], order: 40 } as never);
  // Three open-ended parts: the pattern check refuses this shape, though it is quick.
  const refused = "<a>(.*?)</a>(.*?)<b>(.*?)</b>";
  const stRegex = (scriptName: string, findRegex: string, rest: Record<string, unknown> = {}) => ({
    id: scriptName,
    scriptName,
    findRegex,
    replaceString: "$1",
    trimStrings: [],
    placement: [2],
    disabled: false,
    markdownOnly: false,
    promptOnly: false,
    minDepth: null,
    maxDepth: null,
    ...rest,
  });
  const storedRegex = [
    stRegex("On", "/one/gi", { markdownOnly: true }),
    stRegex("Off", "/two/g", { disabled: true, promptOnly: true }),
    stRegex("Refused", `/${refused}/gs`, { minDepth: 1, maxDepth: 4 }),
    stRegex("Broken", "/(three/g"),
    stRegex("Lore only", "/four/g", { placement: [5] }),
    stRegex("Empty", ""),
    stRegex("No flags", "/five/", { placement: [1, 2] }),
    stRegex("Name", "/\\b{{char}}\\b/gu"),
  ];
  const packed = await importSTPreset({ name: "Packed", prompts: [], extensions: { regex_scripts: storedRegex } }, db);
  assert.ok("presetId" in packed && packed.presetId);
  assert.equal(packed.regexImported, 5);
  assert.equal(packed.regexSkipped, 3, "a broken pattern, an empty one and a script that runs nowhere here");
  const packedRows = (await regexStorage.list()).filter((row) => row.name !== "Mine");
  assert.deepEqual(
    packedRows.map((row) => [row.name, row.enabled, row.findRegex, row.flags, row.applyMode, row.minDepth]),
    [
      ["On", "true", "one", "gi", "display", null],
      ["Off", "false", "two", "g", "prompt", null],
      ["Refused", "true", refused, "gs", "both", 1],
      ["No flags", "true", "five", "", "both", null],
      ["Name", "true", "\\b{{char}}\\b", "gu", "both", null],
    ],
    "in the file's order, on or off as in the file",
  );
  assert.ok(
    packedRows.every((row) => row.order > 40),
    "after every script already here",
  );
  assert.ok(packedRows.every((row) => row.targetPromptPresetIds === JSON.stringify([packed.presetId])));
  assert.ok(packedRows.every((row) => row.targetCharacterIds === "[]"));
  const [packedFolder, ...otherFolders] = await regexFolders.list("regex");
  assert.deepEqual(otherFolders, []);
  assert.equal(packedFolder?.name, "Packed");
  assert.equal(packedFolder?.collapsed, true);
  assert.deepEqual(
    packedFolder?.itemIds,
    packedRows.map((row) => row.id),
  );

  // A character card keeps a pattern the check refuses too.
  const card = await importSTCharacter(
    {
      spec: "chara_card_v2",
      data: { name: "Alder", extensions: { regex_scripts: [storedRegex[2], storedRegex[3]] } },
    },
    db,
  );
  assert.equal("regexSkipped" in card && card.regexSkipped, 1, "only the broken one is left out");
  assert.equal(
    (await regexStorage.list()).find((row) => row.targetCharacterIds.includes(String(card.characterId)))?.findRegex,
    refused,
  );

  // ── A SillyTavern folder: persona lock, dates, notes and preset settings in the report ──
  const dataDir = join(scratch, "SillyTavern", "data", "default-user");
  await mkdir(join(dataDir, "characters"), { recursive: true });
  await mkdir(join(dataDir, "chats", "Alice"), { recursive: true });
  await mkdir(join(dataDir, "User Avatars"), { recursive: true });
  await mkdir(join(dataDir, "OpenAI Settings"), { recursive: true });
  await writeFile(join(dataDir, "User Avatars", "user-robin.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  await writeFile(
    join(dataDir, "settings.json"),
    JSON.stringify({ power_user: { personas: { "user-robin.png": "Robin" }, persona_descriptions: {} } }),
  );
  // The header's user name is stale; the persona lock names the avatar file.
  await writeFile(
    join(dataDir, "chats", "Alice", "Alice - 2025-03-01@12h00m00s.jsonl"),
    jsonl(
      {
        user_name: "Old Name",
        character_name: "Alice",
        chat_metadata: { persona: "user-robin.png", note_prompt: "Folder note.", note_depth: 1 },
      },
      sampleMessages,
    ),
  );
  await writeFile(
    join(dataDir, "OpenAI Settings", "Mine.json"),
    JSON.stringify({
      temperature: 0.7,
      top_a: 0.2,
      openai_max_tokens: 500,
      prompts: [],
      extensions: { regex_scripts: [stRegex("From the folder", "/six/g"), stRegex("Broken", "/(six/g")] },
    }),
  );
  const result = await runSTBulkImport(
    join(scratch, "SillyTavern"),
    {
      characters: true,
      chats: true,
      groupChats: true,
      presets: true,
      lorebooks: true,
      backgrounds: true,
      personas: true,
    },
    db,
  );
  assert.equal(result.success, true, JSON.stringify(result));
  assert.deepEqual(result.errors, []);
  assert.equal(result.imported.personas, 1);
  assert.equal(result.imported.chats, 1);
  assert.equal(result.report?.personasLinked, 1, JSON.stringify(result.report));
  assert.equal(result.report?.authorsNotes, 1);
  assert.equal(result.report?.presetsWithSettings, 1);
  assert.equal(result.report?.regexSkipped, 1, "a preset's broken regex is counted");
  assert.ok(
    (await regexStorage.list()).some((row) => row.name === "From the folder"),
    "the folder's preset brought its regex",
  );
  assert.deepEqual(new Set(result.report?.presetSettingsLeftOut), new Set(["topA", "maxTokens"]));

  const robin = (await characters.listPersonas()).find((persona) => persona.data.name === "Robin");
  assert.ok(robin, "the persona came in before the chats");
  const folderChat = (await chats.list()).find(
    (chat) => JSON.parse(String(chat.metadata ?? "{}")).authorNotes === "Folder note.",
  );
  assert.ok(folderChat, "the folder chat kept its Author's Note");
  assert.equal(folderChat!.personaId, robin!.id, "linked through SillyTavern's persona lock");
  const folderMessages = await chats.listMessages(folderChat!.id);
  assert.equal(folderMessages[0]!.createdAt, local(2025, 2, 1, 12, 0), "folder imports keep ST's dates too");

  // ── Hidden messages stay hidden, and keep their speaker ──
  const hidden = await importSTChat(
    jsonl({ user_name: "Sam", character_name: "Alice" }, [
      { name: "Alice", is_user: false, mes: "Seen." },
      { name: "Alice", is_user: false, is_system: true, mes: "Hidden reply." },
      { name: "Sam", is_user: true, is_system: true, mes: "Hidden note." },
      // A Marinara export writes the role; is_system there is a real system message.
      { name: "System", is_user: false, is_system: true, role: "system", mes: "Exported system line." },
    ]),
    db,
    {},
  );
  assert.ok("chatId" in hidden && hidden.chatId);
  const hiddenMessages = await chats.listMessages(hidden.chatId!);
  const extraOf = (message: { extra?: unknown }) =>
    (typeof message.extra === "string" ? JSON.parse(message.extra) : (message.extra ?? {})) as Record<string, unknown>;
  assert.equal(hiddenMessages[1]!.role, "assistant", "a hidden AI reply stays the character's");
  assert.equal(extraOf(hiddenMessages[1]!).hiddenFromAI, true);
  assert.equal(hiddenMessages[2]!.role, "user", "a hidden user message stays the user's");
  assert.equal(extraOf(hiddenMessages[2]!).hiddenFromAI, true);
  assert.equal(hiddenMessages[3]!.role, "system", "an exported system message keeps its role");
  assert.notEqual(extraOf(hiddenMessages[3]!).hiddenFromAI, true);
  assert.ok(hidden.importNotes?.some((note) => note.kind === "hiddenMessages" && note.count === 2));

  // ── The file's own mode wins; a plain log never becomes a game ──
  const asGame = await importSTChat(jsonl({ character_name: "Alice" }, sampleMessages), db, { modeFallback: "game" });
  assert.equal("mode" in asGame && asGame.mode, "roleplay", "the Game tab can't make a game of a plain log");
  const asConversation = await importSTChat(jsonl({ character_name: "Alice" }, sampleMessages), db, {
    modeFallback: "conversation",
  });
  assert.equal("mode" in asConversation && asConversation.mode, "conversation", "the picked type applies");
  const ownMode = await importSTChat(
    jsonl({ character_name: "Alice", chat_metadata: { mode: "conversation" } }, sampleMessages),
    db,
    { modeFallback: "roleplay" },
  );
  assert.equal("mode" in ownMode && ownMode.mode, "conversation", "a file that names its mode keeps it");

  // ── A SillyTavern group answers one member at a time: Individual, in ST's order ──
  const group = await importSTChat(jsonl({ character_name: "Group" }, sampleMessages), db, {
    speakerMap: { Alice: "alice-id", Bob: "bob-id" },
    stGroupActivationStrategy: 1,
  });
  assert.ok("chatId" in group && group.chatId);
  const groupMeta = await metadataOf(group.chatId!);
  assert.equal(groupMeta.groupChatMode, "individual");
  assert.equal(groupMeta.groupResponseOrder, "sequential", "ST's list order goes in turn");
  assert.ok(group.importNotes?.some((note) => note.kind === "groupIndividual"));

  // ── A SillyTavern preset keeps its shape and names what it can't keep ──
  const shaped = await importSTPreset(
    {
      name: "Shaped",
      assistant_prefill: "Sure,",
      squash_system_messages: false,
      impersonation_prompt: "[Write as {{user}}, tersely.]",
      new_chat_prompt: "[Start a new Chat]",
      names_behavior: 2,
      wi_format: "[World: {0}]",
      prompts: [
        { identifier: "chatHistory", name: "Chat History", marker: true },
        { identifier: "jailbreak", name: "Post-History Instructions", role: "system", content: "Stay in character." },
      ],
      prompt_order: [
        {
          character_id: 100001,
          order: [
            { identifier: "chatHistory", enabled: true },
            { identifier: "jailbreak", enabled: true },
          ],
        },
      ],
    },
    db,
  );
  assert.ok("presetId" in shaped && shaped.presetId);
  const shapedRow = await createPromptsStorage(db).getById(shaped.presetId!);
  assert.equal(shapedRow?.wrapFormat, "none", "SillyTavern sends plain text, no section tags");
  const shapedParameters = JSON.parse(String(shapedRow?.parameters ?? "{}")) as Record<string, unknown>;
  assert.equal(shapedParameters.assistantPrefill, "Sure,");
  assert.equal(shapedParameters.squashSystemMessages, false);
  assert.deepEqual(
    new Set(shaped.parametersLeftOut),
    new Set(["namesBehavior", "formatTemplates", "postHistoryRole"]),
    "a default new-chat prompt is not worth naming",
  );
  // Panel 4 #48: a changed impersonation prompt is saved as an impersonate template, not left out.
  assert.equal(shaped.impersonationTemplate, "Shaped impersonation");
  const templates = JSON.parse(
    String(await createAppSettingsStorage(db).get(IMPERSONATE_PROMPT_TEMPLATES_SETTINGS_KEY)),
  ) as { templates: Array<{ name: string; prompt: string }> };
  assert.deepEqual(
    templates.templates.map((template) => [template.name, template.prompt]),
    [["Shaped impersonation", "[Write as {{user}}, tersely.]"]],
  );
  const again = await importSTPreset(
    { name: "Shaped again", impersonation_prompt: "[Write as {{user}}, tersely.]", prompts: [] },
    db,
  );
  assert.equal(again.impersonationTemplate, "Shaped impersonation", "the same prompt isn't saved twice");
  const shapedSections = await createPromptsStorage(db).listSections(shaped.presetId!);
  const postHistory = shapedSections.find((section) => section.identifier === "jailbreak");
  assert.equal(postHistory?.role, "system", "Post-History keeps the file's role");
  assert.equal(postHistory?.injectionPosition, "depth");

  // ── World Info positions, recursion and tags ──
  const book = await importSTLorebook(
    {
      name: "Saltmarsh",
      entries: {
        0: {
          uid: 0,
          key: ["smuggler"],
          comment: "Smugglers",
          content: "x",
          position: 2,
          order: 100,
          depth: 1,
          role: 1,
        },
        1: { uid: 1, key: ["tide"], comment: "Tides", content: "x", position: 3, order: 100 },
        2: { uid: 2, key: ["example"], comment: "Example voice", content: "x", position: 5 },
        3: { uid: 3, key: ["Lighthouse"], comment: "Lighthouse", content: "An old house by the sea.", position: 0 },
        4: { uid: 4, key: ["guild"], comment: "Thieves' Guild", content: "x", position: 0, preventRecursion: true },
      },
    },
    db,
  );
  assert.deepEqual(book.notes, [
    { kind: "positionMoved", from: "authorsNote", count: 2 },
    { kind: "positionMoved", from: "exampleMessages", count: 1 },
    // The guessed "faction" on Thieves' Guild is reported, not silent (QC panel 5, p2-20).
    { kind: "tagsGuessed", count: 1 },
  ]);
  const entries = (await createLorebooksStorage(db).listEntries(book.lorebookId)) as unknown as Array<
    Record<string, unknown>
  >;
  const entry = (name: string) => entries.find((candidate) => candidate.name === name)!;
  assert.equal(entry("Smugglers").position, 2, "Before Author's Note goes in at depth");
  assert.equal(entry("Smugglers").depth, 4, "at depth 4, where SillyTavern puts the note");
  assert.equal(entry("Smugglers").role, "system");
  assert.equal(entry("Tides").order, 101, "After Author's Note lands just behind Before");
  assert.equal(entry("Example voice").position, 1, "around the examples: after the character definitions");
  assert.equal(entry("Lighthouse").tag, "", "no faction guess from 'house' inside a word or the content");
  assert.equal(entry("Thieves' Guild").tag, "faction");
  assert.equal(Boolean(entry("Lighthouse").preventRecursion), false, "absent recursion stays off, as in ST");
  assert.equal(Boolean(entry("Thieves' Guild").preventRecursion), true);

  // ── The folder brings global regex and names what has no counterpart ──
  const dataDir2 = join(scratch, "ST2", "data", "default-user");
  await mkdir(join(dataDir2, "QuickReplies"), { recursive: true });
  await mkdir(join(dataDir2, "instruct"), { recursive: true });
  await writeFile(join(dataDir2, "QuickReplies", "Set.json"), "{}");
  await writeFile(join(dataDir2, "instruct", "ChatML.json"), "{}");
  await mkdir(join(dataDir2, "characters"), { recursive: true });
  await writeFile(
    join(dataDir2, "settings.json"),
    JSON.stringify({
      extension_settings: {
        regex: [
          {
            scriptName: "Strip OOC",
            findRegex: "/\\(OOC:[^)]*\\)/g",
            replaceString: "",
            trimStrings: [" "],
            placement: [2],
          },
          { scriptName: "Lore only", findRegex: "/x/g", replaceString: "", placement: [5] },
        ],
      },
    }),
  );

  // ── World Info (before) and (after) keep their own places ──
  const wiPrompts = [
    { identifier: "main", name: "Main Prompt", role: "system", content: "Main." },
    { identifier: "worldInfoBefore", name: "World Info (before)", marker: true },
    { identifier: "charDescription", name: "Char Description", marker: true },
    { identifier: "scenario", name: "Scenario", marker: true },
    { identifier: "worldInfoAfter", name: "World Info (after)", marker: true },
    { identifier: "chatHistory", name: "Chat History", marker: true },
  ];
  const wiOrder = (afterEnabled: boolean, ids = wiPrompts.map((prompt) => prompt.identifier)) => [
    {
      character_id: 100001,
      order: ids.map((identifier) => ({
        identifier,
        enabled: identifier === "worldInfoAfter" ? afterEnabled : true,
      })),
    },
  ];
  const sectionShape = async (presetId: string) =>
    (await createPromptsStorage(db).listSections(presetId)).map((section) => [
      section.name,
      section.markerConfig ? (JSON.parse(String(section.markerConfig)) as { type: string }).type : null,
      String(section.enabled) === "true",
    ]);
  const split = await importSTPreset({ name: "Split WI", prompts: wiPrompts, prompt_order: wiOrder(true) }, db);
  assert.ok("presetId" in split && split.presetId);
  assert.equal(split.worldInfo, "split");
  assert.deepEqual(await sectionShape(split.presetId!), [
    ["Main Prompt", null, true],
    ["World Info (before)", "world_info_before", true],
    ["Character Info", "character", true],
    ["World Info (after)", "world_info_after", true],
    ["Chat History", "chat_history", true],
  ]);
  const afterOff = await importSTPreset({ name: "After off", prompts: wiPrompts, prompt_order: wiOrder(false) }, db);
  assert.ok("presetId" in afterOff && afterOff.presetId);
  assert.equal(afterOff.worldInfo, "afterOff");
  assert.deepEqual((await sectionShape(afterOff.presetId!))[3], ["World Info (after)", "world_info_after", false]);
  // An older preset that lists only one World Info spot keeps one combined section, so no entries are lost.
  const combined = await importSTPreset(
    {
      name: "One WI",
      prompts: wiPrompts,
      prompt_order: wiOrder(true, ["main", "worldInfoBefore", "charDescription", "scenario", "chatHistory"]),
    },
    db,
  );
  assert.ok("presetId" in combined && combined.presetId);
  assert.equal(combined.worldInfo, "combined");
  const combinedShape = await sectionShape(combined.presetId!);
  assert.deepEqual(
    combinedShape.filter(([, type]) => type === "lorebook" || String(type).startsWith("world_info")),
    [["World Info", "lorebook", true]],
  );

  // Markers named only in prompt_order (SillyTavern fills them in itself) still get their sections, so the preset
  // sends the chat history and the character; built-in prompts missing from the file are named in the report.
  const orderOnly = await importSTPreset(
    {
      name: "Order only markers",
      prompts: [{ identifier: "main", name: "Main Prompt", system_prompt: true, content: "Write well." }],
      prompt_order: [
        {
          character_id: 100001,
          order: [
            { identifier: "main", enabled: true },
            { identifier: "worldInfoBefore", enabled: true },
            { identifier: "charDescription", enabled: true },
            { identifier: "chatHistory", enabled: true },
            { identifier: "jailbreak", enabled: true },
          ],
        },
      ],
    },
    db,
  );
  assert.ok("presetId" in orderOnly && orderOnly.presetId);
  assert.deepEqual(await sectionShape(orderOnly.presetId!), [
    ["Main Prompt", null, true],
    ["World Info", "lorebook", true],
    ["Character Info", "character", true],
    ["Chat History", "chat_history", true],
  ]);
  assert.deepEqual(orderOnly.markersAdded, ["World Info", "Character Info", "Chat History"]);
  assert.deepEqual(orderOnly.promptsMissing, ["jailbreak"]);
  assert.equal(orderOnly.noChatHistory, false);
  const noHistory = await importSTPreset(
    { name: "No history", prompts: [{ identifier: "main", name: "Main Prompt", content: "Hi" }] },
    db,
  );
  assert.ok("noChatHistory" in noHistory && noHistory.noChatHistory, "a preset that sends no messages is flagged");

  const folder2 = await runSTBulkImport(
    join(scratch, "ST2"),
    {
      characters: true,
      chats: true,
      groupChats: true,
      presets: true,
      lorebooks: true,
      backgrounds: true,
      personas: true,
      regexScripts: true,
    },
    db,
  );
  assert.equal(folder2.success, true, JSON.stringify(folder2));
  assert.equal(folder2.imported.regexScripts, 1);
  assert.equal(folder2.report?.regexSkipped, 1, "the World Info-only script is named, not dropped quietly");
  assert.deepEqual(folder2.report?.notBroughtOver, { quickReplies: 1, instruct: 1, context: 0, systemPrompts: 0 });
  const stripOoc = (await createRegexScriptsStorage(db).list()).find((script) => script.name === "Strip OOC");
  assert.equal(stripOoc?.trimScope, "match", "SillyTavern scripts trim only the matched text");

  // ── A folder import after single imports doesn't copy what's already here ──
  const dir3 = join(scratch, "ST3", "data", "default-user");
  await mkdir(join(dir3, "chats", "Ilse Marrow"), { recursive: true });
  await mkdir(join(dir3, "User Avatars"), { recursive: true });
  await mkdir(join(dir3, "characters"), { recursive: true });
  await writeFile(join(dir3, "User Avatars", "user-sam.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  await writeFile(join(dir3, "User Avatars", "user-wren.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  await writeFile(
    join(dir3, "settings.json"),
    JSON.stringify({
      power_user: { personas: { "user-sam.png": "Sam", "user-wren.png": "Wren" }, persona_descriptions: {} },
    }),
  );
  const ilseHeader = { user_name: "Sam", character_name: "Ilse Marrow", chat_metadata: { persona: "user-sam.png" } };
  const ilseFile = "Ilse Marrow - 2025-3-1@12h00m00s.jsonl";
  const ilseText = jsonl(ilseHeader, sampleMessages);
  await writeFile(join(dir3, "chats", "Ilse Marrow", ilseFile), ilseText);
  await writeFile(
    join(dir3, "chats", "Ilse Marrow", "Ilse Marrow - Beach date.jsonl"),
    jsonl(ilseHeader, [{ name: "Ilse Marrow", is_user: false, mes: "The tide is out." }]),
  );
  await writeFile(
    join(dir3, "chats", "Ilse Marrow", "New Chat.jsonl"),
    jsonl(ilseHeader, [{ name: "Ilse Marrow", is_user: false, mes: "Hello again." }]),
  );
  // The single import (POST /import/st-chat) stores the file's fingerprint and names the chat after the file.
  // SillyTavern's dated file name reads as "<character> – <date> <time>", on this route and the folder's alike.
  assert.equal(stChatNameFromFileName(ilseFile), "Ilse Marrow – 2025-03-01 12:00");
  assert.equal(stChatNameFromFileName("Wren - 2025-04-02@19h12m03s.jsonl"), "Wren – 2025-04-02 19:12");
  assert.equal(stChatNameFromFileName("wren-chat.jsonl"), "wren-chat", "a name the user gave the file stays");
  const singleIlse = await importSTChat(ilseText.replace(/\n/g, "\r\n"), db, {
    chatName: stChatNameFromFileName(ilseFile),
    sourceFingerprint: stChatFileFingerprint(ilseText.replace(/\n/g, "\r\n")),
  });
  assert.ok("chatId" in singleIlse && singleIlse.chatId);
  const personasBefore = (await characters.listPersonas()).filter((persona) => persona.data.name === "Sam").length;
  const all3 = {
    characters: true,
    chats: true,
    groupChats: true,
    presets: true,
    lorebooks: true,
    backgrounds: true,
    personas: true,
  } as const;
  const folder3 = await runSTBulkImport(join(scratch, "ST3"), all3, db);
  assert.equal(folder3.success, true, JSON.stringify(folder3));
  assert.deepEqual(folder3.errors, []);
  assert.equal(folder3.skipped?.chats, 1, "the chat imported on its own (CRLF and all) is already here");
  assert.equal(folder3.skipped?.personas, 1);
  assert.deepEqual(folder3.report?.personasAlreadyHere, ["Sam"]);
  assert.equal(folder3.imported.personas, 1, "Wren is new");
  assert.equal(folder3.imported.chats, 2);
  assert.equal(
    (await characters.listPersonas()).filter((persona) => persona.data.name === "Sam").length,
    personasBefore,
    "no second Sam",
  );
  const chatNamed = async (name: string) => (await chats.list()).find((chat) => chat.name === name);
  const beach = await chatNamed("Ilse Marrow - Beach date");
  assert.ok(beach, "a folder chat is named after its SillyTavern file");
  assert.equal(beach!.personaId, sam!.id, "the persona lock links to the Sam already here");
  const placeholder = (await chats.list()).find(
    (chat) => JSON.parse(String(chat.metadata ?? "{}")).branchName === "New Chat",
  );
  assert.equal(placeholder?.name, "Ilse Marrow", "a placeholder file name falls back to the character's");
  // Running it again skips everything; with Skip off, everything comes in again.
  const again3 = await runSTBulkImport(join(scratch, "ST3"), all3, db);
  assert.equal(again3.skipped?.chats, 3);
  assert.equal(again3.skipped?.personas, 2);
  assert.equal(again3.imported.chats + again3.imported.personas, 0);
  const noSkip3 = await runSTBulkImport(join(scratch, "ST3"), { ...all3, skipAlreadyImported: false }, db);
  assert.equal(noSkip3.imported.chats, 3);
  assert.equal(noSkip3.imported.personas, 2);

  // ── Round 4: lorebook links, World Info settings, chat variables, reasoning, checkpoints, card regex ──
  const dir4 = join(scratch, "ST4", "data", "default-user");
  for (const folder of ["characters", "worlds", "chats/Wren", "User Avatars", "OpenAI Settings"]) {
    await mkdir(join(dir4, folder), { recursive: true });
  }
  await writeFile(
    join(dir4, "characters", "Wren.json"),
    JSON.stringify({
      spec: "chara_card_v2",
      data: {
        name: "Wren",
        description: "A moor guide.",
        first_mes: "The fog is thick.",
        extensions: {
          world: "Moor Lore",
          depth_prompt: { prompt: "Wren speaks softly.", depth: 2, role: "system" },
          regex_scripts: [{ scriptName: "Tilde", findRegex: "/~/g", replaceString: "-", placement: [2] }],
        },
      },
    }),
  );
  const book4 = (key: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ entries: { 0: { uid: 0, key: [key], content: `${key} lore`, ...extra } } });
  await writeFile(join(dir4, "worlds", "Moor Lore.json"), book4("moor"));
  await writeFile(join(dir4, "worlds", "Extra.json"), book4("extra"));
  await writeFile(join(dir4, "worlds", "Common.json"), book4("common"));
  await writeFile(join(dir4, "worlds", "Kit Book.json"), book4("kit"));
  await writeFile(join(dir4, "User Avatars", "user-kit.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  await writeFile(
    join(dir4, "OpenAI Settings", "Plain.json"),
    JSON.stringify({ prompts: [{ identifier: "main", name: "Main Prompt", role: "system", content: "Hi." }] }),
  );
  await writeFile(
    join(dir4, "settings.json"),
    JSON.stringify({
      power_user: {
        personas: { "user-kit.png": "Kit" },
        persona_descriptions: { "user-kit.png": { description: "", lorebook: "Kit Book" } },
      },
      world_info_settings: {
        world_info: { globalSelect: ["Common"], charLore: [{ name: "Wren", extraBooks: ["Extra", "Missing Book"] }] },
        world_info_depth: 5,
        world_info_recursive: true,
        world_info_max_recursion_steps: 0,
        world_info_budget_cap: 900,
      },
      extension_settings: {
        regex: [
          { scriptName: "Fog to mist", findRegex: "/fog/g", replaceString: "mist", placement: [2], disabled: false },
        ],
      },
    }),
  );
  const wrenHeader = (meta: Record<string, unknown> = {}) => ({
    user_name: "Kit",
    character_name: "Wren",
    chat_metadata: meta,
  });
  const wrenMessages = [
    { name: "Wren", is_user: false, mes: "The fog is thick." },
    { name: "Kit", is_user: true, mes: "Lead on." },
    { name: "Wren", is_user: false, mes: "This way.", extra: { reasoning: "Kit trusts me." } },
  ];
  await writeFile(
    join(dir4, "chats", "Wren", "Wren - main.jsonl"),
    jsonl(wrenHeader({ variables: { mood: "calm", steps: 3 } }), wrenMessages),
  );
  await writeFile(
    join(dir4, "chats", "Wren", "Wren - checkpoint 1.jsonl"),
    jsonl(wrenHeader({ main_chat: "Wren - main" }), [
      ...wrenMessages.slice(0, 2),
      { name: "Wren", is_user: false, mes: "Another way." },
    ]),
  );
  const all4 = { ...all3, regexScripts: true } as const;
  const folder4 = await runSTBulkImport(join(scratch, "ST4"), all4, db);
  assert.equal(folder4.success, true, JSON.stringify(folder4));
  assert.deepEqual(folder4.errors, []);
  const books4 = (await createLorebooksStorage(db).list()) as unknown as Array<Record<string, unknown>>;
  const book4Named = (name: string) => books4.find((candidate) => candidate.name === name)!;
  const wren = (await characters.list()).find((row) => JSON.parse(row.data).name === "Wren")!;
  const kit = (await characters.listPersonas()).find((persona) => persona.data.name === "Kit")!;
  assert.deepEqual(book4Named("Moor Lore").characterIds, [wren.id], "the card's World Info book is linked");
  assert.deepEqual(book4Named("Extra").characterIds, [wren.id], "settings.json's extra book is linked");
  assert.deepEqual(book4Named("Kit Book").personaIds, [kit.id], "the persona's lorebook is linked");
  assert.equal(book4Named("Common").isGlobal, true, "a globally selected book is global");
  assert.equal(book4Named("Moor Lore").scanDepth, 5, "settings.json's scan depth");
  assert.equal(book4Named("Moor Lore").recursiveScanning, true);
  assert.equal(book4Named("Moor Lore").maxRecursionDepth, 10, "no step limit there is the most here");
  assert.equal(book4Named("Moor Lore").tokenBudget, 900);
  assert.equal(folder4.report?.lorebooksLinkedToCharacters, 2);
  assert.equal(folder4.report?.lorebooksLinkedToPersonas, 1);
  assert.deepEqual(folder4.report?.globalLorebooks, ["Common"]);
  assert.deepEqual(folder4.report?.lorebooksNotFound, ["Missing Book"]);
  assert.equal(folder4.report?.worldInfoSettings, true);
  assert.equal(folder4.report?.chatVariables, 1);
  assert.equal(folder4.report?.checkpointBranches, 1);
  const mainChat = await chatNamed("Wren - main");
  const checkpointChat = await chatNamed("Wren - checkpoint 1");
  const mainMeta = JSON.parse(String(mainChat!.metadata)) as Record<string, unknown>;
  assert.deepEqual(mainMeta.macroVariables, { mood: "calm", steps: "3" }, "chat variables come along as text");
  assert.equal(mainMeta.scopedRegexMode, "exclusive", "the card's own regex runs in its chats");
  const mainMessages = await chats.listMessages(mainChat!.id);
  assert.equal(JSON.parse(String(mainMessages[2]!.extra ?? "{}")).thinking, "Kit trusts me.");
  const checkpointMeta = JSON.parse(String(checkpointChat!.metadata)) as Record<string, unknown>;
  assert.equal(checkpointMeta.branchParentChatId, mainChat!.id, "the checkpoint is a branch of its chat");
  assert.equal(checkpointMeta.branchParentMessageId, mainMessages[1]!.id, "forked after the shared messages");
  const freshChat = await chats.create({
    name: "Fresh",
    mode: "roleplay",
    characterIds: [wren.id],
    personaId: null,
    promptPresetId: null,
    connectionId: null,
    groupId: null,
  });
  assert.equal(JSON.parse(String(freshChat!.metadata)).scopedRegexMode, "exclusive");
  // Running it again brings no second copy of the preset or the lorebooks.
  const again4 = await runSTBulkImport(join(scratch, "ST4"), all4, db);
  assert.equal(again4.imported.presets + again4.imported.lorebooks, 0);
  assert.equal(again4.skipped?.presets, 1);
  assert.equal(again4.skipped?.lorebooks, 4);
  assert.equal(folder4.imported.regexScripts, 1);
  assert.equal(again4.imported.regexScripts, 0, "the global regex script is already here");
  assert.equal(again4.skipped?.regexScripts, 1);

  // A single World Info file: recursion is SillyTavern's global setting, so the import says what it did.
  const recursive = await importSTLorebook(
    { entries: { 0: { uid: 0, key: ["a"], content: "a", delayUntilRecursion: true } } },
    db,
    { fallbackName: "Moor Lore" },
  );
  assert.equal(recursive.scanSettings, "recursionOn");
  assert.equal((await createLorebooksStorage(db).getById(recursive.lorebookId))?.recursiveScanning, true);
  const plain = await importSTLorebook({ entries: { 0: { uid: 0, key: ["b"], content: "b" } } }, db);
  assert.equal(plain.scanSettings, "defaults");

  // QC panel 6 p2-14: names from file names read as names, a book linked to a card takes the card's name for it,
  // and a card's embedded book goes back without the "<Character> — " the Library shows.
  const presetFromFile = await importSTPreset({ prompts: [] }, db, "st-preset-storyteller");
  assert.ok("presetId" in presetFromFile);
  assert.equal((await createPromptsStorage(db).getById(presetFromFile.presetId!))!.name, "st preset storyteller");
  await characters.create({
    name: "Harbor Card",
    extensions: { world: "Saltmarsh World Info" },
  } as never);
  const saltmarsh = (await importSTLorebook({ entries: { 0: { uid: 0, key: ["salt"], content: "salt" } } }, db, {
    fallbackName: "saltmarsh-world-info",
  })) as { lorebookId: string; name: string };
  assert.equal(saltmarsh.name, "saltmarsh world info");
  assert.deepEqual(await linkSTBookToCards(db, saltmarsh.lorebookId, saltmarsh.name), ["Harbor Card"]);
  assert.equal((await createLorebooksStorage(db).getById(saltmarsh.lorebookId))?.name, "Saltmarsh World Info");
  assert.equal(stLinkedBookName("My Saltmarsh-notes", "my saltmarsh notes"), "My Saltmarsh-notes");
  const compatibleCard = buildCompatibleCharacterExport({
    name: "Wren",
    character_book: { name: "Wren — Wren's Harbor Notes", entries: [] },
  });
  assert.equal((compatibleCard.data.character_book as { name: string }).name, "Wren's Harbor Notes");

  console.log("sillytavern import fidelity: OK");
} finally {
  await rm(scratch, { recursive: true, force: true });
  await closeDB();
}
