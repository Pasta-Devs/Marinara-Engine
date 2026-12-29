import {
  FREE_ACTIVITY,
  getActiveStatusOverride,
  getEffectiveCurrentStatus,
  toConversationScheduleWallClockDate,
  type ConversationPresenceStatus,
  type ConversationStatusOverride,
  type WeekSchedule,
} from "@marinara-engine/shared";

type ConversationPresenceMeta = {
  conversationSchedulesEnabled?: unknown;
  conversationTimeZone?: unknown;
  promptTimeZone?: unknown;
  characterSchedules?: unknown;
  conversationStatusOverrides?: unknown;
};

/**
 * Resolve a character's live conversation presence the way the server's status endpoint does: an
 * active manual override first, then the current schedule block. The chat-list sidebar and the
 * in-chat overlay share it, so they agree with the presence pill.
 *
 * Returns `null` when there is no live signal (no active override and no schedule in play); the
 * caller then keeps the stored `conversationCharacterStatuses` snapshot.
 *
 * Schedules count whenever `conversationSchedulesEnabled !== false`, as on the server; a stricter
 * rule here would diverge from the pill for legacy or imported chats. With schedules switched off
 * this returns "online" rather than `null`, also as the server does: the snapshot would leak the
 * character's schedule-derived status into a chat that opted out. A malformed or expired override
 * falls through to the snapshot.
 */
export function resolveLiveConversationStatus(
  meta: ConversationPresenceMeta | null | undefined,
  characterId: string,
  now: Date,
): { status: ConversationPresenceStatus; activity: string } | null {
  if (!meta) return null;
  const override = (meta.conversationStatusOverrides as Record<string, ConversationStatusOverride> | undefined)?.[
    characterId
  ];
  const schedulesOff = meta.conversationSchedulesEnabled === false;
  const schedule = schedulesOff
    ? undefined
    : (meta.characterSchedules as Record<string, WeekSchedule> | undefined)?.[characterId];
  const activeOverride = getActiveStatusOverride(override, now);
  // A chat with schedules switched off is always-available in this chat only.
  // Answer explicitly instead of falling through to the stored snapshot, which
  // would surface the character's global schedule-derived status here.
  if (schedulesOff && !activeOverride) return { status: "online", activity: "" };
  if (!activeOverride && !schedule) return null;
  const scheduleNow = toConversationScheduleWallClockDate(now, conversationScheduleTimeZone(meta));
  const { status, activity } = getEffectiveCurrentStatus(schedule, override, now, FREE_ACTIVITY, scheduleNow);
  return { status, activity };
}

/** The time zone a chat's schedules run in: its Conversation time zone, else its prompt time zone. */
export function conversationScheduleTimeZone(meta: ConversationPresenceMeta): string | undefined {
  return typeof meta.conversationTimeZone === "string"
    ? meta.conversationTimeZone
    : typeof meta.promptTimeZone === "string"
      ? meta.promptTimeZone
      : undefined;
}

/** The colour of a presence dot: grey offline, red busy (dnd), yellow away (idle), otherwise green (online). */
export function statusDotClass(status?: string | null) {
  return status === "offline"
    ? "bg-[var(--mari-status-offline)]"
    : status === "dnd"
      ? "bg-[var(--mari-status-dnd)]"
      : status === "idle"
        ? "bg-[var(--mari-status-idle)]"
        : "bg-[var(--mari-status-online)]";
}

/** The en.json key of a presence status's name: Offline, Busy (dnd), Away (idle), otherwise Online. */
export function statusLabelKey(status?: string | null) {
  return status === "offline"
    ? "chat.presence.status.offline"
    : status === "dnd"
      ? "chat.presence.status.busy"
      : status === "idle"
        ? "chat.presence.status.away"
        : "chat.presence.status.online";
}

/** Minutes since midnight for a schedule time such as "9:30" or "24:00", or null when it is not one. */
export function parseClock(value?: string): number | null {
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

/** A schedule time such as "08:30" in the reader's locale ("8:30 AM"), or the text as it is when it is not one. */
export function formatScheduleClock(value: string | undefined, locale: string): string {
  const minutes = parseClock(value);
  if (minutes == null) return value ?? "";
  const date = new Date();
  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(date);
}
