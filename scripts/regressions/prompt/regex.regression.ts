import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyRegexReplacement,
  applyRegexScriptReplacement,
  createRegexScriptSchema,
  isPatternSafe,
} from "../../../packages/shared/src/index.js";
import {
  CLEAN_HTML_FIND_REGEX,
  CLEAN_HTML_ID,
  LEGACY_CLEAN_HTML_FIND_REGEX,
  shouldMigrateCleanHtmlPattern,
} from "../../../packages/server/src/db/seed-regex.js";
import {
  applyRegexScriptsToPromptText,
  applyRegexScriptsToSavedMessage,
} from "../../../packages/server/src/services/regex/regex-application.js";
import { scopeIndividualGroupMessagesForTarget } from "../../../packages/server/src/services/generation/prompt-message-scope.js";
import {
  createRegexScriptExport,
  getRegexImportEntries,
  normalizeRegexImportEntry,
  regexImportSkipReason,
} from "../../../packages/client/src/lib/regex-script-transfer.js";
import { translate } from "../../../packages/client/src/localization/i18n.js";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";
import "../fixtures/regression-agent-definitions.js";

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
];

await runNamedCases(cases);
