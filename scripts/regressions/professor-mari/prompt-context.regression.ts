// Guards the Home Professor Mari prompt split introduced for #4768.
//
// The name lists and fetched data used to live inside the system message, so any
// library change or [fetch:] rewrote the static system prefix — token noise on
// large libraries and a prompt-cache-busting churn every turn. resolveProfessorMari-
// PromptContext now returns { stablePrompt, volatileContext }: the instruction half
// stays a static system prefix, and the volatile half is injected as a tail message.
// These pins lock in that separation, the per-category cap, and byte-determinism.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PROFESSOR_MARI_ID } from "../../../packages/shared/src/constants/defaults.js";
import { buildMariAssistantPrompt } from "../../../packages/server/src/db/seed-mari.js";
import { PROFESSOR_MARI_ASSISTANT_AGENT_CATALOG_KNOWLEDGE as PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE } from "../../../packages/server/src/services/professor-mari/official-agent-knowledge.js";
import { fitMessagesToContext, type ChatMessage } from "../../../packages/server/src/services/llm/base-provider.js";
import {
  fitMariFetchedItems,
  MAX_MARI_AVAILABLE_NAMES_PER_TYPE,
  resolveProfessorMariPromptContext,
} from "../../../packages/server/src/routes/generate/professor-mari-prompt-context.js";

const MAX_PER_TYPE = MAX_MARI_AVAILABLE_NAMES_PER_TYPE;

type CharRow = { id?: string | null; data?: unknown };
type NamedRow = { name?: unknown };
type PersonaRow = { data: NamedRow };

function charRow(name: string, id = name): CharRow {
  return { id, data: JSON.stringify({ name }) };
}

function makeStores(opts: {
  chars?: CharRow[];
  personas?: NamedRow[];
  lorebooks?: NamedRow[];
  chats?: NamedRow[];
  presets?: NamedRow[];
  throwOnCharsList?: boolean;
}) {
  return {
    chars: {
      list: async (): Promise<CharRow[]> => {
        if (opts.throwOnCharsList) throw new Error("boom");
        return opts.chars ?? [];
      },
      listPersonas: async (): Promise<PersonaRow[]> => (opts.personas ?? []).map((persona) => ({ data: persona })),
    },
    lorebooksStore: { list: async (): Promise<unknown[]> => opts.lorebooks ?? [] },
    chats: { list: async (): Promise<unknown[]> => opts.chats ?? [] },
    presets: { list: async (): Promise<unknown[]> => opts.presets ?? [] },
  };
}

// ── 1. The split pin: the stable half is exactly the instruction block, and the
//       volatile blocks never leak back into it. This is the guard against a
//       future refactor quietly folding the lists back into the system prefix.
{
  // A name and body distinctive enough that they cannot appear in the static
  // instruction prompt (whose <data_access> block ships example names like "Luna").
  const RUNTIME_NAME = "Zephyrine-Testcard-9271";
  const RUNTIME_BODY = "FETCHED-BODY-SENTINEL-9271";
  const { stablePrompt, volatileContext } = await resolveProfessorMariPromptContext({
    chatMeta: { mariContext: { [`character:${RUNTIME_NAME}`]: RUNTIME_BODY } },
    agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
    ...makeStores({ chars: [charRow(RUNTIME_NAME)], presets: [{ name: "Creative Writing" }] }),
  });

  // The instruction prompt legitimately *names* the <available_names> tag to
  // teach Mari the idiom, so we pin on the runtime DATA (a character name, a
  // fetched body) never leaking into the stable half — that is the separation
  // that actually matters for cache stability.
  assert.equal(stablePrompt, buildMariAssistantPrompt(), "stablePrompt must be exactly the instruction block");
  assert.ok(!stablePrompt.includes(RUNTIME_NAME), "a runtime character name must not appear in the stable half");
  assert.ok(!stablePrompt.includes(RUNTIME_BODY), "fetched data must not appear in the stable half");
  assert.match(volatileContext, /<available_names type="character">/);
  assert.ok(volatileContext.includes(RUNTIME_NAME), "the character name must appear in the volatile half");
  assert.match(volatileContext, /<loaded_context>/);
  assert.ok(volatileContext.includes(RUNTIME_BODY), "fetched data must appear in the volatile half");
}

// ── 2. A [fetch:] (populated mariContext) must not disturb the stable half.
{
  const base = makeStores({ chars: [charRow("Luna")] });
  const empty = await resolveProfessorMariPromptContext({
    chatMeta: {},
    agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
    ...base,
  });
  const fetched = await resolveProfessorMariPromptContext({
    chatMeta: { mariContext: { "character:Luna": "fetched body" } },
    agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
    ...makeStores({ chars: [charRow("Luna")] }),
  });

  assert.equal(empty.stablePrompt, fetched.stablePrompt, "fetching must leave stablePrompt byte-identical");
  assert.notEqual(empty.volatileContext, fetched.volatileContext, "only the volatile half changes on fetch");
  assert.ok(!empty.volatileContext.includes("<loaded_context>"), "no fetched data yet → no loaded_context block");
}

// ── 3. Order-independence: the same entities in a different store order must
//       produce a byte-identical volatile block. This is the direct pin on the
//       FR's cache-invalidation mechanism (desc(updatedAt) reorders on any bump).
{
  const ascending = ["Aardvark", "Bob", "Cleo", "Dana", "Echo"];
  const shuffled = ["Echo", "Aardvark", "Dana", "Cleo", "Bob"];
  const a = await resolveProfessorMariPromptContext({
    chatMeta: {},
    agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
    ...makeStores({ chars: ascending.map((n) => charRow(n)) }),
  });
  const b = await resolveProfessorMariPromptContext({
    chatMeta: {},
    agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
    ...makeStores({ chars: shuffled.map((n) => charRow(n)) }),
  });
  assert.equal(a.volatileContext, b.volatileContext, "store order must not change the emitted block");
  assert.match(a.volatileContext, /Aardvark, Bob, Cleo, Dana, Echo/, "names must be sorted by codepoint");
}

// ── 4. Cap + overflow hint. 250 characters in → exactly MAX_PER_TYPE names and a
//       correct overflow count; a small library → all names, no hint.
{
  const many = Array.from({ length: 250 }, (_, i) => charRow(`char-${String(i).padStart(3, "0")}`));
  const { volatileContext } = await resolveProfessorMariPromptContext({
    chatMeta: {},
    agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
    ...makeStores({ chars: many }),
  });
  const block = volatileContext.match(/<available_names type="character">\n([\s\S]*?)\n<\/available_names>/);
  assert.ok(block, "character block must be present");
  const [namesLine, hintLine] = block![1]!.split("\n");
  const shown = namesLine!.split(", ");
  assert.equal(shown.length, MAX_PER_TYPE, `expected exactly ${MAX_PER_TYPE} names, got ${shown.length}`);
  assert.match(hintLine ?? "", /…and 150 more not listed/, "overflow hint must report the correct remainder");
  assert.match(hintLine ?? "", /fetch any of them by exact name/, "overflow hint must teach the fetch escape hatch");

  const few = await resolveProfessorMariPromptContext({
    chatMeta: {},
    agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
    ...makeStores({ chars: Array.from({ length: 10 }, (_, i) => charRow(`only-${i}`)) }),
  });
  assert.ok(!few.volatileContext.includes("more not listed"), "under the cap → no overflow hint");
}

// ── 5. Determinism across runs: identical inputs → byte-identical output (catches
//       accidental Set-iteration order leakage, Date, or randomness).
{
  const build = () =>
    resolveProfessorMariPromptContext({
      chatMeta: { mariContext: { "preset:X": "body" } },
      agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
      ...makeStores({
        chars: [charRow("Zed"), charRow("Amy")],
        personas: [{ name: "Alex" }],
        lorebooks: [{ name: "Arcadia" }],
        chats: [{ name: "Chat 1" }],
        presets: [{ name: "P1" }],
      }),
    });
  const first = await build();
  const second = await build();
  assert.deepEqual(first, second, "identical inputs must yield identical output");
}

// ── 6. Preserved behavior: Mari filters herself out; a throwing store degrades to
//       a usable stablePrompt with no lists; an empty library yields no volatile block.
{
  const withMari = await resolveProfessorMariPromptContext({
    chatMeta: {},
    agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
    ...makeStores({ chars: [charRow("Professor Mari", PROFESSOR_MARI_ID), charRow("Luna")] }),
  });
  assert.ok(!withMari.volatileContext.includes("Professor Mari"), "Mari must be filtered from her own name list");
  assert.match(withMari.volatileContext, /Luna/);

  const thrown = await resolveProfessorMariPromptContext({
    chatMeta: {},
    agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
    ...makeStores({ throwOnCharsList: true }),
  });
  assert.equal(
    thrown.stablePrompt,
    buildMariAssistantPrompt(),
    "a store failure must still yield the instruction block",
  );
  assert.equal(thrown.volatileContext, "", "a store failure yields no partial name lists");

  const emptyLib = await resolveProfessorMariPromptContext({
    chatMeta: {},
    agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
    ...makeStores({}),
  });
  assert.equal(emptyLib.volatileContext, "", "an empty library yields an empty volatile block");
}

// ── 6b. Fetched items on a window that cannot hold them all: whole items, the newest first, and the rest named. The
//        context fit removes a message that is too large whole, so without this she would read none of them.
{
  const LARGE_ITEM = "Write in close third person and keep the rain falling. ";
  const item = (mark: string, repeats: number) => `${mark}-START ${LARGE_ITEM.repeat(repeats)}${mark}-END`;
  const promptWith = async (mariContext: Record<string, string>): Promise<ChatMessage[]> => {
    const { stablePrompt, volatileContext } = await resolveProfessorMariPromptContext({
      chatMeta: { mariContext },
      agentCatalogBlock: PROFESSOR_MARI_AGENT_CATALOG_KNOWLEDGE,
      ...makeStores({ chars: [charRow("Luna")] }),
    });
    return [
      { role: "system", content: stablePrompt },
      { role: "user", content: `OLDER-TURN ${"hello ".repeat(500)}`, contextKind: "history" },
      { role: "assistant", content: "OLD-REPLY", contextKind: "history" },
      { role: "user", content: "What do you think of the last one?", contextKind: "history" },
      { role: "user", content: volatileContext, contextKind: "injection" },
      { role: "user", content: "CURRENT-CONTEXT" },
    ];
  };
  const window = { maxContext: 32_768, maxTokens: 8_192 };
  const sent = (messages: ChatMessage[]) => {
    const fit = fitMessagesToContext(fitMariFetchedItems(messages, window), { ...window, keepLatestUserTurn: true });
    assert.equal(fit.messages[0]!.content, messages[0]!.content, "the instructions stay whole");
    assert.ok(fit.maxTokens! >= window.maxContext / 5, "the reply keeps its room");
    return fit.messages.map((message) => message.content).join("\n");
  };

  const small = await promptWith({ "character:Luna [id: c1]": item("LUNA", 5) });
  assert.equal(fitMariFetchedItems(small, window), small, "items that fit are left as they are");
  assert.equal(fitMariFetchedItems(small, {}), small, "an unknown window leaves nothing out");

  const several = sent(
    await promptWith({
      "character:Luna [id: c1]": item("LUNA", 5),
      "preset:Rain [id: p1]": item("RAIN", 3_000),
      "chat:Harbour [id: h1]": item("HARBOUR", 100),
    }),
  );
  assert.ok(several.includes(item("LUNA", 5)) && several.includes(item("HARBOUR", 100)), "whole items that fit");
  assert.ok(!several.includes("RAIN-START"));
  assert.match(several, /1 fetched item\(s\) were too large to include here: preset:Rain \[id: p1\]\./u);

  const newest = sent(
    await promptWith({ "character:Luna [id: c1]": "x", "preset:Rain [id: p1]": item("RAIN", 3_000) }),
  );
  assert.match(newest, /RAIN-START[\s\S]{5000,}\.\.\.\[truncated \d+ chars\]\n<\/fetched_data>/u);
  assert.ok(!newest.includes("RAIN-END"));
}

// ── 7. The call-site wiring, source-scanned. The resolver returning two halves
//       is worthless if the caller folds them back together — the cache fix
//       lives entirely in HOW generate.routes.ts places each half. A pure-unit
//       test on the resolver would stay green through a fold-back regression, so
//       pin the wiring directly (mirrors the prompt regressions' source scans).
{
  const routesPath = fileURLToPath(
    new URL("../../../packages/server/src/services/generation/run-generation.ts", import.meta.url),
  );
  const src = readFileSync(routesPath, "utf8");

  assert.match(
    src,
    /conversationSystemPrompt\s*\+=\s*"\\n\\n"\s*\+\s*stablePrompt/,
    "the stable half must be appended to the system message",
  );
  assert.match(
    src,
    /professorMariVolatileContext\s*=\s*volatileContext/,
    "the volatile half must be captured for tail injection",
  );

  // The tail element must carry the volatile content AND mark it contextKind
  // "injection" so the history-trim pass leaves it alone. Match the object
  // literal structurally (up to its closing brace) rather than a fixed-width
  // window, so an added property/comment between the two lines can't fail this
  // for a reason unrelated to the contract.
  assert.ok(
    src.includes("content: professorMariVolatileContext"),
    "the volatile half must be injected as a message content field",
  );
  assert.match(
    src,
    /content:\s*professorMariVolatileContext\s*,[^}]*contextKind:\s*"injection"/,
    'the tail Mari block must be tagged contextKind "injection"',
  );

  // The whole point of #4768: the volatile half must NEVER be concatenated onto
  // the system prompt. This is the assertion that fails loudly on a fold-back.
  assert.ok(
    !/conversationSystemPrompt\s*\+=[^;]*(?:professorMariVolatileContext|volatileContext)/.test(src),
    "the volatile half must not be folded back into the system prefix (#4768 regression)",
  );
}

process.stdout.write("Professor Mari prompt-context regression passed.\n");
