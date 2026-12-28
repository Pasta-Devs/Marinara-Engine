import { useRef, useState } from "react";
import { noteMadeInIntroduction } from "../../lib/ai-introduction";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { createDecisionImportTracker } from "../../lib/decision-import-notice";
import { importedEverything, notifyImported, useCloseIfOpen, type ImportedRow } from "../../lib/import-notice";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { Download, FileJson, Image, CheckCircle, XCircle, BookOpen, Scissors, RefreshCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { characterKeys, fetchAllCharacterPages, fetchPersonaList } from "../../hooks/use-characters";
import { lorebookKeys } from "../../hooks/use-lorebooks";
import { regexKeys } from "../../hooks/use-regex-scripts";
import { api, formatFirstApiValidationIssue } from "../../lib/api-client";
import { formatZipReadError, isMarinaraPackageZip, readFilesFromZip } from "../../lib/read-zip-text";
import {
  inspectCharacterFiles,
  isOversizedMarinaraJson,
  MAX_CHARACTER_IMPORT_BATCH_FILES,
  type CharacterFileInspection,
  type EmbeddedLorebookImportPreview,
} from "../../lib/character-import";
import {
  CardUpdateChoices,
  defaultCardUpdateDecision,
  isCardUpdate,
  isCardUpdatePending,
  type CardUpdateDecision,
  type CardUpdateRow,
  type CreatorNotesUpdate,
} from "../characters/CardUpdateChoices";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { DescriptionSplitResult } from "@marinara-engine/shared";
import { HelpTooltip } from "../ui/HelpTooltip";
import { DescriptionSplitDialog } from "../characters/DescriptionSplitDialog";
import { requestMariDescriptionSplit } from "../../lib/description-split-mari";
import { Spinner } from "../ui/Spinner";
import { Checkbox } from "../ui/Checkbox";
import { pickFiles } from "../../lib/pick-files";
import { activateRowFromKey } from "../../lib/activate-row-from-key";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Which library imported cards land in (defaults to "character"). */
  library?: "character" | "persona";
}

type ImportResultRow = ImportedRow & {
  filename: string;
  characterId?: string;
  name?: string;
  descriptionSplit?: DescriptionSplitResult;
};

type TagImportMode = "all" | "none" | "existing";

/** Per-file choices for cards that look like newer releases of characters you have, keyed by file position. */
type CardUpdatePlan = {
  decisions: Record<string, CardUpdateDecision>;
  useCardPicture: boolean;
  creatorNotes: CreatorNotesUpdate;
};

const fileKey = (file: File, index: number) => `${index}:${file.name}`;

/** Recognizes Chara Card V2/V3 and Risu wrapped JSON cards so flat Persona JSON with arbitrary fields stays on `/characters/personas`. */
function isStructuredCharacterCardJson(json: Record<string, unknown>): boolean {
  if (
    (json.spec === "chara_card_v2" || json.spec === "chara_card_v3") &&
    json.data &&
    typeof json.data === "object" &&
    !Array.isArray(json.data)
  ) {
    return true;
  }
  if (
    (json.type === "character" || json.type === "risu") &&
    json.data &&
    typeof json.data === "object" &&
    !Array.isArray(json.data)
  ) {
    return true;
  }
  return false;
}

function readCardTags(entry: Record<string, unknown>): string[] {
  if (Array.isArray(entry.tags)) {
    return entry.tags.filter((tag): tag is string => typeof tag === "string");
  }
  const rawData = entry.data;
  if (rawData && typeof rawData === "object" && !Array.isArray(rawData)) {
    const tags = (rawData as Record<string, unknown>).tags;
    if (Array.isArray(tags)) return tags.filter((tag): tag is string => typeof tag === "string");
  } else if (typeof rawData === "string") {
    try {
      const parsed = JSON.parse(rawData) as Record<string, unknown>;
      if (Array.isArray(parsed?.tags)) return parsed.tags.filter((tag): tag is string => typeof tag === "string");
    } catch {
      // Ignore malformed cached payloads.
    }
  }
  return [];
}

const TAG_IMPORT_OPTIONS: Array<{ value: TagImportMode; label: string; description: string }> = [
  {
    value: "all",
    label: "ui.modals.importcharactermodal.tagsAll",
    description: "ui.modals.importcharactermodal.tagsAllHint",
  },
  {
    value: "none",
    label: "ui.modals.importcharactermodal.tagsNone",
    description: "ui.modals.importcharactermodal.tagsNoneHint",
  },
  {
    value: "existing",
    label: "ui.modals.importcharactermodal.tagsExisting",
    description: "ui.modals.importcharactermodal.tagsExistingHint",
  },
];

type RegexScriptScope = "character" | "global";

const REGEX_SCOPE_OPTIONS: Array<{ value: RegexScriptScope; label: string; description: string }> = [
  {
    value: "character",
    label: "ui.modals.importcharactermodal.scopeCharacter",
    description: "ui.modals.importcharactermodal.scopeCharacterHint",
  },
  {
    value: "global",
    label: "ui.modals.importcharactermodal.scopeGlobal",
    description: "ui.modals.importcharactermodal.scopeGlobalHint",
  },
];

export function ImportCharacterModal({ open, onClose, library = "character" }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const isPersona = library === "persona";
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const [results, setResults] = useState<ImportResultRow[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const inFlightRef = useRef(false);
  const closeIfOpen = useCloseIfOpen(open, onClose);
  const [pendingLorebookChoice, setPendingLorebookChoice] = useState<{
    files: File[];
    previews: EmbeddedLorebookImportPreview[];
    updatePlan?: CardUpdatePlan;
    inspections?: CharacterFileInspection[];
  } | null>(null);
  const [pendingUpdateChoice, setPendingUpdateChoice] = useState<{
    files: File[];
    rows: CardUpdateRow[];
    inspections: CharacterFileInspection[];
  } | null>(null);
  const [updateDecisions, setUpdateDecisions] = useState<Record<string, CardUpdateDecision>>({});
  const [useCardPicture, setUseCardPicture] = useState(true);
  const [creatorNotes, setCreatorNotes] = useState<CreatorNotesUpdate>("merge");
  const [tagImportMode, setTagImportMode] = useState<TagImportMode>("all");
  const [regexScriptScope, setRegexScriptScope] = useState<RegexScriptScope>("character");
  const [splitDescription, setSplitDescription] = useState(false);
  // The row whose split summary is shown; kept after closing so the dialog does not empty while it fades.
  const [splitSummary, setSplitSummary] = useState<ImportResultRow | null>(null);
  const [splitSummaryOpen, setSplitSummaryOpen] = useState(false);
  const qc = useQueryClient();

  const showSplitSummary = (row: ImportResultRow) => {
    setSplitSummary(row);
    setSplitSummaryOpen(true);
  };

  const isZipFile = async (file: File): Promise<boolean> => {
    if (file.size < 4) return false;
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    return head[0] === 0x50 && head[1] === 0x4b;
  };

  const handleFiles = async (
    files: File[],
    importEmbeddedLorebook?: boolean,
    updatePlan?: CardUpdatePlan,
    knownInspections?: CharacterFileInspection[],
  ) => {
    if (inFlightRef.current || files.length === 0) return;
    inFlightRef.current = true;
    setStatus("loading");
    setResults([]);
    setPendingLorebookChoice(null);
    setPendingUpdateChoice(null);

    try {
      const decisionImports = createDecisionImportTracker();
      const stCharacterFiles: File[] = [];
      const marinaraPayloads: Array<{ file: File; payload: Record<string, unknown> }> = [];
      const marinaraPackages: File[] = [];
      const compatiblePersonaPayloads: Array<{ file: File; payload: Record<string, unknown> }> = [];
      const zipErrors: ImportResultRow[] = [];

      // Unpack batch-exported .zip archives into their constituent card files while keeping single .marinara / .charx
      // packages intact.
      const expandedFiles: File[] = [];
      for (const file of files) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith(".zip") && !(await isMarinaraPackageZip(file))) {
          try {
            const unpacked = await readFilesFromZip(file, [".json", ".png", ".charx", ".marinara"]);
            if (unpacked.length === 0) {
              zipErrors.push({
                filename: file.name,
                success: false,
                message: localizeUi("ui.modals.import.zipNoMatchingFiles"),
              });
            } else {
              expandedFiles.push(...unpacked);
            }
          } catch (error) {
            zipErrors.push({
              filename: file.name,
              success: false,
              message: formatZipReadError(error, localizeUi),
            });
          }
          continue;
        }
        expandedFiles.push(file);
      }

      for (const file of expandedFiles) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith(".png") || lower.endsWith(".charx")) {
          stCharacterFiles.push(file);
          continue;
        }

        // Marinara native packages are .marinara zip files (data.json + avatar
        // binary). Detect via the zip signature so a renamed file still works.
        // A native .marinara.json too large for a JSON request is uploaded the same way.
        if ((await isZipFile(file)) || (await isOversizedMarinaraJson(file))) {
          marinaraPackages.push(file);
          continue;
        }

        let json: Record<string, unknown>;
        try {
          const text = await file.text();
          json = JSON.parse(text) as Record<string, unknown>;
        } catch (error) {
          zipErrors.push({
            filename: file.name,
            success: false,
            message: error instanceof Error ? error.message : localizeUi("ui.modals.importcharactermodal.parseFailed"),
          });
          continue;
        }
        decisionImports.note(file.name, json);
        const isMarinaraEnvelope =
          json.version === 1 && typeof json.type === "string" && (json.type as string).startsWith("marinara_");

        if (isMarinaraEnvelope) {
          marinaraPayloads.push({ file, payload: json });
        } else if (isPersona && !isStructuredCharacterCardJson(json)) {
          compatiblePersonaPayloads.push({ file, payload: json });
        } else {
          stCharacterFiles.push(file);
        }
      }

      // Card files are inspected once: cards you may already have (newer releases) are asked about first, then
      // embedded lorebooks. The files keep their positions, so a choice stays with its file.
      const stKeys = new Map(
        stCharacterFiles.map((file) => [file, fileKey(file, expandedFiles.indexOf(file))] as const),
      );
      let inspections = knownInspections;
      if (stCharacterFiles.length > 0 && (updatePlan === undefined || importEmbeddedLorebook === undefined)) {
        inspections ??= await inspectCharacterFiles(stCharacterFiles, library);
      }
      if (inspections && updatePlan === undefined) {
        const rows: CardUpdateRow[] = stCharacterFiles.flatMap((file, index) => {
          const inspection = inspections![index];
          if (!inspection?.success || !inspection.matches?.length) return [];
          return [
            {
              key: stKeys.get(file)!,
              name: inspection.name ?? file.name,
              version: inspection.version,
              matches: inspection.matches,
            },
          ];
        });
        if (rows.length > 0) {
          setUpdateDecisions(Object.fromEntries(rows.map((row) => [row.key, defaultCardUpdateDecision(row.matches)])));
          setUseCardPicture(true);
          setCreatorNotes("merge");
          setPendingUpdateChoice({ files, rows, inspections });
          setStatus("idle");
          return;
        }
      }
      const decisionFor = (file: File) => updatePlan?.decisions[stKeys.get(file) ?? ""];
      if (inspections && importEmbeddedLorebook === undefined) {
        const previews = stCharacterFiles.flatMap((file, index) => {
          const inspection = inspections![index];
          return inspection?.success && inspection.hasEmbeddedLorebook && decisionFor(file) !== "skip"
            ? [{ ...inspection, filename: file.name }]
            : [];
        });
        if (previews.length > 0) {
          setPendingLorebookChoice({
            files,
            previews,
            updatePlan: updatePlan ?? { decisions: {}, useCardPicture: true, creatorNotes: "merge" },
            inspections,
          });
          setStatus("idle");
          return;
        }
      }
      const skippedFiles = stCharacterFiles.filter((file) => decisionFor(file) === "skip");
      const filesToImport = stCharacterFiles.filter((file) => decisionFor(file) !== "skip");
      // `index` is the file's place in the upload, so two files with the same name keep their own choice.
      const updateTargets = filesToImport.flatMap((file, index) => {
        const decision = decisionFor(file);
        return isCardUpdate(decision)
          ? [
              {
                index,
                name: file.name,
                characterId: decision,
                useCardPicture: updatePlan?.useCardPicture !== false,
                creatorNotes: updatePlan?.creatorNotes ?? "merge",
              },
            ]
          : [];
      });

      const nextResults: ImportResultRow[] = [
        ...zipErrors,
        ...skippedFiles.map((file) => ({
          filename: file.name,
          success: true,
          partial: true,
          message: localizeUi("ui.cardUpdate.skipped"),
        })),
      ];
      let importedLorebook = false;

      if (filesToImport.length > 0) {
        for (let offset = 0; offset < filesToImport.length; offset += MAX_CHARACTER_IMPORT_BATCH_FILES) {
          const chunk = filesToImport.slice(offset, offset + MAX_CHARACTER_IMPORT_BATCH_FILES);
          const chunkUpdateTargets = updateTargets
            .filter((target) => target.index >= offset && target.index < offset + chunk.length)
            .map((target) => ({ ...target, index: target.index - offset }));

          const form = new FormData();
          for (const file of chunk) {
            form.append("files", file);
          }
          if (chunkUpdateTargets.length > 0) form.append("updateTargets", JSON.stringify(chunkUpdateTargets));
          form.append(
            "fileTimestamps",
            JSON.stringify(
              chunk.map((file) => ({
                name: file.name,
                lastModified: file.lastModified,
              })),
            ),
          );
          form.append("importEmbeddedLorebook", String(importEmbeddedLorebook ?? true));
          form.append("tagImportMode", tagImportMode);
          form.append("regexScriptScope", regexScriptScope);
          form.append("splitDescription", String(splitDescription));
          form.append("library", library);

          try {
            const batchResult = await api.upload<{
              success: boolean;
              results: Array<{
                filename: string;
                success: boolean;
                characterId?: string;
                name?: string;
                error?: string;
                updated?: boolean;
                lorebookError?: string;
                lorebook?: { lorebookId?: string };
                embeddedLorebook?: { hasEmbeddedLorebook?: boolean; skipped?: boolean; entries?: number };
                usesDecisions?: boolean;
                descriptionSplit?: DescriptionSplitResult;
              }>;
            }>(`/import/st-character/batch?library=${library}`, form);

            for (const result of batchResult.results) {
              decisionImports.mark(result.filename, result.usesDecisions);
              if (result.lorebook?.lorebookId) importedLorebook = true;
              nextResults.push({
                filename: result.filename,
                success: result.success,
                message: result.success
                  ? result.updated
                    ? localizeUi(
                        result.lorebookError ? "ui.cardUpdate.updatedLorebookFailed" : "ui.cardUpdate.updatedName",
                        { name: result.name ?? result.filename, error: result.lorebookError },
                      )
                    : localizeUi(
                        result.embeddedLorebook?.skipped
                          ? "ui.modals.importcharactermodal.importedNameWithoutLorebook"
                          : result.lorebook?.lorebookId
                            ? "ui.modals.importcharactermodal.importedNameWithLorebook"
                            : "ui.modals.importcharactermodal.importedName",
                        { name: result.name ?? result.filename },
                      )
                  : (result.error ?? localizeUi("ui.modals.importcharactermodal.importFailed")),
                characterId: result.characterId,
                name: result.name,
                descriptionSplit: result.success ? result.descriptionSplit : undefined,
                // A lorebook that failed, or a split description to look over.
                partial: Boolean(result.lorebookError || result.descriptionSplit),
              });
            }
          } catch (error) {
            const message =
              error instanceof Error ? error.message : localizeUi("ui.modals.importcharactermodal.importFailed");
            for (const file of chunk) {
              nextResults.push({
                filename: file.name,
                success: false,
                message,
              });
            }
          }
        }
      }

      for (const item of marinaraPayloads) {
        try {
          const result = await api.post<{
            success: boolean;
            type?: string;
            id?: string;
            name?: string;
            error?: string;
          }>("/import/marinara", {
            ...item.payload,
            timestampOverrides: {
              createdAt: item.file.lastModified,
              updatedAt: item.file.lastModified,
            },
          });

          nextResults.push({
            filename: item.file.name,
            success: result.success,
            message: result.success
              ? localizeUi("ui.modals.importcharactermodal.importedName", { name: result.name ?? item.file.name })
              : (result.error ?? localizeUi("ui.modals.importcharactermodal.importFailed")),
            characterId: result.type === "marinara_character" ? result.id : undefined,
          });
        } catch (error) {
          nextResults.push({
            filename: item.file.name,
            success: false,
            message: error instanceof Error ? error.message : localizeUi("ui.modals.importcharactermodal.importFailed"),
          });
        }
      }

      for (const file of marinaraPackages) {
        try {
          const form = new FormData();
          form.append("file", file, file.name);
          form.append(
            "timestampOverrides",
            JSON.stringify({ createdAt: file.lastModified, updatedAt: file.lastModified }),
          );
          const result = await api.upload<{
            success: boolean;
            type?: string;
            id?: string;
            name?: string;
            error?: string;
            usesDecisions?: boolean;
          }>("/import/marinara-package", form);
          decisionImports.mark(file.name, result.usesDecisions);
          nextResults.push({
            filename: file.name,
            success: result.success,
            message: result.success
              ? localizeUi("ui.modals.importcharactermodal.importedName", { name: result.name ?? file.name })
              : (result.error ?? localizeUi("ui.modals.importcharactermodal.importFailed")),
            characterId: result.type === "marinara_character" ? result.id : undefined,
          });
        } catch (error) {
          nextResults.push({
            filename: file.name,
            success: false,
            message: error instanceof Error ? error.message : localizeUi("ui.modals.importcharactermodal.importFailed"),
          });
        }
      }

      let existingPersonaTagKeys: Set<string> | undefined;
      if (compatiblePersonaPayloads.length > 0 && tagImportMode === "existing") {
        const cachedChars = qc.getQueryData<Array<Record<string, unknown>>>(characterKeys.list());
        const cachedPersonas = qc.getQueryData<Array<Record<string, unknown>>>(characterKeys.personas);
        const [charList, personaList] = await Promise.all([
          Array.isArray(cachedChars) ? cachedChars : fetchAllCharacterPages().catch(() => []),
          Array.isArray(cachedPersonas)
            ? cachedPersonas
            : (fetchPersonaList().catch(() => []) as Promise<Array<Record<string, unknown>>>),
        ]);
        existingPersonaTagKeys = new Set(
          [...charList, ...personaList]
            .flatMap((entry) => readCardTags(entry))
            .map((tag) => tag.trim().toLowerCase())
            .filter(Boolean),
        );
      }

      for (const item of compatiblePersonaPayloads) {
        try {
          let filteredTags: string[] | undefined;
          if (tagImportMode === "none") {
            filteredTags = [];
          } else if (tagImportMode === "existing" && Array.isArray(item.payload.tags)) {
            filteredTags = item.payload.tags.filter(
              (tag): tag is string =>
                typeof tag === "string" && !!existingPersonaTagKeys?.has(tag.trim().toLowerCase()),
            );
          }
          const persona = await api.post<{ id: string; name: string }>("/characters/personas", {
            ...item.payload,
            ...(filteredTags !== undefined ? { tags: filteredTags } : {}),
            createdAt: item.file.lastModified,
            updatedAt: item.file.lastModified,
          });
          nextResults.push({
            filename: item.file.name,
            success: true,
            message: localizeUi("ui.modals.importcharactermodal.importedName", { name: persona.name }),
          });
        } catch (error) {
          nextResults.push({
            filename: item.file.name,
            success: false,
            message: formatFirstApiValidationIssue(error, localizeUi("ui.modals.importcharactermodal.importFailed")),
          });
        }
      }

      // On a phone, a card file is the introduction's way to a character somebody else made.
      if (RUNS_ON_PHONE && !isPersona) {
        noteMadeInIntroduction("character", nextResults.find((row) => row.success && row.characterId)?.characterId);
      }
      decisionImports.notify(nextResults, localizeUi);
      if (importedEverything(nextResults)) {
        reset();
        closeIfOpen();
        notifyImported(nextResults, localizeUi);
      } else {
        setResults(nextResults);
        setStatus("done");
      }
      // A single split card gets the same summary dialog as the editor's split button; a batch keeps
      // the per-row summary buttons instead of a queue of dialogs.
      const splitRows = nextResults.filter((result) => result.descriptionSplit);
      if (splitRows.length === 1) showSplitSummary(splitRows[0]!);

      if (nextResults.some((result) => result.success)) {
        // An update changes an existing character's card, versions and lorebook link, not only the list.
        qc.invalidateQueries({ queryKey: updateTargets.length > 0 ? characterKeys.all : characterKeys.list() });
        qc.invalidateQueries({ queryKey: characterKeys.personas });
        // A card can bring regex scripts: the Regex list, the character's Advanced card and Chat settings read them.
        qc.invalidateQueries({ queryKey: regexKeys.all });
      }
      if (importedLorebook) {
        qc.invalidateQueries({ queryKey: lorebookKeys.all });
      }
    } catch (err) {
      setResults([
        {
          filename:
            files.length === 1
              ? files[0]!.name
              : localizeUi("ui.modals.importcharactermodal.fileCount", { count: files.length }),
          success: false,
          message: err instanceof Error ? err.message : localizeUi("ui.modals.importcharactermodal.parseFailed"),
        },
      ]);
      setStatus("done");
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleFiles(Array.from(e.dataTransfer.files));
  };

  const openFilePicker = () =>
    pickFiles({
      accept: ".json,.png,.marinara,.charx,.zip",
      multiple: true,
      onSelect: (files) => handleFiles(Array.from(files)),
    });

  const describeSplit = (split: DescriptionSplitResult) => {
    if (split.status === "skipped") {
      return localizeUi("ui.modals.importcharactermodal.descriptionNotSplit", { reason: split.reason });
    }
    if (split.status === "unchanged") return localizeUi("ui.modals.importcharactermodal.descriptionNothingToSplit");
    const fields = split.changed
      .filter((field) => field !== "description")
      .map((field) => localizeUi(`ui.characters.descriptionsplitdialog.field.${field}`))
      .join(", ");
    return localizeUi("ui.modals.importcharactermodal.descriptionSplitInto", { fields });
  };

  // Professor Mari works over the app, so the import window closes first.
  const askMari = (id: string, name: string) => {
    reset();
    onClose();
    requestMariDescriptionSplit({ id, name }, localizeUi("ui.characters.descriptionsplitdialog.mariDraft", { name }));
  };

  const reset = () => {
    setStatus("idle");
    setResults([]);
    setSplitSummary(null);
    setSplitSummaryOpen(false);
    setPendingLorebookChoice(null);
    setPendingUpdateChoice(null);
    setUpdateDecisions({});
    setUseCardPicture(true);
    setCreatorNotes("merge");
    setTagImportMode("all");
    setRegexScriptScope("character");
    setSplitDescription(false);
  };

  const handleClose = () => {
    if (inFlightRef.current) return;
    reset();
    onClose();
  };

  return (
    <Modal
      closeButtonClassName="max-sm:hidden"
      open={open}
      onClose={handleClose}
      closeDisabled={status === "loading"}
      title={localizeUi(
        isPersona ? "ui.modals.importpersonamodal.importPersona" : "ui.modals.importcharactermodal.importCharacter",
      )}
      footer={
        <button onClick={handleClose} disabled={status === "loading"} className={SHEET_BUTTON_SECONDARY}>
          {localizeUi("capabilities.actions.close")}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        {pendingUpdateChoice && (
          <div
            className="rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/10 p-4"
            data-import-card-update
            data-tour={isPersona ? undefined : "import-question"}
          >
            <div className="flex items-start gap-3">
              <RefreshCw className="mt-0.5 shrink-0 text-[var(--primary)]" size="1.125rem" />
              <div className="min-w-0 flex-1">
                <p className="mb-2 text-sm font-semibold text-[var(--foreground)]">
                  {localizeUi("ui.cardUpdate.title")}
                </p>
                <CardUpdateChoices
                  rows={pendingUpdateChoice.rows}
                  decisions={updateDecisions}
                  onDecisionChange={(key, decision) =>
                    setUpdateDecisions((current) => ({ ...current, [key]: decision }))
                  }
                  useCardPicture={useCardPicture}
                  onUseCardPictureChange={setUseCardPicture}
                  creatorNotes={creatorNotes}
                  onCreatorNotesChange={setCreatorNotes}
                />
                <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button type="button" onClick={() => setPendingUpdateChoice(null)} className={SHEET_BUTTON_SECONDARY}>
                    {localizeUi("ui.cardUpdate.cancel")}
                  </button>
                  <button
                    type="button"
                    disabled={pendingUpdateChoice.rows.some((row) =>
                      isCardUpdatePending(updateDecisions[row.key] ?? defaultCardUpdateDecision(row.matches)),
                    )}
                    data-card-update-continue
                    onClick={() =>
                      void handleFiles(
                        pendingUpdateChoice.files,
                        undefined,
                        {
                          decisions: updateDecisions,
                          useCardPicture,
                          creatorNotes,
                        },
                        pendingUpdateChoice.inspections,
                      )
                    }
                    className={SHEET_BUTTON_PRIMARY}
                  >
                    {localizeUi("ui.cardUpdate.continue")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {pendingLorebookChoice && (
          <div
            className="rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/10 p-4"
            data-tour={isPersona ? undefined : "import-question"}
          >
            <div className="flex items-start gap-3">
              <BookOpen className="mt-0.5 shrink-0 text-[var(--primary)]" size="1.125rem" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--foreground)]">
                  {localizeUi("ui.modals.importcharactermodal.embeddedLorebookFound")}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted-foreground)]">
                  {localizeUi("ui.modals.importcharactermodal.importTheEmbeddedLorebookAsAStandaloneMarinaraLorebook")}
                </p>
                <div className="mt-3 max-h-32 overflow-y-auto rounded-lg border border-[var(--border)]/70 bg-[var(--background)]/40">
                  {pendingLorebookChoice.previews.map((preview) => (
                    <div
                      key={`${preview.filename}-${preview.name ?? ""}`}
                      className="flex items-center justify-between gap-3 border-b border-[var(--border)]/60 px-3 py-2 text-xs last:border-b-0"
                    >
                      <span className="min-w-0 truncate font-medium">{preview.name ?? preview.filename}</span>
                      <span className="shrink-0 text-[var(--muted-foreground)]">
                        {preview.embeddedLorebookEntries}{" "}
                        {preview.embeddedLorebookEntries === 1
                          ? localizeUi("ui.lorebooks.lorebookeditor.entry")
                          : localizeUi("ui.lorebooks.lorebookeditor.entries_c2e311d")}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      void handleFiles(
                        pendingLorebookChoice.files,
                        false,
                        pendingLorebookChoice.updatePlan,
                        pendingLorebookChoice.inspections,
                      )
                    }
                    className={SHEET_BUTTON_SECONDARY}
                  >
                    {localizeUi("ui.modals.importcharactermodal.noImport")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleFiles(
                        pendingLorebookChoice.files,
                        true,
                        pendingLorebookChoice.updatePlan,
                        pendingLorebookChoice.inspections,
                      )
                    }
                    className={SHEET_BUTTON_PRIMARY}
                  >
                    {localizeUi("ui.modals.importcharactermodal.importLorebook")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[var(--foreground)]">
                {localizeUi("ui.modals.importcharactermodal.importedCardTags")}
              </p>
              <p className="mt-0.5 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                {localizeUi("ui.modals.importcharactermodal.chooseHowSourceSiteTagsAreAppliedToCharacter")}
              </p>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {TAG_IMPORT_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`cursor-pointer rounded-lg border px-3 py-2 transition-colors ${
                  tagImportMode === option.value
                    ? "border-[var(--primary)] bg-[var(--primary)]/10"
                    : "border-[var(--border)] bg-[var(--background)]/40 hover:border-[var(--muted-foreground)]"
                }`}
              >
                <input
                  type="radio"
                  name="tagImportMode"
                  value={option.value}
                  checked={tagImportMode === option.value}
                  onChange={() => setTagImportMode(option.value)}
                  className="sr-only"
                />
                <span className="block text-xs font-medium text-[var(--foreground)]">{localizeUi(option.label)}</span>
                <span className="mt-1 block text-[0.625rem] max-sm:text-[13px] leading-snug text-[var(--muted-foreground)]">
                  {localizeUi(option.description)}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
          <div className="mb-2">
            <p className="text-xs font-semibold text-[var(--foreground)]">
              {localizeUi("ui.modals.importcharactermodal.importedRegexScripts")}
            </p>
            <p className="mt-0.5 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
              {localizeUi("ui.modals.importcharactermodal.keepABotSEmbeddedFindReplaceScriptsScoped")}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {REGEX_SCOPE_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`cursor-pointer rounded-lg border px-3 py-2 transition-colors ${
                  regexScriptScope === option.value
                    ? "border-[var(--primary)] bg-[var(--primary)]/10"
                    : "border-[var(--border)] bg-[var(--background)]/40 hover:border-[var(--muted-foreground)]"
                }`}
              >
                <input
                  type="radio"
                  name="regexScriptScope"
                  value={option.value}
                  checked={regexScriptScope === option.value}
                  onChange={() => setRegexScriptScope(option.value)}
                  className="sr-only"
                />
                <span className="block text-xs font-medium text-[var(--foreground)]">{localizeUi(option.label)}</span>
                <span className="mt-1 block text-[0.625rem] max-sm:text-[13px] leading-snug text-[var(--muted-foreground)]">
                  {localizeUi(option.description)}
                </span>
              </label>
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
          <Checkbox
            checked={splitDescription}
            onChange={(e) => setSplitDescription(e.target.checked)}
            className="h-4 w-4 shrink-0 accent-[var(--primary)]"
          />
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--foreground)]">
            {localizeUi("ui.modals.importcharactermodal.splitDescriptionIntoFields")}
            <HelpTooltip
              buttonClassName="relative max-sm:after:absolute max-sm:after:-inset-4 max-sm:after:content-['']"
              text={localizeUi("ui.modals.importcharactermodal.moveLabelledPersonalityAppearanceBackstory")}
              ariaLabel={localizeUi("ui.modals.importcharactermodal.aboutSplitDescription")}
              wide
            />
          </span>
        </label>

        {/* Drop zone */}
        <div
          onDrop={handleDrop}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          role="button"
          tabIndex={0}
          onClick={openFilePicker}
          onKeyDown={(event) => activateRowFromKey(event, openFilePicker)}
          data-tour={isPersona ? undefined : "character-files"}
          className={`flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed p-8 transition-all ${
            dragOver
              ? "border-[var(--primary)] bg-[var(--primary)]/10"
              : "border-[var(--border)] hover:border-[var(--muted-foreground)] hover:bg-[var(--secondary)]/50"
          }`}
        >
          <Download
            size="2rem"
            className={`transition-colors ${dragOver ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"}`}
          />
          <div className="text-center">
            <p className="text-sm font-medium">
              {localizeUi("ui.modals.importcharactermodal.dropOneOrMoreFilesHereOrClickTo")}
            </p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {localizeUi("ui.modals.importcharactermodal.supportsJsonPngCharacterCardsCharxAndMarinaraExports")}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.importcharactermodal.json")}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <Image size="0.75rem" /> {localizeUi("ui.modals.importcharactermodal.png")}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.importcharactermodal.charx")}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.importcharactermodal.marinara")}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.import.zip")}
            </span>
          </div>
        </div>

        {status === "loading" && (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--secondary)] p-3 text-xs">
            <Spinner size="sm" className="text-[var(--primary)]" />
            {localizeUi("ui.modals.importcharactermodal.importingFiles")}
          </div>
        )}
        {status === "done" && results.length > 0 && (
          <div className="flex flex-col gap-2">
            <div
              className={`flex items-center gap-2 rounded-lg p-3 text-xs ${
                results.some((result) => result.success)
                  ? "bg-emerald-500/10 text-emerald-400"
                  : "bg-[var(--destructive)]/10 text-[var(--destructive)]"
              }`}
            >
              {results.some((result) => result.success) ? <CheckCircle size="0.875rem" /> : <XCircle size="0.875rem" />}
              {results.filter((result) => result.success).length}{" "}
              {localizeUi("ui.modals.importcharactermodal.succeeded")}{" "}
              {results.filter((result) => !result.success).length} {localizeUi("ui.modals.importcharactermodal.failed")}
              {results.some((result) => result.descriptionSplit) && (
                <span className="text-[var(--muted-foreground)]">
                  ·{" "}
                  {localizeUi("ui.modals.importcharactermodal.descriptionSplitCounts", {
                    split: results.filter((result) => result.descriptionSplit?.status === "changed").length,
                    left: results.filter(
                      (result) => result.descriptionSplit && result.descriptionSplit.status !== "changed",
                    ).length,
                  })}
                </span>
              )}
            </div>

            <div className="max-h-52 overflow-y-auto rounded-lg border border-[var(--border)]">
              {results.map((result) => (
                <div
                  key={`${result.filename}-${result.message}`}
                  className="flex items-start gap-2 border-b border-[var(--border)] px-3 py-2 text-xs last:border-b-0"
                >
                  {result.success ? (
                    <CheckCircle size="0.8125rem" className="mt-0.5 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle size="0.8125rem" className="mt-0.5 shrink-0 text-[var(--destructive)]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{result.filename}</div>
                    <div className="text-[var(--muted-foreground)]">{result.message}</div>
                    {result.descriptionSplit && (
                      <div className="mt-1 flex items-center gap-1.5 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                        <Scissors size="0.6875rem" className="shrink-0" />
                        <span className="min-w-0 flex-1">{describeSplit(result.descriptionSplit)}</span>
                        <button
                          type="button"
                          onClick={() => showSplitSummary(result)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-[var(--primary)] transition-colors hover:bg-[var(--accent)]"
                        >
                          {localizeUi("ui.modals.importcharactermodal.splitSummary")}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <DescriptionSplitDialog
        open={splitSummaryOpen}
        result={splitSummary?.descriptionSplit ?? null}
        applied
        hasUnsavedChanges={false}
        onAskMari={
          splitSummary?.characterId
            ? () => askMari(splitSummary.characterId!, splitSummary.name ?? splitSummary.filename)
            : undefined
        }
        onClose={() => setSplitSummaryOpen(false)}
      />
    </Modal>
  );
}
