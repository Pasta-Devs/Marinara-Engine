import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ACHIEVEMENT_DEFINITION_BY_ID,
  ACHIEVEMENT_DIRECT_EVENT_IDS,
} from "../../../packages/shared/src/constants/achievements.js";
import {
  DISCOVERY_TRAILS,
  GUIDE_QUEST_GROUPS,
  guideQuestAchievementEvent,
} from "../../../packages/shared/src/constants/discovery-trails.js";
import {
  AI_BASICS_QUESTS,
  AI_BASICS_SETUP_ID,
  DEEP_DIVES,
  DEEP_DIVE_GROUPS,
  GUIDE_QUESTS,
  GUIDE_QUEST_BY_ID,
  deepDiveGroupKey,
  finishedGuideQuestGroups,
  guideQuestKey,
  nextBasicsQuest,
  pickDeepDives,
  rankDeepDiveGroups,
} from "../../../packages/client/src/lib/guide-quests.js";

// The runner starts .ts checks in packages/server, so read repo files from the repo root, not the cwd.
const repoRoot = join(import.meta.dirname, "..", "..", "..");

// AI basics and Deep dives: every quest points at a real passage, has its strings, and ranks sensibly.
assert.equal(AI_BASICS_QUESTS.length, 13, "thirteen AI basics quests");
assert.equal(DEEP_DIVES.length, 82, "82 deep dives");
assert.equal(GUIDE_QUEST_BY_ID.size, GUIDE_QUESTS.length, "quest ids are unique");
assert.equal(AI_BASICS_QUESTS.at(-1)?.special, "mari", "the tour ends at Professor Mari");
assert.ok(
  AI_BASICS_QUESTS.some((quest) => quest.special === "setup"),
  "the tour has the optional model setup quest",
);
assert.equal(nextBasicsQuest("AB1")?.id, "AB2");
assert.equal(nextBasicsQuest("AB12"), null);
// Model setup comes right after "where a model runs" (third stop), before the theory (NB-3, AU-19).
assert.equal(AI_BASICS_QUESTS[2]?.id, AI_BASICS_SETUP_ID, "model setup is the third stop");
assert.equal(AI_BASICS_QUESTS[2]?.special, "setup");
assert.equal(nextBasicsQuest("AB2")?.id, AI_BASICS_SETUP_ID);
assert.equal(nextBasicsQuest(AI_BASICS_SETUP_ID)?.id, "AB3");
// Sidecar is for helper jobs: no AI basics card offers it as the way to chat (NB-3).
for (const quest of AI_BASICS_QUESTS)
  assert.ok(!/Built-in model/.test(quest.note + quest.more), `${quest.id} uses the UI name Sidecar`);
// The image-reading stop opens a guide about image reading, not the stickers guide (TB-14).
assert.notEqual(GUIDE_QUEST_BY_ID.get("AB8")?.guide, "conversation/emoji-stickers-gifs.md");

// Show me lands where the switch or job really is (QC panel 8, V-12): Data › Backup & restore, Advanced › Lorebooks,
// the Jobs page.
assert.deepEqual(GUIDE_QUEST_BY_ID.get("DM8")?.show, {
  kind: "target",
  target: { kind: "settings", tab: "advanced", sectionId: "backup-export" },
});
assert.deepEqual(GUIDE_QUEST_BY_ID.get("DL7")?.show, {
  kind: "target",
  target: { kind: "settings", tab: "advanced", sectionId: "features" },
});
assert.deepEqual(GUIDE_QUEST_BY_ID.get("DA4")?.show, { kind: "jobs" });

// Each quest's heading exists in its guide, and its quote sits under that heading.
const plain = (text: string) =>
  text
    .replace(/\*\*|`|<\/?kbd>/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
for (const quest of GUIDE_QUESTS) {
  const lines = readFileSync(join(repoRoot, "docs", quest.guide), "utf8").split("\n");
  let start = 0;
  let end = lines.length;
  if (quest.heading) {
    start = lines.findIndex(
      (line) => /^#{1,6} /.test(line) && plain(line.replace(/^#+ /, "")) === plain(quest.heading),
    );
    assert.ok(start >= 0, `${quest.id}: heading "${quest.heading}" is in ${quest.guide}`);
    const level = lines[start]!.match(/^#+/)![0].length;
    const next = lines.findIndex(
      (line, i) => i > start && /^#{1,6} /.test(line) && line.match(/^#+/)![0].length <= level,
    );
    if (next > 0) end = next;
  }
  if (quest.quote) {
    assert.ok(
      plain(lines.slice(start, end).join(" ")).includes(plain(quest.quote)),
      `${quest.id}: quote "${quest.quote}" is under its heading in ${quest.guide}`,
    );
  }
}

// Every string is in en.json, word for word, and no text looks like markup to the locale checker.
const en = JSON.parse(
  readFileSync(join(repoRoot, "packages/client/src/localization/locales/en.json"), "utf8"),
) as Record<string, string>;
for (const quest of GUIDE_QUESTS) {
  for (const part of ["title", "note", "more"] as const) {
    assert.equal(en[guideQuestKey(quest.id, part)], quest[part], `${quest.id}.${part} is in en.json`);
    assert.ok(!/<[a-z]/i.test(quest[part]), `${quest.id}.${part} has no angle-bracket tags`);
  }
  if (quest.next) assert.equal(en[guideQuestKey(quest.id, "next")], quest.next, `${quest.id}.next is in en.json`);
}
for (const group of DEEP_DIVE_GROUPS) assert.equal(en[deepDiveGroupKey(group.id)], group.name);

// One Explorer achievement per group, reachable from its event, and no clash with trail ids.
const trailIds = new Set<string>(DISCOVERY_TRAILS.map((trail) => trail.id));
for (const group of GUIDE_QUEST_GROUPS) {
  assert.ok(!trailIds.has(group.id), `${group.id} doesn't clash with a Things to try trail`);
  assert.equal(ACHIEVEMENT_DIRECT_EVENT_IDS[guideQuestAchievementEvent(group.id)], `explorer_${group.id}`);
  assert.ok(ACHIEVEMENT_DEFINITION_BY_ID.get(`explorer_${group.id}`), `explorer_${group.id} is defined`);
  assert.ok(en[`achievements.definitions.explorer.${group.id}.title`], `${group.id} achievement title is in en.json`);
  if (group.id !== "deepAll")
    assert.ok(
      GUIDE_QUESTS.some((quest) => quest.group === group.id),
      `${group.id} has quests`,
    );
}

// "Off The Deep End" needs every deep dive; a finished group earns its own achievement only.
const allDeep = new Set(DEEP_DIVES.map((quest) => quest.id));
assert.ok(finishedGuideQuestGroups(allDeep).includes("deepAll"), "every deep dive done earns deepAll");
const oneShort = new Set([...allDeep].slice(1));
assert.ok(!finishedGuideQuestGroups(oneShort).includes("deepAll"), "one deep dive short is not deepAll");
const loreOnly = new Set(DEEP_DIVES.filter((quest) => quest.group === "deepLore").map((quest) => quest.id));
assert.deepEqual(finishedGuideQuestGroups(loreOnly), ["deepLore"]);
assert.deepEqual(finishedGuideQuestGroups(new Set()), []);

// Ranking follows what the person does: a Game player sees Game deep dives first,
// a Roleplay player sees Roleplay first, and recent lorebook work lifts Lorebook tricks.
const none = { thingsDone: {}, trailOf: () => undefined, deepDone: {} };
assert.equal(rankDeepDiveGroups({ ...none, modes: { conversation: 0, roleplay: 1, game: 9 } })[0], "deepGame");
assert.equal(rankDeepDiveGroups({ ...none, modes: { conversation: 1, roleplay: 12, game: 0 } })[0], "deepRoleplay");
const now = Date.now();
const lore = rankDeepDiveGroups(
  {
    modes: null,
    thingsDone: { L1: now - 1000, L2: now - 500, L5: now - 100 },
    trailOf: (id) => (id.startsWith("L") ? "lore" : undefined),
    deepDone: {},
  },
  now,
);
assert.equal(lore[0], "deepLore", "recent lorebook work puts Lorebook tricks first");
assert.equal(new Set(lore).size, DEEP_DIVE_GROUPS.length, "every group is ranked once");

// Picking: one per group first, skipping done and skipped ones.
const picked = pickDeepDives(new Set(["DL1"]), new Set(["DL2"]), ["deepLore", "deepCards"], 3);
assert.deepEqual(
  picked.map((quest) => quest.id),
  ["DL3", "DK1", "DL4"],
);

console.log("guide quests regression passed");

// One onboarding prompt at most (QC panel 6, p2-15/p4-14/p5-02): the "New to AI chat?" window never follows a tour in
// the same session, and never opens for someone already chatting with a working Main model.
{
  const { aiBasicsOfferDue } = await import("../../../packages/client/src/lib/guide-quests-progress.js");
  const base = { offer: null, hasMain: false, hasChatted: false, held: false } as const;
  assert.equal(aiBasicsOfferDue(base), true, "a new person is asked once");
  assert.equal(aiBasicsOfferDue({ ...base, held: true }), false, "not right after a tour");
  assert.equal(aiBasicsOfferDue({ ...base, hasMain: true, hasChatted: true }), false, "not on a lived-in install");
  assert.equal(aiBasicsOfferDue({ ...base, offer: "skipped" }), false, "an answer sticks");
  assert.equal(aiBasicsOfferDue({ ...base, offer: "later" }), false, "put off until a Main model is set");
  assert.equal(aiBasicsOfferDue({ ...base, offer: "later", hasMain: true }), true);
  console.log("ai basics offer: OK");
}
