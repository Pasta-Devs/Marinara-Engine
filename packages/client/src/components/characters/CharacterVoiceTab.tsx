// A character's Voice section: text-to-speech voice and phonetic name.
// ──────────────────────────────────────────────
// Character Editor — Full-page detail view
// Replaces the chat area when editing a character.
// Sections: Metadata, Card, Convo, Lorebook, Sprites, Gallery, Colors, Voice, Stats, Advanced
// ──────────────────────────────────────────────
import { CharacterVoicePicker } from "./CharacterVoicePicker";
import { HelpTooltip } from "../ui/HelpTooltip";
import { type CharacterData } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";

export function VoiceTab({
  characterId,
  characterName,
  formData,
  updateExtension,
}: {
  characterId: string;
  characterName: string;
  formData: CharacterData;
  updateExtension: (key: string, value: unknown) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const phoneticName = typeof formData.extensions?.phoneticName === "string" ? formData.extensions.phoneticName : "";

  return (
    <div className="mari-editor-card">
      <p className="text-xs text-[var(--muted-foreground)]">{localizeUi("ui.characters.voice.subtitle")}</p>
      <div className="space-y-1.5">
        <span className="mari-editor-label inline-flex items-center gap-1">
          {localizeUi("ui.characters.voice.label")}
          <HelpTooltip text={localizeUi("ui.characters.voice.help")} side="bottom" />
        </span>
        <CharacterVoicePicker
          characterId={characterId}
          characterName={characterName}
          spokenName={phoneticName.trim() || formData.name}
        />
      </div>
      <label className="mari-editor-labeled">
        <span className="mari-editor-label inline-flex items-center gap-1">
          {localizeUi("ui.characters.metadatatab.phoneticName")}{" "}
          <HelpTooltip
            text={localizeUi("ui.characters.metadatatab.optionalPronunciationOverrideUsedOnlyWhenThisCharacterS")}
          />
        </span>
        <input
          value={phoneticName}
          onChange={(e) => updateExtension("phoneticName", e.target.value)}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
          placeholder={formData.name}
        />
      </label>
    </div>
  );
}
