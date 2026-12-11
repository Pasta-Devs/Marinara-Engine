// Library counts say what they count on hover (QC panel 7, p2-10): Connections counts connections while its page also
// says how many models, and Chat setups counts the Image settings row, which the tooltip names instead of counting
// it as a chat setup. Every section with a unit has its English words, singular and plural.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { LIBRARY_COUNT_UNITS, libraryCountLabel } =
  await import("../../../packages/client/src/components/overhaul/library-count-label.js");

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;

for (const id of LIBRARY_COUNT_UNITS) {
  for (const form of ["one", "other"]) {
    assert.ok(en[`ui.overhaul.librarynav.countTitle.${id}_${form}`], `${id} has its ${form} count words`);
  }
}

// English plurals as i18next picks them: _one for 1, _other otherwise.
const t = (key: string, options: { count: number }) =>
  en[`${key}_${options.count === 1 ? "one" : "other"}`]!.replace("{{count}}", String(options.count));

assert.equal(libraryCountLabel(t, "connections", 1), "1 connection");
assert.equal(libraryCountLabel(t, "connections", 3), "3 connections");
// Image settings plus two chat setups shows 3 in the list.
assert.equal(libraryCountLabel(t, "profiles", 3), "2 chat setups and Image settings");
assert.equal(libraryCountLabel(t, "profiles", 2), "1 chat setup and Image settings");
assert.equal(libraryCountLabel(t, "characters", undefined), undefined);
// Sections without a count unit (Assets, Settings) get no tooltip.
assert.equal(libraryCountLabel(t, "assets", 4), undefined);

console.log("library count labels: ok");
