// Conversation schedule links (#10508): characters who share time plan their
// schedules around each other. A link lives only on the card where it was made,
// so these cases pin how both sides read it, how circles of Follows links turn
// into Together, and the order bulk generation drafts a cast in.
import assert from "node:assert/strict";
import {
  getScheduleLinksToPlanAround,
  normalizeScheduleLinks,
  orderScheduleGeneration,
  resolveScheduleLinks,
  type ScheduleLinkCard,
} from "../../../packages/shared/src/utils/conversation-schedule-links.js";

const byId = (links: ReturnType<typeof resolveScheduleLinks>) =>
  Object.fromEntries(links.map((link) => [link.characterId, link]));

// normalize: junk dropped, one link per character, never to itself, unknown kind → together, note capped.
{
  const links = normalizeScheduleLinks(
    [
      { characterId: "scott", kind: "follows", note: "  patrol Tue/Thu  " },
      { characterId: "scott", kind: "leads" },
      { characterId: "emma", kind: "together" },
      { characterId: "jean", kind: "sideways" },
      { characterId: "", kind: "together" },
      { characterId: "logan", kind: "leads", note: "x".repeat(500) },
      null,
      "scott",
    ],
    "emma",
  );
  assert.deepEqual(
    links.map(({ characterId, kind }) => [characterId, kind]),
    [
      ["scott", "follows"],
      ["jean", "together"],
      ["logan", "leads"],
    ],
  );
  assert.equal(links[0]!.note, "patrol Tue/Thu");
  assert.equal(links[2]!.note!.length, 200);
  assert.deepEqual(normalizeScheduleLinks("not a list"), []);
}

// Both sides see a link stored on one card, and Follows reads as Leads from the leader's side.
{
  const cards: ScheduleLinkCard[] = [
    { id: "emma", links: [{ characterId: "scott", kind: "together", note: "roommates" }] },
    { id: "jean", links: [{ characterId: "emma", kind: "follows" }] },
    { id: "logan", links: [{ characterId: "emma", kind: "leads", note: "drives her to work" }] },
    { id: "scott", links: [] },
  ];
  const emma = byId(resolveScheduleLinks("emma", cards));
  assert.equal(emma.scott!.relation, "together");
  assert.deepEqual(emma.scott!.notes, ["roommates"]);
  assert.deepEqual(emma.scott!.setOn, ["emma"]);
  assert.equal(emma.jean!.relation, "leads", "Jean follows Emma, so Emma leads Jean");
  assert.equal(emma.logan!.relation, "follows", "Logan leads Emma, so Emma follows Logan");
  assert.deepEqual(emma.logan!.setOn, ["logan"]);

  const scott = byId(resolveScheduleLinks("scott", cards));
  assert.equal(scott.emma!.relation, "together", "Scott sees the link stored on Emma's card");
  assert.deepEqual(Object.keys(scott), ["emma"]);

  // Emma plans around Scott (together) and Logan (her leader), never around Jean (her follower).
  assert.deepEqual(
    getScheduleLinksToPlanAround(resolveScheduleLinks("emma", cards))
      .map((link) => link.characterId)
      .sort(),
    ["logan", "scott"],
  );
  assert.deepEqual(
    getScheduleLinksToPlanAround(resolveScheduleLinks("jean", cards)).map((link) => link.characterId),
    ["emma"],
  );
}

// A circle of Follows links counts as Together and is flagged; a follower downstream of the circle is not.
{
  const cards: ScheduleLinkCard[] = [
    { id: "a", links: [{ characterId: "b", kind: "follows" }] },
    { id: "b", links: [{ characterId: "c", kind: "follows" }] },
    { id: "c", links: [{ characterId: "a", kind: "follows" }] },
    { id: "d", links: [{ characterId: "a", kind: "follows" }] },
  ];
  const a = byId(resolveScheduleLinks("a", cards));
  assert.equal(a.b!.relation, "together");
  assert.equal(a.b!.circular, true);
  assert.equal(a.c!.relation, "together");
  assert.equal(a.d!.relation, "leads", "D only follows the circle, so A still leads D");
  assert.equal(a.d!.circular, false);
  // Two cards that each say they follow the other: also a circle.
  const pair = resolveScheduleLinks("x", [
    { id: "x", links: [{ characterId: "y", kind: "follows" }] },
    { id: "y", links: [{ characterId: "x", kind: "follows" }] },
  ]);
  assert.equal(pair[0]!.relation, "together");
  assert.equal(pair[0]!.circular, true);
}

// Bulk order: leaders before followers, the given order otherwise, ids outside the run ignored.
{
  const cards: ScheduleLinkCard[] = [
    { id: "scott", links: [{ characterId: "emma", kind: "follows" }] },
    { id: "jean", links: [{ characterId: "scott", kind: "follows" }] },
    { id: "logan", links: [{ characterId: "outsider", kind: "follows" }] },
    { id: "kitty", links: [{ characterId: "emma", kind: "together" }] },
  ];
  // Each step takes the earliest id whose leaders are already drafted.
  assert.deepEqual(orderScheduleGeneration(["jean", "scott", "kitty", "emma", "logan"], cards), [
    "kitty",
    "emma",
    "scott",
    "jean",
    "logan",
  ]);
  assert.deepEqual(orderScheduleGeneration(["b", "a", "b"], []), ["b", "a"], "duplicates are drafted once");
  // A circle adds no order and never loses anyone.
  const circle: ScheduleLinkCard[] = [
    { id: "a", links: [{ characterId: "b", kind: "follows" }] },
    { id: "b", links: [{ characterId: "a", kind: "follows" }] },
  ];
  assert.deepEqual(orderScheduleGeneration(["b", "a"], circle), ["b", "a"]);
}

console.log("character-schedule-links regression passed");
