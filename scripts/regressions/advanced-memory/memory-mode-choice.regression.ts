// Feature discoverability panel (Dec 2026, p2-02): Enable Memory Recall and Advanced Memory Recall turned each other
// off silently. Memory is now one choice, Off / Simple / Advanced, read from and written to the same stored fields
// (enableMemoryRecall, advancedMemory.enabled), so existing chats keep their state and nothing is migrated.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryModeOf, memoryModeSaves, type MemoryModeState } from "../../../packages/client/src/lib/memory-mode.js";

const roleplay = (patch: Partial<MemoryModeState> = {}): MemoryModeState => ({
  advancedAvailable: true,
  advancedEnabled: false,
  enableMemoryRecall: undefined,
  simpleByDefault: false,
  ...patch,
});
const conversation = (patch: Partial<MemoryModeState> = {}): MemoryModeState => ({
  advancedAvailable: false,
  advancedEnabled: false,
  enableMemoryRecall: undefined,
  simpleByDefault: true,
  ...patch,
});

// Existing chats read as they behaved.
assert.equal(memoryModeOf(roleplay()), "off", "a Roleplay with Memory Recall unset and no active scene");
assert.equal(memoryModeOf(roleplay({ simpleByDefault: true })), "simple", "an active scene recalls by default");
assert.equal(memoryModeOf(roleplay({ enableMemoryRecall: true })), "simple");
assert.equal(memoryModeOf(roleplay({ advancedEnabled: true })), "advanced");
assert.equal(
  memoryModeOf(roleplay({ advancedEnabled: true, enableMemoryRecall: true })),
  "advanced",
  "an older chat with both on reads as Advanced, the one a reply uses",
);
assert.equal(memoryModeOf(conversation()), "simple", "Conversation recalls by default");
assert.equal(memoryModeOf(conversation({ enableMemoryRecall: false })), "off");
assert.equal(
  memoryModeOf(conversation({ advancedEnabled: true })),
  "simple",
  "Advanced is not offered in Conversation, so a stray flag does not count",
);

// Each pick writes only the fields the old switches wrote.
assert.deepEqual(memoryModeSaves("simple", roleplay()), { enableMemoryRecall: true });
assert.deepEqual(memoryModeSaves("advanced", roleplay()), { advancedEnabled: true });
assert.deepEqual(memoryModeSaves("advanced", conversation()), {}, "no Advanced outside Roleplay and Game");
assert.deepEqual(memoryModeSaves("simple", roleplay({ advancedEnabled: true })), { enableMemoryRecall: true });
assert.deepEqual(memoryModeSaves("off", roleplay({ enableMemoryRecall: true })), { enableMemoryRecall: false });
assert.deepEqual(
  memoryModeSaves("off", roleplay({ advancedEnabled: true, enableMemoryRecall: false })),
  { advancedEnabled: false },
  "Off from Advanced leaves a Memory Recall already off alone",
);
assert.deepEqual(
  memoryModeSaves("off", roleplay({ advancedEnabled: true, simpleByDefault: true })),
  { advancedEnabled: false, enableMemoryRecall: false },
  "Off from Advanced also writes Memory Recall off when unset could mean on",
);
assert.deepEqual(memoryModeSaves("off", conversation()), { enableMemoryRecall: false });
assert.deepEqual(memoryModeSaves("simple", conversation()), {}, "the picked mode writes nothing");

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const en = JSON.parse(read("packages/client/src/localization/locales/en.json")) as Record<string, string>;
assert.equal(en["chat.memoryMode.label"], "Memory");
assert.deepEqual(
  ["off", "simple", "advanced"].map((option) => en[`chat.memoryMode.${option}`]),
  ["Off", "Simple", "Advanced"],
);
for (const gone of ["ui.chat.chatsettingsdrawer.enableMemoryRecall", "chat.memoryRecall.enableEitherOrDescription"])
  assert.equal(en[gone], undefined, `${gone} is gone with its switch`);

const doc = read("docs/agents/memory.md");
assert.ok(!doc.includes("Enable Memory Recall"), "memory.md names the choice, not the old switch");
assert.ok(doc.includes("**Memory** is **Off**, **Simple** or **Advanced**"));

console.log("memory-mode-choice: ok");
