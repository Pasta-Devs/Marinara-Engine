// Slice 8f-5: the "new since your last visit" divider and entry-point counter, on NoodleR and on
// public Noodle. The seen timestamp is stored per viewer persona.
import assert from "node:assert/strict";
import {
  countActivityAfter,
  countNoodlePostsSince,
  countNoodlerPostsSince,
} from "../../../packages/shared/src/utils/noodle-unseen.js";
import type { NoodleInteraction, NoodlePost, NoodlerViewerScope } from "../../../packages/shared/src/types/noodle.js";
import { normalizeNoodleAccountSettings } from "../../../packages/server/src/services/storage/noodle.storage.js";

const seenAt = "2026-08-04T10:00:00.000Z";
const me = "viewer-a";

// ── Each feed keeps its own stored timestamp ──
const noodleSeenAt = "2026-08-05T10:00:00.000Z";
for (const stored of [
  { social: { noodlerFeedSeenAt: seenAt, noodleFeedSeenAt: noodleSeenAt } },
  { noodlerFeedSeenAt: seenAt, noodleFeedSeenAt: noodleSeenAt },
]) {
  const { social } = normalizeNoodleAccountSettings(JSON.stringify(stored));
  assert.equal(social.noodlerFeedSeenAt, seenAt);
  assert.equal(social.noodleFeedSeenAt, noodleSeenAt);
}

// ── Counting rules ──
const post = (id: string, createdAt: string) =>
  ({ id, createdAt }) as NoodlerViewerScope["creators"][number]["posts"][number];
const scope = {
  viewer: { id: me },
  creators: [
    {
      profile: { id: "creator-1", noodleAccountId: null },
      subscribed: false,
      followed: true,
      posts: [post("new-1", "2026-08-04T12:00:00.000Z"), post("old-1", "2026-08-04T09:00:00.000Z")],
    },
    {
      // Unfollowed, and still counted: NoodleR's counter is about the whole visible feed,
      // not the Following tab, which is a view preference rather than what is new.
      profile: { id: "creator-2", noodleAccountId: null },
      subscribed: false,
      followed: false,
      posts: [post("new-2", "2026-08-04T12:00:00.000Z")],
    },
    {
      // The viewer's own stage profile: their own posts are never "new" to them.
      profile: { id: "creator-own", noodleAccountId: me },
      subscribed: false,
      followed: false,
      posts: [post("own-new", "2026-08-04T13:00:00.000Z")],
    },
  ],
} as unknown as NoodlerViewerScope;

assert.equal(countNoodlerPostsSince(scope, seenAt), 2, "every other creator's newer posts count, followed or not");
assert.equal(
  countNoodlerPostsSince(scope, undefined),
  0,
  "a persona that has never been shown the feed must not be handed the whole backlog",
);
assert.equal(countNoodlerPostsSince(undefined, seenAt), 0, "no scope means nothing to count");
assert.equal(countNoodlerPostsSince(scope, "not-a-date"), 0, "an unparseable timestamp must not count everything");
assert.equal(
  countNoodlerPostsSince(scope, "2026-08-04T12:00:00.000Z"),
  0,
  "a post exactly at the seen timestamp was already shown",
);

// Public Noodle sorts by latest activity, not creation time, so the counter measures the
// same value the sort does — a post bumped by a new reply is unseen again.
const activity = [Date.parse("2026-08-04T12:00:00.000Z"), Date.parse("2026-08-04T09:00:00.000Z")];
assert.equal(countActivityAfter(activity, "2026-08-04T11:00:00.000Z"), 1);
assert.equal(countActivityAfter(activity, undefined), 0, "a first visit must not count the backlog");
assert.equal(countActivityAfter(activity, "not-a-date"), 0);
assert.equal(countActivityAfter([], "2026-08-04T11:00:00.000Z"), 0);

// ── Public Noodle counting, including the reply bump ──
const noodlePost = (id: string, authorAccountId: string, createdAt: string) =>
  ({ id, authorAccountId, createdAt }) as NoodlePost;
const reply = (id: string, postId: string, actorAccountId: string, createdAt: string, parentInteractionId?: string) =>
  ({
    id,
    postId,
    actorAccountId,
    createdAt,
    type: "reply",
    parentInteractionId: parentInteractionId ?? null,
  }) as NoodleInteraction;

const noodlePosts = [
  noodlePost("stale", "someone-else", "2026-08-04T08:00:00.000Z"),
  noodlePost("mine", me, "2026-08-04T13:00:00.000Z"),
  noodlePost("fresh", "someone-else", "2026-08-04T12:00:00.000Z"),
];
const since = "2026-08-04T11:00:00.000Z";
assert.equal(countNoodlePostsSince(noodlePosts, [], me, since), 1, "own posts are never new to their author");

// An old post bumped by someone replying to my comment is unseen again — the timeline sorts
// it back to the top, so the counter has to agree or the divider lands in the wrong place.
const bumped = [
  reply("my-comment", "stale", me, "2026-08-04T08:30:00.000Z"),
  reply("their-reply", "stale", "someone-else", "2026-08-04T12:30:00.000Z", "my-comment"),
];
assert.equal(countNoodlePostsSince(noodlePosts, bumped, me, since), 2, "a reply to my comment bumps its post");

// A reply to somebody else's comment is not my business and must not bump anything.
const unrelated = [
  reply("their-comment", "stale", "someone-else", "2026-08-04T08:30:00.000Z"),
  reply("other-reply", "stale", "third-party", "2026-08-04T12:30:00.000Z", "their-comment"),
];
assert.equal(countNoodlePostsSince(noodlePosts, unrelated, me, since), 1, "unrelated replies must not bump");
assert.equal(countNoodlePostsSince(noodlePosts, bumped, me, undefined), 0, "a first visit counts nothing");
// With no persona there is nothing to own and no comment to bump: every newer post counts,
// and the bumped one stays old because the bump was relative to a comment that is not mine.
assert.equal(countNoodlePostsSince(noodlePosts, bumped, null, since), 2, "no persona means nothing is 'mine'");

console.log("noodle-feed-seen: OK");
