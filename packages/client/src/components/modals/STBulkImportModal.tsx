import { useState, useCallback, useEffect, useRef } from "react";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import {
  FolderSearch,
  FolderOpen,
  CheckCircle,
  XCircle,
  Users,
  MessageSquare,
  FileText,
  BookOpen,
  Image,
  AlertTriangle,
  Import,
  UserCircle,
  ChevronRight,
  ArrowLeft,
  Folder,
  Check,
  Regex,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "../../lib/utils";
import { api } from "../../lib/api-client";
import type { TFunction } from "i18next";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";
import { describeBulkImportReport, type STBulkImportReport, type STNotBroughtOver } from "../../lib/st-import-report";
import { useCloseIfOpen } from "../../lib/import-notice";
import { Checkbox } from "../ui/Checkbox";
import { uiLocale } from "../../lib/format";

interface Props {
  open: boolean;
  onClose: () => void;
}

interface ScanItemBase {
  id: string;
  path: string;
  name: string;
  modifiedAt: string | null;
}

interface ScanResult {
  success: boolean;
  error?: string;
  dataDir?: string;
  characters: Array<ScanItemBase & { format: string }>;
  chats: Array<ScanItemBase & { characterName: string; folderName: string }>;
  groupChats: Array<ScanItemBase & { groupName: string; members: string[] }>;
  presets: Array<ScanItemBase & { isBuiltin?: boolean; samplersOnly?: boolean }>;
  lorebooks: ScanItemBase[];
  backgrounds: ScanItemBase[];
  personas: Array<ScanItemBase & { description: string }>;
  /** Global regex scripts from settings.json. */
  regexScripts?: Array<ScanItemBase & { index: number }>;
  /** In the folder with no matching feature here, named so nothing goes quietly. */
  notBroughtOver?: STNotBroughtOver;
}

interface ImportResult {
  success: boolean;
  error?: string;
  imported: {
    characters: number;
    chats: number;
    groupChats: number;
    presets: number;
    lorebooks: number;
    backgrounds: number;
    personas: number;
    regexScripts?: number;
  };
  /** Left out because this Engine already had them. */
  skipped?: { characters: number; chats: number; groupChats: number; personas?: number };
  /** What came along beyond the counts (Author's Notes, personas, preset settings), and what didn't. */
  report?: STBulkImportReport;
  errors: string[];
}

interface ImportJobStatus {
  job: { id: string; running: boolean; progress: ImportProgress | null; result: ImportResult | null } | null;
}

interface ImportProgress {
  category: string;
  item: string;
  current: number;
  total: number;
  imported: ImportResult["imported"];
}

type Phase = "input" | "scanning" | "preview" | "importing" | "done";
type CategoryKey =
  "characters" | "chats" | "groupChats" | "presets" | "lorebooks" | "backgrounds" | "personas" | "regexScripts";
type SelectionState = Record<CategoryKey, string[]>;
type TagImportMode = "all" | "none" | "existing";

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

const REGEX_SCOPE_OPTIONS: Array<{ value: "character" | "global"; label: string; description: string }> = [
  {
    value: "character",
    label: "ui.modals.importcharactermodal.scopeCharacter",
    description: "ui.modals.stbulkimportmodal.regexScopeCharacterHint",
  },
  {
    value: "global",
    label: "ui.modals.importcharactermodal.scopeGlobal",
    description: "ui.modals.importcharactermodal.scopeGlobalHint",
  },
];

type ApiErrorPayload = {
  error?: unknown;
  message?: unknown;
};

async function readJsonResponse<T>(res: Response): Promise<{ data: T | null; raw: string }> {
  const raw = await res.text().catch(() => "");
  if (!raw.trim()) return { data: null, raw };

  try {
    return { data: JSON.parse(raw) as T, raw };
  } catch {
    return { data: null, raw };
  }
}

function describeResponseError(res: Response, data: ApiErrorPayload | null, raw: string, fallback: string): string {
  // The server answers refusals with 200 and success: false, so the status only says something when it failed.
  const status = res.ok ? "" : [res.status, res.statusText].filter(Boolean).join(" ");
  const detail =
    typeof data?.error === "string" ? data.error : typeof data?.message === "string" ? data.message : raw.trim();

  return `${fallback}${status ? ` (${status})` : ""}${detail ? `: ${detail.slice(0, 500)}` : ""}`;
}

function buildInitialSelection(scan: ScanResult): SelectionState {
  return {
    characters: scan.characters.map((item) => item.id),
    chats: scan.chats.map((item) => item.id),
    groupChats: scan.groupChats.map((item) => item.id),
    presets: scan.presets.filter((item) => !item.isBuiltin).map((item) => item.id),
    lorebooks: scan.lorebooks.map((item) => item.id),
    backgrounds: scan.backgrounds.map((item) => item.id),
    personas: scan.personas.map((item) => item.id),
    regexScripts: (scan.regexScripts ?? []).map((item) => item.id),
  };
}

const IMPORTED_COUNT_KEYS = [
  ["characters", "ui.modals.stbulkimportmodal.importedCharacters"],
  ["chats", "ui.modals.stbulkimportmodal.importedChats"],
  ["groupChats", "ui.modals.stbulkimportmodal.importedGroupChats"],
  ["presets", "ui.modals.stbulkimportmodal.importedPresets"],
  ["lorebooks", "ui.modals.stbulkimportmodal.importedLorebooks"],
  ["backgrounds", "ui.modals.stbulkimportmodal.importedBackgrounds"],
  ["personas", "ui.modals.stbulkimportmodal.importedPersonas"],
  ["regexScripts", "ui.panels.regexsection.importedCount"],
] as const;

/**
 * What came in, or null when something failed, was skipped or needs reading. It reads all that the last step shows,
 * so a result that step could not show throws here, where finishImport handles it, and not while the sheet renders.
 */
function describeWholeImport(result: ImportResult, t: TFunction): string | null {
  const toRead = [
    result.errors.length,
    describeBulkImportReport(result.report, t).length,
    ...Object.values(result.report?.notBroughtOver ?? {}),
    ...Object.values(result.skipped ?? {}),
  ];
  const counts = IMPORTED_COUNT_KEYS.flatMap(([kind, key]) => {
    const count = result.imported[kind] ?? 0;
    return count > 0 ? [t(key, { count })] : [];
  });
  if (!result.success || toRead.some((count) => count > 0)) return null;
  return counts.length > 0 ? counts.join(", ") : null;
}

function formatModifiedAt(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(uiLocale(), {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function STBulkImportModal({ open, onClose }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const modifiedDetail = (modified: string | null) =>
    modified ? ` ${localizeUi("ui.modals.stbulkimportmodal.modifiedValue1", { value1: modified })}` : "";
  const [folderPath, setFolderPath] = useState("");
  const [folderToken, setFolderToken] = useState<string | null>(null);
  const [step, setPhase] = useState<Phase>("input");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  // A window that only followed an import has no scan to go back to: it starts over, with the error shown there.
  const phase = step === "preview" && !scanResult ? "input" : step;
  const [selection, setSelection] = useState<SelectionState>({
    characters: [],
    chats: [],
    groupChats: [],
    presets: [],
    lorebooks: [],
    backgrounds: [],
    personas: [],
    regexScripts: [],
  });
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [error, setError] = useState("");
  const [characterTagImportMode, setCharacterTagImportMode] = useState<TagImportMode>("all");
  const [regexScriptScope, setRegexScriptScope] = useState<"character" | "global">("character");
  const [skipAlreadyImported, setSkipAlreadyImported] = useState(true);
  const followingRef = useRef(false);
  const qc = useQueryClient();

  const reset = useCallback(() => {
    setPhase("input");
    setScanResult(null);
    setFolderToken(null);
    setSelection({
      characters: [],
      chats: [],
      groupChats: [],
      presets: [],
      lorebooks: [],
      backgrounds: [],
      personas: [],
      regexScripts: [],
    });
    setImportResult(null);
    setProgress(null);
    setError("");
    setCharacterTagImportMode("all");
    setRegexScriptScope("character");
    setSkipAlreadyImported(true);
  }, []);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [reset, onClose]);

  const handleScan = useCallback(async () => {
    if (!folderPath.trim()) return;
    setPhase("scanning");
    setError("");

    try {
      const res = await api.raw("/import/st-bulk/scan", {
        method: "POST",
        body: JSON.stringify({ folderPath: folderPath.trim(), folderToken }),
      });
      const { data, raw } = await readJsonResponse<ScanResult>(res);
      if (res.ok && data?.success) {
        setScanResult(data);
        setSelection(buildInitialSelection(data));
        setPhase("preview");
      } else {
        setError(describeResponseError(res, data, raw, localizeUi("ui.modals.stbulkimportmodal.scanFailed")));
        setPhase("input");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? localizeUi("ui.modals.stbulkimportmodal.connectFailedReason", { message: err.message })
          : localizeUi("ui.modals.stbulkimportmodal.connectFailed"),
      );
      setPhase("input");
    }
  }, [folderPath, folderToken, localizeUi]);

  const [picking, setPicking] = useState(false);
  const [showFolderBrowser, setShowFolderBrowser] = useState(false);
  const [browserPath, setBrowserPath] = useState("");
  const [browserFolders, setBrowserFolders] = useState<string[]>([]);
  const [browserLoading, setBrowserLoading] = useState(false);

  const loadDirectory = useCallback(
    async (dirPath?: string): Promise<boolean> => {
      setBrowserLoading(true);
      try {
        const res = await api.raw("/import/list-directory", {
          method: "POST",
          body: JSON.stringify({ path: dirPath || "" }),
        });
        const { data, raw } = await readJsonResponse<{
          success: boolean;
          path?: string;
          folderToken?: string;
          folders?: string[];
          error?: string;
        }>(res);
        if (!res.ok || !data?.success || !data.path) {
          // A typed path outside the home folder can't be browsed: open the home folder instead of a dead end.
          if (dirPath && res.ok && (await loadDirectory(undefined))) {
            // The typed path is still the one a scan sends, so it must not carry the home folder's token.
            setFolderToken(null);
            setError(localizeUi("ui.modals.stbulkimportmodal.browseOpenedHome"));
            return false;
          }
          setBrowserFolders([]);
          setFolderToken(null);
          setError(
            describeResponseError(res, data, raw, localizeUi("ui.modals.stbulkimportmodal.unableToListDirectories")),
          );
          return false;
        }
        setBrowserPath(data.path);
        setFolderToken(data.folderToken ?? null);
        setBrowserFolders(data.folders ?? []);
        return true;
      } catch (err) {
        setBrowserFolders([]);
        setFolderToken(null);
        setError(
          err instanceof Error ? err.message : localizeUi("ui.modals.stbulkimportmodal.unableToListDirectories"),
        );
        return false;
      } finally {
        setBrowserLoading(false);
      }
    },
    [localizeUi],
  );

  const handleBrowse = useCallback(async () => {
    setPicking(true);
    setError("");
    try {
      const res = await api.raw("/import/pick-folder", {
        method: "POST",
      });
      const { data, raw } = await readJsonResponse<{
        success: boolean;
        path?: string;
        folderToken?: string;
        error?: string;
      }>(res);
      if (!res.ok) {
        setError(
          describeResponseError(res, data, raw, localizeUi("ui.modals.stbulkimportmodal.unableToOpenFolderPicker")),
        );
        setPicking(false);
        return;
      }
      if (data?.success && data.path) {
        setFolderPath(data.path);
        setFolderToken(data.folderToken ?? null);
        setPicking(false);
        return;
      }
    } catch {
      // Native picker failed — fall back to browser below
    }
    setPicking(false);
    setShowFolderBrowser(true);
    loadDirectory(folderPath || undefined);
  }, [folderPath, loadDirectory, localizeUi]);

  const updateCategorySelection = useCallback((category: CategoryKey, nextIds: string[]) => {
    setSelection((prev) => ({ ...prev, [category]: nextIds }));
  }, []);

  const toggleCategoryItem = useCallback((category: CategoryKey, itemId: string, checked: boolean) => {
    setSelection((prev) => {
      const existing = new Set(prev[category]);
      if (checked) existing.add(itemId);
      else existing.delete(itemId);
      return { ...prev, [category]: [...existing] };
    });
  }, []);

  const closeIfOpen = useCloseIfOpen(open, handleClose);
  const selectedNames = Object.entries(selection).flatMap(([kind, ids]) =>
    ids.map((id) => scanResult?.[kind as CategoryKey]?.find((item) => item.id === id)?.name),
  );
  const onlySelectedName = selectedNames.length === 1 ? selectedNames[0] : undefined;
  /**
   * Everything came in and there is nothing to read: say so and close. Otherwise the last step shows it. `onlyName`
   * is the one item this window asked for; an import it only follows may be another window's.
   */
  const finishImport = useCallback(
    (result: ImportResult, onlyName?: string) => {
      qc.invalidateQueries();
      let summary: string | null;
      try {
        summary = describeWholeImport(result, localizeUi);
      } catch (err) {
        console.error("[SillyTavern import] Unreadable result", err);
        setError(localizeUi("ui.modals.stbulkimportmodal.unreadableResult"));
        setPhase("preview");
        return;
      }
      if (summary === null) {
        setImportResult(result);
        setPhase("done");
        return;
      }
      closeIfOpen();
      if (onlyName) {
        toast.success(localizeUi("ui.modals.importcharactermodal.importedName", { name: onlyName }));
      } else {
        toast.success(localizeUi("ui.modals.stbulkimportmodal.importComplete"), { description: summary });
      }
    },
    [closeIfOpen, localizeUi, qc],
  );

  // Picks up an import the server is still running when this window lost its progress stream
  // (closed, reloaded, connection dropped). Calling that a failure would have the user run it again
  // and import every chat a second time.
  const followImport = useCallback(async () => {
    if (followingRef.current) return;
    followingRef.current = true;
    setPhase("importing");
    setError("");
    try {
      for (let failures = 0; failures < 30;) {
        let status: ImportJobStatus;
        try {
          status = await api.get<ImportJobStatus>("/import/st-bulk/status");
          failures = 0;
        } catch {
          failures++;
          await new Promise((resolve) => setTimeout(resolve, 2000));
          continue;
        }
        const job = status.job;
        if (!job) break;
        if (job.progress) setProgress(job.progress);
        if (!job.running) {
          if (job.result) {
            finishImport(job.result);
            return;
          }
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      setError(localizeUi("ui.modals.stbulkimportmodal.streamClosedEarly"));
      setPhase("preview");
    } finally {
      followingRef.current = false;
    }
  }, [finishImport, localizeUi]);

  // Opening the window while an import runs shows that import instead of a fresh form.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void api
      .get<ImportJobStatus>("/import/st-bulk/status")
      .then((status) => {
        if (!cancelled && status.job?.running) void followImport();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, followImport]);

  const handleImport = useCallback(async () => {
    if (!folderPath.trim()) return;
    setPhase("importing");
    setProgress(null);
    setError("");

    try {
      const res = await api.raw("/import/st-bulk/run", {
        method: "POST",
        body: JSON.stringify({
          folderPath: folderPath.trim(),
          folderToken,
          options: {
            ...selection,
            characterTagImportMode,
            regexScriptScope,
            skipAlreadyImported,
          },
        }),
      });

      if (res.status === 409) {
        // Already running (another tab, or a run this window lost track of): show that one.
        void followImport();
        return;
      }
      if (!res.ok) {
        const { data, raw } = await readJsonResponse<ApiErrorPayload>(res);
        setError(describeResponseError(res, data, raw, localizeUi("ui.modals.importcharactermodal.importFailed")));
        setPhase("preview");
        return;
      }

      if (!res.body) {
        setError(localizeUi("ui.modals.stbulkimportmodal.importNoResponse"));
        setPhase("preview");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const part of parts) {
          const lines = part.split("\n");
          let eventType = "";
          let dataStr = "";
          for (const line of lines) {
            if (line.startsWith("event: ")) eventType = line.slice(7);
            if (line.startsWith("data: ")) dataStr = line.slice(6);
          }
          if (!dataStr) continue;
          let parsed: unknown;
          try {
            parsed = JSON.parse(dataStr);
          } catch {
            continue; // Ignore malformed SSE chunks
          }
          if (eventType === "progress") {
            setProgress(parsed as ImportProgress);
          } else if (eventType === "done") {
            finished = true;
            finishImport(parsed as ImportResult, onlySelectedName);
          }
        }
      }
      if (!finished) {
        // A plain JSON reply (expired folder token, bad mode) has no SSE frames, so it is still in the buffer.
        let serverError: unknown;
        try {
          serverError = (JSON.parse(buffer.trim()) as ApiErrorPayload).error;
        } catch {
          // Not JSON: the stream closed early.
        }
        if (typeof serverError === "string") {
          setError(serverError.slice(0, 500));
          setPhase("preview");
        } else {
          // The stream closed early, but the import runs on the server: keep showing it.
          void followImport();
        }
      }
    } catch (err) {
      if (err instanceof TypeError || (err instanceof DOMException && err.name !== "AbortError")) {
        // Connection lost mid-stream; the server keeps importing.
        void followImport();
        return;
      }
      setError(
        err instanceof Error
          ? localizeUi("ui.modals.stbulkimportmodal.importFailedReason", { message: err.message })
          : localizeUi("ui.modals.stbulkimportmodal.importFailedServer"),
      );
      setPhase("preview");
    }
  }, [
    characterTagImportMode,
    regexScriptScope,
    folderPath,
    folderToken,
    finishImport,
    onlySelectedName,
    selection,
    skipAlreadyImported,
    followImport,
    localizeUi,
  ]);

  const hasAnySelected = Object.values(selection).some((ids) => ids.length > 0);
  const builtinPresetCount = scanResult?.presets.filter((item) => item.isBuiltin).length ?? 0;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      closeDisabled={phase === "importing"}
      title={localizeUi("ui.modals.stbulkimportmodal.importFromSillytavern")}
      width="max-w-3xl"
      footer={
        phase === "input" || phase === "scanning" ? (
          <button
            onClick={handleScan}
            disabled={!folderPath.trim() || phase === "scanning"}
            className={SHEET_BUTTON_PRIMARY}
          >
            {phase === "scanning" ? <Spinner size="sm" /> : <FolderSearch size="0.875rem" />}
            {phase === "scanning"
              ? localizeUi("ui.modals.stbulkimportmodal.scanning")
              : localizeUi("ui.modals.stbulkimportmodal.scanFolder")}
          </button>
        ) : phase === "preview" && scanResult ? (
          <>
            <button onClick={handleImport} disabled={!hasAnySelected} className={SHEET_BUTTON_PRIMARY}>
              <Import size="0.875rem" />
              {localizeUi("ui.modals.stbulkimportmodal.importSelected")}
            </button>
            <button onClick={reset} className={SHEET_BUTTON_SECONDARY}>
              {localizeUi("ui.noodle.noodlerframe.back")}
            </button>
          </>
        ) : phase === "done" && importResult ? (
          <button onClick={handleClose} className={SHEET_BUTTON_PRIMARY}>
            {localizeUi("lorebook.editor.batch.done")}
          </button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {(phase === "input" || phase === "scanning") && (
          <>
            <p className="text-xs text-[var(--muted-foreground)]">
              {localizeUi("ui.modals.stbulkimportmodal.selectOrEnterThePathToYourSillytavernInstallation")}
            </p>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium">
                {localizeUi("ui.modals.stbulkimportmodal.sillytavernFolderPath")}
              </label>
              <div className="flex gap-2 max-sm:flex-col">
                <input
                  type="text"
                  value={folderPath}
                  onChange={(e) => {
                    setFolderPath(e.target.value);
                    setFolderToken(null);
                  }}
                  placeholder={localizeUi("ui.modals.stbulkimportmodal.pathToSillytavern")}
                  disabled={phase === "scanning"}
                  className="flex-1 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs max-sm:text-base outline-none ring-1 ring-transparent placeholder:text-[var(--muted-foreground)]/50 focus:ring-[var(--primary)]"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleScan();
                  }}
                />
                <button
                  onClick={handleBrowse}
                  disabled={phase === "scanning" || picking}
                  className="flex items-center justify-center gap-1 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium max-sm:min-h-11 max-sm:text-sm transition-all hover:bg-[var(--secondary)] active:scale-95 disabled:opacity-50"
                  title={localizeUi("ui.modals.stbulkimportmodal.browseForFolder")}
                >
                  {picking ? <Spinner size="sm" /> : <FolderOpen size="0.875rem" />}
                  {localizeUi("ui.modals.stbulkimportmodal.browse")}
                </button>
              </div>
            </div>

            {showFolderBrowser && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)]/50">
                <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2">
                  <button
                    onClick={() => {
                      const parent = browserPath.includes("\\")
                        ? browserPath.replace(/\\[^\\]+$/, "")
                        : browserPath.replace(/\/[^/]+$/, "") || "/";
                      if (parent !== browserPath) loadDirectory(parent);
                    }}
                    disabled={browserLoading || browserPath === "/"}
                    className="rounded p-1 transition-colors hover:bg-[var(--accent)] disabled:opacity-30"
                    title={localizeUi("ui.modals.stbulkimportmodal.goUp")}
                  >
                    <ArrowLeft size="0.75rem" />
                  </button>
                  <span className="flex-1 truncate font-mono text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                    {browserPath || "/"}
                  </span>
                  <button
                    onClick={() => {
                      setFolderPath(browserPath);
                      setShowFolderBrowser(false);
                    }}
                    className="rounded-lg bg-[var(--primary)] px-2.5 py-1 text-[0.625rem] max-sm:text-[13px] font-medium text-[var(--primary-foreground)] transition-all hover:opacity-90 active:scale-95"
                  >
                    {localizeUi("ui.modals.stbulkimportmodal.selectThisFolder")}
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto p-1">
                  {browserLoading ? (
                    <div className="flex items-center justify-center py-4">
                      <Spinner size="sm" className="text-[var(--muted-foreground)]" />
                    </div>
                  ) : browserFolders.length === 0 ? (
                    <p className="py-3 text-center text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                      {localizeUi("ui.modals.stbulkimportmodal.noSubfolders")}
                    </p>
                  ) : (
                    browserFolders.map((name) => (
                      <button
                        key={name}
                        onClick={() => {
                          const sep = browserPath.includes("\\") ? "\\" : "/";
                          loadDirectory(browserPath ? `${browserPath}${sep}${name}` : name);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--accent)]"
                      >
                        <Folder size="0.8125rem" className="shrink-0 text-sky-400" />
                        <span className="truncate">{name}</span>
                        <ChevronRight size="0.6875rem" className="ml-auto shrink-0 text-[var(--muted-foreground)]" />
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
                <XCircle size="0.875rem" className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="rounded-lg bg-[var(--secondary)]/50 p-2.5 text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
              <strong>{localizeUi("ui.panels.themessettings.tip")}</strong>{" "}
              {localizeUi("ui.modals.stbulkimportmodal.thisIsTheMainSillytavernFolderUsuallyTheOne")}{" "}
              <code className="rounded bg-[var(--secondary)] px-1">data/</code> {localizeUi("ui.noodle.noodlehome.or")}{" "}
              <code className="rounded bg-[var(--secondary)] px-1">public/</code>.
            </div>
          </>
        )}

        {phase === "preview" && scanResult && (
          <>
            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-[var(--destructive)]/10 p-3 text-xs text-[var(--destructive)]">
                <XCircle size="0.875rem" className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="flex items-start gap-2 rounded-lg bg-emerald-500/10 p-2.5 text-xs text-emerald-400">
              <CheckCircle size="0.875rem" className="mt-0.5 shrink-0" />
              <span>
                {localizeUi("ui.modals.stbulkimportmodal.foundSillytavernDataIn")}{" "}
                <code className="rounded bg-[var(--secondary)] px-1 text-[0.625rem] max-sm:text-[13px]">
                  {scanResult.dataDir}
                </code>
              </span>
            </div>

            {builtinPresetCount > 0 && (
              <div className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-400">
                <AlertTriangle size="0.875rem" className="mt-0.5 shrink-0" />
                <span>
                  {localizeUi("ui.modals.stbulkimportmodal.builtInPresetsDetectedAndUnchecked", {
                    count: builtinPresetCount,
                  })}
                </span>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium">
                  {localizeUi("ui.modals.stbulkimportmodal.chooseExactlyWhatToImport")}
                </span>
                <span className="text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                  {localizeUi("ui.modals.stbulkimportmodal.selectedItems", {
                    count: Object.values(selection).reduce((sum, ids) => sum + ids.length, 0),
                  })}
                </span>
              </div>

              <SelectableImportCategory
                icon={<Users size="0.875rem" />}
                label={localizeUi("navigation.topbar.characters")}
                items={scanResult.characters}
                selectedIds={selection.characters}
                onToggleItem={(itemId, checked) => toggleCategoryItem("characters", itemId, checked)}
                onSelectAll={() =>
                  updateCategorySelection(
                    "characters",
                    scanResult.characters.map((item) => item.id),
                  )
                }
                onSelectNone={() => updateCategorySelection("characters", [])}
                renderDetails={(item) => {
                  const modified = formatModifiedAt(item.modifiedAt);
                  return (
                    <span>
                      {item.format.toUpperCase()}
                      {modifiedDetail(modified)}
                    </span>
                  );
                }}
              />

              {scanResult.characters.length > 0 && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
                  <p className="text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.modals.stbulkimportmodal.importedCharacterTags")}
                  </p>
                  <p className="mt-0.5 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                    {localizeUi("ui.modals.stbulkimportmodal.chooseHowSourceSiteTagsAreAppliedToImported")}
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {TAG_IMPORT_OPTIONS.map((option) => (
                      <label
                        key={option.value}
                        className={`cursor-pointer rounded-lg border px-3 py-2 transition-colors ${
                          characterTagImportMode === option.value
                            ? "border-[var(--primary)] bg-[var(--primary)]/10"
                            : "border-[var(--border)] bg-[var(--background)]/40 hover:border-[var(--muted-foreground)]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="bulkCharacterTagImportMode"
                          value={option.value}
                          checked={characterTagImportMode === option.value}
                          onChange={() => setCharacterTagImportMode(option.value)}
                          className="sr-only"
                        />
                        <span className="block text-xs font-medium text-[var(--foreground)]">
                          {localizeUi(option.label)}
                        </span>
                        <span className="mt-1 block text-[0.625rem] max-sm:text-[13px] leading-snug text-[var(--muted-foreground)]">
                          {localizeUi(option.description)}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {scanResult.characters.length > 0 && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)]/40 p-3">
                  <p className="text-xs font-medium text-[var(--foreground)]">
                    {localizeUi("ui.modals.importcharactermodal.importedRegexScripts")}
                  </p>
                  <p className="mt-0.5 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                    {localizeUi("ui.modals.stbulkimportmodal.keepEachBotSEmbeddedFindReplaceScriptsScoped")}
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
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
                          name="bulkRegexScriptScope"
                          value={option.value}
                          checked={regexScriptScope === option.value}
                          onChange={() => setRegexScriptScope(option.value)}
                          className="sr-only"
                        />
                        <span className="block text-xs font-medium text-[var(--foreground)]">
                          {localizeUi(option.label)}
                        </span>
                        <span className="mt-1 block text-[0.625rem] max-sm:text-[13px] leading-snug text-[var(--muted-foreground)]">
                          {localizeUi(option.description)}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <SelectableImportCategory
                icon={<MessageSquare size="0.875rem" />}
                label={localizeUi("navigation.common.chats")}
                items={scanResult.chats}
                selectedIds={selection.chats}
                onToggleItem={(itemId, checked) => toggleCategoryItem("chats", itemId, checked)}
                onSelectAll={() =>
                  updateCategorySelection(
                    "chats",
                    scanResult.chats.map((item) => item.id),
                  )
                }
                onSelectNone={() => updateCategorySelection("chats", [])}
                getItemLabel={(item) => item.name || item.characterName}
                renderDetails={(item) => {
                  const modified = formatModifiedAt(item.modifiedAt);
                  return (
                    <span>
                      {localizeUi("ui.modals.stbulkimportmodal.folder")} {item.folderName}{" "}
                      {localizeUi("ui.modals.stbulkimportmodal.filename")} {item.name}{" "}
                      {localizeUi("ui.modals.stbulkimportmodal.charactername")} {item.characterName}
                      {modifiedDetail(modified)}
                    </span>
                  );
                }}
              />

              <SelectableImportCategory
                icon={<Users size="0.875rem" />}
                label={localizeUi("ui.modals.stbulkimportmodal.groupChats")}
                items={scanResult.groupChats}
                selectedIds={selection.groupChats}
                onToggleItem={(itemId, checked) => toggleCategoryItem("groupChats", itemId, checked)}
                onSelectAll={() =>
                  updateCategorySelection(
                    "groupChats",
                    scanResult.groupChats.map((item) => item.id),
                  )
                }
                onSelectNone={() => updateCategorySelection("groupChats", [])}
                getItemLabel={(item) => item.groupName || item.name}
                renderDetails={(item) => {
                  const modified = formatModifiedAt(item.modifiedAt);
                  return (
                    <span>
                      {item.members.length > 0
                        ? item.members.join(", ")
                        : localizeUi("ui.modals.stbulkimportmodal.noLinkedMembers")}
                      {modifiedDetail(modified)}
                    </span>
                  );
                }}
              />

              <SelectableImportCategory
                icon={<FileText size="0.875rem" />}
                label={localizeUi("navigation.topbar.presets")}
                items={scanResult.presets}
                selectedIds={selection.presets}
                onToggleItem={(itemId, checked) => toggleCategoryItem("presets", itemId, checked)}
                onSelectAll={() =>
                  updateCategorySelection(
                    "presets",
                    scanResult.presets.map((item) => item.id),
                  )
                }
                onSelectNone={() => updateCategorySelection("presets", [])}
                renderDetails={(item) => {
                  const modified = formatModifiedAt(item.modifiedAt);
                  return (
                    <span>
                      {item.isBuiltin
                        ? localizeUi("ui.modals.stbulkimportmodal.detectedBuiltInPreset")
                        : localizeUi("ui.modals.stbulkimportmodal.customOrUserPreset")}
                      {item.samplersOnly ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          {localizeUi("ui.modals.stbulkimportmodal.samplersOnly")}
                        </>
                      ) : null}
                      {modifiedDetail(modified)}
                    </span>
                  );
                }}
                renderBadge={(item) =>
                  item.isBuiltin ? (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[0.5625rem] max-sm:text-[13px] font-medium text-amber-400">
                      {localizeUi("ui.modals.stbulkimportmodal.builtIn")}
                    </span>
                  ) : null
                }
              />

              <SelectableImportCategory
                icon={<BookOpen size="0.875rem" />}
                label={localizeUi("navigation.topbar.lorebooks")}
                items={scanResult.lorebooks}
                selectedIds={selection.lorebooks}
                onToggleItem={(itemId, checked) => toggleCategoryItem("lorebooks", itemId, checked)}
                onSelectAll={() =>
                  updateCategorySelection(
                    "lorebooks",
                    scanResult.lorebooks.map((item) => item.id),
                  )
                }
                onSelectNone={() => updateCategorySelection("lorebooks", [])}
                renderDetails={(item) => {
                  const modified = formatModifiedAt(item.modifiedAt);
                  return modified ? (
                    <span>
                      {localizeUi("ui.modals.stbulkimportmodal.modified")} {modified}
                    </span>
                  ) : null;
                }}
              />

              <SelectableImportCategory
                icon={<Image size="0.875rem" />}
                label={localizeUi("settings.controls.backgroundGeneration.label")}
                items={scanResult.backgrounds}
                selectedIds={selection.backgrounds}
                onToggleItem={(itemId, checked) => toggleCategoryItem("backgrounds", itemId, checked)}
                onSelectAll={() =>
                  updateCategorySelection(
                    "backgrounds",
                    scanResult.backgrounds.map((item) => item.id),
                  )
                }
                onSelectNone={() => updateCategorySelection("backgrounds", [])}
                renderDetails={(item) => {
                  const modified = formatModifiedAt(item.modifiedAt);
                  return modified ? (
                    <span>
                      {localizeUi("ui.modals.stbulkimportmodal.modified")} {modified}
                    </span>
                  ) : null;
                }}
              />

              <SelectableImportCategory
                icon={<UserCircle size="0.875rem" />}
                label={localizeUi("navigation.topbar.personas")}
                items={scanResult.personas}
                selectedIds={selection.personas}
                onToggleItem={(itemId, checked) => toggleCategoryItem("personas", itemId, checked)}
                onSelectAll={() =>
                  updateCategorySelection(
                    "personas",
                    scanResult.personas.map((item) => item.id),
                  )
                }
                onSelectNone={() => updateCategorySelection("personas", [])}
                renderDetails={(item) => {
                  const modified = formatModifiedAt(item.modifiedAt);
                  const description = item.description?.trim();
                  return (
                    <span>
                      {description || localizeUi("ui.panels.agentcard.noDescription")}
                      {modifiedDetail(modified)}
                    </span>
                  );
                }}
              />

              <SelectableImportCategory
                icon={<Regex size="0.875rem" />}
                label={localizeUi("ui.modals.stbulkimportmodal.regexScripts")}
                items={scanResult.regexScripts ?? []}
                selectedIds={selection.regexScripts}
                onToggleItem={(itemId, checked) => toggleCategoryItem("regexScripts", itemId, checked)}
                onSelectAll={() =>
                  updateCategorySelection(
                    "regexScripts",
                    (scanResult.regexScripts ?? []).map((item) => item.id),
                  )
                }
                onSelectNone={() => updateCategorySelection("regexScripts", [])}
                renderDetails={() => <span>{localizeUi("ui.modals.stbulkimportmodal.regexScriptsDetail")}</span>}
              />

              <NotBroughtOver counts={scanResult.notBroughtOver} />
            </div>

            <SkipAlreadyImportedCheck value={skipAlreadyImported} onChange={setSkipAlreadyImported} />
          </>
        )}

        {phase === "importing" && (
          <div className="flex flex-col items-center gap-4 py-6">
            <Spinner size="lg" className="text-[var(--primary)] h-[2rem] w-[2rem]" />
            <p className="text-sm font-medium">{localizeUi("ui.modals.stbulkimportmodal.importingYourData")}</p>
            {progress ? (
              <div className="flex w-full flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--foreground)]">{progress.category}</span>
                  <span className="tabular-nums text-[var(--muted-foreground)]">
                    {progress.current} / {progress.total}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--secondary)]">
                  <div
                    className="h-full rounded-full bg-[var(--primary)] transition-all duration-200"
                    style={{ width: `${Math.round((progress.current / Math.max(progress.total, 1)) * 100)}%` }}
                  />
                </div>
                <p className="truncate text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                  {progress.item}
                </p>

                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                  {progress.imported.characters > 0 && (
                    <span>
                      {localizeUi("ui.modals.stbulkimportmodal.importedCharacters", {
                        count: progress.imported.characters,
                      })}
                    </span>
                  )}
                  {progress.imported.chats > 0 && (
                    <span>
                      {localizeUi("ui.modals.stbulkimportmodal.importedChats", {
                        count: progress.imported.chats,
                      })}
                    </span>
                  )}
                  {progress.imported.groupChats > 0 && (
                    <span>
                      {localizeUi("ui.modals.stbulkimportmodal.importedGroupChats", {
                        count: progress.imported.groupChats,
                      })}
                    </span>
                  )}
                  {progress.imported.presets > 0 && (
                    <span>
                      {localizeUi("ui.modals.stbulkimportmodal.importedPresets", {
                        count: progress.imported.presets,
                      })}
                    </span>
                  )}
                  {progress.imported.lorebooks > 0 && (
                    <span>
                      {localizeUi("ui.modals.stbulkimportmodal.importedLorebooks", {
                        count: progress.imported.lorebooks,
                      })}
                    </span>
                  )}
                  {progress.imported.backgrounds > 0 && (
                    <span>
                      {localizeUi("ui.modals.stbulkimportmodal.importedBackgrounds", {
                        count: progress.imported.backgrounds,
                      })}
                    </span>
                  )}
                  {progress.imported.personas > 0 && (
                    <span>
                      {localizeUi("ui.modals.stbulkimportmodal.importedPersonas", {
                        count: progress.imported.personas,
                      })}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--muted-foreground)]">
                {localizeUi("ui.modals.stbulkimportmodal.preparing")}
              </p>
            )}
          </div>
        )}

        {phase === "done" && importResult && (
          <>
            <div
              className={cn(
                "flex items-center gap-2 rounded-lg p-3 text-xs",
                importResult.success
                  ? "bg-emerald-500/10 text-emerald-400"
                  : "bg-[var(--destructive)]/10 text-[var(--destructive)]",
              )}
            >
              {importResult.success ? <CheckCircle size="0.875rem" /> : <XCircle size="0.875rem" />}
              <span className="font-medium">
                {importResult.success
                  ? localizeUi("ui.modals.stbulkimportmodal.importComplete")
                  : (importResult.error ?? localizeUi("ui.modals.importcharactermodal.importFailed"))}
              </span>
            </div>

            {importResult.success &&
              importResult.skipped &&
              importResult.skipped.characters + importResult.skipped.chats + importResult.skipped.groupChats > 0 && (
                <p className="text-xs text-[var(--muted-foreground)]">
                  {[
                    importResult.skipped.characters > 0 &&
                      localizeUi("ui.modals.stbulkimportmodal.skippedCharacters", {
                        count: importResult.skipped.characters,
                      }),
                    importResult.skipped.chats + importResult.skipped.groupChats > 0 &&
                      localizeUi("ui.modals.stbulkimportmodal.skippedChats", {
                        count: importResult.skipped.chats + importResult.skipped.groupChats,
                      }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            {importResult.success && (
              <div className="grid grid-cols-2 gap-2">
                <StatCard
                  icon={<Users size="0.875rem" />}
                  label={localizeUi("navigation.topbar.characters")}
                  count={importResult.imported.characters}
                />
                <StatCard
                  icon={<MessageSquare size="0.875rem" />}
                  label={localizeUi("navigation.common.chats")}
                  count={importResult.imported.chats}
                />
                <StatCard
                  icon={<Users size="0.875rem" />}
                  label={localizeUi("ui.modals.stbulkimportmodal.groupChats")}
                  count={importResult.imported.groupChats}
                />
                <StatCard
                  icon={<FileText size="0.875rem" />}
                  label={localizeUi("navigation.topbar.presets")}
                  count={importResult.imported.presets}
                />
                <StatCard
                  icon={<BookOpen size="0.875rem" />}
                  label={localizeUi("navigation.topbar.lorebooks")}
                  count={importResult.imported.lorebooks}
                />
                <StatCard
                  icon={<Image size="0.875rem" />}
                  label={localizeUi("settings.controls.backgroundGeneration.label")}
                  count={importResult.imported.backgrounds}
                />
                <StatCard
                  icon={<UserCircle size="0.875rem" />}
                  label={localizeUi("navigation.topbar.personas")}
                  count={importResult.imported.personas}
                />
                <StatCard
                  icon={<Regex size="0.875rem" />}
                  label={localizeUi("ui.modals.stbulkimportmodal.regexScripts")}
                  count={importResult.imported.regexScripts ?? 0}
                />
              </div>
            )}

            {importResult.success ? <NotBroughtOver counts={importResult.report?.notBroughtOver} /> : null}

            {importResult.success && describeBulkImportReport(importResult.report, localizeUi).length > 0 && (
              <ul className="flex list-disc flex-col gap-1 pl-4 text-xs text-[var(--muted-foreground)]">
                {describeBulkImportReport(importResult.report, localizeUi).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}

            {importResult.errors.length > 0 && (
              <div className="flex flex-col gap-1.5 rounded-lg bg-amber-500/10 p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-amber-400">
                  <AlertTriangle size="0.75rem" />
                  {localizeUi("ui.modals.stbulkimportmodal.importWarnings", {
                    count: importResult.errors.length,
                  })}
                </div>
                <div className="max-h-24 overflow-y-auto text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                  {importResult.errors.map((warning, index) => (
                    <div key={`${warning}-${index}`} className="py-0.5">
                      {warning}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

function SelectableImportCategory<T extends ScanItemBase>({
  icon,
  label,
  items,
  selectedIds,
  onToggleItem,
  onSelectAll,
  onSelectNone,
  getItemLabel,
  renderDetails,
  renderBadge,
}: {
  icon: React.ReactNode;
  label: string;
  items: T[];
  selectedIds: string[];
  onToggleItem: (itemId: string, checked: boolean) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
  getItemLabel?: (item: T) => string;
  renderDetails?: (item: T) => React.ReactNode;
  renderBadge?: (item: T) => React.ReactNode;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [expanded, setExpanded] = useState(items.length <= 8 && items.length > 0);
  const selectedSet = new Set(selectedIds);

  return (
    <div className="rounded-lg border border-[var(--border)]">
      <div className="flex items-center gap-2.5 p-2.5">
        <span className={cn("shrink-0 text-[var(--muted-foreground)]", items.length === 0 && "opacity-40")}>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium">
              {label}{" "}
              <span className={cn("text-[var(--muted-foreground)]", items.length === 0 && "opacity-40")}>
                ({selectedIds.length}/{items.length})
              </span>
            </span>
          </div>
        </div>
        {items.length > 0 && (
          <>
            <button
              type="button"
              onClick={onSelectAll}
              className="rounded-md px-2 py-1 text-[0.625rem] max-sm:text-[13px] font-medium text-[var(--primary)] transition-colors hover:bg-[var(--accent)]"
            >
              {localizeUi("ui.noodle.stageprofilesourcepicker.all")}
            </button>
            <button
              type="button"
              onClick={onSelectNone}
              className="rounded-md px-2 py-1 text-[0.625rem] max-sm:text-[13px] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
            >
              {localizeUi("ui.game.gamesurfacecomponent.none")}
            </button>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="rounded-md px-2 py-1 text-[0.625rem] max-sm:text-[13px] font-medium text-[var(--primary)] transition-colors hover:bg-[var(--accent)]"
            >
              {expanded
                ? localizeUi("ui.noodle.stageprofileview.hide")
                : localizeUi("ui.modals.selectableimportcategory.show")}
            </button>
          </>
        )}
      </div>

      {expanded && items.length > 0 && (
        <div className="max-h-60 space-y-1 overflow-y-auto border-t border-[var(--border)] px-2.5 py-2">
          {items.map((item) => {
            const checked = selectedSet.has(item.id);
            return (
              <label
                key={item.id}
                className={cn(
                  "flex cursor-pointer items-start gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-[var(--secondary)]/70",
                  checked && "bg-[var(--primary)]/6",
                )}
              >
                <Checkbox
                  checked={checked}
                  onChange={(e) => onToggleItem(item.id, e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-[var(--border)] accent-[var(--primary)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-medium">
                      {getItemLabel ? getItemLabel(item) : item.name}
                    </span>
                    {renderBadge?.(item)}
                    {checked && (
                      <span className="shrink-0 rounded-full bg-[var(--primary)]/15 px-1.5 py-0.5 text-[0.5625rem] max-sm:text-[13px] font-medium text-[var(--primary)]">
                        <span className="inline-flex items-center gap-1">
                          <Check size="0.5625rem" />
                          {localizeUi("ui.modals.selectableimportcategory.selected")}
                        </span>
                      </span>
                    )}
                  </div>
                  {renderDetails && (
                    <div className="truncate text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                      {renderDetails(item)}
                    </div>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, count }: { icon: React.ReactNode; label: string; count: number }) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-[var(--secondary)] p-2.5">
      <span className="text-[var(--primary)]">{icon}</span>
      <div className="flex flex-col">
        <span className="text-sm font-bold">{count}</span>
        <span className="text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]">{label}</span>
      </div>
    </div>
  );
}

/** What the folder holds that Marinara has no feature for: counted and named, never dropped quietly. */
function NotBroughtOver({ counts }: { counts?: STNotBroughtOver }) {
  const { t: localizeUi } = useUiTranslation();
  if (!counts) return null;
  const rows = (
    [
      ["ui.modals.stbulkimportmodal.quickReplySets", counts.quickReplies],
      ["ui.modals.stbulkimportmodal.instructTemplates", counts.instruct],
      ["ui.modals.stbulkimportmodal.contextTemplates", counts.context],
      ["ui.modals.stbulkimportmodal.systemPrompts", counts.systemPrompts],
    ] as const
  ).filter(([, count]) => count > 0);
  if (rows.length === 0) return null;
  return (
    <div
      className="rounded-lg p-2.5 text-xs ring-1 ring-[var(--border)]/70"
      data-mari-part="st-import-not-brought-over"
    >
      <div className="font-medium">{localizeUi("ui.modals.stbulkimportmodal.notBroughtOver")}</div>
      <p className="mt-0.5 text-[var(--muted-foreground)]">
        {localizeUi("ui.modals.stbulkimportmodal.notBroughtOverHint")}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[var(--muted-foreground)]">
        {rows.map(([labelKey, count]) => (
          <span key={labelKey}>
            {localizeUi(labelKey)} <span className="tabular-nums text-[var(--foreground)]">{count}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** "Skip what's already here" on the scan results. */
function SkipAlreadyImportedCheck({ value, onChange }: { value: boolean; onChange: (next: boolean) => void }) {
  const { t: localizeUi } = useUiTranslation();
  const box = (
    <label className="inline-flex cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 accent-[var(--primary)]"
      />
      {localizeUi("ui.modals.stbulkimportmodal.skipAlreadyImported")}
    </label>
  );
  const hint = localizeUi("ui.modals.stbulkimportmodal.skipAlreadyImportedHint");
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--secondary)]/40 p-3 text-xs">
      <div className="mb-2 font-semibold text-[var(--foreground)]">
        {localizeUi("ui.modals.stbulkimportmodal.alreadyImported")}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{box}</div>
      <p className="mt-2 text-[var(--muted-foreground)]">{hint}</p>
    </div>
  );
}
