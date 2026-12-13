// Conversation schedule links (#10508): characters who share time plan their
// schedules around each other. A link lives only on the card where it was made,
// so these cases pin how both sides read it, how circles of Follows links turn
// into Together, and the order bulk generation drafts a cast in.
import assert from "node:assert/strict";
import {
  applyScheduleLinkEdits,
  findScheduleLinkGroups,
  getOutOfDatePartners,
  getScheduleLinksToPlanAround,
  hashScheduleDays,
  normalizeLinkStamps,
  normalizeSharedPlans,
  normalizeScheduleLinks,
  orderScheduleGeneration,
  planScheduleLinkWrites,
  resolveScheduleLinks,
  scheduleLinksSeenFrom,
  type ScheduleLinkCard,
  withoutScheduleRunState,
} from "../../../packages/shared/src/utils/conversation-schedule-links.js";
import type { WeekSchedule } from "../../../packages/shared/src/utils/conversation-presence.js";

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

// The prompt: Schedule AI sees the linked characters' blocks, and only the requested day in day mode.
{
  const { generateCharacterSchedule, generateCharacterDaySchedule } =
    await import("../../../packages/server/src/services/conversation/schedule.service.js");
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const week = (blocks: (day: string) => WeekSchedule["days"][string]): WeekSchedule => ({
    weekStart: "2026-12-07T00:00:00.000Z",
    days: Object.fromEntries(DAYS.map((day) => [day, blocks(day)])),
    inactivityThresholdMinutes: 60,
    talkativeness: 50,
  });
  const scott = {
    ...week((day) => [
      { time: "00:00-07:00", activity: "sleeping", status: "offline" },
      { time: "07:00-00:00", activity: `${day} patrol`, status: "dnd" },
    ]),
    routineSummary: "Up at dawn, on patrol most evenings.",
  };
  const emma = week((day) => [{ time: "00:00-00:00", activity: `${day} office`, status: "dnd" }]);
  const linkedSchedules = [
    {
      name: "Scott Summers",
      relation: "together" as const,
      notes: ["roommates", "breakfast at 7"],
      routineSummary: scott.routineSummary,
      schedule: scott,
    },
    { name: "Jean Grey", relation: "follows" as const, notes: [] },
  ];
  let systemPrompt = "";
  const provider = (content: string) =>
    ({
      maxTokensOverrideValue: undefined,
      chatComplete: async (messages: Array<{ role: string; content: string }>) => {
        systemPrompt = messages[0]!.content;
        return { content };
      },
    }) as never;
  const weekJson = JSON.stringify({ talkativeness: 50, inactivityThresholdMinutes: 60, days: emma.days });

  await generateCharacterSchedule(provider(weekJson), "m", "Emma Frost", "", "", "", undefined, { linkedSchedules });
  assert.match(systemPrompt, /Shared time with linked characters/);
  assert.match(systemPrompt, /What they share: roommates; breakfast at 7/);
  assert.match(systemPrompt, /Routine: Up at dawn, on patrol most evenings\./);
  assert.match(systemPrompt, /Tuesday: 00:00-07:00 offline sleeping; 07:00-00:00 dnd Tuesday patrol/);
  assert.match(systemPrompt, /Jean Grey: Emma Frost fits around Jean Grey's schedule/);
  assert.match(systemPrompt, /No schedule yet\./, "a linked character without a schedule is still named");
  assert.match(
    systemPrompt,
    /named under "What they share" are fixed plans/,
    "times in a link note count even when the linked character has no schedule",
  );

  await generateCharacterSchedule(provider(weekJson), "m", "Emma Frost", "", "", "", undefined, {});
  assert.doesNotMatch(systemPrompt, /Shared time/, "no links, no extra prompt");

  await generateCharacterDaySchedule(
    provider(JSON.stringify({ blocks: emma.days.Tuesday })),
    "m",
    "Emma Frost",
    "",
    "",
    "Tuesday",
    emma,
    "",
    "",
    { linkedSchedules },
  );
  assert.match(systemPrompt, /Tuesday: 00:00-07:00 offline sleeping; 07:00-00:00 dnd Tuesday patrol/);
  assert.doesNotMatch(systemPrompt, /Wednesday patrol/, "day mode sends only that day of a linked schedule");

  // A Tuesday draft also gets the linked character's Monday blocks that run past midnight.
  const nightOwl = week((day) =>
    day === "Monday"
      ? [
          { time: "00:00-22:00", activity: "Monday day", status: "online" },
          { time: "22:00-02:00", activity: "night patrol", status: "dnd" },
        ]
      : [{ time: "00:00-00:00", activity: `${day} rest`, status: "online" }],
  );
  await generateCharacterDaySchedule(
    provider(JSON.stringify({ blocks: emma.days.Tuesday })),
    "m",
    "Emma Frost",
    "",
    "",
    "Tuesday",
    emma,
    "",
    "",
    { linkedSchedules: [{ name: "Night Owl", relation: "together", notes: [], schedule: nightOwl }] },
  );
  assert.match(systemPrompt, /Tuesday after midnight: 00:00-02:00 dnd night patrol \(from Monday 22:00\)/);
}

// Seen from one character: own links first, links stored on partners turned around, one row per pair.
{
  const cards: ScheduleLinkCard[] = [
    { id: "nightwing", links: [{ characterId: "beastboy", kind: "together" }] },
    { id: "beastboy", links: [{ characterId: "nightwing", kind: "follows", note: "patrols" }] },
    { id: "raven", links: [{ characterId: "nightwing", kind: "follows", note: "breakfast at 8" }] },
  ];
  assert.deepEqual(scheduleLinksSeenFrom("nightwing", cards), [
    { characterId: "beastboy", kind: "together" },
    { characterId: "raven", kind: "leads", note: "breakfast at 8" },
  ]);

  // Untouched: only the duplicate pair is cleaned, on the partner's card; the own card keeps its link.
  const untouched = planScheduleLinkWrites("nightwing", cards, scheduleLinksSeenFrom("nightwing", cards));
  assert.deepEqual([...untouched.keys()], ["beastboy"]);
  assert.deepEqual(untouched.get("beastboy"), []);

  // Editing a link stored on the partner's card rewrites it there, turned around; nightwing's card stays.
  const edited = planScheduleLinkWrites("nightwing", cards, [
    { characterId: "beastboy", kind: "together" },
    { characterId: "raven", kind: "follows", note: "Tower breakfast" },
  ]);
  assert.equal(edited.has("nightwing"), false);
  assert.deepEqual(edited.get("raven"), [{ characterId: "nightwing", kind: "leads", note: "Tower breakfast" }]);

  // Removing it deletes it from the card that stores it; a new link goes on the own card.
  const removed = planScheduleLinkWrites("nightwing", cards, [
    { characterId: "beastboy", kind: "together" },
    { characterId: "cyborg", kind: "together", note: "training" },
  ]);
  assert.deepEqual(removed.get("raven"), []);
  assert.deepEqual(removed.get("nightwing"), [
    { characterId: "beastboy", kind: "together" },
    { characterId: "cyborg", kind: "together", note: "training" },
  ]);

  // Drafting before Save sees the edited pair from both sides.
  const applied = applyScheduleLinkEdits("nightwing", cards, [{ characterId: "raven", kind: "together" }]);
  assert.equal(byId(resolveScheduleLinks("raven", applied)).nightwing?.relation, "together");
  assert.equal(
    byId(resolveScheduleLinks("nightwing", applied)).beastboy,
    undefined,
    "a removed pair is gone both ways",
  );
}

// Group plans (#10584): groups are the run's linked components; links through characters outside the run don't join groups.
{
  const cards: ScheduleLinkCard[] = [
    { id: "nightwing", links: [{ characterId: "cyborg", kind: "together" }] },
    { id: "beastboy", links: [{ characterId: "cyborg", kind: "follows" }] },
    { id: "raven", links: [{ characterId: "starfire", kind: "together" }] },
    { id: "starfire", links: [{ characterId: "outsider", kind: "together" }] },
    { id: "kid", links: [{ characterId: "outsider", kind: "together" }] },
  ];
  assert.deepEqual(findScheduleLinkGroups(["beastboy", "nightwing", "cyborg", "raven", "starfire", "kid"], cards), [
    ["beastboy", "nightwing", "cyborg"],
    ["raven", "starfire"],
  ]);
  assert.deepEqual(findScheduleLinkGroups(["nightwing"], cards), [], "a single member is no group");
}

// Shared plans: valid ones only, days in week order, members limited to the group.
{
  const plans = normalizeSharedPlans(
    [
      {
        days: ["friday", "Monday", "Funday"],
        time: "07:00 - 08:00",
        activity: " team training ",
        memberIds: ["a", "b", "x"],
      },
      { days: ["Monday"], time: "7am", activity: "bad time", memberIds: ["a", "b"] },
      { days: ["Monday"], time: "09:00-10:00", activity: "alone", memberIds: ["a", "a"] },
      { days: [], time: "09:00-10:00", activity: "no day", memberIds: ["a", "b"] },
    ],
    new Set(["a", "b"]),
  );
  assert.deepEqual(plans, [
    { days: ["Monday", "Friday"], time: "07:00-08:00", activity: "team training", memberIds: ["a", "b"] },
  ]);
  // Both endpoints are checked, single-digit hours are padded, overnight ranges stay.
  const timeOf = (time: string) =>
    normalizeSharedPlans([{ days: ["Monday"], time, activity: "x", memberIds: ["a", "b"] }])[0]?.time;
  assert.equal(timeOf("7:00-8:30"), "07:00-08:30");
  assert.equal(timeOf("22:00-02:00"), "22:00-02:00");
  assert.equal(timeOf("07:00-25:00"), undefined, "the end hour is checked");
  assert.equal(timeOf("07:00-08:75"), undefined, "the end minute is checked");
  assert.equal(timeOf("24:00-08:00"), undefined, "the start hour is checked");
  assert.equal(timeOf("07:60-08:00"), undefined, "the start minute is checked");
  assert.deepEqual(normalizeLinkStamps({ a: "1f", "": "x", b: 3, c: " " }), { a: "1f" });
}

// Out-of-date stamps hash the days only, the same way whatever the spacing or a missing status.
{
  const week = (activity: string): Pick<WeekSchedule, "days"> => ({
    days: { Monday: [{ time: "07:00-08:00", activity, status: "dnd" }] },
  });
  const stamp = hashScheduleDays(week("training"));
  assert.match(stamp, /^[0-9a-f]{8}$/);
  assert.equal(
    hashScheduleDays({ days: { Monday: [{ time: "07:00 - 08:00", activity: " training ", status: "dnd" }] } }),
    stamp,
  );
  assert.equal(hashScheduleDays({ days: {} }), "", "an empty week has no hash");
  const follower = { linkStamps: { leader: stamp, gone: "abcd1234" } };
  assert.deepEqual(getOutOfDatePartners(follower, [{ id: "leader", schedule: week("training") }]), []);
  assert.deepEqual(getOutOfDatePartners(follower, [{ id: "leader", schedule: week("sparring") }]), ["leader"]);
  assert.deepEqual(
    getOutOfDatePartners(follower, [
      { id: "gone", schedule: { days: {} } },
      { id: "new", schedule: week("sparring") },
    ]),
    [],
    "no blocks or no stamp: never out of date",
  );
  const exported = withoutScheduleRunState({ ...week("x"), sharedPlans: [], linkStamps: { a: "b" } });
  assert.equal("sharedPlans" in exported || "linkStamps" in exported, false);
}

console.log("character-schedule-links regression passed");
