// QC panel 6, editors team: behaviour of the character, lorebook and preset editors.
import assert from "node:assert/strict";

const { presetDraftOpsChangeSomething } = await import("../../../packages/client/src/lib/preset-draft-ops.js");

// p2-10: a prompt section switched off and on again leaves the preset as saved, so nothing is unsaved.
const saved = {
  preset: { id: "p1", sectionOrder: JSON.stringify(["s1", "s2"]), groupOrder: "[]" },
  sections: [
    { id: "s1", name: "Main Prompt", enabled: "true" },
    { id: "s2", name: "Style", enabled: "false" },
  ],
  groups: [],
  choiceBlocks: [],
};
assert.equal(presetDraftOpsChangeSomething(saved, []), false);
assert.equal(
  presetDraftOpsChangeSomething(saved, [{ kind: "updateSection", id: "s1", patch: { enabled: false } }]),
  true,
  "switched off is a change",
);
assert.equal(
  presetDraftOpsChangeSomething(saved, [{ kind: "updateSection", id: "s1", patch: { enabled: true } }]),
  false,
  "switched off and on again (merged into one op) is no change",
);
console.log("editors qc6: OK");
