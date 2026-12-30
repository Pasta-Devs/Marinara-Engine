import { useTranslation as useUiTranslation } from "react-i18next";
import type { CardLibrary, CharacterData } from "@marinara-engine/shared";
import { useCardFieldGeneration } from "../../hooks/use-card-field-generation";
import { CardFieldWand } from "../characters/CardFieldWand";
import { MariFieldReview } from "../characters/MariFieldReview";
import { EditorSectionAnchor } from "../ui/EditorSectionJumps";
import { HelpTooltip } from "../ui/HelpTooltip";
import { MacroTextarea } from "../ui/MacroTextarea";
import { cardFieldDraft } from "./card-editor-fields";

/** A card's Summary: library text for people, so it has no token count and no alternatives. */
export function CardSummary({
  library,
  cardId,
  data,
  onChange,
}: {
  library: CardLibrary;
  cardId: string | null;
  data: CharacterData;
  onChange: (value: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const draft = cardFieldDraft(data);
  const generation = useCardFieldGeneration<"summary">(library, cardId, draft, (_, text) => onChange(text));
  const label = generation.labels.summary;
  return (
    <EditorSectionAnchor id={`${library}-card-summary`}>
      <div className="mari-editor-card" data-mari-field="summary">
        <div className="flex items-center justify-between gap-2">
          <span className="mari-editor-label inline-flex items-center gap-1">
            {label}{" "}
            <HelpTooltip
              text={localizeUi(
                library === "character" ? "ui.cards.summary.characterHelp" : "ui.cards.summary.personaHelp",
              )}
            />
          </span>
          <CardFieldWand
            label={label}
            onGenerate={() => void generation.generate("summary")}
            disabled={!cardId || generation.isPending}
            loading={generation.isPending}
            tooltip={localizeUi("ui.cards.summary.generateTooltip")}
          />
        </div>
        <MariFieldReview field="summary">
          <MacroTextarea
            value={draft.summary}
            onChange={onChange}
            rows={4}
            title={label}
            ariaLabel={label}
            placeholder={localizeUi("ui.characters.summary.placeholder")}
            showMarkdownPreview
            selfCharacterId={library === "character" ? cardId : undefined}
            className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm leading-relaxed outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
          />
        </MariFieldReview>
      </div>
    </EditorSectionAnchor>
  );
}
