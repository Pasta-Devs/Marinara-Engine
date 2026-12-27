import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { type ChatMLMessage } from "../../../packages/shared/src/index.js";
import {
  getMessageHiddenFromAICharacterIds,
  groupSpeakerInstruction,
  injectIntoOutputFormatOrLastUser,
  stripSpeakerTagsExceptLastAssistant,
  type SimpleMessage,
} from "../../../packages/server/src/routes/generate/generate-route-utils.js";
import {
  createPromptHistoryReader,
  isMessageHiddenFromAIForCharacter,
} from "../../../packages/server/src/services/generation/message-history.js";
import { filterPromptMessagesForCharacterAudience } from "../../../packages/server/src/services/generation/prompt-message-scope.js";
import {
  mergeAdjacentMessages,
  squashLeadingSystemMessages,
} from "../../../packages/server/src/services/prompt/merger.js";
import { wrapContent, wrapGroup } from "../../../packages/server/src/services/prompt/format-engine.js";
import {
  scopeIndividualGroupMessagesForTarget,
  scopeLorebookPromptMessagesForCharacter,
} from "../../../packages/server/src/services/generation/prompt-message-scope.js";
import {
  createPromptCardTexts,
  recordCardText,
  recordReferencedCard,
  type PromptCardTexts,
} from "../../../packages/server/src/services/prompt/card-text.js";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";
import "../fixtures/regression-agent-definitions.js";

{
  const { historyExtra, promptRow } = createPromptHistoryReader();
  const stored = JSON.stringify({ attachments: [{ galleryId: "selfie" }], hiddenFromAICharacterIds: ["pantalone"] });
  const message = { extra: stored, content: "A selfie" };
  const first = historyExtra(message);
  assert.equal(promptRow(message).extra, first, "history passes reuse the parsed record");
  assert.equal(message.extra, stored, "the source still holds the stored text for revision checks");
  assert.notEqual(createPromptHistoryReader().historyExtra(message), first, "another request reads its own record");
  message.extra = JSON.stringify({ ...first, attachments: [{ galleryId: "selfie", imageCaption: "A cat" }] });
  assert.deepEqual(historyExtra(message).attachments, [{ galleryId: "selfie", imageCaption: "A cat" }]);
  assert.equal(isMessageHiddenFromAIForCharacter(promptRow(message), "pantalone"), true);
  message.extra = "{";
  assert.deepEqual(historyExtra(message), {}, "malformed replacement data cannot expose earlier details");
}

const selectivelyHiddenMessage = {
  extra: JSON.stringify({ hiddenFromAICharacterIds: ["pantalone", "pantalone", " dottore ", 42] }),
};
assert.deepEqual(
  getMessageHiddenFromAICharacterIds(selectivelyHiddenMessage),
  ["pantalone", "dottore"],
  "per-character AI visibility should normalize valid unique character IDs",
);
assert.equal(
  isMessageHiddenFromAIForCharacter(selectivelyHiddenMessage, "pantalone"),
  true,
  "a selectively hidden message should be excluded from the selected character's context",
);
assert.equal(
  isMessageHiddenFromAIForCharacter(selectivelyHiddenMessage, "maukie"),
  false,
  "a selectively hidden message should remain visible to non-selected characters",
);
assert.equal(
  isMessageHiddenFromAIForCharacter({ extra: { hiddenFromAI: true } }, "maukie"),
  true,
  "legacy global AI visibility should continue to hide messages from every character",
);
const audienceScopedHistory: ChatMLMessage[] = [
  {
    role: "user",
    content: "<chat_history>\nVisible setup\n</chat_history>",
    contextKind: "history",
  },
  {
    role: "assistant",
    content: "<last_message>\nPantalone's private clue\n</last_message>",
    contextKind: "history",
    characterId: "dottore",
    hiddenFromAICharacterIds: ["pantalone"],
  },
];
const pantaloneHistory = filterPromptMessagesForCharacterAudience(audienceScopedHistory, ["pantalone"]);
assert.equal(pantaloneHistory.length, 1, "the selected character should not receive the restricted history message");
assert.match(
  pantaloneHistory[0]!.content,
  /^<last_message>[\s\S]*Visible setup[\s\S]*<\/last_message>$/,
  "history wrappers should be repaired after a restricted message is removed",
);
assert.equal(
  filterPromptMessagesForCharacterAudience(audienceScopedHistory, ["dottore"]).length,
  2,
  "other group characters should keep the restricted message in context",
);
const characterStartHistory: ChatMLMessage[] = [
  { role: "user", content: "Shared opening", contextKind: "history" },
  {
    role: "assistant",
    content: "Maukie enters",
    contextKind: "history",
    characterId: "maukie",
    conversationStartForCharacterIds: ["maukie"],
  },
  { role: "user", content: "Welcome, Maukie", contextKind: "history" },
];
assert.deepEqual(
  filterPromptMessagesForCharacterAudience(characterStartHistory, ["maukie"]).map((message) => message.content),
  ["Maukie enters", "Welcome, Maukie"],
  "a character-specific New Start should exclude earlier history only for that character",
);
assert.deepEqual(
  filterPromptMessagesForCharacterAudience(characterStartHistory, ["dottore"]).map((message) => message.content),
  ["Shared opening", "Maukie enters", "Welcome, Maukie"],
  "other characters should retain history before another character's New Start",
);
assert.equal(
  mergeAdjacentMessages(characterStartHistory).length,
  3,
  "prompt merging must preserve character-specific context boundaries",
);
assert.equal(
  mergeAdjacentMessages([
    { role: "user", content: "Visible", contextKind: "history" },
    {
      role: "user",
      content: "Private",
      contextKind: "history",
      hiddenFromAICharacterIds: ["pantalone"],
    },
  ]).length,
  2,
  "prompt assembly must not merge messages with different character audiences",
);
const mergedRestrictedHistory = mergeAdjacentMessages([
  {
    role: "user",
    content: "First private detail",
    contextKind: "history",
    hiddenFromAICharacterIds: ["pantalone"],
  },
  {
    role: "user",
    content: "Second private detail",
    contextKind: "history",
    hiddenFromAICharacterIds: ["pantalone"],
  },
]);
assert.equal(mergedRestrictedHistory.length, 1, "messages with the same restricted audience may still merge");
assert.deepEqual(
  mergedRestrictedHistory[0]!.hiddenFromAICharacterIds,
  ["pantalone"],
  "merged messages should retain their restricted audience",
);
assert.equal(
  mergeAdjacentMessages([
    { role: "user", content: "First shared secret", hiddenFromAICharacterIds: ["pantalone", "dottore"] },
    { role: "user", content: "Second shared secret", hiddenFromAICharacterIds: ["dottore", "pantalone"] },
  ]).length,
  1,
  "equivalent character audiences should merge regardless of selection order",
);
assert.equal(
  squashLeadingSystemMessages([
    { role: "system", content: "Visible system context" },
    { role: "system", content: "Private event", hiddenFromAICharacterIds: ["pantalone"] },
  ]).length,
  2,
  "system-message squashing should not combine different character audiences",
);
const audienceScopedSystemMessages = squashLeadingSystemMessages([
  { role: "system", content: "Public setup A" },
  { role: "system", content: "Public setup B" },
  { role: "system", content: "Private setup A", hiddenFromAICharacterIds: ["pantalone", "dottore"] },
  { role: "system", content: "Private setup B", hiddenFromAICharacterIds: ["dottore", "pantalone"] },
  { role: "user", content: "Continue" },
]);
assert.deepEqual(
  audienceScopedSystemMessages.map((message) => message.content),
  ["Public setup A\n\nPublic setup B", "Private setup A\n\nPrivate setup B", "Continue"],
  "leading system messages should squash within contiguous equivalent audience runs",
);
assert.deepEqual(
  audienceScopedSystemMessages[1]!.hiddenFromAICharacterIds,
  ["pantalone", "dottore"],
  "squashed system runs should retain their character audience",
);
const maukieRestrictedRun: ChatMLMessage[] = [
  { role: "user", content: "Visible before private run", contextKind: "history" },
  ...Array.from({ length: 16 }, (_, index) => ({
    role: index % 2 === 0 ? ("user" as const) : ("assistant" as const),
    content: `Private run message ${index + 1}`,
    contextKind: "history" as const,
    hiddenFromAICharacterIds: ["maukie"],
  })),
  { role: "user", content: "Visible after private run", contextKind: "history" },
];
assert.deepEqual(
  filterPromptMessagesForCharacterAudience(maukieRestrictedRun, ["powers-that-be"]).map((message) => message.content),
  maukieRestrictedRun.map((message) => message.content),
  "every message in a character-scoped run should remain visible to other responding characters",
);
assert.deepEqual(
  filterPromptMessagesForCharacterAudience(maukieRestrictedRun, ["maukie"]).map((message) => message.content),
  ["Visible before private run", "Visible after private run"],
  "every message in a character-scoped run should be removed for the restricted character",
);

const cases: RegressionCase[] = [
  {
    // #10593: live generation lacked the names line Peek Prompt showed, so the model tagged first names or nothing.
    name: "the merged group speaker instruction names every character and asks for their exact names",
    run() {
      const instruction = groupSpeakerInstruction(["Gon Freecss", "Killua Zoldyck"]);
      assert.match(instruction, /Example: <speaker="Gon Freecss">"Hello there,"<\/speaker>/);
      assert.match(instruction, /Available characters: Gon Freecss, Killua Zoldyck\. Use their exact names\.$/);
    },
  },
  {
    name: "group speaker instructions prefer output format and otherwise use the last user turn",
    run() {
      const withOutputFormat: SimpleMessage[] = [
        { role: "system", content: "base system" },
        { role: "user", content: "<output_format>\nexisting rule\n</output_format>" },
      ];
      injectIntoOutputFormatOrLastUser(withOutputFormat, "speaker tag rule", { indent: true });

      assert.match(withOutputFormat[1]?.content ?? "", /existing rule\n    speaker tag rule\n<\/output_format>/);

      const withoutOutputFormat: SimpleMessage[] = [
        { role: "system", content: "base system" },
        { role: "user", content: "latest user turn" },
        { role: "assistant", content: "assistant prefill" },
      ];
      injectIntoOutputFormatOrLastUser(withoutOutputFormat, "speaker tag rule", { indent: true });

      assert.equal(withoutOutputFormat[1]?.content, "latest user turn\n\nspeaker tag rule");
      assert.equal(withoutOutputFormat[2]?.content, "assistant prefill");
    },
  },
  {
    name: "group speaker tag cleanup preserves the latest assistant example",
    run() {
      const messages: SimpleMessage[] = [
        { role: "system", content: "base system" },
        { role: "assistant", content: '<speaker="Dottore">"An older line."</speaker>' },
        { role: "user", content: '<speaker="Mari">"A user-authored tag."</speaker>' },
        { role: "assistant", content: '<speaker="Pantalone">"The latest example."</speaker>' },
      ];

      stripSpeakerTagsExceptLastAssistant(messages);

      assert.equal(messages[1]?.content, '"An older line."');
      assert.equal(messages[2]?.content, '"A user-authored tag."');
      assert.equal(messages[3]?.content, '<speaker="Pantalone">"The latest example."</speaker>');
    },
  },
  {
    name: "manual group generation does not inject a duplicate recent transcript prompt",
    run() {
      const routeSource = readFileSync(
        new URL("../../../packages/server/src/services/generation/run-generation.ts", import.meta.url),
        "utf8",
      );
      const forbiddenFragments = [
        ["recent", "_group", "_transcript"].join(""),
        ["Recent visible", " group transcript"].join(""),
        ["ignore the user's latest", " visible reply"].join(""),
        ["buildManual", "GroupRecent", "Transcript"].join(""),
      ];

      for (const fragment of forbiddenFragments) {
        assert.equal(routeSource.includes(fragment), false, `${fragment} must not be present in run-generation.ts`);
      }
    },
  },
  {
    name: "individual group turns drop other cards with non-Latin names",
    run() {
      for (const format of ["xml", "markdown"] as const) {
        const scoped = scopeIndividualGroupMessagesForTarget(
          [
            {
              role: "system",
              content: [
                wrapContent("Hong card only.", "홍길동", format, 1),
                wrapContent("Kim card only.", "김 철수", format, 1),
                wrapContent("Ram card only.", "Dr. राम", format, 1),
              ].join("\n"),
              contextKind: "prompt",
            },
          ],
          "hong",
          [
            { id: "hong", name: "홍길동" },
            { id: "kim", name: "김 철수" },
            { id: "ram", name: "Dr. राम" },
          ],
        );

        const content = scoped[0]?.content ?? "";
        assert.match(content, /Hong card only\./u, format);
        assert.doesNotMatch(content, /Kim card only\./u, format);
        assert.doesNotMatch(content, /Ram card only\./u, format);
      }
    },
  },
  {
    name: "individual group turns drop only the other members' recorded cards (#9904)",
    run() {
      const characters = [
        { id: "alice", name: "Alice", description: "Alice charts the northern coast." },
        { id: "bob", name: "Bob", description: "Bob hides his debts from the guild." },
      ];
      const aliceCard = wrapContent(
        wrapContent(characters[0]!.description, "description", "xml", 2),
        "Alice",
        "xml",
        1,
      );
      const bobCard = wrapContent(wrapContent(characters[1]!.description, "description", "xml", 2), "Bob", "xml", 1);
      const bobDepthPrompt = "Bob answers every question with a question.";
      const cardTexts = createPromptCardTexts();
      recordCardText(cardTexts.cards, "alice", aliceCard);
      recordCardText(cardTexts.cards, "bob", bobCard);
      recordCardText(cardTexts.injections, "bob", bobDepthPrompt);
      const messages = () => [
        {
          role: "system" as const,
          content: wrapContent([aliceCard, bobCard].join("\n"), "Character Info", "xml"),
          contextKind: "prompt" as const,
        },
        {
          role: "system" as const,
          content: wrapContent("<Bob>\nBob owes the guild forty crowns.\n</Bob>", "Lorebook", "xml"),
          contextKind: "prompt" as const,
        },
        {
          role: "system" as const,
          content: "Author's Note: remember that Bob hides his debts from the guild.",
          contextKind: "injection" as const,
        },
        { role: "system" as const, content: bobDepthPrompt, contextKind: "injection" as const },
      ];
      const aliceMessages = scopeIndividualGroupMessagesForTarget(
        messages(),
        "alice",
        characters,
        undefined,
        cardTexts,
      );
      const alice = aliceMessages.map((message) => message.content).join("\n");
      assert.match(alice, /<Bob>\s*Bob owes the guild forty crowns\.\s*<\/Bob>/u, "a lorebook entry about Bob stays");
      assert.match(alice, /Author's Note: remember that Bob hides his debts/u, "an Author's Note quoting him stays");
      assert.match(alice, /<alice>\s*<description>\s*Alice charts the northern coast\./u);
      assert.doesNotMatch(alice, /<bob>/u, "Bob's card is dropped from Alice's turn");
      assert.doesNotMatch(alice, /Bob answers every question/u, "so is his depth prompt");
      assert.doesNotMatch(aliceMessages[0]!.content, /\n[ \t]*\n/u, "no blank line is left where the card was");

      const bob = scopeIndividualGroupMessagesForTarget(messages(), "bob", characters, undefined, cardTexts)
        .map((message) => message.content)
        .join("\n");
      assert.doesNotMatch(bob, /Alice charts the northern coast/u);
      assert.match(bob, /Bob answers every question/u, "a responder keeps its own depth prompt");

      // An Author's Note with the same text as Bob's depth prompt is shared, so one copy stays in Alice's turn.
      const withNote = [
        ...messages(),
        { role: "system" as const, content: bobDepthPrompt, contextKind: "injection" as const },
      ];
      const aliceWithNote = scopeIndividualGroupMessagesForTarget(withNote, "alice", characters, undefined, cardTexts)
        .map((message) => message.content)
        .join("\n");
      assert.equal(aliceWithNote.match(/Bob answers every question/gu)?.length, 1, "the matching Author's Note stays");
    },
  },
  {
    name: "an individual turn built for its responder alone is not scoped (#9904)",
    run() {
      const characters = [
        { id: "alice", name: "Alice", description: "Alice charts the northern coast." },
        { id: "bob", name: "Bob", description: "Bob hides his debts from the guild." },
      ];
      const cardTexts = createPromptCardTexts();
      recordCardText(cardTexts.cards, "alice", "<Alice>\nAlice charts the northern coast.\n</Alice>");
      const scoped = scopeIndividualGroupMessagesForTarget(
        [
          { role: "system", content: "<Alice>\nAlice charts the northern coast.\n</Alice>", contextKind: "prompt" },
          { role: "system", content: "<Bob>\nBob hides his debts from the guild.\n</Bob>", contextKind: "prompt" },
        ],
        "alice",
        characters,
        undefined,
        cardTexts,
      );
      assert.equal(scoped.length, 2);
      assert.match(scoped[1]!.content, /Bob hides his debts from the guild\./u, "Bob's card was never assembled here");
    },
  },
  {
    name: "a recorded card the prompt no longer holds falls back to the name checks for that character only",
    run() {
      const characters = [
        { id: "alice", name: "Alice", description: "Alice charts the northern coast." },
        { id: "bob", name: "Bob", description: "Bob hides his debts from the guild." },
        { id: "carol", name: "Carol", description: "Carol keeps the lighthouse lit." },
      ];
      const cardTexts: PromptCardTexts = createPromptCardTexts();
      recordCardText(cardTexts.cards, "alice", "<Alice>\nAlice charts the northern coast.\n</Alice>");
      recordCardText(cardTexts.cards, "bob", "<Bob>\nBob hides his debts from the guild.\n</Bob>");
      recordCardText(cardTexts.cards, "carol", "<Carol>\nCarol keeps the lighthouse lit.\n</Carol>");
      const scoped = scopeIndividualGroupMessagesForTarget(
        [
          {
            role: "system",
            content: [
              "<Alice>\nAlice charts the northern coast.\n</Alice>",
              // A prompt regex changed Bob's card after it was built.
              "<Bob>\nBob hides his DEBTS from the guild.\n</Bob>",
              "<Carol>\nCarol keeps the lighthouse lit.\n</Carol>",
            ].join("\n"),
            contextKind: "prompt",
          },
          { role: "system", content: "<Carol>\nCarol owes Bob a favour.\n</Carol>", contextKind: "prompt" },
        ],
        "alice",
        characters,
        undefined,
        cardTexts,
      )
        .map((message) => message.content)
        .join("\n");
      assert.doesNotMatch(scoped, /DEBTS/u, "the changed card is still dropped");
      assert.doesNotMatch(scoped, /lighthouse/u, "Carol's recorded card is dropped exactly");
      assert.match(scoped, /Carol owes Bob a favour\./u, "and a lorebook block about Carol stays");

      // Bob's fallback leaves Alice's own depth prompt whole, though it repeats his description.
      const aliceDepth = "Alice knows one secret.\nBob hides his debts from the guild.";
      recordCardText(cardTexts.injections, "alice", aliceDepth);
      const withDepth = scopeIndividualGroupMessagesForTarget(
        [
          {
            role: "system",
            content: [
              "<Alice>\nAlice charts the northern coast.\n</Alice>",
              "<Bob>\nBob hides his DEBTS from the guild.\n</Bob>",
            ].join("\n"),
            contextKind: "prompt",
          },
          { role: "system", content: aliceDepth, contextKind: "injection" },
        ],
        "alice",
        characters,
        undefined,
        cardTexts,
      );
      assert.doesNotMatch(withDepth[0]!.content, /DEBTS/u, "Bob's changed card still goes");
      assert.equal(withDepth.at(-1)?.content, aliceDepth, "Alice's depth prompt stays as it was");

      // A changed Markdown card ends where a card kept whole begins, here the responder's own.
      const markdownCard = (name: string, text: string) => wrapContent(text, name, "markdown", 1);
      const markdownTexts = createPromptCardTexts();
      recordCardText(markdownTexts.cards, "alice", markdownCard("Alice", "Alice charts the northern coast."));
      recordCardText(markdownTexts.cards, "bob", markdownCard("Bob", "Bob hides his debts from the guild."));
      recordCardText(markdownTexts.cards, "carol", markdownCard("Carol", "Carol keeps the lighthouse lit."));
      const [cast] = scopeIndividualGroupMessagesForTarget(
        [
          {
            role: "system",
            content: [
              "## Characters",
              markdownCard("Bob", "Bob hides his DEBTS from the guild."),
              markdownCard("Carol", "Carol keeps the lighthouse lit."),
              markdownCard("Alice", "Alice charts the northern coast."),
              "## Lorebook\nCarol owes Bob a favour.",
            ].join("\n"),
            contextKind: "prompt",
          },
        ],
        "alice",
        characters,
        undefined,
        markdownTexts,
      );
      assert.equal(
        cast!.content,
        "## Characters\n### Alice\nAlice charts the northern coast.\n## Lorebook\nCarol owes Bob a favour.",
        "Markdown: the changed card goes and the responder's card after it stays",
      );
    },
  },
  {
    name: "an individual turn drops its own referenced card and keeps the other members' (#9905)",
    run() {
      const characters = [
        { id: "alice", name: "Alice", description: "Alice charts the northern coast." },
        { id: "bob", name: "Bob", description: "Bob hides his debts from the guild." },
      ];
      const referenced = (id: string, description: string) =>
        wrapContent(
          [wrapContent(id, "character_id", "xml", 2), wrapContent(description, "description", "xml", 2)].join("\n"),
          "referenced_character",
          "xml",
          1,
        );
      const aliceReference = referenced("alice", characters[0]!.description);
      const bobReference = referenced("bob", characters[1]!.description);
      const cardTexts = createPromptCardTexts();
      recordCardText(cardTexts.cards, "alice", "<Alice>\nAlice charts the northern coast.\n</Alice>");
      recordCardText(cardTexts.cards, "bob", "<Bob>\nBob hides his debts from the guild.\n</Bob>");
      recordReferencedCard(cardTexts.references, "alice", aliceReference);
      recordReferencedCard(cardTexts.references, "bob", bobReference);
      const messages = (references: string[]) => [
        {
          role: "system" as const,
          content: wrapContent(references.join("\n"), "referenced_characters", "xml"),
          contextKind: "prompt" as const,
        },
        {
          role: "system" as const,
          content:
            "<Alice>\nAlice charts the northern coast.\n</Alice>\n<Bob>\nBob hides his debts from the guild.\n</Bob>",
          contextKind: "prompt" as const,
        },
      ];
      const alice = scopeIndividualGroupMessagesForTarget(
        messages([aliceReference, bobReference]),
        "alice",
        characters,
        undefined,
        cardTexts,
      );
      assert.match(alice[0]!.content, /<character_id>\s*bob/u, "Alice reads Bob's referenced card");
      assert.doesNotMatch(alice[0]!.content, /<character_id>\s*alice/u, "her own is a second copy of her card");
      assert.match(alice[0]!.content, /Bob hides his debts from the guild\./u, "with his card text");
      assert.equal(alice[1]!.content, "<Alice>\nAlice charts the northern coast.\n</Alice>");

      const bob = scopeIndividualGroupMessagesForTarget(
        messages([bobReference]),
        "bob",
        characters,
        undefined,
        cardTexts,
      );
      assert.equal(bob.length, 1, "a referenced-cards block with only Bob's own card is left out whole");
      assert.equal(bob[0]!.content, "<Bob>\nBob hides his debts from the guild.\n</Bob>");
    },
  },
  {
    name: "a short recorded text inside another member's card never splits that card (#9904)",
    run() {
      const characters = [
        { id: "alice", name: "Alice" },
        { id: "carol", name: "Carol" },
        { id: "bob", name: "Bob" },
      ];
      const bobCard = wrapContent(
        [
          wrapContent("Stay in character.", "system_prompt", "xml", 2),
          wrapContent("BOB_SECRET: Bob is a spy.", "description", "xml", 2),
        ].join("\n"),
        "Bob",
        "xml",
        1,
      );
      const cardTexts = createPromptCardTexts();
      recordCardText(cardTexts.cards, "alice", "<Alice>\nAlice charts the coast.\n</Alice>");
      // Recorded first, as Carol's example dialogue is when its marker comes before Character Info.
      recordCardText(cardTexts.cards, "carol", "Stay in character.");
      recordCardText(cardTexts.cards, "bob", bobCard);
      const alice = scopeIndividualGroupMessagesForTarget(
        [
          { role: "system", content: "Stay in character.", contextKind: "prompt" },
          {
            role: "system",
            content: wrapContent(["<Alice>\nAlice charts the coast.\n</Alice>", bobCard].join("\n"), "Cast", "xml"),
            contextKind: "prompt",
          },
        ],
        "alice",
        characters,
        undefined,
        cardTexts,
      )
        .map((message) => message.content)
        .join("\n");
      assert.doesNotMatch(alice, /BOB_SECRET|<bob>|Stay in character/u, "Bob's whole card and Carol's text go");
      assert.match(alice, /Alice charts the coast\./u);
    },
  },
  {
    name: "removing a card keeps the empty template elements the preset wrote (#9904)",
    run() {
      const characters = [
        { id: "alice", name: "Alice" },
        { id: "bob", name: "Bob" },
      ];
      const cardTexts = createPromptCardTexts();
      recordCardText(cardTexts.cards, "alice", "<Alice>\nAlice charts the coast.\n</Alice>");
      recordCardText(cardTexts.cards, "bob", "<Bob>\nBob hides his debts.\n</Bob>");
      const template = "Reply using this template:\n<inner_thoughts>\n</inner_thoughts>\n<reply>\n</reply>";
      const [alice] = scopeIndividualGroupMessagesForTarget(
        [
          {
            role: "system",
            content: [
              "<characters>\n<Alice>\nAlice charts the coast.\n</Alice>\n</characters>",
              "<dialogue>\n<Bob>\nBob hides his debts.\n</Bob>\n</dialogue>",
              template,
            ].join("\n"),
            contextKind: "prompt",
          },
        ],
        "alice",
        characters,
        undefined,
        cardTexts,
      );
      assert.equal(
        alice!.content,
        `<characters>\n<Alice>\nAlice charts the coast.\n</Alice>\n</characters>\n${template}`,
        "the wrapper Bob's card emptied goes, the template stays",
      );
    },
  },
  {
    name: "the fallback for a changed card keeps that member's referenced card whole (#9905)",
    run() {
      const characters = [
        { id: "alice", name: "Alice", description: "Alice charts the northern coast." },
        { id: "bob", name: "Bob", description: "Bob hides his debts from the guild." },
      ];
      const bobReference = wrapContent(
        [
          wrapContent("bob", "character_id", "xml", 2),
          wrapContent(characters[1]!.description, "description", "xml", 2),
        ].join("\n"),
        "referenced_character",
        "xml",
        1,
      );
      const cardTexts = createPromptCardTexts();
      recordCardText(cardTexts.cards, "alice", "<Alice>\nAlice charts the northern coast.\n</Alice>");
      recordCardText(cardTexts.cards, "bob", "<Bob>\nBob hides his debts from the guild.\n</Bob>");
      recordReferencedCard(cardTexts.references, "bob", bobReference);
      const [references, cast] = scopeIndividualGroupMessagesForTarget(
        [
          {
            role: "system",
            content: wrapContent(bobReference, "referenced_characters", "xml"),
            contextKind: "prompt",
          },
          {
            role: "system",
            // A prompt regex renamed Bob's wrapper after the card was built.
            content:
              "<Alice>\nAlice charts the northern coast.\n</Alice>\n<Robert>\nBob hides his debts from the guild.\n</Robert>",
            contextKind: "prompt",
          },
        ],
        "alice",
        characters,
        undefined,
        cardTexts,
      );
      assert.match(references!.content, /<description>\s*Bob hides his debts from the guild\.\s*<\/description>/u);
      assert.doesNotMatch(cast!.content, /Bob hides his debts/u, "the changed card still goes");
    },
  },
  {
    name: "a referenced card reaches only the turns whose text references it, and falls back when changed (#9905)",
    run() {
      const characters = [
        { id: "alice", name: "Alice", description: "Alice charts the northern coast." },
        { id: "bob", name: "Bob", description: "Bob hides his debts from the guild." },
      ];
      const zed = { name: "Zed", description: "ZED_CARD: Zed is the harbor's handler." };
      const zedReference = wrapContent(
        [wrapContent("zed", "character_id", "xml", 2), wrapContent(zed.description, "description", "xml", 2)].join(
          "\n",
        ),
        "referenced_character",
        "xml",
        1,
      );
      const aliceCard = "<Alice>\nAlice charts the northern coast.\n</Alice>";
      const cardTexts = createPromptCardTexts();
      recordCardText(cardTexts.cards, "alice", aliceCard);
      recordCardText(cardTexts.cards, "bob", "<Bob>\nBob hides his debts from the guild.\n</Bob>");
      // Only Alice's own text references Zed.
      recordReferencedCard(cardTexts.references, "zed", zedReference, ["alice"], zed);
      const turn = (target: string, reference: string, cast = `${aliceCard}\n<Bob>\nBob hides his debts.\n</Bob>`) =>
        scopeIndividualGroupMessagesForTarget(
          [
            {
              role: "system",
              content: wrapContent(reference, "referenced_characters", "xml"),
              contextKind: "prompt",
            },
            { role: "system", content: cast, contextKind: "prompt" },
          ],
          target,
          characters,
          undefined,
          cardTexts,
        )
          .map((message) => message.content)
          .join("\n");
      assert.match(turn("alice", zedReference), /ZED_CARD/u, "Alice's turn reads the reference, so it has the card");
      assert.doesNotMatch(turn("bob", zedReference), /ZED_CARD|referenced_character/u, "Bob's turn never read it");
      // A prompt regex changed Zed's card, and Alice's, after they were built; Alice's named block is found.
      const changed = zedReference.replace(/character_id/gu, "card_id");
      const changedCast = "<Alice>\nAlice charts the northern coast.\nShe hums.\n</Alice>";
      const bob = turn("bob", changed, changedCast);
      assert.doesNotMatch(bob, /ZED_CARD/u, "Zed's changed card falls back to his own name and field checks");
      assert.doesNotMatch(bob, /Alice charts/u, "and Alice's to hers");
      assert.match(turn("alice", changed), /ZED_CARD/u, "a turn that reads the reference keeps the changed card");
    },
  },
  {
    name: "an individual turn drops the lorebook entries its responder's scan leaves out, in every wrap format",
    run() {
      const shared = { id: "shared", content: "SHARED_LORE: the guild meets at dusk.\nAnn keeps the ledger." };
      const limited = { id: "limited", content: "<Ann>\nANN_LORE: the ledger is forged.\nShe hides it.\n</Ann>" };
      const quoted = { id: "quoted", content: "Ann keeps the ledger." };
      const depth = { id: "depth", content: "DEPTH_LORE: Ann hums at night." };
      const source = { activatedEntries: [shared, limited, quoted, depth] };
      const template = "Reply using this template:\n<reply>\n</reply>";
      for (const format of ["xml", "markdown", "none"] as const) {
        // As the lore marker emits them: joined, wrapped in their section, then in the section's group.
        const lore = wrapContent([shared.content, limited.content].join("\n\n"), "Lorebook", format);
        const messages = () => [
          {
            role: "system" as const,
            content: wrapGroup(`${lore}\n${template}`, "World", format),
            contextKind: "prompt" as const,
          },
          { role: "system" as const, content: depth.content, contextKind: "injection" as const },
          { role: "user" as const, content: "ANN_LORE: the ledger is forged.", contextKind: "history" as const },
        ];
        const scoped = scopeLorebookPromptMessagesForCharacter(messages(), source, {
          activatedEntries: [shared],
        });
        assert.equal(scoped.length, 2, `${format}: the dropped depth entry's message goes`);
        const [prompt, history] = scoped;
        assert.match(prompt!.content, /SHARED_LORE: the guild meets at dusk\.\s*Ann keeps the ledger\./u, format);
        assert.doesNotMatch(prompt!.content, /ANN_LORE|She hides it|<Ann>/u, `${format}: the limited entry goes whole`);
        assert.match(prompt!.content, /<reply>\n[ \t]*<\/reply>/u, `${format}: the template's empty element stays`);
        assert.equal(history!.content, "ANN_LORE: the ledger is forged.", `${format}: chat history is untouched`);

        const kept = scopeLorebookPromptMessagesForCharacter(messages(), source, source);
        assert.deepEqual(kept, messages(), `${format}: a responder that keeps every entry gets the prompt as it was`);
      }
    },
  },
  {
    name: "a dropped lorebook entry leaves whole the cards that repeat its lines, so card scoping still finds them",
    run() {
      const annDepth = "ANN_DEPTH: she hunts at night.\nAnn is secretly a vampire.";
      const characters = [
        {
          id: "ann",
          name: "Ann",
          description:
            "ANN_SECRET_1: Ann is the hidden heir.\nAnn is secretly a vampire.\nANN_SECRET_3: she never sleeps.",
        },
        { id: "cara", name: "Cara", description: "Cara keeps the light." },
        { id: "ben", name: "Ben", description: "BEN_CARD: Ben runs the ferry." },
      ];
      const shared = { id: "shared", content: "SHARED_LORE: the guild meets at dusk." };
      const limited = { id: "limited", content: "Ann is secretly a vampire." };
      for (const format of ["none", "markdown"] as const) {
        const cards = characters.map(({ name, description }) =>
          wrapContent(wrapContent(description, "description", format, 2), name, format, 1),
        );
        const cardTexts = createPromptCardTexts();
        characters.forEach(({ id }, index) => recordCardText(cardTexts.cards, id, cards[index]!));
        recordCardText(cardTexts.injections, "ann", annDepth);
        const lore = wrapContent([shared.content, limited.content].join("\n\n"), "Lorebook", format);
        const loreScoped = scopeLorebookPromptMessagesForCharacter(
          [
            {
              role: "system",
              content: wrapContent(cards.join("\n"), "Character Info", format),
              contextKind: "prompt",
            },
            { role: "system", content: lore, contextKind: "prompt" },
            { role: "system", content: annDepth, contextKind: "injection" },
          ],
          { activatedEntries: [shared, limited] },
          { activatedEntries: [shared] },
          cardTexts,
        );
        assert.equal(loreScoped[0]!.content, wrapContent(cards.join("\n"), "Character Info", format), format);
        assert.equal(loreScoped[2]!.content, annDepth, `${format}: so is Ann's depth prompt`);
        const ben = scopeIndividualGroupMessagesForTarget(loreScoped, "ben", characters, undefined, cardTexts)
          .map((message) => message.content)
          .join("\n");
        assert.doesNotMatch(ben, /ANN_|secretly a vampire/u, `${format}: Ann's card, depth prompt and entry all go`);
        assert.match(ben, /BEN_CARD: Ben runs the ferry\./u, `${format}: Ben keeps his own card`);
        assert.match(ben, /SHARED_LORE: the guild meets at dusk\./u, `${format}: and the shared entry`);
      }
    },
  },
];

await runNamedCases(cases);
