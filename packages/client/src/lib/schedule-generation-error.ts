// Schedule generation failures in plain words (phone panel p8-05). The server passes the model
// connection's or the parser's own message ("Unexpected token '*', "*They rais"... is not valid JSON");
// a reply that wasn't a schedule reads as a model problem the player can fix by trying again or
// choosing another model. Connection and other errors keep their own words, which say what to fix.

type Localize = (key: string, options?: Record<string, unknown>) => string;

const NOT_A_SCHEDULE =
  /\bJSON\b|unexpected token|unrecognized token|unexpected (end|character)|parse error|not valid|no schedule|could not parse/i;

export function describeScheduleGenerationError(localizeUi: Localize, raw: string): string {
  const message = raw.replace(/^error:\s*/i, "").trim();
  if (!message || NOT_A_SCHEDULE.test(message)) return localizeUi("schedule.generation.notASchedule");
  if (message.startsWith("Refused to fetch"))
    return localizeUi("schedule.generation.connectionFailed", { reason: message });
  return localizeUi("schedule.generation.failedWithReason", { reason: message });
}
