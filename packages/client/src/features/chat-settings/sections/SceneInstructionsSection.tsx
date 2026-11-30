import { useState } from "react";
import { Maximize2, Clapperboard } from "lucide-react";
import { ExpandedTextarea } from "../../../components/ui/ExpandedTextarea";
import { ChatSettingsSection } from "../ChatSettingsSection";
import { useTranslation as useUiTranslation } from "react-i18next";

interface SceneInstructionsSectionProps {
  storedValue: string;
  onCommit: (value: string) => void;
}

/** The drawer keys this section by chat, so its draft belongs to the chat it was typed in (#9967). */
export function SceneInstructionsSection({ storedValue, onCommit }: SceneInstructionsSectionProps) {
  const { t: localizeUi } = useUiTranslation();
  const [value, setValue] = useState(storedValue);
  const [expanded, setExpanded] = useState(false);
  const commitIfChanged = () => {
    if (value !== storedValue) onCommit(value);
  };

  return (
    <ChatSettingsSection
      id="scene-instructions"
      label={localizeUi("ui.chatSettings.sceneinstructionssection.sceneInstructions")}
      icon={<Clapperboard size="0.875rem" />}
      help={localizeUi("ui.chatSettings.sceneinstructionssection.theSystemPromptGeneratedForThisSceneYouCan")}
    >
      <div className="relative">
        <textarea
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={commitIfChanged}
          placeholder={localizeUi("ui.chatSettings.sceneinstructionssection.sceneSystemPrompt")}
          rows={6}
          className="w-full resize-y rounded-lg bg-[var(--secondary)] px-3 py-2 pr-8 text-xs leading-relaxed outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]/40"
        />
        <button
          type="button"
          aria-label={localizeUi("ui.chatSettings.sceneinstructionssection.expandSceneInstructionsEditor")}
          onClick={() => setExpanded(true)}
          className="absolute right-1.5 top-1.5 rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
          title={localizeUi("ui.chatSettings.sceneinstructionssection.expandEditor")}
        >
          <Maximize2 size="0.75rem" />
        </button>
      </div>
      <ExpandedTextarea
        open={expanded}
        onClose={() => {
          setExpanded(false);
          commitIfChanged();
        }}
        title={localizeUi("ui.chatSettings.sceneinstructionssection.sceneInstructions")}
        value={value}
        onChange={setValue}
        placeholder={localizeUi("ui.chatSettings.sceneinstructionssection.sceneSystemPrompt")}
        surface="chat"
      />
    </ChatSettingsSection>
  );
}
