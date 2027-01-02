import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import {
  CLEAN_HTML_ID,
  applyRegexReplacement,
  applyRegexScriptReplacement,
  createRegexScriptSchema,
  findRegexMatches,
  isPatternSafe,
  resolveMacros,
  updateRegexScriptSchema,
} from "../../../packages/shared/src/index.js";
import {
  CLEAN_HTML_FIND_REGEX,
  LEGACY_CLEAN_HTML_FIND_REGEX,
  shouldMigrateCleanHtmlPattern,
} from "../../../packages/server/src/db/seed-regex.js";
import {
  applyRegexScriptsToPromptMessages,
  applyRegexScriptsToPromptText,
  applyRegexScriptsToSavedMessage,
} from "../../../packages/server/src/services/regex/regex-application.js";
import { logger } from "../../../packages/server/src/lib/logger.js";
import { scopeIndividualGroupMessagesForTarget } from "../../../packages/server/src/services/generation/prompt-message-scope.js";
import {
  createRegexScriptExport,
  getRegexImportEntries,
  normalizeRegexImportEntry,
  summarizeRegexImport,
  regexImportSkipReason,
} from "../../../packages/client/src/lib/regex-script-transfer.js";
import { translate } from "../../../packages/client/src/localization/i18n.js";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";
import "../fixtures/regression-agent-definitions.js";

/** A prompt script on both sides of the chat, with what the test changes. */
const promptScript = (findRegex: string, replaceString: string, more: Record<string, unknown> = {}) => ({
  id: findRegex,
  name: findRegex,
  enabled: "true",
  findRegex,
  replaceString,
  trimStrings: "[]",
  placement: '["ai_output","user_input"]',
  flags: "g",
  promptOnly: "true",
  applyMode: "prompt",
  ...more,
});

/** Passes the static check, and backtracks for minutes on a long run of a's. */
const SLOW_PATTERN = "a*a*a*a*a*a*b";
/** Turned down by the static check. Quick on most texts, and backtracks for minutes on a long run of a's. */
const REFUSED_PATTERN = "(a+)+b";
const SLOW_TEXT = "a".repeat(400);

/** How many guarded regex calls `run` makes. */
function countGuardCalls(run: () => void): number {
  const { runInContext } = Script.prototype;
  let calls = 0;
  Script.prototype.runInContext = function (this: Script, ...args: Parameters<typeof runInContext>) {
    calls += 1;
    return runInContext.apply(this, args);
  };
  try {
    run();
  } finally {
    Script.prototype.runInContext = runInContext;
  }
  return calls;
}

const cases: RegressionCase[] = [
  {
    name: "Change the saved message scripts rewrite new messages once and skip prompt building",
    run() {
      const script = {
        enabled: "true",
        findRegex: "teh",
        replaceString: "the",
        flags: "g",
        placement: '["ai_output"]',
        applyMode: "message",
      };
      assert.equal(applyRegexScriptsToSavedMessage("teh cat", [script], "ai_output"), "the cat");
      assert.equal(applyRegexScriptsToSavedMessage("teh cat", [script], "user_input"), "teh cat");
      assert.equal(applyRegexScriptsToPromptText("teh cat", [script], "ai_output", 0), "teh cat");
      assert.equal(
        applyRegexScriptsToSavedMessage("teh cat", [{ ...script, applyMode: "both" }], "ai_output"),
        "teh cat",
      );
      assert.equal(
        createRegexScriptSchema.safeParse({
          name: "fix",
          findRegex: "teh",
          placement: ["ai_output"],
          applyMode: "message",
        }).success,
        true,
      );
    },
  },
  {
    name: "regex safety accepts common patterns and rejects ambiguous quantified alternatives",
    run() {
      assert.equal(isPatternSafe(String.raw`\s{2,}`), true);
      assert.equal(isPatternSafe(String.raw`\p{L}+`), true);
      assert.equal(isPatternSafe("hello {name}"), true);
      assert.equal(isPatternSafe("a{,5}"), true);
      assert.equal(isPatternSafe("(a|a)+$"), false);
      assert.equal(isPatternSafe("(a|ab)*c"), false);
      assert.equal(isPatternSafe("a++"), false);
      assert.equal(isPatternSafe(".*.*.*Q"), false);
      assert.equal(isPatternSafe(".*foo.*bar.*baz"), false);
      assert.equal(isPatternSafe(String.raw`.*\*[^*]+\*.*\*[^*]+\*.*`), false);
      assert.equal(isPatternSafe(String.raw`([^|]+)\|([^|]+)\|([^|]+)`), true);
      assert.equal(isPatternSafe(String.raw`([^\\|]+)\|([^\\|]+)\|([^\\|]+)`), true);
      assert.equal(isPatternSafe(String.raw`[^|]+x[^|]+y[^|]+`), false);
    },
  },
  {
    name: "Clean HTML default is safe and removes prompt markup without clobbering exclusions",
    run() {
      assert.equal(isPatternSafe(LEGACY_CLEAN_HTML_FIND_REGEX), false);
      assert.equal(isPatternSafe(CLEAN_HTML_FIND_REGEX), true);
      assert.equal(
        createRegexScriptSchema.safeParse({
          name: "Clean HTML (Outgoing Prompt)",
          findRegex: CLEAN_HTML_FIND_REGEX,
          placement: ["user_input", "ai_output"],
          flags: "g",
          promptOnly: true,
          applyMode: "prompt",
        }).success,
        true,
      );

      const source = [
        "<!DOCTYPE html>",
        '<section class="immersive-frame"><div data-speaker="Albedo">A rendered memory.</div></section>',
        '<speaker="Dottore">"Observe the result."</speaker>',
        '<font color="#f0f">Keep font markup.</font>',
        "<lie>Keep lie markup.</lie>",
        "<filter>Keep filter markup.</filter>",
        "<!-- keep the author comment -->",
      ].join("\n");
      const cleaned = applyRegexScriptsToPromptText(
        source,
        [
          {
            id: CLEAN_HTML_ID,
            name: "Clean HTML (Outgoing Prompt)",
            enabled: "true",
            findRegex: CLEAN_HTML_FIND_REGEX,
            replaceString: "",
            trimStrings: "[]",
            placement: '["user_input","ai_output"]',
            flags: "g",
            promptOnly: "true",
            applyMode: "prompt",
            targetCharacterIds: "[]",
            targetPromptPresetIds: "[]",
            minDepth: null,
            maxDepth: null,
          },
        ],
        "ai_output",
        0,
      );

      assert.doesNotMatch(cleaned, /<!DOCTYPE|<\/?(?:section|div|speaker)\b/u);
      assert.match(cleaned, /A rendered memory\./u);
      assert.match(cleaned, /"Observe the result\."/u);
      assert.match(cleaned, /<font color="#f0f">Keep font markup\.<\/font>/u);
      assert.match(cleaned, /<lie>Keep lie markup\.<\/lie>/u);
      assert.match(cleaned, /<filter>Keep filter markup\.<\/filter>/u);
      assert.match(cleaned, /<!-- keep the author comment -->/u);
    },
  },
  {
    name: "prompt preset-scoped regexes run only for their selected preset",
    run() {
      const script = {
        id: "preset-scoped-regex",
        enabled: "true",
        findRegex: "LAB",
        replaceString: "PALACE",
        placement: '["user_input"]',
        flags: "g",
        applyMode: "prompt",
        targetCharacterIds: "[]",
        targetPromptPresetIds: '["preset-laboratory"]',
      };
      assert.equal(applyRegexScriptsToPromptText("LAB", [script], "user_input", 0), "LAB");
      assert.equal(
        applyRegexScriptsToPromptText("LAB", [script], "user_input", 0, {
          targetPromptPresetId: "preset-ballroom",
        }),
        "LAB",
      );
      assert.equal(
        applyRegexScriptsToPromptText("LAB", [script], "user_input", 0, {
          targetPromptPresetId: "preset-laboratory",
        }),
        "PALACE",
      );
    },
  },
  {
    name: "Clean HTML seed migration only replaces the exact broken built-in pattern",
    run() {
      assert.equal(
        shouldMigrateCleanHtmlPattern({
          id: CLEAN_HTML_ID,
          findRegex: LEGACY_CLEAN_HTML_FIND_REGEX,
        }),
        true,
      );
      assert.equal(
        shouldMigrateCleanHtmlPattern({
          id: CLEAN_HTML_ID,
          findRegex: CLEAN_HTML_FIND_REGEX,
        }),
        false,
      );
      assert.equal(
        shouldMigrateCleanHtmlPattern({
          id: CLEAN_HTML_ID,
          findRegex: "<custom-tag>",
        }),
        false,
      );
      assert.equal(
        shouldMigrateCleanHtmlPattern({
          id: "user-clean-html",
          findRegex: LEGACY_CLEAN_HTML_FIND_REGEX,
        }),
        false,
      );
    },
  },
  {
    name: "regex replacement matches native named-group fallback and preserves literal backslashes",
    run() {
      assert.equal(applyRegexReplacement("John", /(?<first>\w+)/, "Hello $<frist>!"), "Hello !");
      assert.equal(applyRegexReplacement("abc", /(?<g>b)/, "$<>"), "ac");
      assert.equal(applyRegexReplacement("x", /x/, String.raw`C:\Users\bob`), String.raw`C:\Users\bob`);
      assert.equal(applyRegexReplacement("bob", /(\w+)/, String.raw`\U$1\E`), "BOB");
      assert.equal(applyRegexReplacement("bob", /(\w+)/, String.raw`\u$1`), "Bob");
    },
  },
  {
    name: "regex editor examples use direct-entry escaping that works in Live Test",
    run() {
      const locale = JSON.parse(
        readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
      ) as Record<string, string>;
      const editorSource = readFileSync(
        new URL("../../../packages/client/src/components/agents/RegexScriptEditor.tsx", import.meta.url),
        "utf8",
      );
      const oocPattern = locale["ui.agents.regexscripteditor.ooc"];

      assert.equal(oocPattern, String.raw`\(OOC:.*?\)`);
      assert.equal(applyRegexReplacement("(OOC: Hey.)", new RegExp(oocPattern!, "gi"), ""), "");
      assert.ok(editorSource.includes(String.raw`{"\\(OOC:.*?\\)"}`));
      assert.ok(!editorSource.includes(String.raw`{"\\\\(OOC:.*?\\\\)"}`));
    },
  },
  {
    name: "regex schema rejects invalid flags and impossible depth ranges",
    run() {
      const base = {
        name: "Fixture",
        findRegex: "foo",
        placement: ["ai_output"],
      };

      assert.equal(createRegexScriptSchema.safeParse({ ...base, flags: "gi" }).success, true);
      assert.equal(createRegexScriptSchema.safeParse({ ...base, applyMode: "both" }).success, true);
      assert.equal(createRegexScriptSchema.safeParse({ ...base, flags: "gg" }).success, false);
      assert.equal(createRegexScriptSchema.safeParse({ ...base, minDepth: 5, maxDepth: 2 }).success, false);
    },
  },
  {
    name: "a pattern the safety check turns down may be saved, and a syntax error may not",
    run() {
      const base = { name: "Fixture", placement: ["ai_output"] };
      assert.equal(isPatternSafe(REFUSED_PATTERN), false);
      assert.equal(createRegexScriptSchema.safeParse({ ...base, findRegex: REFUSED_PATTERN }).success, true);
      assert.equal(updateRegexScriptSchema.safeParse({ findRegex: REFUSED_PATTERN, flags: "g" }).success, true);
      assert.equal(createRegexScriptSchema.safeParse({ ...base, findRegex: "(unclosed" }).success, false);
      // An update may leave the flags out. What is wrong with every flag is still turned down.
      assert.equal(updateRegexScriptSchema.safeParse({ findRegex: "(unclosed" }).success, false);
      assert.equal(updateRegexScriptSchema.safeParse({ findRegex: "[a--b]" }).success, true);
    },
  },
  {
    name: "a replacement built from found matches is the one text.replace makes",
    run() {
      const status = [
        "The rain stops. <status><name>Mira</name><mood>calm, a little $tired</mood></status>",
        "<status>",
        "<name>Juno</name>",
        "<mood></mood>",
        "</status> She nods.",
      ].join("\n");
      const panel = `<div class="panel" style="display:grid;gap:8px"><b>$1</b><i title="$2">$<mood></i>${"<hr>".repeat(200)}</div>`;
      const field = (name: string) => String.raw`\s*<${name}>(?<${name}>(?:(?!<\/${name}>)[\s\S])*)<\/${name}>`;
      const sets: [RegExp, string, string][] = [
        [new RegExp(`<status>(?:${field("name")}${field("mood")})\\s*</status>`, "g"), status, panel],
        [/<(\w+)>([\s\S]*?)<\/\1>/g, status, "[$1|$2]"],
        [/\s+/g, status, " "],
        [/a/y, "aaba", "-"],
        [/a/gy, "aaba", "-"],
        [/a/, "baab", "<$&>"],
        [/x*/g, "axb\u{1f339}", "-"],
        [/x*/gu, "axb\u{1f339}", "-"],
        [/$/gm, "one\ntwo\n", "."],
        [/(?<=\()[^)]*(?=\))/g, "a (b) c (d)", "$`|$'|$&"],
        [/(a)|(b)/g, "abc", "[$1$2]"],
        [/(?<first>\w)(?<rest>\w*)/g, "some words", "$<rest>$<first>$<none>ay"],
        [/(.)(.)(.)(.)(.)(.)(.)(.)(.)(.)(.)/, "abcdefghijkl", "$11$10$1$12$$1"],
        [/never/g, status, "x"],
        [/^/, "", "only"],
      ];
      for (const [pattern, text, replacement] of sets) {
        // A sticky pattern remembers where it was, so each use gets a copy. The worker's matches are copied too.
        const found = structuredClone(findRegexMatches(text, new RegExp(pattern)));
        const expected = text.replace(new RegExp(pattern), replacement);
        assert.equal(applyRegexReplacement(text, found, replacement), expected, `${pattern} from matches`);
        assert.equal(applyRegexReplacement(text, pattern, replacement), expected, `${pattern} from the pattern`);
      }

      // What text.replace has no word for: case commands, trim strings, {{match}} and other macros.
      const found = structuredClone(findRegexMatches("mira (sighs) and JUNO (waves)", /(\w+) \((\w+)\)/g));
      const replaced = applyRegexScriptReplacement(
        "mira (sighs) and JUNO (waves)",
        found,
        String.raw`\u$1 \U$2\E {{char}} {{match}}`,
        {
          trimStrings: ["(", ")"],
          trimScope: "match",
          resolve: (value) => value.replace("{{char}}", "$1"),
        },
      );
      assert.equal(replaced, "Mira SIGHS $1 mira sighs and JUNO WAVES $1 JUNO waves");
    },
  },
  {
    name: "group regexes preserve attachments when they remove all message text",
    run() {
      const images = ["data:image/png;base64,fixture"];
      const files = [{ type: "application/pdf", data: "fixture", filename: "note.pdf" }];
      const scoped = scopeIndividualGroupMessagesForTarget(
        [
          { role: "user", content: "*thought*", contextKind: "history", images },
          { role: "user", content: "*thought*", contextKind: "history", files },
          { role: "user", content: "*thought*", contextKind: "history" },
        ],
        "maukie",
        [{ id: "maukie", name: "Maukie" }],
        (history) =>
          history.forEach((message) => {
            message.content = "";
          }),
      );
      assert.equal(scoped.length, 2);
      assert.deepEqual(scoped[0]?.images, images);
      assert.deepEqual(scoped[1]?.files, files);
    },
  },
  {
    name: "SillyTavern trim strings touch only the matched text, and nothing when the pattern misses",
    run() {
      const stripOoc = {
        enabled: "true",
        findRegex: "\\(OOC:[^)]*\\)",
        replaceString: "",
        trimStrings: '[" "]',
        trimScope: "match",
        flags: "g",
        placement: '["ai_output"]',
        applyMode: "prompt",
      };
      assert.equal(
        applyRegexScriptsToPromptText("Hello there (OOC: hi) friend", [stripOoc], "ai_output", 0),
        "Hello there  friend",
      );
      assert.equal(applyRegexScriptsToPromptText("No match here", [stripOoc], "ai_output", 0), "No match here");
      // The same script with Marinara's rule trims the whole result, matched or not, as it always has.
      const wholeResult = { ...stripOoc, trimScope: "result" };
      assert.equal(applyRegexScriptsToPromptText("No match here", [wholeResult], "ai_output", 0), "Nomatchhere");
      assert.equal(applyRegexScriptsToPromptText("Hello (OOC: hi) you", [wholeResult], "ai_output", 0), "Helloyou");
      // Left out = Marinara's rule.
      assert.equal(
        applyRegexScriptReplacement("a *b* c *d*", /\*b\*/g, "<i>$&</i>", { trimStrings: ["*"] }),
        "a <i>b</i> c d",
      );
      assert.equal(
        applyRegexScriptReplacement("a *b* c *d*", /\*b\*/g, "<i>{{match}}</i>", {
          trimStrings: ["*"],
          trimScope: "match",
        }),
        "a <i>b</i> c *d*",
      );
      // Literal text typed in Replace With is never trimmed.
      assert.equal(
        applyRegexScriptReplacement("x *b*", /\*b\*/g, "*[$0]*", { trimStrings: ["*"], trimScope: "match" }),
        "x *[b]*",
      );
    },
  },
  {
    name: "$0 and {{match}} put back the whole match, like SillyTavern",
    run() {
      assert.equal(
        applyRegexReplacement("say (OOC: hi) ok", /\(OOC:(.*?)\)/g, "[{{match}}|$0|$1]"),
        "say [(OOC: hi)|(OOC: hi)| hi] ok",
      );
      assert.equal(applyRegexReplacement("ab", /b/g, "[{{MATCH}}]"), "a[b]");
      // A digit after {{match}} stays a digit, not part of a capture number.
      assert.equal(applyRegexReplacement("ab", /a(b)/g, "{{match}}1"), "ab1");
      assert.equal(applyRegexReplacement("ab", /(b)/g, "$$0"), "a$0");
    },
  },
  {
    name: "a regex export imports back as the same script, and a file with nothing that runs here is turned down",
    run() {
      const row = {
        id: "regex-1",
        name: "Strip OOC",
        enabled: "false",
        findRegex: String.raw`\(OOC:[^)]*\)`,
        replaceString: "",
        trimStrings: '[" "]',
        trimScope: "match",
        placement: '["ai_output","user_input"]',
        flags: "g",
        promptOnly: "true",
        applyMode: "prompt",
        targetCharacterIds: '["char-1"]',
        targetPromptPresetIds: '["preset-1"]',
        order: 2,
        minDepth: 1,
        maxDepth: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      };
      const reimport = (file: unknown) =>
        getRegexImportEntries(JSON.parse(JSON.stringify(file))).map((entry) => normalizeRegexImportEntry(entry, 10));
      const imported = {
        name: "Strip OOC",
        enabled: false,
        findRegex: row.findRegex,
        replaceString: "",
        trimStrings: [" "],
        trimScope: "match",
        placement: ["ai_output", "user_input"],
        flags: "g",
        promptOnly: true,
        applyMode: "prompt",
        targetCharacterIds: ["char-1"],
        targetPromptPresetIds: ["preset-1"],
        order: 12,
        minDepth: 1,
        maxDepth: null,
      };
      assert.deepEqual(reimport(createRegexScriptExport([row])), [imported]);
      // A character's export leaves its character out: the import scopes the scripts to the character it lands on.
      const characterExport = createRegexScriptExport([row], { withCharacterIds: false });
      assert.equal("targetCharacterIds" in characterExport.regexScripts[0]!, false);
      assert.deepEqual(reimport(characterExport), [{ ...imported, targetCharacterIds: [] }]);

      // A SillyTavern file whose scripts run only on World Info, or have no pattern, imports nothing.
      const sillyTavernFile = [
        { scriptName: "Lore only", findRegex: "/x/g", replaceString: "", placement: [5] },
        { scriptName: "No pattern", findRegex: "", replaceString: "", placement: [2] },
      ];
      assert.deepEqual(reimport(sillyTavernFile), [null, null]);
      assert.deepEqual(sillyTavernFile.map(regexImportSkipReason), [
        translate("ui.regex.importSkippedPlacement"),
        null,
      ]);
      assert.deepEqual(getRegexImportEntries({ kind: "marinara.regex-scripts", regexScripts: [] }), []);
    },
  },
  {
    name: "a placement that does not exist here is only worth a word once its script is in",
    run() {
      const entry = (scriptName: string, placement: number[]) => ({ scriptName, findRegex: "/x/g", placement });
      const entries = [entry("Both", [2, 5]), entry("Lore only", [5]), entry("Refused", [1, 5]), entry("Plain", [2])];
      const sent = entries.map((each, index) => normalizeRegexImportEntry(each, index));
      const refused = { details: [{ path: "name", message: "Too long" }] };
      assert.deepEqual(summarizeRegexImport(entries, sent, [{ id: "a" }, refused, { id: "b" }]), {
        imported: 2,
        failed: [
          translate("ui.regex.importEntryRejected", {
            number: 2,
            reason: translate("ui.regex.importSkippedPlacement"),
          }),
          translate("ui.characters.characterregexsection.importEntryFailed", {
            number: 3,
            name: "Refused",
            reason: "name: Too long",
          }),
        ],
        warnings: [
          translate("ui.panels.presetspanel.ignoredUnsupportedRegexPlacements", { count: 1, value1: 1, value2: "5" }),
        ],
      });
    },
  },
  {
    name: "a chat's messages come out as they do one at a time, whatever the script",
    run() {
      const texts = [
        "Rose waves. rose petals fall.",
        "The door (locked) creaks. **Mira** sighs",
        `${SLOW_TEXT} and Rose`,
        "\u{1f339} ROSE \u{1f339} \ud83c alone",
        "",
        "Mira: a cat, a bat",
        "“Rose” — Роза, 薔薇 薔薇",
        "Rose",
      ];
      const messages = texts.map((content, index) => ({
        id: `m${index}`,
        role: index % 2 === 0 ? "user" : "assistant",
        content,
      }));
      // {{seed}} shows what a {{random}} rolls from: the message's id and its text before any script.
      const resolve = (value: string, seed?: string) =>
        value.replace(/\{\{char\}\}/g, "Mira").replace(/\{\{seed\}\}/g, () => String(seed).slice(0, 6));
      const scripts = [
        promptScript("rose", "[$0]", { flags: "gi" }),
        promptScript("\\[?Rose", "R", { flags: "y" }),
        promptScript("{{char}}", "<$0 {{seed}}>"),
        promptScript("(\\p{L}+)\\)", "$1", { flags: "u", trimStrings: '["ock"]', trimScope: "match" }),
        promptScript("petals", "", { trimStrings: '["fall."]', trimScope: "result", maxDepth: 7 }),
        promptScript("\\*\\*", "", { placement: '["ai_output"]', minDepth: 2 }),
        promptScript("\\*\\*", "never", { placement: '["user_input"]' }),
        promptScript(SLOW_PATTERN, "slow"),
        promptScript(".", "#", { flags: "gu", maxDepth: 4, minDepth: 4 }),
        promptScript("(a|a)+$", "slow here too"),
        promptScript("(s+)+$", "$0!"),
        promptScript("(", "invalid"),
        promptScript("a", "off", { enabled: "false" }),
        promptScript("$", " {{seed}}", { flags: "", maxDepth: 1 }),
        promptScript("a (cat|bat)", "{{match}}s", { flags: "" }),
      ];
      const options = { resolveMacros: resolve, randomSeed: "chat" };
      const alone = messages.map(({ id, role, content }, index) =>
        applyRegexScriptsToPromptText(
          content,
          scripts,
          role === "user" ? "user_input" : "ai_output",
          messages.length - 1 - index,
          { ...options, randomSeed: `${id}:${content}` },
        ),
      );
      for (const macros of [true, false]) {
        const whole = messages.map((message) => ({ ...message }));
        applyRegexScriptsToPromptMessages(whole, scripts, macros ? options : {});
        const expected = macros
          ? alone
          : messages.map(({ role, content }, index) =>
              applyRegexScriptsToPromptText(
                content,
                scripts,
                role === "user" ? "user_input" : "ai_output",
                messages.length - 1 - index,
              ),
            );
        assert.deepEqual(
          whole.map((message) => message.content),
          expected,
        );
      }
      assert.deepEqual(alone, [
        "R] waves. [rose]  ",
        "The door (led creaks. <Mira m1:The> sighs!",
        `${SLOW_TEXT} and [Rose]`,
        "##################",
        "",
        "<Mira m5:Mir>: a cats, a slowat",
        "“[Rose]” — Роза, 薔薇 薔薇 m6:“Ro",
        "R] m7:Ros",
      ]);
    },
  },
  {
    name: "a chat variable one script writes and another reads is passed on message by message",
    run() {
      // The macro that counts up is in the script, or in a name the script puts in.
      for (const [char, counter] of [
        ["Mira", "{{incvar::n}}"],
        ["{{incvar::n}}", "{{char}}"],
      ] as const) {
        const context = { user: "User", char, characters: [char], variables: {} };
        const messages = ["tick, show. b", "tick, show. b"].map((content, index) => ({
          id: `m${index}`,
          role: "user",
          content,
        }));
        applyRegexScriptsToPromptMessages(
          messages,
          [
            promptScript("b", "before"),
            promptScript("tick", counter),
            promptScript("\\.", "!"),
            promptScript("show", "{{getvar::n}}"),
            promptScript("before", "after"),
          ],
          { resolveMacros: (value, randomSeed) => resolveMacros(value, context, { trimResult: false, randomSeed }) },
        );
        assert.deepEqual(
          messages.map((message) => message.content),
          ["1, 1! after", "2, 2! after"],
          counter,
        );
      }
    },
  },
  {
    name: "one guarded call proves a script safe for the whole chat, and a slow message costs only itself",
    run() {
      const chat = (slowAt: number[]) =>
        Array.from({ length: 300 }, (_, index) => ({
          id: `m${index}`,
          role: index % 2 === 0 ? "user" : "assistant",
          content: slowAt.includes(index) ? SLOW_TEXT : `ab ${index}`,
        }));
      const run = (messages: ReturnType<typeof chat>, scripts = [promptScript(SLOW_PATTERN, "x")]) => {
        const calls = countGuardCalls(() => applyRegexScriptsToPromptMessages(messages, scripts));
        for (const [index, message] of messages.entries()) {
          assert.equal(message.content, message.content.startsWith("a") ? SLOW_TEXT : `x ${index}`);
        }
        return calls;
      };
      // One call each. A busy computer can take the time from one, which then costs a few more.
      const plain = chat([]);
      const twoScripts = [promptScript("ab", "ab"), promptScript(SLOW_PATTERN, "x")];
      const calls = run(plain, twoScripts);
      assert.ok(calls <= 10, `${calls} guarded calls for two scripts over 300 messages`);

      const withSlow = chat([150]);
      const slowCalls = run(withSlow);
      assert.equal(withSlow[150]!.content, SLOW_TEXT, "the slow message is left as it was");
      assert.equal(withSlow.filter((message) => message.content.startsWith("x ")).length, 299, "every other one ran");
      assert.ok(slowCalls <= 10, `${slowCalls} guarded calls with one slow message`);
    },
  },
  {
    name: "a script that is slow on every message costs two guarded calls more than one a message",
    run() {
      const messages = Array.from({ length: 6 }, (_, index) => ({ id: `m${index}`, role: "user", content: SLOW_TEXT }));
      const calls = countGuardCalls(() =>
        applyRegexScriptsToPromptMessages(messages, [promptScript(SLOW_PATTERN, "x")]),
      );
      assert.ok(messages.every((message) => message.content === SLOW_TEXT));
      assert.ok(calls <= messages.length + 2, `${calls} guarded calls for ${messages.length} slow messages`);
    },
  },
  {
    name: "a pattern the safety check turns down runs, and is left out after three slow messages, newest first",
    run() {
      const warnings: unknown[][] = [];
      const priorWarn = logger.warn;
      logger.warn = ((...args: unknown[]) => warnings.push(args)) as typeof logger.warn;
      const run = (contents: string[], scripts: ReturnType<typeof promptScript>[]) => {
        const messages = contents.map((content, index) => ({ id: `m${index}`, role: "user", content }));
        warnings.length = 0;
        const calls = countGuardCalls(() =>
          applyRegexScriptsToPromptMessages(messages, scripts, {
            resolveMacros: (value) => value.replace("{{char}}", "b"),
          }),
        );
        return { texts: messages.map((message) => message.content), calls };
      };
      try {
        const quick = run(Array<string>(200).fill("a cab"), [promptScript(REFUSED_PATTERN, "x")]);
        assert.deepEqual(new Set(quick.texts), new Set(["a cx"]), "a quick one runs on every message");
        assert.ok(quick.calls <= 10, `${quick.calls} guarded calls for 200 messages`);
        assert.equal(warnings.length, 0);

        // Two slow messages cost only themselves. A third one ends it for the messages before it.
        const two = ["ab", SLOW_TEXT, "ab", SLOW_TEXT, "ab"];
        assert.deepEqual(run(two, [promptScript(REFUSED_PATTERN, "x")]).texts, ["x", SLOW_TEXT, "x", SLOW_TEXT, "x"]);
        const three = run(["ab", ...Array<string>(50).fill(SLOW_TEXT), "ab"], [promptScript(REFUSED_PATTERN, "x")]);
        assert.deepEqual(three.texts, ["ab", ...Array<string>(50).fill(SLOW_TEXT), "x"]);
        assert.ok(three.calls <= 6, `${three.calls} guarded calls for 50 slow messages`);
        assert.equal(warnings.length, 1, "one warning for the pattern");

        // With a macro in the pattern the messages go oldest first. The newest ones still get it.
        const macro = run(
          ["ab", ...Array<string>(50).fill(SLOW_TEXT), "ab", "ab"],
          [promptScript("(a+)+{{char}}", "x")],
        );
        assert.deepEqual(macro.texts, ["x", ...Array<string>(50).fill(SLOW_TEXT), "x", "x"]);
        assert.ok(macro.calls <= 6, `${macro.calls} guarded calls for 50 slow messages and a macro`);
        // So do the newest ones a depth range lets it reach.
        const deep = [SLOW_TEXT, "ab", "ab", "new", "newer", "newest"];
        const ranged = run(deep, [promptScript("(a+)+{{char}}", "x", { minDepth: 3 })]);
        assert.deepEqual(ranged.texts, [SLOW_TEXT, "x", "x", "new", "newer", "newest"]);
      } finally {
        logger.warn = priorWarn;
      }
    },
  },
];

await runNamedCases(cases);
