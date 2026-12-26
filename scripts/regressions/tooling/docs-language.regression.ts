// ──────────────────────────────────────────────
// Regression: Documentation language packs (DATA_DIR/doc-packs overlays)
//
// Pins the invariants the Documentation Language feature depends on:
//  - the overlay resolver serves an installed pack's file when present, falls
//    back to English per-file, and contains each candidate against ITS OWN
//    root (pack dir vs docs/) while refusing path traversal in both, and no
//    language code gets a pack folder outside doc-packs,
//  - pack manifests are validated with archive-grade path safety (zip-slip
//    equivalents, Windows drive/ADS colons, case-folded duplicates, size caps),
//  - installed-pack consistency and hash verification detect truncation,
//  - build-manifest.mjs output is deterministic and passes manifest validation,
//  - validate-pack.mjs reports a #fragment that no translated heading or anchor carries,
//  - doc content is never rendered through dangerouslySetInnerHTML (downloaded
//    packs are less-trusted than in-repo English).
// ──────────────────────────────────────────────
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// DATA_DIR must point at the fixture BEFORE runtime-config snapshots the env,
// so every module under test is imported dynamically after this line.
const fixtureRoot = mkdtempSync(join(tmpdir(), "marinara-docs-pack-regression-"));
process.env.DATA_DIR = fixtureRoot;

const { normalizeDocsLanguage, DEFAULT_DOCS_LANGUAGE, DOCS_LANGUAGE_LABELS, docsLanguageDirection } =
  await import("../../../packages/shared/src/constants/docs-languages.ts");
const {
  docPhraseStart,
  docSearchNeedles,
  docSortKey,
  holdsPhrase,
  isDeveloperOnlyDoc,
  phraseText,
  plainDocLine,
  rankDocSearchResults,
  supportedDocLanguages,
} = await import("../../../packages/server/src/routes/docs.routes.ts");
const {
  checkDocsPackConsistency,
  docsPackManifestsMatch,
  validateDocsPackManifest,
  validateDocsPackPath,
  verifyDocsPackHashes,
} = await import("../../../packages/server/src/services/docs/docs-pack.service.ts");
const { docsPackRoot, resolvePhysical } = await import("../../../packages/server/src/platform/docs-files.ts");

const repoRoot = join(fileURLToPath(import.meta.url), "..", "..", "..", "..");

function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

try {
  // ── Shared normalizer contract ──
  assert.equal(normalizeDocsLanguage("es"), "es");
  assert.equal(normalizeDocsLanguage(" ES "), "es");
  assert.equal(normalizeDocsLanguage("pt-BR"), "pt-br");
  assert.equal(normalizeDocsLanguage("../es"), null);
  assert.equal(normalizeDocsLanguage("es/.."), null);
  assert.equal(normalizeDocsLanguage(""), null);
  assert.equal(normalizeDocsLanguage(42), null);
  assert.equal(DEFAULT_DOCS_LANGUAGE, "en");

  // ── Supported language list is static and English-first ──
  const supported = supportedDocLanguages();
  assert.equal(supported[0], "en");
  assert.ok(supported.includes("es"), "the shared label map must offer Spanish");
  assert.ok(supported.includes("de"), "the shared label map must offer German");
  assert.ok(supported.includes("fr"), "the shared label map must offer French");
  assert.ok(supported.includes("pt-br"), "the shared label map must offer Brazilian Portuguese");
  assert.ok(supported.includes("pl"), "the shared label map must offer Polish");
  assert.ok(supported.includes("ru"), "the shared label map must offer Russian");
  assert.ok(supported.includes("ja"), "the shared label map must offer Japanese");
  assert.ok(supported.includes("ko"), "the shared label map must offer Korean");
  assert.ok(supported.includes("zh-hans"), "the shared label map must offer Simplified Chinese");
  assert.ok(supported.includes("hi"), "the shared label map must offer Hindi");
  assert.deepEqual([...supported].sort(), Object.keys(DOCS_LANGUAGE_LABELS).sort());

  // ── Direction metadata: LTR unless a language declares otherwise ──
  assert.equal(docsLanguageDirection("en"), "ltr");
  assert.equal(docsLanguageDirection("hi"), "ltr", "non-Latin scripts are not automatically RTL");
  assert.equal(docsLanguageDirection("xx"), "ltr", "unknown codes must fall back to LTR");
  assert.equal(docsLanguageDirection(null), "ltr");
  assert.equal(docsLanguageDirection(undefined), "ltr");
  DOCS_LANGUAGE_LABELS["zz-test"] = { label: "Test", englishLabel: "Test", direction: "rtl" };
  try {
    assert.equal(docsLanguageDirection("zz-test"), "rtl", "a declared rtl language must resolve rtl");
  } finally {
    delete DOCS_LANGUAGE_LABELS["zz-test"];
  }

  // ── Build a valid installed fixture pack under DATA_DIR/doc-packs/es ──
  const packDir = docsPackRoot("es");
  const faqContent = "# Preguntas frecuentes\n\nContenido de prueba.\n";
  const welcomeContent = "# Bienvenida\n\nHola.\n";
  mkdirSync(join(packDir, "home"), { recursive: true });
  writeFileSync(join(packDir, "FAQ.md"), faqContent);
  writeFileSync(join(packDir, "home", "welcome.md"), welcomeContent);
  const fixtureManifest = {
    language: "es",
    files: [
      { path: "FAQ.md", sha256: sha256(faqContent), bytes: Buffer.byteLength(faqContent) },
      { path: "home/welcome.md", sha256: sha256(welcomeContent), bytes: Buffer.byteLength(welcomeContent) },
    ],
  };
  writeFileSync(join(packDir, "manifest.json"), JSON.stringify(fixtureManifest, null, 2));

  // ── Overlay resolution: pack hit, English fallback, per-root containment ──
  const translated = resolvePhysical("es", ["FAQ.md"]);
  assert.equal(translated.language, "es", "FAQ.md must resolve to the installed pack");
  assert.ok(translated.file.split(sep).join("/").endsWith("doc-packs/es/FAQ.md"));
  assert.equal(relative(packDir, translated.root), "", "overlay containment root must be the pack dir");

  const fallback = resolvePhysical("es", ["development", "frontend.md"]);
  assert.equal(fallback.language, "en", "docs missing from the pack must fall back to English per-file");
  assert.ok(fallback.file.split(sep).join("/").endsWith("docs/development/frontend.md"));

  const english = resolvePhysical("en", ["FAQ.md"]);
  assert.equal(english.language, "en");
  assert.ok(english.file.split(sep).join("/").endsWith("docs/FAQ.md"));

  // Traversal attempts must throw for both the pack root and the docs root.
  assert.throws(() => resolvePhysical("es", ["..", "other-pack", "FAQ.md"]));
  assert.throws(() => resolvePhysical("en", ["..", "package.json"]));
  assert.throws(() => resolvePhysical("es", ["..", "..", "storage", "tables", "app_settings.json"]));
  // A language code that would leave doc-packs gets no pack folder.
  assert.throws(() => docsPackRoot(".."), /escapes the allowed directory/);
  assert.throws(() => docsPackRoot(join("..", "storage")), /escapes the allowed directory/);

  // A supported-but-uninstalled language serves English without throwing.
  const uninstalled = resolvePhysical("pt-br" in DOCS_LANGUAGE_LABELS ? "pt-br" : "es", ["FAQ.md"]);
  assert.ok(uninstalled.language === "en" || uninstalled.language === "es");

  // ── Manifest validation: archive-grade path safety ──
  const goodFile = { path: "FAQ.md", sha256: sha256("x"), bytes: 1 };
  assert.equal(validateDocsPackManifest({ language: "es", files: [goodFile] }, "es").files.length, 1);
  const badPaths = [
    "../escape.md",
    "/absolute.md",
    "a\\b.md",
    "c:evil.md",
    "dir/../up.md",
    "./dot.md",
    "no-extension",
    "script.txt",
    "a/b/c/d/e/f/g.md",
    "nul\0byte.md",
  ];
  for (const path of badPaths) {
    assert.throws(() => validateDocsPackPath(path), `path must be rejected: ${JSON.stringify(path)}`);
  }
  // Case-folded duplicates would overwrite each other on Windows/macOS.
  assert.throws(() =>
    validateDocsPackManifest(
      { language: "es", files: [goodFile, { path: "faq.md", sha256: sha256("y"), bytes: 1 }] },
      "es",
    ),
  );
  assert.throws(() => validateDocsPackManifest({ language: "fr", files: [goodFile] }, "es"));
  assert.throws(() =>
    validateDocsPackManifest({ language: "es", files: [{ path: "FAQ.md", sha256: "nothex", bytes: 1 }] }, "es"),
  );
  assert.throws(() =>
    validateDocsPackManifest(
      { language: "es", files: [{ path: "FAQ.md", sha256: sha256("x"), bytes: 100 * 1024 * 1024 }] },
      "es",
    ),
  );

  // ── Manifest comparison drives the after-update refresh decision ──
  const manifestA = { language: "es", files: [{ path: "FAQ.md", sha256: sha256("a"), bytes: 1 }] };
  assert.equal(docsPackManifestsMatch(manifestA, { ...manifestA }), true);
  assert.equal(
    docsPackManifestsMatch(manifestA, { language: "es", files: [{ path: "FAQ.md", sha256: sha256("b"), bytes: 1 }] }),
    false,
    "a changed hash must trigger a refresh",
  );
  assert.equal(
    docsPackManifestsMatch(manifestA, {
      language: "es",
      files: [...manifestA.files, { path: "new.md", sha256: sha256("c"), bytes: 1 }],
    }),
    false,
    "an added file must trigger a refresh",
  );

  // ── Consistency + hash verification detect truncation ──
  assert.deepEqual(await checkDocsPackConsistency("es"), { installed: true, complete: true });
  assert.equal(await verifyDocsPackHashes("es"), true);
  writeFileSync(join(packDir, "FAQ.md"), "# Truncated\n");
  assert.equal((await checkDocsPackConsistency("es")).complete, false, "size drift must be caught cheaply");
  assert.equal(await verifyDocsPackHashes("es"), false, "hash drift must be caught by full verification");
  writeFileSync(join(packDir, "FAQ.md"), faqContent);

  // ── build-manifest.mjs is deterministic and its output validates ──
  const buildFixture = join(fixtureRoot, "build-fixture", "es");
  mkdirSync(join(buildFixture, "home"), { recursive: true });
  writeFileSync(join(buildFixture, "FAQ.md"), faqContent);
  writeFileSync(join(buildFixture, "home", "welcome.md"), welcomeContent);
  const builder = join(repoRoot, "scripts", "docs-i18n", "build-manifest.mjs");
  execFileSync(process.execPath, [builder, buildFixture, "--source-commit", "deadbeef"], { stdio: "pipe" });
  const first = readFileSync(join(buildFixture, "manifest.json"), "utf8");
  execFileSync(process.execPath, [builder, buildFixture, "--source-commit", "deadbeef"], { stdio: "pipe" });
  const second = readFileSync(join(buildFixture, "manifest.json"), "utf8");
  assert.equal(first, second, "build-manifest.mjs must be deterministic");
  const built = validateDocsPackManifest(JSON.parse(first), "es");
  assert.equal(built.files.length, 2);
  assert.deepEqual(
    built.files.map((file) => file.path),
    ["FAQ.md", "home/welcome.md"],
    "manifest file list must be sorted",
  );

  // ── validate-pack.mjs finds a link whose #fragment lands nowhere in the translated guide ──
  const linkFixture = join(fixtureRoot, "link-fixture");
  const linkPack = join(linkFixture, "es");
  const linkText = "](home/welcome.md#first-steps)";
  mkdirSync(join(linkFixture, "docs", "home"), { recursive: true });
  mkdirSync(join(linkPack, "home"), { recursive: true });
  writeFileSync(join(linkFixture, "docs", "FAQ.md"), `# FAQ\n\n[First steps${linkText}\n`);
  writeFileSync(join(linkFixture, "docs", "home", "welcome.md"), "# Welcome\n\n## First steps\n");
  writeFileSync(join(linkPack, "FAQ.md"), `# Preguntas\n\n[Primeros pasos${linkText}\n`);
  const validateWelcome = (content: string) => {
    writeFileSync(join(linkPack, "home", "welcome.md"), content);
    execFileSync(process.execPath, [builder, linkPack, "--source-commit", "deadbeef"], { stdio: "pipe" });
    const validator = join(repoRoot, "scripts", "docs-i18n", "validate-pack.mjs");
    return spawnSync(process.execPath, [validator, linkPack], { cwd: linkFixture, encoding: "utf8" });
  };
  const unanchored = validateWelcome("# Bienvenida\n\n## Primeros pasos\n");
  assert.equal(unanchored.status, 1, "a translated heading does not carry the English fragment");
  assert.match(unanchored.stderr, /ANCHOR: FAQ\.md links to home\/welcome\.md#first-steps/);
  const anchored = validateWelcome('# Bienvenida\n\n<a id="first-steps"></a>\n\n## Primeros pasos\n');
  assert.equal(anchored.status, 0, `an <a id> above the heading satisfies the check: ${anchored.stderr}`);

  // ── Downloaded markdown must never reach dangerouslySetInnerHTML ──
  const viewerSource = readFileSync(
    join(repoRoot, "packages", "client", "src", "components", "modals", "DocsViewerModal.tsx"),
    "utf8",
  );
  assert.ok(
    !viewerSource.includes("dangerouslySetInnerHTML"),
    "DocsViewerModal must keep using the React-node markdown renderer — downloaded packs are less-trusted than in-repo docs",
  );

  // ── RTL wiring pins ──
  assert.ok(
    viewerSource.includes("docsLanguageDirection(doc.language)"),
    "the reader pane's direction must key off the SERVED doc's language (doc.language, never index.language) — an English fallback doc inside an RTL pack must stay LTR",
  );
  const markdownSource = readFileSync(join(repoRoot, "packages", "client", "src", "lib", "markdown.tsx"), "utf8");
  // JSX path only: the HTML path is re-sanitized by sanitizeChatHtml, whose
  // attribute allowlist strips `dir`, so its LTR forcing lives in CSS instead.
  for (const marker of [
    'className="mari-md-inline-code" dir="ltr"', // JSX inline code
    'className="mari-md-codeblock" dir="ltr"', // JSX fence
  ]) {
    assert.ok(
      markdownSource.includes(marker),
      `code must render dir="ltr" (missing: ${marker}) — inside an RTL container the bidi algorithm reorders flags/braces (\`--flag value\` -> \`flag value--\`)`,
    );
  }
  const globalsCss = readFileSync(join(repoRoot, "packages", "client", "src", "styles", "globals.css"), "utf8");
  for (const cssRule of [".mari-md-inline-code", ".mari-md-codeblock"]) {
    const ruleStart = globalsCss.indexOf(`.mari-message-content ${cssRule} {`);
    assert.ok(ruleStart >= 0, `globals.css must keep the ${cssRule} rule`);
    const ruleBody = globalsCss.slice(ruleStart, globalsCss.indexOf("}", ruleStart));
    assert.ok(
      ruleBody.includes("direction: ltr"),
      `${cssRule} must force direction: ltr in CSS — the chat HTML path strips dir attributes, so the stylesheet is the only protection there`,
    );
  }

  console.log(`docs-language regression passed: languages ${supported.join(", ")}; fixture pack at ${packDir}`);
} finally {
  rmSync(fixtureRoot, { recursive: true, force: true });
}

// A title that holds more of the query's words ranks above one that holds fewer, whatever the body
// match counts say.
{
  const doc = (title: string, path: string, matches: number) =>
    ({ title, path, matches, snippets: [], language: "en" }) as never;
  const ranked = rankDocSearchResults(
    [
      doc("Writing Game Mode Rulesets", "docs/rulesets.md", 9),
      doc("Lorebooks Overview", "docs/lorebooks.md", 2),
      doc("Lorebook Empty States", "docs/empty.md", 1),
    ],
    ["lorebook", "empty"],
  );
  assert.deepEqual(
    ranked.map((result) => result.title),
    ["Lorebook Empty States", "Lorebooks Overview", "Writing Game Mode Rulesets"],
    "the title with both query words leads, and a body-only match ranks last",
  );
}

// AU-18 / NB-14: developer, contributor, ruleset and theme author guides go below user guides for an everyday
// word, unless their own title is what was searched.
{
  const doc = (title: string, path: string, matches: number) =>
    ({ title, path, matches, snippets: [], language: "en" }) as never;
  const ranked = rankDocSearchResults(
    [
      doc("Architecture Map", "development/architecture-map.md", 30),
      doc("Writing Rulesets", "extending/writing-rulesets.md", 20),
      doc("Theme Author Guide", "appearance/theme-author-guide.md", 12),
      doc("Managing Your Chat List", "chats/managing-chats.md", 2),
      doc("Message Actions", "chats/messages.md", 4),
    ],
    ["delete", "chat"],
  );
  assert.deepEqual(
    ranked.map((result) => result.path),
    [
      "chats/managing-chats.md",
      "chats/messages.md",
      "development/architecture-map.md",
      "extending/writing-rulesets.md",
      "appearance/theme-author-guide.md",
    ],
    "user guides lead; author guides follow by hits",
  );
  const rulesets = rankDocSearchResults(
    [doc("Game Mode: Combat", "game/combat.md", 9), doc("Writing Rulesets", "extending/writing-rulesets.md", 3)],
    ["rulesets"],
  );
  assert.equal(rulesets[0]!.path, "extending/writing-rulesets.md", "an author guide named by the search still leads");
}

// NB-14: a snippet is the line as it reads.
assert.equal(
  plainDocLine("- See [Chat Branches](../chats/branches.md) and press <kbd>Ctrl</kbd>+<kbd>K</kbd>."),
  "See Chat Branches and press Ctrl+K.",
);
assert.equal(plainDocLine("| **Main** | Writes replies |"), "Main · Writes replies");

// V-45: code reads as written in a snippet; emphasis marks still go.
assert.equal(plainDocLine("Set `BASIC_AUTH_USER` and `__init__`."), "Set BASIC_AUTH_USER and __init__.");
assert.equal(plainDocLine("An *italic* and _other_ word."), "An italic and other word.");
assert.equal(plainDocLine("Press `<kbd>` here"), "Press <kbd> here");

// V-45: a question is searched on the words that carry its meaning, like Ctrl+K.
assert.deepEqual(docSearchNeedles("How do I add an API key?"), ["add", "api", "key"]);
assert.deepEqual(docSearchNeedles("who am I"), ["who", "am", "i"], "only filler: the words as typed");

// V-45: developer and contributor folders stay out of a user's search.
assert.equal(isDeveloperOnlyDoc("development/architecture-map.md"), true);
assert.equal(isDeveloperOnlyDoc("contrib/translating.md"), true);
assert.equal(isDeveloperOnlyDoc("connections/connecting-to-a-provider.md"), false);

// V-45: a heading or a phrase beats raw word counts ("api key" found Lorebook Entries for its many "keys").
{
  const doc = (title: string, path: string, matches: number, extra: object = {}) =>
    ({ title, path, matches, snippets: [], language: "en", ...extra }) as never;
  const ranked = rankDocSearchResults(
    [
      doc("Lorebook Entries", "lorebooks/entries.md", 60),
      doc("Lorebook Entries: Keys", "lorebooks/entries-keys.md", 44),
      doc("Connecting to a Provider", "connections/connecting-to-a-provider.md", 6, { heading: "phrase" }),
      doc("Providers Reference", "connections/providers-reference.md", 30, { phraseLines: 12 }),
    ],
    ["api", "key"],
  );
  assert.deepEqual(
    ranked.map((result) => result.path),
    [
      "connections/connecting-to-a-provider.md",
      "connections/providers-reference.md",
      "lorebooks/entries-keys.md",
      "lorebooks/entries.md",
    ],
    "the guide with the phrase in a heading leads; a page that only repeats the words comes last",
  );
}

// CA-15: Getting started leads the docs index, then the FAQ and install guides, then the folders.
{
  const order = [
    { dir: "connections", path: "connections/local-model.md" },
    { dir: "", path: "INSTALLATION.md" },
    { dir: "home", path: "home/welcome.md" },
    { dir: "", path: "FAQ.md" },
  ]
    .map((entry) => ({ entry, key: docSortKey(entry) }))
    .sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1])
    .map(({ entry }) => entry.path);
  assert.deepEqual(order, ["home/welcome.md", "FAQ.md", "INSTALLATION.md", "connections/local-model.md"]);
}

// A heading match is a tier of its own: no amount of text outranks it. The title's phrase is read as the query's.
{
  const doc = (title: string, path: string, matches: number, extra: object = {}) =>
    ({ title, path, matches, snippets: [], language: "en", ...extra }) as never;
  assert.deepEqual(
    rankDocSearchResults(
      [
        doc("Built-in Agents", "agents/built-in-agents.md", 40, { phraseLines: 20 }),
        doc("Presets", "prompts/presets.md", 3, { heading: "words" }),
      ],
      ["conversation", "game"],
    ).map((result) => result.path),
    ["prompts/presets.md", "agents/built-in-agents.md"],
  );
  assert.deepEqual(
    rankDocSearchResults(
      [
        doc("AI Provider Connecting Notes", "connections/notes.md", 9),
        doc("Connecting to an AI Provider", "connections/connecting-to-a-provider.md", 2),
      ],
      ["connecting", "ai", "provider"],
    ).map((result) => result.path),
    ["connections/connecting-to-a-provider.md", "connections/notes.md"],
    "the title holds the phrase once its filler is read as the query's",
  );
  const line = "Use your login. To **Log Out**, open the menu.";
  assert.equal(
    docPhraseStart(line, ["log", "out"], false),
    line.indexOf("Log Out"),
    "the snippet starts at the phrase",
  );
  // Words ending in marks the text's words lose are read the same way in the query.
  const call = "Then call foo() to start.";
  assert.equal(docPhraseStart(call, docSearchNeedles("call foo()"), false), call.indexOf("call foo()"));
  assert.deepEqual(
    rankDocSearchResults(
      [doc("The _id of each user", "reference/fields.md", 9), doc("User _id", "reference/user-id.md", 2)],
      docSearchNeedles("user _id"),
    ).map((result) => result.path),
    ["reference/user-id.md", "reference/fields.md"],
    "the title holding the phrase user _id ranks first",
  );
  // The phrase starts at a whole word: "log" inside "catalog" is passed over.
  const longLine = `catalog out ${"filler ".repeat(30)}Log Out to sign off.`;
  assert.equal(docPhraseStart(longLine, ["log", "out"], false), longLine.indexOf("Log Out"));
  // A word that is only marks leaves no phrase: the rest alone is not the query's phrase.
  assert.equal(holdsPhrase("foo bar", docSearchNeedles("foo ()"), false), false);
  assert.equal(holdsPhrase("***", docSearchNeedles("* *"), false), false);
  assert.equal(holdsPhrase("call foo() to start", docSearchNeedles("call foo()"), false), true);
  // A tag split by another leaves no fragment of either.
  assert.equal(phraseText("a <scr<script>ipt>alert(1)</script> b").includes("<"), false);
}

// A question is searched on the words that carry its meaning.
assert.deepEqual(docSearchNeedles("How do I add an API key?"), ["add", "api", "key"]);
assert.deepEqual(docSearchNeedles("who am I"), ["who", "am", "i"], "only filler: the words as typed");
assert.deepEqual(docSearchNeedles("What changed in 2.5.3?"), ["changed", "2.5.3"], "dots inside a word stay");
assert.deepEqual(docSearchNeedles("config.json"), ["config.json"]);
assert.deepEqual(docSearchNeedles("?"), ["?"], "punctuation alone is searched as typed");

// Developer and contributor folders stay out of a user's search.
assert.equal(isDeveloperOnlyDoc("development/architecture-map.md"), true);
assert.equal(isDeveloperOnlyDoc("contrib/translating.md"), true);
assert.equal(isDeveloperOnlyDoc("connections/connecting-to-a-provider.md"), false);

// A heading or a phrase beats raw word counts ("api key" found Lorebook Entries for its many "keys").
{
  const doc = (title: string, path: string, matches: number, extra: object = {}) =>
    ({ title, path, matches, snippets: [], language: "en", ...extra }) as never;
  const ranked = rankDocSearchResults(
    [
      doc("Lorebook Entries", "lorebooks/entries.md", 60),
      doc("Lorebook Entries: Keys", "lorebooks/entries-keys.md", 44),
      doc("Connecting to a Provider", "connections/connecting-to-a-provider.md", 6, { heading: "phrase" }),
      doc("Providers Reference", "connections/providers-reference.md", 30, { phraseLines: 12 }),
    ],
    ["api", "key"],
  );
  assert.deepEqual(
    ranked.map((result) => result.path),
    [
      "connections/connecting-to-a-provider.md",
      "connections/providers-reference.md",
      "lorebooks/entries-keys.md",
      "lorebooks/entries.md",
    ],
    "the guide with the phrase in a heading leads; a page that only repeats the words comes last",
  );
}
