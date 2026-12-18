import type { TFunction } from "i18next";
import { uiLocale } from "./format";

type CardVersionLabel = {
  isCurrent?: boolean;
  revision: number;
  version: string;
};

export function formatCardVersionTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(uiLocale(), {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function getCardVersionTitle(version: CardVersionLabel, localizeUi: TFunction): string {
  const cardVersion = version.version.trim();
  if (version.isCurrent) {
    return cardVersion
      ? localizeUi("ui.cardversionhistory.currentRevisionWithCardVersion", { version: cardVersion })
      : localizeUi("ui.cardversionhistory.currentRevision");
  }
  return cardVersion
    ? localizeUi("ui.cardversionhistory.revisionWithCardVersion", {
        revision: version.revision,
        version: cardVersion,
      })
    : localizeUi("ui.cardversionhistory.revision", { revision: version.revision });
}

/**
 * A version row's two lines. The current card is named by its title; a saved revision by its date, since two can
 * share "Card v1.1" when the card's version didn't change, with what it is on the muted line under it (panel 4 #49).
 */
export function cardVersionRowLines(
  version: CardVersionLabel & { createdAt: string },
  localizeUi: TFunction,
): { main: string; detail: string } {
  const title = getCardVersionTitle(version, localizeUi);
  const date = formatCardVersionTimestamp(version.createdAt);
  return version.isCurrent ? { main: title, detail: date } : { main: date, detail: title };
}

/** The compare window opens listing only the fields that changed (panel 4 #49). */
export const COMPARE_CHANGES_ONLY_BY_DEFAULT = true;

/** Whether the compare window lists a field: a changed one always; an unchanged one only with Changes only off. */
export function showsComparedField(currentValue: string, savedValue: string, changesOnly: boolean): boolean {
  if (currentValue !== savedValue) return true;
  return !changesOnly && Boolean(currentValue || savedValue);
}
