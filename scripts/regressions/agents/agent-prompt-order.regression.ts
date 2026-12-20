// Agent prompt order (#10162): role and instructions before the cards, this turn's data after the history, author
// notes at the chat's depth, and Activated lorebook entries before or after the chat history by the agent's choice.
import assert from "node:assert/strict";
import {
  getAgentContextSources,
  getAgentLorebookContextMode,
  setAgentLorebookContextMode,
  type AgentContext,
} from "../../../packages/shared/src/index.js";
import {
  executeAgent,
  executeAgentBatch,
  insertAgentAuthorNotes,
} from "../../../packages/server/src/services/agents/agent-executor.js";
import { buildManualIllustratorPromptMessages } from "../../../packages/server/src/services/generation/illustrator-manual-prompt-generation.js";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";
import {
  makeCapturingProvider,
  makeRegressionAgentConfig,
  makeRegressionAgentContext,
} from "../fixtures/prompt-helpers.js";
import "../fixtures/regression-agent-definitions.js";

const ALL_SOURCES = {
  chatHistory: true,
  characters: true,
  persona: true,
  activatedLorebookEntries: true,
  chatSummary: true,
  authorNotes: true,
  trackerData: true,
  recalledMemories: true,
  previousOutput: true,
};

function gameState(label: string) {
  return {
    id: `gs-${label}`,
    chatId: "chat",
    messageId: `m-${label}`,
    swipeIndex: 0,
    committed: true,
    date: `Day 3 ${label}`,
    time: "Dusk",
    location: `LOCATION_${label}`,
    weather: "Rain",
    presentCharacters: [],
  } as any;
}

/** A turn of a chat: `turn` changes everything that differs from one turn to the next. */
function context(turn: string, overrides: Partial<AgentContext> = {}): AgentContext {
  return makeRegressionAgentContext({
    wrapFormat: "xml",
    recentMessages: [
      { role: "user", content: "HIST_1" },
      { role: "assistant", content: "HIST_2" },
      { role: "user", content: "HIST_3" },
      { role: "assistant", content: "HIST_4" },
    ],
    mainResponse: `MAIN_RESPONSE_${turn}`,
    gameState: gameState(turn),
    characters: [{ id: "raven", name: "Raven", description: "CARD_RAVEN" }],
    persona: { name: "Fel", description: "PERSONA_FEL" },
    chatSummary: "SUMMARY_TEXT",
    authorNotes: "AUTHOR_NOTE_TEXT",
    activatedLorebookEntries: [{ id: "lore-1", name: "Gate", content: "LOREBOOK_TEXT" }],
    loadPreviousOutput: async () => `PREVIOUS_OUTPUT_${turn}`,
    memory: {
      _availableBackgrounds: [{ filename: "gate.png", tags: ["gate"] }],
      _currentBackground: `CURRENT_BG_${turn}`,
    },
    ...overrides,
  });
}

function customAgent(extraSources: Record<string, unknown> = {}, id = "custom-order") {
  return makeRegressionAgentConfig({
    id,
    type: id,
    name: "Order Probe",
    isCustomAgent: true,
    promptTemplate: "TEMPLATE_TEXT",
    settings: {
      contextSize: 5,
      maxTokens: 256,
      resultType: "background_change",
      contextSources: { ...ALL_SOURCES, ...extraSources },
    },
  });
}

async function capture(config: any, ctx: AgentContext) {
  const provider = makeCapturingProvider('{"chosen":null}');
  await executeAgent(config, ctx, provider.provider as any, "regression-model");
  return provider.calls[0]!;
}

function assertInOrder(text: string, markers: string[], label: string) {
  let last = -1;
  for (const marker of markers) {
    const index = text.indexOf(marker);
    assert.ok(index > last, `${label}: ${marker} comes after ${markers[markers.indexOf(marker) - 1] ?? "the start"}`);
    last = index;
  }
}

const cases: RegressionCase[] = [
  {
    name: "an agent reads role, instructions, cards, summary and lorebook, then history, this turn's data, the reply",
    async run() {
      const messages = await capture(customAgent(), context("now"));
      const system = messages[0]!.content;
      assertInOrder(
        system,
        [
          "<role>",
          "TEMPLATE_TEXT",
          "<background_selection_rules>",
          "<lore>",
          "CARD_RAVEN",
          "SUMMARY_TEXT",
          "LOREBOOK_TEXT",
        ],
        "system",
      );
      for (const perTurn of ["LOCATION_now", "CURRENT_BG_now", "PREVIOUS_OUTPUT_now", "AUTHOR_NOTE_TEXT", "HIST_1"]) {
        assert.ok(!system.includes(perTurn), `${perTurn} is not in the system prompt`);
      }
      const final = messages.at(-1)!.content;
      assertInOrder(
        final,
        [
          "<current_game_state>",
          "LOCATION_now",
          "CURRENT_BG_now",
          "PREVIOUS_OUTPUT_now",
          "<assistant_response>",
          "MAIN_RESPONSE_now",
        ],
        "final turn",
      );
    },
  },
  {
    name: "the system prompt stays the same from one turn to the next",
    async run() {
      const first = (await capture(customAgent(), context("one")))[0]!.content;
      const second = (await capture(customAgent(), context("two")))[0]!.content;
      assert.equal(second, first);
    },
  },
  {
    name: "a batch keeps the same order and the same system prompt across turns",
    async run() {
      const configs = [
        makeRegressionAgentConfig({ type: "world-state", name: "World State" }),
        makeRegressionAgentConfig({ type: "character-tracker", name: "Character Tracker" }),
      ];
      const batch = async (turn: string) => {
        const provider = makeCapturingProvider("{}");
        await executeAgentBatch(configs as any, context(turn), provider.provider as any, "regression-model");
        return provider.calls[0]!;
      };
      const one = await batch("one");
      const two = await batch("two");
      assert.match(one[0]!.content, /You are a collection of 2 specialized agents/u);
      assertInOrder(
        one[0]!.content,
        ["<role>", "<agent_task", "<lore>", "SUMMARY_TEXT", "LOREBOOK_TEXT"],
        "batch system",
      );
      assert.equal(two[0]!.content, one[0]!.content);
      assertInOrder(one.at(-1)!.content, ["LOCATION_one", "<assistant_response>"], "batch final turn");
    },
  },
  {
    name: "author notes sit at the chat's depth in the agent's history",
    async run() {
      const at = async (authorNotesDepth: number | undefined) => {
        const messages = await capture(
          customAgent({ trackerData: false, previousOutput: false }),
          context("now", { authorNotesDepth }),
        );
        return {
          index: messages.findIndex((message) => message.content.includes("AUTHOR_NOTE_TEXT")),
          messages,
        };
      };
      // System, four history turns, then the final turn.
      const depth0 = await at(0);
      assert.equal(depth0.messages[depth0.index]!.role, "system");
      assert.match(depth0.messages[depth0.index - 1]!.content, /HIST_4/u, "depth 0 follows the history");
      const depth2 = await at(2);
      assert.match(depth2.messages[depth2.index + 1]!.content, /HIST_3/u, "depth 2 sits two messages from the end");
      const deep = await at(40);
      assert.equal(deep.index, 1, "deeper than the history: its first turn");
      const fallback = await at(undefined);
      assert.match(fallback.messages[fallback.index + 1]!.content, /HIST_1/u, "default depth 4");

      // Tracker snapshots after each reply don't count: depth 1 lands before the last reply, not between the
      // reply and its tracker block.
      const tracked = await capture(
        customAgent({ previousOutput: false }),
        context("now", {
          authorNotesDepth: 1,
          recentMessages: [
            { role: "user", content: "HIST_1" },
            { role: "assistant", content: "HIST_2", gameState: gameState("snap") } as any,
          ],
        }),
      );
      const noteAt = tracked.findIndex((message) => message.content.includes("AUTHOR_NOTE_TEXT"));
      assert.match(tracked[noteAt + 1]!.content, /HIST_2/u, "depth 1 sits before the last reply");
      assert.match(tracked[noteAt + 2]!.content, /LOCATION_snap/u, "and its tracker block still follows it");

      const messages = [{ role: "system" as const, content: "S" }];
      insertAgentAuthorNotes(messages, "", 0);
      assert.equal(messages.length, 1, "no notes, no message");
    },
  },
  {
    name: "Activated lorebook entries go before or after the chat history by the agent's choice",
    async run() {
      const before = await capture(customAgent(), context("now"));
      assert.match(before[0]!.content, /LOREBOOK_TEXT/u);
      const after = await capture(customAgent({ activatedLorebookEntriesAfterChat: true }), context("now"));
      assert.doesNotMatch(after[0]!.content, /LOREBOOK_TEXT/u);
      assertInOrder(
        after.at(-1)!.content,
        ["LOREBOOK_TEXT", "<current_game_state>", "<assistant_response>"],
        "after chat",
      );

      // Stored settings: the old switch reads as Before chat; the choice round-trips.
      const legacy = getAgentContextSources({
        isCustomAgent: true,
        settings: { contextSources: { activatedLorebookEntries: true } },
      });
      assert.equal(getAgentLorebookContextMode(legacy), "beforeChat");
      assert.equal(getAgentLorebookContextMode(setAgentLorebookContextMode(legacy, "afterChat")), "afterChat");
      assert.equal(getAgentLorebookContextMode(setAgentLorebookContextMode(legacy, "off")), "off");
      assert.equal(setAgentLorebookContextMode(legacy, "afterChat").activatedLorebookEntries, true);
    },
  },
  {
    name: "a batch puts lorebook entries after the history only when every agent reading them asks for it",
    async run() {
      const batch = async (secondAfter: boolean) => {
        const provider = makeCapturingProvider("{}");
        await executeAgentBatch(
          [
            customAgent({ activatedLorebookEntriesAfterChat: true, previousOutput: false }, "custom-a"),
            customAgent({ activatedLorebookEntriesAfterChat: secondAfter, previousOutput: false }, "custom-b"),
          ] as any,
          context("now"),
          provider.provider as any,
          "regression-model",
        );
        return provider.calls[0]!;
      };
      assert.match((await batch(false))[0]!.content, /LOREBOOK_TEXT/u, "one agent wants it before: before");
      const bothAfter = await batch(true);
      assert.doesNotMatch(bothAfter[0]!.content, /LOREBOOK_TEXT/u);
      assert.match(bothAfter.at(-1)!.content, /LOREBOOK_TEXT/u);
    },
  },
  {
    name: "Music DJ and Knowledge Retrieval follow the agent's lorebook choice",
    async run() {
      for (const type of ["spotify", "knowledge-retrieval"]) {
        const read = async (mode: Record<string, boolean> | null) => {
          const settings = mode ? { contextSources: { ...ALL_SOURCES, ...mode } } : {};
          const messages = await capture(makeRegressionAgentConfig({ type, name: type, settings }), context("now"));
          return { system: messages[0]!.content, final: messages.at(-1)!.content };
        };
        const defaults = await read(null);
        assert.match(defaults.system, /LOREBOOK_TEXT/u, `${type}: before chat by default`);
        const after = await read({ activatedLorebookEntriesAfterChat: true });
        assert.doesNotMatch(after.system, /LOREBOOK_TEXT/u, `${type}: after chat leaves the system prompt`);
        assert.match(after.final, /LOREBOOK_TEXT/u, `${type}: after chat reaches the final turn`);
        const off = await read({ activatedLorebookEntries: false });
        assert.ok(!`${off.system}${off.final}`.includes("LOREBOOK_TEXT"), `${type}: off sends none`);
        assert.match(off.system, /SUMMARY_TEXT/u, `${type}: the other sources stay on`);
      }
    },
  },
  {
    name: "no prompt starts with a lorebook block before its role",
    async run() {
      const triggered = {
        triggeredLorebookEntriesByAgentId: {
          "builtin:spotify": [{ id: "t1", name: "T", content: "TRIGGERED_TEXT", matchedKeys: ["x"] }],
          "builtin:knowledge-retrieval": [{ id: "t2", name: "T", content: "TRIGGERED_TEXT", matchedKeys: ["x"] }],
          "builtin:expression": [{ id: "t3", name: "T", content: "TRIGGERED_TEXT", matchedKeys: ["x"] }],
        },
      } as Partial<AgentContext>;
      for (const type of ["spotify", "knowledge-retrieval", "expression"]) {
        const messages = await capture(
          makeRegressionAgentConfig({ type, name: type, settings: { triggerLorebooksForAgentCalls: true } }),
          context("now", triggered),
        );
        assert.match(messages[0]!.content, /^<role>/u, `${type} opens with its role`);
        assert.match(messages[0]!.content, /TRIGGERED_TEXT/u, `${type} still gets its triggered entries`);
      }
    },
  },
  {
    name: "the manual Illustrator writer follows the same order",
    async run() {
      const messages = buildManualIllustratorPromptMessages({
        context: context("now", { authorNotesDepth: 0 }),
        contextSize: 5,
        contextSources: { ...getAgentContextSources({ settings: {} }) },
      });
      const system = messages[0]!.content;
      assertInOrder(
        system,
        ["<role>", "Return valid JSON only", "<lore>", "SUMMARY_TEXT", "LOREBOOK_TEXT"],
        "manual system",
      );
      assert.ok(!system.includes("AUTHOR_NOTE_TEXT") && !system.includes("<current_game_state>"));
      assertInOrder(
        messages.at(-1)!.content,
        ["<current_game_state>", "<manual_gallery_illustration_request>"],
        "manual request turn",
      );
      assert.ok(messages.some((message) => message.role === "system" && message.content.includes("AUTHOR_NOTE_TEXT")));
    },
  },
];

await runNamedCases(cases);
