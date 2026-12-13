import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { DISCOVERY_TRAILS } from "../../../packages/shared/src/constants/discovery-trails.js";
import {
  THINGS_TO_TRY_BY_ID,
  THINGS_TO_TRY_TASKS,
  finishedTrails,
  isTaskUnlocked,
  pickNextTasks,
  coreTaskNeeded,
  rankTrails,
} from "../../../packages/client/src/lib/things-to-try.js";

// The runner starts regressions in packages/server, so guides are found from this file.
const docs = (file: string) => new URL(`../../../docs/${file}`, import.meta.url);

// Home "Things to try": every task is real, chains only point backwards, and the widget picks sensibly.
// QC panel 8 (O-07): trimmed to 107; the cut tasks' features stay in the Docs.
assert.equal(THINGS_TO_TRY_TASKS.length, 107, "107 tasks");
assert.equal(THINGS_TO_TRY_BY_ID.size, THINGS_TO_TRY_TASKS.length, "task ids are unique");
for (const id of ["X8", "Gm10", "G5", "G9", "V4", "V11", "S10", "Gm7", "X7", "KW2", "KW6", "KR2", "KR3"])
  assert.ok(!THINGS_TO_TRY_BY_ID.has(id), `${id} stays cut`);
// Library look and Backgrounds and weather were folded into Your workspace and Themes.
assert.equal(THINGS_TO_TRY_BY_ID.get("KL1")?.trail, "workspace");
assert.equal(THINGS_TO_TRY_BY_ID.get("KR1")?.trail, "themes");

const partOf = new Map<string, string>(DISCOVERY_TRAILS.map((trail) => [trail.id, trail.part]));
for (const task of THINGS_TO_TRY_TASKS) {
  assert.ok(existsSync(docs(task.guide.split("#")[0]!)), `${task.id}: its guide exists (${task.guide})`);
  for (const group of task.after) {
    for (const id of group) {
      const before = THINGS_TO_TRY_BY_ID.get(id);
      assert.ok(before, `${task.id}: builds on a real task (${id})`);
      // Engine tasks never depend on layout-only ones, so the engine part ports to staging alone.
      if (partOf.get(task.trail) === "engine") {
        assert.equal(partOf.get(before.trail), "engine", `${task.id} (engine) builds only on engine tasks, not ${id}`);
      }
    }
  }
}

// No cycles: every task can be reached by doing tasks in some order.
const reachable = new Set<string>();
for (let changed = true; changed;) {
  changed = false;
  for (const task of THINGS_TO_TRY_TASKS) {
    if (!reachable.has(task.id) && isTaskUnlocked(task, reachable)) {
      reachable.add(task.id);
      changed = true;
    }
  }
}
assert.equal(reachable.size, THINGS_TO_TRY_TASKS.length, "every task can be unlocked");

// Touch-screen passages point at a real heading.
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\-\s]/gu, "")
    .replace(/\s/gu, "-");
// So do the guide sections Show me opens at (QC panel 8, V-13).
const passages = THINGS_TO_TRY_TASKS.flatMap((entry) =>
  [entry.touchGuide, entry.guide.includes("#") ? entry.guide : undefined]
    .filter((target): target is string => !!target)
    .map((target) => ({ id: entry.id, target })),
);
assert.ok(passages.length > 60, "most tasks open their guide at the section");
for (const { id, target } of passages) {
  const [file, anchor] = target.split("#");
  const headings = readFileSync(docs(file!), "utf8")
    .split("\n")
    .filter((line) => /^#{2,3} /u.test(line))
    .map((line) => slug(line.replace(/^#+ /u, "")));
  assert.ok(headings.includes(anchor!), `${id}: its passage exists (${target})`);
}

// Panel Nov 30 (AU-21, CA-12, ST-16): Core is what a new person needs first, in order, and Home widgets and the
// Chat settings layout wait for later trails. Ids never change, since progress is stored by id.
const core = THINGS_TO_TRY_TASKS.filter((task) => task.trail === "core").map((task) => task.id);
assert.deepEqual(core, ["C1", "P2", "C12", "P3", "C2", "C3", "C5", "C6", "C8", "C9", "C7"]);
assert.equal(THINGS_TO_TRY_BY_ID.get("C4")?.trail, "game", "Start a Game opens the Game trail");
assert.equal(THINGS_TO_TRY_BY_ID.get("C10")?.trail, "workspace");
assert.equal(THINGS_TO_TRY_BY_ID.get("C11")?.trail, "workspace");
assert.ok(THINGS_TO_TRY_BY_ID.get("C12")?.optional, "the SillyTavern import is optional");
// Swipe and edit tick themselves; search's Show me opens search, Start a Game starts one.
assert.equal(THINGS_TO_TRY_BY_ID.get("C5")?.done, "app");
assert.equal(THINGS_TO_TRY_BY_ID.get("C6")?.done, "app");
assert.equal(THINGS_TO_TRY_BY_ID.get("C8")?.show?.kind, "search");
assert.equal(THINGS_TO_TRY_BY_ID.get("C9")?.show?.kind, "search");
assert.deepEqual(THINGS_TO_TRY_BY_ID.get("C4")?.show, { kind: "start-chat", mode: "game" });
// Semantic search builds on an embedding model, not a Decision model.
assert.deepEqual(THINGS_TO_TRY_BY_ID.get("L7")?.after, [["L1"], ["M10"]]);
assert.ok(THINGS_TO_TRY_BY_ID.get("C8")?.title.includes("{{keys}}"), "the search shortcut follows the keyboard");

// A brand-new user starts on Core, and only on tasks with nothing before them: connect, find a character, and the
// SillyTavern import where a SillyTavern user sees it at once.
const fresh = pickNextTasks(new Set(), new Set(), rankTrails(null, null));
assert.deepEqual(
  fresh.map((task) => task.id),
  ["C1", "P2", "C12"],
);
assert.ok(
  fresh.every((task) => task.after.length === 0),
  "nothing locked is offered",
);
// Core's open tasks fill the widget before other trails.
assert.deepEqual(
  pickNextTasks(new Set(["C1", "P2"]), new Set(["C12"]), rankTrails(null, null)).map((task) => task.id),
  ["P3", "C2", "C3"],
);

// Panel p1-14: someone who made their own character and is already chatting is not told to find a character or
// to import from SillyTavern; both stay in See all.
{
  const chatting = new Set(["C1", "P1", "C2", "C3"]);
  const picks = pickNextTasks(chatting, new Set(), rankTrails(null, null)).map((task) => task.id);
  assert.ok(
    !picks.includes("P2") && !picks.includes("C12"),
    `covered core tasks are not suggested: ${picks.join(",")}`,
  );
  assert.equal(coreTaskNeeded(THINGS_TO_TRY_BY_ID.get("P2")!, new Set()), true, "a new person still sees them");
}

// The trail of the mode used most moves up, and a trail just worked on leads.
assert.equal(rankTrails({ conversation: 9, roleplay: 1, game: 0 }, null)[1], "conversation");
assert.equal(rankTrails({ conversation: 0, roleplay: 4, game: 1 }, "gallery")[0], "gallery");

// Skipped and done tasks never show; once Core is done, picks mix trails.
const done = new Set([...core, "P1"]);
const next = pickNextTasks(done, new Set(["C4"]), rankTrails(null, null));
assert.ok(next.every((task) => !done.has(task.id) && task.id !== "C4"));
assert.ok(new Set(next.map((task) => task.trail)).size > 1, "the three picks come from different trails");

// Finishing a trail is every task in it, except optional ones.
assert.deepEqual(finishedTrails(new Set(core)), ["core"]);
assert.deepEqual(finishedTrails(new Set(core.filter((id) => id !== "C12"))), ["core"], "C12 is not needed");
assert.deepEqual(finishedTrails(new Set(core.slice(1))), []);

// A phone gesture is offered only on a touch screen, and a computer doesn't need it to finish its trail (V-23).
{
  const workspace = THINGS_TO_TRY_TASKS.filter((task) => task.trail === "workspace").map((task) => task.id);
  const allButPhone = new Set([...workspace.filter((id) => id !== "KW7"), "C2", "C3", "P1", "P6"]);
  assert.ok(finishedTrails(allButPhone, false).includes("workspace"), "a computer finishes Your workspace without it");
  assert.ok(!finishedTrails(allButPhone, true).includes("workspace"), "a phone still has it to do");
  const ready = new Set(["KW1", "C2", "C3"]);
  const onlyWorkspace = rankTrails(null, "workspace");
  const desk = pickNextTasks(ready, new Set(), onlyWorkspace, 500, false).map((task) => task.id);
  const phone = pickNextTasks(ready, new Set(), onlyWorkspace, 500, true).map((task) => task.id);
  assert.ok(!desk.includes("KW7") && phone.includes("KW7"), "KW7 is suggested on a phone only");
}
console.log("things to try: OK");

// Saved-data ticks (panel Nov 30, AU/NB-8/TB-12): Professor Mari's own chat, the default black background, an empty
// lorebook entry and a Game whose world was never made don't count; a real chat, picture, entry and world do.
{
  const schema = await import("../../../packages/server/src/db/schema/index.js");
  const { createDiscoveryProgressService } =
    await import("../../../packages/server/src/services/discovery/discovery-progress.service.js");
  const progressFor = async (rows: Map<unknown, unknown[]>) => {
    const db = { select: () => ({ from: (table: unknown) => Promise.resolve(rows.get(table) ?? []) }) };
    return createDiscoveryProgressService(db as never).progress();
  };
  // Started means talked in (her call, Nov 30): a chat counts once its last message came well after it was made.
  const talked = { createdAt: "2026-11-30T10:00:00.000Z", lastMessageAt: "2026-11-30T10:05:00.000Z" };
  const greetingOnly = { createdAt: "2026-11-30T10:00:00.000Z", lastMessageAt: "2026-11-30T10:00:01.000Z" };
  const chat = (mode: string, metadata: Record<string, unknown>, times: Record<string, string | null> = talked) => ({
    id: `${mode}-${Object.keys(metadata).join("-")}`,
    mode,
    ...times,
    metadata: JSON.stringify(metadata),
    characterIds: "[]",
    personaId: null,
    personaCharacterId: null,
    connectedChatId: null,
  });
  const falseTicks = await progressFor(
    new Map<unknown, unknown[]>([
      [
        schema.chats,
        [
          chat("conversation", { internalAssistant: "professor-mari" }),
          chat("roleplay", { background: "/api/backgrounds/file/Black.jpg", setupPending: true }),
          chat("game", { gameSessionStatus: "setup" }),
        ],
      ],
      [schema.lorebookEntries, [{ content: "  ", keys: "[]" }]],
    ]),
  );
  for (const id of ["C2", "C3", "C4", "R1", "L1"]) {
    assert.ok(!falseTicks.done.includes(id), `${id} doesn't tick from data that isn't the person's own`);
  }
  assert.deepEqual(
    falseTicks.modes,
    { conversation: 0, roleplay: 0, game: 0 },
    "Mari's chat and drafts aren't counted",
  );

  // Made but never talked in (only the greeting was written): the chat counts for its mode, but C2/C3 wait for a reply.
  const greetingTicks = await progressFor(
    new Map<unknown, unknown[]>([
      [schema.chats, [chat("conversation", {}, greetingOnly), chat("roleplay", {}, greetingOnly)]],
    ]),
  );
  for (const id of ["C2", "C3"]) {
    assert.ok(!greetingTicks.done.includes(id), `${id} doesn't tick from a chat nobody talked in`);
  }

  // A chat written all at once (imported or seeded) with a real exchange in it counts as talked in (p5-02).
  const importedTicks = await progressFor(
    new Map<unknown, unknown[]>([[schema.chats, [{ ...chat("roleplay", {}, greetingOnly), messageCount: 30 }]]]),
  );
  assert.ok(importedTicks.done.includes("C3"), "a 30-message Roleplay ticks C3 even when its times are close");

  const realTicks = await progressFor(
    new Map<unknown, unknown[]>([
      [
        schema.chats,
        [
          chat("conversation", {}),
          chat("roleplay", { background: "/api/backgrounds/file/Forest.jpg" }),
          chat("game", { gameWorldOverview: "A drowned city." }),
          chat("roleplay", { importFingerprint: "abc" }),
        ],
      ],
      [schema.lorebookEntries, [{ content: "", keys: '["sword"]' }]],
      [schema.apiConnections, [{ provider: "openai", embeddingModel: "text-embedding-3-small", pinnedModels: "[]" }]],
      [schema.characters, [{ id: "p", library: "persona", data: "{}" }]],
    ]),
  );
  for (const id of ["C2", "C3", "C4", "C12", "R1", "L1", "M10", "P3"]) {
    assert.ok(realTicks.done.includes(id), `${id} ticks from real saved data`);
  }
}
console.log("things to try (saved data): OK");
