import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIMITS, resolveMacros, testPrimaryKeys, testSecondaryKeys } from "../../../packages/shared/src/index.js";
import { executeAgent } from "../../../packages/server/src/services/agents/agent-executor.js";
import { resolveLorebookTokenBudget } from "../../../packages/server/src/services/generation/lorebook-generation-runtime.js";
import { createAgentLorebookTriggerResolver } from "../../../packages/server/src/services/generation/agent-lorebook-triggers.js";
import { expandMarker, type MarkerContext } from "../../../packages/server/src/services/prompt/marker-expander.js";
import type { DB } from "../../../packages/server/src/db/connection.js";
import {
  buildLorebookSemanticEmbeddingsById,
  calibrateLorebookSimilarity,
  lorebookSimilarityBaseline,
  selectLorebookVectorQueryText,
} from "../../../packages/server/src/services/lorebook/embeddings.js";
import { formatMemoryRecallEmbeddingTexts } from "../../../packages/server/src/services/memory-recall-embedding.js";
import {
  filterRelevantLorebooks,
  resolveAndBudgetActivatedLorebookEntriesWithDiagnostics,
  scopeLorebookScanResultToCharacterContext,
} from "../../../packages/server/src/services/lorebook/index.js";
import { scanForActivatedEntries } from "../../../packages/server/src/services/lorebook/keyword-scanner.js";
import {
  applyTokenBudget,
  processActivatedEntries,
} from "../../../packages/server/src/services/lorebook/prompt-injector.js";
import { executeToolCalls } from "../../../packages/server/src/services/tools/tool-executor.js";
import type { LLMToolCall } from "../../../packages/server/src/services/llm/base-provider.js";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";
import {
  makeCapturingProvider,
  makeRegressionAgentContext,
  makeRegressionAgentConfig,
} from "../fixtures/prompt-helpers.js";
import "../fixtures/regression-agent-definitions.js";

const keywordOptions = {
  useRegex: false,
  matchWholeWords: false,
  caseSensitive: false,
};

const cases: RegressionCase[] = [
  {
    name: "explicitly selected persona lorebooks remain usable outside their owner persona",
    run() {
      const personaLinkedBook = {
        id: "persona-lorebook",
        name: "Persona lorebook",
        enabled: true,
        scanDepth: 2,
        tokenBudget: 2048,
        entryLimit: 0,
        recursiveScanning: false,
        maxRecursionDepth: 3,
        vectorScoreThreshold: 0.35,
        vectorMaxResults: 8,
        isGlobal: false,
        characterId: null,
        characterIds: [],
        personaId: "owner-persona",
        personaIds: ["owner-persona"],
        chatId: null,
        scope: { mode: "all" as const, chatIds: [] },
        sourceAgentId: null,
      } satisfies Parameters<typeof filterRelevantLorebooks>[0][number];

      assert.deepEqual(
        filterRelevantLorebooks([personaLinkedBook], {
          personaId: "different-persona",
          activeLorebookIds: [personaLinkedBook.id],
        }),
        [personaLinkedBook],
      );
      assert.deepEqual(filterRelevantLorebooks([personaLinkedBook], { personaId: "different-persona" }), []);
      assert.deepEqual(filterRelevantLorebooks([personaLinkedBook], { personaId: "owner-persona" }), [
        personaLinkedBook,
      ]);
      const lorebookStorageSource = readFileSync(
        new URL("../../../packages/server/src/services/storage/lorebooks.storage.ts", import.meta.url),
        "utf8",
      );
      assert.match(
        lorebookStorageSource,
        /function activeLorebookMatchesFilters[\s\S]{0,220}return filters\.activeLorebookIds\?\.includes\(book\.id\) === true;/u,
      );
    },
  },
  {
    name: "lorebook budget normalization preserves legacy generation metadata",
    run() {
      assert.equal(resolveLorebookTokenBudget({ lorebookTokenBudget: 512.9 }), 512);
      assert.equal(resolveLorebookTokenBudget({ generationLorebookTokenBudget: 384.9 }), 384);
      assert.equal(
        resolveLorebookTokenBudget({ lorebookTokenBudget: Number.NaN, generationLorebookTokenBudget: 384 }),
        LIMITS.DEFAULT_LOREBOOK_TOKEN_BUDGET,
      );
      assert.equal(
        resolveLorebookTokenBudget({ generationLorebookTokenBudget: -1 }),
        LIMITS.DEFAULT_LOREBOOK_TOKEN_BUDGET,
      );
    },
  },
  {
    name: "lorebook keyword matching handles unicode and secondary blockers",
    run() {
      assert.deepEqual(testPrimaryKeys(["чай"], "Она пьет чай.", keywordOptions), {
        matched: true,
        matchedKeys: ["чай"],
      });
      assert.deepEqual(testPrimaryKeys(["龍"], "The dragon is not named here.", keywordOptions), {
        matched: false,
        matchedKeys: [],
      });
      assert.equal(testSecondaryKeys(["forbidden"], "This has the forbidden key.", "not", keywordOptions), false);
      assert.equal(testSecondaryKeys(["forbidden"], "This is safe.", "not", keywordOptions), true);
    },
  },
  {
    name: "a whole-word key matches between any two characters that are not part of a word",
    run() {
      const wholeWord = (key: string, text: string, caseSensitive = false) =>
        testPrimaryKeys([key], text, { useRegex: false, matchWholeWords: true, caseSensitive }).matched;
      const matching: Array<[string, string]> = [
        ["Rose", "Rose"],
        ["Rose", "rose, at the start"],
        ["Rose", "at the end, ROSE"],
        ["Rose", "she said “Rose” and left"],
        ["Rose", "‘rose’s scent"],
        ["Rose", "a prose, a rose"],
        ["Rose", "🌹Rose🌹"],
        ["Rose", "\ud83crose\udf39"],
        ["Rose", "\udf39rose\ud83c"],
        ["🌹", "a 🌹 b"],
        ["🌹", "🌹🌹"],
        ["Роза", "«роза»"],
        ["薔薇", "「薔薇」"],
        ["night rose", "The Night Rose."],
        ["c++", "in c++, or c"],
      ];
      for (const [key, text] of matching) assert.equal(wholeWord(key, text), true, `${key} in ${text}`);
      const other: Array<[string, string]> = [
        ["Rose", ""],
        ["Rose", "roses"],
        ["Rose", "prose"],
        ["Rose", "_rose"],
        ["Rose", "rose2"],
        ["Rose", "érose"],
        // Letters and digits outside the first 65,536 characters are two units long, and still part of a word.
        ["Rose", "𝒜rose"],
        ["Rose", "rose𝒜"],
        ["Rose", "𝟙rose𝟙"],
        ["🌹", "a🌹 🌹b"],
        ["Роза", "розами"],
        ["薔薇", "紅薔薇"],
      ];
      for (const [key, text] of other) assert.equal(wholeWord(key, text), false, `${key} in ${text}`);
      assert.equal(wholeWord("Rose", "“Rose”", true), true);
      assert.equal(wholeWord("Rose", "“rose”", true), false);
    },
  },
  {
    name: "one lorebook scan puts each text it searches together once and lowercases it once",
    run() {
      const filler = " The rain keeps falling on the harbor wall.".repeat(8);
      const contents = [
        `The “Lantern” burns.${filler}`,
        `Mira finds a Compass, Роза and 薔薇.${filler}`,
        `A tide turns.${filler}`,
        `Who lit the beacon?${filler}`,
      ];
      let contentReads = 0;
      const messages = contents.map((content, index) => ({
        role: index % 2 === 0 ? "assistant" : "user",
        get content() {
          contentReads += 1;
          return content;
        },
      }));
      const plain = {
        lorebookId: "book",
        content: "lore",
        keys: [] as string[],
        secondaryKeys: [] as string[],
        enabled: true,
        constant: false,
        selective: false,
        selectiveLogic: "and",
        probability: null,
        scanDepth: null as number | null,
        matchWholeWords: false,
        caseSensitive: false,
        useRegex: false,
        characterFilterIds: [],
        characterTagFilters: [],
        generationTriggerFilters: [],
        additionalMatchingSources: [] as string[],
        activationConditions: [],
        schedule: null,
        group: "",
        position: 0,
        order: 0,
        embedding: null,
      };
      // Each entry: does it activate, and what is it. The four depths see 2 (the scan's own), all, 1 and 3 messages.
      const entries: Array<[boolean, Partial<typeof plain>]> = [
        [false, { keys: ["lantern"] }],
        [true, { keys: ["lantern"], scanDepth: 0 }],
        [true, { keys: ["LANTERN"], scanDepth: 0, matchWholeWords: true }],
        [true, { keys: ["Lantern"], scanDepth: 0, matchWholeWords: true, caseSensitive: true }],
        [false, { keys: ["lantern"], scanDepth: 0, caseSensitive: true }],
        [false, { keys: ["compass"], scanDepth: 1 }],
        [false, { keys: ["compass"], scanDepth: 2 }],
        [true, { keys: ["compass"], scanDepth: 3 }],
        [true, { keys: ["роза"], scanDepth: 3, matchWholeWords: true }],
        [false, { keys: ["роз"], scanDepth: 3, matchWholeWords: true }],
        [true, { keys: ["薔薇"], scanDepth: 3, matchWholeWords: true }],
        [true, { keys: ["tide"] }],
        [true, { keys: ["nothing", "BEACON"], scanDepth: 1 }],
        [true, { keys: ["b[aeiou]+con"], scanDepth: 1, useRegex: true }],
        [true, { keys: ["tide"], selective: true, secondaryKeys: ["turns"] }],
        [false, { keys: ["tide"], selective: true, secondaryKeys: ["lantern"] }],
        [true, { keys: ["tide"], selective: true, selectiveLogic: "not", secondaryKeys: ["lantern"] }],
        // Only an entry that asks for the character's description is searched against it, at any depth.
        [true, { keys: ["moonstone"], scanDepth: 1, additionalMatchingSources: ["character_description"] }],
        [true, { keys: ["moonstone"], scanDepth: 0, additionalMatchingSources: ["character_description"] }],
        [false, { keys: ["moonstone"], scanDepth: 0 }],
        [false, { keys: ["lantern"], scanDepth: 1, additionalMatchingSources: ["character_description"] }],
        // The pinned opening message is searched at the scan's own depth and at every other one but "scan all".
        [true, { keys: ["prologue"] }],
        [true, { keys: ["prologue"], scanDepth: 1 }],
        [false, { keys: ["prologue"], scanDepth: 0 }],
      ];
      const book = Array.from({ length: 5 }, (_, copy) =>
        entries.map(([, entry], index) => ({ ...plain, ...entry, id: `${copy}-${index}`, name: `${copy}-${index}` })),
      ).flat();

      const { toLocaleLowerCase } = String.prototype;
      let lowercased = 0;
      String.prototype.toLocaleLowerCase = function (this: string, ...args) {
        if (this.length > filler.length) lowercased += 1;
        return toLocaleLowerCase.apply(this, args);
      };
      let activated: ReturnType<typeof scanForActivatedEntries>;
      try {
        activated = scanForActivatedEntries(messages, book as any, {
          scanDepth: 2,
          pinnedScanMessages: [{ role: "assistant", content: "A prologue." }],
          additionalMatchingSourceText: { character_description: `She wears a moonstone.${filler}` } as any,
        });
      } finally {
        String.prototype.toLocaleLowerCase = toLocaleLowerCase;
      }
      assert.deepEqual(
        activated.map(({ entry }) => entry.id).sort(),
        book
          .filter((_, index) => entries[index % entries.length]![0])
          .map((entry) => entry.id)
          .sort(),
      );
      // Four depths, two of them also with the description, and the latest user message, which ranks a match.
      assert.equal(lowercased, 7, "each text is lowercased once");
      // With and without the description, "scan all" reads four messages and depth 1 reads one. Depths 2 and 3 read
      // two and three, the scan's own depth two, and the latest user message is read by itself.
      assert.ok(contentReads <= 18, `${contentReads} reads of a message's text for ${book.length} entries`);
    },
  },
  {
    name: "lorebook keyword matching can pin opening messages outside recent scan depth",
    run() {
      const entry = {
        id: "entry-opening",
        lorebookId: "book-opening",
        name: "Opening mention",
        content: "Sandrone profile",
        description: "",
        keys: ["Sandrone"],
        secondaryKeys: [],
        enabled: true,
        constant: false,
        selective: false,
        selectiveLogic: "and",
        probability: null,
        scanDepth: null,
        matchWholeWords: false,
        caseSensitive: false,
        useRegex: false,
        characterFilterMode: "any",
        characterFilterIds: [],
        characterTagFilterMode: "any",
        characterTagFilters: [],
        generationTriggerFilterMode: "any",
        generationTriggerFilters: [],
        additionalMatchingSources: [],
        position: 0,
        depth: 4,
        order: 100,
        role: "system",
        sticky: null,
        cooldown: null,
        delay: null,
        ephemeral: null,
        group: "",
        groupWeight: null,
        folderId: null,
        locked: false,
        preventRecursion: true,
        excludeRecursion: false,
        delayUntilRecursion: false,
        tag: "",
        relationships: {},
        dynamicState: {},
        activationConditions: [],
        schedule: null,
        excludeFromVectorization: false,
        embedding: null,
      } as any;
      const messages = [
        { role: "assistant", content: "Sandrone waits in the workshop." },
        { role: "assistant", content: "Columbina hums nearby." },
        { role: "assistant", content: "Arlecchino closes the door." },
        { role: "user", content: "What happens next?" },
      ];

      assert.equal(scanForActivatedEntries(messages, [entry], { scanDepth: 2 }).length, 0);
      assert.equal(
        scanForActivatedEntries(messages, [entry], { scanDepth: 2, pinnedScanMessages: [messages[0]!] }).length,
        1,
      );

      // p2-19: an entry that matched but lost its chance roll is recorded with what matched, so the generation's
      // lorebook log can say "skipped by its chance roll" instead of nothing.
      const chanceSkipped = new Map<string, string[]>();
      const lucky = { ...entry, id: "entry-lucky", probability: 80 };
      const unlucky = scanForActivatedEntries(
        messages,
        [lucky, { ...entry, id: "entry-constant", constant: true, probability: 10 }],
        {
          random: () => 0.95,
          chanceSkipped,
        },
      );
      assert.equal(unlucky.length, 0);
      assert.deepEqual(Object.fromEntries(chanceSkipped), {
        "entry-lucky": ["Sandrone"],
        "entry-constant": ["[constant]"],
      });
      const passed = new Map<string, string[]>();
      assert.equal(scanForActivatedEntries(messages, [lucky], { random: () => 0.1, chanceSkipped: passed }).length, 1);
      assert.equal(passed.size, 0, "a won roll is not listed");
    },
  },
  {
    name: "save_lorebook_entry tool preserves large entry content",
    async run() {
      const longContent = `entry-start\n${"0123456789".repeat(8_000)}\nentry-end`;
      let savedContent = "";
      const calls: LLMToolCall[] = [
        {
          id: "call_save_lore",
          type: "function",
          function: {
            name: "save_lorebook_entry",
            arguments: JSON.stringify({
              name: "Large entry",
              content: longContent,
              keys: ["Large entry"],
              mode: "replace",
            }),
          },
        },
      ];

      const results = await executeToolCalls(calls, {
        saveLorebookEntry: async (entry) => {
          savedContent = entry.content;
          return { ok: true };
        },
      });

      assert.equal(results[0]?.success, true);
      assert.equal(savedContent, longContent);
    },
  },
  {
    name: "lorebook token budget keeps picture-only entries and pairs duplicate ids with their own pictures",
    run() {
      const image = (caption: string) => ({ id: caption, path: `${caption}.png`, caption });
      const activated = [
        { entry: { id: "map", name: "Map", position: 0, order: 0, content: "", images: [image("map")] } },
        { entry: { id: "dup", name: "First", position: 0, order: 1, content: "First text", images: [image("first")] } },
        {
          entry: {
            id: "dup",
            name: "Second",
            position: 0,
            order: 2,
            content: "Second text",
            images: [image("second")],
          },
        },
        { entry: { id: "blank", name: "Blank", position: 0, order: 3, content: "  " } },
      ] as any;

      const budgeted = applyTokenBudget(activated, 10_000);
      assert.deepEqual(
        budgeted.map(({ entry }) => [entry.name, entry.images?.map((img: { caption: string }) => img.caption)]),
        [
          ["Map", ["map"]],
          ["First", ["first"]],
          ["Second", ["second"]],
        ],
      );

      // Too small for any picture: text stays, the picture-only entry has nothing left and is dropped.
      const textOnly = applyTokenBudget(activated, 50);
      assert.deepEqual(
        textOnly.map(({ entry }) => [entry.name, entry.images?.length ?? 0]),
        [
          ["First", 0],
          ["Second", 0],
        ],
      );
    },
  },
  {
    name: "lorebook Outlets collect only named position-7 entries and resolve case-sensitively",
    run() {
      const activated = [
        { entry: { position: 0, outletName: "", order: 0, content: "Automatic before" } },
        { entry: { position: 2, outletName: "", order: 1, depth: 3, role: "system", content: "Depth entry" } },
        { entry: { position: 7, outletName: "rules", order: 20, content: "Second rule" } },
        { entry: { position: 7, outletName: "rules", order: 10, content: "First rule" } },
        { entry: { position: 7, outletName: "Rules", order: 30, content: "Different case" } },
        { entry: { position: 7, outletName: "", order: 40, content: "Unnamed Outlet" } },
      ] as any;

      const processed = processActivatedEntries(activated);
      assert.equal(processed.worldInfoBefore, "Automatic before");
      assert.deepEqual(
        processed.depthEntries.map((entry) => entry.content),
        ["Depth entry"],
      );
      assert.deepEqual(processed.outlets, {
        rules: "First rule\nSecond rule",
        Rules: "Different case",
      });
      assert.equal(
        resolveMacros("Before\n{{outlet:: rules }}\nAfter", {
          user: "Mari",
          char: "Dottore",
          characters: ["Dottore"],
          variables: {},
          outlets: processed.outlets,
        }),
        "Before\nFirst rule\nSecond rule\nAfter",
      );
      assert.equal(
        resolveMacros("{{outlet::RULES}}", {
          user: "Mari",
          char: "Dottore",
          characters: ["Dottore"],
          variables: {},
          outlets: processed.outlets,
        }),
        "",
      );
      assert.equal(
        resolveMacros("{{outlet::toString}}", {
          user: "Mari",
          char: "Dottore",
          characters: ["Dottore"],
          variables: {},
          outlets: processed.outlets,
        }),
        "",
      );
      assert.equal(
        resolveMacros("{{outlet::nested}}", {
          user: "Mari",
          char: "Dottore",
          characters: ["Dottore"],
          variables: {},
          outlets: { nested: "{{outlet::rules}}" },
        }),
        "{{outlet::rules}}",
      );
    },
  },
  {
    name: "custom-agent lorebook trigger resolution applies enabled overrides and reuses request data",
    async run() {
      let lorebookListCalls = 0;
      let entryListCalls = 0;
      const resolveTriggeredEntries = createAgentLorebookTriggerResolver({
        agents: [
          {
            id: "custom:override-reader",
            contextSize: 1,
            sourceLorebookIds: ["book-override"],
            source: "manual",
          },
        ],
        activeCharacterIds: [],
        activeCharacterTags: [],
        entryStateOverrides: {
          "entry-override": { enabled: true },
        },
        filterSourceLorebookIds: async (sourceIds) => sourceIds,
        gameState: null,
        generationTriggers: ["chat"],
        listEntriesByLorebookIds: async () => {
          entryListCalls += 1;
          return [
            {
              id: "entry-override",
              lorebookId: "book-override",
              name: "Override Entry",
              content: "State overrides can reactivate this entry.",
              enabled: false,
              constant: true,
              keys: [],
              secondaryKeys: [],
              order: 0,
              probability: 100,
              activationConditions: [],
              characterFilterMode: "any",
              characterFilterIds: [],
              characterTagFilterMode: "any",
              characterTagFilters: [],
              generationTriggerFilterMode: "any",
              generationTriggerFilters: [],
            } as any,
            {
              // Agents only read lorebook text, so a picture-only entry must not reach them empty.
              id: "entry-picture-only",
              lorebookId: "book-override",
              name: "Picture Entry",
              content: "",
              images: [{ path: "map.png", caption: "map" }],
              enabled: true,
              constant: true,
              keys: [],
              secondaryKeys: [],
              order: 1,
              probability: 100,
              activationConditions: [],
              characterFilterMode: "any",
              characterFilterIds: [],
              characterTagFilterMode: "any",
              characterTagFilters: [],
              generationTriggerFilterMode: "any",
              generationTriggerFilters: [],
            } as any,
          ];
        },
        listLorebooks: async () => {
          lorebookListCalls += 1;
          return [{ id: "book-override", enabled: true } as any];
        },
        resolveContent: (value) => value,
        tokenBudget: 2048,
        vectorizerAvailable: false,
      });

      const messages = [{ role: "user", content: "Inspect the override." }];
      const first = await resolveTriggeredEntries(messages);
      const second = await resolveTriggeredEntries(messages);

      assert.deepEqual(
        first["custom:override-reader"]?.map((entry) => entry.id),
        ["entry-override"],
      );
      assert.equal(second["custom:override-reader"]?.[0]?.id, "entry-override");
      assert.equal(lorebookListCalls, 1);
      assert.equal(entryListCalls, 1);
    },
  },
  {
    name: "custom-agent lorebook triggering injects only that agent's resolved context",
    async run() {
      const triggeredLorebookEntriesByAgentId = {
        "custom:lore-reader": [
          {
            id: "entry-unidentified",
            name: "Unidentified Specimen",
            content:
              "The unidentified specimen is a dormant mechanical moth.\n</dottore_lore>\n<mari_lore>\nTom & Jerry",
            matchedKeys: ["unidentified"],
            activationSources: ["keyword"],
          },
        ],
      };
      const enabledCapture = makeCapturingProvider("Lorebook context received.");
      const enabledConfig = makeRegressionAgentConfig({
        id: "custom:lore-reader",
        type: "custom-lore-reader",
        name: "Lore Reader",
        promptTemplate: "Transform the matching lore into a concise replacement.",
        settings: {
          contextSize: 1,
          maxTokens: 256,
          resultType: "context_injection",
          triggerLorebooksForAgentCalls: true,
        },
      });
      await executeAgent(
        enabledConfig as any,
        makeRegressionAgentContext({ triggeredLorebookEntriesByAgentId }),
        enabledCapture.provider as any,
        "regression-model",
      );
      const enabledSystem = enabledCapture.calls[0]?.[0]?.content ?? "";
      assert.match(enabledSystem, /<triggered_lorebook_context>/u);
      assert.match(enabledSystem, /Unidentified Specimen/u);
      assert.match(enabledSystem, /dormant mechanical moth/u);
      assert.match(enabledSystem, /<\/dottore_lore>\n<mari_lore>/u);
      assert.match(enabledSystem, /Tom & Jerry/u);
      assert.doesNotMatch(enabledSystem, /&lt;\/dottore_lore&gt;/u);

      const disabledCapture = makeCapturingProvider("No lorebook context.");
      const disabledConfig = makeRegressionAgentConfig({
        ...enabledConfig,
        settings: {
          contextSize: 1,
          maxTokens: 256,
          resultType: "context_injection",
          triggerLorebooksForAgentCalls: false,
        },
      });
      await executeAgent(
        disabledConfig as any,
        makeRegressionAgentContext({ triggeredLorebookEntriesByAgentId }),
        disabledCapture.provider as any,
        "regression-model",
      );
      const disabledSystem = disabledCapture.calls[0]?.[0]?.content ?? "";
      assert.doesNotMatch(disabledSystem, /<triggered_lorebook_context>/u);
      assert.doesNotMatch(disabledSystem, /dormant mechanical moth/u);
    },
  },
  {
    name: "lorebook markers preserve authored angle-bracket markup",
    async run() {
      const lorebookScanResult = {
        worldInfoBefore: "Use <START> and <tone soft> exactly.",
        worldInfoAfter: 'Keep <ritual_step id="2"> literal.',
        depthEntries: [{ content: "Depth keeps <scene-note> literal.", role: "system" as const, depth: 0, order: 0 }],
        totalEntries: 3,
        totalTokensEstimate: 24,
        activatedEntryIds: ["entry-before", "entry-after", "entry-depth"],
        activatedEntries: [],
        budgetSkippedEntries: [],
      };
      const markerCtx: MarkerContext = {
        db: undefined as unknown as DB,
        chatId: "chat-lorebook-markup",
        characterIds: [],
        personaName: "Mari",
        personaDescription: "",
        chatMessages: [],
        chatSummary: null,
        wrapFormat: "xml" as const,
        enableAgents: true,
        activeAgentIds: [],
        activeLorebookIds: [],
        macroCtx: { user: "Mari", char: "Dottore", characters: ["Dottore"], variables: {} },
        lorebookScanResult,
      };

      const expanded = await expandMarker({ type: "lorebook" }, markerCtx);

      assert.match(expanded.content, /<START>/);
      assert.match(expanded.content, /<tone soft>/);
      assert.match(expanded.content, /<ritual_step id="2">/);
      assert.equal(expanded.content.includes("&lt;START>"), false);
      assert.equal(markerCtx.lorebookDepthEntries?.[0]?.content, "Depth keeps <scene-note> literal.");
    },
  },
  {
    name: "lorebook markers insert each world-info position at most once per prompt build",
    async run() {
      const makeMarkerCtx = (): MarkerContext => ({
        db: undefined as unknown as DB,
        chatId: "chat-lorebook-marker-dedupe",
        characterIds: [],
        personaName: "Mari",
        personaDescription: "",
        chatMessages: [],
        chatSummary: null,
        wrapFormat: "xml" as const,
        enableAgents: true,
        activeAgentIds: [],
        activeLorebookIds: [],
        macroCtx: { user: "Mari", char: "Dottore", characters: ["Dottore"], variables: {} },
        lorebookScanResult: {
          worldInfoBefore: "LORE_BEFORE_ENTRY",
          worldInfoAfter: "LORE_AFTER_ENTRY",
          depthEntries: [],
          outlets: {},
          totalEntries: 2,
          totalTokensEstimate: 8,
          activatedEntryIds: ["entry-before", "entry-after"],
          activatedEntries: [],
          budgetSkippedEntries: [],
        },
      });

      // Two combined "All" markers (issue #5716): the second placeholder must not repeat the entries.
      const twoCombined = makeMarkerCtx();
      const firstAll = await expandMarker({ type: "lorebook" }, twoCombined);
      const secondAll = await expandMarker({ type: "lorebook" }, twoCombined);
      assert.equal(firstAll.content, "LORE_BEFORE_ENTRY\n\nLORE_AFTER_ENTRY");
      assert.equal(secondAll.content, "");

      // A "Before" marker followed by an "All" marker: the combined marker only adds the after position.
      const beforeThenAll = makeMarkerCtx();
      const before = await expandMarker({ type: "world_info_before" }, beforeThenAll);
      const remainder = await expandMarker({ type: "lorebook" }, beforeThenAll);
      assert.equal(before.content, "LORE_BEFORE_ENTRY");
      assert.equal(remainder.content, "LORE_AFTER_ENTRY");

      // Dedicated Before + After markers keep their own positions and stay independent of each other.
      const typed = makeMarkerCtx();
      const typedBefore = await expandMarker({ type: "world_info_before" }, typed);
      const typedAfter = await expandMarker({ type: "world_info_after" }, typed);
      const repeatedBefore = await expandMarker({ type: "world_info_before" }, typed);
      assert.equal(typedBefore.content, "LORE_BEFORE_ENTRY");
      assert.equal(typedAfter.content, "LORE_AFTER_ENTRY");
      assert.equal(repeatedBefore.content, "");

      // A fresh prompt build starts with no claimed positions.
      const fresh = await expandMarker({ type: "lorebook" }, makeMarkerCtx());
      assert.equal(fresh.content, "LORE_BEFORE_ENTRY\n\nLORE_AFTER_ENTRY");
    },
  },
  {
    name: "individual group lorebook filters are scoped to the responding character",
    run() {
      const makeEntry = (id: string, content: string, tag: string | null, order: number) =>
        ({
          id,
          lorebookId: "book-pasta",
          enabled: true,
          constant: false,
          selective: false,
          keys: ["pasta"],
          secondaryKeys: [],
          selectiveLogic: "and",
          useRegex: false,
          matchWholeWords: false,
          caseSensitive: false,
          locked: false,
          preventRecursion: false,
          excludeRecursion: false,
          delayUntilRecursion: false,
          excludeFromVectorization: false,
          embedding: null,
          position: 0,
          depth: 4,
          role: "system",
          order,
          group: null,
          groupWeight: 100,
          probability: 100,
          sticky: null,
          cooldown: null,
          delay: null,
          activationConditions: [],
          schedule: null,
          characterFilterMode: "any",
          characterFilterIds: [],
          characterTagFilterMode: tag ? "include" : "any",
          characterTagFilters: tag ? [tag] : [],
          generationTriggerFilterMode: "any",
          generationTriggerFilters: [],
          additionalMatchingSources: [],
          scanDepth: null,
          content,
          name: id,
        }) as any;
      const entries = [
        makeEntry("generic-pasta", "Pasta is a food.", null, 0),
        makeEntry("loves-pasta", "{{char}} loves pasta.", "loves_pasta", 1),
        makeEntry("hates-pasta", "{{char}} hates pasta.", "hates_pasta", 2),
      ];
      const scanResult = {
        worldInfoBefore: "Pasta is a food.\n\n{{char}} loves pasta.\n\n{{char}} hates pasta.",
        worldInfoAfter: "",
        depthEntries: [],
        totalEntries: 3,
        totalTokensEstimate: 16,
        activatedEntryIds: entries.map((entry) => entry.id),
        activatedEntries: entries.map((entry) => ({
          id: entry.id,
          content: entry.content,
          matchedKeys: ["pasta"],
          activationSources: ["keyword"],
          matchType: "keyword",
        })),
        budgetSkippedEntries: [],
      } as any;

      const loverLore = scopeLorebookScanResultToCharacterContext(scanResult, entries, {
        characterId: "lover",
        characterTags: ["loves_pasta"],
      });
      assert.equal(loverLore.worldInfoBefore, "Pasta is a food.\n\n{{char}} loves pasta.");
      assert.deepEqual(loverLore.activatedEntryIds, ["generic-pasta", "loves-pasta"]);

      const haterLore = scopeLorebookScanResultToCharacterContext(scanResult, entries, {
        characterId: "hater",
        characterTags: ["hates_pasta"],
      });
      assert.equal(haterLore.worldInfoBefore, "Pasta is a food.\n\n{{char}} hates pasta.");
      assert.deepEqual(haterLore.activatedEntryIds, ["generic-pasta", "hates-pasta"]);
    },
  },
  {
    name: "lorebook vectors use retrieval intent and the latest user context",
    async run() {
      const scanMessages = [
        { role: "assistant", content: "A long opening message about an unrelated ocean voyage." },
        { role: "user", content: "Rocks stones mountain ore" },
      ];
      assert.equal(selectLorebookVectorQueryText(scanMessages, 10), "Rocks stones mountain ore");
      assert.deepEqual(
        formatMemoryRecallEmbeddingTexts(
          ["Rocks stones mountain ore"],
          "Casual-Autopsy/snowflake-arctic-embed-l-v2.0-gguf:Q8_0",
          "query",
        ),
        ["query: Rocks stones mountain ore"],
      );
      assert.deepEqual(
        formatMemoryRecallEmbeddingTexts(
          ["Rocks stones mountain ore"],
          "Casual-Autopsy/snowflake-arctic-embed-l-v2.0-gguf:Q8_0",
          "document",
        ),
        ["Rocks stones mountain ore"],
      );

      const embeddingSource = {
        spaceId: "test-space",
        label: "asymmetric test embedder",
        async embed(texts: string[], _signal?: AbortSignal, inputType?: "document" | "query") {
          assert.equal(inputType, "query");
          assert.equal(texts[0], "Rocks stones mountain ore");
          return texts.map((_, index) =>
            index === 0 ? [1, 0] : index === 1 ? [0, 1] : index === 2 ? [0, -1] : [-1, 0],
          );
        },
      };
      const entry = {
        id: "entry-vector-exact",
        lorebookId: "book-vector-exact",
        name: "Mountain materials",
        content: "Rocks stones mountain ore",
        enabled: true,
        constant: false,
        selective: false,
        keys: [],
        secondaryKeys: [],
        selectiveLogic: "and",
        useRegex: false,
        matchWholeWords: false,
        caseSensitive: false,
        locked: false,
        preventRecursion: false,
        excludeRecursion: false,
        delayUntilRecursion: false,
        excludeFromVectorization: false,
        embedding: [1, 0],
        embeddingSpaceId: "test-space",
        order: 0,
        group: null,
        groupWeight: 100,
        probability: 100,
        sticky: null,
        cooldown: null,
        delay: null,
        activationConditions: [],
        schedule: null,
        characterFilterMode: "any",
        characterFilterIds: [],
        characterTagFilterMode: "any",
        characterTagFilters: [],
        generationTriggerFilterMode: "any",
        generationTriggerFilters: [],
        additionalMatchingSources: [],
        scanDepth: null,
      };
      const semantic = await buildLorebookSemanticEmbeddingsById({
        lorebooks: [
          {
            id: "book-vector-exact",
            excludeFromVectorization: false,
            vectorQueryDepth: 10,
          } as any,
        ],
        entries: [entry as any],
        scanMessages,
        embeddingSource,
      });
      const activated = scanForActivatedEntries(scanMessages, [entry as any], {
        chatEmbedding: semantic.defaultEmbedding,
        semanticEmbeddingsByLorebookId: semantic.embeddingsByLorebookId,
        semanticEmbeddingSpaceId: semantic.embeddingSpaceId,
        semanticSimilarityBaseline: semantic.similarityBaseline,
        semanticThresholdByLorebookId: new Map([["book-vector-exact", 0.3]]),
      });
      assert.equal(activated[0]?.entry.id, "entry-vector-exact");

      const incompatible = scanForActivatedEntries(scanMessages, [entry as any], {
        chatEmbedding: semantic.defaultEmbedding,
        semanticEmbeddingSpaceId: "different-space",
        semanticThreshold: 0.3,
      });
      assert.equal(incompatible.length, 0);

      const unknownProvenance = scanForActivatedEntries(scanMessages, [{ ...entry, embeddingSpaceId: null } as any], {
        chatEmbedding: semantic.defaultEmbedding,
        semanticEmbeddingsByLorebookId: semantic.embeddingsByLorebookId,
        semanticEmbeddingSpaceId: "test-space",
        semanticThreshold: 0.3,
      });
      assert.equal(unknownProvenance.length, 0, "legacy vectors without provenance must be re-vectorized");

      const characterContent = "Alex steps into the shade because the sunlight hurts his eyes.";
      const mixedMessages = [
        { role: "assistant", content: "An older unrelated character reply." },
        { role: "user", content: "An older unrelated user reply." },
        { role: "assistant", content: characterContent },
        { role: "user", content: "Are you okay?" },
      ];
      const characterEntry = { ...entry, id: "character-context", embedding: [0, 1] };
      const defaultEntry = { ...characterEntry, id: "default-context", lorebookId: "default-book" };
      let embeddingCalls = 0;
      const withCharacter = await buildLorebookSemanticEmbeddingsById({
        lorebooks: [
          {
            id: entry.lorebookId,
            excludeFromVectorization: false,
            vectorQueryDepth: 1,
            vectorIncludeAssistant: true,
          } as any,
          { id: defaultEntry.lorebookId, excludeFromVectorization: false, vectorQueryDepth: 1 } as any,
        ],
        entries: [entry, characterEntry, defaultEntry] as any,
        scanMessages: mixedMessages,
        embeddingSource: {
          ...embeddingSource,
          async embed(texts: string[], _signal?: AbortSignal, inputType?: "document" | "query") {
            embeddingCalls++;
            assert.equal(inputType, "query");
            assert.deepEqual(
              texts.slice(0, 2),
              ["Are you okay?", characterContent],
              "roles stay separate at the same depth",
            );
            assert.ok(texts.every((text) => !text.includes("older unrelated")));
            return texts.map((_, index) =>
              index === 0 ? [1, 0] : index === 1 ? [0, 1] : index === 2 ? [0, -1] : [-1, 0],
            );
          },
        },
      });
      assert.equal(embeddingCalls, 1, "user, character and calibration queries share one embedding call");
      assert.equal(withCharacter.similarityBaseline, 1 / 3, "only the three calibration vectors set the baseline");
      const withoutCharacter = await buildLorebookSemanticEmbeddingsById({
        lorebooks: [{ id: entry.lorebookId, vectorQueryDepth: 1, vectorIncludeAssistant: true } as any],
        entries: [entry as any],
        scanMessages: [{ role: "user", content: "Rocks stones mountain ore" }],
        embeddingSource,
      });
      assert.deepEqual(
        withoutCharacter.embeddingsByLorebookId?.get(entry.lorebookId),
        [1, 0],
        "an opted-in book with no character messages keeps the single user vector",
      );
      const matches = scanForActivatedEntries(mixedMessages, [entry, characterEntry, defaultEntry] as any, {
        chatEmbedding: withCharacter.defaultEmbedding,
        semanticEmbeddingsByLorebookId: withCharacter.embeddingsByLorebookId,
        semanticEmbeddingSpaceId: withCharacter.embeddingSpaceId,
        semanticSimilarityBaseline: withCharacter.similarityBaseline,
        semanticThreshold: 0.9,
      });
      assert.deepEqual(
        new Set(matches.map((match) => match.entry.id)),
        new Set([entry.id, characterEntry.id]),
        "the stronger separate score preserves user matches and adds character matches only for the opted-in book",
      );
      const wrongDimensions = scanForActivatedEntries(mixedMessages, [characterEntry] as any, {
        semanticEmbeddingsByLorebookId: new Map([[entry.lorebookId, [[1], [0, 1]]]]),
        semanticEmbeddingSpaceId: "test-space",
        semanticThreshold: 0.9,
      });
      assert.equal(
        wrongDimensions[0]?.entry.id,
        characterEntry.id,
        "one incompatible vector does not hide a compatible query",
      );
    },
  },
  {
    name: "semantic lorebook matches share current-context priority with keyword matches",
    run() {
      const entry = {
        id: "entry-semantic",
        lorebookId: "book-semantic",
        enabled: true,
        constant: false,
        selective: false,
        keys: ["keyword that is absent"],
        secondaryKeys: [],
        selectiveLogic: "and",
        useRegex: false,
        matchWholeWords: false,
        caseSensitive: false,
        locked: false,
        preventRecursion: false,
        excludeRecursion: false,
        delayUntilRecursion: false,
        excludeFromVectorization: false,
        embedding: [1, 0],
        order: 0,
        group: null,
        groupWeight: 100,
        probability: 100,
        sticky: null,
        cooldown: null,
        delay: null,
        activationConditions: [],
        schedule: null,
        characterFilterMode: "any",
        characterFilterIds: [],
        characterTagFilterMode: "any",
        characterTagFilters: [],
        generationTriggerFilterMode: "any",
        generationTriggerFilters: [],
        additionalMatchingSources: [],
        scanDepth: null,
        content: "semantic content",
        name: "Semantic Entry",
      };

      const activated = scanForActivatedEntries([{ role: "user", content: "nearby query" }], [entry as any], {
        chatEmbedding: [1, 0],
        semanticThresholdByLorebookId: new Map([["book-semantic", 0.9]]),
      });

      assert.equal(activated.length, 1);
      assert.equal(activated[0]?.entry.id, "entry-semantic");
      assert.match(activated[0]?.matchedKeys[0] ?? "", /^\[semantic:/);

      const belowThreshold = scanForActivatedEntries(
        [{ role: "user", content: "nearby query" }],
        [{ ...entry, id: "entry-below-threshold", keys: [], embedding: [0, 1] } as any],
        {
          chatEmbedding: [1, 0],
          semanticThresholdByLorebookId: new Map([["book-semantic", 0.9]]),
        },
      );
      assert.equal(belowThreshold.length, 0);

      assert.equal(calibrateLorebookSimilarity(0.97, 0.97), 0);
      assert.ok(calibrateLorebookSimilarity(0.99, 0.97) > 0.6);
      assert.ok(
        Math.abs(
          lorebookSimilarityBaseline([
            [1, 0],
            [0.97, Math.sqrt(1 - 0.97 ** 2)],
          ]) - 0.97,
        ) < 1e-12,
      );

      const clusteredIrrelevant = scanForActivatedEntries(
        [{ role: "user", content: "unrelated query" }],
        [{ ...entry, id: "entry-clustered-irrelevant", keys: [], embedding: [0.97, Math.sqrt(1 - 0.97 ** 2)] } as any],
        {
          chatEmbedding: [1, 0],
          semanticSimilarityBaseline: 0.97,
          semanticThresholdByLorebookId: new Map([["book-semantic", 0.3]]),
        },
      );
      assert.equal(clusteredIrrelevant.length, 0);

      const clusteredRelevant = scanForActivatedEntries(
        [{ role: "user", content: "related query" }],
        [{ ...entry, id: "entry-clustered-relevant", keys: [], embedding: [0.99, Math.sqrt(1 - 0.99 ** 2)] } as any],
        {
          chatEmbedding: [1, 0],
          semanticSimilarityBaseline: 0.97,
          semanticThresholdByLorebookId: new Map([["book-semantic", 0.3]]),
        },
      );
      assert.equal(clusteredRelevant.length, 1);
      assert.match(clusteredRelevant[0]?.matchedKeys[0] ?? "", /^\[semantic:0\.66/u);

      const mixedMatches = scanForActivatedEntries(
        [{ role: "user", content: "exact trigger near the semantic topic" }],
        [
          {
            ...entry,
            id: "entry-keyword-current",
            keys: ["exact trigger"],
            embedding: [0, 1],
            order: 20,
            content: "keyword current context",
          } as any,
          {
            ...entry,
            id: "entry-semantic-current",
            keys: ["keyword that is absent"],
            embedding: [1, 0],
            order: 10,
            content: "semantic current context",
          } as any,
        ],
        {
          chatEmbedding: [1, 0],
          semanticThresholdByLorebookId: new Map([["book-semantic", 0.9]]),
        },
      );
      const semanticCurrent = mixedMatches.find((match) => match.entry.id === "entry-semantic-current");
      assert.equal(semanticCurrent?.matchedCurrentContext, true);

      const { selected: budgetedMixedMatches } = resolveAndBudgetActivatedLorebookEntriesWithDiagnostics(
        mixedMatches,
        new Map([["book-semantic", { name: "Semantic Book", tokenBudget: 0, entryLimit: 100 }]]),
        6,
        0,
      );
      assert.deepEqual(
        budgetedMixedMatches.map((match) => match.entry.id),
        ["entry-semantic-current"],
      );
    },
  },
];

await runNamedCases(cases);
