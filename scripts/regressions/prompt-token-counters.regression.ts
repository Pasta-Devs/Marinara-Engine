import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function source(path: string): string {
  return readFileSync(new URL(`../../packages/client/src/${path}`, import.meta.url), "utf8");
}

const fields: Record<string, string[]> = {
  "components/characters/CharacterDialogueTab.tsx": ["greetingText"],
  "components/characters/CharacterAdvancedTab.tsx": [
    "formData.system_prompt",
    "formData.post_history_instructions",
    "depthPrompt.prompt",
  ],
  "components/presets/PresetEditor.tsx": ["conversationPrompt", "gamePrompt", "local"],
  "components/agents/AgentEditor.tsx": ["localPrompt", "option.promptTemplate"],
  "features/chat-settings/sections/ConversationPromptSection.tsx": ["draft"],
  "features/chat-settings/sections/GameExtraPromptSection.tsx": ["draft"],
  "features/chat-settings/sections/ImpersonatePromptTemplateField.tsx": ["displayedPromptTemplate"],
  "components/chat/ChatRoleplayPanels.tsx": ["notes"],
};

for (const [path, values] of Object.entries(fields)) {
  const text = source(path);
  for (const value of values) {
    assert.ok(
      text.includes(`showTokenCount\n`) &&
        new RegExp(`showTokenCount\\s+value=\\{${value.replaceAll(".", "\\.")}\\}`).test(text),
      `${path}: ${value} must opt in to the shared token counter`,
    );
  }
}

// Card prose fields, including the description, count through the shared CardProse textarea.
const cardProse = source("components/cards/CardProse.tsx");
assert.match(
  cardProse,
  /showTokenCount=\{!persona\}\s+value=\{value\}/u,
  "character card prose must keep the shared token counter",
);
assert.match(
  source("components/cards/CardFieldsTab.tsx"),
  /<CardProseDescription\b/u,
  "the description must render through CardProse",
);

// These two count through TextareaTab, an alias of the CardProse textarea checked above.
for (const field of ["first_mes", "mes_example"]) {
  assert.match(
    source("components/characters/CharacterDialogueTab.tsx"),
    new RegExp(`mariField="${field}"\\s+value=\\{formData\\.${field}\\}`),
    `${field} must render through TextareaTab to keep the shared token counter`,
  );
}

const macroTextarea = source("components/ui/MacroTextarea.tsx");
assert.match(macroTextarea, /showTokenCount = false/u, "ordinary MacroTextarea fields must remain unchanged");
assert.match(macroTextarea, /estimateTextTokens\(value\)/u);
assert.match(macroTextarea, /estimateTextTokens\(localValue\)/u, "expanded prompt editors must count their live draft");
assert.match(macroTextarea, /tokenCountFooter\?: ReactNode/u);
assert.match(
  macroTextarea,
  /flex flex-wrap items-center gap-x-3 gap-y-1[\s\S]*\{tokenCountFooter\}[\s\S]*ml-auto shrink-0/u,
  "optional footer controls must share a row with the trailing token count",
);
const presetEditor = source("components/presets/PresetEditor.tsx");
assert.equal((presetEditor.match(/tokenCountFooter=\{positionControls\}/gu) ?? []).length, 2);
// Chat History and Recent History always send in preset order, so only they drop the position controls.
assert.match(
  presetEditor,
  /!hasContentTextarea && !isHistoryMarker && positionControls/u,
  "generated markers other than the history markers must keep position controls",
);
assert.match(
  presetEditor,
  /const isHistoryMarker = markerConfig\?\.type === "chat_history" \|\| markerConfig\?\.type === "recent_history";/u,
);
for (const path of [
  "components/characters/CharacterAdvancedTab.tsx",
  "components/chat/ChatRoleplayPanels.tsx",
  "features/chat-settings/sections/ImpersonatePromptTemplateField.tsx",
  "components/agents/AgentEditor.tsx",
]) {
  assert.match(source(path), /tokenCountFooter=\{/u, `${path}: existing footer content must share the token row`);
}
assert.match(
  source("components/agents/AgentEditor.tsx"),
  /\{promptTemplateHelp\}[\s\S]*estimateTextTokens\(defaultPrompt \|\| ""\)/u,
  "the read-only agent default must also show its help beside the token count",
);
for (const path of [
  "components/characters/use-character-card-actions.tsx",
  "components/characters/CharacterDialogueTab.tsx",
  "components/characters/CharacterAdvancedTab.tsx",
]) {
  assert.doesNotMatch(source(path), /\{(?:formData\.description|value)\.length\}/u);
}
// Translation live counters are covered behaviorally in e2e/translation-prompt-editing.e2e.ts.
assert.match(source("components/panels/settings/PromptOverridesEditor.tsx"), /estimateTextTokens\(draft\)/u);

for (const path of [
  "components/chat/ChatInput.tsx",
  "components/chat/ConversationInput.tsx",
  "components/game/GameInput.tsx",
]) {
  assert.doesNotMatch(source(path), /showTokenCount/u, "user message composers are outside this change");
}
