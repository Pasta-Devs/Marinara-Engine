import { CONVERSATION_SCHEDULE_DAYS } from "@marinara-engine/shared";

/** The weekday name of a date, Monday first, as the schedule editor names its days. */
export function scheduleDayName(date: Date): string {
  return CONVERSATION_SCHEDULE_DAYS[(date.getDay() + 6) % 7]!;
}

/**
 * The day whose editor the schedule editor opens with. On the schedules page (embedded) that is today, so today's
 * activities are editable straight away instead of only after picking some other day (phone panel p8-05).
 */
export function scheduleStartDay(initialDay: string | null | undefined, embedded: boolean, now = new Date()) {
  return initialDay ?? (embedded ? scheduleDayName(now) : null);
}
