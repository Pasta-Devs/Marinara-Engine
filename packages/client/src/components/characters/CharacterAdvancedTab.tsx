// A character's Advanced section: prompt overrides, depth prompt and regex scripts.
// Character Editor — Full-page detail view
// Replaces the chat area when editing a character.
// Sections: Metadata, Card, Convo, Lorebook, Sprites, Gallery, Colors, Voice, Stats, Advanced
import { MariFieldReview } from "./MariFieldReview";
import { CharacterRegexSection } from "./CharacterRegexSection";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { HelpTooltip } from "../ui/HelpTooltip";
import { MacroTextarea } from "../ui/MacroTextarea";
import { Select } from "../ui/Select";
import { type CharacterData } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";

export function AdvancedTab({
  formData,
  updateField,
  updateExtension,
  characterId,
}: {
  formData: CharacterData;
  updateField: <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => void;
  updateExtension: (key: string, value: unknown) => void;
  characterId: string | null;
}) {
  const { t: localizeUi } = useUiTranslation();
  const depthPrompt = formData.extensions.depth_prompt ?? { prompt: "", depth: 4, role: "system" as const };

  return (
    <div className="mari-editor-grid">
      <div className="mari-editor-stack">
        <div className="mari-editor-card" data-mari-field="system_prompt">
          <h3 className="mari-editor-card-title inline-flex items-center gap-1">
            {localizeUi("ui.characters.advancedtab.systemPrompt")}{" "}
            <HelpTooltip
              text={localizeUi("ui.characters.advancedtab.characterSpecificInstructionsInsertedByThePromptPresetS")}
            />
          </h3>
          <MariFieldReview field="system_prompt">
            <MacroTextarea
              showTokenCount
              value={formData.system_prompt}
              onChange={(value) => updateField("system_prompt", value)}
              rows={6}
              title={localizeUi("ui.characters.advancedtab.systemPrompt")}
              showMarkdownPreview
              selfCharacterId={characterId}
              className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-4 text-sm outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
              placeholder={localizeUi(
                "ui.characters.advancedtab.characterSpecificInstructionsInsertedThroughCharsysinfoOrTheCharacter",
              )}
            />
          </MariFieldReview>
        </div>

        <div className="mari-editor-card" data-mari-field="post_history_instructions">
          <h3 className="mari-editor-card-title inline-flex items-center gap-1">
            {localizeUi("ui.characters.advancedtab.postHistoryInstructions")}{" "}
            <HelpTooltip text={localizeUi("ui.characters.advancedtab.textInsertedAfterTheChatHistoryRightBeforeThe")} />
          </h3>
          <MariFieldReview field="post_history_instructions">
            <MacroTextarea
              showTokenCount
              value={formData.post_history_instructions}
              onChange={(value) => updateField("post_history_instructions", value)}
              rows={4}
              title={localizeUi("ui.characters.advancedtab.postHistoryInstructions")}
              showMarkdownPreview
              selfCharacterId={characterId}
              className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-4 text-sm outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
              placeholder={localizeUi("ui.characters.advancedtab.textInsertedAfterTheChatHistoryButBeforeGeneration")}
            />
          </MariFieldReview>
        </div>

        {/* Depth Prompt */}
        <div className="mari-editor-card" data-mari-field="extensions.depth_prompt">
          <h3 className="mari-editor-card-title inline-flex items-center gap-1">
            {localizeUi("ui.characters.advancedtab.depthPrompt")}{" "}
            <HelpTooltip text={localizeUi("ui.characters.advancedtab.injectsTextAtASpecificPositionInTheChat")} />
          </h3>
          <MacroTextarea
            showTokenCount
            value={depthPrompt.prompt}
            tokenCountAlign="start"
            onChange={(value) => updateExtension("depth_prompt", { ...depthPrompt, prompt: value })}
            rows={4}
            title={localizeUi("ui.characters.advancedtab.depthPrompt")}
            showMarkdownPreview
            selfCharacterId={characterId}
            className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm outline-none focus:border-[var(--primary)]/40"
            placeholder={localizeUi("ui.characters.advancedtab.promptInjectedAtASpecificDepthInTheChat")}
            tokenCountFooter={
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--muted-foreground)]">
                    {localizeUi("ui.characters.advancedtab.depth")}
                  </span>
                  <DraftNumberInput
                    min={0}
                    max={100}
                    value={depthPrompt.depth}
                    allowEmpty
                    commitOnValidChange
                    onCommit={(next) => updateExtension("depth_prompt", { ...depthPrompt, depth: next ?? 0 })}
                    className="w-16 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-center text-xs outline-none focus-visible:border-[var(--primary)]/40 focus-visible:ring-1 focus-visible:ring-[var(--primary)]/20"
                  />
                </label>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--muted-foreground)]">{localizeUi("ui.characters.advancedtab.role")}</span>
                  <Select
                    label={localizeUi("ui.characters.advancedtab.role")}
                    value={depthPrompt.role}
                    onChange={(next) => updateExtension("depth_prompt", { ...depthPrompt, role: next })}
                    className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-xs outline-none focus-visible:border-[var(--primary)]/40 focus-visible:ring-1 focus-visible:ring-[var(--primary)]/20"
                    options={[
                      { value: "system", label: localizeUi("ui.characters.advancedtab.system") },
                      { value: "user", label: localizeUi("ui.characters.advancedtab.user") },
                      { value: "assistant", label: localizeUi("ui.characters.advancedtab.assistant") },
                    ]}
                  />
                </div>
              </div>
            }
          />
        </div>
      </div>
      <CharacterRegexSection characterId={characterId} characterName={formData.name} />
    </div>
  );
}
