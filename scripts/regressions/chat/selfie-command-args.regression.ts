import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parseSelfieCommandArgs, reviewedSelfieCaption } from "../../../packages/client/src/lib/selfie-command-args.js";
import { matchSlashCommand, type SlashCommandContext } from "../../../packages/client/src/lib/slash-commands.js";
import { i18n, translate } from "../../../packages/client/src/localization/i18n.js";

// `/selfie [name or me] [what it should show]` (#10507): a leading name picks who is in the selfie, and the rest is
// guidance for the prompt writer. A name never matches by a fragment, so plain guidance is never read as a name.

const cast = [
  { id: "emma", name: "Emma Frost" },
  { id: "james", name: "James" },
];
const persona = { name: "Fel" };
const parse = (args: string, options: { persona?: { name: string } | null; characters?: typeof cast } = {}) =>
  parseSelfieCommandArgs(args, options.characters ?? cast, options.persona === undefined ? persona : options.persona);

const cases: Array<[string, ReturnType<typeof parse>]> = [
  ["", { kind: "request", request: {} }],
  // No leading name: the default subject, and all of it is guidance.
  ["a cozy morning", { kind: "request", request: { context: "a cozy morning" } }],
  ["jam session vibes", { kind: "request", request: { context: "jam session vibes" } }],
  // Guidance without a name keeps its leading punctuation; only the separator after a name goes.
  ["...sleepy morning", { kind: "request", request: { context: "...sleepy morning" } }],
  ["James — on stage", { kind: "request", request: { characterId: "james", context: "on stage" } }],
  // The user: "me", "myself" or the persona's name.
  ["me at the beach", { kind: "request", request: { persona: true, context: "at the beach" } }],
  ["Myself", { kind: "request", request: { persona: true } }],
  ["Fel in the rain", { kind: "request", request: { persona: true, context: "in the rain" } }],
  // A character: the full name, or a first name only one has.
  ["Emma Frost", { kind: "request", request: { characterId: "emma" } }],
  ["Emma at the beach", { kind: "request", request: { characterId: "emma", context: "at the beach" } }],
  ["emma, waving", { kind: "request", request: { characterId: "emma", context: "waving" } }],
  ["James", { kind: "request", request: { characterId: "james" } }],
  // A quoted name must match someone; what follows the quote is guidance.
  ['"Emma Frost" waving', { kind: "request", request: { characterId: "emma", context: "waving" } }],
  ["“Emma” waving", { kind: "request", request: { characterId: "emma", context: "waving" } }],
  ['"Emmy" waving', { kind: "unknown", name: "Emmy" }],
  ['"" waving', { kind: "request", request: { context: "waving" } }],
];
for (const [args, expected] of cases) assert.deepEqual(parse(args), expected, `/selfie ${args}`);

// "me" without a persona says so instead of drawing someone else.
assert.deepEqual(parse("me at the beach", { persona: null }), { kind: "no-persona" });
// Without a persona, its name is plain guidance.
assert.deepEqual(parse("Fel in the rain", { persona: null }), {
  kind: "request",
  request: { context: "Fel in the rain" },
});
// A first name two people share picks no one; the full name still does, the longest name first.
const twoEmmas = [...cast, { id: "emma-s", name: "Emma Stone" }];
assert.deepEqual(parse("Emma at the beach", { characters: twoEmmas }), {
  kind: "ambiguous",
  name: "Emma",
  matches: ["Emma Frost", "Emma Stone"],
});
assert.deepEqual(parse("Emma Stone at the beach", { characters: twoEmmas }), {
  kind: "request",
  request: { characterId: "emma-s", context: "at the beach" },
});
// A quoted name that is nobody's says so, even when its first name is shared.
assert.deepEqual(parse('"Emma Smith" waving', { characters: twoEmmas }), { kind: "unknown", name: "Emma Smith" });
assert.deepEqual(parse('"Emma" waving', { characters: twoEmmas }), {
  kind: "ambiguous",
  name: "Emma",
  matches: ["Emma Frost", "Emma Stone"],
});
assert.deepEqual(parse("Emma", { persona: { name: "Emma Lee" } }), {
  kind: "ambiguous",
  name: "Emma",
  matches: ["Emma Frost", "Emma Lee"],
});

// with="Name, Name" names the others in a group selfie; the first name (or none) is who takes it.
assert.deepEqual(parse('"Emma Frost" with="James, me" at the beach'), {
  kind: "request",
  request: { characterId: "emma", context: "at the beach", withCharacterIds: ["james"], withPersona: true },
});
assert.deepEqual(parse('me with="James"'), {
  kind: "request",
  request: { persona: true, withCharacterIds: ["james"] },
});
assert.deepEqual(parse("James with=\u201cEmma Frost\u201d waving"), {
  kind: "request",
  request: { characterId: "james", context: "waving", withCharacterIds: ["emma"] },
});
// With no sender named, the default subject takes it; a first name only one has, and a bare word, work as elsewhere.
assert.deepEqual(parse('with="Emma, James" laughing'), {
  kind: "request",
  request: { context: "laughing", withCharacterIds: ["emma", "james"] },
});
assert.deepEqual(parse("Emma with=James"), {
  kind: "request",
  request: { characterId: "emma", withCharacterIds: ["james"] },
});
// A name twice counts once; text that only starts like it stays guidance.
assert.deepEqual(parse('Emma with="James, james"'), {
  kind: "request",
  request: { characterId: "emma", withCharacterIds: ["james"] },
});
assert.deepEqual(parse("Emma with a friend"), {
  kind: "request",
  request: { characterId: "emma", context: "with a friend" },
});
// Someone nobody has, a shared first name, "me" without a persona and too long a list say so instead of guessing.
assert.deepEqual(parse('Emma with="Zed"'), { kind: "unknown", name: "Zed" });
assert.deepEqual(parse('James with="Emma Smith"', { characters: twoEmmas }), { kind: "unknown", name: "Emma Smith" });
assert.deepEqual(parse('James with="Emma"', { characters: twoEmmas }), {
  kind: "ambiguous",
  name: "Emma",
  matches: ["Emma Frost", "Emma Stone"],
});
assert.deepEqual(parse('James with="me"', { persona: null }), { kind: "no-persona" });
const crowd = Array.from({ length: 8 }, (_, index) => ({ id: `c${index}`, name: `Cy${index}` }));
assert.deepEqual(
  parse(
    `Cy0 with="${crowd
      .slice(1)
      .map((c) => c.name)
      .join(", ")}"`,
    { characters: crowd },
  ),
  { kind: "too-many" },
);
// The sender takes the selfie, so naming them in with= adds no one: the sender and 6 others is still fine.
assert.deepEqual(
  parse(
    `Cy0 with="Cy0, ${crowd
      .slice(1, 7)
      .map((c) => c.name)
      .join(", ")}"`,
    { characters: crowd },
  ),
  {
    kind: "request",
    request: { characterId: "c0", withCharacterIds: crowd.slice(1, 7).map((c) => c.id) },
  },
);
assert.deepEqual(parse('Fel with="me, James"'), {
  kind: "request",
  request: { persona: true, withCharacterIds: ["james"] },
});

// The command hands what it read to the Gallery's selfie action, and says why when it can't.
i18n.addResourceBundle(
  "en",
  "translation",
  JSON.parse(
    readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  ),
);
const selfieCommand = matchSlashCommand("/selfie", {
  mode: "conversation",
  availableCapabilityIds: new Set(["illustrator"]),
})!.command;
const sent: unknown[] = [];
const context: SlashCommandContext = {
  chatId: "selfie-chat",
  mode: "conversation",
  characters: cast,
  characterNames: cast.map((character) => character.name),
  persona,
  selfie: async (request) => void sent.push(request),
  invalidate: () => {},
  createMessage: async () => {},
  generate: async () => {},
  prepareUserMessage: async (text) => text,
};
assert.deepEqual(await selfieCommand.execute("me at the beach", context), { handled: true });
assert.deepEqual(await selfieCommand.execute("a cozy morning", context), { handled: true });
assert.deepEqual(sent, [{ persona: true, context: "at the beach" }, { context: "a cozy morning" }]);
assert.deepEqual(await selfieCommand.execute('Emma with="James, me" at the beach', context), { handled: true });
assert.deepEqual(sent.at(-1), {
  characterId: "emma",
  context: "at the beach",
  withCharacterIds: ["james"],
  withPersona: true,
});
sent.pop();
assert.equal(
  (
    await selfieCommand.execute(
      `Cy0 with="${crowd
        .slice(1)
        .map((c) => c.name)
        .join(", ")}"`,
      { ...context, characters: crowd },
    )
  ).feedback,
  translate("ui.chat.slash.selfie.withTooMany", { count: 6, max: 6 }),
);
assert.equal(sent.length, 2, "nothing is drawn for a list that is too long");
assert.equal(
  (await selfieCommand.execute("me", { ...context, persona: null })).feedback,
  translate("ui.chat.slash.selfie.noPersona"),
);
assert.equal(
  (await selfieCommand.execute('"Emmy" waving', context)).feedback,
  "Nobody here is called Emmy.\nAvailable: Emma Frost, James, me",
);
assert.equal(sent.length, 2, "nothing is drawn for a name that matches nobody");

// The writer's caption goes back with the reviewed prompt only while that prompt is unchanged.
const previewed = { prompt: "selfie of Emma, beach", caption: "Emma waves from the beach." };
assert.equal(reviewedSelfieCaption(previewed, " selfie of Emma, beach "), "Emma waves from the beach.");
assert.equal(reviewedSelfieCaption(previewed, "selfie of Emma, library"), undefined, "an edited prompt drops it");
assert.equal(reviewedSelfieCaption({ prompt: "selfie" }, "selfie"), undefined);

console.info("/selfie reads a leading name or me, and the rest as guidance.");
