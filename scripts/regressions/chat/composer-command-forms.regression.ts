import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  buildComposerCommandLine,
  composerFormErrors,
  composerFormFields,
  currentCast,
  currentWho,
  whoHasAnyoneRow,
  getComposerFormSpec,
  initialComposerFormValues,
  ME,
  meIsNamable,
  sharedNameCharacterIds,
  storedGuidanceCommandLine,
  unreachableCharacters,
  type ComposerFormContext,
  type ComposerFormValues,
  type FormCharacter,
} from "../../../packages/client/src/components/chat/composer/composer-command-forms.js";
import type { ComposerMenuMode } from "../../../packages/client/src/components/chat/composer/composer-menu-commands.js";
import { hasPartBySomeoneElse } from "../../../packages/client/src/lib/message-speaker.js";
import { matchSlashCommand, type SlashCommandContext } from "../../../packages/client/src/lib/slash-commands.js";
import { stripGenerationGuideInstruction } from "../../../packages/shared/src/utils/generation-guide.js";
import { i18n } from "../../../packages/client/src/localization/i18n.js";

// A composer menu row opens a form that builds the line you could type, and the composer runs it as typed. Each
// command reads names its own way, so every built line goes through the real command here: the form must never build
// a line its command reads differently from what the form showed.

i18n.addResourceBundle(
  "en",
  "translation",
  JSON.parse(
    readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  ),
);

const cast: FormCharacter[] = [
  { id: "emma-frost", name: "Emma Frost" },
  { id: "emma", name: "Emma" },
  { id: "darcy", name: "D'Arcy" },
  { id: "bob", name: 'Bob "Builder" Lee' },
];
const persona = { name: "Fel" };

type Call = [string, unknown];
let calls: Call[] = [];
let requests: Array<{ url: string; method: string; body: unknown }> = [];
let messageCount = 12;

// The commands that read or write the chat (illustrate's range, status) go through fetch.
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  const method = (init?.method ?? "GET").toUpperCase();
  requests.push({ url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
  const data =
    method === "GET" && /\/chats\/[^/]+\/messages$/u.test(url)
      ? Array.from({ length: messageCount }, (_, index) => ({ id: `m${index + 1}` }))
      : {};
  return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
}) as typeof fetch;

function commandContext(
  mode: ComposerMenuMode,
  characters: readonly FormCharacter[],
  extra: Partial<SlashCommandContext> = {},
) {
  const ctx: SlashCommandContext = {
    chatId: "form-chat",
    mode,
    characters: [...characters],
    characterNames: characters.map((character) => character.name),
    persona,
    generate: async (params) => void calls.push(["generate", params]),
    createMessage: async (data) => void calls.push(["createMessage", data]),
    prepareUserMessage: async (text) => text,
    invalidate: () => {},
    invalidateCharacter: () => {},
    illustrate: async (prompt, messageRange, promptTemplateId, characterNames) =>
      void calls.push([
        "illustrate",
        { prompt, messageRange, promptTemplateId, ...(characterNames ? { characterNames } : {}) },
      ]),
    ...(mode === "conversation"
      ? {
          selfie: async (request) => void calls.push(["selfie", request]),
          video: async (characterId) => void calls.push(["video", characterId]),
        }
      : { roleplayVideo: async (description) => void calls.push(["roleplayVideo", description]) }),
    ...extra,
  };
  return ctx;
}

interface FormRun {
  line: string;
  calls: Call[];
  requests: typeof requests;
  feedback?: string;
}

/** Fill a form, build its line and run that line through the command, as the composer does. */
async function runForm(
  mode: ComposerMenuMode,
  command: string,
  values: Partial<ComposerFormValues>,
  options: {
    characters?: readonly FormCharacter[];
    requiresGuideTarget?: boolean;
    ctx?: Partial<SlashCommandContext>;
  } = {},
): Promise<FormRun> {
  const spec = getComposerFormSpec(mode, command);
  assert.ok(spec, `${mode} has a /${command} form`);
  const characters = options.characters ?? cast;
  const context: ComposerFormContext = {
    mode,
    characters,
    persona,
    requiresGuideTarget: options.requiresGuideTarget,
  };
  const filled = { ...initialComposerFormValues(spec, context), ...values };
  assert.deepEqual(
    composerFormErrors(spec, filled, context),
    [],
    `${mode} /${command}: the form accepts ${JSON.stringify(values)}`,
  );
  const line = buildComposerCommandLine(spec, filled, context);
  const match = matchSlashCommand(line, { mode, availableCapabilityIds: new Set(["illustrator"]) });
  assert.ok(match, `${line} is a ${mode} command`);
  calls = [];
  requests = [];
  const result = await match.command.execute(
    match.args,
    commandContext(mode, characters, { requiresManualGuideTarget: options.requiresGuideTarget, ...options.ctx }),
  );
  assert.equal(result.handled, true, `${line} is handled`);
  return { line, calls, requests, feedback: result.feedback };
}

/** Run a line typed in the roleplay message box through its command. */
async function runTyped(line: string): Promise<FormRun> {
  const match = matchSlashCommand(line, { mode: "roleplay", availableCapabilityIds: new Set(["illustrator"]) });
  assert.ok(match, `${line} is a roleplay command`);
  calls = [];
  requests = [];
  const result = await match.command.execute(match.args, commandContext("roleplay", cast));
  return { line, calls, requests, feedback: result.feedback };
}

// ── Selfie: a quoted whole name, so "Emma" next to "Emma Frost" stays Emma, and "me" is your persona. The first pick
// takes the selfie; everyone else picked is in it (with="Name, Name"). ──
{
  const emma = await runForm("conversation", "selfie", { cast: ["emma"], text: "at the beach" });
  assert.equal(emma.line, '/selfie "Emma" at the beach');
  assert.deepEqual(emma.calls, [["selfie", { characterId: "emma", context: "at the beach" }]]);

  const frost = await runForm("conversation", "selfie", { cast: ["emma-frost"] });
  assert.equal(frost.line, '/selfie "Emma Frost"');
  assert.deepEqual(frost.calls, [["selfie", { characterId: "emma-frost" }]]);

  const darcy = await runForm("conversation", "selfie", { cast: ["darcy"], text: "reading" });
  assert.deepEqual(darcy.calls, [["selfie", { characterId: "darcy", context: "reading" }]]);

  // "me at the beach" typed bare would make "me" the subject too; the form says so outright.
  const me = await runForm("conversation", "selfie", { cast: [ME], text: "at the beach" });
  assert.equal(me.line, "/selfie me at the beach");
  assert.deepEqual(me.calls, [["selfie", { persona: true, context: "at the beach" }]]);

  // Nobody picked: the chat's first character is picked and named, as the single pick did, so the picker and the line
  // agree on who takes it.
  const nobody = await runForm("conversation", "selfie", { text: "at the beach" });
  assert.equal(nobody.line, '/selfie "Emma Frost" at the beach');
  assert.deepEqual(nobody.calls, [["selfie", { characterId: "emma-frost", context: "at the beach" }]]);

  // Text that starts like a name stays what the picture shows when someone is picked.
  const guidance = await runForm("conversation", "selfie", { cast: ["emma"], text: "Emma Frost waving" });
  assert.deepEqual(guidance.calls, [["selfie", { characterId: "emma", context: "Emma Frost waving" }]]);

  // Several: the first pick sends it, in the order they were picked, and the others follow in with="…".
  const group = await runForm("conversation", "selfie", {
    cast: ["emma", "emma-frost", "darcy"],
    text: "at the beach",
  });
  assert.equal(group.line, '/selfie "Emma" with="Emma Frost, D\'Arcy" at the beach');
  assert.deepEqual(group.calls, [
    ["selfie", { characterId: "emma", context: "at the beach", withCharacterIds: ["emma-frost", "darcy"] }],
  ]);
  // Me can send it, or be one of the others.
  const meFirst = await runForm("conversation", "selfie", { cast: [ME, "emma-frost"] });
  assert.equal(meFirst.line, '/selfie me with="Emma Frost"');
  assert.deepEqual(meFirst.calls, [["selfie", { persona: true, withCharacterIds: ["emma-frost"] }]]);
  const meLast = await runForm("conversation", "selfie", { cast: ["emma-frost", ME, "emma"], text: "waving" });
  assert.equal(meLast.line, '/selfie "Emma Frost" with="me, Emma" waving');
  assert.deepEqual(meLast.calls, [
    ["selfie", { characterId: "emma-frost", context: "waving", withCharacterIds: ["emma"], withPersona: true }],
  ]);
  // A pick of someone who left the chat is dropped.
  const dropped = await runForm("conversation", "selfie", { cast: ["gone", "emma"] });
  assert.equal(dropped.line, '/selfie "Emma"');
  assert.deepEqual(dropped.calls, [["selfie", { characterId: "emma" }]]);
  const selfieSpec = getComposerFormSpec("conversation", "selfie")!;
  const selfieContext = { mode: "conversation" as const, characters: cast, persona };
  assert.equal(unreachableCharacters(selfieSpec, selfieContext).size, 0, "every name can send a selfie");

  // A name with straight quotes in it can still send one: it gets the curly pair, which the command also reads.
  const bob = await runForm("conversation", "selfie", { cast: ["bob"], text: "on site" });
  assert.equal(bob.line, '/selfie “Bob "Builder" Lee” on site');
  assert.deepEqual(bob.calls, [["selfie", { characterId: "bob", context: "on site" }]]);
  const bobWithEmma = await runForm("conversation", "selfie", { cast: ["bob", "emma"] });
  assert.equal(bobWithEmma.line, '/selfie “Bob "Builder" Lee” with="Emma"');
  assert.deepEqual(bobWithEmma.calls, [["selfie", { characterId: "bob", withCharacterIds: ["emma"] }]]);
  // A comma is fine in a quoted sender too.
  const commaCast = [{ id: "jr", name: "Bob, Jr." }, ...cast];
  const jr = await runForm("conversation", "selfie", { cast: ["jr"] }, { characters: commaCast });
  assert.equal(jr.line, '/selfie "Bob, Jr."');
  assert.deepEqual(jr.calls, [["selfie", { characterId: "jr" }]]);
  // A name holding both closing quote types can't be delimited, so it is greyed rather than read as another card.
  const bothQuotes = [{ id: "ace", name: 'Alex "Ace”' }, { id: "alex", name: "Alex" }, ...cast];
  assert.equal(unreachableCharacters(selfieSpec, { ...selfieContext, characters: bothQuotes }).get("ace"), "unnamable");
  // As one of the others it would break the with="…" list, so the form says so instead of greying the name.
  for (const [pickedCast, who] of [
    [["emma", "bob"], 'Bob "Builder" Lee'],
    [["emma", "jr"], "Bob, Jr."],
  ] as const) {
    const withBreaker = { ...initialComposerFormValues(selfieSpec, selfieContext), cast: [...pickedCast] };
    assert.deepEqual(composerFormErrors(selfieSpec, withBreaker, { ...selfieContext, characters: commaCast }), [
      { field: "who", key: "chat.input.forms.errors.selfieNameInWith", params: { name: who } },
    ]);
  }
  assert.equal(
    i18n.t("chat.input.forms.errors.selfieNameInWith", { name: "Bob, Jr." }),
    '"Bob, Jr." has a comma or quote mark in their name, so they can only be the one taking the selfie. Pick them first, or leave them out.',
  );

  // Who has left, nobody picked and Me, as the single pick fell back: the first nameable character leads, and Me
  // needs a persona.
  const fresh = initialComposerFormValues(selfieSpec, selfieContext);
  const castOf = (cast: string[], context = selfieContext) => currentCast(selfieSpec, { ...fresh, cast }, context);
  assert.deepEqual(castOf(["gone"]), ["emma-frost"], "a pick who has left the chat");
  assert.deepEqual(castOf([]), ["emma-frost"], "a form opened before the characters loaded");
  assert.deepEqual(castOf([ME]), [ME]);
  assert.deepEqual(castOf([ME], { ...selfieContext, persona: null }), ["emma-frost"], "no persona, no Me");
  assert.deepEqual(castOf(["emma"]), ["emma"]);
  const stale = await runForm("conversation", "selfie", { cast: ["gone"], text: "waving" });
  assert.equal(stale.line, '/selfie "Emma Frost" waving');
  assert.deepEqual(stale.calls, [["selfie", { characterId: "emma-frost", context: "waving" }]]);
  // Without a persona there is no Me to pick.
  assert.deepEqual(
    currentCast(
      selfieSpec,
      {
        ...initialComposerFormValues(selfieSpec, { mode: "conversation", characters: cast, persona }),
        cast: [ME, "emma"],
      },
      { mode: "conversation", characters: cast, persona: null },
    ),
    ["emma"],
  );
}

// ── Video message: the bare name, matched whole first, so Emma never becomes Emma Frost. ──
{
  const emma = await runForm("conversation", "video", { who: "emma" });
  assert.equal(emma.line, "/video Emma");
  assert.deepEqual(emma.calls, [["video", "emma"]]);
  const bob = await runForm("conversation", "video", { who: "bob" });
  assert.deepEqual(bob.calls, [["video", "bob"]]);
  // With one character there is no one to pick: the command takes them.
  const solo = await runForm("conversation", "video", {}, { characters: [cast[0]!] });
  assert.equal(solo.line, "/video");
  assert.deepEqual(
    composerFormFields(getComposerFormSpec("conversation", "video")!, {
      mode: "conversation",
      characters: [cast[0]!],
      persona,
    }),
    [],
  );
}

// ── Roleplay video: a description, or the latest reply. ──
{
  const clip = await runForm("roleplay", "video", { text: "  The ship slips out  " });
  assert.equal(clip.line, "/video The ship slips out");
  assert.deepEqual(clip.calls, [["roleplayVideo", "The ship slips out"]]);
  const latest = await runForm("roleplay", "video", {});
  assert.deepEqual(latest.calls, [["roleplayVideo", undefined]]);
}

// ── Roll dice: the notation as typed; an emptied field rolls a d20. ──
{
  const roll = await runForm("roleplay", "roll", { dice: "2d6+3" });
  assert.equal(roll.line, "/roll 2d6+3");
  assert.equal(
    (roll.calls[0]![1] as { extra: { diceRollResult: { notation: string } } }).extra.diceRollResult.notation,
    "2d6+3",
  );
  const empty = await runForm("conversation", "roll", { dice: " " });
  assert.equal(empty.line, "/roll 1d20");
}

// ── Remind me: hours and minutes as the command's time, then the message. ──
{
  const realSetTimeout = globalThis.setTimeout;
  const timers: number[] = [];
  const handlers: Array<() => unknown> = [];
  globalThis.setTimeout = ((handler: () => unknown, ms?: number) => {
    timers.push(ms ?? 0);
    handlers.push(handler);
    return 0;
  }) as unknown as typeof setTimeout;
  try {
    const remind = await runForm("conversation", "remind", { hours: 1, minutes: 30, text: "check the oven" });
    assert.equal(remind.line, "/remind 1h30m check the oven");
    const minutes = await runForm("conversation", "remind", { hours: 0, minutes: 5, text: "stretch" });
    assert.equal(minutes.line, "/remind 5m stretch");
    const hours = await runForm("conversation", "remind", { hours: 2, minutes: 0, text: "call back" });
    assert.equal(hours.line, "/remind 2h call back");
    assert.deepEqual(timers, [90 * 60_000, 5 * 60_000, 2 * 3_600_000]);
    assert.match(hours.feedback ?? "", /Reminder set for/u);

    // Once it fires, the reminder clears its own "set" note: the composer drops it only while it still shows. Two
    // identical reminders share one note, so it stays until the second fires.
    const dismissed: string[] = [];
    const remindTwice = { ctx: { dismissFeedback: (text: string) => void dismissed.push(text) } };
    const first = await runForm("conversation", "remind", { hours: 0, minutes: 1, text: "text Raven" }, remindTwice);
    const second = await runForm("conversation", "remind", { hours: 0, minutes: 1, text: "text Raven" }, remindTwice);
    assert.equal(first.feedback, second.feedback, "identical reminders set the same note");
    const [fireFirst, fireSecond] = handlers.slice(-2);
    assert.deepEqual(dismissed, [], "the note stays until the reminder fires");
    await fireFirst!();
    assert.deepEqual(dismissed, [], "an identical reminder still waits, so its note stays");
    await fireSecond!();
    assert.deepEqual(dismissed, [second.feedback], "the last of them clears the note");
    assert.ok(
      requests.some((request) => request.url.endsWith("/chats/form-chat/messages")),
      "it still posts the reminder",
    );

    // The same reminder in two chats is two notes: each clears when its own chat's reminder fires.
    const inA: string[] = [];
    const inB: string[] = [];
    const same = { hours: 0, minutes: 1, text: "stretch" };
    await runForm("conversation", "remind", same, {
      ctx: { chatId: "chat-a", dismissFeedback: (text) => void inA.push(text) },
    });
    await runForm("conversation", "remind", same, {
      ctx: { chatId: "chat-b", dismissFeedback: (text) => void inB.push(text) },
    });
    const [fireA, fireB] = handlers.slice(-2);
    await fireA!();
    assert.equal(inA.length, 1, "chat A's note clears when its reminder fires");
    assert.deepEqual(inB, [], "chat B's reminder still waits");
    await fireB!();
    assert.equal(inB.length, 1, "then chat B's clears");
    assert.ok(
      requests.some((request) => request.url.endsWith("/chats/chat-b/messages")),
      "each posts to its own chat",
    );
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
  const spec = getComposerFormSpec("conversation", "remind")!;
  const context = { mode: "conversation" as const, characters: cast, persona };
  const base = initialComposerFormValues(spec, context);
  assert.deepEqual([base.hours, base.minutes], [0, 30], "a reminder starts at 30 minutes");
  assert.deepEqual(
    composerFormErrors(spec, { ...base, hours: 0, minutes: 0, text: "" }, context).map((error) => error.key),
    ["chat.input.forms.errors.remindTime", "chat.input.forms.errors.remindText"],
  );
  assert.deepEqual(
    composerFormErrors(spec, { ...base, hours: null, minutes: null, text: "x" }, context).map((error) => error.field),
    ["time"],
    "emptied time fields count as zero",
  );
}

// ── Status: the status, then a quoted name the command's tokens read back (quotes inside escaped). ──
{
  const emma = await runForm("conversation", "status", { status: "dnd", who: "emma" });
  assert.equal(emma.line, "/status dnd Emma");
  assert.deepEqual(
    emma.requests.map(({ url, method }) => `${method} ${url}`),
    ["PATCH /api/characters/emma"],
  );
  assert.equal(
    (emma.requests[0]!.body as { data: { extensions: { conversationStatusOverride: { status: string } } } }).data
      .extensions.conversationStatusOverride.status,
    "dnd",
  );
  const bob = await runForm("conversation", "status", { status: "online", who: "bob" });
  assert.deepEqual(
    bob.requests.map(({ url }) => url),
    ["/api/characters/bob"],
  );
  // A name in quote marks is quoted again, so the command's tokens keep them.
  const ghosts = [...cast, { id: "ghost", name: "'Ghost'" }, { id: "plain-ghost", name: "Ghost" }];
  const ghost = await runForm("conversation", "status", { status: "online", who: "ghost" }, { characters: ghosts });
  assert.equal(ghost.line, `/status online "'Ghost'"`);
  assert.deepEqual(
    ghost.requests.map(({ url }) => url),
    ["/api/characters/ghost"],
  );
  const clear = await runForm("conversation", "status", { status: "clear", who: "darcy" });
  assert.deepEqual(
    clear.requests.map(({ url }) => url),
    ["/api/characters/darcy"],
  );
  assert.equal(
    (clear.requests[0]!.body as { data: { extensions: { conversationStatusOverride: null } } }).data.extensions
      .conversationStatusOverride,
    null,
  );
  const solo = await runForm("conversation", "status", { status: "idle" }, { characters: [cast[2]!] });
  assert.equal(solo.line, "/status idle");
  assert.deepEqual(
    solo.requests.map(({ url }) => url),
    ["/api/characters/darcy"],
  );
  const spec = getComposerFormSpec("conversation", "status")!;
  const context = { mode: "conversation" as const, characters: cast, persona };
  assert.deepEqual(
    composerFormErrors(spec, initialComposerFormValues(spec, context), context).map((error) => error.key),
    ["chat.input.forms.errors.status"],
    "a status has to be picked",
  );
}

// ── Illustrate: range=N or N-M (one number is one message), then what to show. ──
{
  const range = await runForm("roleplay", "illustrate", { rangeFrom: 3, rangeTo: 5, text: "the harbour at dusk" });
  assert.equal(range.line, "/illustrate range=3-5 the harbour at dusk");
  assert.deepEqual(range.calls, [
    ["illustrate", { prompt: "the harbour at dusk", messageRange: ["m3", "m5"], promptTemplateId: undefined }],
  ]);
  const one = await runForm("roleplay", "illustrate", { rangeFrom: null, rangeTo: 4 });
  assert.equal(one.line, "/illustrate range=4");
  assert.deepEqual(one.calls, [
    ["illustrate", { prompt: undefined, messageRange: ["m4", "m4"], promptTemplateId: undefined }],
  ]);
  // What to show goes in as typed, so a typed range= or template= at its start still works, as on the command line;
  // the line under "Same as typing" shows it.
  const typedRange = await runForm("roleplay", "illustrate", { text: "range=1 the first message" });
  assert.equal(typedRange.line, "/illustrate range=1 the first message");
  assert.deepEqual(typedRange.calls, [
    ["illustrate", { prompt: "the first message", messageRange: ["m1", "m1"], promptTemplateId: undefined }],
  ]);
  // The chat's length is the server's to know: the command answers past it, the form doesn't guess.
  messageCount = 3;
  const past = await runForm("roleplay", "illustrate", { rangeFrom: 2, rangeTo: 9 });
  assert.equal(past.calls.length, 0);
  assert.ok(past.feedback, "a range past the chat says so");
  messageCount = 12;

  const spec = getComposerFormSpec("roleplay", "illustrate")!;
  const context = { mode: "roleplay" as const, characters: cast, persona };
  const base = initialComposerFormValues(spec, context);
  assert.deepEqual(
    composerFormErrors(spec, { ...base, rangeFrom: 5, rangeTo: 3 }, context).map((error) => error.key),
    ["chat.input.forms.errors.rangeOrder"],
  );
  assert.deepEqual(
    composerFormErrors(spec, { ...base, rangeFrom: 1, rangeTo: 200 }, context).map((error) => error.key),
    [],
    "200 messages is the most",
  );
  assert.deepEqual(composerFormErrors(spec, { ...base, rangeFrom: 1, rangeTo: 201 }, context), [
    { field: "range", key: "chat.input.forms.errors.rangeSize", params: { max: 200 } },
  ]);
}

// ── Illustrate, who's in it: any number of people, written as characters="…" before the text. ──
{
  const spec = getComposerFormSpec("roleplay", "illustrate")!;
  const context = { mode: "roleplay" as const, characters: cast, persona };
  assert.deepEqual(composerFormFields(spec, context), ["range", "who", "text"]);
  assert.deepEqual(initialComposerFormValues(spec, context).cast, [], "nobody is picked at first");

  // Nobody picked: the line is what it was before the field existed.
  const nobody = await runForm("roleplay", "illustrate", { rangeFrom: 3, rangeTo: 5, text: "the harbour" });
  assert.equal(nobody.line, "/illustrate range=3-5 the harbour");

  // Names with spaces stay whole inside the quotes; the list reaches the command as separate names, in chat order,
  // with "Me" (the persona's name) first.
  const several = await runForm("roleplay", "illustrate", {
    rangeFrom: 3,
    rangeTo: 5,
    cast: ["emma", ME, "emma-frost"],
    text: "on the rooftop",
  });
  assert.equal(several.line, '/illustrate range=3-5 characters="Fel, Emma Frost, Emma" on the rooftop');
  assert.deepEqual(several.calls, [
    [
      "illustrate",
      {
        prompt: "on the rooftop",
        messageRange: ["m3", "m5"],
        promptTemplateId: undefined,
        characterNames: ["Fel", "Emma Frost", "Emma"],
      },
    ],
  ]);
  const alone = await runForm("roleplay", "illustrate", { cast: ["emma-frost"] });
  assert.equal(alone.line, '/illustrate characters="Emma Frost"');
  assert.deepEqual(alone.calls, [
    [
      "illustrate",
      { prompt: undefined, messageRange: undefined, promptTemplateId: undefined, characterNames: ["Emma Frost"] },
    ],
  ]);

  // Typed by hand: same result, in either order with range=, "me" is the persona, and doubles collapse.
  const typed = await runTyped("/illustrate characters='Emma Frost, me, emma frost' range=2 in the rain");
  assert.deepEqual(typed.calls, [
    [
      "illustrate",
      {
        prompt: "in the rain",
        messageRange: ["m2", "m2"],
        promptTemplateId: undefined,
        characterNames: ["Emma Frost", "Fel"],
      },
    ],
  ]);
  const bare = await runTyped("/illustrate characters=Emma");
  assert.deepEqual(bare.calls, [
    [
      "illustrate",
      { prompt: undefined, messageRange: undefined, promptTemplateId: undefined, characterNames: ["Emma"] },
    ],
  ]);
  const empty = await runTyped('/illustrate characters="" a quiet street');
  assert.deepEqual(empty.calls, [
    ["illustrate", { prompt: "a quiet street", messageRange: undefined, promptTemplateId: undefined }],
  ]);
  const tooMany = await runTyped(
    `/illustrate characters="${Array.from({ length: 13 }, (_, i) => `P${i}`).join(", ")}"`,
  );
  assert.equal(tooMany.calls.length, 0, "more than 12 names is refused");
  assert.ok(tooMany.feedback, "and says so");

  // A pick who has left the chat, "Me" without a persona, and a name the line can't carry drop out.
  const left = buildComposerCommandLine(
    spec,
    { ...initialComposerFormValues(spec, context), cast: ["gone", "darcy"] },
    context,
  );
  assert.equal(left, '/illustrate characters="D\'Arcy"');
  const noPersona = { mode: "roleplay" as const, characters: cast, persona: null };
  assert.equal(
    buildComposerCommandLine(spec, { ...initialComposerFormValues(spec, noPersona), cast: [ME] }, noPersona),
    "/illustrate",
  );
  assert.equal(unreachableCharacters(spec, context).get("bob"), "unnamable", 'a name with " in it is greyed out');
  const commaNamed = [{ id: "c", name: "Smith, John" }, { id: "m", name: "Me" }, ...cast.slice(0, 1)];
  const commaContext = { mode: "roleplay" as const, characters: commaNamed, persona: { name: 'Fel "Shadow"' } };
  assert.equal(unreachableCharacters(spec, commaContext).get("c"), "unnamable", "a comma would split the name");
  assert.equal(unreachableCharacters(spec, commaContext).get("m"), "unnamable", '"Me" would read as the persona');
  assert.equal(
    buildComposerCommandLine(
      spec,
      { ...initialComposerFormValues(spec, commaContext), cast: ["c", "m", ME, "emma-frost"] },
      commaContext,
    ),
    '/illustrate characters="Emma Frost"',
  );
  assert.equal(meIsNamable(spec, commaContext), false);
}

// ── Illustrate: "Me" and a chat character with the persona's name can't be told apart in the list, and a name past the
// command's length limit would close the form with nothing run. ──
{
  const spec = getComposerFormSpec("roleplay", "illustrate")!;
  const felChar = [...cast, { id: "fel-char", name: "fel " }];
  const sharedContext = { mode: "roleplay" as const, characters: felChar, persona };
  assert.equal(meIsNamable(spec, sharedContext), false, "Me is left out while a character has the persona's name");
  assert.equal(meIsNamable(spec, { ...sharedContext, characters: cast }), true);
  calls = [];
  const typed = matchSlashCommand('/illustrate characters="me, Emma"', {
    mode: "roleplay",
    availableCapabilityIds: new Set(["illustrator"]),
  })!;
  const ambiguous = await typed.command.execute(typed.args, commandContext("roleplay", felChar));
  assert.equal(ambiguous.handled, true);
  assert.equal(calls.length, 0, "nothing is drawn until the two are told apart");
  assert.match(String(ambiguous.feedback), /"me" is your persona, but a character here is also called Fel/u);
  const unambiguous = await typed.command.execute(typed.args, commandContext("roleplay", cast));
  assert.equal(unambiguous.handled, true);
  assert.equal(calls.length, 1, "without a namesake, me is the persona");

  const longName = "L".repeat(101);
  const longCast = [...cast, { id: "long", name: longName }];
  const longContext = { mode: "roleplay" as const, characters: longCast, persona };
  assert.deepEqual(
    composerFormErrors(spec, { ...initialComposerFormValues(spec, longContext), cast: ["long"] }, longContext),
    [{ field: "who", key: "chat.input.forms.errors.illustrateNameLong", params: { name: longName, max: 100 } }],
  );
  assert.deepEqual(
    composerFormErrors(spec, { ...initialComposerFormValues(spec, longContext), cast: ["emma"] }, longContext),
    [],
  );
}

// ── A persona whose name has a comma or quote mark is still pickable in Selfie (written as `me`), not in Illustrate. ──
{
  const odd = { name: 'Fel, "Shadow"' };
  const selfie = getComposerFormSpec("conversation", "selfie")!;
  const selfieContext = { mode: "conversation" as const, characters: cast, persona: odd };
  assert.equal(meIsNamable(selfie, selfieContext), true);
  assert.deepEqual(
    currentCast(selfie, { ...initialComposerFormValues(selfie, selfieContext), cast: [ME] }, selfieContext),
    [ME],
  );
  const line = buildComposerCommandLine(
    selfie,
    { ...initialComposerFormValues(selfie, selfieContext), cast: ["emma", ME] },
    selfieContext,
  );
  assert.equal(line, '/selfie "Emma" with="me"');
  const illustrate = getComposerFormSpec("roleplay", "illustrate")!;
  assert.equal(meIsNamable(illustrate, { mode: "roleplay", characters: cast, persona: odd }), false);
}

// ── Too many picks are an error at the Who field, with the values kept. ──
{
  const many = Array.from({ length: 14 }, (_, index) => ({ id: `c${index}`, name: `Person${index} Name` }));
  const selfie = getComposerFormSpec("conversation", "selfie")!;
  const selfieContext = { mode: "conversation" as const, characters: many, persona };
  const pick = (spec: typeof selfie, ids: string[], context: ComposerFormContext) => ({
    ...initialComposerFormValues(spec, context),
    cast: ids,
  });
  const ids = (count: number) => many.slice(0, count).map((character) => character.id);
  assert.deepEqual(
    composerFormErrors(selfie, pick(selfie, ids(7), selfieContext), selfieContext),
    [],
    "a sender and 6",
  );
  assert.deepEqual(composerFormErrors(selfie, pick(selfie, [...ids(6), ME], selfieContext), selfieContext), []);
  assert.deepEqual(composerFormErrors(selfie, pick(selfie, [...ids(7), ME], selfieContext), selfieContext), [
    { field: "who", key: "chat.input.forms.errors.selfieTooMany", params: { max: 6 } },
  ]);
  const illustrate = getComposerFormSpec("roleplay", "illustrate")!;
  const illustrateContext = { mode: "roleplay" as const, characters: many, persona };
  assert.deepEqual(composerFormErrors(illustrate, pick(illustrate, ids(12), illustrateContext), illustrateContext), []);
  assert.deepEqual(
    composerFormErrors(illustrate, pick(illustrate, [...ids(12), ME], illustrateContext), illustrateContext),
    [{ field: "who", key: "chat.input.forms.errors.illustrateTooMany", params: { max: 12 } }],
  );
  assert.equal(
    i18n.t("chat.input.forms.errors.selfieTooMany", { max: 6 }),
    "Pick at most 6 people besides the person taking the selfie.",
  );
}

// ── Guide the reply: respond as a quoted whole name, or a direction for whoever replies. ──
{
  const emma = await runForm("roleplay", "guided", { who: "emma", text: "She finally tells the truth" });
  assert.equal(emma.line, '/guided respond as "Emma" She finally tells the truth');
  const emmaCall = emma.calls[0]![1] as { forCharacterId: string; generationGuideSource: string };
  assert.equal(emmaCall.forCharacterId, "emma");
  assert.equal(emmaCall.generationGuideSource, "guide");

  const frost = await runForm("roleplay", "guided", { who: "emma-frost" });
  assert.equal((frost.calls[0]![1] as { forCharacterId: string }).forCharacterId, "emma-frost");
  // A name with a quote mark can't be quoted for /guided: bare, the longest name still wins.
  const darcy = await runForm("roleplay", "guided", { who: "darcy", text: "Darcy smiles" });
  assert.equal(darcy.line, "/guided respond as D'Arcy: Darcy smiles");
  assert.equal((darcy.calls[0]![1] as { forCharacterId: string }).forCharacterId, "darcy");
  // The colon ends a bare name, so a direction can't stretch it into a longer one.
  const longer = await runForm(
    "roleplay",
    "guided",
    { who: "darcy", text: "Smith waves" },
    { characters: [...cast, { id: "darcy-smith", name: "D'Arcy Smith" }] },
  );
  assert.equal(longer.line, "/guided respond as D'Arcy: Smith waves");
  const longerCall = longer.calls[0]![1] as { forCharacterId: string; generationGuide?: unknown };
  assert.equal(longerCall.forCharacterId, "darcy");
  // The direction is "Smith waves" alone: the reader dropped the colon.
  assert.match(String(longerCall.generationGuide), /the following: Smith waves\]$/u);
  const bob = await runForm("roleplay", "guided", { who: "bob", text: "he hammers on" });
  assert.equal((bob.calls[0]![1] as { forCharacterId: string }).forCharacterId, "bob");

  // Anyone: a plain direction for the narrator.
  const anyone = await runForm("roleplay", "guided", { text: "The storm breaks" });
  assert.equal(anyone.line, "/guided The storm breaks");
  assert.equal((anyone.calls[0]![1] as { generationGuideSource: string }).generationGuideSource, "narrator");
  // A direction that starts like "as …" stays a direction: quoted, the command reads no one in it.
  for (const text of ["as the storm hits, they run", "Reply for Emma, the storm hits"]) {
    const run = await runForm("roleplay", "guided", { text });
    assert.equal(run.line, `/guided "${text}"`);
    assert.equal(run.feedback, undefined, `${run.line} is no target help`);
    assert.equal((run.calls[0]![1] as { generationGuideSource: string }).generationGuideSource, "narrator");
  }

  // A group that takes turns by hand needs a name; elsewhere, a name or a direction.
  const spec = getComposerFormSpec("roleplay", "guided")!;
  const manual = { mode: "roleplay" as const, characters: cast, persona, requiresGuideTarget: true };
  assert.equal(initialComposerFormValues(spec, manual).who, null, "Anyone is picked at first");
  assert.deepEqual(
    composerFormErrors(spec, { ...initialComposerFormValues(spec, manual), text: "x" }, manual).map(
      (error) => error.key,
    ),
    ["chat.input.forms.errors.guidedWho"],
  );
  const open = { ...manual, requiresGuideTarget: false };
  assert.deepEqual(
    composerFormErrors(spec, initialComposerFormValues(spec, open), open).map((error) => error.key),
    ["chat.input.forms.errors.guidedText"],
  );
  const manualRun = await runForm("roleplay", "guided", { who: "emma", text: "go" }, { requiresGuideTarget: true });
  assert.equal((manualRun.calls[0]![1] as { forCharacterId: string }).forCharacterId, "emma");
}

// ── Stored guidance's Copy /guided: pasted back, it steers whose reply it was, in the same direction (#12143). ──
{
  const everyone = [...cast, { id: "darcy-smith", name: "D'Arcy Smith" }];
  const individual = { groupChatMode: "individual", groupResponseOrder: "manual" };
  const paste = async (
    direction: string,
    reply: { role: string; characterId?: string | null; extra?: unknown },
    metadata: Record<string, unknown> = individual,
    characters: readonly FormCharacter[] = everyone,
  ) => {
    const line = storedGuidanceCommandLine(direction, reply, characters, metadata);
    const match = matchSlashCommand(line, { mode: "roleplay" });
    assert.equal(match?.command.name, "guided");
    calls = [];
    await match!.command.execute(match!.args, commandContext("roleplay", characters));
    const sent = calls[0]?.[1] as { forCharacterId?: string; generationGuide?: string } | undefined;
    return { line, who: sent?.forCharacterId, guide: stripGenerationGuideInstruction(sent?.generationGuide ?? "") };
  };
  const by = (characterId: string | null, extra: unknown = {}) => ({ role: "assistant", characterId, extra });

  // A name with a space, one name inside another, quote marks of both kinds, and directions the command could misread.
  for (const { id } of everyone) {
    for (const direction of [
      "she hesitates before answering",
      "Smith waves",
      "The door opens.\n\nShe hesitates: once, twice.",
      "- she sits down\n- she says nothing",
      ": a pause",
      "respond as Emma Frost would, coldly",
      '"Emma" is all she says',
    ]) {
      const pasted = await paste(direction, by(id));
      assert.deepEqual([pasted.who, pasted.guide], [id, direction], pasted.line);
    }
  }
  assert.equal(
    (await paste("she hesitates", by("emma-frost"))).line,
    '/guided respond as "Emma Frost" she hesitates',
    "the line the Guide form writes",
  );

  // Nobody to name: a 1-on-1 chat, a reply the characters share, one the Narrator says, and someone the command
  // would not find.
  const roster = { mergedRosterCharacterIds: ["emma", "emma-frost"] };
  const plain: Array<[string, Parameters<typeof paste>[1], Record<string, unknown>?, FormCharacter[]?]> = [
    ["1-on-1", by("emma"), {}, [cast[1]!]],
    ["a Merged Conversation reply, saved without a mark", by("emma-frost"), {}],
    ["a Merged Roleplay reply, after the chat went Individual", by("emma-frost", roster)],
    ["the same, with extra as saved JSON", by("emma-frost", JSON.stringify(roster))],
    ["a reply given to the Narrator", by("emma", { speakerOverride: "narrator" })],
    ["a narrator row", { role: "narrator", characterId: null }],
    ["a reply with no character", by(null)],
    ["someone who left the chat", by("gone")],
    ["someone switched off in the chat", by("emma"), { ...individual, inactiveCharacterIds: ["emma"] }],
    ["a name two characters share", by("emma"), individual, [...cast, { id: "emma-2", name: "Emma" }]],
  ];
  for (const [label, reply, metadata, characters] of plain) {
    const pasted = await paste("she hesitates\nbefore answering", reply, metadata, characters);
    assert.equal(pasted.line, "/guided she hesitates\nbefore answering", label);
    assert.deepEqual([pasted.who, pasted.guide], [undefined, "she hesitates\nbefore answering"], label);
  }
  // In a Merged chat, a reply Change speaker gave to one character is theirs.
  assert.equal((await paste("go", by("emma", { speakerOverride: "character" }), {})).who, "emma");
  // With no one named, a direction that reads like a target is quoted, so the command does not look for a character.
  assert.equal((await paste("respond as she would", by("emma"), {}, [cast[1]!])).guide, '"respond as she would"');

  // A Merged Conversation reply after the chat went Individual: its saved text tells it from its character's own reply.
  const idByName = new Map([
    ["emma", "emma"],
    ["emma frost", "emma-frost"],
  ]);
  for (const [content, shared] of [
    ["We should turn back.", false],
    ['<speaker="Emma">We should turn back.</speaker> She waits.', false],
    ["Emma: We should turn back.", false],
    ['<speaker="Emma Frost">We should turn back.</speaker>', true],
    ['&lt;speaker="Emma Frost"&gt;We should turn back.&lt;/speaker&gt;', true],
    ["Emma: Shall we?\nEmma Frost: Yes.", true],
    // Renamed since, or gone: nobody has this name now.
    ['<speaker="Companion">We should turn back.</speaker>', true],
    // Tags left open: their names count, and so do the names before the colons.
    ['<speaker="Emma">Wait.\nEmma Frost: Yes.', true],
    ['<speaker="Emma">Wait.', false],
    ['<speaker="Emma Frost">Wait.', true],
    ['<speaker="Emma"><speaker="Emma Frost">Wait.</speaker>', true],
    // A complete tag's text is not searched for names.
    ['<speaker="Emma">Look:\nEmma Frost: gone.</speaker>', false],
  ] as const) {
    assert.equal(hasPartBySomeoneElse(content, "emma", idByName), shared, content);
  }
}

// ── A pick of someone no longer in the chat, or made before the characters loaded, falls back to the first pick, so
// the line names whom the picker shows. ──
{
  const video = getComposerFormSpec("conversation", "video")!;
  const context = { mode: "conversation" as const, characters: cast, persona };
  assert.equal(currentWho(video, "gone", context), "emma-frost");
  assert.equal(currentWho(video, null, context), "emma-frost", "a form opened before the characters loaded");
  assert.equal(currentWho(video, ME, context), "emma-frost", "Video has no Me");
  assert.equal(currentWho(video, "emma", context), "emma");
  const stale = await runForm("conversation", "video", { who: "gone" });
  assert.equal(stale.line, "/video Emma Frost");
  assert.deepEqual(stale.calls, [["video", "emma-frost"]]);
  // Guide's Anyone stays no one; a guide for someone who left falls back to the first character.
  const guided = getComposerFormSpec("roleplay", "guided")!;
  assert.equal(currentWho(guided, null, { ...context, mode: "roleplay" }), null);
  assert.equal(currentWho(guided, "gone", { ...context, mode: "roleplay" }), null);
  // A shared name is never picked, even when it was saved.
  assert.equal(
    currentWho(video, "kai-1", {
      ...context,
      characters: [
        { id: "kai-1", name: "Kai" },
        { id: "kai-2", name: "Kai" },
      ],
    }),
    null,
  );
  // The same on Selfie: a saved pick with a shared name drops out, and with only the twins no one is left to send it.
  const selfieTwins = getComposerFormSpec("conversation", "selfie")!;
  const twinsContext = {
    ...context,
    characters: [
      { id: "kai-1", name: "Kai" },
      { id: "kai-2", name: "Kai" },
    ],
  };
  assert.deepEqual(
    currentCast(
      selfieTwins,
      { ...initialComposerFormValues(selfieTwins, twinsContext), cast: ["kai-1"] },
      twinsContext,
    ),
    [],
  );
}

// ── Shared names: a name two characters share picks no one, so the picker greys both. ──
{
  const twins = [...cast, { id: "emma-2", name: "emma " }];
  assert.deepEqual([...sharedNameCharacterIds(twins)].sort(), ["emma", "emma-2"]);
  const spec = getComposerFormSpec("conversation", "video")!;
  // The first pick a form offers is the first character a name can reach.
  const twinsFirst = [
    { id: "a", name: "Kai" },
    { id: "b", name: "Kai" },
    { id: "c", name: "Rin" },
  ];
  assert.equal(initialComposerFormValues(spec, { mode: "conversation", characters: twinsFirst, persona }).who, "c");
  // Selfie too: with nobody picked, the first character a name can reach sends it.
  const selfieFirst = getComposerFormSpec("conversation", "selfie")!;
  const twinsFirstContext = { mode: "conversation" as const, characters: twinsFirst, persona };
  assert.deepEqual(
    currentCast(selfieFirst, initialComposerFormValues(selfieFirst, twinsFirstContext), twinsFirstContext),
    ["c"],
  );
}

// ── A name the command would read as someone else is greyed too, checked with the command's own reader. ──
{
  const odd = [
    ...cast,
    { id: "me-char", name: "Me" },
    { id: "fel-char", name: "Fel" },
    { id: "ghost", name: "'Ghost'" },
    { id: "plain-ghost", name: "Ghost" },
  ];
  const selfie = getComposerFormSpec("conversation", "selfie")!;
  const selfieContext = { mode: "conversation" as const, characters: odd, persona };
  // /selfie "Me" is you, "Fel" is both you and a character, and the selfie reader drops quote marks, so it can't tell
  // 'Ghost' from Ghost.
  assert.deepEqual(Object.fromEntries(unreachableCharacters(selfie, selfieContext)), {
    "me-char": "unnamable",
    "fel-char": "unnamable",
    ghost: "unnamable",
    "plain-ghost": "unnamable",
  });
  // A lone unnamable pick drops out, and the first nameable character sends the selfie instead.
  assert.deepEqual(
    currentCast(selfie, { ...initialComposerFormValues(selfie, selfieContext), cast: ["me-char"] }, selfieContext),
    ["emma-frost"],
  );
  // Picking one of them leaves it out of the line.
  const picked = await runForm(
    "conversation",
    "selfie",
    { cast: ["me-char", "emma-frost"], text: "waving" },
    { characters: odd },
  );
  assert.deepEqual(picked.calls, [["selfie", { characterId: "emma-frost", context: "waving" }]]);
  // A bare 'Ghost' loses its quote marks to the guided reader and finds Ghost.
  const guided = getComposerFormSpec("roleplay", "guided")!;
  const guidedContext = { mode: "roleplay" as const, characters: odd, persona };
  assert.deepEqual(Object.fromEntries(unreachableCharacters(guided, guidedContext)), { ghost: "unnamable" });
  // Every other name in the cast reaches its own character, in every form that picks one.
  for (const [mode, command] of [
    ["conversation", "selfie"],
    ["conversation", "video"],
    ["conversation", "status"],
    ["roleplay", "guided"],
  ] as const) {
    const spec = getComposerFormSpec(mode, command)!;
    assert.equal(unreachableCharacters(spec, { mode, characters: cast, persona }).size, 0, `${mode} ${command}`);
  }
  // Shared names keep their own reason.
  const twins = [...cast, { id: "emma-2", name: "emma " }];
  assert.equal(unreachableCharacters(selfie, { ...selfieContext, characters: twins }).get("emma-2"), "sharedName");
}

// ── Impersonate: the direction goes after the command as typed; the prompt is quoted whole and starts from the
// chat's own. ──
{
  const drafted: string[] = [];
  const draft = await runForm(
    "roleplay",
    "impersonate_draft",
    { text: "Admit she was right" },
    { ctx: { impersonateDraft: (direction) => void drafted.push(direction) } },
  );
  assert.equal(draft.line, "/impersonate_draft Admit she was right");
  assert.deepEqual(drafted, ["Admit she was right"]);
  const emptyDraft = await runForm(
    "roleplay",
    "impersonate_draft",
    {},
    { ctx: { impersonateDraft: (direction) => void drafted.push(direction) } },
  );
  assert.equal(emptyDraft.line, "/impersonate_draft");
  assert.equal(drafted.at(-1), "");

  const post = await runForm("roleplay", "impersonate_post", { text: "Say goodbye" });
  assert.equal(post.line, "/impersonate_post Say goodbye");
  assert.equal((post.calls[0]?.[1] as { impersonate?: boolean; userMessage?: string }).impersonate, true);
  assert.equal((post.calls[0]?.[1] as { userMessage?: string }).userMessage, "Say goodbye");

  const promptSpec = getComposerFormSpec("roleplay", "impersonate_prompt")!;
  const promptContext = { mode: "roleplay" as const, characters: cast, persona, impersonatePrompt: "Play my OC:" };
  assert.equal(initialComposerFormValues(promptSpec, promptContext).text, "Play my OC:");
  assert.equal(initialComposerFormValues(promptSpec, { ...promptContext, impersonatePrompt: undefined }).text, "");
  assert.deepEqual(
    composerFormErrors(
      promptSpec,
      initialComposerFormValues(promptSpec, { ...promptContext, impersonatePrompt: "" }),
      promptContext,
    ),
    [{ field: "text", key: "chat.input.forms.errors.impersonatePromptText" }],
  );
  // A prompt that starts or ends with a quote mark comes back as written.
  for (const text of ["You will now play as my OC:", '"Stay in character"', "Speak like 'a pirate'"]) {
    const saved = await runForm("roleplay", "impersonate_prompt", { text });
    assert.deepEqual(
      saved.requests.map((request) => [request.method, request.body]),
      [["PATCH", { impersonatePrompt: text }]],
      text,
    );
  }
  // The reset button's line is a real command.
  const reset = getComposerFormSpec("roleplay", "impersonate_prompt")!.text!.reset!.line;
  const resetMatch = matchSlashCommand(reset, { mode: "roleplay" });
  assert.ok(resetMatch);
  calls = [];
  requests = [];
  await resetMatch.command.execute(resetMatch.args, commandContext("roleplay", cast));
  assert.deepEqual(
    requests.map((request) => [request.method, request.body]),
    [["PATCH", { impersonatePrompt: null }]],
  );
}

// ── Speak as: a quoted whole name, with or without a message. ──
{
  // /as marks its message fromComposer, so the composer adds its files and reply target and strips the marker
  // (slash-commands.regression.ts covers that). The posted message itself is compared without it.
  const unmarked = (calls: Call[]) =>
    calls.map(([name, data]): Call => {
      if (name !== "createMessage") return [name, data];
      const { fromComposer, ...rest } = data as Record<string, unknown>;
      assert.equal(fromComposer, true, "/as marks every message it posts fromComposer");
      return [name, rest];
    });
  const asEmma = await runForm("roleplay", "as", { who: "emma", text: "Hello there" });
  assert.equal(asEmma.line, '/as "Emma" Hello there');
  assert.deepEqual(unmarked(asEmma.calls), [
    ["createMessage", { role: "assistant", characterId: "emma", content: "Hello there" }],
  ]);
  const asFrost = await runForm("roleplay", "as", { who: "emma-frost" });
  assert.equal(asFrost.line, '/as "Emma Frost"');
  assert.equal(asFrost.calls.length, 1);
  assert.equal((asFrost.calls[0]?.[1] as { userMessage?: string }).userMessage, "[Respond as Emma Frost]");
  // A name with quote marks is escaped, and read back as the same character.
  const asBob = await runForm("roleplay", "as", { who: "bob", text: "Hi" });
  assert.equal(asBob.line, '/as "Bob \\"Builder\\" Lee" Hi');
  assert.deepEqual(unmarked(asBob.calls), [
    ["createMessage", { role: "assistant", characterId: "bob", content: "Hi" }],
  ]);
  // The command takes one pair of quote marks off a message: a quoted line keeps its own.
  for (const text of ['"Hello there."', "'Hello' she said", '"Hi" and "bye"', "She said \\ no"]) {
    const quoted = await runForm("roleplay", "as", { who: "emma", text });
    assert.deepEqual(
      unmarked(quoted.calls),
      [["createMessage", { role: "assistant", characterId: "emma", content: text }]],
      text,
    );
  }
  const asSpec = getComposerFormSpec("roleplay", "as")!;
  const asContext = { mode: "roleplay" as const, characters: cast, persona };
  assert.equal(unreachableCharacters(asSpec, asContext).size, 0);
  // Nobody to speak: the form says so.
  assert.deepEqual(
    composerFormErrors(asSpec, initialComposerFormValues(asSpec, { ...asContext, characters: [] }), {
      ...asContext,
      characters: [],
    }).map((error) => error.key),
    ["chat.input.forms.errors.asWho"],
  );
}

// ── Text a character (#10937): who, where (only with a linked chat), the text. ──
{
  const dmSpec = getComposerFormSpec("roleplay", "dm")!;
  const linked = { mode: "roleplay" as const, characters: cast, persona, hasLinkedChat: true };
  const alone = { ...linked, hasLinkedChat: false };
  assert.deepEqual(composerFormFields(dmSpec, linked), ["who", "where", "text"]);
  assert.deepEqual(composerFormFields(dmSpec, alone), ["who", "text"]);
  const who = cast[0]!;
  const values = { ...initialComposerFormValues(dmSpec, linked), who: who.id, text: " On my way " };
  assert.equal(values.dmPrivate, false, "the linked chat by default");
  assert.equal(buildComposerCommandLine(dmSpec, values, linked), `/dm "${who.name}" On my way`);
  assert.equal(
    buildComposerCommandLine(dmSpec, { ...values, dmPrivate: true }, linked),
    `/dm private "${who.name}" On my way`,
  );
  // No linked chat: the choice isn't shown, and the command falls back to the private chat on its own.
  assert.equal(buildComposerCommandLine(dmSpec, { ...values, dmPrivate: true }, alone), `/dm "${who.name}" On my way`);
  assert.deepEqual(
    composerFormErrors(dmSpec, { ...values, text: " " }, linked).map((error) => error.key),
    ["chat.input.forms.errors.dmText"],
  );
  // Over the limit is an error the form shows, never a text the field cuts short.
  assert.deepEqual(composerFormErrors(dmSpec, { ...values, text: "x".repeat(4001) }, linked), [
    { field: "text", key: "chat.input.forms.errors.textTooLong", params: { max: 4000, count: 4001 } },
  ]);
  assert.deepEqual(composerFormErrors(dmSpec, { ...values, text: "x".repeat(4000) }, linked), []);
  assert.deepEqual(
    composerFormErrors(dmSpec, initialComposerFormValues(dmSpec, { ...alone, characters: [] }), {
      ...alone,
      characters: [],
    }).map((error) => error.key),
    ["chat.input.forms.errors.dmText", "chat.input.forms.errors.dmWho"],
  );
  // With a linked chat the list also has "Everyone" (who null): it starts on the first character, and picking it
  // writes `group` with the text as it is, with no Send to choice.
  assert.equal(whoHasAnyoneRow(dmSpec, linked), true);
  assert.equal(whoHasAnyoneRow(dmSpec, alone), false);
  assert.equal(initialComposerFormValues(dmSpec, linked).who, who.id, "starts on the first character");
  const everyone = { ...values, who: null, dmPrivate: true, text: ` ${who.name} is late ` };
  assert.equal(currentWho(dmSpec, null, linked), null);
  assert.equal(buildComposerCommandLine(dmSpec, everyone, linked), `/dm group ${who.name} is late`);
  assert.deepEqual(
    composerFormErrors(dmSpec, everyone, linked).map((error) => error.key),
    [],
  );
  assert.equal(currentWho(dmSpec, null, alone), who.id, "no Everyone row without a linked chat");
  // Out of character (#11192): everyone can still be texted there, one character only in private, so no Send to.
  const outOfCharacter = { ...linked, linkedChatOutOfCharacter: true };
  assert.deepEqual(composerFormFields(dmSpec, outOfCharacter), ["who", "text"]);
  assert.equal(buildComposerCommandLine(dmSpec, everyone, outOfCharacter), `/dm group ${who.name} is late`);
  assert.equal(buildComposerCommandLine(dmSpec, values, outOfCharacter), `/dm "${who.name}" On my way`);
  assert.deepEqual(
    composerFormErrors(dmSpec, initialComposerFormValues(dmSpec, { ...linked, characters: [] }), {
      ...linked,
      characters: [],
    }).map((error) => error.key),
    ["chat.input.forms.errors.dmText"],
    "only Everyone to pick: no who error",
  );
}

// ── New scene and HTML panel. ──
{
  const sceneSpec = getComposerFormSpec("roleplay", "scene")!;
  const sceneContext = { mode: "roleplay" as const, characters: cast, persona };
  const sceneValues = { ...initialComposerFormValues(sceneSpec, sceneContext), text: " A rainy night " };
  assert.deepEqual(composerFormErrors(sceneSpec, sceneValues, sceneContext), []);
  assert.equal(buildComposerCommandLine(sceneSpec, sceneValues, sceneContext), "/scene A rainy night");
  assert.equal(
    buildComposerCommandLine(sceneSpec, initialComposerFormValues(sceneSpec, sceneContext), sceneContext),
    "/scene",
  );
  assert.ok(matchSlashCommand("/scene A rainy night", { mode: "roleplay" }));
  // A Conversation can branch a roleplay scene too, with the same form.
  assert.equal(getComposerFormSpec("conversation", "scene"), sceneSpec);
  assert.ok(matchSlashCommand("/scene A rainy night", { mode: "conversation" }));

  const htmlSpec = getComposerFormSpec("roleplay", "html")!;
  const htmlContext = { mode: "roleplay" as const, characters: cast, persona };
  assert.deepEqual(
    composerFormErrors(htmlSpec, initialComposerFormValues(htmlSpec, htmlContext), htmlContext).map(
      (error) => error.key,
    ),
    ["chat.input.forms.errors.htmlText"],
  );
  assert.equal(htmlSpec.text!.starters!.length, 4);
  const html = await runForm(
    "roleplay",
    "html",
    { text: "A spellbook page" },
    { ctx: { html: async (prompt) => void calls.push(["html", prompt]) } },
  );
  assert.equal(html.line, "/html A spellbook page");
  assert.deepEqual(html.calls, [["html", "A spellbook page"]]);
  // Every starter is real text, and each one is accepted as the description.
  for (const starter of htmlSpec.text!.starters!) {
    const text = i18n.t(starter.textKey);
    assert.ok(text && text !== starter.textKey, starter.textKey);
    assert.ok(i18n.t(starter.labelKey) !== starter.labelKey, starter.labelKey);
    assert.deepEqual(
      composerFormErrors(htmlSpec, { ...initialComposerFormValues(htmlSpec, htmlContext), text }, htmlContext),
      [],
    );
  }
}

// ── Messages: Hide, Unhide and Go to message. ──
{
  // A huge range is refused instead of expanded, so a typo can't freeze the page.
  const huge = await runForm("conversation", "unhide", { rangeFrom: 1, rangeTo: 9007199254740992 });
  assert.deepEqual(
    huge.requests.filter((request) => request.method === "PATCH"),
    [],
  );
  const hide = await runForm("conversation", "hide", { rangeFrom: 3, rangeTo: 5 });
  assert.equal(hide.line, "/hide 3-5");
  assert.deepEqual(
    hide.requests.filter((request) => request.method === "PATCH").map((request) => request.body),
    [{ messageIds: ["m3", "m4", "m5"], hidden: true }],
  );
  const hideOne = await runForm("conversation", "hide", { rangeFrom: 7 });
  assert.equal(hideOne.line, "/hide 7");
  const hideOnlyTo = await runForm("conversation", "hide", { rangeTo: 7 });
  assert.equal(hideOnlyTo.line, "/hide 7");

  // Roleplay can hide from one character; their name is quoted and read back as the same character.
  const hideFrom = await runForm("roleplay", "hide", { rangeFrom: 2, rangeTo: 4, who: "emma" });
  assert.equal(hideFrom.line, '/hide 2-4 "Emma"');
  assert.deepEqual(
    hideFrom.requests.filter((request) => request.method === "PATCH").map((request) => request.body),
    [2, 3, 4].map(() => ({ hiddenFromAICharacterIds: ["emma"] })),
  );
  const hideEveryone = await runForm("roleplay", "hide", { rangeFrom: 2 });
  assert.equal(hideEveryone.line, "/hide 2");
  const hideBob = await runForm("roleplay", "hide", { rangeFrom: 2, who: "bob" });
  assert.equal(hideBob.line, '/hide 2 "Bob \\"Builder\\" Lee"');
  assert.equal(hideBob.requests.filter((request) => request.method === "PATCH").length, 1);
  assert.equal(
    composerFormFields(getComposerFormSpec("conversation", "hide")!, {
      mode: "conversation",
      characters: cast,
      persona,
    }).includes("who"),
    false,
  );
  assert.equal(
    unreachableCharacters(getComposerFormSpec("roleplay", "hide")!, { mode: "roleplay", characters: cast, persona })
      .size,
    0,
  );

  const unhide = await runForm("roleplay", "unhide", { rangeFrom: 1, rangeTo: 3 });
  assert.equal(unhide.line, "/unhide 1-3");
  assert.equal(unhide.requests.filter((request) => request.method === "PATCH").length, 0, "nothing was hidden");
  // Unhide has Hide's picker in Roleplay, and no picker in Conversation.
  const unhideBob = await runForm("roleplay", "unhide", { rangeFrom: 1, rangeTo: 3, who: "bob" });
  assert.equal(unhideBob.line, '/unhide 1-3 "Bob \\"Builder\\" Lee"');
  assert.equal(unhideBob.feedback, undefined, "the name is read back");
  assert.equal(getComposerFormSpec("conversation", "unhide")!.who, undefined);
  assert.equal(
    unreachableCharacters(getComposerFormSpec("roleplay", "unhide")!, { mode: "roleplay", characters: cast, persona })
      .size,
    0,
  );

  const goto = await runForm("conversation", "goto", { number: 9 });
  assert.equal(goto.line, "/goto 9");
  assert.equal(goto.feedback, undefined);

  // What the command would refuse is said at the field.
  for (const [command, key, values] of [
    ["hide", "rangeRequired", {}],
    ["unhide", "rangeRequired", {}],
    ["hide", "rangeOrder", { rangeFrom: 5, rangeTo: 2 }],
    ["goto", "gotoNumber", {}],
    ["goto", "gotoNumber", { number: 0 }],
  ] as const) {
    const spec = getComposerFormSpec("roleplay", command)!;
    const context = { mode: "roleplay" as const, characters: cast, persona };
    assert.deepEqual(
      composerFormErrors(spec, { ...initialComposerFormValues(spec, context), ...values }, context).map(
        (error) => error.key,
      ),
      [`chat.input.forms.errors.${key}`],
      `${command} ${key}`,
    );
  }
  // A range far longer than Illustrate's cap is fine for Hide.
  const bigSpec = getComposerFormSpec("conversation", "hide")!;
  const bigContext = { mode: "conversation" as const, characters: cast, persona };
  assert.deepEqual(
    composerFormErrors(
      bigSpec,
      { ...initialComposerFormValues(bigSpec, bigContext), rangeFrom: 1, rangeTo: 500 },
      bigContext,
    ),
    [],
  );
}

// ── Forms exist only where their command runs. ──
assert.equal(getComposerFormSpec("roleplay", "selfie"), null);
assert.equal(getComposerFormSpec("conversation", "illustrate"), null);
assert.equal(getComposerFormSpec("conversation", "guided"), null);
assert.equal(getComposerFormSpec("conversation", "help"), null);
assert.equal(getComposerFormSpec("conversation", "impersonate_draft"), null);
assert.equal(getComposerFormSpec("conversation", "as"), null);
assert.equal(getComposerFormSpec("conversation", "html"), null);

console.info("composer-command-forms: every form builds a line its command reads as the form showed");
