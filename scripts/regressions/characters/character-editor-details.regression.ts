import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Panel 4 #49, the smaller character editor points.
const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");

// Version history takes the full row (not the half column beside Talkativeness), a saved revision is named by its
// date with the details wrapping under it, and the compare window shows only the changed fields by default.
const editor = read("components/characters/CharacterEditor.tsx");
assert.match(editor, /<div className="col-span-full">\s*<CharacterVersionHistoryPanel/u, "full-width version history");
assert.match(
  editor,
  /version\.isCurrent \? getVersionTitle\(version\) : formatCardVersionTimestamp\(version\.createdAt\)/u,
  "a saved revision's main label is its date",
);
assert.match(editor, /const \[changesOnly, setChangesOnly\] = useState\(true\)/u, "Changes only is on by default");
assert.match(editor, /if \(!changed && \(changesOnly \|\| \(!currentValue && !savedValue\)\)\) return null;/u);

// Inside Chat settings, an installed agent's "Add the Agent in Chat Settings → …" hint is cut whatever its case.
const agents = read("features/chat-settings/agents/use-chat-agents.ts");
assert.match(agents, /lowered\.indexOf\(marker\.toLowerCase\(\)\)/u, "the setup hint is matched case-blind");

// Headings: an alternative field's name is an h3 under the section's h2.
assert.doesNotMatch(read("components/characters/CardFieldAlternatives.tsx"), /<h4\b/u);

const en = JSON.parse(read("localization/locales/en.json")) as Record<string, string>;
assert.equal(en["ui.characters.characterversionhistorypanel.changesOnly"], "Changes only");
assert.equal(en["ui.overhaul.editorrail.label"], "Card summary");
