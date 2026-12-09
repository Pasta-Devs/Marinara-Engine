// Owner call 5 (QC panel 6 p2-07): the Author's Note has a frequency (every N of the person's messages, as
// SillyTavern counts them; 1 = every message, 0 = off) and a role. A User or Assistant note is merged into a chat
// message of that role at its depth, not sent as a separate turn; System keeps its own message, as before.
import assert from "node:assert/strict";
import {
  injectAuthorsNote,
  isAuthorsNoteDue,
  readAuthorsNoteSettings,
} from "../../../packages/server/src/services/prompt/authors-note.js";
import { labelInjectedParts } from "../../../packages/server/src/services/prompt/peek-injected-parts.js";
import { postProcessMessages } from "../../../packages/server/src/routes/generate/generate-route-utils.js";

// Frequency, as SillyTavern's setFloatingPrompt decides it.
assert.equal(isAuthorsNoteDue(1, 0), true, "1 sends it every time");
assert.equal(isAuthorsNoteDue(undefined, 7), true, "unset is every message");
assert.equal(isAuthorsNoteDue(0, 6), false, "0 is off");
assert.equal(isAuthorsNoteDue(3, 2), false, "waits until the person has written 3 messages");
assert.equal(isAuthorsNoteDue(3, 3), true);
assert.equal(isAuthorsNoteDue(3, 4), false);
assert.equal(isAuthorsNoteDue(3, 6), true);

assert.equal(readAuthorsNoteSettings({ authorNotes: "  " }), null);
assert.deepEqual(readAuthorsNoteSettings({ authorNotes: " Note ", authorNotesRole: "bogus" }), {
  text: "Note",
  depth: 4,
  interval: 1,
  role: "system",
});

const note = "[Keep it tense.]";
const prompt = [
  { role: "system" as const, content: "Main prompt.", contextKind: "prompt" as const },
  { role: "assistant" as const, content: "A1", contextKind: "history" as const },
  { role: "user" as const, content: "U1", contextKind: "history" as const },
  { role: "assistant" as const, content: "A2", contextKind: "history" as const },
  { role: "user" as const, content: "U2", contextKind: "history" as const },
  { role: "system" as const, content: "Post-history.", contextKind: "prompt" as const },
];
const contents = (messages: Array<{ content: string }>) => messages.map((message) => message.content);

// Assistant at depth 1: the character's message with one message after it takes it, no new message.
const assistant = injectAuthorsNote(prompt, { content: note, depth: 1, role: "assistant" });
assert.equal(assistant.messages.length, prompt.length, "merged, not inserted");
assert.deepEqual(contents(assistant.messages), ["Main prompt.", "A1", "U1", `A2\n\n${note}`, "U2", "Post-history."]);
assert.equal(assistant.depth, 1);
assert.equal(prompt[3]!.content, "A2", "the input messages are not changed");

// At depth 0 the newest message is the person's: the nearest older character message takes it.
const deeper = injectAuthorsNote(prompt, { content: note, depth: 0, role: "assistant" });
assert.deepEqual(contents(deeper.messages).slice(1, 5), ["A1", "U1", `A2\n\n${note}`, "U2"]);
assert.equal(deeper.depth, 1, "Peek gets the depth it went in at");

// User at depth 1 (an assistant message): the person's message one deeper takes it.
const user = injectAuthorsNote(prompt, { content: note, depth: 1, role: "user" });
assert.deepEqual(contents(user.messages).slice(1, 5), ["A1", `U1\n\n${note}`, "A2", "U2"]);

// Deeper than any message of the role: the nearest newer one takes it.
const tooDeep = injectAuthorsNote(prompt, { content: note, depth: 3, role: "user" });
assert.deepEqual(contents(tooDeep.messages).slice(1, 5), ["A1", `U1\n\n${note}`, "A2", "U2"]);

// No message of that role at all: a system message at its depth, as before.
const noUser = injectAuthorsNote(
  prompt.filter((message) => message.role !== "user"),
  { content: note, depth: 0, role: "user" },
);
assert.ok(noUser.messages.some((message) => message.role === "system" && message.content === note));

// System keeps today's behaviour: its own message at its depth.
const system = injectAuthorsNote(prompt, { content: note, depth: 1, role: "system" });
assert.equal(system.messages.length, prompt.length + 1);
assert.deepEqual(system.messages[4], { role: "system", content: note, contextKind: "injection" });

// A message some characters can't see is passed over.
const scoped = injectAuthorsNote(
  prompt.map((message, index) => (index === 3 ? { ...message, hiddenFromAICharacterIds: ["someone"] } : message)),
  { content: note, depth: 1, role: "assistant" },
);
assert.deepEqual(contents(scoped.messages).slice(1, 4), [`A1\n\n${note}`, "U1", "A2"]);

// Sent with post-processing either way, the note stays inside the character's message, and Peek names it there.
for (const strictRoleFormatting of [true, false]) {
  const sent = postProcessMessages(assistant.messages as never, { strictRoleFormatting });
  const labelled = labelInjectedParts(sent, [{ label: "authorsNote", depth: assistant.depth, content: note }]);
  const holder = labelled.find(({ parts }) => parts.length > 0);
  assert.equal(holder?.message.role, "assistant", `strictRoleFormatting ${strictRoleFormatting}`);
  assert.equal(holder!.message.content.slice(holder!.parts[0]!.start, holder!.parts[0]!.end), note);
}

console.info("authors-note: ok");
