import assert from "node:assert/strict";
import { agentLorebookAttachmentsSchema } from "../../packages/shared/src/schemas/chat.schema.js";
import type { Chat } from "../../packages/shared/src/types/chat.js";
import { normalizeTranslatorSettings } from "../../packages/shared/src/utils/translator-defaults.js";
import {
  captureChatWizardDefaults,
  remapChatWizardDefaultsChoices,
  reusableChatWizardDefaults,
  wizardDefaultsMetadataPatch,
} from "../../packages/client/src/lib/chat-wizard-defaults.js";

const chat = {
  name: "Saved setup",
  connectionId: "connection",
  characterIds: '["a","b","a"]',
  metadata: JSON.stringify({
    activeLorebookIds: ["lore"],
    agentLorebookAttachments: { writer: { enabled: true, lorebookId: "reference" } },
    activeAgentIds: ["agent"],
    chatBackground: "/image.png",
    presetChoices: { path: "left" },
    authorNotes: "Wizard defaults still carry the note",
    authorNotesDepth: 2,
    spriteCharacterIds: ["a"],
    conversationSetupComplete: true,
    autoTranslate: false,
    translationConnectionId: "",
    summary: "generated history",
    advancedMemory: {
      enabled: true,
      maxContextTokens: 12000,
      knowledgeStarts: { a: "source-chat-message" },
      knowledgeConfirmed: true,
    },
    advancedMemoryState: { status: "running", id: "source-chat-job" },
  }),
} as unknown as Chat;
const saved = captureChatWizardDefaults(chat, { autonomousMessages: false, characterCommands: true });
assert.ok(!Object.hasOwn(saved, "name"), "Reusable setup must not capture the conversation name");
assert.deepEqual(saved.characterIds, ["a", "b"]);
assert.equal(saved.connectionId, "connection");
assert.equal(saved.personaId, null);
assert.deepEqual(saved.metadata.activeLorebookIds, ["lore"]);
assert.deepEqual(saved.metadata.agentLorebookAttachments, { writer: { enabled: true, lorebookId: "reference" } });
const savedBeforeReuse = structuredClone(saved);
const reusable = reusableChatWizardDefaults(saved);
assert(
  !Object.hasOwn(reusable.metadata, "agentLorebookAttachments"),
  "saving/applying reusable mode defaults omits per-chat bindings",
);
assert.deepEqual(
  reusable.metadata.activeLorebookIds,
  ["lore"],
  "the independent chat-wide lorebook setup remains reusable",
);
assert.deepEqual(saved, savedBeforeReuse, "reusable filtering never mutates the full same-chat reset snapshot");
for (const binding of [null, {}, { disabled: { enabled: false, lorebookId: "reference" } }])
  assert(
    !Object.hasOwn(
      reusableChatWizardDefaults({ ...saved, metadata: { agentLorebookAttachments: binding } }).metadata,
      "agentLorebookAttachments",
    ),
  );
assert.deepEqual(saved.metadata.presetChoices, { path: "left" });
// Settings profiles leave the Author's Notes out (#8957); wizard defaults keep them as before.
assert.equal(saved.metadata.authorNotes, "Wizard defaults still carry the note");
assert.equal(saved.metadata.authorNotesDepth, 2);
assert.equal(saved.metadata.autonomousMessages, false);
assert.equal(saved.metadata.autoTranslate, false, "Explicit saved wizard toggles override global translator defaults");
assert.equal(saved.metadata.translationConnectionId, "");
assert.ok(!Object.hasOwn(saved.metadata, "conversationSetupComplete"));
assert.ok(!Object.hasOwn(saved.metadata, "summary"));
assert.ok(!Object.hasOwn(saved.metadata, "advancedMemoryState"));
const memoryDefaults = saved.metadata.advancedMemory as Record<string, unknown>;
assert.equal(memoryDefaults.enabled, true);
assert.equal(memoryDefaults.maxContextTokens, 12000);
assert.deepEqual(memoryDefaults.knowledgeStarts, {});
assert.equal(memoryDefaults.knowledgeConfirmed, false);
const initial = captureChatWizardDefaults({ ...chat, name: "Fresh", metadata: {} });
const reset = wizardDefaultsMetadataPatch(saved, initial);
assert.equal(reset.autonomousMessages, null);
assert.equal(reset.activeLorebookIds, null);
assert.equal(reset.authorNotes, null, "resetting wizard defaults still clears a note they applied");
assert.equal(reset.authorNotesDepth, null);
assert.deepEqual(reset.agentLorebookAttachments, { writer: { enabled: false, lorebookId: null } });
assert(agentLorebookAttachmentsSchema.safeParse(reset.agentLorebookAttachments).success);
const restored = wizardDefaultsMetadataPatch(saved, {
  ...initial,
  metadata: { agentLorebookAttachments: { writer: { enabled: true, lorebookId: "original-reference" } } },
});
assert.deepEqual(restored.agentLorebookAttachments, {
  writer: { enabled: true, lorebookId: "original-reference" },
});
assert.equal(Object.hasOwn(wizardDefaultsMetadataPatch(initial, initial), "agentLorebookAttachments"), false);
for (const raw of ["{broken", "null", "[]", "42"]) {
  const invalid = captureChatWizardDefaults({ ...chat, metadata: raw, characterIds: raw } as unknown as Chat);
  assert.deepEqual(invalid.metadata, {});
  assert.deepEqual(invalid.characterIds, []);
}
console.log("Wizard snapshots preserve setup choices, reset defaults, and tolerate malformed legacy data.");

// Restore defaults moved the built-in preset's stored selections on the server; the tab moves its copy the same way.
const stockDefaults = {
  ...initial,
  promptPresetId: "stock",
  metadata: { presetChoices: { guidelines: "Old SFW", style: ["Old A", "Kept"], length: "", tone: "Old SFW" } },
};
const otherDefaults = { ...initial, promptPresetId: "other", metadata: { presetChoices: { guidelines: "Old SFW" } } };
const choiceRemaps: Array<[string, Array<[string, string]>]> = [
  ["guidelines", [["Old SFW", "New SFW"]]],
  ["style", [["Old A", "New A"]]],
  ["length", [["", "Never OFF"]]],
];
const moved = remapChatWizardDefaultsChoices(
  { roleplay: stockDefaults, conversation: otherDefaults },
  "stock",
  choiceRemaps,
);
assert.deepEqual(moved?.roleplay?.metadata.presetChoices, {
  guidelines: "New SFW",
  style: ["New A", "Kept"],
  length: "",
  tone: "Old SFW",
});
assert.equal(moved?.conversation, otherDefaults, "setup defaults on another preset stay as they are");
assert.deepEqual(stockDefaults.metadata.presetChoices.style, ["Old A", "Kept"], "the tab's copy is not mutated");
assert.equal(remapChatWizardDefaultsChoices({ roleplay: stockDefaults }, "stock", []), null);
assert.equal(remapChatWizardDefaultsChoices({ conversation: otherDefaults }, "stock", choiceRemaps), null);
console.log("Restore defaults moves the tab's saved setup defaults to the rewritten option text.");

assert.deepEqual(
  normalizeTranslatorSettings({
    translationProvider: "ai",
    translationTargetLang: "Polish",
    translationInputTargetLang: "",
    translationPrompt: "Legacy {{targetLanguage}} prompt",
    translationOutputPrompt: null,
    translationConnectionId: "",
    autoTranslate: false,
    translateInput: "true",
    summary: "Must stay with this chat",
  }),
  {
    translationProvider: "ai",
    translationConnectionId: "",
    translationTargetLang: "Polish",
    translationInputTargetLang: "",
    translationOutputTargetLang: "Polish",
    translationPrompt: "Legacy {{targetLanguage}} prompt",
    translationInputPrompt: "Legacy {{targetLanguage}} prompt",
    translationOutputPrompt: null,
    autoTranslate: false,
  },
);
for (const value of [undefined, "{broken", "[]", "42", { translationProvider: "unknown" }]) {
  assert.deepEqual(normalizeTranslatorSettings(value), {});
}
