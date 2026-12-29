// ──────────────────────────────────────────────
// Modal: Import Character (JSON / PNG)
// ──────────────────────────────────────────────
import { useEffect, useState, useRef } from "react";
import { toast } from "sonner";
import { pickFiles } from "../../lib/pick-files";
import { noteMadeInIntroduction } from "../../lib/ai-introduction";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { createDecisionImportTracker } from "../../lib/decision-import-notice";
import { Modal } from "../ui/Modal";
import { ImportRounds } from "../../lib/import-rounds";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import {
  Download,
  FileJson,
  Image,
  CheckCircle,
  XCircle,
  BookOpen,
  Scissors,
  RefreshCw,
  MinusCircle,
  MessageCircle,
  ArrowRight,
} from "lucide-react";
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
import { withImportTags } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useOverhaulLook } from "../../stores/overhaul.store";
import { cn } from "../../lib/utils";
import type { DescriptionSplitResult } from "@marinara-engine/shared";
import { HelpTooltip } from "../ui/HelpTooltip";
import { DescriptionSplitDialog } from "../characters/DescriptionSplitDialog";
import { requestMariDescriptionSplit } from "../../lib/description-split-mari";
import {
  appendImportTags,
  ImportTagChecks,
  importTagsBody,
  useImportTagChoice,
  type ImportTagChoice,
} from "./ImportTagChecks";
import { Spinner } from "../ui/Spinner";
import { Checkbox } from "../ui/Checkbox";
import { ImportOptionPicker } from "./ImportOptionPicker";
import { parseCardLink } from "../../lib/card-link";
import { useUIStore } from "../../stores/ui.store";
import {
  describeCharacterImport,
  type LorebookImportNote,
  type STCharacterImportResult,
} from "../../lib/st-import-report";
import { activateRowFromKey } from "../../lib/activate-row-from-key";

interface Props {
  open: boolean;
  onClose: () => void;
  /** The opener's Tag imported / Tag source choice (Settings › Data); both on when left out. */
  importTags?: ImportTagChoice;
  /** Which library imported cards land in (defaults to "character"). */
  library?: "character" | "persona";
}

type ImportResultRow = {
  filename: string;
  success: boolean;
  message: string;
  characterId?: string;
  name?: string;
  descriptionSplit?: DescriptionSplitResult;
  /** What the import brought along beyond the card (regex, Character's Note, World Info lorebook). */
  details?: string[];
  /** Not imported by choice ("Skip", or the question was cancelled): counted apart from successes. */
  skipped?: boolean;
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

const TAG_IMPORT_OPTIONS: Array<{ value: TagImportMode; label: string; short: string; description: string }> = [
  {
    value: "all",
    label: "ui.modals.importcharactermodal.tagsAll",
    short: "ui.modals.importcharactermodal.ovTagsAll",
    description: "ui.modals.importcharactermodal.tagsAllHint",
  },
  {
    value: "none",
    label: "ui.modals.importcharactermodal.tagsNone",
    short: "ui.modals.importcharactermodal.ovTagsNone",
    description: "ui.modals.importcharactermodal.tagsNoneHint",
  },
  {
    value: "existing",
    label: "ui.modals.importcharactermodal.tagsExisting",
    short: "ui.modals.importcharactermodal.ovTagsExisting",
    description: "ui.modals.importcharactermodal.tagsExistingHint",
  },
];

/** What happens to a card's embedded lorebook: asked per import, or decided up front for every card. */
type EmbeddedLorebookMode = "ask" | EmbeddedLorebookChoice;
type EmbeddedLorebookChoice = "all" | "hidden" | "none";

const EMBEDDED_LOREBOOK_OPTIONS: Array<{ value: EmbeddedLorebookMode; short: string; description: string }> = [
  {
    value: "ask",
    short: "ui.modals.importcharactermodal.ovLorebooksAsk",
    description: "ui.modals.importcharactermodal.lorebooksAskHint",
  },
  {
    value: "all",
    short: "ui.modals.importcharactermodal.ovLorebooksAll",
    description: "ui.modals.importcharactermodal.lorebooksAllHint",
  },
  {
    value: "hidden",
    short: "ui.modals.importcharactermodal.ovLorebooksHidden",
    description: "ui.modals.importcharactermodal.lorebooksHiddenHint",
  },
  {
    value: "none",
    short: "ui.modals.importcharactermodal.ovLorebooksNone",
    description: "ui.modals.importcharactermodal.lorebooksNoneHint",
  },
];

type RegexScriptScope = "character" | "global";

const REGEX_SCOPE_OPTIONS: Array<{ value: RegexScriptScope; label: string; short: string; description: string }> = [
  {
    value: "character",
    label: "ui.modals.importcharactermodal.scopeCharacter",
    short: "ui.modals.importcharactermodal.ovScopeCharacter",
    description: "ui.modals.importcharactermodal.scopeCharacterHint",
  },
  {
    value: "global",
    label: "ui.modals.importcharactermodal.scopeGlobal",
    short: "ui.modals.importcharactermodal.ovScopeGlobal",
    description: "ui.modals.importcharactermodal.scopeGlobalHint",
  },
];

export function ImportCharacterModal({ open, onClose, library = "character", importTags: initialImportTags }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const isPersona = library === "persona";
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const [results, setResults] = useState<ImportResultRow[]>([]);
  const [dragOver, setDragOver] = useState(false);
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
  const [embeddedLorebookMode, setEmbeddedLorebookMode] = useState<EmbeddedLorebookMode>("ask");
  const [splitDescription, setSplitDescription] = useState(false);
  // A pasted Chub or JannyAI page link; Open shows that card in the card browser, whose Import downloads it.
  const [cardLink, setCardLink] = useState("");
  const [cardLinkError, setCardLinkError] = useState(false);
  const importTags = useImportTagChoice(initialImportTags);
  // The row whose split summary is shown; kept after closing so the dialog does not empty while it fades.
  const [splitSummary, setSplitSummary] = useState<ImportResultRow | null>(null);
  const [splitSummaryOpen, setSplitSummaryOpen] = useState(false);
  // Files added while a question is open or files are importing wait here, then import right after (QC panel 3,
  // p2-01: a second file used to replace the card waiting on its lorebook question, which then never imported).
  // The results of every round add up, so the summary counts all of them.
  const roundsRef = useRef(new ImportRounds<File, ImportResultRow>());
  const [queuedCount, setQueuedCount] = useState(0);
  const [drainQueue, setDrainQueue] = useState(0);
  const qc = useQueryClient();
  // The compact layout is used by the new layout at every size; phones stack it (overhaul-mobile.css).
  const overhaulActive = useOverhaulLook();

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
    lorebookChoice?: EmbeddedLorebookChoice,
    updatePlan?: CardUpdatePlan,
    knownInspections?: CharacterFileInspection[],
  ) => {
    if (files.length === 0) return;
    roundsRef.current.begin();
    // A choice made in the window ("All", "Hidden", "None") skips the per-import question.
    const embeddedLorebookChoice =
      lorebookChoice ?? (embeddedLorebookMode === "ask" ? undefined : embeddedLorebookMode);
    setStatus("loading");
    setResults([...roundsRef.current.results]);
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
      if (stCharacterFiles.length > 0 && (updatePlan === undefined || embeddedLorebookChoice === undefined)) {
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
      if (inspections && embeddedLorebookChoice === undefined) {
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
          skipped: true,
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
          appendImportTags(form, importTags.choice);
          for (const file of chunk) {
            form.append("files", file);
          }
          if (chunkUpdateTargets.length > 0) form.append("updateTargets", JSON.stringify(chunkUpdateTargets));
          // Cards you already have, added as new: the server names them "Name (2)" so the twins can be told apart.
          const copyTargets = chunk.flatMap((file, index) => (decisionFor(file) === "new" ? [index] : []));
          if (copyTargets.length > 0) form.append("copyTargets", JSON.stringify(copyTargets));
          form.append(
            "fileTimestamps",
            JSON.stringify(
              chunk.map((file) => ({
                name: file.name,
                lastModified: file.lastModified,
              })),
            ),
          );
          form.append("importEmbeddedLorebook", String(embeddedLorebookChoice !== "none"));
          form.append("hideEmbeddedLorebook", String(embeddedLorebookChoice === "hidden"));
          form.append("tagImportMode", tagImportMode);
          form.append("regexScriptScope", regexScriptScope);
          form.append("splitDescription", String(splitDescription));
          form.append("library", library);

          try {
            const batchResult = await api.upload<{
              success: boolean;
              results: Array<
                {
                  filename: string;
                  success: boolean;
                  characterId?: string;
                  name?: string;
                  error?: string;
                  updated?: boolean;
                  lorebookError?: string;
                  lorebook?: { lorebookId?: string; notes?: LorebookImportNote[] };
                  embeddedLorebook?: { hasEmbeddedLorebook?: boolean; skipped?: boolean; entries?: number };
                  usesDecisions?: boolean;
                  descriptionSplit?: DescriptionSplitResult;
                } & STCharacterImportResult
              >;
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
                            ? embeddedLorebookChoice === "hidden"
                              ? "ui.modals.importcharactermodal.importedNameWithHiddenLorebook"
                              : "ui.modals.importcharactermodal.importedNameWithLorebook"
                            : "ui.modals.importcharactermodal.importedName",
                        { name: result.name ?? result.filename },
                      )
                  : (result.error ?? localizeUi("ui.modals.importcharactermodal.importFailed")),
                characterId: result.characterId,
                name: result.name,
                descriptionSplit: result.success ? result.descriptionSplit : undefined,
                details: result.success ? describeCharacterImport(result, localizeUi) : undefined,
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
            ...importTagsBody(importTags.choice),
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
          appendImportTags(form, importTags.choice);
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
          const sourceTags = filteredTags ?? (Array.isArray(item.payload.tags) ? item.payload.tags : []);
          const persona = await api.post<{ id: string; name: string }>("/characters/personas", {
            ...item.payload,
            // A plain JSON file has no known source, so it can only carry "Imported".
            tags: withImportTags(sourceTags, null, importTags.choice),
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
      finishRound(nextResults);
      decisionImports.notify(nextResults, localizeUi);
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
      finishRound([
        {
          filename:
            files.length === 1
              ? files[0]!.name
              : localizeUi("ui.modals.importcharactermodal.fileCount", { count: files.length }),
          success: false,
          message: err instanceof Error ? err.message : localizeUi("ui.modals.importcharactermodal.parseFailed"),
        },
      ]);
    }
  };

  /** Shows this round's results after the earlier rounds', then starts on any files that waited. */
  const finishRound = (rows: ImportResultRow[]) => {
    setResults(roundsRef.current.finish(rows));
    setStatus("done");
    setResultsShown((count) => count + 1);
    if (roundsRef.current.queuedCount > 0) setDrainQueue((count) => count + 1);
    // Say it where it is seen, with a way straight to the card: a phone's sheet shows the result at its very end
    // (QC panel 4 #23b), and an import from another page left nothing changed in view (panel 7 p1-05).
    const imported = rows.filter((row) => row.success && !row.skipped && row.characterId);
    if (imported.length === 1) {
      const [row] = imported;
      toast.success(localizeUi("ui.modals.importcharactermodal.importedToast", { name: row!.name ?? row!.filename }), {
        action: {
          label: localizeUi("ui.modals.importcharactermodal.openImported"),
          onClick: () => openImported(row!),
        },
      });
    }
  };

  /** Open the imported card in its editor (the window closes). */
  const openImported = (row: ImportResultRow) => {
    if (!row.characterId) return;
    reset();
    onClose();
    const ui = useUIStore.getState();
    if (isPersona) ui.openPersonaDetail(row.characterId);
    else ui.openCharacterDetail(row.characterId);
  };

  /** Start a chat with the imported character: the usual mode picker, with the import window closed. */
  const startChatWithImported = (row: ImportResultRow) => {
    if (!row.characterId) return;
    reset();
    onClose();
    useUIStore
      .getState()
      .openModal("start-character-chat", { characterId: row.characterId, characterName: row.name ?? row.filename });
  };

  // The "Already in your library" question scrolls into view when it appears: it sits above the drop zone, so a
  // window scrolled down to the drop zone showed only half of its buttons (panel 7 p3-10).
  const updateChoiceRef = useRef<HTMLDivElement>(null);

  // When a round's result appears, it scrolls into view and the summary line takes focus, so a screen reader reads
  // it and a phone shows it instead of leaving it below the options (QC panel 4 #23b).
  const resultsRef = useRef<HTMLDivElement>(null);
  const [resultsShown, setResultsShown] = useState(0);
  useEffect(() => {
    if (resultsShown === 0) return;
    const summary = resultsRef.current;
    if (!summary) return;
    summary.scrollIntoView({ block: "nearest" });
    summary.focus({ preventScroll: true });
  }, [resultsShown]);
  useEffect(() => {
    if (!pendingUpdateChoice) return;
    updateChoiceRef.current?.scrollIntoView({ block: "start" });
  }, [pendingUpdateChoice]);

  // Runs from a fresh render, so the queued files use the window's current options.
  useEffect(() => {
    if (drainQueue === 0) return;
    const files = roundsRef.current.takeQueued();
    setQueuedCount(roundsRef.current.queuedCount);
    if (files.length > 0) void handleFiles(files);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a finished round starts the queue
  }, [drainQueue]);

  /** Files from the drop zone or Browse: imported now, or queued behind an open question or a running import. */
  const openFilePicker = () =>
    pickFiles({
      accept: ".json,.png,.marinara,.charx,.zip",
      multiple: true,
      onSelect: (files) => addFiles(Array.from(files)),
    });

  const addFiles = (files: File[]) => {
    if (files.length === 0) return;
    if (roundsRef.current.offer(files) === "queued") {
      setQueuedCount(roundsRef.current.queuedCount);
      return;
    }
    void handleFiles(files);
  };

  /** Cancel on the "already in your library" question: those files are not imported, and the summary says so. */
  const cancelPendingUpdate = (files: File[]) => {
    setPendingUpdateChoice(null);
    finishRound(
      files.map((file) => ({
        filename: file.name,
        success: true,
        skipped: true,
        message: localizeUi("ui.cardUpdate.skipped"),
      })),
    );
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    addFiles(Array.from(e.dataTransfer.files));
  };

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

  const openCardLink = () => {
    const link = parseCardLink(cardLink);
    if (!link || link === "unsupported") {
      setCardLinkError(true);
      return;
    }
    reset();
    onClose();
    useUIStore.getState().openBotBrowserCard(link);
  };

  const reset = () => {
    setCardLink("");
    setCardLinkError(false);
    setStatus("idle");
    setResults([]);
    setSplitSummary(null);
    setSplitSummaryOpen(false);
    setPendingLorebookChoice(null);
    setPendingUpdateChoice(null);
    roundsRef.current.reset();
    setQueuedCount(0);
    setUpdateDecisions({});
    setUseCardPicture(true);
    setCreatorNotes("merge");
    setTagImportMode("all");
    setRegexScriptScope("character");
    setEmbeddedLorebookMode("ask");
    setSplitDescription(false);
    importTags.reset();
  };

  const summaryTone: "success" | "skipped" | "failed" = results.some((result) => result.success && !result.skipped)
    ? "success"
    : results.length > 0 && results.every((result) => result.skipped)
      ? "skipped"
      : "failed";

  /** The question's button says what it will do for one card: "Update “Wren”", "Add as a new character", "Skip". */
  const continueLabel = (rows: readonly CardUpdateRow[]) => {
    if (rows.length !== 1) return localizeUi("ui.cardUpdate.continue");
    const [row] = rows;
    const decision = updateDecisions[row!.key] ?? defaultCardUpdateDecision(row!.matches);
    if (decision === "new") return localizeUi("ui.cardUpdate.keepBoth");
    if (decision === "skip") return localizeUi("ui.cardUpdate.skip");
    const match = row!.matches.find((item) => item.id === decision);
    return match ? localizeUi("ui.cardUpdate.update", { name: match.name }) : localizeUi("ui.cardUpdate.updateButton");
  };

  return (
    <Modal
      closeButtonClassName="max-sm:hidden"
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title={localizeUi(
        isPersona ? "ui.modals.importpersonamodal.importPersona" : "ui.modals.importcharactermodal.importCharacter",
      )}
      footer={
        <button
          onClick={() => {
            reset();
            onClose();
          }}
          className={SHEET_BUTTON_SECONDARY}
        >
          {localizeUi("capabilities.actions.close")}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        {pendingUpdateChoice && (
          <div
            ref={updateChoiceRef}
            className="scroll-mt-2 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary)]/10 p-4 max-sm:p-3"
            data-import-card-update
            data-tour={isPersona ? undefined : "import-question"}
          >
            <div className="flex items-start gap-3">
              {/* Phones: no icon column, so the choices get the width they need (p3-11). */}
              <RefreshCw className="mt-0.5 shrink-0 text-[var(--primary)] max-sm:hidden" size="1.125rem" />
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
                  <button
                    type="button"
                    onClick={() => cancelPendingUpdate(pendingUpdateChoice.files)}
                    className={SHEET_BUTTON_SECONDARY}
                  >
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
                    {continueLabel(pendingUpdateChoice.rows)}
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
                      <span className="min-w-0 truncate font-medium">
                        {preview.name ?? preview.filename}
                        {preview.embeddedLorebookName ? (
                          <span className="font-normal text-[var(--muted-foreground)]">
                            {" — "}
                            {preview.embeddedLorebookName}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-[var(--muted-foreground)]">
                        {preview.embeddedLorebookEntries}{" "}
                        {preview.embeddedLorebookEntries === 1
                          ? localizeUi("ui.lorebooks.lorebookeditor.entry")
                          : localizeUi("ui.lorebooks.lorebookeditor.entries_c2e311d")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            {/* What each button does, in the words the window's Lorebooks choice uses (p3-30: "hidden" was unexplained). */}
            <ul
              className="mt-3 grid gap-1 text-xs leading-relaxed text-[var(--muted-foreground)]"
              data-lorebook-choice-hints
            >
              {(
                [
                  [
                    "ui.modals.importcharactermodal.importLorebookRecommended",
                    "ui.modals.importcharactermodal.lorebooksAllHint",
                  ],
                  [
                    "ui.modals.importcharactermodal.importLorebookHidden",
                    "ui.modals.importcharactermodal.lorebooksHiddenHint",
                  ],
                  ["ui.modals.importcharactermodal.noImport", "ui.modals.importcharactermodal.lorebooksNoneHint"],
                ] as const
              ).map(([label, hint]) => (
                <li key={label}>
                  <span className="font-medium text-[var(--foreground)]">{localizeUi(label)}</span>
                  {" · "}
                  {localizeUi(hint)}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end [&>button]:whitespace-nowrap">
              <button
                type="button"
                onClick={() =>
                  void handleFiles(
                    pendingLorebookChoice.files,
                    "none",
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
                    "hidden",
                    pendingLorebookChoice.updatePlan,
                    pendingLorebookChoice.inspections,
                  )
                }
                className={SHEET_BUTTON_SECONDARY}
              >
                {localizeUi("ui.modals.importcharactermodal.importLorebookHidden")}
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleFiles(
                    pendingLorebookChoice.files,
                    "all",
                    pendingLorebookChoice.updatePlan,
                    pendingLorebookChoice.inspections,
                  )
                }
                className={SHEET_BUTTON_PRIMARY}
              >
                {localizeUi("ui.modals.importcharactermodal.importLorebookRecommended")}
              </button>
            </div>
          </div>
        )}

        {queuedCount > 0 && (
          <p className="text-xs text-[var(--muted-foreground)]" data-import-queued role="status">
            {localizeUi("ui.modals.importcharactermodal.queuedFiles", { count: queuedCount })}
          </p>
        )}

        {overhaulActive ? (
          <>
            <div
              onDrop={handleDrop}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              className={cn("ov-imp__drop", dragOver && "is-over")}
            >
              <Download size={16} aria-hidden="true" className="ov-imp__dropicon" />
              <span className="ov-imp__droptext">
                {localizeUi("ui.modals.importcharactermodal.ovDropFiles")}
                <span className="ov-imp__types">
                  {" "}
                  {localizeUi("ui.modals.importcharactermodal.jsonPngCharxMarinaraZip")}
                </span>
              </span>
              <button type="button" className="ov-btn" data-import-browse="" onClick={() => openFilePicker()}>
                {localizeUi("ui.modals.importcharactermodal.ovBrowse")}
              </button>
            </div>
            <div className="ov-imp__pick">
              <label htmlFor="import-card-link" className="ov-imp__label">
                {localizeUi("ui.modals.importcharactermodal.ovLink")}
              </label>
              <span className="ov-imp__choice">
                <span className="ov-stimp__pathrow ov-imp__link">
                  <input
                    id="import-card-link"
                    type="url"
                    inputMode="url"
                    value={cardLink}
                    onChange={(e) => {
                      setCardLink(e.target.value);
                      setCardLinkError(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") openCardLink();
                    }}
                    placeholder={localizeUi("ui.modals.importcharactermodal.linkPlaceholder")}
                    aria-invalid={cardLinkError || undefined}
                    aria-describedby="import-card-link-hint"
                    className="ov-stimp__path"
                  />
                  <button type="button" className="ov-btn" disabled={!cardLink.trim()} onClick={openCardLink}>
                    {localizeUi("ui.modals.importcharactermodal.openLink")}
                  </button>
                </span>
                <p id="import-card-link-hint" className="ov-imp__desc" role={cardLinkError ? "alert" : undefined}>
                  {localizeUi(
                    cardLinkError
                      ? "ui.botBrowser.botbrowserview.linkNotACharacterPage"
                      : "ui.modals.importcharactermodal.linkHint",
                  )}
                </p>
              </span>
            </div>
            <ImportOptionPicker
              label={localizeUi("ui.modals.importcharactermodal.ovCardTags")}
              help={localizeUi("ui.modals.importcharactermodal.helpCardTags")}
              helpLabel={localizeUi("ui.modals.importcharactermodal.aboutCardTags")}
              options={TAG_IMPORT_OPTIONS}
              value={tagImportMode}
              onChange={setTagImportMode}
            />
            <ImportOptionPicker
              label={localizeUi("ui.modals.importcharactermodal.ovRegexScripts")}
              help={localizeUi("ui.modals.importcharactermodal.helpRegexScripts")}
              helpLabel={localizeUi("ui.modals.importcharactermodal.aboutRegexScripts")}
              options={REGEX_SCOPE_OPTIONS}
              value={regexScriptScope}
              onChange={setRegexScriptScope}
            />
            <ImportOptionPicker
              label={localizeUi("ui.modals.importcharactermodal.ovLorebooks")}
              help={localizeUi("ui.modals.importcharactermodal.helpLorebooks")}
              helpLabel={localizeUi("ui.modals.importcharactermodal.aboutLorebooks")}
              options={EMBEDDED_LOREBOOK_OPTIONS}
              value={embeddedLorebookMode}
              onChange={setEmbeddedLorebookMode}
            />
            <label className="ov-imp__pick ov-imp__check">
              <span className="ov-imp__label">{localizeUi("ui.modals.importcharactermodal.ovDescription")}</span>
              <span className="ov-imp__choice">
                <span className="ov-imp__checkrow">
                  <input
                    type="checkbox"
                    checked={splitDescription}
                    onChange={(e) => setSplitDescription(e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-[var(--primary)]"
                  />
                  {localizeUi("ui.modals.importcharactermodal.splitDescriptionIntoFields")}
                  <HelpTooltip
                    text={localizeUi("ui.modals.importcharactermodal.moveLabelledPersonalityAppearanceBackstory")}
                    ariaLabel={localizeUi("ui.modals.importcharactermodal.aboutSplitDescription")}
                    wide
                  />
                </span>
              </span>
            </label>
            <ImportTagChecks
              value={importTags.choice}
              onChange={importTags.setChoice}
              sources={["ST", "CharX", "Marinara"]}
              exception={localizeUi("ui.modals.importtags.ownCardExportException")}
            />
          </>
        ) : (
          <>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[var(--foreground)]">
                    {localizeUi("ui.modals.importcharactermodal.importedCardTags")}
                  </p>
                  <p className="mt-0.5 text-[0.6875rem] text-[var(--muted-foreground)]">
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
                    <span className="block text-xs font-medium text-[var(--foreground)]">
                      {localizeUi(option.label)}
                    </span>
                    <span className="mt-1 block text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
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
                <p className="mt-0.5 text-[0.6875rem] text-[var(--muted-foreground)]">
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
                    <span className="block text-xs font-medium text-[var(--foreground)]">
                      {localizeUi(option.label)}
                    </span>
                    <span className="mt-1 block text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
                      {localizeUi(option.description)}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
              <div className="mb-2">
                <p className="text-xs font-semibold text-[var(--foreground)]">
                  {localizeUi("ui.modals.importcharactermodal.embeddedLorebooks")}
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-4">
                {EMBEDDED_LOREBOOK_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={`cursor-pointer rounded-lg border px-3 py-2 transition-colors ${
                      embeddedLorebookMode === option.value
                        ? "border-[var(--primary)] bg-[var(--primary)]/10"
                        : "border-[var(--border)] bg-[var(--background)]/40 hover:border-[var(--muted-foreground)]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="embeddedLorebookMode"
                      value={option.value}
                      checked={embeddedLorebookMode === option.value}
                      onChange={() => setEmbeddedLorebookMode(option.value)}
                      className="sr-only"
                    />
                    <span className="block text-xs font-medium text-[var(--foreground)]">
                      {localizeUi(option.short)}
                    </span>
                    <span className="mt-1 block text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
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
                  text={localizeUi("ui.modals.importcharactermodal.moveLabelledPersonalityAppearanceBackstory")}
                  ariaLabel={localizeUi("ui.modals.importcharactermodal.aboutSplitDescription")}
                  wide
                />
              </span>
            </label>

            <ImportTagChecks
              value={importTags.choice}
              onChange={importTags.setChoice}
              sources={["ST", "CharX", "Marinara"]}
              exception={localizeUi("ui.modals.importtags.ownCardExportException")}
            />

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
              onClick={() => openFilePicker()}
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
          </>
        )}

        {status === "loading" && (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--secondary)] p-3 text-xs">
            <Spinner size="sm" className="text-[var(--primary)]" />
            {localizeUi("ui.modals.importcharactermodal.importingFiles")}
          </div>
        )}
        {status === "done" && results.length > 0 && (
          <div className="flex flex-col gap-2">
            <div
              ref={resultsRef}
              tabIndex={-1}
              role="status"
              data-import-summary=""
              className={`flex scroll-mb-4 items-center gap-2 rounded-lg p-3 text-xs outline-none ${
                summaryTone === "success"
                  ? "bg-emerald-500/10 text-emerald-400"
                  : summaryTone === "skipped"
                    ? "bg-[var(--secondary)] text-[var(--muted-foreground)]"
                    : "bg-[var(--destructive)]/10 text-[var(--destructive)]"
              }`}
            >
              {summaryTone === "success" ? (
                <CheckCircle size="0.875rem" />
              ) : summaryTone === "skipped" ? (
                <MinusCircle size="0.875rem" />
              ) : (
                <XCircle size="0.875rem" />
              )}
              {summaryTone === "skipped" ? (
                // Only skipped cards (Skip, or Cancel on the question): nothing went wrong and nothing came in
                // (panel 7 p3-10), so no green "0 succeeded".
                localizeUi("ui.modals.importcharactermodal.skippedOnly", {
                  count: results.filter((result) => result.skipped).length,
                })
              ) : (
                <>
                  {results.filter((result) => result.success && !result.skipped).length}{" "}
                  {localizeUi("ui.modals.importcharactermodal.succeeded")}{" "}
                  {results.filter((result) => !result.success).length}{" "}
                  {localizeUi("ui.modals.importcharactermodal.failed")}
                </>
              )}
              {summaryTone !== "skipped" && results.some((result) => result.skipped) && (
                <span>
                  {" · "}
                  {localizeUi("ui.modals.importcharactermodal.skippedCount", {
                    count: results.filter((result) => result.skipped).length,
                  })}
                </span>
              )}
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
              {results.map((result, index) => (
                <div
                  key={`${index}-${result.filename}-${result.message}`}
                  className="flex items-start gap-2 border-b border-[var(--border)] px-3 py-2 text-xs last:border-b-0"
                >
                  {result.skipped ? (
                    <MinusCircle size="0.8125rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" />
                  ) : result.success ? (
                    <CheckCircle size="0.8125rem" className="mt-0.5 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle size="0.8125rem" className="mt-0.5 shrink-0 text-[var(--destructive)]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{result.filename}</div>
                    <div className="text-[var(--muted-foreground)]">{result.message}</div>
                    {result.details?.map((line) => (
                      <div key={line} className="text-[var(--muted-foreground)]">
                        {line}
                      </div>
                    ))}
                    {/* Straight on from the import: open the card, or chat with it (panel 7 p1-05). */}
                    {result.success && !result.skipped && result.characterId ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5" data-import-row-actions="">
                        <button
                          type="button"
                          onClick={() => openImported(result)}
                          className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 font-medium text-[var(--primary)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] max-sm:min-h-11"
                        >
                          <ArrowRight size="0.75rem" aria-hidden="true" />
                          {localizeUi("ui.modals.importcharactermodal.openImported")}
                        </button>
                        {!isPersona ? (
                          <button
                            type="button"
                            onClick={() => startChatWithImported(result)}
                            className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 font-medium text-[var(--primary)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] max-sm:min-h-11"
                          >
                            <MessageCircle size="0.75rem" aria-hidden="true" />
                            {localizeUi("ui.modals.importcharactermodal.startChat")}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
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
