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
 * Resolve a character's live conversation presence the same way the server's
 * status endpoint does — active manual override first, then the current schedule
 * block — so the chat-list sidebar and the in-chat overlay agree with the
 * presence pill instead of reading a generation-time snapshot.
 *
 * Returns `null` when there is no live signal (no active override and no
 * schedule in play), in which case the caller keeps the stored
 * `conversationCharacterStatuses` snapshot. This is the single gate both client
 * surfaces share, so they cannot drift on which metadata is allowed to drive
 * live status.
 *
 * The schedule gate deliberately mirrors the server's own contract — its status
 * endpoint reads schedules via `inheritFreshConversationSchedules`, which uses
 * them whenever `conversationSchedulesEnabled !== false`. Matching that exactly
 * keeps these surfaces consistent with the presence pill (a stricter client-only
 * rule would diverge from the pill for legacy/imported schedule-backed chats).
 *
 * When the chat has schedules switched off this returns "online" rather than
 * `null`, matching the server, which resolves no schedules for that chat and so
 * reports the no-schedule default. Falling through to the snapshot instead would
 * leak the character's global, schedule-derived status into a chat that opted
 * out — the schedule belongs to the character, but the opt-out is per chat.
 * Overrides are validated by `getActiveStatusOverride` (status enum + expiry),
 * so a malformed or expired override falls through to the snapshot.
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

/** The name of a presence status: Offline, Busy (dnd), Away (idle), otherwise Online. */
export function statusLabel(status?: string | null) {
  return status === "offline" ? "Offline" : status === "dnd" ? "Busy" : status === "idle" ? "Away" : "Online";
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
