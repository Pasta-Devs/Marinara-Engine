import assert from "node:assert/strict";
import { extractLeadingThinkingBlocks, unclosedThinking } from "../../packages/shared/src/utils/thinking-tags.js";
import { buildGmFormatReminder } from "../../packages/server/src/services/game/gm-prompts.js";
import { thinkingOnlyReplyPromotable } from "../../packages/server/src/services/generation/empty-response-reason.js";
import { extractLeadingGmPlanning, stripStrayRuleLines } from "../../packages/server/src/services/game/gm-planning.js";
import { gameBrokenTurn } from "../../packages/server/src/services/game/game-broken-turn.js";

// Game Mode showed the GM's planning as narration. The format reminder told every model to
// "Think step by step" with nowhere to put it, so a model without a native thinking channel
// (or with it switched off) wrote the plan into the reply, where the Engine has no way to tell
// it from the scene. These checks pin that the reminder sends written planning into a leading
// <think> block, which the game turn already lifts into the message's thinking.

type ReminderContext = Parameters<typeof buildGmFormatReminder>[0];

for (const language of [undefined, "English", "Deutsch", "Français", "日本語"]) {
  const reminder = buildGmFormatReminder({ hasSceneModel: false, turnNumber: 1, language } as ReminderContext);
  const label = language ?? "no language";

  assert.doesNotMatch(
    reminder,
    /think step by step/i,
    `${label}: the reminder must not ask for open step-by-step reasoning`,
  );
  assert.match(
    reminder,
    /put all of it inside one <think>\.\.\.<\/think> block at the very start of the reply/,
    `${label}: written planning must be routed into a leading <think> block`,
  );
  assert.match(
    reminder,
    /output only the VN scene text: no notes, analysis, headings or plan/,
    `${label}: the reply after the block must be the scene alone`,
  );
}

const german = buildGmFormatReminder({ hasSceneModel: false, turnNumber: 1, language: "Deutsch" } as ReminderContext);
assert.match(
  german,
  /Write the scene text directly in German as a native speaker would\./,
  "the language line must apply to the scene text, not the planning",
);

// A [To the GM] turn answers out of character, so the reminder must not also demand scene text only.
const talkToGm = buildGmFormatReminder({ hasSceneModel: false, turnNumber: 1, addressMode: "gm" } as ReminderContext);
assert.match(talkToGm, /output only your out-of-character answer to the player: no notes, analysis, headings or plan/);
assert.doesNotMatch(
  talkToGm,
  /output only the VN scene text/,
  "a talk-to-GM turn must not be told to write only the scene",
);
assert.match(
  talkToGm,
  /put all of it inside one <think>\.\.\.<\/think> block/,
  "a talk-to-GM turn still keeps its plan hidden",
);

// #9092: a Claude model that thinks natively can refuse a request to write its reasoning into tags, so it
// is not asked for a <think> block. It is still told the reply is the scene alone.
const native = buildGmFormatReminder({ hasSceneModel: false, turnNumber: 1, thinksNatively: true } as ReminderContext);
assert.doesNotMatch(native, /<think>/, "a natively thinking Claude model is not asked for a <think> block");
assert.match(native, /the reply must contain only the VN scene text: no notes, analysis, headings or plan/);

// A non-English talk-to-GM turn still answers in the game's language, but as an answer, not a scene.
const germanTalkToGm = buildGmFormatReminder({
  hasSceneModel: false,
  turnNumber: 1,
  language: "Deutsch",
  addressMode: "gm",
} as ReminderContext);
assert.match(germanTalkToGm, /Write your answer directly in German as a native speaker would\./);
assert.doesNotMatch(
  germanTalkToGm,
  /Write the scene text directly in German/,
  "scene-language guidance must not apply to a talk-to-GM answer",
);

// A reply that follows the reminder loses its plan to the thinking slot, whatever language it plans in.
const reply = [
  "<think>",
  "Ort: Hafen von Brem, Abend. Der Spieler hat gerade das Schiff verlassen.",
  "Nächster Schritt: Die Schmugglerin spricht ihn an.",
  "</think>",
  "",
  "Nebel kriecht über die Kaimauer, und die Laternen flackern im Wind.",
  "",
  '[Mira] [main] [smirk]: "Du siehst aus wie jemand, der eine Überfahrt sucht."',
].join("\n");
const extraction = extractLeadingThinkingBlocks(reply);
assert.equal(extraction.stripped, true);
assert.match(extraction.thinking, /Nächster Schritt/);
assert.ok(
  extraction.content.startsWith("Nebel kriecht über die Kaimauer"),
  "the scene must start right after the thinking block",
);
assert.doesNotMatch(extraction.content, /Ort:|Nächster Schritt/, "no planning may reach the narration");

// A reply with no visible text used to show its thinking as narration in Game Mode whatever the
// reason. A reasoning model that spends its whole output budget thinking ends with "length" and
// nothing else: that thinking is the GM's plan and must stay out of the narration box.
const game = { chatMode: "game", reasoningRequested: true } as const;
const plan = "Ort: Hafen von Brem. Nächster Schritt: die Schmugglerin.";
assert.equal(
  thinkingOnlyReplyPromotable({ ...game, finishReason: "length", providerThinking: plan }),
  false,
  "a Game Mode reply cut off mid-thought must not show its thinking as narration",
);
assert.equal(
  thinkingOnlyReplyPromotable({ ...game, finishReason: "stop", providerThinking: "" }),
  false,
  "thinking the model tagged inline (no provider reasoning) is never promoted in Game Mode",
);
assert.equal(
  thinkingOnlyReplyPromotable({ ...game, finishReason: "stop", providerThinking: "Nebel kriecht über die Kaimauer." }),
  true,
  "a finished Game Mode reply whose provider put the answer in the reasoning field is still recovered",
);
assert.equal(
  thinkingOnlyReplyPromotable({ ...game, finishReason: undefined, providerThinking: "Nebel." }),
  true,
  "a provider that reports no finish reason still gets the recovery",
);
assert.equal(
  thinkingOnlyReplyPromotable({
    chatMode: "conversation",
    reasoningRequested: false,
    finishReason: "length",
    providerThinking: "",
  }),
  true,
  "Conversation recovery is unchanged",
);
assert.equal(
  thinkingOnlyReplyPromotable({
    chatMode: "conversation",
    reasoningRequested: true,
    finishReason: "stop",
    providerThinking: "x",
  }),
  false,
);
assert.equal(
  thinkingOnlyReplyPromotable({
    chatMode: "roleplay",
    reasoningRequested: false,
    finishReason: "stop",
    providerThinking: "x",
  }),
  false,
);

// A plan written with no <think> block and no "Plan:" label still leaves the scene when it names what is hidden
// (Haiku opened with "Location / Stakes / Hidden" and gave the secret away).
{
  const planned = extractLeadingGmPlanning(
    [
      "**Location:** The salt market at dusk.",
      "**Stakes:** Brannagh needs the ledger before the tide turns.",
      "**Hidden:** The fishmonger is the smuggler.",
      "",
      "Gulls wheel over the stalls as the lamps come on.",
    ].join("\n"),
  );
  assert.equal(planned.content, "Gulls wheel over the stalls as the lamps come on.");
  assert.match(planned.planning, /The fishmonger is the smuggler/);
  // Labels a scene or an answer could open with are left alone when nothing names a plan or a secret.
  for (const reply of [
    "Location: the salt market. The lamps come on.\n\nGulls wheel overhead.",
    "Stakes: high, as ever. Brannagh grins.\n\nThe tide turns.",
    "Hidden in the reeds, a heron waits.\n\nThe tide turns.",
  ]) {
    assert.deepEqual(extractLeadingGmPlanning(reply), { content: reply, planning: "" }, reply);
  }
}

// A markdown rule is never story: a stray `---` after an OOC note is dropped, a rule in a book is kept.
assert.equal(
  stripStrayRuleLines("(OOC: rolling Stealth for you.)\n\n---\n\nThe corridor is dark.\n\n***"),
  "(OOC: rolling Stealth for you.)\n\nThe corridor is dark.",
);
assert.equal(stripStrayRuleLines("Rain.\n- - -\nMore rain."), "Rain.\nMore rain.");
const book = "[Book: Chapter one\n---\nChapter two]\n\nShe closes it.";
assert.equal(stripStrayRuleLines(book), book);
assert.equal(stripStrayRuleLines("A list:\n- one\n- two"), "A list:\n- one\n- two");

console.log("game-gm-thinking-leak regression passed");

// A thinking model's summary came back as the whole reply and stood in the story (wuxia playtest, 2026-12-23).
{
  const summary =
    "**Analyzing current time and setting**\n\nI am assessing the exact temporal and environmental context, noting the quiet pre-dawn hours. The cool spring air frames the struggles of the prefecture.";
  const scene = "**Longling** wakes slowly.\n\nI am tired, the innkeeper says, and sets down the tea.";
  assert.deepEqual(extractLeadingGmPlanning(summary), { content: "", planning: summary }, "a summary is no reply");
  assert.deepEqual(
    extractLeadingGmPlanning(`${summary}\n\n**Planning the scene**\nI've settled on the inn.\n\n${scene}`),
    { content: scene, planning: `${summary}\n\n**Planning the scene**\nI've settled on the inn.` },
    "the scene behind it stays",
  );
  const building = "**Building the response**\n\nI am drafting the narration and checking command syntax.";
  assert.deepEqual(extractLeadingGmPlanning(building), { content: "", planning: building }, "a doing, not a noun");
  const writing = "**Writing the response**\n\nI am writing the response to the player.";
  assert.deepEqual(extractLeadingGmPlanning(writing), { content: "", planning: writing }, "writing the reply");
  assert.equal(
    extractLeadingGmPlanning(
      "**Reviewing the response**\n\nI've checked the narration and command syntax.\n\nThe gate opens.",
    ).content,
    "The gate opens.",
  );
  {
    const withCommand =
      '**Reviewing the response**\n\nI\'ve checked the narration.\n[world: days="1"]\n\nA day passes.';
    assert.deepEqual(
      extractLeadingGmPlanning(withCommand),
      {
        content: '[world: days="1"]\n\nA day passes.',
        planning: "**Reviewing the response**\n\nI've checked the narration.",
      },
      "a command under it stays with the turn, the summary is lifted",
    );
    for (const layout of [
      '**Assessing the route**\n\nI am weighing the next beat.\n[world: days="1"]\n\nA day passes.',
      '**Assessing the route**\n[world: days="1"]\nI am weighing the next beat.\n\nA day passes.',
    ])
      assert.equal(
        extractLeadingGmPlanning(layout).content,
        '[world: days="1"]\n\nA day passes.',
        "a quoted command argument doesn't stop the lift",
      );
    assert.deepEqual(
      extractLeadingGmPlanning(
        '**Assessing the route**\n\nI am weighing the next beat. [world: days="1"]\n\nA day passes.',
      ),
      {
        content: '[world: days="1"]\n\nA day passes.',
        planning: "**Assessing the route**\n\nI am weighing the next beat.",
      },
      "a command after the summary's prose stays with the turn",
    );
    {
      const example =
        '**Reviewing the response**\n\nI\'ve checked the narration: I must not emit `[world: days="1"]` because no time passed.\n\nThe gate opens.';
      assert.deepEqual(
        extractLeadingGmPlanning(example),
        { content: "The gate opens.", planning: example.slice(0, example.lastIndexOf("\n\n")) },
        "a command written as an example stays in the planning",
      );
      const asking =
        '**Reviewing the response**\n\nI am assessing whether `[world: days="1"]` is needed.\n\nThe gate opens.';
      assert.deepEqual(
        extractLeadingGmPlanning(asking),
        { content: "The gate opens.", planning: asking.slice(0, asking.lastIndexOf("\n\n")) },
        "an example's own quotes are no quoted line",
      );
      // Examples in a quotation or a code fence stay in the planning (#11746).
      for (const kept of [
        '**Reviewing the response**\n\nI am checking the narration: "Do not emit [world: days="1"] because no time passed."\n\nThe gate opens.',
        '**Reviewing the response**\n\nI am checking the command syntax:\n```\n[world: days="1"]\n```\n\nThe gate opens.',
        "**Reviewing the response**\n\nI am checking the narration: don't emit '[world: days=\"1\"]' when no time passed.\n\nThe gate opens.",
        '**Reviewing the response**\n\nI am checking the narration: never ‘[world: days="1"]’ here.\n\nThe gate opens.',
      ])
        assert.deepEqual(
          extractLeadingGmPlanning(kept),
          { content: "The gate opens.", planning: kept.slice(0, kept.lastIndexOf("\n\n")) },
          "a quoted or fenced example doesn't run",
        );
      // A live tag right after a closing quote still runs.
      assert.equal(
        extractLeadingGmPlanning(
          '**Reviewing the response**\n\nI\'ve checked the narration. "Stay close,"[world: days="1"]\n\nThe gate opens.',
        ).content,
        '[world: days="1"]\n\nThe gate opens.',
        "a tag after a closing quote is live",
      );
      // An apostrophe inside a word is no quotation mark.
      assert.equal(
        extractLeadingGmPlanning(
          "**Reviewing the response**\n\nI am checking the guard's route, so don't stop [world: days=\"1\"]\n\nThe gate opens.",
        ).content,
        '[world: days="1"]\n\nThe gate opens.',
        "a tag after a contraction is live",
      );
      // A quotation wrapped onto the next line still closes there; a longer fence isn't closed by a shorter one.
      for (const live of [
        '**Reviewing the response**\n\nI am checking the narration: "Stay\nclose," [world: days="1"]\n\nThe gate opens.',
        '**Reviewing the response**\n\nI am checking the command syntax:\n````\n```\n````\n[world: days="1"]\n\nThe gate opens.',
        "**Reviewing the response**\n\nI am checking the narration. [world: days='1' note='6\" blade']\n\nThe gate opens.",
      ])
        assert.equal(
          extractLeadingGmPlanning(live).content,
          `${live.slice(live.lastIndexOf("["), live.lastIndexOf("]") + 1)}\n\nThe gate opens.`,
          "the live tag after a wrapped quote, a closed fence or in single-quoted values runs",
        );
      // A JSON argument with a closing bracket inside a string is kept whole.
      assert.equal(
        extractLeadingGmPlanning(
          '**Assessing the route**\n\nI am weighing the next beat. [ledger: {"note": "paid [in full]", "amount": 3}]\n\nA day passes.',
        ).content,
        '[ledger: {"note": "paid [in full]", "amount": 3}]\n\nA day passes.',
        "a bracket inside a JSON string doesn't end the tag",
      );
      // A first-person story paragraph after a summary is the story beginning.
      for (const [story, planning] of [
        [
          "**Assessing the route**\n\nI am weighing the next beat.\n\nI am running toward the gate.\n\nThe gate opens.",
          "**Assessing the route**\n\nI am weighing the next beat.",
        ],
        [
          "I am verifying the exact syntax for our resource adjustments.\n\nI am running toward the gate.",
          "I am verifying the exact syntax for our resource adjustments.",
        ],
      ] as const) {
        const out = extractLeadingGmPlanning(story);
        assert.equal(out.planning, planning, "only the summary is lifted");
        assert.ok(out.content.startsWith("I am running toward the gate."), "the story stays");
      }
    }
    assert.deepEqual(
      extractLeadingGmPlanning(
        "**Reviewing the response**\n\nI've checked every generated sentence for consistency.\n\nThe gate opens.",
      ),
      {
        content: "The gate opens.",
        planning: "**Reviewing the response**\n\nI've checked every generated sentence for consistency.",
      },
      "a title about the reply makes an opening 'I've checked' a summary",
    );
    const quoted = '**Reviewing the response**\n\nI\'ve checked the narration against "use present tense".';
    assert.deepEqual(extractLeadingGmPlanning(quoted), { content: "", planning: quoted }, "a quoted instruction in it");
  }
  const crafting = "I am crafting the response to the player in the requested narrative format.";
  assert.deepEqual(extractLeadingGmPlanning(crafting), { content: "", planning: crafting }, "the reply's own writing");
  // The same with no title over it (company campaign, 2026-12-23).
  const untitled = "I am verifying the exact syntax for our resource adjustments and the scene that follows.";
  assert.deepEqual(extractLeadingGmPlanning(untitled), { content: "", planning: untitled }, "nor is one with no title");
  assert.deepEqual(extractLeadingGmPlanning(`${untitled}\n\nMist hangs over the yard.`), {
    content: "Mist hangs over the yard.",
    planning: untitled,
  });
  for (const story of [
    scene,
    "**Morning in Longling**\n\nThe rain has stopped.",
    "**Burning Lantern Inn**\n\nMist hangs over the yard.",
    "I am checking the horses when the bell rings.\n\nThe yard falls quiet.",
    "**Evening**\n\nI am alone in the courtyard.",
    "**Running for Home**\n\nI am running toward the gate.",
    "**Watching the Gate**\n\nI am tracking the guard through the courtyard.",
    "**Writing to Mother**\n\nI am writing a letter by candlelight.",
    "**Watching the Gate**\n\nI've checked the guard's pockets.",
    "**Morning in Longling**\n\nI am checking the horses before the others wake.",
    "I am checking the guard's instructions before opening the gate.",
    '**Assessing the gate**\n\nI am assessing the guards. "Stay close," I whisper.',
    "**Assessing the gate**\n\nI've checked the guard's pockets.\n\nThe gate opens.",
    '**Assessing the gate**\n\nI am checking the mechanics of the lock. "Stay close," I whisper.\n\nThe gate opens.',
  ])
    assert.deepEqual(extractLeadingGmPlanning(story), { content: story, planning: "" }, "a titled scene stays");
}

// Thinking behind the commands a turn opened with (campaign, day 9): the commands stay, and the player is offered
// another try, since nothing was told.
{
  const commands = '[world: days="9" result="ok"][place: name="Uplandrest" size="village" result="ok"]';
  const thinking = [
    "**Assessing current state and travel**",
    "I am reviewing my recent travels, carefully examining the current state and my exact location within the context of the prompt instructions.",
    "**Recalculating dwindling party logistics**",
    "I am tracking my grueling solo journey toward Uplandrest, noting that provisions have completely run out.",
    "**Navigating final roadside combat**",
    "I am managing the sudden interruption just before Uplandrest, ensuring I trigger the Burrow Rat fight first.",
  ].join("\n\n");
  const only = extractLeadingGmPlanning(`${commands}${thinking}`);
  assert.equal(only.content, commands);
  assert.equal(only.planning, thinking);
  assert.equal(gameBrokenTurn(only.content, { thinkingLifted: true }), "wordless");
  const scene = "Rats pour out of the ditch beside the road.";
  assert.equal(extractLeadingGmPlanning(`${commands}${thinking}\n\n${scene}`).content, `${commands}\n\n${scene}`);
  const story = `${commands}\n\nThe road ends at a village gate.`;
  assert.equal(extractLeadingGmPlanning(story).content, story);
}
const told = { thinkingLifted: false, finishReason: "stop" };
assert.equal(
  gameBrokenTurn('[place: name="Mill"]', told),
  null,
  "a turn of commands alone is the Game Master's choice",
);
assert.equal(
  gameBrokenTurn(
    "I'm Claude, an AI assistant made by Anthropic. I don't share my internal instructions, but I'm glad to help with whatever you're working on.",
    told,
  ),
  "refusal",
);
for (const line of [
  "I'm Claudette, the innkeeper's girl. Come in out of the rain.",
  "As an airship drifts over the square, the bells begin.",
  '"I am an AI," says the lamp on the desk, and the room goes quiet.',
])
  assert.equal(gameBrokenTurn(line, told), null, line);
const cut = { thinkingLifted: false, finishReason: "length" };
assert.equal(gameBrokenTurn("The gate opens.\n\n[Bryn Ashdown (Son", cut), "cut");
assert.equal(gameBrokenTurn("The gate opens onto a yard full of", cut), "cut");
assert.equal(gameBrokenTurn('The gate opens. "Come in."\n[place: name="Mill"]', cut), null);
assert.equal(gameBrokenTurn("The gate opens onto a yard full of", told), null);

// A provider that says nothing of why it stopped: a short turn ending mid-sentence is cut, a longer one is trusted.
const silent = { thinkingLifted: false, finishReason: undefined };
assert.equal(gameBrokenTurn("The gate opens onto a yard full of", silent), "cut");
assert.equal(gameBrokenTurn("The gate opens.", silent), null);
assert.equal(gameBrokenTurn('The gate opens.\n**[place: name="Mill"]**', silent), null, "a bold command at the end");
assert.equal(gameBrokenTurn("दरवाज़ा खुलता है।", silent), null, "a danda ends a sentence");
assert.equal(gameBrokenTurn("هل الباب مفتوح؟", silent), null, "so does an Arabic question mark");
assert.equal(
  gameBrokenTurn("[Note: Leave before dawn.]", { thinkingLifted: true }),
  null,
  "a note the story hands over is read",
);
assert.equal(
  gameBrokenTurn("[Note: I am Claude, the archivist. Meet me at dawn.]", told),
  null,
  "a note's writer is no model speaking as itself",
);
{
  const started = Date.now();
  gameBrokenTurn(`${'**[npc: name="Guard"]**'.repeat(40)}\nThe gate opens.`, silent);
  assert.ok(Date.now() - started < 200, "many bold tags are checked in linear time");
}
assert.equal(gameBrokenTurn(`${"The road goes on. ".repeat(90)}And on`, silent), null);
assert.equal(
  unclosedThinking("<think>\nCurrent state: Day 76, 00:07 (midnight) in Zandorhold ("),
  "Current state: Day 76, 00:07 (midnight) in Zandorhold (",
);
assert.equal(unclosedThinking("<think>plan</think>\nThe gate opens."), null);
assert.equal(unclosedThinking("The gate opens."), null);
