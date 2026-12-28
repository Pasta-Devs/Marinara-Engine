// The question for the date of birth at the first start. mobile/connect/first-start.mjs has the same two functions for the
// phone apps' own screen, which has no build step to share them through; first-start-terms.regression.ts runs both.

const ADULT_AGE = 18;

export type BirthPart = "day" | "month" | "year";

/** The order in which this device writes a date, so that nobody types the month into the day's field. */
export function birthPartOrder(locale?: string): BirthPart[] {
  const parts = new Intl.DateTimeFormat(locale).formatToParts(new Date()).map((part) => part.type);
  const order = parts.filter((part): part is BirthPart => part === "day" || part === "month" || part === "year");
  return order.length === 3 ? order : ["day", "month", "year"];
}

/**
 * Whether somebody born on the typed date is an adult on `today`, the 18th birthday included, or null when that is no
 * date somebody alive can be born on. Who was born on 29 February is an adult on 1 March.
 */
export function isAdult(typed: Record<BirthPart, string>, today = new Date()): boolean | null {
  // Arabic, Persian and full-width digits, which the keyboards of those languages type.
  const read = (text: string) => {
    const digits = text.trim().replace(/[٠-٩۰-۹０-９]/gu, (digit) => String(digit.charCodeAt(0) & 15));
    return /^\d+$/u.test(digits) ? Number(digits) : NaN;
  };
  const [year, month, day] = [read(typed.year), read(typed.month), read(typed.day)];
  const born = new Date(Date.UTC(year, month - 1, day));
  if (born.getUTCMonth() !== month - 1 || born.getUTCDate() !== day) return null;
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  if (year < 1900 || born.getTime() > now) return null;
  return Date.UTC(year + ADULT_AGE, month - 1, day) <= now;
}
