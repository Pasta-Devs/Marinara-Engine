// A Conversation prompt is rendered before its lorebook scan, so its {{outlet::name}} macros render as placeholders
// that the scan's Outlets fill afterwards, and Outlets the prompt never places join the Lore block (#10934).
import assert from "node:assert/strict";
import { resolveMacros, type MacroContext } from "../../../packages/shared/src/index.js";
import { processActivatedEntries } from "../../../packages/server/src/services/lorebook/prompt-injector.js";
import {
  deferConversationOutlets,
  fillConversationOutletMessages,
  markConversationOutletImagesUsed,
} from "../../../packages/server/src/services/generation/conversation-outlets.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const baseContext = (): MacroContext => ({
  user: "Ylli",
  char: "Mari",
  characters: ["Mari"],
  variables: {},
});

const PROMPT = "You are texting {{user}}.\n- {{outlet::persona_extras}}\n- {{outlet:: memory_fragments }}\nBe brief.";

const scannedOutlets = () =>
  processActivatedEntries([
    { entry: { position: 0, outletName: "", order: 0, content: "World fact" } },
    { entry: { position: 7, outletName: "persona_extras", order: 20, content: "Ylli drinks oat lattes." } },
    { entry: { position: 7, outletName: "persona_extras", order: 10, content: "Ylli lives in Germany." } },
    { entry: { position: 7, outletName: "memory_fragments", order: 30, content: "They met at a café." } },
    { entry: { position: 7, outletName: "dream_log", order: 40, content: "Mari dreamt of rain." } },
  ] as any).outlets;

await runNamedCases([
  {
    name: "an Outlet the Conversation prompt names is filled after the scan",
    run() {
      const deferred = deferConversationOutlets(baseContext());
      const rendered = resolveMacros(PROMPT, deferred.macroContext);
      assert.doesNotMatch(rendered, /Ylli lives/, "the scan is not known while the prompt renders");
      const [system] = fillConversationOutletMessages(
        [{ role: "system", content: rendered }],
        deferred,
        scannedOutlets(),
      );
      assert.equal(
        system!.content,
        "You are texting Ylli.\n- Ylli lives in Germany.\nYlli drinks oat lattes.\n- They met at a café.\nBe brief.",
      );
    },
  },
  {
    name: "only Outlets the prompt did not place fall back into the Lore block",
    run() {
      const deferred = deferConversationOutlets(baseContext());
      resolveMacros(PROMPT, deferred.macroContext);
      assert.equal(deferred.unplaced(scannedOutlets()), "Mari dreamt of rain.");
      const unnamed = deferConversationOutlets(baseContext());
      resolveMacros("No outlets here.", unnamed.macroContext);
      assert.equal(
        unnamed.unplaced(scannedOutlets()),
        "Ylli lives in Germany.\nYlli drinks oat lattes.\nThey met at a café.\nMari dreamt of rain.",
      );
      assert.equal(deferred.unplaced(undefined), "");
    },
  },
  {
    name: "each Individual responder fills the shared prompt from its own scan, and no placeholder survives",
    run() {
      const deferred = deferConversationOutlets(baseContext());
      const shared = [
        { role: "system" as const, content: resolveMacros(PROMPT, deferred.macroContext) },
        { role: "user" as const, content: "hi" },
      ];
      const forMari = fillConversationOutletMessages(shared, deferred, { persona_extras: "Mari's note" });
      const forDottore = fillConversationOutletMessages(shared, deferred, { memory_fragments: "Dottore's note" });
      const withoutScan = fillConversationOutletMessages(shared, deferred, undefined);
      assert.equal(forMari[0]!.content, "You are texting Ylli.\n- Mari's note\n- \nBe brief.");
      assert.equal(forDottore[0]!.content, "You are texting Ylli.\n- \n- Dottore's note\nBe brief.");
      assert.equal(withoutScan[0]!.content, "You are texting Ylli.\n- \n- \nBe brief.");
      assert.equal(forMari[1], shared[1], "a message without placeholders stays the same object");
      for (const message of [...forMari, ...forDottore, ...withoutScan]) {
        assert.doesNotMatch(message.content, /__MARINARA_OUTLET_/);
      }
    },
  },
  {
    name: "Outlet text is inserted as written, never resolved again, and the shared context keeps no Outlets",
    run() {
      const context = baseContext();
      const deferred = deferConversationOutlets(context);
      const rendered = resolveMacros("A {{outlet::persona_extras}} B {{outlet::toString}}", deferred.macroContext);
      const [filled] = fillConversationOutletMessages([{ content: rendered }], deferred, {
        persona_extras: "{{outlet::memory_fragments}} {{user}}",
        memory_fragments: "nested",
      });
      assert.equal(filled!.content, "A {{outlet::memory_fragments}} {{user}} B ");
      assert.equal(context.outlets, undefined);
      assert.equal(resolveMacros("{{outlet::persona_extras}}", context), "");
    },
  },
  {
    name: "Outlet entry images go with a Conversation prompt; other entries keep their flag",
    run() {
      const marked = markConversationOutletImagesUsed([
        { id: "a", position: 7, outletName: "persona_extras" },
        { id: "b", position: 0 },
      ]);
      assert.deepEqual(marked, [
        { id: "a", position: 7, outletName: "persona_extras", outletUsed: true },
        { id: "b", position: 0 },
      ]);
      assert.equal(markConversationOutletImagesUsed(undefined), undefined);
    },
  },
]);
