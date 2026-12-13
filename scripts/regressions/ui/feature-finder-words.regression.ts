import assert from "node:assert/strict";
import { matchFeatures, normalizeFeatureText } from "../../../packages/client/src/lib/feature-finder.js";

// Someone's own word for a feature leads to what Marinara calls it (feature discoverability, Ctrl+K).
const first = (query: string) => matchFeatures(query)[0];

assert.equal(first("chat preset")?.feature.id, "settingsProfiles", "SillyTavern's word finds settings profiles");
assert.equal(first("Chat Presets")?.feature.id, "settingsProfiles", "case and plural don't matter");
assert.equal(first("chat preset")?.fromSillyTavern, true, "the row can say which SillyTavern word matched");
assert.equal(
  first("how do I make chat presets?")?.feature.id,
  "settingsProfiles",
  "the word inside a question still matches",
);
assert.equal(first("chat pre")?.feature.id, "settingsProfiles", "typing the start of the word matches");
assert.equal(first("world info")?.feature.id, "lorebooks");
assert.equal(first("author's note")?.feature.id, "authorsNotes");
assert.equal(first("authors note")?.feature.id, "authorsNotes", "with or without the apostrophe");
assert.equal(first("prompt itemization")?.feature.id, "peekPrompt");
assert.equal(first("qr")?.feature.id, "quickReplies", "a short word matches only on its own");
// QC panel 8 (V-20, V-21): Character.AI words, and the prompt's own words.
assert.equal(first("character.ai")?.feature.id, "characterAi");
assert.equal(first("janitor")?.feature.id, "characterAi");
assert.equal(first("token count")?.feature.id, "peekPrompt");
assert.equal(first("what was sent")?.feature.id, "peekPrompt");
assert.equal(matchFeatures("qrcode").length, 0, "a short word never fires inside another word");
assert.equal(matchFeatures("a").length, 0, "one letter matches nothing");
assert.equal(matchFeatures("Tavern Night").length, 0, "a chat name that contains 'tavern' is not SillyTavern");
assert.equal(matchFeatures("eliza").length, 0, "a character name matches nothing");
assert.equal(normalizeFeatureText("Author’s Notes!"), "author note");
// SillyTavern's chat completion preset is the prompt and sampler preset: Presets, not Settings profiles.
assert.equal(first("chat completion preset")?.feature.id, "presets");
assert.equal(first("AI Response Configuration")?.feature.id, "presets");
// The sampler words lead to the parameters guide, which says where each one is set (DRY via Custom Parameters).
assert.equal(first("samplers")?.feature.id, "generationParameters");
assert.equal(first("DRY")?.feature.id, "generationParameters");
assert.equal(first("temperature")?.feature.id, "generationParameters");
assert.equal(first("prompt manager")?.feature.id, "presets");
assert.equal(first("regex")?.feature.id, "regexScripts");
assert.equal(first("group chats")?.feature.id, "groupChats");
assert.equal(first("instruct template")?.feature.id, "instruct");
assert.equal(first("advanced formatting")?.feature.id, "instruct");
// QC panel 2, D11: plain questions find the starter guides.
assert.equal(first("getting started")?.feature.id, "gettingStarted");
assert.equal(first("how do i start")?.feature.id, "gettingStarted");
assert.equal(first("tokens")?.feature.id, "aiBasics");
// Feature discoverability panel (Dec 2026, m-11): the per-model setting is found by its everyday word.
assert.equal(first("transparent")?.feature.id, "transparentBackgrounds");
assert.equal(first("transparent background")?.feature.id, "transparentBackgrounds");
// AU-18 / CA-10 / ST-8 / NB-14: everyday questions get the right first answer.
const expect: [string, string][] = [
  ["change model", "changeModel"],
  ["how do I change the model?", "changeModel"],
  ["delete chat", "deleteChat"],
  ["why does my character forget", "memory"],
  ["my character forgets things", "memory"],
  ["free model", "freeModels"],
  ["is it free?", "freeModels"],
  ["cost", "freeModels"],
  ["undo", "undo"],
  ["export chat", "exportChat"],
  ["browse characters", "cardBrowser"],
  ["find bots", "cardBrowser"],
  ["chub", "cardBrowser"],
  ["janitor", "characterAi"],
  ["JanitorAI", "characterAi"],
  ["character.ai", "characterAi"],
  ["c.ai", "characterAi"],
  ["replay tutorial", "walkthroughs"],
  ["welcome tour", "walkthroughs"],
  ["continue", "continueReply"],
  ["impersonate", "impersonate"],
  ["hide message", "hideMessage"],
  ["group chat", "groupChats"],
  // SillyTavern words with no Marinara equivalent get a "not in Marinara" answer.
  ["CFG", "cfg"],
  ["logit bias", "logitBias"],
  ["STscript", "stscript"],
  ["text completion", "instruct"],
  ["jailbreak", "jailbreak"],
  ["character's note", "characterNote"],
  ["auto mode", "autoMode"],
];
for (const [query, id] of expect) assert.equal(first(query)?.feature.id, id, `"${query}" -> ${id}`);
// Feature discoverability panel (Dec 6): your name is your persona's (p1-05), a macro finds the macros guide and
// "sprites" a character's sprites (p5-12), and replies' length is a story choice, not Max Output Tokens (p2-03).
const panelWords: [string, string][] = [
  ["my name", "personas"],
  ["change my name", "personas"],
  ["who am I", "personas"],
  ["{{char}}", "macros"],
  ["{{user}}", "macros"],
  ["sprites", "sprites"],
  ["reply length", "replyLength"],
  ["how do I get shorter replies?", "replyLength"],
];
for (const [query, id] of panelWords) assert.equal(first(query)?.feature.id, id, `"${query}" -> ${id}`);
assert.ok(
  !matchFeatures("char").some((match) => match.feature.id === "macros"),
  "a macro word needs its braces: 'char' alone looks for characters",
);
assert.ok(
  !matchFeatures("sprite scale").some((match) => match.feature.id === "sprites"),
  "'sprite scale' is a setting: the sprites row matches only the whole query",
);
assert.doesNotMatch(first("delete chat")!.feature.summary, /permanent/u, "a deleted chat goes to Recently deleted");
// LX-1: "text completion" says it is not supported instead of pointing at Connections.
assert.ok(
  !matchFeatures("text completion").some((match) => match.feature.id === "connections"),
  "text completion is not a Connections word",
);
assert.match(first("text completion")!.feature.summary, /chat completion only/);
// p3-12: SillyTavern's Data Bank is the Knowledge agents, not memory recall.
assert.equal(first("data bank")?.feature.id, "knowledgeSources");
assert.equal(first("vector storage")?.feature.id, "memory");
// p3-07: Show me lands on the real place for Regex and Quick replies, and Author's Note opens its own section.
{
  const { featureShowStep, findFeature } = await import("../../../packages/client/src/lib/feature-finder.js");
  assert.deepEqual(featureShowStep(findFeature("regexScripts")!, false), {
    kind: "target",
    target: { kind: "panel", panel: "regex" },
  });
  assert.deepEqual(featureShowStep(findFeature("quickReplies")!, false), {
    kind: "target",
    target: { kind: "settings", tab: "general", controlId: "quick-replies" },
  });
  assert.deepEqual(featureShowStep(findFeature("authorsNotes")!, false), {
    kind: "docs",
    path: "roleplay/getting-started.md#authors-notes",
  });
  assert.doesNotMatch(findFeature("deleteChat")!.summary, /permanent/, "a deleted chat goes to Recently deleted");
}
// Every guide (and anchor) a feature row opens exists.
{
  const { existsSync, readFileSync } = await import("node:fs");
  const { FEATURE_FINDER_ENTRIES } = await import("../../../packages/client/src/lib/feature-finder.js");
  const { headingSlug } = await import("../../../packages/client/src/lib/docs-anchors.js");
  const docs = new URL("../../../docs/", import.meta.url);
  const targets = FEATURE_FINDER_ENTRIES.flatMap((entry) => [
    entry.guide,
    ...entry.actions.flatMap((action) => (action.step.kind === "docs" ? [action.step.path] : [])),
  ]);
  for (const target of targets) {
    const [path, fragment] = target.split("#");
    const file = new URL(path!, docs);
    assert.ok(existsSync(file), `${target}: guide exists`);
    if (!fragment) continue;
    const slugs = readFileSync(file, "utf8")
      .split("\n")
      .flatMap((line) => {
        const heading = /^#{1,6}\s+(.*)$/.exec(line.trim())?.[1];
        return heading ? [headingSlug(heading.replace(/[*`]/g, ""))] : [];
      });
    assert.ok(slugs.includes(fragment), `${target}: heading exists`);
  }
}
console.log("feature finder words: OK");
