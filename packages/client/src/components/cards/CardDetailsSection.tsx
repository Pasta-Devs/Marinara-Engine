import type { ReactNode } from "react";
import { Copy, Scissors } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { mariPatchFieldId, type CardLibrary, type CharacterData } from "@marinara-engine/shared";
import { copyToClipboard } from "../../lib/utils";
import { MariFieldReview } from "../characters/MariFieldReview";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { HelpTooltip } from "../ui/HelpTooltip";
import { MacroTextarea } from "../ui/MacroTextarea";
import { CardSummary } from "./CardSummary";
import { extensionsOf } from "./card-editor-fields";

/** The strings that name the library; the section is the same for both. */
const COPY = {
  character: {
    id: "ui.characters.metadatatab.characterId",
    idCopied: "ui.characters.metadatatab.characterIdCopied",
    idCopyFailed: "ui.characters.metadatatab.couldNotCopyTheCharacterId",
    copyId: "ui.characters.metadatatab.copyCharacterId",
    version: "ui.characters.metadatatab.version",
    versionHelp: "ui.characters.metadatatab.versionNumberForTrackingChangesToThisCharacterDefinition",
    creatorNotes: "ui.characters.metadatatab.creatorNotes",
    creatorNotesHelp: "ui.characters.metadatatab.privateNotesAboutThisCharacterTipsForUseKnown",
    creatorNotesPlaceholder: "ui.characters.metadatatab.notesAboutThisCharacterIntendedUseTipsForBest",
  },
  persona: {
    id: "ui.personas.personametadatatab.personaId",
    idCopied: "ui.personas.personametadatatab.personaIdCopied",
    idCopyFailed: "ui.personas.personametadatatab.couldNotCopyThePersonaId",
    copyId: "ui.personas.personametadatatab.copyPersonaId",
    version: "ui.personas.personametadatatab.version",
    versionHelp: "ui.personas.personametadatatab.versionNumberForTrackingChangesToThisPersonaDefinition",
    creatorNotes: "ui.personas.personametadatatab.creatorNotes",
    creatorNotesHelp: "ui.personas.personametadatatab.privateNotesAboutThisPersonaTipsForUseKnown",
    creatorNotesPlaceholder: "ui.personas.personametadatatab.notesAboutThisPersonaIntendedUseTipsForBest",
  },
} as const;

/** A field's Prof. Mari review, when the library's editor reviews it (persona ids are the flat names). */
function Reviewed({ id, children }: { id: string | null; children: ReactNode }) {
  return id ? <MariFieldReview field={id}>{children}</MariFieldReview> : <>{children}</>;
}

/**
 * The card's id, version, summary and creator notes, beside its version history, for either library. Characters add
 * "Split description". The history panel comes from the editor: each library stores versions in its own shape.
 */
export function CardDetailsSection({
  library,
  cardId,
  data,
  updateField,
  updateExtension,
  onSplitDescription,
  history,
}: {
  library: CardLibrary;
  cardId: string | null;
  data: CharacterData;
  updateField: <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => void;
  updateExtension: (key: string, value: unknown) => void;
  onSplitDescription?: () => void;
  history: ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  const copy = COPY[library];
  const versioningEnabled = extensionsOf(data).versioningEnabled !== false;
  // A persona without a stored version reads as 1.0, as the persona projection does.
  const version = data.character_version ?? (library === "persona" ? "1.0" : "");
  const versionField = mariPatchFieldId(library, "character_version");
  const notesField = mariPatchFieldId(library, "creator_notes");
  return (
    <div className="mari-editor-grid">
      <div className="mari-editor-stack">
        <div className="mari-editor-card">
          {cardId && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                {localizeUi(copy.id)}
              </span>
              <code className="min-w-0 flex-1 break-all rounded-lg bg-[var(--background)] px-2 py-1 text-[0.6875rem] text-[var(--foreground)]">
                {cardId}
              </code>
              <button
                type="button"
                onClick={async () => {
                  const copied = await copyToClipboard(cardId);
                  if (copied) toast.success(localizeUi(copy.idCopied));
                  else toast.error(localizeUi(copy.idCopyFailed));
                }}
                className="mari-editor-action inline-flex h-8 px-2 text-[0.6875rem]"
                title={localizeUi(copy.copyId)}
              >
                <Copy size="0.75rem" />
                {localizeUi("lorebook.editor.batch.copy")}
              </button>
            </div>
          )}

          <div className="space-y-1.5" data-mari-field={versionField ?? undefined}>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="mari-editor-label inline-flex items-center gap-1">
                {localizeUi(copy.version)} <HelpTooltip text={localizeUi(copy.versionHelp)} />
              </span>
              <SettingsSwitch
                checked={versioningEnabled}
                onChange={(enabled) => {
                  updateExtension("versioningEnabled", enabled);
                  if (enabled && !version.trim()) updateField("character_version", "1.0");
                }}
                label={localizeUi("ui.cardversionhistory.automaticVersioning")}
                labelPosition="end"
                title={localizeUi("ui.cardversionhistory.automaticVersioningDescription")}
                className="min-h-11 gap-2 rounded-md px-1 py-0"
                labelClassName="text-xs font-medium text-[var(--muted-foreground)]"
              />
            </div>
            <Reviewed id={versionField}>
              <input
                aria-label={localizeUi(copy.version)}
                value={version}
                onChange={(e) => updateField("character_version", e.target.value)}
                disabled={!versioningEnabled}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm outline-none focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20 disabled:cursor-not-allowed disabled:opacity-50"
                placeholder="1.0"
              />
            </Reviewed>
            {onSplitDescription && (
              <button
                type="button"
                onClick={onSplitDescription}
                disabled={!data.description?.trim()}
                title={localizeUi("ui.characters.metadatatab.splitDescriptionHelp")}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Scissors size="0.875rem" />
                {localizeUi("ui.characters.metadatatab.splitDescription")}
              </button>
            )}
          </div>
        </div>
        <CardSummary
          library={library}
          cardId={cardId}
          data={data}
          onChange={(value) => updateField("summary", value)}
        />
        <div className="mari-editor-card" data-mari-field={notesField ?? undefined}>
          <span className="mari-editor-label inline-flex items-center gap-1">
            {localizeUi(copy.creatorNotes)} <HelpTooltip text={localizeUi(copy.creatorNotesHelp)} />
          </span>
          <Reviewed id={notesField}>
            <MacroTextarea
              value={data.creator_notes ?? ""}
              onChange={(value) => updateField("creator_notes", value)}
              rows={4}
              title={localizeUi(copy.creatorNotes)}
              showMarkdownPreview
              selfCharacterId={library === "character" ? cardId : undefined}
              className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
              placeholder={localizeUi(copy.creatorNotesPlaceholder)}
            />
          </Reviewed>
        </div>
      </div>
      {history}
    </div>
  );
}
