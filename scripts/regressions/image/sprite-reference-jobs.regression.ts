// The sprite window sends each reference picture's job (likeness, outfit, pose, style…) like Create with AI, and the
// prompt says what each picture is for: as a sentence on prose connections, in the full-body reference contract, and
// not at all on tag connections (NovelAI), which can't read a sentence.
import assert from "node:assert/strict";
import {
  buildFullBodyReferenceContract,
  spriteReferenceRoleNotes,
} from "../../../packages/server/src/services/sprites/sprite-prompts.js";

assert.equal(
  spriteReferenceRoleNotes(["likeness", "style"], false),
  "Reference pictures: picture 1 shows the face and look of the character; picture 2 shows the art style and colours to match.",
);
assert.equal(spriteReferenceRoleNotes(["likeness", "style"], true), "", "tag prompts carry no sentence");
assert.equal(spriteReferenceRoleNotes(undefined, false), "", "no jobs, no sentence");
assert.equal(spriteReferenceRoleNotes(["other"], false), "", "only general pictures: nothing to say");

const contract = buildFullBodyReferenceContract([
  { kind: "neutral-full-body" },
  { kind: "identity", job: "likeness" },
  { kind: "identity", job: "outfit" },
  { kind: "identity", job: "pose" },
  { kind: "identity" },
]);
assert.match(contract, /Reference image 2 is an additional identity reference/u);
assert.match(contract, /Reference image 3 shows the outfit to wear/u);
assert.match(contract, /Reference image 4 shows the pose to copy/u);
assert.match(
  contract,
  /Reference image 5 is an additional identity reference/u,
  "a picture without a job stays identity",
);
