import { scrollBehavior } from "../../lib/reduced-motion";
import { pickFiles } from "../../lib/pick-files";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMatchMedia } from "../../hooks/use-match-media";
import { ChevronDown, ChevronRight, Download, Plus, RefreshCw, Sparkles, Trash2, Upload, X } from "lucide-react";
import {
  CONVERSATION_SCHEDULE_DAYS,
  FREE_ACTIVITY,
  type ConversationMessageIntent,
  type ConversationScheduleLink,
  type ConversationSharedPlan,
  type ConversationPresenceStatus,
  type ScheduleBlock,
  type WeekSchedule,
  applyScheduleLinkEdits,
  getScheduleLinksToPlanAround,
  hashScheduleDays,
  LOCAL_SIDECAR_CONNECTION_ID,
  planScheduleLinkWrites,
  resolveScheduleLinks,
  scheduleLinksSeenFrom,
} from "@marinara-engine/shared";
import { Modal } from "../ui/Modal";
import { api, ApiError } from "../../lib/api-client";
import type { AvatarCrop } from "@marinara-engine/shared";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { useUIStore } from "../../stores/ui.store";
import { ConversationTimeZoneSelect } from "./ConversationTimeZoneSelect";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  createCharacterScheduleExport,
  getCurrentMondayIso,
  MAX_CHARACTER_SCHEDULE_FILE_SIZE,
  parseCharacterScheduleImport,
} from "../../lib/character-schedule-transfer";
import { downloadJsonFile, sanitizeExportFilenamePart } from "../../lib/download-json";
import { useChat } from "../../hooks/use-chats";
import { useCharacter, useScheduleCards, useUpdateCharacter } from "../../hooks/use-characters";
import { readScheduleLinkRoster, rosterScheduleLinkCards } from "../../lib/character-schedule-links";
import { parseClock } from "../../lib/conversation-presence-status";
import { getChatCharacterIds } from "../../lib/chat-macros";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { useScheduleModelDefault, useScheduleRun } from "../../hooks/use-schedule-run";
import { ScheduleRunStatus } from "./ScheduleRunStatus";
import { ScheduleSharedTimeSection } from "./ScheduleSharedTimeSection";
import { useDismiss } from "../../hooks/use-dismiss";
import { ConnectionSelect } from "../connections/ConnectionSelect";
import { Select } from "../ui/Select";
import { Spinner } from "../ui/Spinner";
import { scheduleDayName, scheduleStartDay } from "./schedule-start-day";
import { translate } from "../../localization/i18n";

type CharacterScheduleEditorModalProps = {
  open: boolean;
  /** Omitted when editing from the Character Editor, where no chat is open. */
  chatId?: string;
  characterId: string;
  characterName: string;
  characterAvatarUrl?: string | null;
  characterAvatarCrop?: AvatarCrop | null;
  schedule?: WeekSchedule;
  initialDay?: string | null;
  onClose: () => void;
  /** Switches the host to another character's editor (a Shared time partner); hidden when absent. */
  onOpenCharacter?: (characterId: string) => void;
  /** The characters listed first when linking; defaults to the characters of `chatId`. */
  linkChatCharacterIds?: readonly string[];
  /** Which partners `onOpenCharacter` can open; the rest stay plain text. */
  canOpenCharacter?: (characterId: string) => boolean;
  /** `links` is set only when Shared time was changed; it replaces the links saved on the card. */
  /** Resolves once the card is saved; a rejection keeps the editor and its draft open (the editor shows the error). */
  onSave: (characterId: string, schedule: WeekSchedule, links?: ConversationScheduleLink[]) => Promise<unknown>;
  /** UI overhaul: render inline on the Character schedules page (week calendar + side pane), not in a dialog. */
  embedded?: boolean;
};

type DraftSchedule = {
  days: Record<string, ScheduleBlock[]>;
  inactivityThresholdMinutes: string;
  idleResponseDelayMinutes: string;
  dndResponseDelayMinutes: string;
  autonomousDailyCapOverride: string;
  weekStart: string;
  talkativeness: number;
  routineSummary: string;
  routineSummaryGeneratedAt: string;
  disabledAutonomousIntents: ConversationMessageIntent[];
  /** Carried through a save untouched; the editor has no controls for them. */
  sharedPlans?: ConversationSharedPlan[];
  linkStamps?: Record<string, string>;
};

type DraftScheduleResponse = { schedule: WeekSchedule };

/** Phones: the schedules page's one-day view, where an activity is edited in a sheet. */
const SCHEDULE_PHONE_QUERY = "(max-width: 639.98px)";

type DraftDayResponse = { day: string; blocks: ScheduleBlock[]; weekStart: string };

type RoutineSummaryResponse = { summary: string; generatedAt: string };

type WeekDraftMode = "rewrite" | "adjust" | "vary" | "repair";

const STATUS_OPTIONS: Array<{ value: ConversationPresenceStatus; label: string; className: string }> = [
  { value: "online", label: "chat.presence.status.online", className: "bg-[var(--mari-status-online)]" },
  { value: "idle", label: "chat.presence.status.away", className: "bg-[var(--mari-status-idle)]" },
  { value: "dnd", label: "chat.presence.status.busy", className: "bg-[var(--mari-status-dnd)]" },
  { value: "offline", label: "chat.presence.status.offline", className: "bg-[var(--mari-status-offline)]" },
];

const STATUS_COLORS: Record<ConversationPresenceStatus, string> = {
  online: "bg-[var(--mari-status-online)]",
  idle: "bg-[var(--mari-status-idle)]",
  dnd: "bg-[var(--mari-status-dnd)]",
  offline: "bg-[var(--mari-status-offline)]",
};

const STATUS_LABELS: Record<ConversationPresenceStatus, string> = {
  online: "chat.presence.status.online",
  idle: "chat.presence.status.away",
  dnd: "chat.presence.status.busy",
  offline: "chat.presence.status.offline",
};

const CHECK_IN_STYLES = [
  {
    value: 10,
    label: "ui.chat.characterscheduleeditormodal.checkInStyle.rare",
    chip: "ui.chat.characterscheduleeditormodal.checkInStyle.rareChip",
    hint: "ui.chat.characterscheduleeditormodal.checkInStyle.rareHint",
  },
  {
    value: 30,
    label: "ui.chat.characterscheduleeditormodal.checkInStyle.quiet",
    chip: "ui.chat.characterscheduleeditormodal.checkInStyle.quietChip",
    hint: "ui.chat.characterscheduleeditormodal.checkInStyle.quietHint",
  },
  {
    value: 50,
    label: "ui.chat.characterscheduleeditormodal.checkInStyle.balanced",
    chip: "ui.chat.characterscheduleeditormodal.checkInStyle.balancedChip",
    hint: "ui.chat.characterscheduleeditormodal.checkInStyle.balancedHint",
  },
  {
    value: 70,
    label: "ui.chat.characterscheduleeditormodal.checkInStyle.social",
    chip: "ui.chat.characterscheduleeditormodal.checkInStyle.socialChip",
    hint: "ui.chat.characterscheduleeditormodal.checkInStyle.socialHint",
  },
  {
    value: 90,
    label: "ui.chat.characterscheduleeditormodal.checkInStyle.veryFrequent",
    chip: "ui.chat.characterscheduleeditormodal.checkInStyle.veryFrequentChip",
    hint: "ui.chat.characterscheduleeditormodal.checkInStyle.veryFrequentHint",
  },
] as const;

const CHECK_IN_MOMENTS: Array<{ intent: ConversationMessageIntent; label: string; hint: string }> = [
  {
    intent: "good_morning",
    label: "ui.chat.characterscheduleeditormodal.morning",
    hint: "ui.chat.characterscheduleeditormodal.firstCheckInsAfterWakingUp",
  },
  {
    intent: "good_night",
    label: "ui.chat.characterscheduleeditormodal.goodnight",
    hint: "ui.chat.characterscheduleeditormodal.messagesBeforeGoingOfflineForTheNight",
  },
  {
    intent: "meal_break",
    label: "ui.chat.characterscheduleeditormodal.mealBreaks",
    hint: "ui.chat.characterscheduleeditormodal.quickMessagesDuringMealsOrShortBreaks",
  },
  {
    intent: "after_busy",
    label: "ui.chat.characterscheduleeditormodal.afterBusy",
    hint: "ui.chat.characterscheduleeditormodal.messagesAfterWorkStudyOrFocusedBlocks",
  },
  {
    intent: "long_absence_check_in",
    label: "ui.chat.characterscheduleeditormodal.longAbsence",
    hint: "ui.chat.characterscheduleeditormodal.lowPressureCheckInsAfterALongSilence",
  },
];

const WEEK_DRAFT_MODES: Array<{ value: WeekDraftMode; label: string; hint: string }> = [
  {
    value: "rewrite",
    label: "ui.chat.datablock.rewrite",
    hint: "ui.chat.characterscheduleeditormodal.freshFullWeekDraftFromTheCharacterAnd",
  },
  {
    value: "adjust",
    label: "ui.noodle.noodlerpostcomposer.adjust",
    hint: "ui.chat.characterscheduleeditormodal.preserveMostOfTheRoutineWhileApplyingGuidance",
  },
  {
    value: "vary",
    label: "ui.chat.characterscheduleeditormodal.vary",
    hint: "ui.chat.characterscheduleeditormodal.makeTheWeekVisiblyDifferentButStillPlausible",
  },
  {
    value: "repair",
    label: "mari.context.capability.repair",
    hint: "ui.chat.characterscheduleeditormodal.fixCoverageAndObviousScheduleProblemsWithMinimal",
  },
];

const WEEK_DRAFT_MODE_LABELS: Record<WeekDraftMode, string> = {
  rewrite: "ui.chat.datablock.rewrite",
  adjust: "ui.noodle.noodlerpostcomposer.adjust",
  vary: "ui.chat.characterscheduleeditormodal.vary",
  repair: "mari.context.capability.repair",
};

function cloneDays(schedule?: WeekSchedule): Record<string, ScheduleBlock[]> {
  const days: Record<string, ScheduleBlock[]> = {};
  for (const day of CONVERSATION_SCHEDULE_DAYS) {
    days[day] = (schedule?.days?.[day] ?? []).map((block) => ({
      time: block.time ?? "",
      activity: block.activity ?? "",
      status: block.status ?? "online",
    }));
  }
  return days;
}

function createDraft(schedule?: WeekSchedule): DraftSchedule {
  return {
    days: cloneDays(schedule),
    inactivityThresholdMinutes: String(schedule?.inactivityThresholdMinutes ?? 120),
    idleResponseDelayMinutes:
      typeof schedule?.idleResponseDelayMinutes === "number" ? String(schedule.idleResponseDelayMinutes) : "",
    dndResponseDelayMinutes:
      typeof schedule?.dndResponseDelayMinutes === "number" ? String(schedule.dndResponseDelayMinutes) : "",
    autonomousDailyCapOverride:
      typeof schedule?.autonomousDailyCapOverride === "number" ? String(schedule.autonomousDailyCapOverride) : "",
    weekStart: schedule?.weekStart ?? getCurrentMondayIso(),
    talkativeness: schedule?.talkativeness ?? 50,
    routineSummary: schedule?.routineSummary ?? "",
    routineSummaryGeneratedAt: schedule?.routineSummaryGeneratedAt ?? "",
    disabledAutonomousIntents: Array.isArray(schedule?.disabledAutonomousIntents)
      ? schedule.disabledAutonomousIntents
      : [],
    sharedPlans: schedule?.sharedPlans,
    linkStamps: schedule?.linkStamps,
  };
}

function draftToSchedule(draft: DraftSchedule, schedule?: WeekSchedule): WeekSchedule {
  const next: WeekSchedule = {
    weekStart: draft.weekStart,
    days: draft.days,
    inactivityThresholdMinutes: parseNumber(
      draft.inactivityThresholdMinutes,
      schedule?.inactivityThresholdMinutes ?? 120,
      15,
      360,
    ),
    talkativeness: Math.max(0, Math.min(100, draft.talkativeness)),
    routineSummary: draft.routineSummary.trim() || null,
    routineSummaryGeneratedAt: draft.routineSummaryGeneratedAt || null,
    disabledAutonomousIntents: draft.disabledAutonomousIntents,
  };
  const idleDelay = parseOptionalNumber(draft.idleResponseDelayMinutes, 0, 120);
  const dndDelay = parseOptionalNumber(draft.dndResponseDelayMinutes, 0, 120);
  if (idleDelay !== undefined) next.idleResponseDelayMinutes = idleDelay;
  if (dndDelay !== undefined) next.dndResponseDelayMinutes = dndDelay;
  next.autonomousDailyCapOverride = parseOptionalCap(draft.autonomousDailyCapOverride);
  if (draft.sharedPlans) next.sharedPlans = draft.sharedPlans;
  if (draft.linkStamps) next.linkStamps = draft.linkStamps;
  return next;
}

function parseNumber(value: string, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function parseOptionalNumber(value: string, min: number, max: number): number | undefined {
  if (!value.trim()) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(min, Math.min(max, parsed));
}

function parseOptionalCap(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : null;
}

function parseTimeRange(value: string): { start: number; end: number } | null {
  const [startRaw, endRaw] = value.split("-");
  const start = parseClock(startRaw);
  const end = parseClock(endRaw);
  if (start == null || end == null) return null;
  if (start === end) return { start: 0, end: 1440 };
  return { start, end: end === 0 ? 1440 : end };
}

function blockSegments(block: ScheduleBlock): Array<{
  left: number;
  width: number;
  status: ConversationPresenceStatus;
}> {
  const range = parseTimeRange(block.time);
  if (!range) return [];
  const status = block.status ?? "online";
  const toSegment = (start: number, end: number) => {
    const width = Math.max(0.4, ((end - start) / 1440) * 100);
    return {
      left: (start / 1440) * 100,
      width,
      status,
    };
  };
  if (range.start > range.end) return [toSegment(range.start, 1440), toSegment(0, range.end)];
  return [toSegment(range.start, range.end)];
}

function blocksEqual(left: ScheduleBlock[], right: ScheduleBlock[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((block, index) => {
    const other = right[index];
    return (
      !!other &&
      block.time === other.time &&
      block.activity === other.activity &&
      (block.status ?? "online") === (other.status ?? "online")
    );
  });
}

function getCheckInStyleLabel(value: number): string {
  return translate(getNearestCheckInStyle(value).chip);
}

function getNearestCheckInStyle(value: number): (typeof CHECK_IN_STYLES)[number] {
  return CHECK_IN_STYLES.reduce((nearest, option) =>
    Math.abs(option.value - value) < Math.abs(nearest.value - value) ? option : nearest,
  );
}

function getNearestCheckInStyleIndex(value: number): number {
  const nearest = getNearestCheckInStyle(value);
  return CHECK_IN_STYLES.findIndex((option) => option.value === nearest.value);
}

function getDailyCapLabel(value: string): string {
  const parsed = parseOptionalCap(value);
  return parsed ? translate("ui.chat.characterscheduleeditormodal.limitPerDay", { limit: parsed }) : "";
}

function ScheduleTimeline({ day, blocks }: { day: string; blocks: ScheduleBlock[] }) {
  const { t: localizeUi } = useUiTranslation();
  const now = new Date();
  const todayName = CONVERSATION_SCHEDULE_DAYS[(now.getDay() + 6) % 7];
  const nowLeft = ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100;
  const rulerHours = Array.from({ length: 25 }, (_, hour) => hour);

  return (
    <div className="space-y-1.5">
      <div className="relative h-4 overflow-hidden rounded-[3px] bg-[var(--background)] ring-1 ring-[var(--border)]">
        {blocks.flatMap((block, index) =>
          blockSegments(block).map((segment, segmentIndex) => (
            <div
              key={`${index}-${segmentIndex}`}
              className={cn("absolute top-1/2 h-2 -translate-y-1/2 opacity-80", STATUS_COLORS[segment.status])}
              style={{
                left: `calc(${segment.left}% + 1px)`,
                width: `calc(${segment.width}% - 2px)`,
                minWidth: "2px",
                borderRadius: "3px",
              }}
              title={localizeUi("ui.chat.scheduletimeline.value1Value2", {
                value1: block.time,
                value2: block.activity || localizeUi(STATUS_LABELS[segment.status]),
              })}
            />
          )),
        )}
        {day === todayName && (
          <div
            className="absolute inset-y-0 z-10 w-1 -translate-x-1/2 bg-[var(--primary)]"
            style={{ left: `${nowLeft}%` }}
          />
        )}
      </div>
      <div className="relative h-4 text-[0.5625rem] max-sm:text-[13px] tabular-nums text-[var(--muted-foreground)]/70">
        {day === todayName && (
          <div
            className="absolute top-0 z-10 h-0 w-0 -translate-x-1/2 border-x-[5px] border-b-[7px] border-x-transparent border-b-[var(--primary)]"
            style={{ left: `${nowLeft}%` }}
            title={localizeUi("ui.chat.scheduletimeline.currentTime")}
          />
        )}
        {rulerHours.map((hour) => {
          const major = hour === 0 || hour === 6 || hour === 12 || hour === 18 || hour === 24;
          const label = hour === 0 || hour === 24 ? "00" : String(hour).padStart(2, "0");
          return (
            <div
              key={hour}
              className={cn(
                "absolute top-0 flex flex-col items-center",
                hour === 0
                  ? "translate-x-0 items-start"
                  : hour === 24
                    ? "-translate-x-full items-end"
                    : "-translate-x-1/2",
              )}
              style={{ left: `${(hour / 24) * 100}%` }}
            >
              <span className={cn("w-px bg-[var(--border)]", major ? "h-2" : "h-1")} />
              {major && <span className="mt-0.5">{label}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CharacterScheduleEditorModal({
  open,
  chatId,
  characterId,
  characterName,
  characterAvatarUrl,
  characterAvatarCrop,
  schedule,
  initialDay,
  onClose,
  onOpenCharacter,
  linkChatCharacterIds,
  canOpenCharacter,
  onSave,
  embedded = false,
}: CharacterScheduleEditorModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const { data: chat, isLoading: chatLoading } = useChat(chatId ?? null);
  const chatCharacterIdsRaw = chat?.characterIds;
  const linkPinnedIds = useMemo(
    () => linkChatCharacterIds ?? (chatId ? getChatCharacterIds({ characterIds: chatCharacterIdsRaw }) : undefined),
    [linkChatCharacterIds, chatId, chatCharacterIdsRaw],
  );
  const [generationConnectionId, setGenerationConnectionId] = useState<string | null>(null);
  const [weekRequestMode, setWeekRequestMode] = useState("week");
  const [weekGenerationDay, setWeekGenerationDay] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState("");
  const [draft, setDraft] = useState<DraftSchedule>(() => createDraft(schedule));
  // On the schedules page the calendar opens on today, so today's activities are editable straight away
  // instead of only after picking some other day (phone panel p8-05).
  const [expandedDay, setExpandedDay] = useState<string | null>(() => scheduleStartDay(initialDay, embedded));
  /** Phone day view: the block just tapped, scrolled to and highlighted in the day's editor below. */
  const [focusBlock, setFocusBlock] = useState<string | null>(null);
  // Phones, on the schedules page: the picked or added activity opens in a sheet over the day's timeline, so the
  // timeline stays where it was instead of the page scrolling away to the day's list (phone panel p8-14).
  const phoneSheet = useMatchMedia(SCHEDULE_PHONE_QUERY) && embedded;
  const sheetBlock = phoneSheet ? focusBlock : null;
  useEffect(() => {
    if (!focusBlock || phoneSheet) return;
    const row = document.querySelector<HTMLElement>(`[data-sched-block="${CSS.escape(focusBlock)}"]`);
    if (!row) return;
    // Stays marked until another block is tapped, so it is easy to find again after a look at the calendar.
    row.scrollIntoView({ block: "center", behavior: scrollBehavior() });
  }, [focusBlock, phoneSheet]);
  const [generationGuidance, setGenerationGuidance] = useState("");
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [isGeneratingWeek, setIsGeneratingWeek] = useState(false);
  const [generatingDay, setGeneratingDay] = useState<string | null>(null);
  const [summaryStale, setSummaryStale] = useState(false);
  const [dayGuidance, setDayGuidance] = useState<Record<string, string>>({});
  const [dayGenerationStatus, setDayGenerationStatus] = useState<Record<string, string>>({});
  const [openStatusMenu, setOpenStatusMenu] = useState<string | null>(null);
  const statusMenuRef = useRef<HTMLDivElement | null>(null);
  const [tuningOpen, setTuningOpen] = useState(false);
  const [weekGuideOpen, setWeekGuideOpen] = useState(false);
  const [weekDraftMode, setWeekDraftMode] = useState<WeekDraftMode>(() => (schedule ? "adjust" : "rewrite"));
  const draftRef = useRef(draft);
  const generationAbortRef = useRef<AbortController | null>(null);
  const generationErrorRef = useRef<HTMLDivElement | null>(null);
  const [repairDraft, setRepairDraft] = useState<{ text: string; day?: string } | null>(null);
  // Shared time: every pair seen from this character; null until edited.
  const [linksDraft, setLinksDraft] = useState<ConversationScheduleLink[] | null>(null);
  const { data: characterRows } = useScheduleCards(open);
  // The list holds the character library only; a cast member moved to personas still has its own card loaded here.
  const { data: editedRow } = useCharacter(open && characterId ? characterId : null);
  // Link owners filed as personas still shape this character's drafts (the server reads both libraries).
  const { data: personaCardRows } = useScheduleCards(open, "persona");
  const linkRoster = useMemo(() => {
    const roster = readScheduleLinkRoster(characterRows);
    for (const [id, entry] of readScheduleLinkRoster(personaCardRows)) if (!roster.has(id)) roster.set(id, entry);
    if (!roster.has(characterId)) {
      for (const [id, entry] of readScheduleLinkRoster(editedRow ? [editedRow] : [])) roster.set(id, entry);
    }
    return roster;
  }, [characterId, characterRows, editedRow, personaCardRows]);
  // Both lists must be in: before that the saved links are unknown, and a save would overwrite them.
  const linkRosterReady = characterRows !== undefined && personaCardRows !== undefined && linkRoster.has(characterId);
  const linkCards = useMemo(() => rosterScheduleLinkCards(linkRoster), [linkRoster]);
  const savedLinks = useMemo(() => scheduleLinksSeenFrom(characterId, linkCards), [characterId, linkCards]);
  const updateCharacter = useUpdateCharacter();
  const conversationTimeZone = useUIStore((state) => state.conversationTimeZone);
  // Redrafts the characters that plan around this one: after a Save that changed the week, and from Shared time.
  const scheduleRun = useScheduleRun({
    roster: linkRoster,
    chatId,
    timeZone: conversationTimeZone,
    connectionId: generationConnectionId,
  });
  /** Characters offered a redraft after Save; this character stays out of the run and so stays fixed. */
  const [cascadeIds, setCascadeIds] = useState<string[] | null>(null);
  const cascadeRunning = !!cascadeIds && scheduleRun.running;
  /** Partners just redrafted from Shared time; cleared when another run starts or the character changes. */
  const [redraftedIds, setRedraftedIds] = useState<string[]>([]);
  /** The links drafts and Save use: the edits, else the saved pairs once both card lists are in. */
  const effectiveLinks = linksDraft ?? (linkRosterReady ? savedLinks : undefined);
  /**
   * Writes the Shared time edits of other characters' cards (a link stays on the card that stores it, and a pair
   * stored on both keeps this character's link), then resolves to this card's links for onSave, when they change.
   * Rejects when one of those writes fails, so the caller saves nothing and keeps the editor open; a retried Save
   * plans again from the refreshed cards.
   */
  const commitLinkWrites = async (): Promise<ConversationScheduleLink[] | undefined> => {
    if (!linkRosterReady) return undefined;
    const writes = planScheduleLinkWrites(characterId, linkCards, linksDraftRef.current ?? savedLinks);
    const results = await Promise.allSettled(
      [...writes]
        .filter(([id]) => id !== characterId)
        .map(([id, links]) =>
          updateCharacter.mutateAsync({
            id,
            data: { extensions: { conversationScheduleLinks: links } },
            skipVersionSnapshot: true,
          }),
        ),
    );
    const failed = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (failed) throw failed.reason;
    return writes.get(characterId);
  };
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  // False once this editor is closed or unmounted (switching chats unmounts it), so a save that
  // finishes later does not close a newer editor in its place.
  const activeRef = useRef(open);
  useEffect(() => {
    activeRef.current = open;
    return () => {
      activeRef.current = false;
    };
  }, [open]);
  const commitLinkWritesRef = useRef(commitLinkWrites);
  const linksDraftRef = useRef(linksDraft);
  useEffect(() => {
    linksDraftRef.current = linksDraft;
    commitLinkWritesRef.current = commitLinkWrites;
  });
  const scheduleDefault = useScheduleModelDefault(chat?.connectionId);
  const { availableConnections, hasRandomPool, loading: connectionsLoading } = scheduleDefault;
  // No pick follows the Schedules job; the request then carries no connection and the server decides.
  const connectionId = generationConnectionId ?? scheduleDefault.id;
  const selectedConnection = availableConnections.find((connection) => connection.id === connectionId);
  const generationUnavailable =
    connectionsLoading ||
    (!!chatId && chatLoading) ||
    (!selectedConnection &&
      !(connectionId === "random" && hasRandomPool) &&
      connectionId !== LOCAL_SIDECAR_CONNECTION_ID);
  const generationBusy = isGeneratingSummary || isGeneratingWeek || !!generatingDay;
  const closeEditor = () => {
    generationAbortRef.current?.abort();
    scheduleRun.stop();
    onClose();
  };
  // A save in flight would otherwise write a reopened editor's reset draft.
  const requestClose = () => {
    if (savingRef.current || cascadeRunning) return;
    closeEditor();
  };
  // Same guard as closing: nothing switches while a save or the redraft panel's run is in flight.
  const openCharacter = onOpenCharacter
    ? async (id: string) => {
        if (savingRef.current || cascadeRunning) return;
        // Switching drops the draft, so ask first when it holds edits.
        const edited =
          linksDraftRef.current != null || JSON.stringify(draftRef.current) !== JSON.stringify(createDraft(schedule));
        if (
          edited &&
          !(await showConfirmDialog({
            title: localizeUi("ui.chat.characterscheduleeditormodal.switchTitle"),
            message: localizeUi("ui.chat.characterscheduleeditormodal.switchMessage"),
            confirmLabel: localizeUi("ui.chat.characterscheduleeditormodal.switchConfirm"),
            cancelLabel: localizeUi("chat.delete.dialog.cancel"),
            tone: "destructive",
          }))
        ) {
          return;
        }
        onOpenCharacter(id);
      }
    : undefined;

  useEffect(() => {
    if (generationError) generationErrorRef.current?.scrollIntoView({ block: "nearest" });
  }, [generationError]);

  useLayoutEffect(
    () => () => {
      generationAbortRef.current?.abort();
    },
    [open, characterId],
  );

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  // The saved schedule's hash when the editor opened for this character: Generate summary also saves the draft, so
  // the prop alone can no longer tell whether Save schedule changed the week.
  const openedHashRef = useRef<string | null>(null);
  const appliedRef = useRef<{ characterId: string; initialDay?: string | null; json: string; bare: string } | null>(
    null,
  );

  useEffect(() => {
    if (!open) {
      appliedRef.current = null;
      return;
    }
    const json = JSON.stringify(schedule ?? null);
    const bare = JSON.stringify(schedule ? { ...schedule, linkStamps: undefined } : null);
    const applied = appliedRef.current;
    // A refetch with the same content keeps the draft being edited. A restamp (a redraft this editor started) changes
    // only the stamps: take them and keep the unsaved edits.
    if (applied && applied.characterId === characterId && applied.initialDay === initialDay && applied.bare === bare) {
      if (applied.json !== json) {
        appliedRef.current = { ...applied, json };
        setDraft((current) => ({ ...current, linkStamps: schedule?.linkStamps }));
      }
      return;
    }
    if (!applied || applied.characterId !== characterId) openedHashRef.current = hashScheduleDays(schedule);
    appliedRef.current = { characterId, initialDay, json, bare };
    setDraft(createDraft(schedule));
    setExpandedDay(initialDay && CONVERSATION_SCHEDULE_DAYS.includes(initialDay) ? initialDay : null);
    setGenerationGuidance("");
    setSummaryStale(false);
    setDayGuidance({});
    setDayGenerationStatus({});
    setOpenStatusMenu(null);
    setTuningOpen(false);
    setWeekGuideOpen(false);
    setWeekDraftMode(schedule ? "adjust" : "rewrite");
    setGenerationError("");
    setRepairDraft(null);
  }, [characterId, initialDay, open, schedule]);

  // Link edits are their own draft. A summary save changes the schedule prop, which resets the blocks above, but
  // must not drop links not saved yet; only opening the editor or switching character starts them over.
  useEffect(() => {
    if (open) setLinksDraft(null);
    setCascadeIds(null);
    setRedraftedIds([]);
    scheduleRun.reset();
  }, [characterId, open, scheduleRun.reset]);

  useEffect(() => {
    setGenerationConnectionId(null);
    setIsGeneratingWeek(false);
    setWeekGenerationDay(null);
    setIsGeneratingSummary(false);
    setGeneratingDay(null);
  }, [characterId, open]);

  useDismiss(statusMenuRef, open && openStatusMenu !== null, () => setOpenStatusMenu(null));

  const markSummaryStale = () => {
    if (draftRef.current.routineSummary.trim()) setSummaryStale(true);
  };

  const applyDraftAndMarkSummaryStale = (updater: (current: DraftSchedule) => DraftSchedule) => {
    setDraft((current) => {
      const next = updater(current);
      draftRef.current = next;
      return next;
    });
    markSummaryStale();
  };

  const updateSetting = (field: keyof Omit<DraftSchedule, "days" | "weekStart" | "talkativeness">, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
  };

  const updateTalkativeness = (value: string) => {
    const parsed = Number(value);
    setDraft((current) => ({
      ...current,
      talkativeness: Number.isFinite(parsed) ? Math.max(0, Math.min(100, Math.round(parsed))) : current.talkativeness,
    }));
  };

  const toggleCheckInMoment = (intent: ConversationMessageIntent) => {
    setDraft((current) => {
      const disabled = new Set(current.disabledAutonomousIntents);
      if (disabled.has(intent)) disabled.delete(intent);
      else disabled.add(intent);
      return { ...current, disabledAutonomousIntents: Array.from(disabled) };
    });
  };

  const updateBlock = (day: string, index: number, patch: Partial<ScheduleBlock>) => {
    markSummaryStale();
    setDraft((current) => {
      const blocks = [...(current.days[day] ?? [])];
      blocks[index] = { ...blocks[index]!, ...patch };
      return { ...current, days: { ...current.days, [day]: blocks } };
    });
  };

  const addBlock = (day: string, time = "09:00-10:00") => {
    markSummaryStale();
    // The new activity is scrolled to and marked, wherever the day's list ends.
    setFocusBlock(`${day}-${draft.days[day]?.length ?? 0}`);
    setDraft((current) => ({
      ...current,
      days: {
        ...current.days,
        [day]: [...(current.days[day] ?? []), { time, activity: FREE_ACTIVITY, status: "online" }],
      },
    }));
    setExpandedDay(day);
  };

  const removeBlock = (day: string, index: number) => {
    markSummaryStale();
    setOpenStatusMenu(null);
    // The marked (or sheet's) activity is gone; the index would otherwise point at the one after it.
    setFocusBlock(null);
    setDraft((current) => ({
      ...current,
      days: { ...current.days, [day]: (current.days[day] ?? []).filter((_, blockIndex) => blockIndex !== index) },
    }));
  };

  const currentSchedule = draftToSchedule(draft, schedule);
  // What is saved, in the same shape, so the page only says "Unsaved changes" when there are some
  // (game panel 6, M6: it always said "Unsaved draft"). A character with no schedule yet can always save.
  const unsaved =
    !schedule ||
    linksDraft !== null ||
    JSON.stringify(currentSchedule) !== JSON.stringify(draftToSchedule(createDraft(schedule), schedule));
  const enabledMomentCount = CHECK_IN_MOMENTS.filter(
    (option) => !draft.disabledAutonomousIntents.includes(option.intent),
  ).length;
  const momentsLabel =
    enabledMomentCount === CHECK_IN_MOMENTS.length
      ? localizeUi("ui.chat.characterscheduleeditormodal.naturalMoments")
      : enabledMomentCount === 0
        ? localizeUi("ui.chat.characterscheduleeditormodal.basicCheckInsOnly")
        : localizeUi("ui.chat.characterscheduleeditormodal.momentsOn", { count: enabledMomentCount });

  const validateDailyCap = (value = draft.autonomousDailyCapOverride) => {
    if (!value.trim() || parseOptionalCap(value) !== null) return true;
    toast.error(localizeUi("ui.chat.characterscheduleeditormodal.dailySafetyLimitInvalid"));
    return false;
  };

  const generateSummary = async () => {
    if (generationAbortRef.current || !validateDailyCap()) return;
    const controller = new AbortController();
    generationAbortRef.current = controller;
    setGenerationError("");
    setIsGeneratingSummary(true);
    let committing = false;
    try {
      const result = await api.post<RoutineSummaryResponse>(
        "/conversation/schedule/summary",
        {
          chatId,
          characterId,
          schedule: currentSchedule,
          guidance: generationGuidance,
          connectionId: generationConnectionId ?? undefined,
          debugMode: useUIStore.getState().debugMode,
        },
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      const nextDraft = {
        ...draftRef.current,
        routineSummary: result.summary,
        routineSummaryGeneratedAt: result.generatedAt,
      };
      if (!validateDailyCap(nextDraft.autonomousDailyCapOverride)) return;
      draftRef.current = nextDraft;
      setDraft(nextDraft);
      // The saved blocks may come from drafts that used unsaved links; save those links with them.
      // Saving locks the editor like Save schedule does, so it can't be closed halfway.
      savingRef.current = true;
      committing = true;
      setSaving(true);
      let links: ConversationScheduleLink[] | undefined;
      try {
        links = await commitLinkWritesRef.current();
      } catch (linkError) {
        // The summary stays in the draft; Save schedule retries the link writes with it.
        toastError(linkError, localizeUi("ui.chat.characterscheduleeditormodal.failedToSaveSchedule"));
        return;
      }
      await onSave(characterId, draftToSchedule(nextDraft, schedule), links);
      setSummaryStale(false);
    } catch (error) {
      if (controller.signal.aborted) return;
      const message =
        error instanceof Error
          ? error.message
          : localizeUi("ui.chat.characterscheduleeditormodal.failedToGenerateRoutineSummary");
      setGenerationError(message);
    } finally {
      if (committing) {
        savingRef.current = false;
        setSaving(false);
      }
      if (generationAbortRef.current === controller) {
        generationAbortRef.current = null;
        setIsGeneratingSummary(false);
      }
    }
  };

  const generateWeek = async () => {
    if (generationAbortRef.current || !validateDailyCap()) return;
    const controller = new AbortController();
    generationAbortRef.current = controller;
    setGenerationError("");
    setRepairDraft(null);
    setIsGeneratingWeek(true);
    let requestedDay: string | undefined;
    try {
      const payload = {
        chatId,
        characterId,
        connectionId: generationConnectionId ?? undefined,
        guidance: generationGuidance,
        draftMode: weekDraftMode,
        timeZone: useUIStore.getState().conversationTimeZone,
        debugMode: useUIStore.getState().debugMode,
        links: effectiveLinks,
      };
      let nextSchedule = currentSchedule;
      if (weekRequestMode === "day") {
        for (const day of CONVERSATION_SCHEDULE_DAYS) {
          requestedDay = day;
          controller.signal.throwIfAborted();
          setWeekGenerationDay(day);
          const result = await api.post<DraftDayResponse>(
            "/conversation/schedule/draft",
            {
              ...payload,
              mode: "day",
              day,
              schedule: nextSchedule,
              dayGuidance: dayGuidance[day],
            },
            { signal: controller.signal },
          );
          if (controller.signal.aborted) return;
          nextSchedule = {
            ...nextSchedule,
            weekStart: result.weekStart,
            days: { ...nextSchedule.days, [day]: result.blocks },
          };
          applyDraftAndMarkSummaryStale((current) => ({
            ...current,
            weekStart: nextSchedule.weekStart,
            days: nextSchedule.days,
          }));
        }
      } else {
        const result = await api.post<DraftScheduleResponse>(
          "/conversation/schedule/draft",
          {
            ...payload,
            mode: "week",
            schedule: currentSchedule,
          },
          { signal: controller.signal },
        );
        nextSchedule = result.schedule;
      }
      if (controller.signal.aborted) return;
      applyDraftAndMarkSummaryStale((current) => ({
        ...createDraft(nextSchedule),
        routineSummary: current.routineSummary,
        routineSummaryGeneratedAt: current.routineSummaryGeneratedAt,
        disabledAutonomousIntents: current.disabledAutonomousIntents,
        sharedPlans: nextSchedule.sharedPlans ?? current.sharedPlans,
        linkStamps: nextSchedule.linkStamps ?? current.linkStamps,
      }));
    } catch (error) {
      if (controller.signal.aborted) return;
      preserveFailedOutput(error, requestedDay);
      const message =
        error instanceof Error
          ? error.message
          : localizeUi("ui.chat.characterscheduleeditormodal.failedToRegenerateSchedule");
      setGenerationError(message);
    } finally {
      if (generationAbortRef.current === controller) {
        generationAbortRef.current = null;
        setIsGeneratingWeek(false);
        setWeekGenerationDay(null);
      }
    }
  };

  const generateDay = async (day: string) => {
    if (generationAbortRef.current || !validateDailyCap()) return;
    const controller = new AbortController();
    generationAbortRef.current = controller;
    setGenerationError("");
    setRepairDraft(null);
    setGeneratingDay(day);
    setDayGenerationStatus((current) => ({ ...current, [day]: `Regenerating ${day}...` }));
    const previousBlocks = draft.days[day] ?? [];
    const specificGuidance = dayGuidance[day]?.trim() ?? "";
    try {
      const result = await api.post<DraftDayResponse>(
        "/conversation/schedule/draft",
        {
          chatId,
          characterId,
          mode: "day",
          day,
          schedule: currentSchedule,
          guidance: generationGuidance,
          dayGuidance: specificGuidance,
          timeZone: useUIStore.getState().conversationTimeZone,
          connectionId: generationConnectionId ?? undefined,
          debugMode: useUIStore.getState().debugMode,
          links: effectiveLinks,
        },
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      applyDraftAndMarkSummaryStale((current) => ({
        ...current,
        weekStart: result.weekStart,
        days: { ...current.days, [result.day]: result.blocks },
      }));
      if (blocksEqual(previousBlocks, result.blocks)) {
        setDayGenerationStatus((current) => ({
          ...current,
          [day]: localizeUi("ui.chat.characterscheduleeditormodal.noVisibleChangesReturned"),
        }));
        toast.message(localizeUi("ui.chat.characterscheduleeditormodal.theModelReturnedTheSameDayTryStronger"));
      } else {
        setDayGenerationStatus((current) => ({
          ...current,
          [day]: specificGuidance
            ? localizeUi("ui.chat.characterscheduleeditormodal.value1GuidanceApplied", { value1: day })
            : localizeUi("ui.chat.characterscheduleeditormodal.value1Regenerated", { value1: day }),
        }));
        toast.success(
          specificGuidance
            ? localizeUi("ui.chat.characterscheduleeditormodal.value1GuidanceApplied", { value1: day })
            : localizeUi("ui.chat.characterscheduleeditormodal.value1Regenerated", { value1: day }),
        );
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      preserveFailedOutput(error, day);
      setDayGenerationStatus((current) => ({
        ...current,
        [day]: localizeUi("ui.chat.characterscheduleeditormodal.failedToRegenerateValue1", { value1: day }),
      }));
      const message =
        error instanceof Error
          ? error.message
          : localizeUi("ui.chat.characterscheduleeditormodal.failedToRegenerateValue1", { value1: day });
      setGenerationError(message);
    } finally {
      if (generationAbortRef.current === controller) {
        generationAbortRef.current = null;
        setGeneratingDay(null);
        if (controller.signal.aborted) setDayGenerationStatus((current) => ({ ...current, [day]: "" }));
      }
    }
  };

  const preserveFailedOutput = (error: unknown, day?: string) => {
    const payload = error instanceof ApiError ? error.payload : null;
    if (payload && typeof payload === "object" && "rawResponse" in payload && typeof payload.rawResponse === "string") {
      setRepairDraft({ text: payload.rawResponse, day });
    }
  };

  const applyRepairedOutput = () => {
    if (!repairDraft) return;
    try {
      const parsed: unknown = JSON.parse(repairDraft.text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
      const value = parsed as Record<string, unknown>;
      if (repairDraft.day && !Array.isArray(value.blocks)) throw new Error();
      const candidate = {
        ...currentSchedule,
        days: repairDraft.day
          ? { ...currentSchedule.days, [repairDraft.day]: value.blocks }
          : { ...currentSchedule.days, ...(value.days as Record<string, unknown>) },
      };
      if (!repairDraft.day && (!value.days || typeof value.days !== "object" || Array.isArray(value.days))) {
        throw new Error();
      }
      const result = parseCharacterScheduleImport(candidate, currentSchedule.weekStart);
      if (!result.ok) throw new Error();
      applyDraftAndMarkSummaryStale((current) => ({ ...current, days: result.schedule.days }));
      setRepairDraft(null);
      setGenerationError("");
    } catch {
      setGenerationError(localizeUi("schedule.repair.invalid"));
    }
  };

  /** Saved schedules of other characters that plan around this one, as the links will be once Save writes them. */
  const findScheduleDependents = () => {
    if (!linkRosterReady) return [];
    const cards = applyScheduleLinkEdits(characterId, linkCards, linksDraftRef.current ?? savedLinks);
    return [...linkRoster.values()]
      .filter(
        (entry) =>
          entry.id !== characterId &&
          entry.schedule &&
          getScheduleLinksToPlanAround(resolveScheduleLinks(entry.id, cards)).some(
            (link) => link.characterId === characterId,
          ),
      )
      .map((entry) => entry.id);
  };

  const save = () => {
    if (!validateDailyCap()) return;
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    const nextSchedule = draftToSchedule(draftRef.current, schedule);
    // Those who plan around this schedule are offered a redraft when its blocks changed.
    const nextHash = hashScheduleDays(nextSchedule);
    const dependentIds =
      (openedHashRef.current ?? hashScheduleDays(schedule)) === nextHash ? [] : findScheduleDependents();
    void commitLinkWrites()
      .then(async (links) => {
        await onSave(characterId, nextSchedule, links);
        openedHashRef.current = nextHash;
        if (embedded) {
          // The page stays open: the saved links are the new starting point.
          setLinksDraft(null);
          toast.success(localizeUi("ui.chat.characterscheduleeditormodal.scheduleSaved"));
        }
        if (!activeRef.current) return;
        if (dependentIds.length > 0) {
          scheduleRun.reset();
          setCascadeIds(dependentIds);
        } else if (!embedded) closeEditor();
      })
      .catch((error: unknown) =>
        toastError(error, localizeUi("ui.chat.characterscheduleeditormodal.failedToSaveSchedule")),
      )
      .finally(() => {
        savingRef.current = false;
        setSaving(false);
      });
  };

  const exportSchedule = () => {
    if (!validateDailyCap()) return;
    void downloadJsonFile(
      createCharacterScheduleExport(currentSchedule, characterName),
      `${sanitizeExportFilenamePart(characterName, "character")}.marinara-schedule.json`,
    ).then((saveStatus) => {
      if (saveStatus === "saved") toast.success(localizeUi("ui.chat.characterscheduleeditormodal.scheduleExported"));
    });
  };

  const importSchedule = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > MAX_CHARACTER_SCHEDULE_FILE_SIZE) {
        toast.error(localizeUi("ui.chat.characterscheduleeditormodal.scheduleFileTooLarge"));
        return;
      }

      const parsed = JSON.parse(await file.text()) as unknown;
      const result = parseCharacterScheduleImport(parsed);
      if (!result.ok) {
        toast.error(
          localizeUi(
            result.reason === "unsupported-version"
              ? "ui.chat.characterscheduleeditormodal.scheduleVersionNotSupported"
              : "ui.chat.characterscheduleeditormodal.invalidScheduleFile",
          ),
        );
        return;
      }

      const nextDraft = createDraft(result.schedule);
      draftRef.current = nextDraft;
      setDraft(nextDraft);
      setSummaryStale(false);
      setDayGenerationStatus({});
      setOpenStatusMenu(null);
      toast.success(localizeUi("ui.chat.characterscheduleeditormodal.scheduleImportedAsDraft"));
    } catch {
      toast.error(localizeUi("ui.chat.characterscheduleeditormodal.invalidScheduleFile"));
    }
  };

  /** One activity's row: status, time, activity and remove. In the day's list, or on a phone in the sheet. */
  const renderBlockRow = (day: string, block: ScheduleBlock, index: number) => {
    const menuKey = `${day}-${index}`;
    const status = block.status ?? "online";
    const isStatusMenuOpen = openStatusMenu === menuKey;
    return (
      <div
        key={index}
        data-sched-block={menuKey}
        className={cn(
          "grid gap-2 rounded-md bg-[var(--background)] p-2 ring-1 ring-[var(--border)] md:grid-cols-[minmax(0,1fr)_2.5rem]",
          focusBlock === menuKey && "is-focus",
        )}
      >
        <div className="space-y-1 text-xs">
          <div className="font-medium">{localizeUi("ui.chat.characterscheduleeditormodal.statusTimeActivity")}</div>
          <div
            ref={isStatusMenuOpen ? statusMenuRef : undefined}
            className="relative flex w-full min-w-0 items-stretch overflow-visible rounded-md bg-[var(--secondary)] ring-1 ring-[var(--border)] transition-colors hover:ring-[var(--border)]/80 focus-within:ring-[var(--primary)]/50"
          >
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={isStatusMenuOpen}
              aria-label={localizeUi("ui.chat.characterscheduleeditormodal.chooseValue1BlockStatusCurrentlyValue2", {
                value1: day,
                value2: localizeUi(STATUS_LABELS[status]),
              })}
              className={cn(
                "inline-flex min-h-[2.125rem] shrink-0 items-center justify-center gap-1 border-r border-[var(--border)] px-2 text-[0.6875rem] font-medium transition-colors hover:bg-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]",
                isStatusMenuOpen && "bg-[var(--accent)]",
              )}
              onClick={() => setOpenStatusMenu((current) => (current === menuKey ? null : menuKey))}
            >
              <span className={cn("h-2 w-2 rounded-full", STATUS_COLORS[status])} />
              <ChevronDown size="0.625rem" className="shrink-0 opacity-60" />
            </button>
            <input
              value={block.time}
              onChange={(event) => updateBlock(day, index, { time: event.target.value })}
              placeholder="09:00-11:30"
              aria-label={localizeUi("ui.chat.characterscheduleeditormodal.value1BlockTimeRange", {
                value1: day,
              })}
              className="min-h-[2.125rem] w-[7.75rem] shrink-0 border-r border-[var(--border)] bg-transparent px-2 py-1.5 font-mono text-xs text-[var(--foreground)]/88 outline-none placeholder:text-[var(--muted-foreground)]/55 max-sm:w-[6.75rem]"
            />
            <input
              value={block.activity}
              onChange={(event) => updateBlock(day, index, { activity: event.target.value })}
              placeholder={localizeUi(STATUS_LABELS[status])}
              aria-label={localizeUi("ui.chat.characterscheduleeditormodal.value1BlockActivity", {
                value1: day,
              })}
              className="min-h-[2.125rem] w-full min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-xs text-[var(--foreground)]/88 outline-none placeholder:text-[var(--muted-foreground)]/55"
            />
            {isStatusMenuOpen && (
              <div
                role="menu"
                aria-label={localizeUi("ui.chat.characterscheduleeditormodal.chooseScheduleBlockStatus")}
                className="mari-menu absolute left-0 top-[calc(100%+0.375rem)] z-20 w-44 p-1"
              >
                {STATUS_OPTIONS.map((option) => {
                  const selected = status === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        if (!selected) updateBlock(day, index, { status: option.value });
                        setOpenStatusMenu(null);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[0.6875rem] transition-colors",
                        selected
                          ? "bg-foreground/10 text-[var(--foreground)]"
                          : "text-[var(--popover-foreground)] hover:bg-foreground/[0.06]",
                      )}
                    >
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", option.className)} />
                      <span>{localizeUi(option.label)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => removeBlock(day, index)}
          className="flex h-10 w-10 items-center justify-center self-end rounded-md text-[var(--destructive)] transition-colors hover:bg-[var(--destructive)]/10"
          title={localizeUi("ui.chat.characterscheduleeditormodal.removeBlock")}
          // A name for screen readers too, not only the hover title (QC Dec 6, p2-08).
          aria-label={localizeUi("ui.chat.characterscheduleeditormodal.removeBlock")}
        >
          <Trash2 size="0.875rem" />
        </button>
      </div>
    );
  };

  const sheetDay = sheetBlock ? sheetBlock.slice(0, sheetBlock.lastIndexOf("-")) : null;
  const sheetIndex = sheetBlock ? Number(sheetBlock.slice(sheetBlock.lastIndexOf("-") + 1)) : -1;
  const sheetEntry = sheetDay ? draft.days[sheetDay]?.[sheetIndex] : undefined;
  const closeSheet = () => {
    setOpenStatusMenu(null);
    setFocusBlock(null);
  };
  const sheetSlot =
    sheetDay && sheetEntry
      ? createPortal(
          <>
            <div className="ovm-sheet-scrim" aria-hidden="true" onClick={closeSheet} />
            <div
              className="ovm-sheet ov-sched-sheet"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ov-sched-sheet-title"
              onKeyDown={(event) => {
                if (event.key === "Escape" && !openStatusMenu) closeSheet();
              }}
            >
              <div className="ovm-sheet__handle" aria-hidden="true" />
              <div className="ovm-actions-sheet__head">
                <h2 id="ov-sched-sheet-title">
                  {localizeUi("ui.chat.characterscheduleeditormodal.dayActivities", { day: sheetDay })}
                </h2>
                <button
                  type="button"
                  className="ovm-actions-sheet__close"
                  onClick={closeSheet}
                  aria-label={localizeUi("common.close")}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              {renderBlockRow(sheetDay, sheetEntry, sheetIndex)}
            </div>
          </>,
          document.body,
        )
      : null;

  const body = (
    <>
      {/* After a Save that changed the week, this panel takes the editor's place to offer the linked redrafts. */}
      {cascadeIds && (
        <div className="space-y-3 rounded-lg bg-[var(--secondary)] p-4 ring-1 ring-[var(--border)]">
          <p className="text-sm">
            {localizeUi("ui.chat.characterscheduleeditormodal.redraftPrompt", {
              count: cascadeIds.length,
              names: cascadeIds.map((id) => linkRoster.get(id)?.name ?? id).join(", "),
            })}
          </p>
          {Object.keys(scheduleRun.states).length > 0 && (
            <ul className="space-y-1.5">
              {cascadeIds.map((id) => (
                <li
                  key={id}
                  className="flex items-center justify-between gap-3 rounded-md bg-[var(--background)] px-3 py-2 text-sm ring-1 ring-[var(--border)]"
                >
                  <span className="min-w-0 truncate font-medium">{linkRoster.get(id)?.name ?? id}</span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-[var(--muted-foreground)] max-sm:text-[13px]">
                    {scheduleRun.states[id] === "generated" ? (
                      <>
                        {localizeUi("schedule.links.redrafted")}
                        {openCharacter && (
                          <button
                            type="button"
                            onClick={() => openCharacter(id)}
                            className="rounded-md bg-[var(--secondary)] px-3 py-1.5 font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] max-sm:min-h-11"
                          >
                            {localizeUi("schedule.links.open")}
                          </button>
                        )}
                      </>
                    ) : (
                      scheduleRun.states[id] && <ScheduleRunStatus state={scheduleRun.states[id]} />
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {scheduleRun.running ? (
              <button
                type="button"
                onClick={scheduleRun.stop}
                className="rounded-md px-4 py-2 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
              >
                {localizeUi("ui.chat.summarypopover.stop")}
              </button>
            ) : (
              <>
                {Object.keys(scheduleRun.states).length === 0 && (
                  <button
                    type="button"
                    onClick={() => void scheduleRun.run(cascadeIds, { anchorId: characterId })}
                    className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {localizeUi("ui.chat.characterscheduleeditormodal.redraftLinked", { count: cascadeIds.length })}
                  </button>
                )}
                <button
                  type="button"
                  onClick={embedded ? () => setCascadeIds(null) : closeEditor}
                  className="rounded-md px-4 py-2 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                >
                  {localizeUi("ui.chat.characterscheduleeditormodal.redraftDone")}
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {/* Inert while saving: an edit made after the save snapshot would be lost when the editor closes. */}
      <div className={embedded ? "ov-schedEd" : "space-y-4"} inert={saving} hidden={!!cascadeIds}>
        <SideWrap embedded={embedded}>
          <div className="rounded-lg bg-[var(--secondary)] p-3 ring-1 ring-[var(--border)]">
            <ConversationTimeZoneSelect compact />
          </div>

          <div className="rounded-xl bg-[var(--secondary)] p-4 ring-1 ring-[var(--border)]">
            <div className="flex min-w-0 gap-3 sm:gap-4">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[var(--background)] ring-1 ring-[var(--border)] sm:h-20 sm:w-20">
                {characterAvatarUrl ? (
                  <img
                    src={characterAvatarUrl}
                    alt=""
                    className="h-full w-full object-cover"
                    style={getAvatarCropStyle(characterAvatarCrop)}
                    draggable={false}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-2xl font-semibold text-[var(--muted-foreground)]">
                    {characterName.trim().charAt(0).toUpperCase() || "?"}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div className="min-w-0">
                  <div className="text-[0.625rem] max-sm:text-[13px] uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
                    {localizeUi("ui.chat.characterscheduleeditormodal.routineProfile")}
                  </div>
                  <h2 className="mt-1 truncate text-xl font-semibold">{characterName}</h2>
                </div>
                <div className="flex min-h-20 flex-col gap-3">
                  <div className="max-w-3xl text-sm leading-6 text-[var(--foreground)]">
                    {draft.routineSummary.trim() ? (
                      <div className="space-y-1.5">
                        <p>{draft.routineSummary}</p>
                        {summaryStale && (
                          <div className="text-[0.6875rem] max-sm:text-[13px] font-medium text-[var(--muted-foreground)]">
                            {localizeUi("ui.chat.characterscheduleeditormodal.summaryMayBeStale")}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-[var(--muted-foreground)]">
                        {localizeUi(
                          "ui.chat.characterscheduleeditormodal.noRoutineReadoutYetGenerateOneFromTheCurrent",
                        )}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={generateSummary}
                    disabled={generationBusy || generationUnavailable}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 self-end rounded-md bg-[var(--background)] px-3 py-2 text-xs max-sm:min-h-11 max-sm:text-[13px] font-semibold ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isGeneratingSummary ? <Spinner size="sm" /> : <Sparkles size="0.75rem" />}
                    {draft.routineSummary.trim()
                      ? localizeUi("ui.chat.characterscheduleeditormodal.refreshSummary")
                      : localizeUi("ui.chat.characterscheduleeditormodal.generateSummary")}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs max-sm:text-[13px]">
              <span className="mb-1.5 block font-medium">
                {localizeUi("ui.chat.characterscheduleeditormodal.generationConnection")}
              </span>
              <ConnectionSelect
                job={localizeUi("connections.picker.job.schedule")}
                disabled={generationBusy || connectionsLoading}
                value={generationConnectionId}
                onChange={setGenerationConnectionId}
                defaultLabel={scheduleDefault.label}
                defaultRowId={scheduleDefault.id || undefined}
                extraOptions={
                  hasRandomPool
                    ? [{ value: "random", label: localizeUi("ui.chat.characterscheduleeditormodal.randomConnection") }]
                    : []
                }
                rowFilter={(row) => availableConnections.some((connection) => connection.id === row.id)}
              />
            </label>
            <p className="break-words text-xs max-sm:text-[13px] text-[var(--muted-foreground)]">
              {selectedConnection
                ? localizeUi("ui.chat.characterscheduleeditormodal.selectedModel", {
                    provider: selectedConnection.provider,
                    model:
                      selectedConnection.model ||
                      localizeUi("ui.chat.characterscheduleeditormodal.providerDefaultModel"),
                  })
                : localizeUi(
                    connectionId === "random" && hasRandomPool
                      ? "ui.chat.characterscheduleeditormodal.randomConnectionHint"
                      : "ui.chat.characterscheduleeditormodal.chooseConnectionHint",
                  )}
            </p>
          </div>
          {generationError && (
            <div
              ref={generationErrorRef}
              role="alert"
              className="rounded-md border border-[var(--destructive)] p-3 text-sm text-[var(--destructive)]"
            >
              <p className="font-semibold">{localizeUi("ui.chat.characterscheduleeditormodal.generationFailed")}</p>
              <p className="mt-1 break-words">{generationError}</p>
            </div>
          )}
          {repairDraft && (
            <div className="space-y-2">
              <label className="block text-sm font-medium">
                {localizeUi("schedule.repair.label")}
                <textarea
                  value={repairDraft.text}
                  onChange={(event) => setRepairDraft({ ...repairDraft, text: event.target.value })}
                  className="mt-2 min-h-48 w-full resize-y rounded-md bg-[var(--secondary)] p-3 font-mono text-xs max-sm:text-[13px] ring-1 ring-[var(--border)]"
                  spellCheck={false}
                />
              </label>
              <p className="text-xs max-sm:text-[13px] text-[var(--muted-foreground)]">
                {localizeUi("schedule.repair.help")}
              </p>
              <button type="button" onClick={applyRepairedOutput} className="mari-chrome-control px-3 py-2 text-sm">
                {localizeUi("schedule.repair.apply")}
              </button>
            </div>
          )}
          {generationBusy && (
            <button
              type="button"
              onClick={() => generationAbortRef.current?.abort()}
              className="mari-chrome-control px-3 py-2 text-sm"
            >
              {localizeUi("ui.chat.summarypopover.stop")}
            </button>
          )}

          <details
            open={tuningOpen}
            onToggle={(event) => setTuningOpen(event.currentTarget.open)}
            className="rounded-lg bg-[var(--secondary)] p-3 ring-1 ring-[var(--border)]"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold marker:hidden">
              <span className="inline-flex items-center gap-2">
                <ChevronRight
                  size="0.875rem"
                  className={cn(
                    "shrink-0 text-[var(--muted-foreground)] transition-transform",
                    tuningOpen && "rotate-90",
                  )}
                />
                {localizeUi("ui.chat.characterscheduleeditormodal.tuning")}
              </span>
              {!tuningOpen && (
                <span className="flex flex-wrap justify-end gap-1.5">
                  <span className="rounded-full bg-[var(--background)] px-2 py-1 text-[0.625rem] max-sm:text-[13px] font-normal text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                    {getCheckInStyleLabel(draft.talkativeness)}
                  </span>
                  <span className="rounded-full bg-[var(--background)] px-2 py-1 text-[0.625rem] max-sm:text-[13px] font-normal text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                    {momentsLabel}
                  </span>
                  {getDailyCapLabel(draft.autonomousDailyCapOverride) && (
                    <span className="rounded-full bg-[var(--background)] px-2 py-1 text-[0.625rem] max-sm:text-[13px] font-normal text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                      {getDailyCapLabel(draft.autonomousDailyCapOverride)}
                    </span>
                  )}
                </span>
              )}
            </summary>
            <fieldset
              disabled={generationBusy}
              className="mt-3 min-w-0 grid gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(12rem,0.8fr)]"
            >
              <div className="space-y-1.5 text-xs max-sm:text-[13px]">
                <span className="font-medium">
                  {localizeUi("ui.chat.characterscheduleeditormodal.chatTalkativeness")}
                </span>
                <div className="space-y-2">
                  <input
                    type="range"
                    min={0}
                    max={CHECK_IN_STYLES.length - 1}
                    step={1}
                    value={getNearestCheckInStyleIndex(draft.talkativeness)}
                    onChange={(event) =>
                      updateTalkativeness(String(CHECK_IN_STYLES[Number(event.target.value)]?.value ?? 50))
                    }
                    className="w-full accent-[var(--primary)]"
                    aria-label={localizeUi("ui.chat.characterscheduleeditormodal.chatTalkativeness")}
                  />
                  <div className="grid grid-cols-5 gap-1 text-center text-[0.5625rem] max-sm:text-[13px] leading-tight text-[var(--muted-foreground)]">
                    {CHECK_IN_STYLES.map((option) => (
                      <span key={option.value}>{localizeUi(option.label)}</span>
                    ))}
                  </div>
                </div>
                <div className="text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                  {localizeUi(
                    "ui.chat.characterscheduleeditormodal.overridesThisCharacterSDefaultTalkativenessForThisChat",
                  )}
                </div>
              </div>
              <label className="block space-y-1.5 text-xs max-sm:text-[13px]">
                <span className="font-medium">
                  {localizeUi("ui.chat.characterscheduleeditormodal.waitBeforeCheckingIn")}
                </span>
                <input
                  type="number"
                  min={15}
                  max={360}
                  step={5}
                  value={draft.inactivityThresholdMinutes}
                  onChange={(event) => updateSetting("inactivityThresholdMinutes", event.target.value)}
                  className="w-full rounded-md bg-[var(--background)] px-3 py-2 outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/50"
                />
                <div className="text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                  {localizeUi(
                    "ui.chat.characterscheduleeditormodal.minimumSilenceBeforeThisCharacterCanStartAnAutonomous",
                  )}
                </div>
              </label>
              <div className="space-y-2 text-xs max-sm:text-[13px] md:col-span-2">
                <div>
                  <div className="font-medium">{localizeUi("ui.chat.characterscheduleeditormodal.checkInMoments")}</div>
                  <div className="mt-1 text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                    {localizeUi("ui.chat.characterscheduleeditormodal.letThisCharacterUseTheseRoutineMomentsAsReasons")}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CHECK_IN_MOMENTS.map((option) => {
                    const enabled = !draft.disabledAutonomousIntents.includes(option.intent);
                    return (
                      <button
                        key={option.intent}
                        type="button"
                        title={localizeUi(option.hint)}
                        onClick={() => toggleCheckInMoment(option.intent)}
                        aria-pressed={enabled}
                        className={cn(
                          "rounded-md px-2.5 py-1.5 text-[0.6875rem] max-sm:text-[13px] font-semibold ring-1 ring-[var(--border)] transition-colors",
                          enabled
                            ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                            : "bg-[var(--background)] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
                        )}
                      >
                        {enabled ? "✓ " : ""}
                        {localizeUi(option.label)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <details className="group rounded-md bg-[var(--background)] p-3 ring-1 ring-[var(--border)] md:col-span-2">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-xs max-sm:text-[13px] font-semibold marker:hidden">
                  <ChevronRight
                    size="0.8125rem"
                    className="shrink-0 text-[var(--muted-foreground)] transition-transform group-open:rotate-90"
                  />
                  {localizeUi("ui.chat.characterscheduleeditormodal.advancedTiming")}
                </summary>
                <div className="mt-3 grid gap-3 md:grid-cols-3">
                  <label className="block space-y-1.5 text-xs max-sm:text-[13px]">
                    <span className="font-medium">
                      {localizeUi("ui.chat.characterscheduleeditormodal.dailySafetyLimit")}
                    </span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={draft.autonomousDailyCapOverride}
                      placeholder={localizeUi("ui.noodle.noodlehome.default")}
                      onChange={(event) => updateSetting("autonomousDailyCapOverride", event.target.value)}
                      className="w-full rounded-md bg-[var(--secondary)] px-3 py-2 outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/50"
                    />
                    <div className="text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                      {localizeUi("ui.chat.characterscheduleeditormodal.hardMaximumPerDayUsuallyLeaveThisOnDefault")}
                    </div>
                  </label>
                  <label className="block space-y-1.5 text-xs max-sm:text-[13px]">
                    <span className="font-medium">
                      {localizeUi("ui.chat.characterscheduleeditormodal.delayWhileYouReAway")}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      step={1}
                      value={draft.idleResponseDelayMinutes}
                      placeholder={localizeUi("ui.noodle.noodlehome.default")}
                      onChange={(event) => updateSetting("idleResponseDelayMinutes", event.target.value)}
                      className="w-full rounded-md bg-[var(--secondary)] px-3 py-2 outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/50"
                    />
                    <div className="text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                      {localizeUi("ui.chat.characterscheduleeditormodal.extraMinutesToWaitWhenYourPresenceIsAway")}
                    </div>
                  </label>
                  <label className="block space-y-1.5 text-xs max-sm:text-[13px]">
                    <span className="font-medium">
                      {localizeUi("ui.chat.characterscheduleeditormodal.delayWhileYouReBusy")}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      step={1}
                      value={draft.dndResponseDelayMinutes}
                      placeholder={localizeUi("ui.noodle.noodlehome.default")}
                      onChange={(event) => updateSetting("dndResponseDelayMinutes", event.target.value)}
                      className="w-full rounded-md bg-[var(--secondary)] px-3 py-2 outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/50"
                    />
                    <div className="text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                      {localizeUi("ui.chat.characterscheduleeditormodal.extraMinutesToWaitWhenYourPresenceIsBusy")}
                    </div>
                  </label>
                </div>
              </details>
            </fieldset>
          </details>

          <ScheduleSharedTimeSection
            characterId={characterId}
            characterName={characterName}
            links={linksDraft ?? savedLinks}
            onChange={setLinksDraft}
            roster={linkRoster}
            schedule={draft}
            disabled={generationBusy || saving || scheduleRun.running || !linkRosterReady}
            onRedraftPartner={(partnerId) => {
              setRedraftedIds([]);
              void scheduleRun.run([partnerId], { anchorId: characterId }).then((result) => {
                if (result && !result.aborted && result.generated > 0 && result.failed === 0)
                  setRedraftedIds([partnerId]);
                scheduleRun.reset();
              });
            }}
            redraftingId={scheduleRun.running ? (Object.keys(scheduleRun.states)[0] ?? null) : null}
            onRedraftSelf={() => void generateWeek()}
            redraftSelfDisabled={generationBusy || generationUnavailable}
            redraftedIds={redraftedIds}
            onOpenCharacter={openCharacter}
            chatCharacterIds={linkPinnedIds}
            canOpenCharacter={canOpenCharacter}
          />

          <details
            open={weekGuideOpen}
            onToggle={(event) => setWeekGuideOpen(event.currentTarget.open)}
            className="rounded-lg bg-[var(--secondary)] p-3 ring-1 ring-[var(--border)]"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold marker:hidden">
              <span className="inline-flex min-w-0 items-center gap-2">
                <ChevronRight
                  size="0.875rem"
                  className={cn(
                    "shrink-0 text-[var(--muted-foreground)] transition-transform",
                    weekGuideOpen && "rotate-90",
                  )}
                />
                <span>{localizeUi("ui.chat.characterscheduleeditormodal.scheduleAi")}</span>
              </span>
              {!weekGuideOpen && (
                <span className="truncate rounded-full bg-[var(--background)] px-2 py-1 text-[0.625rem] max-sm:text-[13px] font-normal text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                  {localizeUi(WEEK_DRAFT_MODE_LABELS[weekDraftMode])}
                  {generationGuidance.trim() ? localizeUi("ui.chat.characterscheduleeditormodal.guidanceSet") : ""}
                </span>
              )}
            </summary>
            <div className="mt-3 space-y-3">
              <div className="space-y-1.5">
                <div className="text-xs font-medium">
                  {localizeUi("ui.chat.characterscheduleeditormodal.weekAction")}
                </div>
                {embedded ? (
                  <>
                    <select
                      value={weekDraftMode}
                      onChange={(event) => setWeekDraftMode(event.target.value as WeekDraftMode)}
                      disabled={generationBusy}
                      className="w-full rounded-md bg-[var(--background)] px-3 py-2 text-xs outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)] disabled:opacity-60"
                    >
                      {WEEK_DRAFT_MODES.map((option) => (
                        <option key={option.value} value={option.value}>
                          {localizeUi(option.label)}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {localizeUi(
                        (WEEK_DRAFT_MODES.find((option) => option.value === weekDraftMode) ?? WEEK_DRAFT_MODES[0]!)
                          .hint,
                      )}
                    </p>
                  </>
                ) : (
                  <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                    {WEEK_DRAFT_MODES.map((option) => {
                      const selected = weekDraftMode === option.value;
                      return (
                        <button
                          disabled={generationBusy}
                          key={option.value}
                          type="button"
                          onClick={() => setWeekDraftMode(option.value)}
                          className={cn(
                            "rounded-lg px-3 py-2 text-left text-xs ring-1 transition-colors",
                            selected
                              ? "bg-[var(--primary)]/12 text-[var(--foreground)] ring-[var(--primary)]/35"
                              : "bg-[var(--background)] text-[var(--muted-foreground)] ring-[var(--border)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
                          )}
                        >
                          <span className="block font-semibold">{localizeUi(option.label)}</span>
                          <span className="mt-0.5 block text-[0.625rem] leading-4 opacity-80">
                            {localizeUi(option.hint)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="block text-xs max-sm:text-[13px]">
                <span className="mb-1.5 block font-medium">
                  {localizeUi("ui.chat.characterscheduleeditormodal.weekRequests")}
                </span>
                <Select
                  label={localizeUi("ui.chat.characterscheduleeditormodal.weekRequests")}
                  value={weekRequestMode}
                  options={[
                    { value: "week", label: localizeUi("ui.chat.characterscheduleeditormodal.wholeWeek") },
                    { value: "day", label: localizeUi("ui.chat.characterscheduleeditormodal.dayByDay") },
                  ]}
                  onChange={setWeekRequestMode}
                  disabled={generationBusy}
                  className="w-full rounded-md bg-[var(--background)] px-3 py-2 outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)] disabled:opacity-60"
                />
              </div>
              <p className="text-xs max-sm:text-[13px] text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.characterscheduleeditormodal.dayByDayHint")}
              </p>
              <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                <label className="block text-xs max-sm:text-[13px]">
                  <span className="mb-1.5 block font-medium">
                    {localizeUi("ui.chat.characterscheduleeditormodal.weekGuidance")}
                  </span>
                  <input
                    value={generationGuidance}
                    onChange={(event) => setGenerationGuidance(event.target.value)}
                    placeholder={localizeUi(
                      "ui.chat.characterscheduleeditormodal.exampleMakeWeekdaysMoreNocturnalKeepWeekendsSocial",
                    )}
                    className="w-full rounded-md bg-[var(--background)] px-3 py-2 outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/50"
                  />
                </label>
                <button
                  type="button"
                  onClick={generateWeek}
                  disabled={generationBusy || generationUnavailable}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--background)] px-3 py-2 text-xs max-sm:text-[13px] font-semibold ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isGeneratingWeek ? <Spinner size="sm" /> : <RefreshCw size="0.75rem" />}
                  {localizeUi(WEEK_DRAFT_MODE_LABELS[weekDraftMode])}{" "}
                  {localizeUi("ui.chat.characterscheduleeditormodal.week")}
                </button>
              </div>
              {weekGenerationDay && (
                <p role="status" className="text-xs max-sm:text-[13px] text-[var(--muted-foreground)]">
                  {localizeUi("ui.chat.characterscheduleeditormodal.generatingDay", {
                    day: weekGenerationDay,
                    index: CONVERSATION_SCHEDULE_DAYS.indexOf(weekGenerationDay) + 1,
                  })}
                </p>
              )}
              <div className="text-[0.6875rem] max-sm:text-[13px] text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.characterscheduleeditormodal.draftOnlySaveScheduleAppliesChanges")}
              </div>
            </div>
          </details>
        </SideWrap>
        {embedded && (
          <OvWeekCalendar
            days={draft.days}
            expandedDay={expandedDay}
            onPickDay={(day) => {
              const opening = expandedDay !== day;
              setExpandedDay(opening ? day : null);
              // The day's editor opens under the tall week grid: bring it into view (QC panel p3-18).
              if (opening) {
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLElement>(`[data-sched-day="${CSS.escape(day)}"]`)
                    ?.scrollIntoView({ block: "start", behavior: scrollBehavior() }),
                );
              }
            }}
            onPickBlock={(day, index) => {
              setOpenStatusMenu(null);
              setExpandedDay(day);
              setFocusBlock(`${day}-${index}`);
            }}
          />
        )}
        {embedded && (
          <OvDayCalendar
            days={draft.days}
            expandedDay={expandedDay}
            onShowDay={(day) => {
              setOpenStatusMenu(null);
              setExpandedDay(day);
            }}
            onPickBlock={(day, index) => {
              setOpenStatusMenu(null);
              setExpandedDay(day);
              setFocusBlock(`${day}-${index}`);
            }}
            onAddAt={(day, hour) => {
              setOpenStatusMenu(null);
              const clock = (value: number) => `${String(value).padStart(2, "0")}:00`;
              addBlock(day, `${clock(hour)}-${clock(hour + 1)}`);
            }}
            onAdd={(day) => {
              setOpenStatusMenu(null);
              setExpandedDay(day);
              addBlock(day);
            }}
          />
        )}
        <fieldset
          disabled={generationBusy}
          className="min-w-0 space-y-2"
          data-empty-hint={localizeUi("ui.chat.characterscheduleeditormodal.pickADayHint")}
          data-day-open={expandedDay ? "" : undefined}
        >
          {CONVERSATION_SCHEDULE_DAYS.map((day) => {
            const blocks = draft.days[day] ?? [];
            const expanded = expandedDay === day;
            return (
              <section
                key={day}
                data-sched-day={day}
                data-day-open={expanded ? "" : undefined}
                className="scroll-mt-3 rounded-lg bg-[var(--secondary)] p-3 ring-1 ring-[var(--border)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpenStatusMenu(null);
                    setExpandedDay(expanded ? null : day);
                  }}
                  className="grid w-full gap-3 text-left md:grid-cols-[8rem_minmax(0,1fr)] md:items-center"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <ChevronRight
                      size="0.875rem"
                      className={cn(
                        "shrink-0 text-[var(--muted-foreground)] transition-transform",
                        expanded && "rotate-90",
                      )}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{day}</div>
                      <div className="text-[0.625rem] text-[var(--muted-foreground)]">
                        {localizeUi("ui.chat.characterscheduleeditormodal.activityCount", { count: blocks.length })}
                      </div>
                    </div>
                  </div>
                  <ScheduleTimeline day={day} blocks={blocks} />
                </button>

                {expanded && (
                  <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold">
                        {localizeUi("ui.chat.characterscheduleeditormodal.dayActivities", { day })}
                      </div>
                      {dayGenerationStatus[day] && (
                        <div className="text-[0.6875rem] font-medium text-[var(--muted-foreground)]">
                          {dayGenerationStatus[day]}
                        </div>
                      )}
                      {/* At the top of the day, not under its whole list (phone panel p8-08). */}
                      <button
                        type="button"
                        onClick={() => addBlock(day)}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-90"
                      >
                        <Plus size="0.75rem" /> {localizeUi("ui.chat.characterscheduleeditormodal.addBlock")}
                      </button>
                    </div>
                    <label className="block text-xs">
                      <span className="mb-1.5 block font-medium">
                        {localizeUi("ui.noodle.noodlerpostcomposer.guide_bf073fa")} {day}
                      </span>
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                        <input
                          value={dayGuidance[day] ?? ""}
                          onChange={(event) => setDayGuidance((current) => ({ ...current, [day]: event.target.value }))}
                          placeholder={localizeUi(
                            "ui.chat.characterscheduleeditormodal.exampleMakeValue1MoreSocialAfterDinner",
                            { value1: day },
                          )}
                          className="w-full rounded-md bg-[var(--background)] px-3 py-2 outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/50"
                        />
                        <button
                          type="button"
                          onClick={() => generateDay(day)}
                          disabled={generationBusy || generationUnavailable}
                          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[var(--background)] px-3 py-2 text-xs font-semibold ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {generatingDay === day ? <Spinner size="sm" /> : <RefreshCw size="0.75rem" />}
                          {localizeUi("ui.agents.secretplotpanel.regenerate")} {day}
                        </button>
                      </div>
                    </label>
                    {blocks.length === 0 && (
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {localizeUi("ui.chat.characterscheduleeditormodal.noBlocksScheduledForThisDay")}
                      </p>
                    )}
                    {blocks.map((block, index) =>
                      // On a phone the activity being edited is in the sheet, not in the list under the calendar.
                      sheetBlock === `${day}-${index}` ? null : renderBlockRow(day, block, index),
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </fieldset>

        {/* Toasts sit below this row when it is at the top of the page (phones), not over Save (QC panel 8, p8-09). */}
        <div
          className="flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center sm:justify-between"
          data-phone-toast-header
        >
          <div className="flex flex-wrap items-center gap-2" data-schedule-io>
            {unsaved && schedule ? (
              <span className="mr-1 text-[0.6875rem] font-medium text-[var(--muted-foreground)]" role="status">
                {localizeUi("editor.save.unsaved")}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() =>
                pickFiles({ accept: ".json,application/json", onSelect: (files) => void importSchedule(files[0]) })
              }
              disabled={generationBusy}
              className="ov-sched-io__btn inline-flex min-h-9 items-center gap-1.5 rounded-md bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Upload size="0.75rem" />
              {localizeUi("ui.chat.characterscheduleeditormodal.importSchedule")}
            </button>
            <button
              type="button"
              onClick={exportSchedule}
              disabled={generationBusy}
              className="ov-sched-io__btn inline-flex min-h-9 items-center gap-1.5 rounded-md bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Download size="0.75rem" />
              {localizeUi("ui.chat.characterscheduleeditormodal.exportSchedule")}
            </button>
          </div>
          {/* On the page, Discard and Save show only once there is something to discard or save (phone panel p8-14). */}
          {(!embedded || unsaved) && (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end" data-schedule-actions>
              <button
                type="button"
                onClick={
                  embedded
                    ? () => {
                        setDraft(createDraft(schedule));
                        setLinksDraft(null);
                      }
                    : requestClose
                }
                disabled={saving}
                className="rounded-md px-4 py-2 text-sm font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
              >
                {embedded ? localizeUi("avatars.generation.discard") : localizeUi("chat.delete.dialog.cancel")}
              </button>
              <button
                type="button"
                onClick={save}
                disabled={generationBusy || saving || scheduleRun.running || !unsaved}
                className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {localizeUi("ui.chat.characterscheduleeditormodal.saveSchedule")}
              </button>
            </div>
          )}
        </div>
        {sheetSlot}
      </div>
    </>
  );
  if (embedded) return body;
  return (
    <Modal
      open={open}
      onClose={requestClose}
      closeDisabled={saving || cascadeRunning}
      title={localizeUi("ui.chat.characterscheduleeditormodal.editValue1Schedule", { value1: characterName })}
      // ov-sched-modal: the mobile overhaul shows this full screen, as a page.
      width="max-w-5xl ov-sched-modal"
      chatFloatingPanel
    >
      {body}
    </Modal>
  );
}

/** UI overhaul: on the schedules page the settings stack in a side column; in the dialog they stay in the flow. */
function SideWrap({ embedded, children }: { embedded: boolean; children: React.ReactNode }) {
  return embedded ? <div className="ov-schedEd__side">{children}</div> : <>{children}</>;
}

/** Blocks shorter than this many minutes put their name and time on one line. */
const OV_WEEK_ONE_LINE_MINUTES = 50;

/** The first hour worth showing when the calendar opens: an hour before the earliest block that is not offline. */
function firstAwakeHour(days: Record<string, ScheduleBlock[]>): number {
  let first = 1440;
  for (const blocks of Object.values(days)) {
    for (const block of blocks ?? []) {
      if ((block.status ?? "online") === "offline") continue;
      const range = parseTimeRange(block.time);
      if (!range) continue;
      first = Math.min(first, range.start > range.end ? 0 : range.start);
    }
  }
  return first === 1440 ? 7 : Math.max(0, Math.floor(first / 60) - 1);
}

/**
 * UI overhaul: the week as seven columns, each block placed by its time. Click a day to edit its blocks below.
 * Each hour gets enough height that a half-hour block shows its name; the week scrolls inside its own box,
 * with the day names pinned, and opens at the start of the character's day.
 */
function OvWeekCalendar({
  days,
  expandedDay,
  onPickDay,
  onPickBlock,
}: {
  days: Record<string, ScheduleBlock[]>;
  expandedDay: string | null;
  onPickDay: (day: string) => void;
  /** A block in the week: open its day and go to its row, as the phone's day view does (game panel 6, L4). */
  onPickBlock: (day: string, index: number) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const now = new Date();
  const todayName = CONVERSATION_SCHEDULE_DAYS[(now.getDay() + 6) % 7];
  const nowTop = ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100;
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrolledRef = useRef(false);
  const hasBlocks = Object.values(days).some((blocks) => (blocks ?? []).length > 0);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || scrolledRef.current || !hasBlocks) return;
    scrolledRef.current = true;
    const grid = box.querySelector<HTMLElement>(".ov-week__day");
    if (!grid) return;
    box.scrollTop = (grid.offsetHeight / 24) * firstAwakeHour(days);
    // Only the first paint with blocks picks the starting hour; edits keep the place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasBlocks]);
  return (
    <div ref={scrollRef} className="ov-week" role="grid" aria-label={localizeUi("ui.chat.ovweekcalendar.weekSchedule")}>
      <div className="ov-week__col" aria-hidden="true">
        {/* Covers the hour labels as they scroll under the pinned day names. */}
        <div className="ov-week__dh is-corner" />
        <div className="ov-week__hrs">
          {Array.from({ length: 12 }, (_, index) => index * 2).map((hour) => (
            <span key={hour} style={{ top: `${(hour / 24) * 100}%` }}>
              {hour}:00
            </span>
          ))}
        </div>
      </div>
      {CONVERSATION_SCHEDULE_DAYS.map((day) => (
        <div key={day} className="ov-week__col" role="row">
          <button
            type="button"
            className={cn("ov-week__dh", day === todayName && "is-today", expandedDay === day && "is-on")}
            onClick={() => onPickDay(day)}
            // Today is told by its colour: the " · today" text cut the narrow column off at "Sat · t…" (L2).
            aria-current={day === todayName ? "date" : undefined}
            title={day === todayName ? localizeUi("chat.presence.schedule.today") : undefined}
          >
            {day.slice(0, 3)}
          </button>
          <div className="ov-week__day" onClick={() => onPickDay(day)}>
            {(days[day] ?? []).flatMap((block, index) => {
              const range = parseTimeRange(block.time);
              if (!range) return [];
              const status = block.status ?? "online";
              const parts =
                range.start > range.end
                  ? [
                      [range.start, 1440],
                      [0, range.end],
                    ]
                  : [[range.start, range.end]];
              return parts.map(([start, end], part) => (
                <div
                  key={`${index}-${part}`}
                  className={cn("ov-week__blk", `is-${status}`, end! - start! < OV_WEEK_ONE_LINE_MINUTES && "is-short")}
                  style={{ top: `${(start! / 1440) * 100}%`, height: `${((end! - start!) / 1440) * 100}%` }}
                  onClick={(event) => {
                    event.stopPropagation();
                    onPickBlock(day, index);
                  }}
                  title={localizeUi("ui.chat.homeprofessormarichat.actingOnModeOutcomeValue1Value2", {
                    value1: block.time,
                    value2: block.activity || localizeUi(STATUS_LABELS[status]),
                  })}
                >
                  <b>{block.activity || localizeUi(STATUS_LABELS[status])}</b>
                  <span>{block.time}</span>
                </div>
              ));
            })}
            {day === todayName && <div className="ov-week__now" style={{ top: `${nowTop}%` }} />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Where each block of a day sits, as minutes from midnight; a block past midnight is two parts. */
function dayParts(blocks: ScheduleBlock[]) {
  return blocks.flatMap((block, index) => {
    const range = parseTimeRange(block.time);
    if (!range) return [];
    const status = block.status ?? "online";
    const spans: Array<[number, number]> =
      range.start > range.end
        ? [
            [range.start, 1440],
            [0, range.end],
          ]
        : [[range.start, range.end]];
    return spans.map(([start, end], part) => ({ block, index, status, start, end, part }));
  });
}

/**
 * UI overhaul, phones: one day at a time. The seven days are buttons along the top, each with a thin bar showing the
 * shape of that day; the picked day fills the width so every block reads in full. Swipe sideways for the next or
 * previous day; tap a block to edit it in the day's editor below, or an empty hour to add an activity there.
 */
function OvDayCalendar({
  days,
  expandedDay,
  onShowDay,
  onPickBlock,
  onAddAt,
  onAdd,
}: {
  days: Record<string, ScheduleBlock[]>;
  expandedDay: string | null;
  onShowDay: (day: string) => void;
  onPickBlock: (day: string, index: number) => void;
  /** A tap on an empty hour: add a one-hour activity starting then. */
  onAddAt: (day: string, hour: number) => void;
  /** The Add activity button beside the day's name, so adding does not need a scroll past the calendar. */
  onAdd: (day: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const now = new Date();
  const todayName = scheduleDayName(now);
  const nowTop = ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100;
  const [shownDay, setShownDay] = useState<string>(expandedDay ?? todayName);
  useEffect(() => {
    if (expandedDay) setShownDay(expandedDay);
  }, [expandedDay]);
  const show = (day: string) => {
    setShownDay(day);
    if (expandedDay) onShowDay(day);
  };
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrolledRef = useRef(false);
  const hasBlocks = Object.values(days).some((blocks) => (blocks ?? []).length > 0);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || scrolledRef.current || !hasBlocks || box.offsetParent === null) return;
    scrolledRef.current = true;
    const grid = box.querySelector<HTMLElement>(".ov-day__grid");
    if (grid) box.scrollTop = (grid.offsetHeight / 24) * firstAwakeHour(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasBlocks]);
  // Sideways swipe on the day: the next or previous day. Up and down stays a scroll.
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);
  const shownIndex = CONVERSATION_SCHEDULE_DAYS.indexOf(shownDay as (typeof CONVERSATION_SCHEDULE_DAYS)[number]);
  const step = (by: number) => {
    const next = CONVERSATION_SCHEDULE_DAYS[(shownIndex + by + 7) % 7];
    if (next) show(next);
  };
  return (
    <div className="ov-day">
      <div className="ov-day__days">
        {CONVERSATION_SCHEDULE_DAYS.map((day) => (
          <button
            key={day}
            type="button"
            aria-pressed={day === shownDay}
            aria-label={day}
            className={cn("ov-day__chip", day === todayName && "is-today", day === shownDay && "is-on")}
            onClick={() => {
              setShownDay(day);
              onShowDay(day);
            }}
          >
            {day.slice(0, 3)}
            <span className="ov-day__bar" aria-hidden="true">
              {dayParts(days[day] ?? []).map((part) => (
                <span
                  key={`${part.index}-${part.part}`}
                  className={`is-${part.status}`}
                  style={{ left: `${(part.start / 1440) * 100}%`, width: `${((part.end - part.start) / 1440) * 100}%` }}
                />
              ))}
            </span>
          </button>
        ))}
      </div>
      <div className="ov-day__head">
        <h3 className="ov-day__title">
          {shownDay}
          {shownDay === todayName ? localizeUi("ui.chat.ovweekcalendar.today") : ""}
        </h3>
        <button type="button" className="ov-day__add" onClick={() => onAdd(shownDay)}>
          <Plus size="0.875rem" aria-hidden="true" />
          {localizeUi("ui.chat.characterscheduleeditormodal.addBlock")}
        </button>
      </div>
      <div
        ref={scrollRef}
        className="ov-day__scroll"
        aria-label={localizeUi("ui.chat.ovweekcalendar.weekSchedule")}
        // Pointer events, not touch events: every browser sends them for a finger, and a mouse drag works too.
        onPointerDown={(event) => {
          swipedRef.current = false;
          swipeRef.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerCancel={() => {
          swipeRef.current = null;
        }}
        onPointerUp={(event) => {
          const start = swipeRef.current;
          swipeRef.current = null;
          if (!start) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
          swipedRef.current = true;
          step(dx < 0 ? 1 : -1);
        }}
        onClickCapture={(event) => {
          // The click that ends a swipe over a block is not a tap on that block.
          if (!swipedRef.current) return;
          swipedRef.current = false;
          event.stopPropagation();
        }}
      >
        <div className="ov-day__hrs" aria-hidden="true">
          {Array.from({ length: 12 }, (_, index) => index * 2).map((hour) => (
            <span key={hour} style={{ top: `${(hour / 24) * 100}%` }}>
              {hour}:00
            </span>
          ))}
        </div>
        <div
          className="ov-day__grid"
          onClick={(event) => {
            // A block is its own button; the empty hours around them add an activity at the tapped hour.
            if ((event.target as Element).closest(".ov-day__blk")) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (rect.height <= 0) return;
            const hour = Math.floor(((event.clientY - rect.top) / rect.height) * 24);
            onAddAt(shownDay, Math.min(23, Math.max(0, hour)));
          }}
        >
          {dayParts(days[shownDay] ?? []).map(({ block, index, status, start, end, part }) => {
            const label = block.activity || localizeUi(STATUS_LABELS[status]);
            return (
              <button
                key={`${shownDay}-${index}-${part}`}
                type="button"
                // As tall as the time it covers, on purpose.
                data-ui-check-allow="stretched"
                className={cn(
                  "ov-week__blk ov-day__blk",
                  `is-${status}`,
                  end - start < OV_WEEK_ONE_LINE_MINUTES && "is-short",
                )}
                style={{ top: `${(start / 1440) * 100}%`, height: `${((end - start) / 1440) * 100}%` }}
                aria-label={localizeUi("ui.chat.homeprofessormarichat.actingOnModeOutcomeValue1Value2", {
                  value1: block.time,
                  value2: label,
                })}
                onClick={() => onPickBlock(shownDay, index)}
              >
                <b>{label}</b>
                <span>
                  {block.time} · {localizeUi(STATUS_LABELS[status])}
                </span>
              </button>
            );
          })}
          {shownDay === todayName && <div className="ov-week__now" style={{ top: `${nowTop}%` }} />}
        </div>
      </div>
    </div>
  );
}
