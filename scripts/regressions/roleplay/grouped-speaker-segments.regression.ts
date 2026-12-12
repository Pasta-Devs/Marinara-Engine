// Merged group replies: leading message timestamps are stripped, and a reply splits into each speaker's lines.
import assert from "node:assert/strict";
import {
  splitRoleplaySpeakerParts,
  countReactableSpeakers,
  parseGroupedSpeakerSegments,
  splitGroupedSegmentDisplayLines,
  stripLeadingMessageTimestamps,
} from "../../../packages/shared/src/utils/speaker-segments.js";
import { annotateContentWithReactions } from "../../../packages/server/src/routes/generate/conversation-custom-assets.js";

assert.equal(stripLeadingMessageTimestamps("[11.07 15:53] Character: Hello!"), "Character: Hello!");
assert.equal(stripLeadingMessageTimestamps("[11.07.2026 15:53] Character: Hello!"), "Character: Hello!");
assert.equal(
  stripLeadingMessageTimestamps("We meet at [11.07 15:53] by the station."),
  "We meet at [11.07 15:53] by the station.",
);
const partiallyPrefixedConversationReply = "lol you're such a rebel!!\nPaige: Are you powered by pure caffeine?";
const parsedWithoutAuthor = parseGroupedSpeakerSegments(partiallyPrefixedConversationReply, new Set(["paige"]));
assert.equal(parsedWithoutAuthor?.[0]?.speaker, null);
const parsedWithAuthor = parseGroupedSpeakerSegments(partiallyPrefixedConversationReply, new Set(["paige"]), "Paige");
assert.equal(parsedWithAuthor?.length, 1);
assert.equal(parsedWithAuthor?.[0]?.speaker, "Paige");
assert.deepEqual(parsedWithAuthor?.[0]?.lines, ["lol you're such a rebel!!", "Are you powered by pure caffeine?"]);
const inheritedGroupConversationReply = "Char1: so anyway\ni was thinking about that\nChar2: yeah?";
const inheritedGroupConversationSegments = parseGroupedSpeakerSegments(
  inheritedGroupConversationReply,
  new Set(["char1", "char2"]),
);
// React stays on the bar for one speaker (a reply that starts with its own name) and splits per speaker for two.
assert.equal(countReactableSpeakers(parsedWithAuthor), 1);
assert.equal(countReactableSpeakers(parseGroupedSpeakerSegments("Raven: hi\nRaven: again", new Set(["raven"]))), 1);
assert.equal(countReactableSpeakers(inheritedGroupConversationSegments), 2);
assert.equal(countReactableSpeakers(parsedWithoutAuthor), 1);
assert.equal(countReactableSpeakers(null), 0);
assert.deepEqual(inheritedGroupConversationSegments, [
  { speaker: "Char1", lines: ["so anyway\ni was thinking about that"], start: 0, end: 42 },
  { speaker: "Char2", lines: ["yeah?"], start: 43, end: 55 },
]);
assert.deepEqual(splitGroupedSegmentDisplayLines(inheritedGroupConversationSegments![0]!), [
  "so anyway",
  "i was thinking about that",
]);
const newlineAfterSpeakerNameSegments = parseGroupedSpeakerSegments(
  "Char1:\nso anyway\ni was thinking about that\nChar2:\r\nyeah?",
  new Set(["char1", "char2"]),
);
assert.deepEqual(
  newlineAfterSpeakerNameSegments?.map(({ speaker, lines }) => ({ speaker, lines })),
  [
    { speaker: "Char1", lines: ["so anyway\ni was thinking about that"] },
    { speaker: "Char2", lines: ["yeah?"] },
  ],
  "Grouped Conversation parsing must tolerate a newline after a recognized speaker name",
);
assert.deepEqual(
  splitGroupedSegmentDisplayLines({
    ...inheritedGroupConversationSegments![0]!,
    lines: ["so anyway\r\nstill thinking"],
  }),
  ["so anyway", "still thinking"],
);
const annotatedPartiallyPrefixedReply = annotateContentWithReactions(
  partiallyPrefixedConversationReply,
  partiallyPrefixedConversationReply,
  [{ emoji: "🔥", by: ["user"], segment: 0, segmentSpeaker: "Paige" }],
  new Map([["paige", "Paige"]]),
  (reactorId) => (reactorId === "user" ? "Mari" : reactorId),
  "Paige",
);
assert.equal(annotatedPartiallyPrefixedReply, `${partiallyPrefixedConversationReply}\n[Mari reacted with 🔥]`);

// #10593: a Roleplay reply splits into the parts that are drawn, with the tags it left open closed.
assert.deepEqual(
  splitRoleplaySpeakerParts('<speaker="Gon">"Hi."</speaker> He waves. <speaker="Killua">"Yo."</speaker>'),
  {
    parts: [
      { speaker: "Gon", text: '"Hi."' },
      { speaker: null, text: " He waves. " },
      { speaker: "Killua", text: '"Yo."' },
    ],
    openAtEnd: null,
  },
);
assert.deepEqual(splitRoleplaySpeakerParts("No tags here."), {
  parts: [{ speaker: null, text: "No tags here." }],
  openAtEnd: null,
});
assert.deepEqual(
  splitRoleplaySpeakerParts('He waves. <speaker="Gon">"Hi," he says.'),
  {
    parts: [
      { speaker: null, text: "He waves. " },
      { speaker: "Gon", text: '"Hi," he says.' },
    ],
    openAtEnd: "Gon",
  },
  "a tag left open runs to the end and is reported as still open",
);
assert.deepEqual(
  splitRoleplaySpeakerParts('<speaker="Gon">"Hi." <speaker="Killua">"Yo."</speaker>'),
  {
    parts: [
      { speaker: "Gon", text: '"Hi." ' },
      { speaker: "Killua", text: '"Yo."' },
    ],
    openAtEnd: null,
  },
  "an opener while a tag is open closes that tag first",
);
assert.deepEqual(
  splitRoleplaySpeakerParts('He nods.</speaker> "Fine."'),
  { parts: [{ speaker: null, text: 'He nods. "Fine."' }], openAtEnd: null },
  "a stray closer is dropped",
);
assert.deepEqual(
  splitRoleplaySpeakerParts('"Still Gon."</speaker> He leaves.', "Gon"),
  {
    parts: [
      { speaker: "Gon", text: '"Still Gon."' },
      { speaker: null, text: " He leaves." },
    ],
    openAtEnd: null,
  },
  "a tag carried in from an earlier block goes on until it closes",
);
