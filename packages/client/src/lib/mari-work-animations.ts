import type { MariPresetId } from "@marinara-engine/shared";
import { RUNS_ON_PHONE } from "./build-flags";
import type { SeasonalThemeId } from "./seasonal-themes";

export const MARI_STORY_STATES = [
  "thinking",
  "research",
  "planning",
  "editing",
  "debugging",
  "images",
  "waiting",
  "approval",
  "success",
  "retry",
  "cancelled",
  "idle",
] as const;

export type MariStoryState = (typeof MARI_STORY_STATES)[number];
export type MariWorkAnimation = { id: MariStoryState; src: string };

/** Pixel poses for onboarding, FAQ, navigation, the preset picker and the chibi. */
export const MARI_POSES = [
  "wave",
  "greet",
  "point-straight-up",
  "point-up",
  "point-middle",
  "point-down",
  "point-straight-down",
  "explaining",
  "thinking",
  "head",
  "profile",
  "chibi",
] as const;

export type MariPose = (typeof MARI_POSES)[number];

export interface MariAppearancePack {
  id: MariPresetId;
  label: string;
  description: string;
  /** Workspace, omnibar and top-bar Maris resolve the same pack. */
  portraits: {
    idle: string;
    blink: string;
    shrug: string;
    drag: string;
    /** Hover: the pointer rests on her (mouse only). Same frame as idle. */
    hover: string;
    /** 45b: six 96 px heads for the pull circle: neutral, down, down-left, down-right, peering, delighted. */
    pullHeads: string;
  };
  stories: Record<MariStoryState, MariWorkAnimation>;
  /** Every pack must supply every pose. */
  poses: Record<MariPose, string>;
  /** Locked until the Activity overview's play time reaches this many hours. */
  unlock?: { playHours: number };
  /** One-time release on the device clock, independent of recurring holiday decorations. */
  debut?: { at: number; unlockId: string };
  /** The event that selects this Mari and decorates her Guide card. */
  season?: SeasonalThemeId;
}

/**
 * Sprites keep their file names when art is replaced, and browsers keep each address with a version for a year
 * (packages/server/src/platform/client-static-config.ts). Bump this when replacing art at an existing path.
 */
export const MARI_SPRITE_VERSION = "115c5490";

/** Every Mari URL is loaded by URL from its own pack folder, never imported into the bundle. */
const sprite = (path: string) => `/sprites/mari/${path}?v=${MARI_SPRITE_VERSION}`;
const packStories = (packId: string) =>
  Object.fromEntries(MARI_STORY_STATES.map((id) => [id, { id, src: sprite(`${packId}/${id}.webp`) }])) as Record<
    MariStoryState,
    MariWorkAnimation
  >;
const packPoses = (packId: string) =>
  Object.fromEntries(MARI_POSES.map((pose) => [pose, sprite(`${packId}/pose-${pose}.webp`)])) as Record<
    MariPose,
    string
  >;

const ALL_MARI_APPEARANCE_PACKS: readonly MariAppearancePack[] = [
  {
    id: "basic",
    label: "Classic Mari",
    description: "She teaches patiently and teases mercilessly.",
    portraits: {
      idle: sprite("basic/portrait-idle.webp"),
      blink: sprite("basic/portrait-blink.webp"),
      shrug: sprite("basic/portrait-shrug.webp"),
      drag: sprite("basic/portrait-drag.webp"),
      hover: sprite("basic/portrait-hover.webp"),
      pullHeads: sprite("basic/pull-heads.webp"),
    },
    stories: packStories("basic"),
    poses: packPoses("basic"),
  },
  {
    id: "office",
    label: "Office Mari",
    description: "She gives clear answers and stays on task.",
    portraits: {
      idle: sprite("office/portrait-idle.webp"),
      blink: sprite("office/portrait-blink.webp"),
      shrug: sprite("office/portrait-shrug.webp"),
      drag: sprite("office/portrait-drag.webp"),
      hover: sprite("office/portrait-hover.webp"),
      pullHeads: sprite("office/pull-heads.webp"),
    },
    // Office has her own idle sequence. The other action sheets still use her neutral pose.
    stories: packStories("office"),
    poses: packPoses("office"),
  },
  {
    id: "dottore",
    label: "Professor Mari loves Dottore",
    description: "She'll find any excuse to gush about Dottore.",
    portraits: {
      idle: sprite("dottore/portrait-idle.webp"),
      blink: sprite("dottore/portrait-blink.webp"),
      shrug: sprite("dottore/portrait-shrug.webp"),
      drag: sprite("dottore/portrait-drag.webp"),
      hover: sprite("dottore/portrait-hover.webp"),
      pullHeads: sprite("dottore/pull-heads.webp"),
    },
    stories: packStories("dottore"),
    poses: packPoses("dottore"),
  },
  {
    id: "golden",
    label: "Golden Chad Mari",
    description: "She's the best.",
    portraits: {
      idle: sprite("golden/portrait-idle.webp"),
      blink: sprite("golden/portrait-blink.webp"),
      shrug: sprite("golden/portrait-shrug.webp"),
      drag: sprite("golden/portrait-drag.webp"),
      hover: sprite("golden/portrait-hover.webp"),
      pullHeads: sprite("golden/pull-heads.webp"),
    },
    stories: packStories("golden"),
    poses: packPoses("golden"),
    unlock: { playHours: 100 },
  },
  {
    id: "safari",
    label: "Safari Mari",
    description: "She treats every question like an expedition.",
    portraits: {
      idle: sprite("safari/portrait-idle.webp"),
      blink: sprite("safari/portrait-blink.webp"),
      shrug: sprite("safari/portrait-shrug.webp"),
      drag: sprite("safari/portrait-drag.webp"),
      hover: sprite("safari/portrait-hover.webp"),
      pullHeads: sprite("safari/pull-heads.webp"),
    },
    stories: packStories("safari"),
    poses: packPoses("safari"),
  },
  {
    id: "raccoon",
    label: "Feral Raccoon Mari",
    description: "SKRRRK, WHAT?! WHAT HAPPENED?! wh. whAT. WHAt. what is it what is it what's",
    portraits: {
      idle: sprite("raccoon/portrait-idle.webp"),
      blink: sprite("raccoon/portrait-blink.webp"),
      shrug: sprite("raccoon/portrait-shrug.webp"),
      drag: sprite("raccoon/portrait-drag.webp"),
      hover: sprite("raccoon/portrait-hover.webp"),
      pullHeads: sprite("raccoon/pull-heads.webp"),
    },
    stories: packStories("raccoon"),
    poses: packPoses("raccoon"),
    season: "halloween",
  },
  {
    id: "party",
    debut: { at: new Date(2026, 11, 29).getTime(), unlockId: "debut:party" },
    label: "Party Mari",
    description: "She's tipsy and you're her new best friend.",
    portraits: {
      idle: sprite("party/portrait-idle.webp"),
      blink: sprite("party/portrait-blink.webp"),
      shrug: sprite("party/portrait-shrug.webp"),
      drag: sprite("party/portrait-drag.webp"),
      hover: sprite("party/portrait-hover.webp"),
      pullHeads: sprite("party/pull-heads.webp"),
    },
    stories: packStories("party"),
    poses: packPoses("party"),
    season: "newyearseve",
  },
  {
    id: "hungover",
    debut: { at: new Date(2027, 0, 1, 4).getTime(), unlockId: "debut:hungover" },
    label: "After-Party Mari",
    description: "She'll keep it short if you keep it down.",
    portraits: {
      idle: sprite("hungover/portrait-idle.webp"),
      blink: sprite("hungover/portrait-blink.webp"),
      shrug: sprite("hungover/portrait-shrug.webp"),
      drag: sprite("hungover/portrait-drag.webp"),
      hover: sprite("hungover/portrait-hover.webp"),
      pullHeads: sprite("hungover/pull-heads.webp"),
    },
    stories: packStories("hungover"),
    poses: packPoses("hungover"),
    season: "newyearsday",
  },
];

/** A phone's app comes without Dottore's pictures (mobile/phone-client.mjs), so a saved choice of his shows Classic. */
export const MARI_APPEARANCE_PACKS = RUNS_ON_PHONE
  ? ALL_MARI_APPEARANCE_PACKS.filter((pack) => pack.id !== "dottore")
  : ALL_MARI_APPEARANCE_PACKS;

/**
 * Loading tiers apply only to the selected pack.
 * 1. main.tsx preloads the navigation head and Home greeting at high priority for first paint.
 * 2. At idle, warm the omnibar, Mari pane, Home header and selected picker portrait. Some
 *    portraits weigh about 330 KB, so they stay off the startup path.
 * 3. Load the remaining poses and stories when their surfaces open. The picker grid loads
 *    previews for other packs only as it approaches the viewport.
 */
export const MARI_ASSET_TIER: {
  portraits: Record<keyof MariAppearancePack["portraits"], 1 | 2 | 3>;
  stories: Record<MariStoryState, 1 | 2 | 3>;
  poses: Record<MariPose, 1 | 2 | 3>;
} = {
  portraits: { idle: 2, blink: 2, shrug: 2, pullHeads: 2, drag: 2, hover: 2 },
  stories: {
    ...(Object.fromEntries(MARI_STORY_STATES.map((id) => [id, 3])) as Record<MariStoryState, 3>),
    // The live line starts on thinking and rests on idle, so both are warm before she is shown. A failed run
    // puts her in retry beside the error card, and a finished run shows success, so both are warm too.
    idle: 2,
    thinking: 2,
    retry: 2,
    success: 2,
  },
  poses: {
    head: 1,
    profile: 2,
    chibi: 3,
    wave: 3,
    greet: 1,
    "point-straight-up": 3,
    "point-up": 3,
    "point-middle": 3,
    "point-down": 3,
    "point-straight-down": 3,
    explaining: 3,
    thinking: 3,
  },
};

/** `<img>` loading attributes for a tier. */
export function mariImgLoading(tier: 1 | 2 | 3) {
  if (tier === 1) return { fetchPriority: "high", decoding: "async" } as const;
  if (tier === 2) return { decoding: "async" } as const;
  return { loading: "lazy", decoding: "async" } as const;
}

/** The pack's URLs of one tier: tier 1 for the startup preload, tier 2 for the idle prefetch. */
export function mariAssetUrls(pack: MariAppearancePack, tier: 1 | 2): string[] {
  const urls = new Set<string>();
  for (const [slot, slotTier] of Object.entries(MARI_ASSET_TIER.portraits))
    if (slotTier === tier) urls.add(pack.portraits[slot as keyof MariAppearancePack["portraits"]]);
  for (const [id, slotTier] of Object.entries(MARI_ASSET_TIER.stories))
    if (slotTier === tier) urls.add(pack.stories[id as MariStoryState].src);
  for (const [pose, slotTier] of Object.entries(MARI_ASSET_TIER.poses))
    if (slotTier === tier) urls.add(pack.poses[pose as MariPose]);
  return [...urls];
}

export function getMariAppearancePack(id: unknown): MariAppearancePack {
  return MARI_APPEARANCE_PACKS.find((pack) => pack.id === id) ?? MARI_APPEARANCE_PACKS[0]!;
}

/** Whole hours of play time (`ActivityOverview.playTime.totalMs`), or null while unknown. */
export function playHoursFromMs(totalMs: number | null | undefined): number | null {
  return typeof totalMs === "number" && Number.isFinite(totalMs) ? Math.floor(totalMs / 3_600_000) : null;
}

/**
 * A pack is usable once it has no rule, was unlocked before (kept even if play time later
 * drops, e.g. after deleting chats), or play time has reached its rule.
 */
export function isMariPackUnlocked(
  pack: MariAppearancePack,
  unlockedIds: readonly string[],
  playHours: number | null = null,
): boolean {
  if (!pack.unlock || unlockedIds.includes(pack.id)) return true;
  return playHours !== null && playHours >= pack.unlock.playHours;
}

/** Old preview unlocks used bare pack ids. Only the official debut survives clock changes. */
export function isMariPackReleased(pack: MariAppearancePack, unlockedIds: readonly string[], now: number): boolean {
  return !pack.debut || now >= pack.debut.at || unlockedIds.includes(pack.debut.unlockId);
}

/** A saved preview choice stays dormant until its release, then works year-round. */
export function resolveMariAppearancePack(
  storedId: unknown,
  unlockedIds: readonly string[],
  playHours: number | null = null,
  now = Date.now(),
): MariAppearancePack {
  const pack = getMariAppearancePack(storedId);
  return isMariPackReleased(pack, unlockedIds, now) && isMariPackUnlocked(pack, unlockedIds, playHours)
    ? pack
    : MARI_APPEARANCE_PACKS[0]!;
}

/** A completed reply alone is not evidence that a workspace change succeeded. */
export function resolveMariRestStory({
  working,
  failed,
  cancelled,
  needsApproval,
  hasAppliedChanges,
}: {
  working: boolean;
  failed: boolean;
  cancelled: boolean;
  needsApproval: boolean;
  hasAppliedChanges: boolean;
}): MariStoryState | null {
  if (working) return null;
  if (failed) return "retry";
  if (cancelled) return "cancelled";
  if (needsApproval) return "approval";
  return hasAppliedChanges ? "success" : null;
}

export function stableHash(value: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

/**
 * 1-based index into a phrase group. Each step moves on to the next phrase, so the live line never
 * repeats the one before it, and each run starts on a different phrase.
 */
export function pickMariPhraseIndex(count: number, runSeed: string, step: number): number {
  return ((stableHash(runSeed) + step) % count) + 1;
}

/** Prefer a real lifecycle state; tool activity only chooses working stories. */
export function selectMariWorkAnimation({
  activity,
  toolNames,
  packId,
  state,
}: {
  activity: string;
  toolNames: string[];
  packId?: string;
  state?: MariStoryState;
}): MariWorkAnimation {
  const stories = getMariAppearancePack(packId).stories;
  if (state) return stories[state];
  const signal = `${activity} ${toolNames.join(" ")}`.toLowerCase();
  if (/image|picture|portrait|sprite|thumbnail|gallery|illustrat|crop|visual/.test(signal)) return stories.images;
  if (/error|fail|debug|repair|fix|diagnos|test/.test(signal)) return stories.debugging;
  if (/search|research|read|fetch|browse|wiki|inspect|find|grep/.test(signal)) return stories.research;
  if (/plan|reason|map|decid|compar|analy/.test(signal)) return stories.planning;
  if (/write|edit|patch|create|update|remove|file/.test(signal)) return stories.editing;
  if (/install|build|compile|command|shell|bash|terminal|wait/.test(signal)) return stories.waiting;
  return stories.thinking;
}
