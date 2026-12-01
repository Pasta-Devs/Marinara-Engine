// Ctrl+K: a preset found by typing reads "Switch this chat to this preset", and only the chat's own preset reads
// "This chat's preset now" (it used to say "Preset for this chat" for every preset, as if it were set).
import assert from "node:assert/strict";
import { buildOmnibarChatControlResults } from "../../../packages/client/src/lib/omnibar-results.js";
import { buildChoiceOptionResults } from "../../../packages/client/src/lib/omnibar-choice-rows.js";

const t = (_key: string, fallback: string) => fallback;
const rows = buildOmnibarChatControlResults({
  activeChat: { id: "chat", connectionId: null, promptPresetId: null, personaId: null, metadata: "{}" },
  activeChatId: "chat",
  connections: [],
  patchChat: () => {},
  patchChatMetadata: () => {},
  resources: [
    { kind: "preset", id: "story", name: "Storyteller" },
    { kind: "preset", id: "plain", name: "Plain" },
  ],
  t,
} as unknown as Parameters<typeof buildOmnibarChatControlResults>[0]);
const preset = rows.find((row) => row.id === "control:chat-preset");
assert(preset, "the chat preset control is offered");
const options = buildChoiceOptionResults(preset);
const label = (title: string) => options.find((option) => option.title === title)?.contextLabel;
assert.equal(label("Storyteller"), "Switch this chat to this preset");
assert.equal(label("None"), "This chat's preset now");
assert.ok(
  options.every((option) => option.description === "Preset for this chat"),
  "the control name stays searchable",
);
console.log("omnibar-chat-choice-labels regression passed");
