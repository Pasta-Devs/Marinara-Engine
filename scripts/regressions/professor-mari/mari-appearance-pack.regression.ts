import { MARI_PRESET_IDS } from "../../../packages/shared/src/types/professor-mari-workspace.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import {
  getMariAppearancePack,
  MARI_APPEARANCE_PACKS,
  MARI_ASSET_TIER,
  MARI_POSES,
  MARI_SPRITE_VERSION,
  MARI_STORY_STATES,
  mariAssetUrls,
  resolveMariAppearancePack,
  resolveMariRestStory,
  selectMariWorkAnimation,
} from "../../../packages/client/src/lib/mari-work-animations.ts";

const pack = getMariAppearancePack("basic");
assert.deepEqual(MARI_APPEARANCE_PACKS.map((p) => p.id).sort(), [...MARI_PRESET_IDS].sort());
assert.equal(new Set(MARI_APPEARANCE_PACKS.map(({ id }) => id)).size, MARI_APPEARANCE_PACKS.length);
for (const state of MARI_STORY_STATES) {
  assert.equal(
    new Set(MARI_APPEARANCE_PACKS.map((appearance) => appearance.stories[state].src)).size,
    MARI_APPEARANCE_PACKS.length,
    "switching appearance must select a complete distinct story set",
  );
}
for (const stale of [undefined, null, "core", "expeditions", "removed-pack", {}, []]) {
  assert.equal(getMariAppearancePack(stale), pack, "old preferences must recover to a complete Basic pack");
}
const idle = { working: false, failed: false, cancelled: false, needsApproval: false, hasAppliedChanges: false };
assert.equal(resolveMariRestStory(idle), null, "ordinary replies must not claim applied changes");
assert.equal(resolveMariRestStory({ ...idle, hasAppliedChanges: true }), "success");
assert.equal(resolveMariRestStory({ ...idle, hasAppliedChanges: true, needsApproval: true }), "approval");
assert.equal(resolveMariRestStory({ ...idle, hasAppliedChanges: true, cancelled: true }), "cancelled");
assert.equal(resolveMariRestStory({ ...idle, hasAppliedChanges: true, failed: true }), "retry");
assert.equal(resolveMariRestStory({ ...idle, working: true, hasAppliedChanges: true }), null);

// Every URL is versioned and lives in its own pack's folder, so one pack never loads another's files.
const publicFile = (url) => new URL(`../../../packages/client/public${url.split("?")[0]}`, import.meta.url);
for (const appearance of MARI_APPEARANCE_PACKS) {
  const urls = [
    ...Object.values(appearance.portraits),
    ...Object.values(appearance.stories).map(({ src }) => src),
    ...Object.values(appearance.poses),
  ];
  for (const url of urls) {
    assert.ok(url.startsWith(`/sprites/mari/${appearance.id}/`), `${url} must stay inside its pack folder`);
    assert.ok(url.endsWith(`?v=${MARI_SPRITE_VERSION}`), `${url} must carry the sprite version`);
  }
  for (const pose of MARI_POSES) {
    assert.ok(readFileSync(publicFile(appearance.poses[pose])).length);
  }
  const prefetch = mariAssetUrls(appearance, 2);
  const preload = mariAssetUrls(appearance, 1);
  assert.deepEqual(
    preload.sort(),
    [appearance.poses.head, appearance.poses.greet].sort(),
    "tier 1 is first paint only",
  );
  assert.ok(prefetch.length > 0 && prefetch.every((url) => urls.includes(url)), "prefetch only the selected pack");
  assert.ok(!prefetch.some((url) => preload.includes(url)), "the idle prefetch never repeats the startup preload");
  assert.ok(!prefetch.includes(appearance.stories.research.src), "tier 3 stories are never prefetched");
  assert.ok(!prefetch.includes(appearance.poses.wave), "tier 3 poses are never prefetched");
  assert.ok(prefetch.includes(appearance.poses.profile), "the selected portrait is ready for offline use");
}
for (const [group, keys] of [
  ["stories", MARI_STORY_STATES],
  ["poses", MARI_POSES],
  ["portraits", Object.keys(pack.portraits)],
]) {
  assert.deepEqual(Object.keys(MARI_ASSET_TIER[group]).sort(), [...keys].sort(), `every ${group} slot has one tier`);
}

const require = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const sharp = require("sharp");
for (const appearance of MARI_APPEARANCE_PACKS) {
  assert.equal(getMariAppearancePack(appearance.id), appearance, "registered packs must resolve without fallback");
  for (const url of Object.values(appearance.portraits)) assert.ok(readFileSync(publicFile(url)).length);
  // The legacy greeting pose is separate from the full-body Guide portrait.
  const greet = await sharp(fileURLToPath(publicFile(appearance.poses.greet))).metadata();
  assert.deepEqual([greet.width, greet.height], [106, 192], `${appearance.id} greet pose must stay 106x192`);
  // 45b: six 96 px pull heads at native size; the circle crops them in CSS.
  const heads = await sharp(fileURLToPath(publicFile(appearance.portraits.pullHeads))).metadata();
  assert.deepEqual([heads.format, heads.width, heads.height, heads.hasAlpha], ["webp", 576, 96, true]);
  assert.ok(mariAssetUrls(appearance, 2).includes(appearance.portraits.pullHeads), "the pull heads are prefetched");
  // Every pack holds its own four-frame dangle sheet (4 cells of 300x450), never a shared idle story.
  assert.equal(
    appearance.portraits.drag,
    `/sprites/mari/${appearance.id}/portrait-drag.webp?v=${MARI_SPRITE_VERSION}`,
    "held sheet is per pack",
  );
  const held = await sharp(fileURLToPath(publicFile(appearance.portraits.drag))).metadata();
  assert.deepEqual([held.format, held.width, held.height, held.hasAlpha], ["webp", 1200, 450, true]);
  // Hover: the approved hover portrait is the idle portrait's size, so the swap moves nothing.
  const idle = await sharp(fileURLToPath(publicFile(appearance.portraits.idle))).metadata();
  const head = await sharp(fileURLToPath(publicFile(appearance.poses.head))).metadata();
  assert.deepEqual([head.width, head.height, head.hasAlpha], [128, 128, true], appearance.id + " navigation icon");
  const profile = await sharp(fileURLToPath(publicFile(appearance.poses.profile))).metadata();
  assert.deepEqual([profile.width, profile.height], [128, 128], appearance.id + " selector");
  assert.deepEqual([idle.width, idle.height], [128, 192], appearance.id + " Guide portrait");
  const hover = await sharp(fileURLToPath(publicFile(appearance.portraits.hover))).metadata();
  assert.deepEqual(
    [hover.format, hover.width, hover.height],
    [idle.format, idle.width, idle.height],
    `${appearance.id} hover matches idle`,
  );
  // The held sheet, the hover and the live line's thinking sheet are fetched before first use.
  const warm = mariAssetUrls(appearance, 2);
  for (const url of [appearance.portraits.hover, appearance.portraits.drag, appearance.stories.thinking.src])
    assert.ok(warm.includes(url), `${appearance.id} prefetches ${url}`);
  for (const state of MARI_STORY_STATES) {
    const chosen = selectMariWorkAnimation({
      activity: "error image write",
      toolNames: ["bash"],
      packId: appearance.id,
      state,
    });
    assert.equal(chosen, appearance.stories[state], "explicit state must beat tool keywords");
    const image = sharp(fileURLToPath(publicFile(chosen.src)));
    const metadata = await image.metadata();
    assert.equal(metadata.width, 512, "four equal cells");
    assert.equal(metadata.height, 192, "consistent scale across stories");
    assert.equal(metadata.hasAlpha, true);
    assert.equal((await image.stats()).isOpaque, false, "sprite must have real alpha");
  }
}
for (const [name, state] of [
  ["read", "research"],
  ["edit", "editing"],
  ["debug", "debugging"],
  ["image", "images"],
  ["plan", "planning"],
  ["bash", "waiting"],
]) {
  assert.equal(selectMariWorkAnimation({ activity: "", toolNames: [name], packId: "stale" }).id, state);
}
// Dates are local. A preview unlock, a saved choice or a later holiday cannot move the debut.
const debut = (id, time, unlocked = []) => resolveMariAppearancePack(id, unlocked, null, new Date(time).getTime()).id;
for (const unlocked of [[], ["golden", "party", "hungover"]]) {
  assert.equal(debut("raccoon", "2026-06-15T12:00:00", unlocked), "raccoon");
  assert.equal(debut("party", "2026-12-28T23:59:59", unlocked), "basic");
  assert.equal(debut("party", "2026-12-29T00:00:00", unlocked), "party");
  assert.equal(debut("hungover", "2027-01-01T03:59:59", unlocked), "basic");
  assert.equal(debut("hungover", "2027-01-01T04:00:00", unlocked), "hungover");
  assert.equal(debut("party", "2027-01-01T04:00:00", unlocked), "party");
}
for (const id of ["party", "hungover"]) {
  assert.equal(debut(id, "2026-12-20T00:00:00", ["debut:" + id]), id);
  assert.equal(debut(id, "2028-03-01T00:00:00"), id);
}
const afterDebuts = new Date(2027, 5, 15).getTime();
for (const appearance of MARI_APPEARANCE_PACKS) {
  if (appearance.id !== "golden")
    assert.equal(resolveMariAppearancePack(appearance.id, [], null, afterDebuts), appearance);
  assert.equal(resolveMariAppearancePack(appearance.id, ["golden"], null, afterDebuts), appearance);
}
assert.equal(resolveMariAppearancePack("golden", []).id, "basic");
assert.equal(resolveMariAppearancePack("golden", [], 100).id, "golden");
console.info("Mari preset selection, unlocks, loading tiers, and sprite assets passed.");
