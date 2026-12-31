import { isJsonRecord } from "@marinara-engine/shared";

/** Undo for the wands of the character and persona editors. Kept free of React, so the regressions use it too. */

/** Order-independent structural key; a blank text and an empty list read as missing, as the card route stores them. */
function comparableKey(value: unknown): string {
  return (
    JSON.stringify(value, (_key, raw: unknown) => {
      if (raw === "" || (Array.isArray(raw) && raw.length === 0)) return undefined;
      if (!isJsonRecord(raw)) return raw;
      return Object.fromEntries(
        Object.entries(raw).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
      );
    }) ?? "undefined"
  );
}

export function cardFieldValuesEqual(left: unknown, right: unknown): boolean {
  return left === right || comparableKey(left) === comparableKey(right);
}

/**
 * Undo of one wand: what its write changed (`before` to `after`) goes back in the card as it is `now`, and every other
 * edit stays. Alternatives and wardrobe items are found by id and greetings by their text, so they may have moved. Null
 * when the author has changed or removed one of the written texts since: then nothing goes back.
 */
export function takeBackCardWrite<Draft extends object>(now: Draft, before: Draft, after: Draft): Draft | null {
  let textChanged = false;
  const takeBack = (current: unknown, old: unknown, written: unknown): unknown => {
    if (cardFieldValuesEqual(old, written)) return current;
    if (cardFieldValuesEqual(current, written)) return old;
    if (Array.isArray(current) && Array.isArray(old) && Array.isArray(written)) {
      const result = [...current];
      written.forEach((entry: unknown, index) => {
        const sameEntry = (other: unknown) =>
          isJsonRecord(entry) ? isJsonRecord(other) && other.id === entry.id : other === entry;
        const oldEntry: unknown = isJsonRecord(entry) ? old.find(sameEntry) : old[index];
        if (cardFieldValuesEqual(oldEntry, entry)) return;
        const at = sameEntry(current[index]) ? index : current.findIndex(sameEntry);
        // Of two greetings with the same text, one has changed since: nothing says which one the wand wrote.
        const unclear = !isJsonRecord(entry) && current.filter(sameEntry).length < written.filter(sameEntry).length;
        if (at < 0 || unclear) textChanged = true;
        else result[at] = takeBack(current[at], oldEntry, entry);
      });
      return result;
    }
    if (isJsonRecord(current) && isJsonRecord(written)) {
      const oldRecord = isJsonRecord(old) ? old : {};
      const result = { ...current };
      for (const key of new Set([...Object.keys(oldRecord), ...Object.keys(written)])) {
        const value = takeBack(current[key], oldRecord[key], written[key]);
        if (value === undefined) delete result[key];
        else result[key] = value;
      }
      return result;
    }
    // A switch the write turned on ("Use for image prompts") keeps what the author has set since; a text stops Undo.
    if (typeof old === "string" || typeof written === "string") textChanged = true;
    return current;
  };
  const card = takeBack(now, before, after) as Draft;
  return textChanged ? null : card;
}
