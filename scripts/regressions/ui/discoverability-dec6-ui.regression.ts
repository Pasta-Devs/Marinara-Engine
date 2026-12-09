// regression-layout: source-path these are styles, markup and on-screen text, so the source text is what is checked.
// Feature-discoverability panel, Dec 6 (team "ui"): ticked boxes in the connection window, Recently deleted at large
// text, chat names, the regex header, lorebook Behavior and Book settings, Mari's skills count, model-page numbers,
// the setup persona picker and the schedule editor's names.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path: string) =>
  readFileSync(new URL(path, new URL("../../../packages/client/src/", import.meta.url)), "utf8");
const en = JSON.parse(source("localization/locales/en.json")) as Record<string, string>;

// p2-01: the connection scope's chrome tokens read --mari-connection-ink/tint/ring. Defined only on the tiles, they
// were missing in the Add window, --primary there was invalid and a ticked checkbox drew empty.
const globals = source("styles/globals.css");
assert.match(
  globals,
  /\.mari-panel-gradient--connections,\s*\.mari-connection-scope \{\s*--mari-connection-ink:[^;]+;\s*--mari-connection-tint:[^;]+;\s*--mari-connection-ring:/u,
  "every connection surface defines the ink, tint and ring its chrome tokens read",
);
assert.match(
  globals,
  /\.mari-connection-scope,\s*\[data-marinara-accent-animation\] \.mari-connection-scope \{[^}]*--marinara-chat-chrome-highlight-text: var\(--mari-connection-ink\);/u,
  "the scope's highlight text (the panel's --primary) still comes from the ink",
);
const useFor = source("components/modals/create-connection/UseForStep.tsx");
assert.match(useFor, /connections\.defaults\.purpose\.\$\{use\.job\}/u, "each Use-for row says what the job does");
assert.ok(en["connections.defaults.purpose.main"], "Main's purpose line exists");

// p1-03: the search box keeps a usable width. Chat names: one line before "…", two only on a phone at Large text or
// bigger (owner's call on QC panel 6, p5-01/p5-10/p9-16, replacing Dec 6's two lines everywhere).
const sidebar = source("components/layout/ChatSidebar.tsx");
assert.match(sidebar, /"mari-chat-row-name min-w-0 truncate text-sm"/u, "chat names keep one line");
assert.match(
  globals,
  /@media \(max-width: 639\.98px\) \{\s*:root\[data-mari-large-text\] :is\(\.mari-chat-row-name, \.ov-recent__text strong\) \{[^}]*-webkit-line-clamp: 2;/u,
  "a phone at Large text gives chat names two lines",
);
assert.match(
  sidebar,
  /<div className="flex flex-wrap gap-1\.5">\s*<div className="relative min-w-\[min\(100%,9rem\)\] flex-1">/u,
);

// p2-11: a merged narrator reply's pictures are named after their characters, not "Group".
const message = source("components/chat/ChatMessage.tsx");
assert.doesNotMatch(message, /alt=\{localizeUi\("ui\.lorebooks\.expandeddrawer\.group"\)\}/u);
assert.equal(message.match(/alt=\{avatar\.name \|\| localizeUi\("ui\.chat\.chatmessage\.narrator"\)\}/gu)?.length, 3);

// p5-08: the Behavior summary names every switch that is on (Prevent recursion is on for a new entry).
const entryRow = source("components/lorebooks/LorebookEntryRow.tsx");
const behaviour = entryRow.slice(entryRow.indexOf("const behaviourSummary"), entryRow.indexOf("const timingSummary"));
for (const field of [
  "locked",
  "preventRecursion ?? true",
  "excludeRecursion",
  "delayUntilRecursion",
  "excludeFromVectorization",
])
  assert.ok(behaviour.includes(`form.${field}`), `Behavior summary reads ${field}`);
assert.doesNotMatch(behaviour, /"Default"/u, "the summary no longer says Default whatever is set");

// p5-13: the per-entry switches and Book settings' Recursive and Vectors have a ? that opens on a tap.
const parts = source("components/overhaul/LoreEntryParts.tsx");
assert.match(parts, /help\?: string;[\s\S]*<HelpTooltip text=\{help\}/u);
const behaviourDrill = entryRow.slice(entryRow.indexOf("summary={behaviourSummary}"));
assert.equal(behaviourDrill.slice(0, behaviourDrill.indexOf("</OvmDrill>")).match(/help=\{localizeUi\(/gu)?.length, 5);
const bookEditor = source("components/lorebooks/LorebookEditor.tsx");
assert.match(
  bookEditor,
  /ui\.lorebooks\.lorebookeditor\.recursive"\),\s*"",\s*formRecursive,\s*setFormRecursive,\s*localizeUi\(/u,
  "Recursive has a ?",
);
assert.match(
  bookEditor,
  /ui\.lorebooks\.lorebookeditor\.vectors"\),[\s\S]{0,160}localizeUi\("ui\.lorebooks\.vectorizesection\./u,
  "Vectors has a ?",
);

// p3-13: the global switch says what it does.
assert.match(bookEditor, /ui\.lorebooks\.lorebookeditor\.activeInEveryChat/u);
assert.doesNotMatch(bookEditor, /"Global, every chat" : "Linked only"/u);
assert.equal(en["ui.lorebooks.lorebookeditor.activeInEveryChat"], "Active in every chat (global)");

// p3-09 and p5-04: the regex header counts the real place in the run; syntax is checked before safety.
const regexEditor = source("components/agents/RegexScriptEditor.tsx");
assert.match(regexEditor, /const n = others\.filter\(runsBefore\)\.length \+ 1;/u);
// The editor asks the shared check, which tries the syntax before the safety rules.
assert.match(regexEditor, /describeRegexPatternProblem\(findRegex, localFlags\)/u);
const { describeRegexPatternProblem } = await import("../../../packages/shared/src/utils/regex-safety.js");
assert.match(
  describeRegexPatternProblem("(a", "g") ?? "",
  /Invalid regular expression/u,
  "a syntax error is reported as such, not as unsafe",
);

// p5-09: the skills count says it is the user's own skills.
const skills = source("components/chat/MariSkillsMenu.tsx");
assert.match(skills, /ui\.chat\.professormariskillsmenu\.ownCount/u);
assert.equal(en["ui.chat.professormariskillsmenu.ownCount"], "Your skills: {{active}} of {{total}} on");

// p4-14: a typed number on the model page counts as unsaved before the field is left.
const editor = source("components/connections/ConnectionEditor.tsx");
const numberFields = editor.match(/<DraftNumberInput\n[^>]*?commitOnValidChange/gu) ?? [];
assert.equal(numberFields.length, editor.match(/<DraftNumberInput\n/gu)?.length, "every number field commits as typed");

// p1-06: the setup persona picker offers New persona and says what a persona is.
const wizard = source("components/chat/ChatSetupWizard.tsx");
assert.equal(wizard.match(/openModal\("create-persona", \{ forChatId: chat\.id \}\)/gu)?.length, 2);
assert.match(source("components/characters/CharacterPickerList.tsx"), /ui\.characterselect\.personaExplain/u);
assert.ok(en["ui.characterselect.personaExplain"]);

// p2-08: the schedule step says when schedules are made, a failure says so, and Remove activity has a name.
assert.match(wizard, /toast\.error\(localizeUi\("ui\.characters\.schedulemanager\.generationFailed"\)\)/u);
assert.match(
  source("components/chat/CharacterScheduleEditorModal.tsx"),
  /title=\{localizeUi\("ui\.chat\.characterscheduleeditormodal\.removeBlock"\)\}[\s\S]{0,140}aria-label=\{localizeUi\("ui\.chat\.characterscheduleeditormodal\.removeBlock"\)\}/u,
);

console.log("discoverability Dec 6 (ui): ok");
