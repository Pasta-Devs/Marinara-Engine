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
import { pickDefaultOmnibarRow } from "../../../packages/client/src/components/layout/omnibar/omnibar-keyboard.js";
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

// Feature discoverability panel p1-04: "light mode" listed the Light theme first, and Enter opened an off-topic guide
// further down. A first row that writes a setting is not skipped: nothing is preselected, so Enter selects that row.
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
assert.equal(pickDefaultOmnibarRow([lightOption, gameGuide]), null, "Enter does not jump past the Light row");
assert.equal(pickDefaultOmnibarRow([gameGuide, lightOption])?.id, gameGuide.id, "a safe first row is still the pick");

// Owner call on p1-04: when the typed words name that value ("light mode" -> Light), the value row is the pick and
// Enter applies it. Only value rows: a switch matched by its name, a choice row and a loose match keep the old rule.
const namedLight = { ...lightOption, aliases: ["light mode", "light theme", "day mode"] } as OmnibarResult;
assert.equal(pickDefaultOmnibarRow([namedLight, gameGuide], "light mode")?.id, namedLight.id, "light mode picks Light");
assert.equal(pickDefaultOmnibarRow([namedLight, gameGuide], "Light")?.id, namedLight.id, "the bare value name too");
assert.equal(pickDefaultOmnibarRow([lightOption, gameGuide], "day mode"), null, "a name the row does not carry");
assert.equal(pickDefaultOmnibarRow([namedLight, gameGuide], "day mode")?.id, namedLight.id, "its other names count");
assert.equal(pickDefaultOmnibarRow([namedLight, gameGuide], "lig"), null, "a partial word names nothing");
assert.equal(pickDefaultOmnibarRow([namedLight, gameGuide], "mode"), null, "a word shared with others names nothing");
assert.equal(pickDefaultOmnibarRow([namedLight, gameGuide], "highlight"), null, "only whole words");
const darkOption = { ...namedLight, id: "control:theme::choice:dark", title: "Dark", aliases: ["dark mode"] };
assert.equal(pickDefaultOmnibarRow([darkOption, gameGuide], "light mode"), null, "Dark is not named by light mode");
const agentsSwitch = {
  id: "control:agents",
  title: "Agents in this chat",
  category: "settings",
  score: 250,
  control: { type: "toggle", label: "Agents in this chat", value: true, onChange: () => {} },
} as unknown as OmnibarResult;
assert.equal(pickDefaultOmnibarRow([agentsSwitch, gameGuide], "agents in this chat"), null, "a switch never flips");
const themeChoice = {
  id: "control:theme",
  title: "Theme",
  category: "settings",
  score: 250,
  control: { type: "choice", label: "Theme", value: "dark", options: [], onChange: () => {} },
} as unknown as OmnibarResult;
assert.equal(pickDefaultOmnibarRow([themeChoice, gameGuide], "theme"), null, "a choice row is still not the pick");
{
  const { SETTINGS_SEARCHABLE_CONTROLS } = await import("../../../packages/client/src/lib/settings-registry.js");
  const { scoreOmnibarText } = await import("../../../packages/client/src/lib/omnibar-search.js");
  const colorScheme = SETTINGS_SEARCHABLE_CONTROLS.find((control) => control.id === "theme-mode");
  for (const words of ["light mode", "dark mode"])
    assert.ok(scoreOmnibarText(words, colorScheme?.keywords ?? []) >= 100, `"${words}" finds Color scheme`);
}

console.log("omnibar-top-hit-first regression passed");
