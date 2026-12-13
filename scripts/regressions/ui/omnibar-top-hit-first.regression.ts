// Ctrl+K, QC fix round 3: typing "prompt" in a chat listed the Feature rows above the Top hit, and the Top hit was
// Media's "Prompt Overrides" setting. The Top hit is always the first row, and in a chat it is the chat's own
// prompt tool (Peek prompt) rather than one setting deep in another page. Built from the real row builders.
import assert from "node:assert/strict";
import {
  buildOmnibarChatControlResults,
  buildOmnibarContextResults,
  typedChatToolResults,
} from "../../../packages/client/src/lib/omnibar-results.js";
import { buildOmnibarFeatureResults } from "../../../packages/client/src/lib/omnibar-feature-rows.js";
import { presentCommandCenterResults } from "../../../packages/client/src/lib/command-center.js";
import {
  autoSelectedRowWaits,
  pickDefaultOmnibarRow,
} from "../../../packages/client/src/components/layout/omnibar/omnibar-keyboard.js";
import type { OmnibarResult } from "../../../packages/client/src/lib/omnibar-search.js";

const t = ((_key: string, fallback?: string) => fallback ?? _key) as never;
const chat = {
  id: "chat",
  mode: "roleplay",
  connectionId: null,
  promptPresetId: null,
  personaId: null,
  metadata: "{}",
};
const context = buildOmnibarContextResults({
  activeChat: chat,
  activeChatId: "chat",
  activeEditorField: null,
  agents: [],
  allLocalResults: [],
  characterNameById: new Map(),
  connectionById: new Map(),
  lastAppError: null,
  lorebooks: [],
  omnibarSuggestionsEnabled: true,
  openAgentId: null,
  openCharacterId: null,
  openConnectionId: null,
  openLorebookId: null,
  openPersonaId: null,
  openPresetId: null,
  personaById: new Map(),
  personas: [],
  presets: [],
  surface: "chat",
  t,
} as never);
const controls = buildOmnibarChatControlResults({
  activeChat: chat,
  activeChatId: "chat",
  connections: [],
  patchChat: () => {},
  patchChatMetadata: () => {},
  resources: [{ kind: "preset", id: "story", name: "Storyteller" }],
  t,
} as never).filter((row) => row.id === "control:chat-preset");
assert.equal(controls.length, 1, "the chat's preset switcher is listed");

const search = (query: string, others: OmnibarResult[]) => {
  const rows: OmnibarResult[] = [
    ...typedChatToolResults(context, query),
    ...buildOmnibarFeatureResults({ query, activeChatId: "chat", t }),
    ...controls.map((row) => ({ ...row, group: "current-work" as const, score: 320 })),
    ...others,
  ];
  // As rankCommandResults orders them (no recent use).
  const ranked = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => (b.row.score ?? 0) - (a.row.score ?? 0) || a.index - b.index)
    .map(({ row }) => row);
  return presentCommandCenterResults(ranked, { query });
};

// A title-prefix setting, as the settings search scores one (prefix 200+).
const promptOverrides = {
  id: "settings-control:prompt-overrides",
  title: "Prompt Overrides",
  category: "settings",
  score: 230,
} as OmnibarResult;
const prompt = search("prompt", [promptOverrides]);
assert.ok(
  prompt.groups.some((group) => group.id === "features"),
  "the feature finder answers too, so the order is tested",
);
assert.equal(prompt.groups[0]?.id, "top-hit", "the Top hit is the first group, above the Feature rows");
assert.equal(prompt.results[0]?.id, "chat-tool:peek-prompt:chat", "the Top hit is the chat's Peek prompt");
assert.ok(
  prompt.results.findIndex((row) => row.id === promptOverrides.id) > 0,
  "Prompt Overrides is still listed, lower down",
);
assert.equal(pickDefaultOmnibarRow(prompt.results)?.id, "chat-tool:peek-prompt:chat", "Enter opens Peek prompt");

// QC panel 8, V-01: the new layout has no "?" in chats, so typing help, tips or "what is this" in a chat finds the
// chat mode's help, and choosing it asks this chat's mode for its overlay. It never fills the empty list.
for (const query of ["help", "tips", "what is this", "chat help"]) {
  const row = typedChatToolResults(context, query).find((result) => result.id === "chat-tool:chat-help:chat");
  assert.ok(row, `"${query}" finds Chat help`);
  assert.deepEqual(row.action, { kind: "open-chat-tool", chatId: "chat", tool: "chat-help", mode: "roleplay" });
  assert.equal(row.idleHidden, true, "Chat help stays out of the empty list");
}
assert.equal(
  typedChatToolResults(context, "temperature").some((result) => result.id === "chat-tool:chat-help:chat"),
  false,
  "an unrelated query does not list Chat help",
);

// A page still beats the chat's tool that only names the word later: "lorebook" is the Lorebooks page.
const lorebooksPage = { id: "nav:lorebooks", title: "Lorebooks", category: "navigation", score: 240 } as OmnibarResult;
const lorebook = search("lorebook", [lorebooksPage]);
assert.equal(lorebook.results[0]?.id, "nav:lorebooks");
assert.equal(lorebook.groups[0]?.id, "top-hit");

// Wherever the Top hit comes from, nothing renders above it.
for (const query of ["prompt", "preset", "memory", "temperature"]) {
  const presented = search(query, [promptOverrides, lorebooksPage]);
  const topHitIndex = presented.groups.findIndex((group) => group.id === "top-hit");
  if (topHitIndex >= 0) assert.equal(topHitIndex, 0, `"${query}": the Top hit is first`);
}

// Feature discoverability panel p1-04 and QC panel 5 p6-05: the first row is always the selected one, also when it
// writes a setting ("dark" listed Dark first and selected Color scheme). A value the words name applies on Enter; any
// other writing row waits for a second Enter instead of jumping to an off-topic guide further down.
const lightOption = {
  id: "control:theme::choice:light",
  title: "Light",
  category: "settings",
  score: 250,
} as OmnibarResult;
const gameGuide = {
  id: "docs:game/getting-started.md",
  title: "Game Mode",
  category: "docs",
  score: 200,
} as OmnibarResult;
assert.equal(pickDefaultOmnibarRow([lightOption, gameGuide])?.id, lightOption.id, "the Light row is selected");
assert.equal(pickDefaultOmnibarRow([gameGuide, lightOption])?.id, gameGuide.id, "a safe first row is still the pick");
const namedLight = { ...lightOption, aliases: ["light mode", "light theme", "day mode"] } as OmnibarResult;
const waits = (row: OmnibarResult, query: string) => autoSelectedRowWaits(row as never, query);
assert.equal(waits(namedLight, "light mode"), false, "light mode applies Light");
assert.equal(waits(namedLight, "Light"), false, "the bare value name too");
assert.equal(waits(lightOption, "day mode"), true, "a name the row does not carry");
assert.equal(waits(namedLight, "day mode"), false, "its other names count");
assert.equal(waits(namedLight, "lig"), true, "a partial word names nothing");
assert.equal(waits(namedLight, "mode"), true, "a word shared with others names nothing");
assert.equal(waits(namedLight, "highlight"), true, "only whole words");
const darkOption = { ...namedLight, id: "control:theme::choice:dark", title: "Dark", aliases: ["dark mode"] };
assert.equal(waits(darkOption as OmnibarResult, "dark"), false, "dark applies Dark");
assert.equal(waits(darkOption as OmnibarResult, "light mode"), true, "Dark is not named by light mode");
const agentsSwitch = {
  id: "control:agents",
  title: "Agents in this chat",
  category: "settings",
  score: 250,
  control: { type: "toggle", label: "Agents in this chat", value: true, onChange: () => {} },
} as unknown as OmnibarResult;
assert.equal(pickDefaultOmnibarRow([agentsSwitch, gameGuide])?.id, agentsSwitch.id);
assert.equal(waits(agentsSwitch, "agents in this chat"), true, "a switch never flips on the first Enter");
const themeChoice = {
  id: "control:theme",
  title: "Theme",
  category: "settings",
  score: 250,
  control: { type: "choice", label: "Theme", value: "dark", options: [], onChange: () => {} },
} as unknown as OmnibarResult;
assert.equal(waits(themeChoice, "theme"), false, "a choice row only opens its values");

// QC panel 5 p5-13: a promoted Ask-Mari row does not take Enter while a real row is listed: that row is the Top hit.
{
  const presented = presentCommandCenterResults(
    [
      { id: "ask-professor-mari", title: "Ask", category: "professor", group: "professor-suggested", score: 500 },
      { id: "settings-control:display-size", title: "Display size", category: "settings", score: 150 },
    ] as OmnibarResult[],
    { query: "desktop size" },
  );
  assert.equal(presented.results[0]?.id, "settings-control:display-size", "the setting is the first row");
  assert.equal(pickDefaultOmnibarRow(presented.results, "desktop size")?.id, "settings-control:display-size");
  const alone = presentCommandCenterResults(
    [
      { id: "ask-professor-mari", title: "Ask", category: "professor", group: "professor-suggested", score: 500 },
    ] as OmnibarResult[],
    { query: "zzz" },
  );
  assert.equal(
    pickDefaultOmnibarRow(alone.results, "zzz")?.id,
    "ask-professor-mari",
    "with nothing else, Enter asks her",
  );
}

// QC panel 5 p10-12: "new character" is Create character (its other name, exactly), above the Feature row.
{
  const presented = presentCommandCenterResults(
    [
      { id: "feature:cardBrowser", title: "Find characters online", category: "docs", group: "features", score: 900 },
      {
        id: "create-character",
        title: "Create character",
        category: "navigation",
        score: 300,
        aliases: ["new character", "new card"],
      },
    ] as OmnibarResult[],
    { query: "new character" },
  );
  assert.equal(presented.results[0]?.id, "create-character");
  assert.equal(presented.groups[0]?.id, "top-hit");
}
{
  const { SETTINGS_SEARCHABLE_CONTROLS } = await import("../../../packages/client/src/lib/settings-registry.js");
  const { scoreOmnibarText } = await import("../../../packages/client/src/lib/omnibar-search.js");
  const colorScheme = SETTINGS_SEARCHABLE_CONTROLS.find((control) => control.id === "theme-mode");
  for (const words of ["light mode", "dark mode"])
    assert.ok(scoreOmnibarText(words, colorScheme?.keywords ?? []) >= 100, `"${words}" finds Color scheme`);
}

console.log("omnibar-top-hit-first regression passed");
