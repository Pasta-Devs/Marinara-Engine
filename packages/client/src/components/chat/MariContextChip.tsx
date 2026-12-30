import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Sparkles } from "lucide-react";
import type {
  ProfessorMariAskContext,
  ProfessorMariContextResource,
  ProfessorMariEntryPoint,
} from "@marinara-engine/shared";
import { fieldLabel } from "../../lib/mari-edit-diff";
import { mariFieldDraft } from "../../lib/mari-editor-fields";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { suggestMariAction, type MariFieldInput } from "../../lib/mari-field-suggestions";

interface MariContextChipProps {
  /** Where the chip lives; also the handoff entry point. */
  entryPoint: Extract<ProfessorMariEntryPoint, "character-editor" | "persona-editor" | "character-chat">;
  surface: MariFieldInput["surface"];
  /** The resource Mari is looking at (character being edited / chatted with). */
  resource?: ProfessorMariContextResource;
  /** Focused field id in the editor, if any. */
  field?: string;
  /** Live text of the focused field / chat draft — drives the label. */
  value: string;
  subject?: string;
  className?: string;
  /**
   * One button instead of two (a phone's editor header): it opens Mari with the field's suggestion when there is
   * one, else with an empty box.
   */
  single?: boolean;
}

/**
 * Context-aware Mari trigger. Runs the local (LLM-free) heuristic over `value`
 * to advertise the most useful action, and hands off to the floating assistant
 * with a typed context on click.
 */
export function MariContextChip({
  entryPoint,
  surface,
  resource,
  field,
  value,
  subject,
  className,
  single = false,
}: MariContextChipProps) {
  const { t } = useTranslation();
  const suggestion = useMemo(
    () => suggestMariAction({ surface, field, value, subject }),
    [surface, field, value, subject],
  );

  const genericLabel = t("mari.contextChip.generic", "Ask Professor Mari");
  const suggestionLabel = suggestion ? t(suggestion.labelKey, suggestion.label, suggestion.labelValues ?? {}) : null;

  // Two buttons: "Ask Professor Mari" always keeps its name and opens her with an empty box; the
  // suggestion for the field being edited ("Tighten this") sits beside it and fills her box with it.
  const open = (withSuggestion: boolean) => {
    // Her offer is about the text as it is typed now, which the saved card may not have yet.
    const draft = field ? mariFieldDraft(field, value, null, null) : null;
    const context: ProfessorMariAskContext = {
      source: entryPoint,
      capability: withSuggestion ? (suggestion?.capability ?? "explain") : "explain",
      query: withSuggestion ? suggestion?.draft : undefined,
      resource,
      ...(field ? { field: fieldLabel(field), fieldId: field } : {}),
      ...(draft ? { fieldDraft: { value: draft.value } } : {}),
    };
    requestProfessorMariOpen({
      destination: "omnibar",
      draft: withSuggestion ? suggestion?.draft : undefined,
      context,
    });
  };

  const chipClass =
    className ??
    "inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--muted)]/40 px-2.5 py-1 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]";

  if (single) {
    const label = suggestionLabel ? `${genericLabel}: ${suggestionLabel}` : genericLabel;
    return (
      <button
        type="button"
        onClick={() => open(Boolean(suggestionLabel))}
        className={chipClass}
        title={label}
        aria-label={label}
        data-mari-single=""
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </button>
    );
  }

  return (
    <>
      {/* The two read alike, so each says what it does on hover (panel 7 p1-13): an empty box, or her box with the
          field's request already written. */}
      <button
        type="button"
        onClick={() => open(false)}
        className={chipClass}
        title={t("mari.contextChip.genericTitle")}
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{genericLabel}</span>
      </button>
      {suggestionLabel && (
        <button
          type="button"
          onClick={() => open(true)}
          className={chipClass}
          data-mari-suggestion="true"
          title={t("mari.contextChip.suggestionTitle", { request: suggestion?.draft ?? suggestionLabel })}
        >
          <span className="truncate">{suggestionLabel}</span>
        </button>
      )}
    </>
  );
}
