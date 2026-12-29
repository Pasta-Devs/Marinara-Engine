// Seasonal themes: holiday looks that switch on by themselves for a few days.
// Each entry is worn for its window on the device's own clock. App.tsx marks
// <html data-seasonal-theme="<id>">, the look lives in
// styles/themes/seasonal-<id>.css, and SeasonalGreetingModal says hello once a
// year. Adding a holiday means one entry here, its stylesheet and its greeting copy.

/** A dated window on the device's local clock: "MM-DD HH:mm", `from` inclusive, `to` exclusive. */
export interface MariSeason {
  from: string;
  to: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const monthDayTime = (now: Date) =>
  `${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

// ponytail: string compare, so a window cannot wrap New Year; split it in two if one ever must.
export function isInMariSeason(season: MariSeason, now: Date = new Date()): boolean {
  const today = monthDayTime(now);
  return today >= season.from && today < season.to;
}

/** Halloween decorations: October 30 00:00 until November 1 12:00. */
export const HALLOWEEN_SEASON: MariSeason = { from: "10-30 00:00", to: "11-01 12:00" };
/** New Year's Eve: the party runs from December 29 00:00 until 04:00 on January 1, split in two at New Year. */
export const NEW_YEARS_EVE_SEASONS: readonly MariSeason[] = [
  { from: "12-29 00:00", to: "12-31 24:00" },
  { from: "01-01 00:00", to: "01-01 04:00" },
];
/** New Year's Day: the hangover starts when the party ends and lasts through January 3. */
export const NEW_YEARS_DAY_SEASON: MariSeason = { from: "01-01 04:00", to: "01-04 00:00" };

export type SeasonalThemeId = "halloween" | "newyearseve" | "newyearsday";

/** The year a season started, so the party's hours after midnight keep December's greeting and "Turn it off". */
export function seasonYear(themeId: SeasonalThemeId, date: Date): number {
  return themeId === "newyearseve" && date.getMonth() === 0 ? date.getFullYear() - 1 : date.getFullYear();
}

export const SEASONAL_THEMES: ReadonlyArray<{ id: SeasonalThemeId; isActive: (date: Date) => boolean }> = [
  { id: "halloween", isActive: (date) => isInMariSeason(HALLOWEEN_SEASON, date) },
  { id: "newyearseve", isActive: (date) => NEW_YEARS_EVE_SEASONS.some((season) => isInMariSeason(season, date)) },
  { id: "newyearsday", isActive: (date) => isInMariSeason(NEW_YEARS_DAY_SEASON, date) },
];

/** Calendar window before Engine theme settings or preview overrides are applied. */
export function seasonalThemeAt(date: Date): SeasonalThemeId | null {
  return SEASONAL_THEMES.find((theme) => theme.isActive(date))?.id ?? null;
}

/** `?seasonalPreview=halloween` wears that theme and shows its greeting on any date, saving nothing. */
export const SEASONAL_PREVIEW_PARAM = "seasonalPreview";

/** Per theme, the year something happened: its greeting was shown, or it was turned off. */
export type SeasonalYears = Partial<Record<SeasonalThemeId, number>>;

export type SeasonalThemeState = { themeId: SeasonalThemeId | null; showGreeting: boolean };

export function readSeasonalPreview(search: string): SeasonalThemeId | null {
  const requested = new URLSearchParams(search).get(SEASONAL_PREVIEW_PARAM);
  return SEASONAL_THEMES.find((theme) => theme.id === requested)?.id ?? null;
}

/** Records `year` for `id`, keeping the other themes' years. Tolerates a malformed synced value. */
export function withSeasonalYear(years: unknown, id: SeasonalThemeId, year: number): SeasonalYears {
  const previous = years && typeof years === "object" && !Array.isArray(years) ? (years as SeasonalYears) : {};
  return { ...previous, [id]: year };
}

export function resolveSeasonalTheme({
  date,
  disabled,
  turnedOff,
  greeted,
  preview = null,
}: {
  date: Date;
  disabled: boolean;
  turnedOff: SeasonalYears | undefined;
  greeted: SeasonalYears | undefined;
  preview?: SeasonalThemeId | null;
}): SeasonalThemeState {
  const themeId = preview ?? (disabled ? null : seasonalThemeAt(date));
  if (!themeId) return { themeId: null, showGreeting: false };
  const year = seasonYear(themeId, date);
  if (turnedOff?.[themeId] === year) return { themeId: null, showGreeting: false };
  return { themeId, showGreeting: greeted?.[themeId] !== year };
}

/** What a `?seasonalPreview=` page load has done so far. The UI store holds it and never saves or syncs it. */
export type SeasonalPreview = { themeId: SeasonalThemeId; greeted: SeasonalYears; turnedOff: SeasonalYears };

/** The UI store's seasonal settings (stores/ui.store.ts). */
export type SeasonalSettings = {
  seasonalThemesDisabled: boolean;
  seasonalGreetingYears: SeasonalYears;
  seasonalThemeOffYears: SeasonalYears;
  seasonalPreview: SeasonalPreview | null;
};

/** Engine decorations for the UI store settings. Preview records are temporary. */
export function seasonalThemeFor(settings: SeasonalSettings, date: Date = new Date()): SeasonalThemeState {
  const preview = settings.seasonalPreview;
  return resolveSeasonalTheme({
    date,
    disabled: settings.seasonalThemesDisabled,
    preview: preview?.themeId ?? null,
    greeted: preview ? preview.greeted : settings.seasonalGreetingYears,
    turnedOff: preview ? preview.turnedOff : settings.seasonalThemeOffYears,
  });
}

/**
 * What the "Seasonal themes" switch reads in Settings and Search. It is also off while today's holiday was turned off in
 * its greeting, New Year's Eve until 4 AM included. After that holiday it is on again, because the next one still comes.
 */
export function areSeasonalThemesOn(settings: SeasonalSettings, date: Date = new Date()): boolean {
  if (settings.seasonalThemesDisabled) return false;
  const holiday = seasonalThemeAt(date);
  return !holiday || settings.seasonalThemeOffYears?.[holiday] !== seasonYear(holiday, date);
}
