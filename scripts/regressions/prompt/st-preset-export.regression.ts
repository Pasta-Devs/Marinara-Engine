// A preset exported for SillyTavern reads back as the same prompt, and its regex scripts keep what they do.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toSillyTavernRegexScript } from "../../../packages/shared/src/utils/sillytavern-regex-export.js";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { createPromptsStorage } from "../../../packages/server/src/services/storage/prompts.storage.js";
import { buildSillyTavernPreset } from "../../../packages/server/src/services/prompt/st-preset-export.js";
import { importSTPreset } from "../../../packages/server/src/services/import/st-prompt.importer.js";
import { convertStRegexScripts } from "../../../packages/server/src/services/import/st-character.importer.js";

// Regex scripts: every place a script applies maps to SillyTavern's two switches and back.
for (const applyMode of ["prompt", "display", "both", "message"] as const) {
  const st = toSillyTavernRegexScript({
    name: `Mode ${applyMode}`,
    enabled: "false",
    findRegex: "a/b(c)",
    replaceString: "$1",
    trimStrings: '["x"]',
    placement: '["user_input","ai_output"]',
    flags: "gi",
    applyMode,
    minDepth: 2,
    maxDepth: null,
  });
  assert.equal(st.scriptName, `Mode ${applyMode}`);
  assert.equal(st.findRegex, "/a/b(c)/gi");
  assert.deepEqual(st.placement, [1, 2]);
  assert.equal(st.disabled, true);
  const [back] = convertStRegexScripts([st], {});
  assert.ok(back, "SillyTavern's import format reads back");
  assert.equal(back.applyMode, applyMode, `${applyMode} survives the round trip`);
  assert.equal(back.findRegex, "a/b(c)");
  assert.equal(back.flags, "gi");
  assert.deepEqual(back.placement, ["user_input", "ai_output"]);
  assert.deepEqual(back.trimStrings, ["x"]);
  assert.equal(back.enabled, false);
  assert.equal(back.minDepth, 2);
}
const message = toSillyTavernRegexScript({
  name: "Saved",
  enabled: true,
  findRegex: "x",
  replaceString: "",
  trimStrings: [],
  placement: ["ai_output"],
  flags: "g",
  applyMode: "message",
});
assert.equal(message.markdownOnly || message.promptOnly, false, "a script that edits the saved message has both off");
assert.equal(
  toSillyTavernRegexScript({ ...message, id: "abc" }).id,
  toSillyTavernRegexScript({ ...message, id: "abc" }).id,
  "a re-export keeps the same SillyTavern id",
);

const dir = mkdtempSync(join(tmpdir(), "marinara-st-preset-export-"));
process.env.FILE_STORAGE_DIR = dir;
const db = await createFileNativeDB();
try {
  const storage = createPromptsStorage(db);
  const preset = await storage.create({
    name: "Round trip",
    wrapFormat: "xml",
    parameters: { temperature: 0.7, topP: 0.9, assistantPrefill: "Sure:" },
  } as never);
  assert.ok(preset);
  const group = await storage.createGroup({ presetId: preset.id, name: "Rules" } as never);
  assert.ok(group);
  await storage.createChoiceBlock({
    presetId: preset.id,
    variableName: "POV",
    question: "Which POV?",
    options: [
      { id: "a", label: "Second", value: "second person" },
      { id: "b", label: "Third", value: "third person" },
    ],
  } as never);
  await storage.update(preset.id, { defaultChoices: { POV: "third person" } } as never);
  const section = (input: Record<string, unknown>) =>
    storage.createSection({ presetId: preset.id, role: "system", enabled: true, ...input } as never);
  const created = [
    await section({ identifier: "main", name: "Main", content: "Write in {{POV}}." }),
    await section({ identifier: "style", name: "Style", content: "Be vivid.", groupId: group.id }),
    await section({ identifier: "off", name: "Off rule", content: "Never.", groupId: group.id, enabled: false }),
    await section({
      identifier: "character",
      name: "Character Info",
      isMarker: true,
      markerConfig: { type: "character" },
    }),
    await section({
      identifier: "summary",
      name: "Chat Summary",
      isMarker: true,
      markerConfig: { type: "chat_summary" },
    }),
    await section({
      identifier: "history",
      name: "Chat History",
      isMarker: true,
      markerConfig: { type: "chat_history" },
    }),
    await section({
      identifier: "note",
      name: "Depth note",
      role: "user",
      content: "Stay in character.",
      injectionPosition: "depth",
      injectionDepth: 2,
      skipWrap: true,
    }),
  ];
  await storage.reorderSections(
    preset.id,
    created.map((entry) => entry!.id),
  );

  const stored = (await storage.getById(preset.id))!;
  const { file, leftOut } = buildSillyTavernPreset({
    preset: stored,
    sections: await storage.listSections(preset.id),
    groups: await storage.listGroups(preset.id),
    choiceBlocks: await storage.listChoiceBlocksForPreset(preset.id),
    regexScripts: [],
  });
  assert.deepEqual(leftOut, ["Chat Summary"], "Marinara-only markers are named, not sent");
  assert.equal(file.temperature, 0.7);
  assert.equal(file.top_p, 0.9);
  assert.equal(file.assistant_prefill, "Sure:");
  const order = file.prompt_order.find((entry) => entry.character_id === 100001)!.order;
  assert.deepEqual(
    order.map((entry) => entry.identifier),
    [
      "main",
      "rules",
      "style",
      "off",
      "rules-end",
      "charDescription",
      "charPersonality",
      "scenario",
      "chatHistory",
      "note",
    ],
  );
  assert.equal(order.find((entry) => entry.identifier === "off")!.enabled, false);
  const byId = new Map(file.prompts.map((prompt) => [prompt.identifier, prompt]));
  assert.equal(byId.get("main")!.content, "<main>\n    Write in third person.\n</main>", "wrapped, variable filled");
  assert.equal(byId.get("rules")!.content, "<rules>");
  assert.equal(byId.get("rules-end")!.content, "</rules>");
  assert.equal(byId.get("note")!.injection_position, 1);
  assert.equal(byId.get("note")!.injection_depth, 2);
  assert.equal(byId.get("note")!.content, "Stay in character.");
  assert.equal(byId.get("chatHistory")!.marker, true);

  // SillyTavern's file comes back through the SillyTavern import with the same prompt.
  const imported = await importSTPreset(JSON.parse(JSON.stringify(file)), db, "Round trip ST");
  assert.ok("presetId" in imported && imported.presetId);
  assert.equal(imported.noChatHistory, false);
  const back = await storage.listSections(imported.presetId!);
  const backOrder = JSON.parse((await storage.getById(imported.presetId!))!.sectionOrder) as string[];
  const named = backOrder.map((id) => back.find((entry) => entry.id === id)!);
  assert.ok(named.some((entry) => entry.name === "Character Info" && entry.isMarker === "true"));
  assert.ok(named.some((entry) => entry.name === "Chat History" && entry.isMarker === "true"));
  const note = named.find((entry) => entry.identifier === "note")!;
  assert.equal(note.injectionPosition, "depth");
  assert.equal(note.role, "user");
  assert.equal(named.find((entry) => entry.identifier === "off")!.enabled, "false");
} finally {
  await db._fileStore.close();
  rmSync(dir, { recursive: true, force: true });
}
console.log("st-preset-export: ok");
