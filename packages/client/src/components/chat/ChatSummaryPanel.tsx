// Chat Summary — view / edit / generate chat summaries
// Shown as the Chat Summary drawer in Chat Settings (Roleplay).
import { IS_LITE_BUILD } from "../../lib/build-flags";
import { useShallow } from "zustand/react/shallow";
import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  useMemo,
  type DragEvent as ReactDragEvent,
  type TouchEvent as ReactTouchEvent,
  type RefObject,
} from "react";
import { isOverhaulActive } from "../../stores/overhaul.store";
import type { TFunction } from "i18next";
import {
  chatKeys,
  useDeleteSummaryEntry,
  useGenerateSummary,
  useRollingSummaryBackfill,
  useReorderSummaryEntries,
  useSummaryBacklog,
  useSummaryStale,
  useKeepSummaryEntry,
  useResummarizeSummaryEntry,
  useChat,
  useToggleSummaryEntry,
  useUpdateChatMetadata,
  useUpdateSummaryEntry,
} from "../../hooks/use-chats";
import {
  chatSummaryPromptKeys,
  useChatSummaryPromptSettings,
  useUpdateChatSummaryPromptSettings,
} from "../../hooks/use-chat-summary-prompts";
import { useQueryClient } from "@tanstack/react-query";
import { useRollingBackfillStore } from "../../stores/backfill.store";
import {
  Check,
  CheckCheck,
  FileText,
  RotateCcw,
  ArrowDown,
  ArrowUp,
  AlertTriangle,
  ChevronRight,
  Copy,
  Info,
  Lock,
  PenLine,
  Plus,
  RefreshCw,
  GripVertical,
  Save,
  ScrollText,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useElapsedSeconds } from "../../hooks/use-elapsed-seconds";
import { cn, generateClientId } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { NEUTRAL_PANEL_SUBTITLE } from "../ui/neutral-surface-styles";
import { AgentSourceChoiceRow, EditorSwitchRow, TrackerDataSourceRow } from "../agents/AgentContextSourceRows";
import {
  CHAT_SUMMARY_PREVIOUS_COUNT,
  CHAT_SUMMARY_PROMPT_MAX_LENGTH,
  CHAT_SUMMARY_OUTPUT_TOKENS,
  DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT,
  DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT,
  DEFAULT_CHAT_SUMMARY_PROMPT,
  DEFAULT_LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT,
  LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID,
  SUMMARY_TAIL_MESSAGES,
  clampChatSummaryPreviousCount,
  estimateChatSummaryTokens,
  estimateTextTokens,
  normalizeChatSummaryEntries,
  sortChatSummaryEntryIdsByRange,
  DEFAULT_CHAT_SUMMARY_CONTEXT_SOURCES,
  normalizeChatSummaryContextSources,
  type AgentCardContextMode,
  type ChatSummaryContextSources,
  type ChatSummaryEntry,
  type ChatSummaryPromptSettings,
  type ChatSummaryPromptTemplate,
  CHAT_SUMMARY_TIMEFRAME_MAX_LENGTH,
  CHAT_SUMMARY_PRIVATE_NOTE_MAX_LENGTH,
  CHAT_SUMMARY_PRIVATE_NOTES_MAX,
  type ChatSummaryPrivateNote,
  SUMMARY_READ_BEHIND,
  normalizeSummaryReadBehind,
} from "@marinara-engine/shared";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { MacroTextarea } from "../ui/MacroTextarea";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  SemanticSummaryRetrievalControls,
  type SemanticSummaryRetrievalControlField,
} from "./SemanticSummaryRetrievalControls";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { ApiError } from "../../lib/api-client";
import { getTouchReorderDropIndex } from "../../lib/touch-reorder";
import {
  CHAT_SUMMARY_BATCH_MAX_MESSAGES,
  createNextChatSummaryBatchRange,
  inspectChatSummaryBatchRanges,
  orderChatSummaryBatchEntries,
  resolveChatSummaryWriteCoverage,
  sortChatSummaryBatchRanges,
  type ChatSummaryBatchRangeDraft,
  type ChatSummaryBatchRangeError,
  type ChatSummaryBatchEntryRange,
} from "../../lib/chat-summary-batch";
import { privateNoteNames } from "../../lib/chat-summary-private-notes";
import { Spinner } from "../ui/Spinner";
import { SummaryVectorStatus } from "./SummaryVectorStatus";
import { Checkbox } from "../ui/Checkbox";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { OvSeg } from "../overhaul/LoreEntryParts";
import { Select } from "../ui/Select";
import { Tabs } from "../ui/Tabs";

/** First value "Combine older summaries automatically" offers (server: SUMMARY_AUTO_COMBINE.SUGGESTED). */
const AUTO_COMBINE_SUGGESTED = 10;
/** Stable empty list, so the vector count's key doesn't change on every render. */
const EMPTY_SUMMARY_ENTRIES: ChatSummaryEntry[] = [];

/** The Select value for the built-in default prompt, which the settings store as no template. */
const DEFAULT_SUMMARY_TEMPLATE = "__builtin-default__";

interface ChatSummaryPanelProps {
  chatId: string;
  summary: string | null;
  summaryEntries?: ChatSummaryEntry[];
  contextSize: number;
  promptTemplates?: ChatSummaryPromptTemplate[];
  activePromptTemplateId?: string | null;
  longTermMemorySummaryPromptAvailable?: boolean;
  summaryConnectionId?: string | null;
  summaryMaxTokens?: number;
  summaryPreviousCount?: number | null;
  /** Per-chat override for summary headers in the reply prompt; null follows the global default. */
  summaryIncludeHeaders?: boolean | null;
  /** Per-chat override for what summary requests carry (#10946); null follows the global default. */
  summaryContextSources?: ChatSummaryContextSources | null;
  /** Per-chat override for private notes in summaries; null follows the global default. */
  summaryPrivateNotes?: boolean | null;
  /** The chat's characters, for the private-note picker. */
  summaryCharacters?: Array<{ id: string; name: string }>;
  automaticSummaryEnabled?: boolean;
  advancedMemoryEnabled?: boolean;
  semanticSummaryRetrievalEnabled?: boolean;
  semanticSummaryRecentCount?: number;
  semanticSummaryOlderCount?: number;
  semanticSummaryMinSimilarity?: number;
  activeAgentIds?: string[];
  summaryRunInterval?: number;
  /** Newest assistant replies the automatic summary waits behind. Undefined means the default (1). */
  summaryReadBehind?: number;
  /** Per-chat persisted "Hide summarized messages" preference (metadata-backed). Undefined/false means off (opt-in default). */
  hideSummarisedMessages?: boolean;
  /** How many recent messages stay visible when summarised messages are auto-hidden (roleplay tail). Default 10. */
  summaryTailMessages?: number;
  /** "Combine older summaries automatically": combine when there are more entries than this; 0 = off. */
  summaryAutoCombineAbove?: number;
  automaticSummariesAvailable?: boolean;
  totalMessageCount: number;
  summaryInjectionHint?: string | null;
}

type SummarySourceMode = "last" | "range";
type SummaryPromptView = "summary" | "combine" | "notes";
type SummaryBatchRangeStatus = "pending" | "running" | "success" | "failed" | "cancelled";
type SummaryBatchRangeRow = ChatSummaryBatchRangeDraft & {
  status: SummaryBatchRangeStatus;
  error?: string;
  entryId?: string;
};
interface SummaryBatchRunState {
  completed: number;
  total: number;
  currentStart: number | null;
  currentEnd: number | null;
}

const MIN_SUMMARY_MESSAGES = 5;
const MAX_SUMMARY_MESSAGES = CHAT_SUMMARY_BATCH_MAX_MESSAGES;
const SUMMARY_AGENT_ID = "chat-summary";
const DEFAULT_AUTOMATIC_SUMMARY_INTERVAL = 5;
const MIN_AUTOMATIC_SUMMARY_INTERVAL = 1;
const MAX_AUTOMATIC_SUMMARY_INTERVAL = 200;
const SUMMARY_TOKEN_WARNING_THRESHOLD = 1800;
const SUMMARY_HEADING_PATTERN = /^(?:#{1,6}\s*)?(?:\*\*)?([^:\n]{3,80})(?:\*\*)?:\s*$/;
const SUMMARY_BULLET_PATTERN = /^[-*•]\s+/;

function reorderSummaryEntryIdsToGap(
  entries: Array<{ id: string }>,
  sourceIndex: number,
  targetGapIndex: number,
): string[] | null {
  if (sourceIndex < 0 || sourceIndex >= entries.length) return null;
  if (targetGapIndex < 0 || targetGapIndex > entries.length) return null;
  if (targetGapIndex === sourceIndex || targetGapIndex === sourceIndex + 1) return null;
  const next = [...entries];
  const [moved] = next.splice(sourceIndex, 1);
  if (!moved) return null;
  next.splice(targetGapIndex > sourceIndex ? targetGapIndex - 1 : targetGapIndex, 0, moved);
  return next.map((entry) => entry.id);
}

function clampSummaryMaxTokens(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return CHAT_SUMMARY_OUTPUT_TOKENS.DEFAULT;
  return Math.max(CHAT_SUMMARY_OUTPUT_TOKENS.MIN, Math.min(CHAT_SUMMARY_OUTPUT_TOKENS.MAX, Math.trunc(parsed)));
}

interface SummarySection {
  title: string | null;
  lines: string[];
}

function clampSummaryCount(value: number): number {
  return Math.max(MIN_SUMMARY_MESSAGES, Math.min(MAX_SUMMARY_MESSAGES, value));
}

function parsePositiveInteger(value: string): number | null {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function summaryErrorMessage(error: unknown, t: TFunction): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return t("chat.summary.errors.generate");
}

/** The `code` a refused Re-summarize answers with. */
function resummarizeRefusal(error: unknown): unknown {
  return error instanceof ApiError ? (error.payload as { code?: unknown } | undefined)?.code : undefined;
}

function resummarizeErrorMessage(error: unknown, t: TFunction): string {
  switch (resummarizeRefusal(error)) {
    case "changed":
      return t("ui.chat.summaryentryrow.resummarizeChanged");
    case "unsupported":
      return t("ui.chat.summaryentryrow.resummarizeUnsupported");
    case "noMessages":
      return t("ui.chat.summaryentryrow.resummarizeNoMessages");
    case "tooLarge":
      return t("ui.chat.summaryentryrow.resummarizeTooLarge");
    default:
      return summaryErrorMessage(error, t);
  }
}

function summaryBatchRangeErrorMessage(error: ChatSummaryBatchRangeError, t: TFunction): string {
  switch (error) {
    case "missing":
      return t("ui.chat.summarypopover.batchRangeMissing");
    case "invalid":
      return t("ui.chat.summarypopover.batchRangeInvalid");
    case "outside":
      return t("ui.chat.summarypopover.batchRangeOutsideHistory");
    case "tooLarge":
      return t("ui.chat.summarypopover.batchRangeTooLarge", { count: MAX_SUMMARY_MESSAGES });
  }
}

function summaryBatchRangeStatusMessage(status: SummaryBatchRangeStatus, t: TFunction): string {
  switch (status) {
    case "pending":
      return t("ui.chat.summarypopover.batchPending");
    case "running":
      return t("ui.chat.summarypopover.batchRunning");
    case "success":
      return t("ui.chat.summarypopover.batchSucceeded");
    case "failed":
      return t("ui.chat.summarypopover.batchFailed");
    case "cancelled":
      return t("ui.chat.summarypopover.batchCancelled");
  }
}

function clampAutomaticSummaryInterval(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number.parseInt(value, 10) : NaN;
  if (!Number.isFinite(parsed)) return DEFAULT_AUTOMATIC_SUMMARY_INTERVAL;
  return Math.max(MIN_AUTOMATIC_SUMMARY_INTERVAL, Math.min(MAX_AUTOMATIC_SUMMARY_INTERVAL, Math.trunc(parsed)));
}

function formatSummaryHeading(value: string): string {
  return value
    .replace(/^#+\s*/, "")
    .replace(/^\*\*|\*\*$/g, "")
    .trim();
}

function parseSummarySections(value: string): SummarySection[] {
  const sections: SummarySection[] = [];
  let current: SummarySection = { title: null, lines: [] };

  for (const rawLine of value.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      if (current.lines.length > 0 && current.lines[current.lines.length - 1] !== "") {
        current.lines.push("");
      }
      continue;
    }

    const headingMatch = line.match(SUMMARY_HEADING_PATTERN);
    if (headingMatch && !SUMMARY_BULLET_PATTERN.test(line)) {
      if (current.title || current.lines.some(Boolean)) sections.push(current);
      current = { title: formatSummaryHeading(headingMatch[1] ?? line), lines: [] };
      continue;
    }

    current.lines.push(line);
  }

  if (current.title || current.lines.some(Boolean)) sections.push(current);

  if (sections.length === 0 && value.trim()) {
    return [{ title: null, lines: [value.trim()] }];
  }

  return sections;
}

function formatTokenCount(tokens: number): string {
  if (tokens >= 1000) {
    const rounded = Math.round(tokens / 100) / 10;
    return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}k`;
  }
  return String(tokens);
}

function getSummaryEntrySourceLabel(entry: ChatSummaryEntry, t: TFunction): string | null {
  if (entry.rangeStartIndex && entry.rangeEndIndex) {
    return t("chat.summary.source.range", {
      start: entry.rangeStartIndex,
      end: entry.rangeEndIndex,
    });
  }
  if (entry.sourceMode === "last" && entry.messageCount) {
    return t("chat.summary.source.messageCount", { count: entry.messageCount });
  }
  if (entry.sourceMode === "agent") return t("chat.summary.source.agent");
  return null;
}

function getSummaryEntryMetaLine(entry: ChatSummaryEntry, t: TFunction): string {
  return [
    getSummaryEntrySourceLabel(entry, t),
    entry.timeframe?.trim(),
    t("ui.tokens.estimate", { count: entry.tokenEstimate, tokens: formatTokenCount(entry.tokenEstimate) }),
    entry.privateNotes?.length ? t("chat.summary.privateNoteCount", { count: entry.privateNotes.length }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function createBlankManualSummaryEntry(t: TFunction): ChatSummaryEntry {
  const now = new Date().toISOString();
  return {
    id: generateClientId(),
    kind: "rolling",
    origin: "manual",
    title: t("chat.summary.manual"),
    content: "",
    enabled: true,
    sourceMode: "last",
    tokenEstimate: 0,
    createdAt: now,
    updatedAt: now,
  };
}

const EMPTY_SUMMARY_CHARACTERS: Array<{ id: string; name: string }> = [];

/** Chat summaries: create, edit, combine and configure them (the Chat Summary drawer). */
export function ChatSummaryPanel({
  chatId,
  summary,
  summaryEntries,
  contextSize,
  promptTemplates = [],
  activePromptTemplateId = null,
  longTermMemorySummaryPromptAvailable = false,
  summaryConnectionId = null,
  summaryMaxTokens,
  summaryPreviousCount = null,
  summaryIncludeHeaders = null,
  summaryContextSources = null,
  summaryPrivateNotes = null,
  summaryCharacters = EMPTY_SUMMARY_CHARACTERS,
  automaticSummaryEnabled = false,
  advancedMemoryEnabled = false,
  semanticSummaryRetrievalEnabled = false,
  semanticSummaryRecentCount = 2,
  semanticSummaryOlderCount = 3,
  semanticSummaryMinSimilarity = 0.15,
  activeAgentIds = [],
  summaryRunInterval,
  summaryReadBehind,
  hideSummarisedMessages,
  summaryTailMessages,
  summaryAutoCombineAbove = 0,
  automaticSummariesAvailable = true,
  totalMessageCount,
  summaryInjectionHint = null,
}: ChatSummaryPanelProps) {
  const { t: localizeUi } = useUiTranslation();
  const [expandedEntryIds, setExpandedEntryIds] = useState<Set<string>>(() => new Set());
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(() => new Set());
  const [selectionAnchorId, setSelectionAnchorId] = useState<string | null>(null);
  const [selectionChatId, setSelectionChatId] = useState(chatId);
  if (selectionChatId !== chatId) {
    setSelectionChatId(chatId);
    setSelectedEntryIds(new Set());
    setSelectionAnchorId(null);
  }
  const [combiningEntries, setCombiningEntries] = useState(false);
  const [pendingToggleIds, setPendingToggleIds] = useState<Set<string>>(() => new Set());
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [draftEntry, setDraftEntry] = useState<ChatSummaryEntry | null>(null);
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);
  const [summaryPromptView, setSummaryPromptView] = useState<SummaryPromptView>("summary");
  const [combinePromptEditorOpen, setCombinePromptEditorOpen] = useState(false);
  const [showInactiveSummaries, setShowInactiveSummaries] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateNameDraft, setTemplateNameDraft] = useState("");
  const [templatePromptDraft, setTemplatePromptDraft] = useState("");
  const [combinePromptDraft, setCombinePromptDraft] = useState(DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT);
  const [privateNotesPromptEditorOpen, setPrivateNotesPromptEditorOpen] = useState(false);
  // The private-notes prompt as shown: the saved text, or the built-in default, edited in place (#10960).
  const [privateNotesPromptDraft, setPrivateNotesPromptDraft] = useState(DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT);
  const [promptSettingsSaveLocked, setPromptSettingsSaveLocked] = useState(false);
  const summaryPopoverSettings = useUIStore((s) => s.summaryPopoverSettings);
  const setSummaryPopoverSettings = useUIStore((s) => s.setSummaryPopoverSettings);
  const persistedContextSize = summaryPopoverSettings.contextSize ?? contextSize;
  const [localSize, setLocalSize] = useState(String(persistedContextSize || ""));
  const normalizedAutomaticSummaryInterval = clampAutomaticSummaryInterval(summaryRunInterval);
  const normalizedSummaryMaxTokens = clampSummaryMaxTokens(summaryMaxTokens);
  const [automaticIntervalDraft, setAutomaticIntervalDraft] = useState(String(normalizedAutomaticSummaryInterval));
  const normalizedSummaryReadBehind = normalizeSummaryReadBehind(summaryReadBehind);
  const [readBehindDraft, setReadBehindDraft] = useState(String(normalizedSummaryReadBehind));
  const [summaryMaxTokensDraft, setSummaryMaxTokensDraft] = useState(String(normalizedSummaryMaxTokens));
  const sourceMode = summaryPopoverSettings.sourceMode;
  // The remembered range is shared by every chat; one picked in a longer chat would open here as an error.
  const rememberedRange =
    Math.max(summaryPopoverSettings.rangeStart ?? 0, summaryPopoverSettings.rangeEnd ?? 0) <= totalMessageCount
      ? summaryPopoverSettings
      : null;
  const untouchedRangeStart = String(
    rememberedRange?.rangeStart ?? Math.max(1, totalMessageCount - persistedContextSize + 1),
  );
  const untouchedRangeEnd = String(rememberedRange?.rangeEnd ?? Math.max(1, totalMessageCount));
  const [rangeStart, setRangeStart] = useState(untouchedRangeStart);
  const [rangeEnd, setRangeEnd] = useState(untouchedRangeEnd);
  const [batchRanges, setBatchRanges] = useState<SummaryBatchRangeRow[]>(() => [
    {
      id: generateClientId(),
      start: rangeStart,
      end: rangeEnd,
      status: "pending",
    },
  ]);
  const [batchErrorInfoId, setBatchErrorInfoId] = useState<string | null>(null);
  const [batchRun, setBatchRun] = useState<SummaryBatchRunState | null>(null);
  const sizeInputFocused = useRef(false);
  const rangeInputFocused = useRef(false);
  const [rangeInputBlurs, setRangeInputBlurs] = useState(0);
  const rangeTouched = useRef(false);
  const automaticIntervalFocused = useRef(false);
  const readBehindFocused = useRef(false);
  const summaryMaxTokensFocused = useRef(false);
  const combinePromptFocused = useRef(false);
  const privateNotesPromptFocused = useRef(false);
  const privateNotesPromptDraftRef = useRef(DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT);
  const combinePromptDraftRef = useRef(DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT);
  const combinePromptSaveRef = useRef<{ prompt: string; promise: Promise<boolean> } | null>(null);
  const promptSettingsSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const promptSettingsSaveLockedRef = useRef(false);
  const summaryMaxTokensSaveRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const batchAbortControllerRef = useRef<AbortController | null>(null);
  const batchRunTokenRef = useRef(0);
  const batchEntryRangesRef = useRef<ChatSummaryBatchEntryRange[]>([]);
  const generateSummary = useGenerateSummary();
  const updateMeta = useUpdateChatMetadata({ serialize: true });
  const pendingTailSaveRef = useRef<{ chatId: string; promise: Promise<unknown> } | null>(null);
  const latestPreviousSummaryOverrideRef = useRef<{ chatId: string; value: number | null }>({
    chatId,
    value:
      typeof summaryPreviousCount === "number" && Number.isFinite(summaryPreviousCount) ? summaryPreviousCount : null,
  });
  latestPreviousSummaryOverrideRef.current = {
    chatId,
    value:
      typeof summaryPreviousCount === "number" && Number.isFinite(summaryPreviousCount) ? summaryPreviousCount : null,
  };
  const latestIncludeHeadersOverrideRef = useRef<{ chatId: string; value: boolean | null }>({
    chatId,
    value: summaryIncludeHeaders,
  });
  latestIncludeHeadersOverrideRef.current = { chatId, value: summaryIncludeHeaders };
  const latestContextSourcesOverrideRef = useRef<{ chatId: string; value: ChatSummaryContextSources | null }>({
    chatId,
    value: summaryContextSources,
  });
  latestContextSourcesOverrideRef.current = { chatId, value: summaryContextSources };
  const latestPrivateNotesOverrideRef = useRef<{ chatId: string; value: boolean | null }>({
    chatId,
    value: summaryPrivateNotes,
  });
  latestPrivateNotesOverrideRef.current = { chatId, value: summaryPrivateNotes };
  const globalPromptSettings = useChatSummaryPromptSettings();
  const updateGlobalPromptSettings = useUpdateChatSummaryPromptSettings();
  const queryClient = useQueryClient();
  const updateSummaryEntry = useUpdateSummaryEntry();
  const deleteSummaryEntry = useDeleteSummaryEntry();
  const toggleSummaryEntry = useToggleSummaryEntry();
  const keepSummaryEntry = useKeepSummaryEntry();
  const resummarizeSummaryEntry = useResummarizeSummaryEntry();
  const reorderSummaryEntries = useReorderSummaryEntries();
  const entryTextareaRef = useRef<HTMLTextAreaElement>(null);
  const summaryEntryListRef = useRef<HTMLDivElement>(null);
  const [draggingEntryIndex, setDraggingEntryIndex] = useState<number | null>(null);
  const [dragReadyEntryIndex, setDragReadyEntryIndex] = useState<number | null>(null);
  const [summaryDropIndex, setSummaryDropIndex] = useState<number | null>(null);

  const { startBackfill, stopBackfill } = useRollingSummaryBackfill();
  const backfillState = useRollingBackfillStore(
    useShallow(({ chatId, completedBatches, currentRangeEnd, currentRangeStart, status, totalBatches }) => ({
      chatId,
      completedBatches,
      currentRangeEnd,
      currentRangeStart,
      status,
      totalBatches,
    })),
  );

  // Per-chat preference, default off — no global fallback, so one chat never
  // inherits another's setting.
  const hideSummarisedResolved = hideSummarisedMessages === true;
  // Older messages no summary covers yet are still sent past the tail, so say how many (#8831).
  const summaryTail = summaryTailMessages ?? SUMMARY_TAIL_MESSAGES.DEFAULT;
  // Refetched when the tail or what the summaries cover changes.
  const summaryCoverageKey = [
    summaryTail,
    ...(summaryEntries ?? []).map((entry) => `${entry.id}:${entry.enabled}:${entry.messageIds?.length ?? 0}`),
  ].join(",");
  const summaryBacklog =
    useSummaryBacklog(chatId, hideSummarisedResolved && automaticSummariesAvailable, summaryCoverageKey).data
      ?.backlog ?? 0;
  // Summaries whose messages were edited, swiped or deleted since they were written (#10996). Advanced Memory keeps
  // its own summaries, so nothing is checked there.
  const staleEntriesKey = (summaryEntries ?? [])
    .map((entry) => `${entry.id}:${entry.sourceFingerprint ?? ""}:${entry.messageIds?.length ?? 0}`)
    .join(",");
  const staleEntryIds = useSummaryStale(
    chatId,
    !advancedMemoryEnabled && (summaryEntries ?? []).some((entry) => (entry.messageIds?.length ?? 0) > 0),
    staleEntriesKey,
  ).data?.staleEntryIds;
  const staleEntrySet = useMemo(
    () => new Set(advancedMemoryEnabled ? [] : (staleEntryIds ?? [])),
    [advancedMemoryEnabled, staleEntryIds],
  );
  const resummarizingEntryId = resummarizeSummaryEntry.isPending
    ? resummarizeSummaryEntry.variables?.entryId
    : undefined;

  const persistSummaryContextSize = useCallback(
    (size: number) => {
      const clamped = clampSummaryCount(size);
      setSummaryPopoverSettings({ contextSize: clamped });
      if (contextSize !== clamped) {
        updateMeta.mutate({ id: chatId, summaryContextSize: clamped });
      }
    },
    [chatId, contextSize, setSummaryPopoverSettings, updateMeta],
  );

  // Sync local size when the persisted/default context size changes externally.
  useEffect(() => {
    if (!sizeInputFocused.current) {
      setLocalSize(persistedContextSize ? String(persistedContextSize) : "");
    }
  }, [persistedContextSize]);

  // Keep the default custom range aligned to the currently selected "last" window.
  useEffect(() => {
    if (rangeInputFocused.current || sourceMode === "range") return;
    setRangeStart(String(Math.max(1, totalMessageCount - persistedContextSize + 1)));
    setRangeEnd(String(Math.max(1, totalMessageCount)));
  }, [persistedContextSize, sourceMode, totalMessageCount]);

  // The message count can arrive after the window opens, so a range nobody has changed yet follows it.
  // A focused field keeps its value until blur, which runs this again.
  useEffect(() => {
    if (rangeInputFocused.current || rangeTouched.current || sourceMode !== "range") return;
    setRangeStart(untouchedRangeStart);
    setRangeEnd(untouchedRangeEnd);
    setBatchRanges((current) =>
      current.length === 1 && (current[0]!.start !== untouchedRangeStart || current[0]!.end !== untouchedRangeEnd)
        ? [{ ...current[0]!, start: untouchedRangeStart, end: untouchedRangeEnd }]
        : current,
    );
  }, [rangeInputBlurs, sourceMode, untouchedRangeEnd, untouchedRangeStart]);

  // Focus textarea when entering entry edit mode.
  useEffect(() => {
    if (editingEntryId) {
      setTimeout(() => entryTextareaRef.current?.focus(), 50);
    }
  }, [editingEntryId]);

  const normalizedLastSize = clampSummaryCount(parsePositiveInteger(localSize) ?? persistedContextSize ?? 50);
  const normalizedRangeStart = Math.max(1, Math.min(totalMessageCount || 1, parsePositiveInteger(rangeStart) ?? 1));
  const normalizedRangeEnd = Math.max(
    1,
    Math.min(totalMessageCount || 1, parsePositiveInteger(rangeEnd) ?? (totalMessageCount || 1)),
  );
  const rangeLow = Math.min(normalizedRangeStart, normalizedRangeEnd);
  const rangeHigh = Math.max(normalizedRangeStart, normalizedRangeEnd);
  const hasMessages = totalMessageCount > 0;
  const inspectedBatchRanges = useMemo(
    () => inspectChatSummaryBatchRanges(batchRanges, totalMessageCount, MAX_SUMMARY_MESSAGES),
    [batchRanges, totalMessageCount],
  );
  const firstBatchRange = inspectedBatchRanges[0];
  // The server covers (and, when the chat hides summarized messages, hides) a new range entry like Generate.
  const writeScope = useMemo(
    () => resolveChatSummaryWriteCoverage(sourceMode, firstBatchRange),
    [firstBatchRange, sourceMode],
  );
  const lastBatchRange = inspectedBatchRanges[inspectedBatchRanges.length - 1];
  const nextBatchRange = lastBatchRange
    ? createNextChatSummaryBatchRange(lastBatchRange, totalMessageCount)
    : totalMessageCount > 0
      ? { start: "1", end: String(Math.min(totalMessageCount, MAX_SUMMARY_MESSAGES)) }
      : null;
  const batchRangeHasInvalid = inspectedBatchRanges.some((range) => range.error !== null);
  const batchRemainingRanges = batchRanges.filter(
    (range) => range.status === "pending" || range.status === "cancelled",
  );
  const batchFailedRanges = batchRanges.filter((range) => range.status === "failed");
  const batchCompletedRanges = batchRanges.filter((range) => range.status === "success");
  const batchMessageTotal = inspectedBatchRanges.reduce((total, range) => {
    if (range.error !== null || range.normalizedStart === null || range.normalizedEnd === null) return total;
    return total + range.normalizedEnd - range.normalizedStart + 1;
  }, 0);
  const batchHasPriorRun = batchRanges.some((range) => range.status !== "pending");
  const batchRunnableRanges = inspectedBatchRanges.filter((range) => {
    const row = batchRanges.find((candidate) => candidate.id === range.id);
    return row && (row.status === "pending" || row.status === "cancelled" || row.status === "failed");
  });
  const isBatchGenerating = batchRun !== null;
  const globalPromptSettingsReady = globalPromptSettings.isSuccess;
  const canGenerate =
    hasMessages &&
    globalPromptSettingsReady &&
    (sourceMode === "last" || (!batchRangeHasInvalid && batchRunnableRanges.length > 0));
  const displayedRangeStart = firstBatchRange?.normalizedStart ?? rangeLow;
  const displayedRangeEnd = firstBatchRange?.normalizedEnd ?? rangeHigh;
  const sourceSummary =
    sourceMode === "range"
      ? batchRanges.length > 1
        ? localizeUi("chat.summary.source.batchRanges")
        : localizeUi("chat.summary.source.range", { start: displayedRangeStart, end: displayedRangeEnd })
      : localizeUi("chat.summary.source.lastMessages", { count: normalizedLastSize });
  const sourceDetail =
    sourceMode === "range"
      ? batchRanges.length > 1
        ? `${localizeUi("chat.summary.source.selectedMessages", { count: batchMessageTotal })} · ${localizeUi("ui.chat.summarypopover.batchRangeCount", { count: batchRanges.length })}`
        : localizeUi("chat.summary.source.selectedMessages", { count: batchMessageTotal })
      : totalMessageCount > 0
        ? localizeUi("chat.summary.source.usedOfMessages", {
            used: Math.min(normalizedLastSize, totalMessageCount),
            count: totalMessageCount,
          })
        : localizeUi("chat.summary.source.noMessages");
  const globalTemplates = globalPromptSettings.data?.templates ?? [];
  const globalActivePromptTemplateId = globalPromptSettings.data?.activeTemplateId ?? null;
  const globalCombinePrompt = globalPromptSettings.data?.combinePrompt ?? DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT;
  const globalPreviousSummaryCount = clampChatSummaryPreviousCount(globalPromptSettings.data?.previousSummaryCount);
  const globalIncludeSummaryHeaders = globalPromptSettings.data?.includeSummaryHeaders === true;
  const hasChatIncludeHeadersOverride = typeof summaryIncludeHeaders === "boolean";
  const effectiveIncludeSummaryHeaders = hasChatIncludeHeadersOverride
    ? summaryIncludeHeaders === true
    : globalIncludeSummaryHeaders;
  const globalPrivateNotes = globalPromptSettings.data?.privateNotes === true;
  const globalPrivateNotesPrompt = globalPromptSettings.data?.privateNotesPrompt ?? "";
  const hasChatPrivateNotesOverride = typeof summaryPrivateNotes === "boolean";
  const effectivePrivateNotes = hasChatPrivateNotesOverride ? summaryPrivateNotes === true : globalPrivateNotes;
  // With notes off their tab is gone, so the card falls back to the summary prompt.
  const visibleSummaryPromptView: SummaryPromptView =
    summaryPromptView === "notes" && !effectivePrivateNotes ? "summary" : summaryPromptView;
  const globalContextSources = globalPromptSettings.data?.contextSources ?? DEFAULT_CHAT_SUMMARY_CONTEXT_SOURCES;
  const hasChatContextSourcesOverride =
    !!summaryContextSources && typeof summaryContextSources === "object" && !Array.isArray(summaryContextSources);
  const effectiveContextSources = hasChatContextSourcesOverride
    ? normalizeChatSummaryContextSources(summaryContextSources)
    : globalContextSources;
  const hasChatPreviousSummaryOverride =
    typeof summaryPreviousCount === "number" && Number.isFinite(summaryPreviousCount);
  const effectivePreviousSummaryCount = hasChatPreviousSummaryOverride
    ? clampChatSummaryPreviousCount(summaryPreviousCount)
    : globalPreviousSummaryCount;
  const hasGlobalPromptSettings = globalPromptSettings.data?.hasPersistedSettings === true;
  const sourcePromptTemplates = !globalPromptSettingsReady
    ? []
    : hasGlobalPromptSettings
      ? globalTemplates
      : promptTemplates;
  const resolvedActivePromptTemplateId = !globalPromptSettingsReady
    ? null
    : hasGlobalPromptSettings
      ? globalActivePromptTemplateId
      : activePromptTemplateId;
  const normalizedActivePromptTemplateId = resolvedActivePromptTemplateId?.trim() || null;
  const cleanedPromptTemplates = sourcePromptTemplates.filter(
    (template) =>
      typeof template.id === "string" &&
      template.id.trim().length > 0 &&
      typeof template.name === "string" &&
      typeof template.prompt === "string" &&
      template.prompt.trim().length > 0 &&
      template.id.trim() !== LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID,
  );
  const activePromptTemplate = normalizedActivePromptTemplateId
    ? cleanedPromptTemplates.find((template) => template.id === normalizedActivePromptTemplateId)
    : null;
  const isLongTermMemoryPromptSelected =
    longTermMemorySummaryPromptAvailable &&
    normalizedActivePromptTemplateId === LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID;
  const promptTemplateSummary = isLongTermMemoryPromptSelected
    ? localizeUi("chat.summary.template.longTermMemory")
    : (activePromptTemplate?.name ?? localizeUi("ui.chat.summarypopover.builtInDefault"));
  const activeSummaryPrompt = isLongTermMemoryPromptSelected
    ? DEFAULT_LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT
    : (activePromptTemplate?.prompt ?? DEFAULT_CHAT_SUMMARY_PROMPT);
  const readCurrentPromptSettings = useCallback(() => {
    const cached = queryClient.getQueryData<ChatSummaryPromptSettings & { hasPersistedSettings?: boolean }>(
      chatSummaryPromptKeys.settings,
    );
    if (cached?.hasPersistedSettings) {
      return {
        templates: cached.templates,
        activeTemplateId: cached.activeTemplateId?.trim() || null,
        previousSummaryCount: clampChatSummaryPreviousCount(cached.previousSummaryCount),
        includeSummaryHeaders: cached.includeSummaryHeaders === true,
        contextSources: normalizeChatSummaryContextSources(cached.contextSources),
        privateNotes: cached.privateNotes === true,
        privateNotesPrompt: cached.privateNotesPrompt ?? "",
      };
    }
    return {
      templates: cleanedPromptTemplates,
      activeTemplateId: normalizedActivePromptTemplateId,
      previousSummaryCount: globalPreviousSummaryCount,
      includeSummaryHeaders: globalIncludeSummaryHeaders,
      contextSources: globalContextSources,
      privateNotes: globalPrivateNotes,
      privateNotesPrompt: globalPrivateNotesPrompt,
    };
  }, [
    cleanedPromptTemplates,
    globalContextSources,
    globalIncludeSummaryHeaders,
    globalPrivateNotes,
    globalPrivateNotesPrompt,
    globalPreviousSummaryCount,
    normalizedActivePromptTemplateId,
    queryClient,
  ]);

  useEffect(() => {
    if (!combinePromptFocused.current) {
      combinePromptDraftRef.current = globalCombinePrompt;
      setCombinePromptDraft(globalCombinePrompt);
    }
  }, [globalCombinePrompt]);
  useEffect(() => {
    if (!privateNotesPromptFocused.current) {
      const shown = globalPrivateNotesPrompt || DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT;
      privateNotesPromptDraftRef.current = shown;
      setPrivateNotesPromptDraft(shown);
    }
  }, [globalPrivateNotesPrompt]);
  const isEditingExistingTemplate = !!editingTemplateId;
  const hasTemplateDraft = templateNameDraft.trim().length > 0 && templatePromptDraft.trim().length > 0;
  const displayEntries = useMemo(
    () =>
      normalizeChatSummaryEntries(summaryEntries, {
        legacySummary: summary,
      }),
    [summary, summaryEntries],
  );
  const enabledEntryCount = displayEntries.filter((entry) => entry.enabled).length;
  const inactiveEntryCount = displayEntries.length - enabledEntryCount;
  const visiblePersistedEntries = useMemo(
    () => (showInactiveSummaries ? displayEntries : displayEntries.filter((entry) => entry.enabled)),
    [displayEntries, showInactiveSummaries],
  );
  const selectedEntries = useMemo(
    () => visiblePersistedEntries.filter((entry) => selectedEntryIds.has(entry.id)),
    [selectedEntryIds, visiblePersistedEntries],
  );
  useEffect(() => {
    setSelectedEntryIds((current) => {
      const visibleIds = new Set(visiblePersistedEntries.map((entry) => entry.id));
      const next = new Set([...current].filter((id) => visibleIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [visiblePersistedEntries]);
  // Until it is saved, a new written summary follows the Summary Scope, so a refused range can be changed.
  const shownDraftEntry = useMemo(
    () =>
      draftEntry && !displayEntries.some((entry) => entry.id === draftEntry.id)
        ? { ...draftEntry, ...writeScope.coverage }
        : draftEntry,
    [displayEntries, draftEntry, writeScope.coverage],
  );
  const visibleEntries = useMemo(() => {
    if (!shownDraftEntry || visiblePersistedEntries.some((entry) => entry.id === shownDraftEntry.id)) {
      return visiblePersistedEntries;
    }
    return [...visiblePersistedEntries, shownDraftEntry];
  }, [shownDraftEntry, visiblePersistedEntries]);
  // Active Context's Open (#11136): show the asked-for entry opened, also when this panel was already open.
  const summaryEntryRequest = useUIStore((s) => s.chatSummaryEntryRequest);
  const summaryEntryScrollTimer = useRef<number | null>(null);
  useEffect(() => {
    if (summaryEntryRequest?.chatId !== chatId) return;
    const entry = displayEntries.find((candidate) => candidate.id === summaryEntryRequest.entryId);
    // Entries still loading: wait for them. Loaded without it (deleted since): drop the request.
    if (!entry && displayEntries.length === 0) return;
    useUIStore.getState().consumeChatSummaryEntryRequest();
    if (!entry) return;
    if (!entry.enabled) setShowInactiveSummaries(true);
    setExpandedEntryIds((current) => new Set(current).add(entry.id));
    // After the drawer has scrolled to this section and the row has rendered opened. The request is already
    // consumed, so a re-render must not cancel this; a newer request or leaving the panel does.
    if (summaryEntryScrollTimer.current !== null) window.clearTimeout(summaryEntryScrollTimer.current);
    summaryEntryScrollTimer.current = window.setTimeout(() => {
      summaryEntryScrollTimer.current = null;
      summaryEntryListRef.current
        ?.querySelector(`[data-summary-entry-id="${CSS.escape(entry.id)}"]`)
        ?.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 250);
  }, [chatId, displayEntries, summaryEntryRequest]);
  useEffect(
    () => () => {
      if (summaryEntryScrollTimer.current !== null) window.clearTimeout(summaryEntryScrollTimer.current);
      summaryEntryScrollTimer.current = null;
    },
    [chatId],
  );
  const enabledTokenEstimate = displayEntries.reduce(
    (total, entry) => (entry.enabled ? total + entry.tokenEstimate : total),
    0,
  );
  const hasPersistedEntries = displayEntries.length > 0;
  const hasEntries = visibleEntries.length > 0;
  const allVisibleEntriesHidden = hasPersistedEntries && !hasEntries;
  const allEntriesDisabled = hasPersistedEntries && enabledEntryCount === 0;
  const showSummaryInjectionHint = enabledEntryCount > 0 && !!summaryInjectionHint;
  const tokenWarning = enabledTokenEstimate > SUMMARY_TOKEN_WARNING_THRESHOLD;
  const bulkTogglePending =
    toggleSummaryEntry.isPending &&
    toggleSummaryEntry.variables?.operation === "toggle" &&
    Array.isArray(toggleSummaryEntry.variables.entryIds);
  const entryMutationPending =
    bulkTogglePending ||
    updateSummaryEntry.isPending ||
    deleteSummaryEntry.isPending ||
    reorderSummaryEntries.isPending ||
    isBatchGenerating;
  const selectedActionPending =
    entryMutationPending || toggleSummaryEntry.isPending || combiningEntries || generateSummary.isPending;
  const automaticSummariesOn = automaticSummaryEnabled;
  // Summaries run on the agents default, else the chat's Model (resolveChatSummaryConnection).
  const { data: chat } = useChat(chatId);
  const selectedSummaryConnectionId =
    typeof summaryConnectionId === "string" && summaryConnectionId.trim() ? summaryConnectionId.trim() : "";

  useEffect(() => {
    if (!automaticIntervalFocused.current) {
      setAutomaticIntervalDraft(String(normalizedAutomaticSummaryInterval));
    }
  }, [normalizedAutomaticSummaryInterval]);

  useEffect(() => {
    if (!readBehindFocused.current) {
      setReadBehindDraft(String(normalizedSummaryReadBehind));
    }
  }, [normalizedSummaryReadBehind]);

  useEffect(() => {
    if (!summaryMaxTokensFocused.current) {
      setSummaryMaxTokensDraft(String(normalizedSummaryMaxTokens));
    }
  }, [normalizedSummaryMaxTokens]);

  const persistAutomaticSummaryInterval = useCallback(
    (value: number) => {
      const clamped = clampAutomaticSummaryInterval(value);
      setAutomaticIntervalDraft(String(clamped));
      updateMeta.mutate({ id: chatId, summaryRunInterval: clamped });
    },
    [chatId, updateMeta],
  );

  const persistSummaryReadBehind = useCallback(
    (value: string) => {
      const clamped = normalizeSummaryReadBehind(value);
      setReadBehindDraft(String(clamped));
      if (clamped !== normalizedSummaryReadBehind) {
        updateMeta.mutate({ id: chatId, summaryReadBehind: clamped });
      }
    },
    [chatId, normalizedSummaryReadBehind, updateMeta],
  );

  const handleAutomaticSummaryToggle = useCallback(
    (checked: boolean) => {
      updateMeta.mutate({
        id: chatId,
        automaticSummaryEnabled: checked,
        activeAgentIds: activeAgentIds.filter((agentId) => agentId !== SUMMARY_AGENT_ID),
        summaryRunInterval: normalizedAutomaticSummaryInterval,
      });
    },
    [activeAgentIds, chatId, normalizedAutomaticSummaryInterval, updateMeta],
  );

  const handleSummaryConnectionChange = useCallback(
    (connectionId: string | null) => {
      updateMeta.mutate({
        id: chatId,
        summaryConnectionId: connectionId,
      });
    },
    [chatId, updateMeta],
  );

  const persistSummaryMaxTokens = useCallback(
    async (value: string) => {
      const clamped = clampSummaryMaxTokens(value || CHAT_SUMMARY_OUTPUT_TOKENS.DEFAULT);
      setSummaryMaxTokensDraft(String(clamped));
      if (normalizedSummaryMaxTokens !== clamped) {
        const key = String(clamped);
        if (summaryMaxTokensSaveRef.current?.key === key) {
          await summaryMaxTokensSaveRef.current.promise;
          return;
        }
        const promise = updateMeta
          .mutateAsync({
            id: chatId,
            summaryMaxTokens: clamped,
          })
          .then(() => undefined)
          .catch((error) => {
            toast.error(localizeUi("ui.chat.summarypopover.couldNotSaveSummaryOutputSize"));
            throw error;
          })
          .finally(() => {
            if (summaryMaxTokensSaveRef.current?.promise === promise) {
              summaryMaxTokensSaveRef.current = null;
            }
          });
        summaryMaxTokensSaveRef.current = { key, promise };
        await promise;
      }
    },
    [chatId, normalizedSummaryMaxTokens, updateMeta, localizeUi],
  );

  const handleSourceModeChange = useCallback(
    (mode: SummarySourceMode) => {
      if (mode === sourceMode) return;
      if (mode === "range") {
        // A fresh range is untouched, so a message count that arrives later still moves it.
        rangeTouched.current = false;
        setRangeStart(String(rangeLow));
        setRangeEnd(String(rangeHigh));
        setBatchRanges([
          {
            id: generateClientId(),
            start: String(rangeLow),
            end: String(rangeHigh),
            status: "pending",
          },
        ]);
        batchEntryRangesRef.current = [];
        // Until the chat's count arrives, totalMessageCount is only the loaded messages. Forget the remembered
        // range instead, so the untouched range follows the Last window to the real count.
        const countKnown = queryClient.getQueryData<{ count: number }>(chatKeys.messageCount(chatId)) !== undefined;
        setSummaryPopoverSettings({
          sourceMode: mode,
          rangeStart: countKnown ? rangeLow : null,
          rangeEnd: countKnown ? rangeHigh : null,
        });
        return;
      }
      setSummaryPopoverSettings({ sourceMode: mode });
    },
    [chatId, queryClient, rangeHigh, rangeLow, setSummaryPopoverSettings, sourceMode],
  );

  const handleBatchRangeChange = useCallback(
    (rangeId: string, field: "start" | "end", value: string) => {
      rangeTouched.current = true;
      setBatchRanges((current) =>
        current.map((range) =>
          range.id === rangeId
            ? {
                ...range,
                [field]: value,
                status: range.status === "running" ? range.status : "pending",
                error: undefined,
              }
            : range,
        ),
      );
      if (batchRanges[0]?.id !== rangeId) return;
      if (field === "start") setRangeStart(value);
      else setRangeEnd(value);
      const parsed = Number(value);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= totalMessageCount) {
        setSummaryPopoverSettings(field === "start" ? { rangeStart: parsed } : { rangeEnd: parsed });
      }
    },
    [batchRanges, setSummaryPopoverSettings, totalMessageCount],
  );

  const handleAddBatchRange = useCallback(() => {
    const previous = inspectedBatchRanges[inspectedBatchRanges.length - 1];
    if (!previous) return;
    const next = createNextChatSummaryBatchRange(previous, totalMessageCount);
    if (!next) return;
    rangeTouched.current = true;
    setBatchRanges((current) => [
      ...current,
      {
        id: generateClientId(),
        ...next,
        status: "pending",
      },
    ]);
  }, [inspectedBatchRanges, totalMessageCount]);

  const handleRemoveBatchRange = useCallback((rangeId: string) => {
    setBatchRanges((current) => (current.length > 1 ? current.filter((range) => range.id !== rangeId) : current));
  }, []);

  const handleClearCompletedRanges = useCallback(() => {
    setBatchRanges((current) => {
      const remaining = current.filter((range) => range.status !== "success");
      return remaining.length > 0
        ? remaining
        : [
            {
              id: generateClientId(),
              start: "1",
              end: String(Math.max(1, Math.min(totalMessageCount, MAX_SUMMARY_MESSAGES))),
              status: "pending",
            },
          ];
    });
    batchEntryRangesRef.current = batchEntryRangesRef.current.filter(
      (entry) => !batchRanges.some((range) => range.status === "success" && range.entryId === entry.id),
    );
  }, [batchRanges, totalMessageCount]);

  const handleClearExtraRanges = useCallback(() => {
    setBatchRanges((current) => {
      const [kept] = current;
      if (!kept) return current;
      batchEntryRangesRef.current = batchEntryRangesRef.current.filter((entry) => entry.id === kept.entryId);
      return [kept];
    });
    setBatchErrorInfoId(null);
  }, []);

  const handleCancelBatch = useCallback(() => {
    batchAbortControllerRef.current?.abort();
  }, []);

  const handleBatchGenerate = useCallback(
    async (mode: "all" | "remaining" | "failed") => {
      if (isBatchGenerating || !globalPromptSettingsReady) return;
      const selected = inspectedBatchRanges.filter((inspection) => {
        if (inspection.error !== null) return false;
        const row = batchRanges.find((candidate) => candidate.id === inspection.id);
        if (!row) return false;
        if (mode === "failed") return row.status === "failed";
        if (mode === "remaining") return row.status === "pending" || row.status === "cancelled";
        return row.status !== "success";
      });
      if (selected.length === 0) return;
      rangeTouched.current = true;

      try {
        await persistSummaryMaxTokens(summaryMaxTokensDraft);
      } catch {
        return;
      }

      const controller = new AbortController();
      const runToken = batchRunTokenRef.current + 1;
      batchRunTokenRef.current = runToken;
      const ordered = sortChatSummaryBatchRanges(
        selected
          .filter(
            (range): range is typeof range & { normalizedStart: number; normalizedEnd: number } =>
              range.normalizedStart !== null && range.normalizedEnd !== null,
          )
          .map((range) => ({ ...range, start: range.normalizedStart, end: range.normalizedEnd })),
      );
      const selectedIds = new Set(ordered.map((range) => range.id));
      batchAbortControllerRef.current = controller;
      setBatchRun({ completed: 0, total: ordered.length, currentStart: null, currentEnd: null });

      let completed = 0;
      let succeeded = 0;
      let latestEntryIds: string[] | null = null;
      try {
        for (const range of ordered) {
          if (controller.signal.aborted || batchRunTokenRef.current !== runToken) break;
          setBatchRanges((current) =>
            current.map((row) => (row.id === range.id ? { ...row, status: "running", error: undefined } : row)),
          );
          setBatchRun({
            completed,
            total: ordered.length,
            currentStart: range.normalizedStart,
            currentEnd: range.normalizedEnd,
          });

          try {
            const result = await generateSummary.mutateAsync({
              chatId,
              rangeStartIndex: range.normalizedStart,
              rangeEndIndex: range.normalizedEnd,
              promptTemplateId: normalizedActivePromptTemplateId,
              signal: controller.signal,
            });
            if (controller.signal.aborted || batchRunTokenRef.current !== runToken) break;
            const createdEntry = result.entry;
            if (!createdEntry?.id) throw new Error(localizeUi("chat.summary.errors.generate"));
            latestEntryIds = result.entries.map((entry) => entry.id);
            batchEntryRangesRef.current = [
              ...batchEntryRangesRef.current.filter((entry) => entry.id !== createdEntry.id),
              {
                id: createdEntry.id,
                start: range.normalizedStart,
                end: range.normalizedEnd,
              },
            ];
            setBatchRanges((current) =>
              current.map((row) =>
                row.id === range.id ? { ...row, status: "success", entryId: createdEntry.id, error: undefined } : row,
              ),
            );
            setExpandedEntryIds((current) => new Set(current).add(createdEntry.id));
            setEditingEntryId(null);
            setDraftEntry(null);
            completed += 1;
            succeeded += 1;
          } catch (error) {
            if (controller.signal.aborted || batchRunTokenRef.current !== runToken) break;
            setBatchRanges((current) =>
              current.map((row) =>
                row.id === range.id ? { ...row, status: "failed", error: summaryErrorMessage(error, localizeUi) } : row,
              ),
            );
            completed += 1;
          }
        }

        // Say it's done and where the new entries are (QC panel 7 p11-12: the run ended without a word).
        if (succeeded > 0 && batchRunTokenRef.current === runToken && !controller.signal.aborted) {
          toast.success(localizeUi("ui.chat.summarypopover.summariesAdded", { count: succeeded }));
        }

        if (controller.signal.aborted && batchRunTokenRef.current === runToken) {
          setBatchRanges((current) =>
            current.map((row) =>
              selectedIds.has(row.id) && (row.status === "running" || row.status === "pending")
                ? { ...row, status: "cancelled" }
                : row,
            ),
          );
        }

        if (latestEntryIds && batchRunTokenRef.current === runToken && !controller.signal.aborted) {
          const reorderedEntryIds = orderChatSummaryBatchEntries(latestEntryIds, batchEntryRangesRef.current);
          if (reorderedEntryIds.some((entryId, index) => entryId !== latestEntryIds![index])) {
            try {
              await reorderSummaryEntries.mutateAsync({ chatId, entryIds: reorderedEntryIds });
            } catch {
              toast.error(localizeUi("ui.chat.summarypopover.couldNotReorderSummaryEntries"));
            }
          }
        }
      } finally {
        if (batchRunTokenRef.current === runToken) {
          batchAbortControllerRef.current = null;
          setBatchRun(null);
        }
      }
    },
    [
      batchRanges,
      chatId,
      generateSummary,
      globalPromptSettingsReady,
      inspectedBatchRanges,
      isBatchGenerating,
      localizeUi,
      normalizedActivePromptTemplateId,
      persistSummaryMaxTokens,
      reorderSummaryEntries,
      summaryMaxTokensDraft,
    ],
  );

  const handleGenerate = useCallback(async () => {
    if (!canGenerate) return;
    if (sourceMode === "range") {
      await handleBatchGenerate("all");
      return;
    }
    try {
      await persistSummaryMaxTokens(summaryMaxTokensDraft);
    } catch {
      return;
    }
    // The server hides the tail-excluded subset itself (when the chat opts in)
    // and the generate-summary mutation refreshes the message list, so there is
    // no separate client-side hide to keep in sync.
    setLocalSize(String(normalizedLastSize));
    persistSummaryContextSize(normalizedLastSize);
    generateSummary.mutate(
      { chatId, contextSize: normalizedLastSize, promptTemplateId: normalizedActivePromptTemplateId },
      {
        onSuccess: (data) => {
          if (data.entry?.id) {
            const newId = data.entry.id;
            setExpandedEntryIds((current) => new Set(current).add(newId));
            // The list sits below the prompt editor, so bring the new summary into view (QC panel 8, p11-22).
            window.setTimeout(() => {
              document
                .querySelector<HTMLElement>(`[data-summary-entry-id="${CSS.escape(newId)}"]`)
                ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
            }, 150);
          }
          setEditingEntryId(null);
          setDraftEntry(null);
          toast.success(localizeUi("ui.chat.summarypopover.summariesAdded", { count: 1 }));
        },
        onError: (error) => toast.error(summaryErrorMessage(error, localizeUi)),
      },
    );
  }, [
    canGenerate,
    chatId,
    generateSummary,
    normalizedLastSize,
    persistSummaryContextSize,
    sourceMode,
    normalizedActivePromptTemplateId,
    persistSummaryMaxTokens,
    summaryMaxTokensDraft,
    localizeUi,
    handleBatchGenerate,
  ]);

  const handleBackfill = useCallback(async () => {
    if (!globalPromptSettingsReady) return;
    try {
      await persistSummaryMaxTokens(summaryMaxTokensDraft);
    } catch {
      return;
    }
    startBackfill({
      chatId,
      summaryEntries: displayEntries,
      batchSize: normalizedAutomaticSummaryInterval,
      maxMessagesPerBatch: persistedContextSize,
      promptTemplateId: normalizedActivePromptTemplateId,
    });
  }, [
    normalizedActivePromptTemplateId,
    chatId,
    displayEntries,
    globalPromptSettingsReady,
    normalizedAutomaticSummaryInterval,
    persistedContextSize,
    persistSummaryMaxTokens,
    startBackfill,
    summaryMaxTokensDraft,
  ]);

  const handleToggleExpanded = useCallback((entryId: string) => {
    setExpandedEntryIds((current) => {
      const next = new Set(current);
      if (next.has(entryId)) {
        next.delete(entryId);
      } else {
        next.add(entryId);
      }
      return next;
    });
  }, []);

  const handleToggleSelected = useCallback(
    (entryId: string, shiftKey: boolean) => {
      const targetIndex = visiblePersistedEntries.findIndex((entry) => entry.id === entryId);
      if (targetIndex < 0) return;
      const anchorIndex = visiblePersistedEntries.findIndex((entry) => entry.id === selectionAnchorId);
      setSelectedEntryIds((current) => {
        const next = new Set(current);
        const select = !current.has(entryId);
        const start = shiftKey && anchorIndex >= 0 ? Math.min(anchorIndex, targetIndex) : targetIndex;
        const end = shiftKey && anchorIndex >= 0 ? Math.max(anchorIndex, targetIndex) : targetIndex;
        for (let index = start; index <= end; index += 1) {
          const id = visiblePersistedEntries[index]!.id;
          if (select) next.add(id);
          else next.delete(id);
        }
        return next;
      });
      if (!shiftKey || anchorIndex < 0) setSelectionAnchorId(entryId);
    },
    [selectionAnchorId, visiblePersistedEntries],
  );

  const handleToggleSelectAllEntries = useCallback(() => {
    setSelectionAnchorId(null);
    setSelectedEntryIds((current) =>
      visiblePersistedEntries.every((entry) => current.has(entry.id))
        ? new Set()
        : new Set(visiblePersistedEntries.map((entry) => entry.id)),
    );
  }, [visiblePersistedEntries]);

  const commitSummaryEntryReorder = useCallback(
    async (sourceIndex: number, targetGapIndex: number) => {
      const entryIds = reorderSummaryEntryIdsToGap(displayEntries, sourceIndex, targetGapIndex);
      if (!entryIds) return;
      try {
        await reorderSummaryEntries.mutateAsync({ chatId, entryIds });
      } catch {
        toast.error(localizeUi("ui.chat.summarypopover.couldNotReorderSummaryEntries"));
      }
    },
    [chatId, displayEntries, localizeUi, reorderSummaryEntries],
  );

  const hasRangedEntries = useMemo(
    () => displayEntries.some((entry) => entry.rangeStartIndex !== undefined || entry.rangeEndIndex !== undefined),
    [displayEntries],
  );
  const sortedByRangeEntryIds = useMemo(() => sortChatSummaryEntryIdsByRange(displayEntries), [displayEntries]);
  const handleSortEntriesByRange = useCallback(async () => {
    if (!sortedByRangeEntryIds) return;
    try {
      await reorderSummaryEntries.mutateAsync({ chatId, entryIds: sortedByRangeEntryIds });
    } catch {
      toast.error(localizeUi("ui.chat.summarypopover.couldNotReorderSummaryEntries"));
    }
  }, [chatId, localizeUi, reorderSummaryEntries, sortedByRangeEntryIds]);

  const handleSummaryDragStart = useCallback((entryIndex: number, event: ReactDragEvent) => {
    setDraggingEntryIndex(entryIndex);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(entryIndex));
  }, []);

  const handleSummaryDragOver = useCallback((entryIndex: number, event: ReactDragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    const rect = event.currentTarget.getBoundingClientRect();
    setSummaryDropIndex(event.clientY < rect.top + rect.height / 2 ? entryIndex : entryIndex + 1);
  }, []);

  const finishSummaryDrag = useCallback(() => {
    setDraggingEntryIndex(null);
    setDragReadyEntryIndex(null);
    setSummaryDropIndex(null);
  }, []);

  const handleSummaryDrop = useCallback(
    (event: ReactDragEvent) => {
      event.preventDefault();
      const sourceIndex = draggingEntryIndex;
      const targetGapIndex = summaryDropIndex;
      finishSummaryDrag();
      if (sourceIndex === null || targetGapIndex === null) return;
      void commitSummaryEntryReorder(sourceIndex, targetGapIndex);
    },
    [commitSummaryEntryReorder, draggingEntryIndex, finishSummaryDrag, summaryDropIndex],
  );

  const handleSummaryContainerDragOver = useCallback(
    (event: ReactDragEvent) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const root = summaryEntryListRef.current;
      if (!root || displayEntries.length === 0) {
        setSummaryDropIndex(displayEntries.length);
        return;
      }
      const rows = Array.from(root.querySelectorAll<HTMLElement>('[data-touch-reorder-item="summary-entry"]'));
      const firstRow = rows[0];
      const lastRow = rows[rows.length - 1];
      if (firstRow && event.clientY < firstRow.getBoundingClientRect().top) {
        setSummaryDropIndex(0);
      } else if (lastRow && event.clientY > lastRow.getBoundingClientRect().bottom) {
        setSummaryDropIndex(displayEntries.length);
      }
    },
    [displayEntries.length],
  );

  const moveSummaryEntryByOffset = useCallback(
    (entryIndex: number, offset: number) => {
      const targetIndex = entryIndex + offset;
      if (targetIndex < 0 || targetIndex >= displayEntries.length) return;
      void commitSummaryEntryReorder(entryIndex, offset < 0 ? targetIndex : targetIndex + 1);
    },
    [commitSummaryEntryReorder, displayEntries.length],
  );

  const { startTouchDrag: startSummaryEntryTouchDrag } = useTouchFolderDrag({
    onActivate: (entryId) => {
      const entryIndex = displayEntries.findIndex((entry) => entry.id === entryId);
      if (entryIndex < 0) return;
      setDraggingEntryIndex(entryIndex);
      setDragReadyEntryIndex(entryIndex);
    },
    onDrop: (entryId, x, y) => {
      const sourceIndex = displayEntries.findIndex((entry) => entry.id === entryId);
      const targetGapIndex = getTouchReorderDropIndex({
        x,
        y,
        itemSelector: '[data-touch-reorder-item="summary-entry"]',
        rootSelector: "[data-summary-entry-root]",
        itemCount: displayEntries.length,
      });
      finishSummaryDrag();
      if (sourceIndex < 0 || targetGapIndex === null) return;
      void commitSummaryEntryReorder(sourceIndex, targetGapIndex);
    },
    onCancel: finishSummaryDrag,
  });

  const handleCombineSelected = useCallback(async () => {
    if (selectedEntries.length < 2 || generateSummary.isPending || isBatchGenerating || bulkTogglePending) return;
    try {
      await persistSummaryMaxTokens(summaryMaxTokensDraft);
    } catch {
      return;
    }
    setCombiningEntries(true);
    generateSummary.mutate(
      {
        chatId,
        summaryEntryIds: selectedEntries.map((entry) => entry.id),
        promptTemplateId: normalizedActivePromptTemplateId,
      },
      {
        onSuccess: (data) => {
          setSelectedEntryIds(new Set());
          setShowInactiveSummaries(true);
          setSelectionAnchorId(null);
          const entryId = data.entry?.id;
          if (entryId) setExpandedEntryIds((current) => new Set(current).add(entryId));
        },
        onError: (error) => toast.error(summaryErrorMessage(error, localizeUi)),
        onSettled: () => setCombiningEntries(false),
      },
    );
  }, [
    chatId,
    generateSummary,
    localizeUi,
    normalizedActivePromptTemplateId,
    persistSummaryMaxTokens,
    selectedEntries,
    summaryMaxTokensDraft,
    isBatchGenerating,
    bulkTogglePending,
  ]);

  const handleStartEditEntry = useCallback((entry: ChatSummaryEntry) => {
    setEditingEntryId(entry.id);
    setDraftEntry({ ...entry });
    setExpandedEntryIds((current) => new Set(current).add(entry.id));
  }, []);

  const handleCreateManualEntry = useCallback(() => {
    // In Range scope a written summary covers the first range; an invalid range stops it, as it stops Generate.
    if (writeScope.error) {
      toast.error(summaryBatchRangeErrorMessage(writeScope.error, localizeUi));
      return;
    }
    const entry = createBlankManualSummaryEntry(localizeUi);
    setEditingEntryId(entry.id);
    setDraftEntry(entry);
    setExpandedEntryIds((current) => new Set(current).add(entry.id));
  }, [localizeUi, writeScope.error]);

  const handleCancelEditEntry = useCallback(() => {
    setEditingEntryId(null);
    setDraftEntry(null);
  }, []);

  const handleSaveEntry = useCallback(
    async (entry: ChatSummaryEntry) => {
      const content = entry.content.trim();
      const title = entry.title.trim() || localizeUi("chat.summary.manual");
      const privateNotes = (entry.privateNotes ?? [])
        .map((note) => ({ ...note, text: note.text.trim() }))
        .filter((note) => note.text);
      if (!content && privateNotes.length === 0) {
        toast.error(localizeUi("ui.chat.summarypopover.summaryContentIsRequired"));
        return;
      }
      if (privateNotes.some((note) => note.characterIds.length === 0)) {
        toast.error(localizeUi("ui.chat.summaryentryeditor.privateNoteNeedsCharacter"));
        return;
      }
      const existingEntry = displayEntries.find((candidate) => candidate.id === entry.id);
      if (!existingEntry && writeScope.error) {
        toast.error(summaryBatchRangeErrorMessage(writeScope.error, localizeUi));
        return;
      }
      const entryPayload = existingEntry
        ? {
            id: entry.id,
            title,
            // "" clears a timeframe: the server keeps fields a replace leaves out.
            timeframe: entry.timeframe?.trim() ?? "",
            content,
            // [] clears the notes, for the same reason.
            privateNotes,
            tokenEstimate: estimateChatSummaryTokens(content),
          }
        : {
            ...entry,
            ...writeScope.coverage,
            title,
            content,
            privateNotes,
            tokenEstimate: estimateChatSummaryTokens(content),
          };
      try {
        await updateSummaryEntry.mutateAsync({
          chatId,
          entry: entryPayload,
        });
        setEditingEntryId(null);
        setDraftEntry(null);
      } catch (error) {
        // The server refuses a range it can't cover (say, every message in it is already hidden); say why.
        const refusal = error instanceof ApiError ? (error.payload as { code?: unknown } | undefined)?.code : undefined;
        toast.error(
          refusal === "hidden"
            ? localizeUi("ui.chat.summarypopover.batchRangeAllHidden")
            : refusal === "invalid" || refusal === "outside" || refusal === "tooLarge"
              ? summaryBatchRangeErrorMessage(refusal, localizeUi)
              : localizeUi("ui.chat.summarypopover.couldNotSaveSummaryEntry"),
        );
      }
    },
    [chatId, displayEntries, updateSummaryEntry, localizeUi, writeScope],
  );

  const handleToggleEntry = useCallback(
    async (entry: ChatSummaryEntry, enabled: boolean) => {
      if (bulkTogglePending) return;
      setPendingToggleIds((current) => new Set(current).add(entry.id));
      try {
        await toggleSummaryEntry.mutateAsync({ chatId, entryId: entry.id, enabled });
      } catch {
        toast.error(localizeUi("ui.chat.summarypopover.couldNotUpdateSummaryEntry"));
      } finally {
        setPendingToggleIds((current) => {
          const next = new Set(current);
          next.delete(entry.id);
          return next;
        });
      }
    },
    [chatId, bulkTogglePending, toggleSummaryEntry, localizeUi],
  );

  const handleToggleSelectedEntries = useCallback(
    async (enabled: boolean) => {
      if (selectedActionPending) return;
      const entryIds = selectedEntries.filter((entry) => entry.enabled !== enabled).map((entry) => entry.id);
      if (entryIds.length === 0) return;
      setPendingToggleIds(new Set(entryIds));
      try {
        await toggleSummaryEntry.mutateAsync({ chatId, entryIds, enabled });
      } catch {
        toast.error(localizeUi("ui.chat.summarypopover.couldNotUpdateSummaryEntries"));
      } finally {
        setPendingToggleIds(new Set());
      }
    },
    [chatId, selectedEntries, selectedActionPending, toggleSummaryEntry, localizeUi],
  );

  const handleToggleAllEntries = useCallback(async () => {
    const nextEnabled = enabledEntryCount === 0;
    const entriesToUpdate = displayEntries.filter((entry) => entry.enabled !== nextEnabled);
    if (entriesToUpdate.length === 0) return;

    try {
      await toggleSummaryEntry.mutateAsync({
        chatId,
        entryIds: entriesToUpdate.map((entry) => entry.id),
        enabled: nextEnabled,
      });
      if (nextEnabled) setShowInactiveSummaries(false);
    } catch {
      toast.error(localizeUi("ui.chat.summarypopover.couldNotUpdateSummaryEntries"));
    }
  }, [chatId, displayEntries, enabledEntryCount, toggleSummaryEntry, localizeUi]);

  const handleDeleteEntry = useCallback(
    async (entry: ChatSummaryEntry) => {
      const confirmed = await showConfirmDialog({
        title: localizeUi("ui.chat.summarypopover.deleteSummaryEntry"),
        message: localizeUi("chat.summary.deleteEntryConfirmation", {
          title: entry.title,
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        cancelLabel: localizeUi("chat.delete.dialog.cancel"),
        tone: "destructive",
      });
      if (!confirmed) return;
      // The server unhides the messages this entry covered (minus any still
      // covered by another enabled entry) as part of the delete, so deletion and
      // visibility restoration succeed or fail together — no orphaned hidden
      // messages on the client side.
      try {
        await deleteSummaryEntry.mutateAsync({ chatId, entryId: entry.id });
      } catch {
        toast.error(localizeUi("ui.chat.summarypopover.couldNotDeleteSummaryEntry"));
        return;
      }
      if (editingEntryId === entry.id) handleCancelEditEntry();
      setExpandedEntryIds((current) => {
        const next = new Set(current);
        next.delete(entry.id);
        return next;
      });
    },
    [chatId, deleteSummaryEntry, editingEntryId, handleCancelEditEntry, localizeUi],
  );

  const handleKeepEntry = useCallback(
    async (entry: ChatSummaryEntry) => {
      try {
        await keepSummaryEntry.mutateAsync({ chatId, entryId: entry.id });
      } catch {
        toast.error(localizeUi("ui.chat.summarypopover.couldNotUpdateSummaryEntries"));
      }
    },
    [chatId, keepSummaryEntry, localizeUi],
  );

  const resummarizeStartedRef = useRef(false);
  const handleResummarizeEntry = useCallback(
    async (entry: ChatSummaryEntry) => {
      // Without the prompt settings the server would fall back to the chat's own prompt instead of the active one.
      if (!globalPromptSettingsReady || resummarizeStartedRef.current) return;
      // Set before the first wait: the buttons only disable once the request starts, after the confirm and the save.
      resummarizeStartedRef.current = true;
      try {
        // A hand edit is the one thing Re-summarize loses, so only then does it ask first.
        const confirmReplacingHandEdits = () =>
          showConfirmDialog({
            title: localizeUi("ui.chat.summaryentryrow.resummarizeEditedTitle", { title: entry.title }),
            message: localizeUi("ui.chat.summaryentryrow.resummarizeEditedMessage"),
            confirmLabel: localizeUi("ui.chat.summaryentryrow.resummarize"),
            cancelLabel: localizeUi("chat.delete.dialog.cancel"),
            tone: "destructive",
          });
        if (entry.editedByHand && !(await confirmReplacingHandEdits())) return;
        try {
          await persistSummaryMaxTokens(summaryMaxTokensDraft);
        } catch {
          return;
        }
        const resummarize = (handEditConfirmed: boolean) =>
          resummarizeSummaryEntry.mutateAsync({
            chatId,
            entryId: entry.id,
            promptTemplateId: normalizedActivePromptTemplateId,
            handEditConfirmed,
          });
        try {
          await resummarize(entry.editedByHand === true);
        } catch (error) {
          // The server knows of hand edits this copy doesn't (another tab, or a summary from before tracking): ask now.
          if (resummarizeRefusal(error) === "confirm" && !entry.editedByHand) {
            if (!(await confirmReplacingHandEdits())) return;
            try {
              await resummarize(true);
            } catch (retryError) {
              toast.error(resummarizeErrorMessage(retryError, localizeUi));
            }
            return;
          }
          toast.error(resummarizeErrorMessage(error, localizeUi));
        }
      } finally {
        resummarizeStartedRef.current = false;
      }
    },
    [
      chatId,
      globalPromptSettingsReady,
      localizeUi,
      normalizedActivePromptTemplateId,
      persistSummaryMaxTokens,
      resummarizeSummaryEntry,
      summaryMaxTokensDraft,
    ],
  );

  const handleDeleteSelectedEntries = useCallback(async () => {
    if (selectedEntries.length === 0) return;
    const entryIds = selectedEntries.map((entry) => entry.id);
    const confirmed = await showConfirmDialog({
      title: localizeUi("ui.chat.summarypopover.deleteSelectedSummariesQuestion"),
      message: localizeUi("chat.summary.deleteEntriesConfirmation", { count: entryIds.length }),
      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
      cancelLabel: localizeUi("chat.delete.dialog.cancel"),
      tone: "destructive",
    });
    if (!confirmed) return;

    try {
      await deleteSummaryEntry.mutateAsync({ chatId, entryIds });
    } catch {
      toast.error(localizeUi("ui.chat.summarypopover.couldNotDeleteSummaryEntries"));
      return;
    }

    const deletedIds = new Set(entryIds);
    setSelectedEntryIds((current) => new Set([...current].filter((id) => !deletedIds.has(id))));
    setExpandedEntryIds((current) => new Set([...current].filter((id) => !deletedIds.has(id))));
    if (editingEntryId && deletedIds.has(editingEntryId)) handleCancelEditEntry();
  }, [chatId, deleteSummaryEntry, editingEntryId, handleCancelEditEntry, localizeUi, selectedEntries]);

  const persistPromptTemplates = useCallback(
    async (
      templates: ChatSummaryPromptTemplate[],
      activeId: string | null,
      combinePrompt = combinePromptDraft,
      defaults: Partial<
        Pick<
          ChatSummaryPromptSettings,
          "previousSummaryCount" | "includeSummaryHeaders" | "contextSources" | "privateNotes" | "privateNotesPrompt"
        >
      > = {},
    ): Promise<boolean> => {
      if (!globalPromptSettingsReady || promptSettingsSaveLockedRef.current) return false;
      promptSettingsSaveLockedRef.current = true;
      setPromptSettingsSaveLocked(true);
      const normalizedCombinePrompt =
        combinePrompt.trim().slice(0, CHAT_SUMMARY_PROMPT_MAX_LENGTH) || DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT;
      // The settings are saved whole, so a save carries every default it doesn't change.
      const current = readCurrentPromptSettings();
      const resolvedPreviousCount = clampChatSummaryPreviousCount(
        defaults.previousSummaryCount ?? current.previousSummaryCount,
      );
      const queuedSave = promptSettingsSaveQueueRef.current.then(async () => {
        try {
          await updateGlobalPromptSettings.mutateAsync({
            templates,
            activeTemplateId: activeId,
            combinePrompt: normalizedCombinePrompt,
            previousSummaryCount: resolvedPreviousCount,
            includeSummaryHeaders: defaults.includeSummaryHeaders ?? current.includeSummaryHeaders,
            contextSources: defaults.contextSources ?? current.contextSources,
            privateNotes: defaults.privateNotes ?? current.privateNotes,
            privateNotesPrompt: defaults.privateNotesPrompt ?? current.privateNotesPrompt,
          });
          return true;
        } catch {
          toast.error(localizeUi("ui.chat.summarypopover.couldNotSaveGlobalSummaryPromptSettings"));
          return false;
        } finally {
          promptSettingsSaveLockedRef.current = false;
          setPromptSettingsSaveLocked(false);
        }
      });
      promptSettingsSaveQueueRef.current = queuedSave.then(() => undefined);
      return queuedSave;
    },
    [combinePromptDraft, globalPromptSettingsReady, localizeUi, readCurrentPromptSettings, updateGlobalPromptSettings],
  );

  const handleSavePreviousSummaryCountAsDefault = useCallback(
    async (count: number) => {
      const clamped = clampChatSummaryPreviousCount(count);
      const currentSettings = readCurrentPromptSettings();
      const saved = await persistPromptTemplates(
        currentSettings.templates,
        currentSettings.activeTemplateId,
        combinePromptDraftRef.current,
        { previousSummaryCount: clamped },
      );
      if (
        saved &&
        latestPreviousSummaryOverrideRef.current.chatId === chatId &&
        latestPreviousSummaryOverrideRef.current.value === clamped
      ) {
        updateMeta.mutate({ id: chatId, summaryPreviousCount: null });
      }
    },
    [chatId, persistPromptTemplates, readCurrentPromptSettings, updateMeta],
  );

  const handleSaveIncludeHeadersAsDefault = useCallback(
    async (value: boolean) => {
      const currentSettings = readCurrentPromptSettings();
      const saved = await persistPromptTemplates(
        currentSettings.templates,
        currentSettings.activeTemplateId,
        combinePromptDraftRef.current,
        { includeSummaryHeaders: value },
      );
      if (
        saved &&
        latestIncludeHeadersOverrideRef.current.chatId === chatId &&
        latestIncludeHeadersOverrideRef.current.value === value
      ) {
        updateMeta.mutate({ id: chatId, summaryIncludeHeaders: null });
      }
    },
    [chatId, persistPromptTemplates, readCurrentPromptSettings, updateMeta],
  );

  const handleSavePrivateNotesAsDefault = useCallback(
    async (value: boolean) => {
      const currentSettings = readCurrentPromptSettings();
      const saved = await persistPromptTemplates(
        currentSettings.templates,
        currentSettings.activeTemplateId,
        combinePromptDraftRef.current,
        { privateNotes: value },
      );
      if (
        saved &&
        latestPrivateNotesOverrideRef.current.chatId === chatId &&
        latestPrivateNotesOverrideRef.current.value === value
      ) {
        updateMeta.mutate({ id: chatId, summaryPrivateNotes: null });
      }
    },
    [chatId, persistPromptTemplates, readCurrentPromptSettings, updateMeta],
  );

  const handleSaveContextSourcesAsDefault = useCallback(
    async (sources: ChatSummaryContextSources) => {
      const currentSettings = readCurrentPromptSettings();
      const saved = await persistPromptTemplates(
        currentSettings.templates,
        currentSettings.activeTemplateId,
        combinePromptDraftRef.current,
        { contextSources: sources },
      );
      const latest = latestContextSourcesOverrideRef.current;
      if (
        saved &&
        latest.chatId === chatId &&
        latest.value &&
        JSON.stringify(normalizeChatSummaryContextSources(latest.value)) === JSON.stringify(sources)
      ) {
        updateMeta.mutate({ id: chatId, summaryContextSources: null });
      }
    },
    [chatId, persistPromptTemplates, readCurrentPromptSettings, updateMeta],
  );
  const setChatContextSources = useCallback(
    (patch: Partial<ChatSummaryContextSources>) =>
      updateMeta.mutate({ id: chatId, summaryContextSources: { ...effectiveContextSources, ...patch } }),
    [chatId, effectiveContextSources, updateMeta],
  );
  const cardSourceModeOptions: Array<{ value: AgentCardContextMode; label: string }> = [
    { value: "off", label: localizeUi("ui.agents.agenteditor.cardSourceMode.off") },
    { value: "full", label: localizeUi("ui.agents.agenteditor.cardSourceMode.full") },
    { value: "publicFace", label: localizeUi("ui.agents.agenteditor.cardSourceMode.publicFace") },
  ];

  const commitCombinePromptDraft = useCallback(async (): Promise<boolean> => {
    combinePromptFocused.current = false;
    let nextPrompt =
      combinePromptDraftRef.current.trim().slice(0, CHAT_SUMMARY_PROMPT_MAX_LENGTH) ||
      DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT;
    const activeSave = combinePromptSaveRef.current;
    if (activeSave?.prompt === nextPrompt) return activeSave.promise;
    if (promptSettingsSaveLockedRef.current) {
      await promptSettingsSaveQueueRef.current;
      nextPrompt =
        combinePromptDraftRef.current.trim().slice(0, CHAT_SUMMARY_PROMPT_MAX_LENGTH) ||
        DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT;
    }
    combinePromptDraftRef.current = nextPrompt;
    setCombinePromptDraft(nextPrompt);

    const pendingSave = combinePromptSaveRef.current;
    if (pendingSave?.prompt === nextPrompt) return pendingSave.promise;
    if (!pendingSave && nextPrompt === globalCombinePrompt) return true;

    const currentSettings = readCurrentPromptSettings();
    const promise = persistPromptTemplates(currentSettings.templates, currentSettings.activeTemplateId, nextPrompt);
    combinePromptSaveRef.current = { prompt: nextPrompt, promise };
    try {
      return await promise;
    } finally {
      if (combinePromptSaveRef.current?.promise === promise) {
        combinePromptSaveRef.current = null;
      }
    }
  }, [globalCombinePrompt, persistPromptTemplates, readCurrentPromptSettings]);

  const handleCombinePromptBlur = useCallback(async () => {
    await commitCombinePromptDraft();
  }, [commitCombinePromptDraft]);

  /** Saves the private-notes prompt; the built-in text, or nothing, is stored as empty so it follows the app. */
  const commitPrivateNotesPrompt = useCallback(
    async (text: string): Promise<boolean> => {
      privateNotesPromptFocused.current = false;
      if (promptSettingsSaveLockedRef.current) await promptSettingsSaveQueueRef.current;
      const prompt = text.trim().slice(0, CHAT_SUMMARY_PROMPT_MAX_LENGTH);
      const stored = prompt === DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT ? "" : prompt;
      const shown = stored || DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT;
      privateNotesPromptDraftRef.current = shown;
      setPrivateNotesPromptDraft(shown);
      const currentSettings = readCurrentPromptSettings();
      if (stored === currentSettings.privateNotesPrompt) return true;
      return persistPromptTemplates(
        currentSettings.templates,
        currentSettings.activeTemplateId,
        combinePromptDraftRef.current,
        { privateNotesPrompt: stored },
      );
    },
    [persistPromptTemplates, readCurrentPromptSettings],
  );

  // Collapsing the drawer or closing Chat Settings unmounts the panel: a batch run stops and is
  // discarded, and an unsaved Combine prompt draft is still saved.
  const commitCombinePromptDraftRef = useRef(commitCombinePromptDraft);
  commitCombinePromptDraftRef.current = commitCombinePromptDraft;
  useEffect(
    () => () => {
      batchRunTokenRef.current += 1;
      batchAbortControllerRef.current?.abort();
      void commitCombinePromptDraftRef.current();
    },
    [],
  );

  const handleSelectPromptTemplate = useCallback(
    async (templateId: string | null) => {
      const currentSettings = readCurrentPromptSettings();
      const saved = await persistPromptTemplates(currentSettings.templates, templateId);
      if (!saved) return;
    },
    [persistPromptTemplates, readCurrentPromptSettings],
  );

  const resetTemplateDraft = useCallback(() => {
    setEditingTemplateId(null);
    setTemplateNameDraft("");
    setTemplatePromptDraft("");
  }, []);

  const handleEditPromptTemplate = useCallback((template: ChatSummaryPromptTemplate) => {
    setEditingTemplateId(template.id);
    setTemplateNameDraft(template.name);
    setTemplatePromptDraft(template.prompt);
    setTemplateEditorOpen(true);
  }, []);

  const handleNewPromptTemplate = useCallback(() => {
    setEditingTemplateId(null);
    setTemplateNameDraft(
      localizeUi("chat.summary.template.defaultName", {
        number: cleanedPromptTemplates.length + 1,
      }),
    );
    setTemplatePromptDraft(DEFAULT_CHAT_SUMMARY_PROMPT);
    setTemplateEditorOpen(true);
  }, [cleanedPromptTemplates.length, localizeUi]);

  const handleDuplicatePromptTemplate = useCallback(
    (
      template: ChatSummaryPromptTemplate | null,
      builtInPrompt = isLongTermMemoryPromptSelected
        ? DEFAULT_LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT
        : DEFAULT_CHAT_SUMMARY_PROMPT,
    ) => {
      setEditingTemplateId(null);
      setTemplateNameDraft(
        localizeUi("chat.summary.template.copyName", {
          name: template?.name ?? localizeUi("ui.chat.summarypopover.builtInDefault"),
        }),
      );
      setTemplatePromptDraft(template?.prompt ?? builtInPrompt);
      setTemplateEditorOpen(true);
    },
    [isLongTermMemoryPromptSelected, localizeUi],
  );

  const handleEditActivePrompt = useCallback(() => {
    if (activePromptTemplate) {
      handleEditPromptTemplate(activePromptTemplate);
      return;
    }
    handleDuplicatePromptTemplate(null);
  }, [activePromptTemplate, handleDuplicatePromptTemplate, handleEditPromptTemplate]);

  const handleEditVisiblePrompt = useCallback(() => {
    if (visibleSummaryPromptView === "notes") {
      setPrivateNotesPromptEditorOpen(true);
      return;
    }
    if (visibleSummaryPromptView === "combine") {
      if (!combinePromptEditorOpen) setCombinePromptEditorOpen(true);
      return;
    }
    if (!templateEditorOpen) handleEditActivePrompt();
  }, [combinePromptEditorOpen, handleEditActivePrompt, visibleSummaryPromptView, templateEditorOpen]);

  const visiblePromptEditorOpen =
    visibleSummaryPromptView === "notes"
      ? privateNotesPromptEditorOpen
      : visibleSummaryPromptView === "combine"
        ? combinePromptEditorOpen
        : templateEditorOpen;
  const handleToggleVisiblePromptEditor = useCallback(async () => {
    if (!visiblePromptEditorOpen) {
      handleEditVisiblePrompt();
      return;
    }
    if (visibleSummaryPromptView === "notes") {
      const saved = await commitPrivateNotesPrompt(privateNotesPromptDraftRef.current);
      if (saved) setPrivateNotesPromptEditorOpen(false);
      return;
    }
    if (visibleSummaryPromptView === "combine") {
      const saved = await commitCombinePromptDraft();
      if (saved) setCombinePromptEditorOpen(false);
      return;
    }
    setTemplateEditorOpen(false);
  }, [
    commitCombinePromptDraft,
    commitPrivateNotesPrompt,
    handleEditVisiblePrompt,
    visibleSummaryPromptView,
    visiblePromptEditorOpen,
  ]);

  const handleSavePromptTemplate = useCallback(async () => {
    if (!hasTemplateDraft) return;
    const trimmedName = templateNameDraft.trim().slice(0, 80);
    const trimmedPrompt = templatePromptDraft.trim();
    const currentSettings = readCurrentPromptSettings();
    const nextTemplates = isEditingExistingTemplate
      ? currentSettings.templates.map((template) =>
          template.id === editingTemplateId ? { ...template, name: trimmedName, prompt: trimmedPrompt } : template,
        )
      : [
          ...currentSettings.templates,
          {
            id: generateClientId(),
            name: trimmedName,
            prompt: trimmedPrompt,
          },
        ];
    const nextActiveId = isEditingExistingTemplate
      ? currentSettings.activeTemplateId
      : nextTemplates[nextTemplates.length - 1]!.id;
    const saved = await persistPromptTemplates(nextTemplates, nextActiveId ?? null);
    if (!saved) return;
    resetTemplateDraft();
  }, [
    editingTemplateId,
    hasTemplateDraft,
    isEditingExistingTemplate,
    persistPromptTemplates,
    readCurrentPromptSettings,
    resetTemplateDraft,
    templateNameDraft,
    templatePromptDraft,
  ]);

  const handleDeletePromptTemplate = useCallback(
    async (templateId: string) => {
      const target = cleanedPromptTemplates.find((template) => template.id === templateId);
      if (!target) return;
      const confirmed = await showConfirmDialog({
        title: localizeUi("ui.chat.summarypopover.deleteSummaryTemplate"),
        message: localizeUi("chat.summary.deleteTemplateConfirmation", {
          name: target.name,
        }),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        cancelLabel: localizeUi("chat.delete.dialog.cancel"),
        tone: "destructive",
      });
      if (!confirmed) return;
      const currentSettings = readCurrentPromptSettings();
      const nextTemplates = currentSettings.templates.filter((template) => template.id !== templateId);
      const saved = await persistPromptTemplates(
        nextTemplates,
        currentSettings.activeTemplateId === templateId ? null : currentSettings.activeTemplateId,
      );
      if (!saved) return;
      if (editingTemplateId === templateId) resetTemplateDraft();
    },
    [
      cleanedPromptTemplates,
      editingTemplateId,
      persistPromptTemplates,
      readCurrentPromptSettings,
      resetTemplateDraft,
      localizeUi,
    ],
  );

  const isGenerating = generateSummary.isPending || isBatchGenerating;
  const generatingSeconds = useElapsedSeconds(generateSummary.isPending);

  return (
    <div data-chat-summary>
      {/* With no summaries the list below says so, with what to do (panel 4 #18: "No summaries yet" twice). */}
      {hasEntries ? (
        <p className={cn(NEUTRAL_PANEL_SUBTITLE, "mb-2 truncate")}>
          {[
            localizeUi("chat.activeContext.activeCount", { count: enabledEntryCount }),
            localizeUi("ui.tokens.estimate", {
              count: enabledTokenEstimate,
              tokens: formatTokenCount(enabledTokenEstimate),
            }),
          ].join(" · ")}
        </p>
      ) : null}

      <div>
        {/* One column of groups under small headings, like the other Chat settings sections: no boxes, and no
            scroll box inside the drawer's own scroll. */}
        <div className="mb-3 space-y-3">
          <div className="space-y-1">
            {/* Wraps under its heading when the drawer is narrow (phones, larger text). */}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              {/* A field label beside its control, in sentence case like the other rows; the uppercase kickers stay
                  for the groups (Display, Automatic…), panel 4 #18. */}
              <p className="text-xs text-[var(--foreground)]">{localizeUi("ui.chat.summarypopover.summaryScope")}</p>
              <OvSeg
                value={sourceMode}
                onChange={handleSourceModeChange}
                disabled={isBatchGenerating}
                label={localizeUi("ui.chat.summarypopover.summaryScope")}
                options={[
                  { value: "last", label: localizeUi("ui.chat.summarypopover.last") },
                  { value: "range", label: localizeUi("ui.chat.summarypopover.range") },
                ]}
              />
            </div>
          </div>

          <div className={SUMMARY_GROUP_CLASS}>
            <p className={SUMMARY_GROUP_HEADING}>{localizeUi("ui.chat.summarypopover.display")}</p>
            <SummarySettingsToggle
              label={localizeUi("ui.chat.summarypopover.includeSummaryHeaders")}
              description={localizeUi("ui.chat.summarypopover.includeSummaryHeadersHelp")}
              checked={effectiveIncludeSummaryHeaders}
              onChange={(checked) => updateMeta.mutate({ id: chatId, summaryIncludeHeaders: checked })}
            />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pb-1 text-[0.625rem] text-[var(--muted-foreground)]">
              {hasChatIncludeHeadersOverride ? (
                <>
                  <span>{localizeUi("ui.chat.summarypopover.previousSummariesChatOverride")}</span>
                  <button
                    type="button"
                    onClick={() => void handleSaveIncludeHeadersAsDefault(effectiveIncludeSummaryHeaders)}
                    disabled={promptSettingsSaveLocked || updateMeta.isPending || !globalPromptSettingsReady}
                    className="min-h-11 rounded px-1 font-medium text-[var(--primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                  >
                    {localizeUi("ui.chat.summarypopover.previousSummariesSaveAsDefault")}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateMeta.mutate({ id: chatId, summaryIncludeHeaders: null })}
                    disabled={updateMeta.isPending || promptSettingsSaveLocked}
                    className="min-h-11 rounded px-1 font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                  >
                    {localizeUi(
                      globalIncludeSummaryHeaders
                        ? "ui.chat.summarypopover.includeSummaryHeadersResetOn"
                        : "ui.chat.summarypopover.includeSummaryHeadersResetOff",
                    )}
                  </button>
                </>
              ) : (
                <span>
                  {localizeUi(
                    globalIncludeSummaryHeaders
                      ? "ui.chat.summarypopover.includeSummaryHeadersUsingDefaultOn"
                      : "ui.chat.summarypopover.includeSummaryHeadersUsingDefaultOff",
                  )}
                </span>
              )}
            </div>
            <SummarySettingsToggle
              label={localizeUi("ui.chat.summarypopover.privateNotes")}
              description={localizeUi("ui.chat.summarypopover.privateNotesHelp")}
              checked={effectivePrivateNotes}
              onChange={(checked) => updateMeta.mutate({ id: chatId, summaryPrivateNotes: checked })}
            />
            {advancedMemoryEnabled && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)]/40 px-2 py-1.5 text-[0.625rem] leading-snug text-[var(--muted-foreground)]"
              >
                <Info size="0.75rem" className="mt-0.5 shrink-0 text-[var(--primary)]" />
                <span>{localizeUi("ui.chat.summarypopover.privateNotesBypassedByAdvancedMemory")}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pb-1 text-[0.625rem] text-[var(--muted-foreground)]">
              {hasChatPrivateNotesOverride ? (
                <>
                  <span>{localizeUi("ui.chat.summarypopover.previousSummariesChatOverride")}</span>
                  <button
                    type="button"
                    onClick={() => void handleSavePrivateNotesAsDefault(effectivePrivateNotes)}
                    disabled={promptSettingsSaveLocked || updateMeta.isPending || !globalPromptSettingsReady}
                    className="min-h-11 rounded px-1 font-medium text-[var(--primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                  >
                    {localizeUi("ui.chat.summarypopover.previousSummariesSaveAsDefault")}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateMeta.mutate({ id: chatId, summaryPrivateNotes: null })}
                    disabled={updateMeta.isPending || promptSettingsSaveLocked}
                    className="min-h-11 rounded px-1 font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                  >
                    {localizeUi(
                      globalPrivateNotes
                        ? "ui.chat.summarypopover.includeSummaryHeadersResetOn"
                        : "ui.chat.summarypopover.includeSummaryHeadersResetOff",
                    )}
                  </button>
                </>
              ) : (
                <span>
                  {localizeUi(
                    globalPrivateNotes
                      ? "ui.chat.summarypopover.includeSummaryHeadersUsingDefaultOn"
                      : "ui.chat.summarypopover.includeSummaryHeadersUsingDefaultOff",
                  )}
                </span>
              )}
            </div>
            <SummarySettingsToggle
              label={localizeUi("ui.chat.summarypopover.hideSummarisedMessages")}
              checked={hideSummarisedResolved}
              // Writes per-chat metadata only — never the global ui.store. Turning it on waits for a tail edit still
              // saving, so messages never hide against a stale tail.
              onChange={(checked) => {
                const pendingTail = pendingTailSaveRef.current;
                if (checked && pendingTail && pendingTail.chatId === chatId) {
                  void pendingTail.promise
                    .then(() => {
                      updateMeta.mutate({ id: chatId, hideSummarisedMessages: true });
                    })
                    .catch(() => {
                      // Tail save failed; do not hide messages with a stale tail.
                    });
                  return;
                }
                updateMeta.mutate({ id: chatId, hideSummarisedMessages: checked });
              }}
            />
            {hideSummarisedResolved && (
              <div className="space-y-1 px-1 pb-0.5">
                <label className="flex items-center justify-between gap-2 text-[0.6875rem] font-medium text-[var(--popover-foreground)]">
                  <span>{localizeUi("ui.chat.summarypopover.recentMessageTail")}</span>
                  <DraftNumberInput
                    ariaLabel={localizeUi("ui.chat.summarypopover.recentMessageTail")}
                    min={SUMMARY_TAIL_MESSAGES.MIN}
                    value={summaryTail}
                    onCommit={(value) => {
                      const promise = updateMeta.mutateAsync({
                        id: chatId,
                        summaryTailMessages: value,
                      });
                      const entry = { chatId, promise };
                      pendingTailSaveRef.current = entry;
                      void promise
                        .catch(() => undefined)
                        .finally(() => {
                          if (pendingTailSaveRef.current === entry) pendingTailSaveRef.current = null;
                        });
                    }}
                    className="w-16 rounded-md bg-[var(--secondary)] px-2 py-1 text-right text-xs outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]/40"
                  />
                </label>
                <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.summarypopover.mostRecentMessagesKeptWordForWordWhenAuto")}{" "}
                  <span className="font-medium">0</span>{" "}
                  {localizeUi("ui.chat.summarypopover.toHideTheWholeBatchHigherValuesIncreasePrompt")}
                </p>
                {hideSummarisedResolved && summaryBacklog > 0 && (
                  <p role="status" className="text-[0.625rem] text-[var(--popover-foreground)]">
                    {localizeUi("ui.chat.summarypopover.summaryBacklog", { count: summaryBacklog })}
                  </p>
                )}
              </div>
            )}
            <SummarySettingsToggle
              label={localizeUi("ui.chat.summarypopover.collapseHiddenMessages")}
              checked={summaryPopoverSettings.collapseHiddenMessages}
              onChange={(checked) => setSummaryPopoverSettings({ collapseHiddenMessages: checked })}
            />
          </div>

          {showSummaryInjectionHint && (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/25 px-2.5 py-2 text-[0.6875rem] leading-snug text-[var(--muted-foreground)]">
              <Info size="0.75rem" className="mt-0.5 shrink-0 text-[var(--primary)]" />
              <span>{summaryInjectionHint}</span>
            </div>
          )}

          {automaticSummariesAvailable && (
            <div className={SUMMARY_GROUP_CLASS}>
              <p className={SUMMARY_GROUP_HEADING}>{localizeUi("ui.chat.summarypopover.automatic")}</p>
              <SummarySettingsToggle
                label={localizeUi("ui.chat.summarypopover.automaticSummaries")}
                description={
                  automaticSummariesOn
                    ? localizeUi("chat.summary.automatic.updateIntervalMessages", {
                        count: normalizedAutomaticSummaryInterval,
                      })
                    : localizeUi("ui.chat.summarypopover.offForThisRoleplayChat")
                }
                checked={automaticSummariesOn}
                onChange={handleAutomaticSummaryToggle}
              />
              <label className="flex flex-wrap items-center justify-between gap-2 px-1.5 py-1 text-[0.6875rem] text-[var(--muted-foreground)]">
                <span>{localizeUi("ui.chat.summarypopover.every")}</span>
                <span className="flex items-center gap-2">
                  <input
                    type="number"
                    min={MIN_AUTOMATIC_SUMMARY_INTERVAL}
                    max={MAX_AUTOMATIC_SUMMARY_INTERVAL}
                    value={automaticIntervalDraft}
                    disabled={!automaticSummariesOn}
                    onFocus={() => {
                      automaticIntervalFocused.current = true;
                    }}
                    onChange={(event) => {
                      setAutomaticIntervalDraft(event.target.value);
                    }}
                    onBlur={() => {
                      automaticIntervalFocused.current = false;
                      persistAutomaticSummaryInterval(
                        clampAutomaticSummaryInterval(automaticIntervalDraft || DEFAULT_AUTOMATIC_SUMMARY_INTERVAL),
                      );
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.currentTarget.blur();
                      }
                    }}
                    className="w-16 rounded-md bg-[var(--card)] px-2 py-1 text-center text-xs tabular-nums text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50"
                  />
                  <span>
                    {localizeUi("ui.chat.summarypopover.intervalMessages", { count: Number(automaticIntervalDraft) })}
                  </span>
                </span>
              </label>
              <label className="flex flex-wrap items-center justify-between gap-2 px-1.5 py-1 text-[0.6875rem] text-[var(--muted-foreground)]">
                <span>{localizeUi("ui.chat.summarypopover.readBehind")}</span>
                <span className="flex items-center gap-2">
                  <input
                    type="number"
                    min={SUMMARY_READ_BEHIND.MIN}
                    max={SUMMARY_READ_BEHIND.MAX}
                    value={readBehindDraft}
                    disabled={!automaticSummariesOn}
                    aria-label={localizeUi("ui.chat.summarypopover.readBehind")}
                    onFocus={() => {
                      readBehindFocused.current = true;
                    }}
                    onChange={(event) => {
                      setReadBehindDraft(event.target.value);
                    }}
                    onBlur={() => {
                      readBehindFocused.current = false;
                      persistSummaryReadBehind(readBehindDraft);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.currentTarget.blur();
                      }
                    }}
                    className="w-16 rounded-md bg-[var(--card)] px-2 py-1 text-center text-xs tabular-nums text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50"
                  />
                  <span>
                    {localizeUi("ui.chat.summarypopover.readBehindReplies", { count: Number(readBehindDraft) })}
                  </span>
                </span>
              </label>
              <p className="px-1.5 pb-1 text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.summarypopover.readBehindHelp")}
              </p>

              <div data-summary-auto-combine>
                <SummarySettingsToggle
                  label={localizeUi("ui.chat.summarypopover.autoCombine")}
                  description={localizeUi("ui.chat.summarypopover.autoCombineDescription")}
                  checked={summaryAutoCombineAbove >= 2}
                  onChange={(checked) =>
                    updateMeta.mutate({ id: chatId, summaryAutoCombineAbove: checked ? AUTO_COMBINE_SUGGESTED : 0 })
                  }
                />
                {summaryAutoCombineAbove >= 2 && (
                  <label className="flex flex-wrap items-center justify-between gap-2 px-1.5 py-1 text-[0.6875rem] text-[var(--muted-foreground)]">
                    <span>{localizeUi("ui.chat.summarypopover.autoCombineWhenMoreThan")}</span>
                    <span className="flex items-center gap-2">
                      <DraftNumberInput
                        ariaLabel={localizeUi("ui.chat.summarypopover.autoCombineWhenMoreThan")}
                        min={2}
                        max={100}
                        value={summaryAutoCombineAbove}
                        onCommit={(value) =>
                          updateMeta.mutate({ id: chatId, summaryAutoCombineAbove: Math.max(2, Math.min(100, value)) })
                        }
                        className="w-16 rounded-md bg-[var(--secondary)] px-2 py-1 text-right text-xs outline-none ring-1 ring-transparent transition-shadow focus:ring-[var(--primary)]/40"
                      />
                      <span>{localizeUi("ui.chat.summarypopover.autoCombineEntries")}</span>
                    </span>
                  </label>
                )}
              </div>

              {!IS_LITE_BUILD && (
                <div>
                  <div className={cn(advancedMemoryEnabled && "opacity-70")}>
                    <SummarySettingsToggle
                      label={localizeUi("ui.chat.summarypopover.semanticRetrieval")}
                      checked={semanticSummaryRetrievalEnabled}
                      onChange={(checked) =>
                        updateMeta.mutate({ id: chatId, semanticSummaryRetrievalEnabled: checked })
                      }
                    />
                    <SemanticSummaryRetrievalControls
                      enabled={semanticSummaryRetrievalEnabled}
                      recentCount={semanticSummaryRecentCount}
                      olderCount={semanticSummaryOlderCount}
                      minSimilarity={semanticSummaryMinSimilarity}
                      recentLabel={localizeUi("ui.chat.chatsettingsdrawer.recentSummaryCount")}
                      olderLabel={localizeUi("ui.chat.chatsettingsdrawer.olderSummaryCount")}
                      thresholdLabel={localizeUi("ui.chat.chatsettingsdrawer.summaryRelevanceThreshold")}
                      onChange={(field: SemanticSummaryRetrievalControlField, value) =>
                        updateMeta.mutate({ id: chatId, [field]: value })
                      }
                    />
                  </div>
                  {semanticSummaryRetrievalEnabled && !advancedMemoryEnabled && (
                    <SummaryVectorStatus chatId={chatId} entries={summaryEntries ?? EMPTY_SUMMARY_ENTRIES} />
                  )}
                  {advancedMemoryEnabled && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)]/40 px-2 py-1.5 text-[0.625rem] leading-snug text-[var(--muted-foreground)]"
                    >
                      <Info size="0.75rem" className="mt-0.5 shrink-0 text-[var(--primary)]" />
                      <span>{localizeUi("ui.chat.summarypopover.semanticRetrievalBypassedByAdvancedMemory")}</span>
                    </div>
                  )}
                  <p className="px-1.5 pb-1 text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
                    {localizeUi("ui.chat.summarypopover.semanticRetrievalDescription")}
                  </p>
                </div>
              )}

              {backfillState.status === "running" && backfillState.chatId === chatId && (
                <div className="space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                    <div
                      role="progressbar"
                      aria-valuenow={backfillState.completedBatches}
                      aria-valuemin={0}
                      aria-valuemax={backfillState.totalBatches}
                      aria-labelledby="backfill-progress-label"
                      className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
                      style={{
                        width: `${backfillState.totalBatches > 0 ? (backfillState.completedBatches / backfillState.totalBatches) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <p
                    id="backfill-progress-label"
                    className="text-[0.625rem] leading-snug text-[var(--muted-foreground)]"
                  >
                    {backfillState.currentRangeStart && backfillState.currentRangeEnd
                      ? localizeUi("chat.summary.backfill.rangeProgress", {
                          start: backfillState.currentRangeStart,
                          end: backfillState.currentRangeEnd,
                          completed: backfillState.completedBatches,
                          total: backfillState.totalBatches,
                        })
                      : localizeUi("chat.summary.backfill.batchProgress", {
                          count: backfillState.totalBatches,
                          completed: backfillState.completedBatches,
                          total: backfillState.totalBatches,
                        })}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-start gap-1.5">
                {backfillState.status === "running" && backfillState.chatId === chatId ? (
                  <button
                    type="button"
                    onClick={stopBackfill}
                    className="flex items-center gap-1.5 rounded-md bg-[var(--destructive)]/10 px-2.5 py-1.5 text-[0.6875rem] font-medium text-[var(--destructive)] ring-1 ring-[var(--destructive)]/30 transition-colors hover:bg-[var(--destructive)]/20"
                  >
                    <Spinner size="sm" />
                    {localizeUi("ui.chat.summarypopover.stop")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleBackfill()}
                    disabled={totalMessageCount === 0 || !globalPromptSettingsReady}
                    className="flex items-center gap-1.5 rounded-md bg-[var(--secondary)] px-2.5 py-1.5 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw size="0.75rem" />
                    {localizeUi("ui.chat.summarypopover.backfillSummary")}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className={SUMMARY_GROUP_CLASS}>
            <div className="flex items-center justify-between gap-2">
              <p className={SUMMARY_GROUP_HEADING}>{localizeUi("ui.chat.summarypopover.summaryPrompt")}</p>
              <button
                type="button"
                onClick={() => void handleToggleVisiblePromptEditor()}
                disabled={!globalPromptSettingsReady || (promptSettingsSaveLocked && !visiblePromptEditorOpen)}
                aria-expanded={visiblePromptEditorOpen}
                className={cn(
                  "shrink-0 rounded-md px-2 py-1 text-xs transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50",
                  visiblePromptEditorOpen
                    ? "bg-[var(--accent)] text-[var(--foreground)] ring-1 ring-[var(--border)]"
                    : "text-[var(--muted-foreground)]",
                )}
              >
                {visiblePromptEditorOpen
                  ? localizeUi("ui.chat.summarypopover.done")
                  : localizeUi("ui.noodle.noodlepostcard.edit")}
              </button>
            </div>

            <Tabs
              items={[
                { id: "summary", label: localizeUi("ui.chat.summarypopover.chatSummaryPrompt") },
                { id: "combine", label: localizeUi("ui.chat.summarypopover.combinePrompt") },
                // The private-notes prompt shows while notes are on, as an agent's toggle shows its prompt.
                ...(effectivePrivateNotes
                  ? [{ id: "notes" as const, label: localizeUi("ui.chat.summarypopover.privateNotes") }]
                  : []),
              ]}
              value={visibleSummaryPromptView}
              onChange={setSummaryPromptView}
              variant="underline"
              label={localizeUi("ui.chat.summarypopover.summaryPromptView")}
            />

            {visibleSummaryPromptView === "summary" ? (
              <div className="space-y-2">
                <div className="grid grid-cols-1 gap-1">
                  {/* The shared Select (#9468): its picker window, not a list drawn inside the panel. */}
                  <Select
                    label={localizeUi("ui.chat.summarypopover.summaryPromptTemplate")}
                    // A template that no longer exists reads as the built-in default, as the old button's text did.
                    value={
                      isLongTermMemoryPromptSelected
                        ? LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID
                        : (activePromptTemplate?.id ?? DEFAULT_SUMMARY_TEMPLATE)
                    }
                    options={[
                      { value: DEFAULT_SUMMARY_TEMPLATE, label: localizeUi("ui.chat.summarypopover.builtInDefault") },
                      ...(longTermMemorySummaryPromptAvailable || isLongTermMemoryPromptSelected
                        ? [
                            {
                              value: LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID,
                              label: localizeUi("chat.summary.template.longTermMemory"),
                            },
                          ]
                        : []),
                      ...cleanedPromptTemplates.map((template) => ({ value: template.id, label: template.name })),
                    ]}
                    onChange={(next) =>
                      void handleSelectPromptTemplate(next === DEFAULT_SUMMARY_TEMPLATE ? null : next)
                    }
                    disabled={!globalPromptSettingsReady || promptSettingsSaveLocked}
                    className="w-full rounded-md bg-[var(--card)] py-1 pl-2 pr-2 text-xs font-semibold ring-1 ring-[var(--border)]"
                  />
                </div>

                {!templateEditorOpen && <ClampedPromptPreview text={activeSummaryPrompt} />}

                {templateEditorOpen && (
                  <div className="space-y-2 border-t border-[var(--border)] pt-2">
                    <div className="space-y-1">
                      <SummaryPromptTemplateRow
                        active={!normalizedActivePromptTemplateId}
                        name={localizeUi("ui.chat.summarypopover.builtInDefault")}
                        detail={localizeUi("chat.summary.template.appDefault")}
                        disabled={promptSettingsSaveLocked}
                        onSelect={() => void handleSelectPromptTemplate(null)}
                        onCopy={() => handleDuplicatePromptTemplate(null, DEFAULT_CHAT_SUMMARY_PROMPT)}
                      />
                      {longTermMemorySummaryPromptAvailable && (
                        <SummaryPromptTemplateRow
                          active={isLongTermMemoryPromptSelected}
                          name={localizeUi("chat.summary.template.longTermMemory")}
                          detail={localizeUi("chat.summary.template.appDefault")}
                          disabled={promptSettingsSaveLocked}
                          onSelect={() => void handleSelectPromptTemplate(LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID)}
                          onCopy={() =>
                            handleDuplicatePromptTemplate(null, DEFAULT_LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT)
                          }
                        />
                      )}
                      {cleanedPromptTemplates.map((template) => (
                        <SummaryPromptTemplateRow
                          key={template.id}
                          active={normalizedActivePromptTemplateId === template.id}
                          name={template.name}
                          detail={localizeUi("chat.summary.template.tokenEstimate", {
                            count: estimateTextTokens(template.prompt),
                          })}
                          disabled={promptSettingsSaveLocked}
                          onSelect={() => void handleSelectPromptTemplate(template.id)}
                          onCopy={() => handleDuplicatePromptTemplate(template)}
                          onEdit={() => handleEditPromptTemplate(template)}
                          onDelete={() => void handleDeletePromptTemplate(template.id)}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleNewPromptTemplate}
                      disabled={!globalPromptSettingsReady || promptSettingsSaveLocked}
                      className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-[var(--border)] bg-[var(--accent)]/35 px-2 py-1.5 text-[0.625rem] font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Plus size="0.6875rem" />
                      {localizeUi("ui.chat.summarypopover.newTemplate")}
                    </button>

                    {(templateNameDraft || templatePromptDraft) && (
                      <div className="space-y-1.5 rounded-lg bg-[var(--background)]/30 p-2 ring-1 ring-[var(--border)]">
                        <input
                          value={templateNameDraft}
                          onChange={(event) => setTemplateNameDraft(event.target.value)}
                          disabled={promptSettingsSaveLocked}
                          maxLength={80}
                          placeholder={localizeUi("ui.chat.summarypopover.templateName")}
                          className="w-full rounded-md bg-[var(--card)] px-2 py-1 text-[0.6875rem] font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50"
                        />
                        <MacroTextarea
                          value={templatePromptDraft}
                          onChange={setTemplatePromptDraft}
                          rows={8}
                          title={localizeUi("ui.chat.summarypopover.chatSummaryPrompt")}
                          ariaLabel={localizeUi("ui.chat.summarypopover.promptInstructionsForSummaryGeneration")}
                          placeholder={localizeUi("ui.chat.summarypopover.promptInstructionsForSummaryGeneration")}
                          readOnly={promptSettingsSaveLocked}
                          wrapperClassName="min-w-0"
                          className="mari-chrome-field max-h-48 !rounded-md bg-[var(--card)] px-2 py-1.5 font-mono text-[0.625rem] leading-relaxed read-only:cursor-not-allowed read-only:opacity-50"
                        />
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={resetTemplateDraft}
                            disabled={promptSettingsSaveLocked}
                            className="rounded-md px-2 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {localizeUi("chat.delete.dialog.cancel")}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSavePromptTemplate()}
                            disabled={!hasTemplateDraft || promptSettingsSaveLocked || !globalPromptSettingsReady}
                            className="flex items-center gap-1 rounded-md bg-[var(--secondary)] px-2 py-1 text-[0.625rem] font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Save size="0.625rem" />
                            {isEditingExistingTemplate
                              ? localizeUi("ui.noodle.noodlehome.save")
                              : localizeUi("ui.characters.metadatatab.add")}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : visibleSummaryPromptView === "notes" ? (
              <div className="space-y-1">
                {/* Chip and Reset as in the agent editor's prompt template. */}
                <div className="flex items-center gap-1">
                  {globalPrivateNotesPrompt ? (
                    <span className="flex items-center gap-1 rounded-lg bg-amber-400/10 px-2.5 py-1 text-[0.625rem] font-medium text-amber-400">
                      <FileText size="0.625rem" /> {localizeUi("ui.agents.agenteditor.customOverride")}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 rounded-lg bg-emerald-400/10 px-2.5 py-1 text-[0.625rem] font-medium text-emerald-400">
                      <Check size="0.625rem" /> {localizeUi("ui.agents.agenteditor.usingBuiltInDefault")}
                    </span>
                  )}
                  <div className="flex-1" />
                  {globalPrivateNotesPrompt && (
                    <button
                      type="button"
                      onClick={() => void commitPrivateNotesPrompt("")}
                      disabled={!globalPromptSettingsReady || promptSettingsSaveLocked}
                      className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw size="0.625rem" /> {localizeUi("ui.agents.agenteditor.resetToDefault")}
                    </button>
                  )}
                </div>
                {privateNotesPromptEditorOpen ? (
                  <MacroTextarea
                    value={privateNotesPromptDraft}
                    onFocus={() => {
                      privateNotesPromptFocused.current = true;
                    }}
                    onChange={(value) => {
                      const nextValue = value.slice(0, CHAT_SUMMARY_PROMPT_MAX_LENGTH);
                      privateNotesPromptDraftRef.current = nextValue;
                      setPrivateNotesPromptDraft(nextValue);
                    }}
                    onBlur={() => void commitPrivateNotesPrompt(privateNotesPromptDraftRef.current)}
                    onExpandedClose={() => void commitPrivateNotesPrompt(privateNotesPromptDraftRef.current)}
                    rows={5}
                    title={localizeUi("ui.chat.summarypopover.privateNotes")}
                    ariaLabel={localizeUi("ui.chat.summarypopover.privateNotesPrompt")}
                    readOnly={!globalPromptSettingsReady || promptSettingsSaveLocked}
                    wrapperClassName="min-w-0"
                    className="mari-chrome-field h-28 resize-none !rounded-md bg-[var(--card)] px-2 py-1.5 font-mono text-[0.625rem] leading-relaxed read-only:cursor-not-allowed read-only:opacity-50"
                  />
                ) : (
                  <ClampedPromptPreview text={privateNotesPromptDraft} />
                )}
                <span className="block text-[0.5625rem] leading-snug text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.summarypopover.privateNotesPromptHelp")}
                </span>
              </div>
            ) : (
              <div className="space-y-1">
                <span className="text-[0.625rem] font-semibold text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.summarypopover.combinePrompt")}
                </span>
                {combinePromptEditorOpen ? (
                  <MacroTextarea
                    value={combinePromptDraft}
                    onFocus={() => {
                      combinePromptFocused.current = true;
                    }}
                    onChange={(value) => {
                      const nextValue = value.slice(0, CHAT_SUMMARY_PROMPT_MAX_LENGTH);
                      combinePromptDraftRef.current = nextValue;
                      setCombinePromptDraft(nextValue);
                    }}
                    onBlur={() => void handleCombinePromptBlur()}
                    onExpandedClose={() => void handleCombinePromptBlur()}
                    rows={5}
                    title={localizeUi("ui.chat.summarypopover.combinePrompt")}
                    ariaLabel={localizeUi("ui.chat.summarypopover.combinePrompt")}
                    readOnly={!globalPromptSettingsReady || promptSettingsSaveLocked}
                    wrapperClassName="min-w-0"
                    className="mari-chrome-field h-28 resize-none !rounded-md bg-[var(--card)] px-2 py-1.5 font-mono text-[0.625rem] leading-relaxed read-only:cursor-not-allowed read-only:opacity-50"
                  />
                ) : (
                  <ClampedPromptPreview text={combinePromptDraft} />
                )}
                <span className="block text-[0.5625rem] leading-snug text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.summarypopover.combinePromptHelp")}
                </span>
              </div>
            )}
          </div>

          <div className={SUMMARY_GROUP_CLASS}>
            <div className="min-w-0">
              <p className={SUMMARY_GROUP_HEADING}>{localizeUi("ui.chat.summarypopover.summaryConnection")}</p>
              <p className="mt-0.5 text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.summarypopover.chooseTheModelConnectionUsedForManualAndAutomatic")}
              </p>
            </div>
            <fieldset disabled={updateMeta.isPending} className="min-w-0">
              <ConnectionSelect
                job={localizeUi("connections.picker.job.summary")}
                value={selectedSummaryConnectionId || null}
                onChange={handleSummaryConnectionChange}
                defaultLabel={localizeUi("chat.summary.connection.agentDefaultFallback")}
                inherits={{ agentsOr: chat?.connectionId ?? null }}
                aria-label={localizeUi("ui.chat.summarypopover.summaryConnection_febe5c4")}
              />
            </fieldset>
            <div className="grid grid-cols-1 gap-2 @sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-[0.625rem] font-semibold text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.summarypopover.maximumOutputSize")}
                </span>
                <input
                  type="number"
                  min={CHAT_SUMMARY_OUTPUT_TOKENS.MIN}
                  max={CHAT_SUMMARY_OUTPUT_TOKENS.MAX}
                  step={1}
                  value={summaryMaxTokensDraft}
                  onFocus={() => {
                    summaryMaxTokensFocused.current = true;
                  }}
                  onChange={(event) => {
                    setSummaryMaxTokensDraft(event.target.value);
                  }}
                  onBlur={() => {
                    summaryMaxTokensFocused.current = false;
                    void persistSummaryMaxTokens(summaryMaxTokensDraft).catch(() => undefined);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.currentTarget.blur();
                    }
                  }}
                  disabled={updateMeta.isPending}
                  className="w-full rounded-md bg-[var(--card)] px-2 py-1.5 text-xs font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label={localizeUi("ui.chat.summarypopover.summaryMaximumOutputSize")}
                />
              </label>

              <div className="space-y-1">
                <label className="block space-y-1">
                  <span className="text-[0.625rem] font-semibold text-[var(--muted-foreground)]">
                    {localizeUi("ui.chat.summarypopover.previousSummaries")}
                  </span>
                  <DraftNumberInput
                    value={effectivePreviousSummaryCount}
                    min={CHAT_SUMMARY_PREVIOUS_COUNT.MIN}
                    max={CHAT_SUMMARY_PREVIOUS_COUNT.MAX}
                    disabled={updateMeta.isPending || promptSettingsSaveLocked || !globalPromptSettingsReady}
                    onCommit={(next) => {
                      if (next === effectivePreviousSummaryCount) return;
                      updateMeta.mutate({ id: chatId, summaryPreviousCount: next });
                    }}
                    aria-label={localizeUi("ui.chat.summarypopover.previousSummaries")}
                    className="w-full rounded-md bg-[var(--card)] px-2 py-1.5 text-xs font-semibold tabular-nums text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </label>
                <p className="text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.summarypopover.previousSummariesHelp")}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                  {hasChatPreviousSummaryOverride ? (
                    <>
                      <span>{localizeUi("ui.chat.summarypopover.previousSummariesChatOverride")}</span>
                      <button
                        type="button"
                        onClick={() => void handleSavePreviousSummaryCountAsDefault(effectivePreviousSummaryCount)}
                        disabled={promptSettingsSaveLocked || updateMeta.isPending || !globalPromptSettingsReady}
                        className="min-h-11 rounded px-1 font-medium text-[var(--primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                      >
                        {localizeUi("ui.chat.summarypopover.previousSummariesSaveAsDefault")}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateMeta.mutate({ id: chatId, summaryPreviousCount: null })}
                        disabled={updateMeta.isPending || promptSettingsSaveLocked}
                        className="min-h-11 rounded px-1 font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                      >
                        {localizeUi("ui.chat.summarypopover.previousSummariesReset", {
                          count: globalPreviousSummaryCount,
                        })}
                      </button>
                    </>
                  ) : (
                    <span>
                      {localizeUi("ui.chat.summarypopover.previousSummariesUsingDefault", {
                        count: globalPreviousSummaryCount,
                      })}
                    </span>
                  )}
                </div>
              </div>

              <div className={cn(SUMMARY_GROUP_CLASS, "space-y-1.5")} data-summary-context-sources>
                <p className={SUMMARY_GROUP_HEADING}>{localizeUi("ui.chat.summarypopover.contextSources")}</p>
                <p className="text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.summarypopover.contextSourcesHelp")}
                </p>
                <AgentSourceChoiceRow<AgentCardContextMode>
                  label={localizeUi("ui.agents.agenteditor.contextSource.characters.label")}
                  description={localizeUi("ui.chat.summarypopover.contextSourcesCharacters")}
                  value={effectiveContextSources.characters}
                  options={cardSourceModeOptions}
                  onChange={(mode) => setChatContextSources({ characters: mode })}
                />
                <AgentSourceChoiceRow<AgentCardContextMode>
                  label={localizeUi("ui.agents.agenteditor.contextSource.persona.label")}
                  description={localizeUi("ui.chat.summarypopover.contextSourcesPersona")}
                  value={effectiveContextSources.persona}
                  options={cardSourceModeOptions}
                  onChange={(mode) => setChatContextSources({ persona: mode })}
                />
                <TrackerDataSourceRow
                  label={localizeUi("ui.agents.agenteditor.contextSource.trackerData.label")}
                  description={localizeUi("ui.chat.summarypopover.contextSourcesTrackerData")}
                  enabled={effectiveContextSources.trackerData}
                  sections={effectiveContextSources.trackerDataSections}
                  onChange={(enabled, sections) =>
                    setChatContextSources({ trackerData: enabled, trackerDataSections: sections })
                  }
                />
                <EditorSwitchRow
                  label={localizeUi("ui.chat.summarypopover.contextSourcesLorebookEntriesLabel")}
                  description={localizeUi("ui.chat.summarypopover.contextSourcesLorebookEntries")}
                  checked={effectiveContextSources.lorebookEntries}
                  onChange={(checked) => setChatContextSources({ lorebookEntries: checked })}
                />
                <EditorSwitchRow
                  label={localizeUi("ui.agents.agenteditor.contextSource.authorNotes.label")}
                  description={localizeUi("ui.chat.summarypopover.contextSourcesAuthorNotes")}
                  checked={effectiveContextSources.authorNotes}
                  onChange={(checked) => setChatContextSources({ authorNotes: checked })}
                />
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                  {hasChatContextSourcesOverride ? (
                    <>
                      <span>{localizeUi("ui.chat.summarypopover.previousSummariesChatOverride")}</span>
                      <button
                        type="button"
                        onClick={() => void handleSaveContextSourcesAsDefault(effectiveContextSources)}
                        disabled={promptSettingsSaveLocked || updateMeta.isPending || !globalPromptSettingsReady}
                        className="min-h-11 rounded px-1 font-medium text-[var(--primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                      >
                        {localizeUi("ui.chat.summarypopover.previousSummariesSaveAsDefault")}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateMeta.mutate({ id: chatId, summaryContextSources: null })}
                        disabled={updateMeta.isPending || promptSettingsSaveLocked}
                        className="min-h-11 rounded px-1 font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                      >
                        {localizeUi("ui.chat.summarypopover.contextSourcesReset")}
                      </button>
                    </>
                  ) : (
                    <span>{localizeUi("ui.chat.summarypopover.contextSourcesUsingDefault")}</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div>
          <div className="space-y-2">
            {hasPersistedEntries && (
              <div
                className="flex flex-wrap items-center justify-between gap-1.5 px-0.5"
                data-summary-selection-toolbar
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedEntries.some((entry) => !entry.enabled) && (
                    <button
                      type="button"
                      onClick={() => void handleToggleSelectedEntries(true)}
                      disabled={selectedActionPending}
                      className="min-h-11 rounded-md px-2 py-1 text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                    >
                      {localizeUi("chat.summary.selection.enableSelected")}
                    </button>
                  )}
                  {selectedEntries.some((entry) => entry.enabled) && (
                    <button
                      type="button"
                      onClick={() => void handleToggleSelectedEntries(false)}
                      disabled={selectedActionPending}
                      className="min-h-11 rounded-md px-2 py-1 text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                    >
                      {localizeUi("chat.summary.selection.disableSelected")}
                    </button>
                  )}
                  {selectedEntries.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => void handleCombineSelected()}
                      disabled={combiningEntries || generateSummary.isPending || isBatchGenerating || bulkTogglePending}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--primary)]/12 px-2 py-1 text-[0.625rem] font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {combiningEntries ? <Spinner size="sm" /> : <Sparkles size="0.6875rem" />}
                      {combiningEntries
                        ? localizeUi("ui.chat.summarypopover.combiningSummaries")
                        : localizeUi("ui.chat.summarypopover.combineSelectedSummaries", {
                            count: selectedEntries.length,
                          })}
                    </button>
                  )}
                  {selectedEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteSelectedEntries()}
                      disabled={entryMutationPending}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--destructive)]/10 px-2 py-1 text-[0.625rem] font-semibold text-[var(--destructive)] transition-colors hover:bg-[var(--destructive)]/15 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Trash2 size="0.6875rem" />
                      {localizeUi("ui.chat.summarypopover.deleteSelectedSummaries", {
                        count: selectedEntries.length,
                      })}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {displayEntries.length > 1 && hasRangedEntries && (
                    <button
                      type="button"
                      onClick={() => void handleSortEntriesByRange()}
                      disabled={entryMutationPending || !sortedByRangeEntryIds}
                      className="min-h-11 rounded-md px-1 py-0.5 text-[0.625rem] font-semibold text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0"
                    >
                      {localizeUi("ui.chat.summarypopover.sortByRange")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleSelectAllEntries}
                    disabled={entryMutationPending || visiblePersistedEntries.length === 0}
                    className="rounded-md px-1 py-0.5 text-[0.625rem] font-semibold text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {visiblePersistedEntries.length > 0 && selectedEntries.length === visiblePersistedEntries.length
                      ? localizeUi("ui.chat.summarypopover.clearSelection")
                      : localizeUi("ui.chat.summarypopover.selectAll")}
                  </button>
                  {inactiveEntryCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowInactiveSummaries((show) => !show)}
                      className={cn(
                        "rounded-md px-1 py-0.5 text-[0.625rem] font-semibold transition-colors hover:text-[var(--foreground)]",
                        showInactiveSummaries ? "text-[var(--foreground)]" : "text-[var(--muted-foreground)]",
                      )}
                    >
                      {showInactiveSummaries
                        ? localizeUi("ui.chat.summarypopover.hideInactive")
                        : localizeUi("ui.chat.summarypopover.showInactive")}
                    </button>
                  )}
                  {inactiveEntryCount === 0 && <span aria-hidden="true" />}
                  <button
                    type="button"
                    onClick={() => void handleToggleAllEntries()}
                    disabled={entryMutationPending || toggleSummaryEntry.isPending}
                    className="rounded-md px-1 py-0.5 text-[0.625rem] font-semibold text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {enabledEntryCount === 0
                      ? localizeUi("ui.chat.summarypopover.activateAll")
                      : localizeUi("ui.chat.summarypopover.deactivateAll")}
                  </button>
                </div>
              </div>
            )}

            {tokenWarning && (
              <div className="rounded-lg border border-[var(--primary)]/30 bg-[var(--primary)]/10 px-2.5 py-2 text-[0.6875rem] leading-relaxed text-[var(--primary)]">
                {localizeUi("chat.summary.enabledTokenWarning", {
                  count: enabledTokenEstimate,
                  tokens: formatTokenCount(enabledTokenEstimate),
                })}
              </div>
            )}

            {allEntriesDisabled && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)]/20 px-2.5 py-2 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.summarypopover.allSummariesAreDisabledTheModelWillNotReceive")}
              </div>
            )}

            {draftEntry && !displayEntries.some((entry) => entry.id === draftEntry.id) && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--secondary)]/20 px-2.5 py-2 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.summarypopover.newManualSummarySaveItToIncludeItIn")}
              </div>
            )}

            {hasEntries ? (
              <div
                ref={summaryEntryListRef}
                data-summary-entry-root
                className="space-y-2"
                onDragOver={handleSummaryContainerDragOver}
                onDrop={handleSummaryDrop}
              >
                {visibleEntries.map((entry) => {
                  const entryIndex = displayEntries.findIndex((candidate) => candidate.id === entry.id);
                  const reorderable = entryIndex >= 0;
                  const showDropBefore =
                    reorderable &&
                    summaryDropIndex === entryIndex &&
                    draggingEntryIndex !== null &&
                    draggingEntryIndex !== entryIndex &&
                    draggingEntryIndex !== entryIndex - 1;
                  const showDropAfter =
                    reorderable &&
                    entryIndex === displayEntries.length - 1 &&
                    summaryDropIndex === displayEntries.length &&
                    draggingEntryIndex !== null &&
                    draggingEntryIndex !== entryIndex;

                  return (
                    <div key={entry.id} data-summary-entry-id={entry.id}>
                      {showDropBefore && (
                        <div className="mari-chrome-accent-progress mari-accent-animated mx-2 mb-2 h-0.5 rounded-full" />
                      )}
                      <SummaryEntryRow
                        entry={entry}
                        entryIndex={entryIndex}
                        entryCount={displayEntries.length}
                        reorderable={reorderable}
                        dragReady={dragReadyEntryIndex === entryIndex}
                        dragging={draggingEntryIndex === entryIndex}
                        expanded={expandedEntryIds.has(entry.id)}
                        editing={editingEntryId === entry.id}
                        draftEntry={editingEntryId === entry.id ? shownDraftEntry : null}
                        textareaRef={entryTextareaRef}
                        mutationPending={
                          entryMutationPending || pendingToggleIds.has(entry.id) || resummarizingEntryId === entry.id
                        }
                        selected={selectedEntryIds.has(entry.id)}
                        togglePending={pendingToggleIds.has(entry.id)}
                        onDragReadyChange={(ready) => setDragReadyEntryIndex(ready ? entryIndex : null)}
                        onDragStart={(event) => handleSummaryDragStart(entryIndex, event)}
                        onDragOver={(event) => handleSummaryDragOver(entryIndex, event)}
                        onDrop={(event) => {
                          event.stopPropagation();
                          handleSummaryDrop(event);
                        }}
                        onDragEnd={finishSummaryDrag}
                        onTouchStartDrag={(event) => {
                          event.stopPropagation();
                          startSummaryEntryTouchDrag(event, entry.id, {
                            allowInteractiveTarget: true,
                            sourceElement: event.currentTarget.closest<HTMLElement>(
                              '[data-touch-reorder-item="summary-entry"]',
                            ),
                          });
                        }}
                        onMoveUp={() => moveSummaryEntryByOffset(entryIndex, -1)}
                        onMoveDown={() => moveSummaryEntryByOffset(entryIndex, 1)}
                        onToggleSelected={(shiftKey) => handleToggleSelected(entry.id, shiftKey)}
                        onToggleExpanded={() => handleToggleExpanded(entry.id)}
                        onToggleEnabled={(enabled) => handleToggleEntry(entry, enabled)}
                        onStartEdit={() => handleStartEditEntry(entry)}
                        onCancelEdit={handleCancelEditEntry}
                        onSaveEdit={handleSaveEntry}
                        characters={summaryCharacters}
                        onDelete={() =>
                          void (selectedEntryIds.has(entry.id) && selectedEntries.length > 1
                            ? handleDeleteSelectedEntries()
                            : handleDeleteEntry(entry))
                        }
                        dockedToFooter={entry.id === visibleEntries[visibleEntries.length - 1]?.id}
                        stale={staleEntrySet.has(entry.id)}
                        resummarizing={resummarizingEntryId === entry.id}
                        staleActionsDisabled={
                          entryMutationPending ||
                          keepSummaryEntry.isPending ||
                          resummarizeSummaryEntry.isPending ||
                          isGenerating
                        }
                        onResummarize={globalPromptSettingsReady ? () => void handleResummarizeEntry(entry) : undefined}
                        onKeep={() => void handleKeepEntry(entry)}
                      />
                      {showDropAfter && (
                        <div className="mari-chrome-accent-progress mari-accent-animated mx-2 mt-2 h-0.5 rounded-full" />
                      )}
                    </div>
                  );
                })}
              </div>
            ) : allVisibleEntriesHidden ? (
              <button
                type="button"
                onClick={() => setShowInactiveSummaries(true)}
                data-summary-empty=""
                className="w-full rounded-t-lg rounded-b-none border border-b-0 border-dashed border-[var(--border)] bg-[var(--secondary)]/20 p-5 text-center text-xs italic text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]/35"
              >
                {localizeUi("ui.chat.summarypopover.inactiveSummariesAreHiddenShowInactiveSummariesToView")}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCreateManualEntry}
                data-summary-empty=""
                className="w-full rounded-t-lg rounded-b-none border border-b-0 border-dashed border-[var(--border)] bg-[var(--secondary)]/20 p-5 text-center text-xs italic text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]/35"
              >
                {localizeUi("ui.chat.summarypopover.noSummariesYetGenerateOneOrWriteYourOwn")}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Source controls */}
      <div className="mt-3 border-t border-[var(--border)] pt-2.5">
        <div className="mb-2.5 space-y-2">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--foreground)]">{sourceSummary}</p>
              <p className="truncate text-[0.625rem] text-[var(--muted-foreground)]">{sourceDetail}</p>
            </div>
            <div className="min-w-0 text-right">
              <p className="truncate text-xs font-semibold text-[var(--foreground)]">
                {localizeUi("ui.chat.summarypopover.activePrompt")}
              </p>
              <p className="truncate text-[0.625rem] text-[var(--muted-foreground)]">{promptTemplateSummary}</p>
            </div>
          </div>

          {sourceMode === "last" ? (
            <label className="flex items-center justify-between gap-2 text-[0.6875rem] text-[var(--muted-foreground)]">
              <span>{localizeUi("ui.chat.summarypopover.messages")}</span>
              <input
                type="number"
                min={MIN_SUMMARY_MESSAGES}
                max={MAX_SUMMARY_MESSAGES}
                value={localSize}
                onFocus={() => {
                  sizeInputFocused.current = true;
                }}
                onChange={(e) => {
                  setLocalSize(e.target.value);
                  const next = parsePositiveInteger(e.target.value);
                  if (next !== null) {
                    setSummaryPopoverSettings({ contextSize: clampSummaryCount(next) });
                  }
                }}
                onBlur={() => {
                  sizeInputFocused.current = false;
                  const clamped = clampSummaryCount(parsePositiveInteger(localSize) ?? 50);
                  setLocalSize(String(clamped));
                  persistSummaryContextSize(clamped);
                }}
                className="w-16 rounded-md bg-[var(--card)] px-2 py-1 text-center text-xs tabular-nums text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
              />
            </label>
          ) : (
            <div className="space-y-1.5">
              <div className="max-h-[min(16rem,30dvh)] overflow-y-auto pr-1">
                <div className="space-y-1.5">
                  {batchRanges.map((range, rangeIndex) => {
                    const inspection = inspectedBatchRanges.find((candidate) => candidate.id === range.id);
                    const validationMessage = inspection?.error
                      ? summaryBatchRangeErrorMessage(inspection.error, localizeUi)
                      : null;
                    const statusMessage = summaryBatchRangeStatusMessage(range.status, localizeUi);
                    const overlapMessage = inspection?.overlaps
                      ? localizeUi("ui.chat.summarypopover.batchRangeOverlap")
                      : null;
                    return (
                      <div
                        key={range.id}
                        role="group"
                        aria-label={localizeUi("ui.chat.summarypopover.batchRangeNumber", {
                          number: rangeIndex + 1,
                        })}
                        className="min-w-0 space-y-1 rounded-md border border-[var(--border)] bg-[var(--background)]/25 px-2 py-1"
                      >
                        {/* ponytail: a 320px phone fits four digits per field; five need a tighter row or smaller font there. */}
                        <div className="flex min-w-0 items-center gap-1 @sm:gap-2">
                          <span
                            className="w-4 shrink-0 text-center text-sm font-bold tabular-nums text-[var(--foreground)]"
                            aria-hidden="true"
                          >
                            {rangeIndex + 1}
                          </span>
                          <label className="min-w-0 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                            <span className="sr-only">{localizeUi("ui.chat.summarypopover.from")}</span>
                            <input
                              type="number"
                              min={1}
                              max={Math.max(1, totalMessageCount)}
                              value={range.start}
                              disabled={isBatchGenerating}
                              onFocus={() => {
                                rangeInputFocused.current = true;
                              }}
                              onChange={(event) => handleBatchRangeChange(range.id, "start", event.target.value)}
                              onBlur={() => {
                                rangeInputFocused.current = false;
                                setRangeInputBlurs((count) => count + 1);
                              }}
                              aria-invalid={validationMessage ? true : undefined}
                              className={cn(
                                "h-7 w-[5.5rem] max-w-full rounded-md bg-[var(--card)] px-1 text-center text-xs tabular-nums text-[var(--foreground)] ring-1 focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-60 max-sm:[appearance:textfield] max-sm:[&::-webkit-inner-spin-button]:appearance-none max-sm:[&::-webkit-outer-spin-button]:appearance-none",
                                validationMessage || inspection?.overlaps
                                  ? "ring-amber-500/70"
                                  : "ring-[var(--border)]",
                              )}
                              aria-label={localizeUi("ui.chat.summarypopover.batchRangeFrom", {
                                number: rangeIndex + 1,
                              })}
                            />
                          </label>
                          <span
                            className="text-base font-bold leading-none text-[var(--foreground)]"
                            aria-hidden="true"
                          >
                            -
                          </span>
                          <label className="mr-auto min-w-0 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                            <span className="sr-only">{localizeUi("ui.chat.summarypopover.to")}</span>
                            <input
                              type="number"
                              min={1}
                              max={Math.max(1, totalMessageCount)}
                              value={range.end}
                              disabled={isBatchGenerating}
                              onFocus={() => {
                                rangeInputFocused.current = true;
                              }}
                              onChange={(event) => handleBatchRangeChange(range.id, "end", event.target.value)}
                              onBlur={() => {
                                rangeInputFocused.current = false;
                                setRangeInputBlurs((count) => count + 1);
                              }}
                              aria-invalid={validationMessage ? true : undefined}
                              className={cn(
                                "h-7 w-[5.5rem] max-w-full rounded-md bg-[var(--card)] px-1 text-center text-xs tabular-nums text-[var(--foreground)] ring-1 focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-60 max-sm:[appearance:textfield] max-sm:[&::-webkit-inner-spin-button]:appearance-none max-sm:[&::-webkit-outer-spin-button]:appearance-none",
                                validationMessage || inspection?.overlaps
                                  ? "ring-amber-500/70"
                                  : "ring-[var(--border)]",
                              )}
                              aria-label={localizeUi("ui.chat.summarypopover.batchRangeTo", {
                                number: rangeIndex + 1,
                              })}
                            />
                          </label>
                          {/* One slot for every row, so a status icon never narrows its row's fields. */}
                          <div className="flex w-4 shrink-0 justify-center">
                            {range.status === "success" && (
                              <Check size="0.8125rem" className="text-emerald-500" aria-label={statusMessage} />
                            )}
                            {range.status === "failed" && (
                              <div
                                className="relative flex h-5 w-4 items-center justify-center p-0"
                                onMouseEnter={() => setBatchErrorInfoId(range.id)}
                                onMouseLeave={() => setBatchErrorInfoId(null)}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBatchErrorInfoId((current) => (current === range.id ? null : range.id))
                                  }
                                  className="rounded-full p-0 text-[var(--destructive)] transition-colors hover:bg-[var(--destructive)]/10 focus:outline-none focus:ring-1 focus:ring-[var(--destructive)]"
                                  aria-label={localizeUi("ui.chat.summarypopover.batchShowError", {
                                    number: rangeIndex + 1,
                                  })}
                                  aria-expanded={batchErrorInfoId === range.id}
                                >
                                  <AlertTriangle size="0.875rem" />
                                </button>
                                {batchErrorInfoId === range.id && (
                                  <div
                                    role="tooltip"
                                    className="mari-menu absolute right-0 top-full z-20 mt-1 w-48 p-2 text-left text-[0.625rem] leading-snug"
                                  >
                                    {range.error ?? statusMessage}
                                  </div>
                                )}
                              </div>
                            )}
                            {range.status === "running" && (
                              <Spinner size="md" className="text-[var(--primary)]" label={statusMessage} />
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveBatchRange(range.id)}
                            disabled={isBatchGenerating || batchRanges.length === 1}
                            className="rounded-md p-0 text-[var(--destructive)] transition-colors hover:bg-[var(--destructive)]/10 disabled:cursor-not-allowed disabled:opacity-30"
                            title={localizeUi("ui.chat.summarypopover.batchRemoveRange")}
                            aria-label={localizeUi("ui.chat.summarypopover.batchRemoveRangeNumber", {
                              number: rangeIndex + 1,
                            })}
                          >
                            <X size="0.75rem" />
                          </button>
                        </div>
                        <div className="flex min-w-0 items-start gap-1.5 text-[0.625rem] leading-snug text-amber-700 dark:text-amber-400">
                          {(validationMessage || overlapMessage) && (
                            <>
                              <AlertTriangle size="0.75rem" className="mt-0.5 shrink-0" aria-hidden="true" />
                              <p className="min-w-0">{validationMessage ?? overlapMessage}</p>
                            </>
                          )}
                          {range.status === "pending" && <span className="sr-only">{statusMessage}</span>}
                          {range.status === "cancelled" && <span className="sr-only">{statusMessage}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleAddBatchRange}
                  disabled={isBatchGenerating || !nextBatchRange}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[0.625rem] font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus size="0.6875rem" />
                  {localizeUi("ui.chat.summarypopover.batchAddRange")}
                </button>
                <div className="flex flex-wrap items-center justify-end gap-1">
                  {batchCompletedRanges.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearCompletedRanges}
                      disabled={isBatchGenerating}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[0.625rem] font-semibold text-emerald-600 transition-colors hover:bg-emerald-500/10 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-40 dark:text-emerald-400 dark:hover:text-emerald-300"
                      title={localizeUi("ui.chat.summarypopover.batchClearCompleted")}
                    >
                      <CheckCheck size="0.6875rem" />
                      {localizeUi("ui.chat.summarypopover.batchClearCompleted")}
                    </button>
                  )}
                  {batchRanges.length > 1 && (
                    <button
                      type="button"
                      onClick={handleClearExtraRanges}
                      disabled={isBatchGenerating}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[0.625rem] font-semibold text-[var(--destructive)] transition-colors hover:bg-[var(--destructive)]/10 hover:text-[var(--destructive)] disabled:cursor-not-allowed disabled:opacity-40"
                      title={localizeUi("ui.chat.summarypopover.batchClear")}
                    >
                      <Trash2 size="0.6875rem" />
                      {localizeUi("ui.chat.summarypopover.batchClear")}
                    </button>
                  )}
                </div>
              </div>
              {batchRun && (
                <div className="space-y-1.5" aria-live="polite">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                    <div
                      role="progressbar"
                      aria-valuenow={batchRun.completed}
                      aria-valuemin={0}
                      aria-valuemax={batchRun.total}
                      className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
                      style={{
                        width: `${batchRun.total > 0 ? (batchRun.completed / batchRun.total) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <p className="text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
                    {batchRun.currentStart !== null && batchRun.currentEnd !== null
                      ? localizeUi("ui.chat.summarypopover.batchProgressRange", {
                          start: batchRun.currentStart,
                          end: batchRun.currentEnd,
                          completed: batchRun.completed,
                          total: batchRun.total,
                        })
                      : localizeUi("ui.chat.summarypopover.batchProgress", {
                          count: batchRun.total,
                          completed: batchRun.completed,
                          total: batchRun.total,
                        })}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-[auto_1fr] gap-1.5">
          <button
            type="button"
            onClick={handleCreateManualEntry}
            disabled={isBatchGenerating}
            className="flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-[var(--muted-foreground)] transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] active:scale-[0.98]"
            title={localizeUi("ui.chat.summarypopover.writeSummaryEntry")}
          >
            <PenLine size="0.8125rem" />
            {localizeUi("ui.chat.summarypopover.write")}
          </button>
          {sourceMode === "range" ? (
            <div className="flex min-w-0 flex-wrap justify-end gap-1.5">
              {isBatchGenerating ? (
                <button
                  type="button"
                  onClick={handleCancelBatch}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--destructive)]/10 px-3 py-2 text-xs font-semibold text-[var(--destructive)] ring-1 ring-[var(--destructive)]/30 transition-colors hover:bg-[var(--destructive)]/20"
                >
                  <X size="0.8125rem" />
                  {localizeUi("ui.chat.summarypopover.batchCancel")}
                </button>
              ) : (
                <>
                  {batchRemainingRanges.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleBatchGenerate(batchHasPriorRun ? "remaining" : "all")}
                      disabled={!canGenerate}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all",
                        !canGenerate
                          ? "cursor-not-allowed bg-[var(--secondary)] text-[var(--muted-foreground)]"
                          : "bg-[var(--secondary)] text-[var(--foreground)] ring-1 ring-[var(--border)] hover:bg-[var(--accent)] active:scale-[0.98]",
                      )}
                      title={localizeUi("ui.chat.summarypopover.generateSummaryWithAi")}
                    >
                      <Sparkles size="0.8125rem" />
                      {batchHasPriorRun
                        ? localizeUi("ui.chat.summarypopover.batchGenerateRemaining", {
                            count: batchRemainingRanges.length,
                          })
                        : batchRemainingRanges.length === 1
                          ? localizeUi("ui.characters.characterclipcard.generate")
                          : localizeUi("ui.chat.summarypopover.batchGenerateSummaries", {
                              count: batchRemainingRanges.length,
                            })}
                    </button>
                  )}
                  {batchFailedRanges.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleBatchGenerate("failed")}
                      disabled={!globalPromptSettingsReady || batchRangeHasInvalid}
                      className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] transition-all hover:bg-[var(--accent)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RefreshCw size="0.8125rem" />
                      {localizeUi("ui.chat.summarypopover.batchRetryFailed", {
                        count: batchFailedRanges.length,
                      })}
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || !canGenerate}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all",
                isGenerating || !canGenerate
                  ? "cursor-not-allowed bg-[var(--secondary)] text-[var(--muted-foreground)]"
                  : "bg-[var(--secondary)] text-[var(--foreground)] ring-1 ring-[var(--border)] hover:bg-[var(--accent)] active:scale-[0.98]",
              )}
              title={localizeUi("ui.chat.summarypopover.generateSummaryWithAi")}
            >
              {isGenerating ? <Spinner size="sm" /> : <Sparkles size="0.8125rem" />}
              {isGenerating
                ? localizeUi("ui.chat.summarypopover.generatingElapsed", { seconds: generatingSeconds })
                : localizeUi("ui.characters.characterclipcard.generate")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface SummarySettingsToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A Chat Summary on/off row: the shared switch, as in the rest of Chat settings. */
function SummarySettingsToggle({ label, description, checked, onChange }: SummarySettingsToggleProps) {
  return (
    <SettingsSwitch
      label={label}
      description={description}
      checked={checked}
      onChange={onChange}
      labelPosition="start"
      className="justify-between gap-3 rounded-md px-1.5 py-1"
      labelClassName="text-xs text-[var(--popover-foreground)]"
    />
  );
}

const SUMMARY_GROUP_CLASS = "space-y-1 border-t border-[var(--border)]/60 pt-2.5";
const SUMMARY_GROUP_HEADING =
  "text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-[var(--muted-foreground)]";

/** A read-only prompt, clamped to about six lines with a fade, and Show all / Show less under it. */
function ClampedPromptPreview({ text }: { text: string }) {
  const { t: localizeUi } = useUiTranslation();
  const [expanded, setExpanded] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [clamped, setClamped] = useState(false);
  useLayoutEffect(() => {
    const node = ref.current;
    if (node) setClamped(node.scrollHeight > node.clientHeight + 1);
  }, [text, expanded]);
  return (
    <div className="space-y-1">
      <div
        ref={ref}
        data-summary-prompt-preview=""
        className={cn(
          "whitespace-pre-wrap break-words rounded-md bg-[var(--background)]/25 px-2 py-1.5 font-mono text-[0.625rem] leading-relaxed text-[var(--muted-foreground)] ring-1 ring-[var(--border)]",
          !expanded &&
            "max-h-[7.5rem] overflow-hidden [mask-image:linear-gradient(to_bottom,#000_70%,transparent)] [-webkit-mask-image:linear-gradient(to_bottom,#000_70%,transparent)]",
          !expanded && !clamped && "[mask-image:none] [-webkit-mask-image:none]",
        )}
      >
        {text}
      </div>
      {(clamped || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          className="px-0.5 text-[0.6875rem] font-semibold text-[var(--primary)] hover:underline"
        >
          {expanded ? localizeUi("ui.chat.summarypopover.showLess") : localizeUi("ui.chat.summarypopover.showAll")}
        </button>
      )}
    </div>
  );
}

interface SummaryEntryRowProps {
  entry: ChatSummaryEntry;
  entryIndex: number;
  entryCount: number;
  reorderable: boolean;
  dragReady: boolean;
  dragging: boolean;
  expanded: boolean;
  editing: boolean;
  draftEntry: ChatSummaryEntry | null;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  mutationPending: boolean;
  selected: boolean;
  onDragReadyChange: (ready: boolean) => void;
  onDragStart: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDragOver: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDrop: (event: ReactDragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onTouchStartDrag: (event: ReactTouchEvent<HTMLButtonElement>) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  togglePending: boolean;
  onToggleSelected: (shiftKey: boolean) => void;
  onToggleExpanded: () => void;
  onToggleEnabled: (enabled: boolean) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: (entry: ChatSummaryEntry) => void;
  onDelete: () => void;
  dockedToFooter?: boolean;
  characters: Array<{ id: string; name: string }>;
  /** Its messages changed since it was written (#10996). */
  stale?: boolean;
  resummarizing?: boolean;
  staleActionsDisabled?: boolean;
  onResummarize?: () => void;
  onKeep?: () => void;
}

function SummaryEntryRow({
  entry,
  entryIndex,
  entryCount,
  reorderable,
  dragReady,
  dragging,
  expanded,
  editing,
  draftEntry,
  textareaRef,
  mutationPending,
  selected,
  togglePending,
  onDragReadyChange,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onTouchStartDrag,
  onMoveUp,
  onMoveDown,
  onToggleSelected,
  onToggleExpanded,
  onToggleEnabled,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  dockedToFooter = false,
  characters,
  stale = false,
  resummarizing = false,
  staleActionsDisabled = false,
  onResummarize,
  onKeep,
}: SummaryEntryRowProps) {
  const { t: localizeUi } = useUiTranslation();
  const metaLine = getSummaryEntryMetaLine(entry, localizeUi);
  return (
    <div
      data-summary-entry-id={entry.id}
      aria-busy={togglePending}
      data-touch-reorder-item={reorderable ? "summary-entry" : undefined}
      data-touch-reorder-index={reorderable ? entryIndex : undefined}
      draggable={reorderable && (dragReady || isOverhaulActive())}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={cn(
        "group overflow-hidden rounded-lg border shadow-sm shadow-black/10 ring-1 ring-[var(--border)]/25 transition-all",
        dockedToFooter && "rounded-b-none border-b-0",
        expanded
          ? "border-[var(--primary)]/45 bg-[var(--accent)]/22 ring-[var(--primary)]/20"
          : "border-[var(--border)]/80 bg-[var(--secondary)]/28 hover:border-[var(--primary)]/30 hover:bg-[var(--accent)]/30",
        entry.enabled
          ? "text-[var(--foreground)]"
          : "border-dashed bg-[var(--secondary)]/14 text-[var(--muted-foreground)] opacity-75 ring-[var(--border)]/35",
        editing && "border-[var(--primary)]/60 bg-[var(--primary)]/10 ring-[var(--primary)]/30",
        dragging && "opacity-40",
      )}
    >
      <div className="grid grid-cols-[auto_auto_auto_1fr_auto] items-center gap-1.5 px-2 py-1.5">
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            className={cn(
              "cursor-grab rounded p-0.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] active:cursor-grabbing",
              (!reorderable || mutationPending) && "pointer-events-none opacity-30",
            )}
            title={localizeUi("ui.chat.summaryentryrow.dragToReorder")}
            aria-label={localizeUi("ui.chat.summaryentryrow.dragToReorder")}
            disabled={mutationPending}
            tabIndex={reorderable ? undefined : -1}
            onMouseDown={() => onDragReadyChange(true)}
            onMouseUp={() => onDragReadyChange(false)}
            onTouchStart={onTouchStartDrag}
          >
            <GripVertical size="0.875rem" />
          </button>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onMoveUp}
              disabled={!reorderable || entryIndex === 0 || mutationPending}
              className="rounded p-0.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:pointer-events-none disabled:opacity-30"
              title={localizeUi("ui.chat.summaryentryrow.moveSummaryUp", { title: entry.title })}
              aria-label={localizeUi("ui.chat.summaryentryrow.moveSummaryUp", { title: entry.title })}
            >
              <ArrowUp size="0.75rem" />
            </button>
            <button
              type="button"
              onClick={onMoveDown}
              disabled={!reorderable || entryIndex === entryCount - 1 || mutationPending}
              className="rounded p-0.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:pointer-events-none disabled:opacity-30"
              title={localizeUi("ui.chat.summaryentryrow.moveSummaryDown", { title: entry.title })}
              aria-label={localizeUi("ui.chat.summaryentryrow.moveSummaryDown", { title: entry.title })}
            >
              <ArrowDown size="0.75rem" />
            </button>
          </div>
        </div>
        <label className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-md focus-within:ring-2 focus-within:ring-[var(--ring)] sm:min-h-0 sm:min-w-0">
          <Checkbox
            checked={selected}
            onChange={(event) => onToggleSelected((event.nativeEvent as MouseEvent).shiftKey === true)}
            disabled={editing || mutationPending || !reorderable}
            className="h-3.5 w-3.5 accent-[var(--primary)]"
            aria-label={localizeUi("ui.chat.summaryentryrow.selectSummaryEntry", { title: entry.title })}
          />
        </label>
        <button
          type="button"
          onClick={() => onToggleEnabled(!entry.enabled)}
          disabled={mutationPending}
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-50",
            entry.enabled
              ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-1 ring-[var(--primary)]/30"
              : "text-[var(--muted-foreground)] ring-1 ring-[var(--border)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
          )}
          title={
            entry.enabled
              ? localizeUi("ui.chat.summaryentryrow.disableSummary")
              : localizeUi("ui.chat.summaryentryrow.enableSummary")
          }
          aria-label={
            entry.enabled
              ? localizeUi("ui.chat.summaryentryrow.disableSummary")
              : localizeUi("ui.chat.summaryentryrow.enableSummary")
          }
          aria-pressed={entry.enabled}
        >
          {togglePending ? (
            <Spinner size="sm" />
          ) : (
            <Check size="0.6875rem" className={cn(!entry.enabled && "opacity-0")} />
          )}
        </button>

        <button type="button" onClick={onToggleExpanded} className="min-w-0 text-left">
          <div className="flex min-w-0 items-center gap-1.5">
            <SummaryEntryOriginIcon entry={entry} />
            <span className="min-w-0 truncate text-xs font-semibold">{entry.title}</span>
            {entry.chapter && (
              <span
                className="shrink-0 rounded bg-[var(--secondary)] px-1.5 py-0.5 text-[0.5625rem] font-semibold text-[var(--muted-foreground)]"
                data-summary-chapter
              >
                {localizeUi("ui.chat.summarypopover.chapter")}
              </span>
            )}
            {editing && (
              <span className="shrink-0 rounded bg-[var(--primary)]/15 px-1.5 py-0.5 text-[0.5625rem] font-semibold text-[var(--primary)]">
                {localizeUi("ui.panels.imagestyleprofileseditor.editing")}
              </span>
            )}
          </div>
          {/* The badge sits on the range line, so a phone's narrow row never pushes the title out. */}
          <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
            {stale && (
              <span
                data-summary-entry-stale-badge
                className="shrink-0 rounded bg-[var(--warning)]/15 px-1.5 py-px text-[0.5625rem] font-semibold text-[var(--warning)]"
              >
                {localizeUi("ui.chat.summaryentryrow.messagesChanged")}
              </span>
            )}
            <p className="min-w-0 truncate text-[0.625rem] text-[var(--muted-foreground)]">{metaLine}</p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-0.5 rounded-md px-0.5 py-0.5 max-md:opacity-100 md:opacity-55 md:transition-opacity md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <button
            type="button"
            onClick={onToggleExpanded}
            className={cn(
              "rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] active:scale-90",
              expanded && "bg-[var(--accent)] text-[var(--foreground)]",
            )}
            title={
              expanded ? localizeUi("ui.panels.ttsconfigcard.collapse") : localizeUi("ui.panels.ttsconfigcard.expand")
            }
            aria-label={
              expanded
                ? localizeUi("ui.chat.summaryentryrow.collapseSummaryEntry")
                : localizeUi("ui.chat.summaryentryrow.expandSummaryEntry")
            }
          >
            <ChevronRight size="0.75rem" className={cn("transition-transform", expanded && "rotate-90")} />
          </button>
          <button
            type="button"
            onClick={onStartEdit}
            disabled={mutationPending}
            className="rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] active:scale-90"
            title={localizeUi("ui.noodle.noodlepostcard.edit")}
            aria-label={localizeUi("ui.chat.summaryentryrow.editSummaryEntry")}
          >
            <PenLine size="0.75rem" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={mutationPending}
            className="rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] active:scale-90 disabled:cursor-not-allowed disabled:opacity-50"
            title={localizeUi("lorebook.editor.batch.delete")}
            aria-label={localizeUi("ui.chat.summaryentryrow.deleteSummaryEntry")}
          >
            <Trash2 size="0.75rem" />
          </button>
        </div>
      </div>

      {stale && !editing && (
        <div
          data-summary-entry-stale
          className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--border)]/60 px-2.5 py-1.5"
        >
          <div className="flex min-w-48 flex-1 items-start gap-1.5 text-[0.625rem] leading-snug text-[var(--warning)]">
            <AlertTriangle size="0.75rem" className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="min-w-0">{localizeUi("ui.chat.summaryentryrow.messagesChangedHint")}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onResummarize}
              disabled={staleActionsDisabled || !onResummarize}
              className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 py-1 text-[0.625rem] font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0"
              aria-label={localizeUi("ui.chat.summaryentryrow.resummarizeEntry", { title: entry.title })}
            >
              {resummarizing ? (
                <Spinner size="sm" label={localizeUi("ui.chat.summaryentryrow.resummarizing")} />
              ) : (
                <RefreshCw size="0.6875rem" aria-hidden="true" />
              )}
              {localizeUi("ui.chat.summaryentryrow.resummarize")}
            </button>
            <button
              type="button"
              onClick={onKeep}
              disabled={staleActionsDisabled}
              className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 py-1 text-[0.625rem] font-semibold text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0"
              aria-label={localizeUi("ui.chat.summaryentryrow.keepEntryAsIs", { title: entry.title })}
            >
              <Check size="0.6875rem" aria-hidden="true" />
              {localizeUi("ui.chat.summaryentryrow.keepAsIs")}
            </button>
          </div>
        </div>
      )}

      {expanded && (
        <div className="border-t border-[var(--border)]/60 px-2.5 pb-2.5 pt-2">
          {editing && draftEntry ? (
            <SummaryEntryEditor
              entry={draftEntry}
              textareaRef={textareaRef}
              mutationPending={mutationPending}
              characters={characters}
              onCancel={onCancelEdit}
              onSave={onSaveEdit}
            />
          ) : (
            <div className="space-y-3 px-0.5 py-0.5">
              {/* Phones cut the row's title and range short, so an opened summary shows them in full. */}
              <div data-summary-entry-heading className="space-y-0.5 md:hidden">
                <p className="break-words text-xs font-semibold">{entry.title}</p>
                <p className="break-words text-[0.625rem] text-[var(--muted-foreground)]">{metaLine}</p>
              </div>
              {parseSummarySections(entry.content).map((section, sectionIndex) => (
                <SummaryReadableSection
                  key={`${entry.id}-${section.title ?? "summary"}-${sectionIndex}`}
                  section={section}
                  sectionIndex={sectionIndex}
                />
              ))}
              {entry.privateNotes?.map((note, noteIndex) => (
                <SummaryPrivateNoteView key={`${entry.id}-note-${noteIndex}`} note={note} characters={characters} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface SummaryEntryEditorProps {
  entry: ChatSummaryEntry;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  mutationPending: boolean;
  characters: Array<{ id: string; name: string }>;
  onCancel: () => void;
  onSave: (entry: ChatSummaryEntry) => void;
}

function SummaryEntryEditor({
  entry,
  textareaRef,
  mutationPending,
  characters,
  onCancel,
  onSave,
}: SummaryEntryEditorProps) {
  const { t: localizeUi } = useUiTranslation();
  const [draft, setDraft] = useState(() => ({ ...entry }));
  // The title, timeframe, text and private notes are edited here; what the entry covers comes from the panel (a new one follows its scope).
  const notes = draft.privateNotes ?? [];
  const hasNoteText = notes.some((note) => note.text.trim());
  const noteMissingCharacter = notes.some((note) => note.text.trim() && note.characterIds.length === 0);
  const setNotes = (update: (notes: ChatSummaryPrivateNote[]) => ChatSummaryPrivateNote[]) =>
    setDraft((current) => ({ ...current, privateNotes: update(current.privateNotes ?? []) }));
  const metaLine = getSummaryEntryMetaLine(entry, localizeUi);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[0.625rem] text-[var(--muted-foreground)]">
        <span className="min-w-0 truncate">{metaLine || localizeUi("chat.summary.manual")}</span>
        <span>
          {draft.enabled
            ? localizeUi("ui.characters.lorebooktab.active")
            : localizeUi("ui.chat.summaryentryeditor.inactive")}
        </span>
      </div>
      <input
        value={draft.title}
        onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
        maxLength={120}
        placeholder={localizeUi("ui.chat.summaryentryeditor.summaryTitle")}
        className="w-full rounded-md bg-[var(--card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
      />
      <input
        value={draft.timeframe ?? ""}
        onChange={(event) => setDraft((current) => ({ ...current, timeframe: event.target.value }))}
        maxLength={CHAT_SUMMARY_TIMEFRAME_MAX_LENGTH}
        placeholder={localizeUi("ui.chat.summaryentryeditor.timeframePlaceholder")}
        aria-label={localizeUi("ui.chat.summaryentryeditor.timeframe")}
        className="w-full rounded-md bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
      />
      <MacroTextarea
        textareaRef={textareaRef}
        value={draft.content}
        onChange={(content) => setDraft((current) => ({ ...current, content }))}
        rows={7}
        title={localizeUi("ui.chat.summaryentryeditor.summaryTitle")}
        ariaLabel={localizeUi("ui.chat.summaryentryeditor.writeOrPasteASummaryOfThisChat")}
        placeholder={localizeUi("ui.chat.summaryentryeditor.writeOrPasteASummaryOfThisChat")}
        className="max-h-64 min-h-36 rounded-md bg-[var(--card)] text-xs leading-relaxed"
      />
      {notes.map((note, noteIndex) => (
        <SummaryPrivateNoteEditor
          key={noteIndex}
          note={note}
          characters={characters}
          onChange={(next) => setNotes((current) => current.map((item, index) => (index === noteIndex ? next : item)))}
          onDelete={() => setNotes((current) => current.filter((_, index) => index !== noteIndex))}
        />
      ))}
      {notes.length < CHAT_SUMMARY_PRIVATE_NOTES_MAX && characters.length > 0 && (
        <button
          type="button"
          onClick={() => setNotes((current) => [...current, { characterIds: [], text: "" }])}
          className="flex min-h-11 items-center gap-1 rounded-md px-2 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] sm:min-h-0"
        >
          <Plus size="0.625rem" />
          {localizeUi("ui.chat.summaryentryeditor.addPrivateNote")}
        </button>
      )}
      {noteMissingCharacter && (
        <p className="text-[0.625rem] text-[var(--destructive)]">
          {localizeUi("ui.chat.summaryentryeditor.privateNoteNeedsCharacter")}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.tokens.estimate", {
            count: estimateChatSummaryTokens(draft.content),
            tokens: formatTokenCount(estimateChatSummaryTokens(draft.content)),
          })}
        </span>
        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md px-2.5 py-1 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]"
          >
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
          <button
            type="button"
            onClick={() => onSave(draft)}
            disabled={mutationPending || (!draft.content.trim() && !hasNoteText) || noteMissingCharacter}
            className="flex items-center gap-1 rounded-md bg-[var(--secondary)] px-2.5 py-1 text-[0.625rem] font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] transition-all hover:bg-[var(--accent)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save size="0.625rem" />
            {localizeUi("ui.noodle.noodlehome.save")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** A private note in an opened summary: who knows it, the fact, and the summary it came from after a combine. */
function SummaryPrivateNoteView({
  note,
  characters,
}: {
  note: ChatSummaryPrivateNote;
  characters: Array<{ id: string; name: string }>;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <section className="space-y-1 rounded-md border border-dashed border-[var(--border)] px-2 py-1.5">
      <div className="flex min-w-0 items-center gap-1.5 text-[var(--muted-foreground)]">
        <Lock size="0.625rem" className="shrink-0" aria-hidden="true" />
        <h3 className="min-w-0 truncate text-[0.6875rem] font-semibold uppercase">
          {localizeUi("ui.chat.summaryentryrow.knownOnlyTo", { names: privateNoteNames(note, characters, localizeUi) })}
        </h3>
      </div>
      <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--foreground)]/85">{note.text}</p>
      {note.source && <p className="text-[0.5625rem] text-[var(--muted-foreground)]">{note.source}</p>}
    </section>
  );
}

function SummaryPrivateNoteEditor({
  note,
  characters,
  onChange,
  onDelete,
}: {
  note: ChatSummaryPrivateNote;
  characters: Array<{ id: string; name: string }>;
  onChange: (note: ChatSummaryPrivateNote) => void;
  onDelete: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  // A note can name a character who has left the chat; keep it pickable so it can be removed.
  const choices = [
    ...characters,
    ...note.characterIds
      .filter((id) => !characters.some((character) => character.id === id))
      .map((id) => ({ id, name: localizeUi("ui.chat.summaryentryrow.removedCharacter") })),
  ];
  const toggleCharacter = (id: string) =>
    onChange({
      ...note,
      characterIds: note.characterIds.includes(id)
        ? note.characterIds.filter((current) => current !== id)
        : [...note.characterIds, id],
    });
  return (
    <div className="space-y-1.5 rounded-md border border-dashed border-[var(--border)] p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[0.625rem] font-semibold text-[var(--muted-foreground)]">
          <Lock size="0.625rem" className="shrink-0" aria-hidden="true" />
          {localizeUi("ui.chat.summaryentryeditor.privateNoteCharacters")}
        </span>
        <button
          type="button"
          onClick={onDelete}
          className="flex min-h-11 min-w-11 items-center justify-center rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] sm:min-h-0 sm:min-w-0"
          title={localizeUi("ui.chat.summaryentryeditor.deletePrivateNote")}
          aria-label={localizeUi("ui.chat.summaryentryeditor.deletePrivateNote")}
        >
          <Trash2 size="0.75rem" />
        </button>
      </div>
      <div className="flex flex-wrap gap-1">
        {choices.map((character) => {
          const picked = note.characterIds.includes(character.id);
          return (
            <button
              key={character.id}
              type="button"
              onClick={() => toggleCharacter(character.id)}
              aria-pressed={picked}
              className={cn(
                "min-h-11 rounded-md px-2 py-1 text-xs font-semibold transition-colors sm:min-h-0",
                picked
                  ? "bg-[var(--accent)] text-[var(--foreground)] ring-1 ring-[var(--border)]"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
              )}
            >
              {character.name}
            </button>
          );
        })}
      </div>
      <textarea
        value={note.text}
        onChange={(event) => onChange({ ...note, text: event.target.value })}
        maxLength={CHAT_SUMMARY_PRIVATE_NOTE_MAX_LENGTH}
        rows={2}
        placeholder={localizeUi("ui.chat.summaryentryeditor.privateNotePlaceholder")}
        aria-label={localizeUi("ui.chat.summaryentryeditor.privateNotePlaceholder")}
        className="w-full resize-y rounded-md bg-[var(--card)] px-2.5 py-1.5 text-xs leading-relaxed text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
      />
      {note.source && <p className="text-[0.5625rem] text-[var(--muted-foreground)]">{note.source}</p>}
    </div>
  );
}

function SummaryEntryOriginIcon({ entry }: { entry: ChatSummaryEntry }) {
  const { t: localizeUi } = useUiTranslation();
  if (entry.origin === "automated") {
    return (
      <Sparkles
        size="0.75rem"
        className="shrink-0 text-[var(--primary)]"
        aria-label={localizeUi("ui.chat.summaryentryoriginicon.automatedSummary")}
      />
    );
  }
  if (entry.origin === "legacy") {
    return (
      <ScrollText
        size="0.75rem"
        className="shrink-0 text-[var(--muted-foreground)]"
        aria-label={localizeUi("ui.chat.summaryentryoriginicon.legacySummary")}
      />
    );
  }
  return (
    <PenLine
      size="0.75rem"
      className="shrink-0 text-[var(--muted-foreground)]"
      aria-label={localizeUi("ui.chat.summaryentryoriginicon.manualSummary")}
    />
  );
}

interface SummaryReadableSectionProps {
  section: SummarySection;
  sectionIndex: number;
}

function SummaryReadableSection({ section, sectionIndex }: SummaryReadableSectionProps) {
  const paragraphs = section.lines
    .join("\n")
    .split(/\n\s*\n/)
    .filter((paragraph) => paragraph.trim().length > 0);

  return (
    <section className="space-y-1.5">
      {section.title && (
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[0.625rem] font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)]">
            {sectionIndex + 1}
          </span>
          <h3 className="min-w-0 truncate text-[0.6875rem] font-semibold uppercase text-[var(--muted-foreground)]">
            {section.title}
          </h3>
        </div>
      )}
      <div className={cn("space-y-2", section.title && "pl-7")}>
        {paragraphs.map((paragraph, paragraphIndex) => {
          const lines = paragraph.split("\n").filter((line) => line.trim().length > 0);
          const isBulletList = lines.length > 0 && lines.every((line) => SUMMARY_BULLET_PATTERN.test(line.trim()));

          if (isBulletList) {
            return (
              <ul key={paragraphIndex} className="space-y-1 text-xs leading-relaxed text-[var(--foreground)]/85">
                {lines.map((line, lineIndex) => (
                  <li key={lineIndex} className="grid grid-cols-[0.75rem_1fr] gap-1.5">
                    <span className="pt-[0.1875rem] text-[var(--muted-foreground)]">•</span>
                    <span>{line.replace(SUMMARY_BULLET_PATTERN, "")}</span>
                  </li>
                ))}
              </ul>
            );
          }

          return (
            <p key={paragraphIndex} className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--foreground)]/85">
              {paragraph}
            </p>
          );
        })}
      </div>
    </section>
  );
}

interface SummaryPromptTemplateRowProps {
  active: boolean;
  name: string;
  detail: string;
  disabled?: boolean;
  onSelect: () => void;
  onCopy: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

function SummaryPromptTemplateRow({
  active,
  name,
  detail,
  disabled,
  onSelect,
  onCopy,
  onEdit,
  onDelete,
}: SummaryPromptTemplateRowProps) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div
      className={cn(
        "group flex items-center gap-1 rounded-md px-1.5 py-1 transition-colors",
        active
          ? "bg-[var(--accent)] text-[var(--foreground)] ring-1 ring-[var(--border)]"
          : "hover:bg-[var(--accent)]/45",
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        disabled={disabled}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left disabled:cursor-not-allowed disabled:opacity-50"
        title={localizeUi("chat.summary.template.use", { name })}
      >
        <span
          className={cn(
            "flex h-4 w-4 shrink-0 items-center justify-center rounded-full ring-1",
            active
              ? "bg-[var(--accent)] text-[var(--foreground)] ring-[var(--border)]"
              : "text-transparent ring-[var(--border)]",
          )}
        >
          <Check size="0.625rem" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[0.6875rem] font-semibold text-[var(--popover-foreground)]">{name}</span>
          <span className="block truncate text-[0.5625rem] text-[var(--muted-foreground)]">{detail}</span>
        </span>
      </button>
      <button
        type="button"
        onClick={onCopy}
        disabled={disabled}
        className="shrink-0 rounded p-1 text-[var(--muted-foreground)] opacity-80 transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
        title={localizeUi("ui.chat.summaryprompttemplaterow.duplicateTemplate")}
        aria-label={localizeUi("ui.chat.summaryprompttemplaterow.duplicateTemplate")}
      >
        <Copy size="0.625rem" />
      </button>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          disabled={disabled}
          className="shrink-0 rounded p-1 text-[var(--muted-foreground)] opacity-80 transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
          title={localizeUi("ui.chat.summaryprompttemplaterow.editTemplate")}
          aria-label={localizeUi("ui.chat.summaryprompttemplaterow.editTemplate")}
        >
          <PenLine size="0.625rem" />
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          disabled={disabled}
          className="shrink-0 rounded p-1 text-[var(--muted-foreground)] opacity-80 transition-colors hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)] disabled:cursor-not-allowed disabled:opacity-50"
          title={localizeUi("ui.chat.summaryprompttemplaterow.deleteTemplate")}
          aria-label={localizeUi("ui.chat.summaryprompttemplaterow.deleteTemplate")}
        >
          <Trash2 size="0.625rem" />
        </button>
      )}
    </div>
  );
}
