// The card editor formats quotes in one list of prose fields for both libraries (#10015 D4d-2b, decision 8): the
// character's list, which personas now share, so a persona's dialogue examples and creator notes get the same quotes.
import assert from "node:assert/strict";
import type { CharacterData } from "@marinara-engine/shared";
import {
  CARD_QUOTE_FIELD_KEYS,
  formatCardExtensionValue,
  formatCardFieldValue,
} from "../../../packages/client/src/components/cards/card-quote-format.ts";

const curly = (value: string) => value.replace(/"([^"]*)"/g, "“$1”");

for (const key of [
  "description",
  "personality",
  "scenario",
  "first_mes",
  "mes_example",
  "system_prompt",
  "post_history_instructions",
  "creator_notes",
] as const) {
  assert.ok(CARD_QUOTE_FIELD_KEYS.has(key), `${key} is prose`);
  assert.equal(formatCardFieldValue(key, 'She said "hi"', curly), "She said “hi”", `${key} gets formatted quotes`);
}
// Names, tags and versions are not prose: their quotes stay as typed.
assert.equal(formatCardFieldValue("name", 'The "Fox"', curly), 'The "Fox"');
assert.equal(formatCardFieldValue("character_version", '"1"', curly), '"1"');
assert.deepEqual(formatCardFieldValue("tags", ['"a"'], curly), ['"a"']);
// Each greeting is prose.
assert.deepEqual(formatCardFieldValue("alternate_greetings", ['"Hello"', '"Hey"'], curly), ["“Hello”", "“Hey”"]);

for (const key of ["appearance", "backstory", "publicFace"]) {
  assert.equal(formatCardExtensionValue(key, '"x"', curly), "“x”", `extension ${key} gets formatted quotes`);
}
assert.equal(formatCardExtensionValue("nameColor", '"x"', curly), '"x"', "a colour is not prose");
assert.deepEqual(
  formatCardExtensionValue("depth_prompt", { prompt: '"deep"', depth: 4 }, curly) as CharacterData["extensions"],
  { prompt: "“deep”", depth: 4 },
  "the depth prompt's text is prose; its depth is kept",
);
assert.equal(formatCardExtensionValue("backstory", 7, curly), 7, "a non-string value passes through");

process.stdout.write("Card quote format regression passed.\n");
