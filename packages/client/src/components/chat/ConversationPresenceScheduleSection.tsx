import { useMemo, useState } from "react";
import { CalendarClock, Pencil } from "lucide-react";
import {
  CONVERSATION_SCHEDULE_DAYS,
  toConversationScheduleWallClockDate,
  type ConversationPresenceStatus,
  type WeekSchedule,
} from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { useTranslation as useUiTranslation } from "react-i18next";

type ConversationPresenceScheduleSectionProps = {
  characterId: string;
  schedule?: WeekSchedule;
  schedulesEnabled: boolean;
  hasGeneratedSchedules: boolean;
  onOpenScheduleEditor?: (characterId: string, options?: { initialDay?: string | null }) => void;
};

type UpcomingScheduleBlock = {
  day: string;
  dayOffset: number;
  blockIndex: number;
  time: string;
  activity: string;
  status: ConversationPresenceStatus;
  startsAt: number;
};

const STATUS_COLORS: Record<ConversationPresenceStatus, string> = {
  online: "bg-[var(--mari-status-online)]",
  idle: "bg-[var(--mari-status-idle)]",
  dnd: "bg-[var(--mari-status-dnd)]",
  offline: "bg-[var(--mari-status-offline)]",
};

const STATUS_LABEL_KEYS: Record<ConversationPresenceStatus, string> = {
  online: "chat.presence.status.online",
  idle: "chat.presence.status.away",
  dnd: "chat.presence.status.busy",
  offline: "chat.presence.status.offline",
};

function parseClock(value?: string): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 24 || minutes < 0 || minutes > 59) return null;
  if (hours === 24 && minutes !== 0) return null;
  return hours * 60 + minutes;
}

function formatScheduleTimeRange(value: string, locale: string) {
  const [start, end] = value.split("-");
  const formatter = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });
  const formatPart = (part?: string) => {
    const minutes = parseClock(part);
    if (minutes == null) return part ?? "";
    const date = new Date();
    date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    return formatter.format(date);
  };
  const formattedStart = formatPart(start);
  const formattedEnd = formatPart(end);
  return formattedStart && formattedEnd ? `${formattedStart} - ${formattedEnd}` : value;
}

function getUpcomingScheduleBlocks(schedule?: WeekSchedule, limit = 4, timeZone?: string): UpcomingScheduleBlock[] {
  if (!schedule?.days) return [];
  const now = toConversationScheduleWallClockDate(new Date(), timeZone);
  const todayIndex = (now.getDay() + 6) % 7;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const upcoming: UpcomingScheduleBlock[] = [];

  for (let dayOffset = 0; dayOffset < CONVERSATION_SCHEDULE_DAYS.length; dayOffset += 1) {
    const dayIndex = (todayIndex + dayOffset) % CONVERSATION_SCHEDULE_DAYS.length;
    const day = CONVERSATION_SCHEDULE_DAYS[dayIndex]!;
    const blocks = schedule.days[day] ?? [];
    for (let blockIndex = 0; blockIndex < blocks.length; blockIndex += 1) {
      const block = blocks[blockIndex]!;
      const start = parseClock(block.time?.split("-")[0]);
      if (start == null) continue;
      if (dayOffset === 0 && start <= currentMinutes) continue;
      upcoming.push({
        day,
        dayOffset,
        blockIndex,
        time: block.time,
        activity: block.activity,
        status: block.status,
        startsAt: dayOffset * 1440 + start,
      });
    }
  }

  return upcoming.sort((left, right) => left.startsAt - right.startsAt).slice(0, limit);
}

function getScheduledDayCount(schedule?: WeekSchedule): number {
  if (!schedule?.days) return 0;
  return CONVERSATION_SCHEDULE_DAYS.filter((day) => (schedule.days[day] ?? []).length > 0).length;
}

function getSummaryKey(
  schedulesEnabled: boolean,
  hasGeneratedSchedules: boolean,
  schedule?: WeekSchedule,
): string | null {
  const dayCount = getScheduledDayCount(schedule);
  if (!schedulesEnabled && !hasGeneratedSchedules) return "chat.presence.schedule.offWithoutSchedule";
  if (!schedulesEnabled) return "chat.presence.schedule.off";
  if (!hasGeneratedSchedules || !schedule) return "chat.presence.schedule.onWithoutSchedule";
  if (dayCount > 0) return null;
  return "chat.presence.schedule.nothingUpcoming";
}

function dayLabel(block: UpcomingScheduleBlock, locale: string, localizeUi: (key: string) => string): string {
  if (block.dayOffset === 0) return localizeUi("chat.presence.schedule.today");
  if (block.dayOffset === 1) return localizeUi("chat.presence.schedule.tomorrow");
  // The shared day order starts on Monday, as did January 1, 2024.
  const dayIndex = CONVERSATION_SCHEDULE_DAYS.indexOf(block.day);
  return new Intl.DateTimeFormat(locale, { weekday: "long" }).format(new Date(2024, 0, 1 + dayIndex));
}

export function ConversationPresenceScheduleSection({
  characterId,
  schedule,
  schedulesEnabled,
  hasGeneratedSchedules,
  onOpenScheduleEditor,
}: ConversationPresenceScheduleSectionProps) {
  const { t: localizeUi, i18n } = useUiTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const [expanded, setExpanded] = useState(false);
  const conversationTimeZone = useUIStore((state) => state.conversationTimeZone);
  const upcomingBlocks = useMemo(
    () => getUpcomingScheduleBlocks(schedule, 3, conversationTimeZone),
    [conversationTimeZone, schedule],
  );
  const nextBlock = upcomingBlocks[0];
  const extraBlocks = upcomingBlocks.slice(1);
  // Green only once a schedule exists: "on, but nothing made yet" is not ready (QC panel 4 #27).
  const scheduleActive = schedulesEnabled && !!schedule;
  const badge = localizeUi(
    schedulesEnabled
      ? schedule
        ? "chat.presence.schedule.activeBadge"
        : "chat.presence.schedule.pendingBadge"
      : "chat.presence.schedule.offBadge",
  );
  const summaryKey = getSummaryKey(schedulesEnabled, hasGeneratedSchedules, schedule);

  const openEditor = (day?: string | null) => {
    if (!onOpenScheduleEditor) return;
    onOpenScheduleEditor(characterId, { initialDay: day ?? null });
  };

  return (
    <div className="mt-2 rounded-lg bg-[var(--background)]/35 px-2.5 py-2 ring-1 ring-[var(--border)]/70">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[0.625rem] font-semibold text-[var(--foreground)]/82">
            <CalendarClock size="0.6875rem" />
            <span>{localizeUi("ui.chat.conversationpresenceschedulesection.schedule")}</span>
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[0.5625rem] font-medium ring-1",
                scheduleActive
                  ? "bg-[color-mix(in_srgb,var(--mari-status-online)_10%,transparent)] text-[var(--mari-status-online)] ring-[color-mix(in_srgb,var(--mari-status-online)_25%,transparent)]"
                  : "bg-[var(--foreground)]/6 text-[var(--muted-foreground)] ring-[var(--border)]",
              )}
            >
              {badge}
            </span>
          </div>
          {summaryKey && (
            <p className="mt-1 text-[0.625rem] leading-4 text-[var(--muted-foreground)]/82">{localizeUi(summaryKey)}</p>
          )}
        </div>

        {onOpenScheduleEditor && (
          <button
            type="button"
            onClick={() => openEditor()}
            className="ov-hit-y inline-flex shrink-0 items-center gap-1 rounded-md bg-[var(--foreground)]/8 px-2 py-1 text-[0.625rem] font-medium text-[var(--foreground)]/78 ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--foreground)]/12 hover:text-[var(--foreground)] touch:min-h-11"
          >
            <Pencil size="0.6875rem" />{" "}
            {localizeUi(
              schedulesEnabled && !schedule ? "chat.presence.schedule.makeSchedule" : "ui.noodle.noodlepostcard.edit",
            )}
          </button>
        )}
      </div>

      {nextBlock ? (
        <div className="mt-1.5 space-y-1">
          <div className="rounded-md bg-[var(--foreground)]/[0.025] px-1.5 py-1">
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-[0.625rem] text-[var(--muted-foreground)]/86">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_COLORS[nextBlock.status])} />
                <span className="shrink-0 font-medium text-[var(--muted-foreground)]">
                  {localizeUi("onboarding.actions.next")}
                </span>
                <span className="shrink-0 text-[var(--muted-foreground)]/55">·</span>
                <span className="shrink-0 font-medium text-[var(--muted-foreground)]">
                  {dayLabel(nextBlock, locale, localizeUi)}
                </span>
                <span className="shrink-0 text-[var(--muted-foreground)]/55">·</span>
                <span className="min-w-0 truncate tabular-nums">{formatScheduleTimeRange(nextBlock.time, locale)}</span>
              </div>
              {extraBlocks.length > 0 && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((value) => !value)}
                  className="rounded px-1.5 py-0.5 text-[0.5625rem] font-medium text-[var(--foreground)]/70 transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                >
                  {expanded
                    ? localizeUi("ui.noodle.stageprofileview.hide")
                    : localizeUi("ui.chat.conversationpresenceschedulesection.value1More", {
                        value1: extraBlocks.length,
                      })}
                </button>
              )}
            </div>
            <div className="mt-0.5 break-words pl-3 text-[0.625rem] leading-4 text-[var(--muted-foreground)]/86">
              {nextBlock.activity || localizeUi(STATUS_LABEL_KEYS[nextBlock.status])}
            </div>
          </div>

          {expanded && extraBlocks.length > 0 && (
            <div className="space-y-1">
              {extraBlocks.map((block) => (
                <button
                  key={`${block.day}-${block.blockIndex}-${block.time}`}
                  type="button"
                  onClick={() => openEditor(block.day)}
                  className="w-full min-w-0 rounded-md bg-[var(--foreground)]/[0.025] px-1.5 py-1 text-left transition-colors hover:bg-[var(--accent)]/20"
                >
                  <div className="flex min-w-0 items-center gap-1.5 text-[0.625rem] text-[var(--muted-foreground)]/82">
                    <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_COLORS[block.status])} />
                    <span className="shrink-0 font-medium">{dayLabel(block, locale, localizeUi)}</span>
                    <span className="shrink-0 text-[var(--muted-foreground)]/55">·</span>
                    <span className="min-w-0 truncate tabular-nums">{formatScheduleTimeRange(block.time, locale)}</span>
                  </div>
                  <div className="mt-0.5 break-words pl-3 text-[0.625rem] leading-4 text-[var(--muted-foreground)]/82">
                    {block.activity || localizeUi(STATUS_LABEL_KEYS[block.status])}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : schedule && schedulesEnabled ? (
        <div className="mt-1.5 text-[0.625rem] text-[var(--muted-foreground)]/82">
          {localizeUi("ui.chat.conversationpresenceschedulesection.noUpcomingBlocks")}
        </div>
      ) : null}
    </div>
  );
}
