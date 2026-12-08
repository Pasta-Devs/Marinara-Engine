// A message's time beside its name. A message from another day also names its date (an imported
// SillyTavern chat from last year read like tonight's), and "Show the date on every message" names it on every message.
// One cached formatter each: toLocaleTimeString builds a new one per call, a noticeable part of opening a chat.
let timeFormat: Intl.DateTimeFormat | null = null;
let dateFormat: Intl.DateTimeFormat | null = null;
let fullFormat: Intl.DateTimeFormat | null = null;

function readDate(dateStr: string): Date | null {
  const date = new Date(dateStr);
  return Number.isNaN(date.getTime()) ? null : date;
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function formatMessageTime(dateStr: string, options: { withDate?: boolean; now?: Date } = {}): string {
  try {
    const date = readDate(dateStr);
    if (!date) return "";
    timeFormat ??= new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
    const time = timeFormat.format(date);
    if (!options.withDate && sameDay(date, options.now ?? new Date())) return time;
    dateFormat ??= new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" });
    return `${dateFormat.format(date)}, ${time}`;
  } catch {
    return "";
  }
}

/** The full date and time, for the time's tooltip. */
export function formatMessageTimeTitle(dateStr: string): string | undefined {
  try {
    const date = readDate(dateStr);
    if (!date) return undefined;
    fullFormat ??= new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "short" });
    return fullFormat.format(date);
  } catch {
    return undefined;
  }
}
