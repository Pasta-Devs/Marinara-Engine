// Feature-discoverability panel, Dec 6 (owner calls, team "callsB"): a merged Narrator reply shows only the pictures
// of the characters who do something in it (p2-11, #8762), and Professor Mari's to-do list says where a run that
// ended stopped instead of keeping a step "In progress" forever (m-10).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { actingMergedCharacterIds } from "../../../packages/client/src/components/chat/merged-avatar-roster.js";
import { mariTodoStoppedAt } from "../../../packages/client/src/components/chat/mari/MariTodoList.js";

const source = (path: string) =>
  readFileSync(new URL(path, new URL("../../../packages/client/src/", import.meta.url)), "utf8");
const en = JSON.parse(source("localization/locales/en.json")) as Record<string, string>;

// p2-11: named in speaker tags, "Name:" lines or the prose; a first name stands for the whole name.
const names = new Map([
  ["iris", "Iris"],
  ["bram", "Bram Holloway"],
  ["cat", "Cat"],
  ["butler", "The Butler"],
]);
const nameOf = (id: string) => names.get(id);
const roster = ["iris", "bram", "cat", "butler"];
assert.deepEqual(actingMergedCharacterIds('<speaker="Iris">Hello.</speaker>', roster, nameOf), ["iris"]);
assert.deepEqual(actingMergedCharacterIds("Bram: Morning.\nIris: Tea?", roster, nameOf), ["iris", "bram"]);
assert.deepEqual(actingMergedCharacterIds("Bram pours the tea while the rain falls.", roster, nameOf), ["bram"]);
assert.deepEqual(
  actingMergedCharacterIds("The rain falls on the empty street. A category of silence.", roster, nameOf),
  [],
  "only whole words count, and a title word (The) names nobody: the narrator picture then",
);
assert.deepEqual(actingMergedCharacterIds("The Butler bows.", roster, nameOf), ["butler"], "a full name with a title");
assert.deepEqual(actingMergedCharacterIds("", roster, nameOf), [], "an empty reply (stream start) names nobody");
assert.deepEqual(actingMergedCharacterIds("Iris waves.", ["unknown", "iris"], nameOf), ["iris"], "no name, no match");

const message = source("components/chat/ChatMessage.tsx");
assert.match(
  message,
  /actingMergedCharacterIds\(message\.content, mergedRosterIds, \(id\) => characterMap\?\.get\(id\)\?\.name\)/u,
  "the merged reply's pictures come from the members its text names",
);
assert.match(
  message,
  /if \(mergedNobodyActs\) \{\s*return \[\{ id: "narrator", name: "", url: NARRATOR_TILE_URL/u,
  "nobody named: the neutral narrator picture, not everyone's faces",
);
assert.equal(message.match(/alt=\{avatar\.name \|\| localizeUi\("ui\.chat\.chatmessage\.narrator"\)\}/gu)?.length, 3);

// m-10: a run that ended (finished, stopped, failed) on a step in progress stopped there; a pause for approval did not.
const todos = [
  { content: "Read the card", status: "completed" as const },
  { content: "Write the lorebook", status: "in_progress" as const },
  { content: "Link it", status: "pending" as const },
];
assert.equal(mariTodoStoppedAt(todos, { running: false, awaitingApproval: false }), 1, "ended: stopped at step 2");
assert.equal(mariTodoStoppedAt(todos, { running: true, awaitingApproval: false }), null, "still running");
assert.equal(mariTodoStoppedAt(todos, { running: false, awaitingApproval: true }), null, "waiting for approval");
assert.equal(
  mariTodoStoppedAt(
    todos.map((todo) => ({ ...todo, status: "completed" as const })),
    { running: false, awaitingApproval: false },
  ),
  null,
  "a finished list has nothing stopped",
);
assert.equal(en["ui.chat.homeprofessormarichat.todo.stoppedAt"], "Stopped at {{at}} of {{total}}");
assert.equal(en["ui.chat.homeprofessormarichat.todo.status.stopped"], "Stopped");
const chat = source("components/chat/HomeProfessorMariChat.tsx");
assert.match(
  chat,
  /awaitingApproval=\{pendingChangeReviews\.length > 0 \|\| pendingDeferredMutations\}/u,
  "a run paused for approval keeps its step in progress",
);

console.log("discoverability-dec6-calls-b regression passed");
