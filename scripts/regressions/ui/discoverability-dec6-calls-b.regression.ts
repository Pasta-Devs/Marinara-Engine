// Feature-discoverability panel, Dec 6 (owner calls, team "callsB"): a merged Narrator reply shows only the pictures
// of the characters who do something in it (p2-11, #8762), and Professor Mari's to-do list says where a run that
// ended stopped instead of keeping a step "In progress" forever (m-10).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  actingMergedCharacterIds,
  mergedReplyCharacters,
  mergedReplyPictures,
} from "../../../packages/client/src/components/chat/merged-avatar-roster.js";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const realWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("zustand persist")) return;
  realWarn(...args);
};
const clientRequire = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = clientRequire("react");
(globalThis as { React?: unknown }).React = React;
const { renderToStaticMarkup } = clientRequire("react-dom/server");
const { I18nextProvider } = await import("../../../packages/client/node_modules/react-i18next/dist/es/index.js");
const { MariTodoList, mariTodoStoppedAt } =
  await import("../../../packages/client/src/components/chat/mari/MariTodoList.js");
const { mariAwaitingApproval, mariHasDeferredMutations } =
  await import("../../../packages/client/src/components/chat/mari/mari-chat-helpers.js");
const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
const i18n = clientRequire("i18next").createInstance();
await i18n.init({ lng: "en", keySeparator: false, nsSeparator: false, resources: { en: { translation: en } } });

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

// The merged reply pictures the members its text names; naming nobody shows the neutral narrator picture, not
// everyone's faces. A reply that is not a merged Narrator reply keeps its whole roster.
const replyOf = (content: string, isMergedGroup = true, referencedIds: string[] = []) =>
  mergedReplyCharacters({ isMergedGroup, content, rosterIds: roster, referencedIds, nameOf });
assert.deepEqual(replyOf("Bram: Morning.\nIris: Tea?"), { ids: ["iris", "bram"], nobodyActs: false });
assert.deepEqual(replyOf("Iris waves.", true, ["guest"]), { ids: ["iris", "guest"], nobodyActs: false });
assert.deepEqual(replyOf("The rain falls."), { ids: [], nobodyActs: true });
assert.deepEqual(replyOf("The rain falls.", false), { ids: roster, nobodyActs: false });
const picturesOf = (
  reply: { ids: string[]; nobodyActs: boolean },
  { withPictures = ["iris", "bram"], cycle = true }: { withPictures?: string[]; cycle?: boolean } = {},
) =>
  mergedReplyPictures({
    ...reply,
    cycle,
    pictureOf: (id) => (withPictures.includes(id) ? `face:${nameOf(id)}` : null),
    initialsOf: (id) => `initials:${nameOf(id)}`,
    narrator: () => "narrator",
  });
assert.deepEqual(picturesOf(replyOf("Iris waves at Bram.")), ["face:Iris", "face:Bram Holloway"]);
assert.deepEqual(picturesOf(replyOf("The rain falls.")), ["narrator"], "nobody named: the narrator picture");
assert.deepEqual(picturesOf(replyOf("Cat purrs.")), ["initials:Cat"], "no picture: initials, never another face");
assert.deepEqual(picturesOf(replyOf("Cat purrs."), { cycle: false }), ["narrator"]);
assert.ok(en["ui.chat.chatmessage.narrator"], "the narrator picture's name");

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
const drawTodos = (props: { running: boolean; awaitingApproval: boolean }) =>
  renderToStaticMarkup(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(MariTodoList, { todos, stale: false, ...props }),
    ),
  ) as string;
const ended = drawTodos({ running: false, awaitingApproval: false });
assert.match(ended, /Stopped at 2 of 3/u, "the header says where the run stopped");
assert.match(
  ended,
  /data-status="stopped"[^>]*>[\s\S]*?Stopped: <\/span><span class="mari-todo__text">Write the lorebook/u,
);
const paused = drawTodos({ running: false, awaitingApproval: true });
assert.doesNotMatch(paused, /Stopped/u, "a run paused for approval keeps its step in progress");
assert.match(paused, /data-status="in_progress"/u);

// A run is paused for approval while a change waits for review, or while her last reply held changes back.
const held = { role: "assistant" as const, extra: { mariDeferredMutations: true } };
const deferred = (overrides: Partial<Parameters<typeof mariHasDeferredMutations>[0]> = {}) =>
  mariHasDeferredMutations({
    chatId: "c1",
    loadedMessagesChatId: "c1",
    isBusy: false,
    lastMessage: held as never,
    ...overrides,
  });
assert.equal(deferred(), true);
assert.equal(deferred({ isBusy: true }), false, "a busy run has not paused");
assert.equal(deferred({ loadedMessagesChatId: "c2" }), false, "another chat's reply does not count");
assert.equal(deferred({ lastMessage: { role: "assistant", extra: {} } as never }), false);
assert.equal(mariAwaitingApproval([{ id: "a1" }], false), true, "a change to review");
assert.equal(mariAwaitingApproval([], deferred()), true, "changes held back");
assert.equal(mariAwaitingApproval([], false), false);
assert.equal(
  mariTodoStoppedAt(todos, { running: false, awaitingApproval: mariAwaitingApproval([], deferred()) }),
  null,
  "held changes keep the step in progress",
);

console.log("discoverability-dec6-calls-b regression passed");
