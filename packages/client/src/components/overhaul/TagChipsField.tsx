// ──────────────────────────────────────────────
// UI overhaul: the tag field of the Preset and Lorebook editors
//
// One field for both editors (QC panel 7, p2-24): the tags as removable pills, the same pills the character and
// persona editors show in their left rail, then a box that adds what is typed on Enter, a comma or leaving it.
// ──────────────────────────────────────────────
import { useState } from "react";
import { X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";

/** Pure: `tags` plus the comma-separated tags in `draft` it doesn't have yet (case-insensitive), or `tags` itself. */
export function addTypedTags(tags: string[], draft: string): string[] {
  const seen = new Set(tags.map((tag) => tag.toLowerCase()));
  const additions = draft
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => {
      const key = tag.toLowerCase();
      if (!tag || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return additions.length ? [...tags, ...additions] : tags;
}

export function OvTagChipsField({
  tags,
  onChange,
  ariaLabel,
}: {
  tags: string[];
  onChange: (next: string[]) => void;
  /** The field's name for the typing box (the visible label sits above the field). */
  ariaLabel?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [draft, setDraft] = useState("");
  const add = () => {
    const next = addTypedTags(tags, draft);
    setDraft("");
    if (next !== tags) onChange(next);
  };
  return (
    <div className="ov-bk__chips">
      {tags.map((tag) => (
        <span key={tag} className="ov-tag">
          <span className="ov-tag__text">{tag}</span>
          <button
            type="button"
            aria-label={localizeUi("ui.agents.regexscripteditor.removeValue1", { value1: tag })}
            onClick={() => onChange(tags.filter((value) => value !== tag))}
          >
            <X size={10} aria-hidden="true" />
          </button>
        </span>
      ))}
      <input
        value={draft}
        aria-label={ariaLabel}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            add();
          }
        }}
        onBlur={() => draft.trim() && add()}
        placeholder={localizeUi("ui.presets.preseteditor.tagPlaceholder")}
      />
    </div>
  );
}
