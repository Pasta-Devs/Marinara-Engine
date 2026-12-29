import { readdir, readFile } from "node:fs/promises";
import { basename, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LOCALES_DIR = join(ROOT, "packages", "client", "src", "localization", "locales");
const DEFAULT_LOCALE = "en";
const KEY_PATTERN = /^[a-z][a-zA-Z0-9]*(?:_[a-zA-Z0-9]+)*(?:\.[a-z][a-zA-Z0-9]*(?:_[a-zA-Z0-9]+)*)*$/u;

function canonicalizeLocale(value) {
  try {
    return Intl.getCanonicalLocales(value)[0] ?? null;
  } catch {
    return null;
  }
}

// Rich-text tags must be well-formed (balanced, properly nested) and use the
// same set of tags as English. Sibling order is intentionally not compared:
// i18next lets translations reorder <Trans> elements for grammar.
function extractTokens(value, context) {
  const interpolation = [...value.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/gu)].map((match) => match[1]).sort();
  const richTextTags = [];
  const openTags = [];
  for (const match of value.matchAll(/<(\/?)([A-Za-z][\w-]*|\d+)((?:\s[^>]*?)?(\/?))>/gu)) {
    const [, closingMark, name, , selfClosingMark] = match;
    if (selfClosingMark === "/") {
      richTextTags.push(`${name}/`);
      continue;
    }
    if (closingMark === "/") {
      if (openTags.pop() !== name) {
        throw new Error(`${context}: rich-text markup is not balanced`);
      }
      continue;
    }
    openTags.push(name);
    richTextTags.push(name);
  }
  if (openTags.length > 0) {
    throw new Error(`${context}: rich-text markup is not balanced`);
  }
  richTextTags.sort();
  return { interpolation, richTextTags };
}

async function readLocale(filename) {
  const code = basename(filename, extname(filename));
  const canonicalCode = canonicalizeLocale(code);
  if (!canonicalCode || canonicalCode !== code) {
    throw new Error(`${filename}: filename must be a canonical BCP-47 locale`);
  }

  let parsed;
  try {
    parsed = JSON.parse(await readFile(join(LOCALES_DIR, filename), "utf8"));
  } catch (error) {
    throw new Error(`${filename}: invalid JSON (${error instanceof Error ? error.message : String(error)})`);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${filename}: root value must be an object`);
  }

  const metadata = parsed._meta;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    throw new Error(`${filename}: missing _meta object`);
  }
  if (metadata.locale !== code) {
    throw new Error(`${filename}: _meta.locale must equal ${code}`);
  }
  if (metadata.direction !== "ltr" && metadata.direction !== "rtl") {
    throw new Error(`${filename}: _meta.direction must be ltr or rtl`);
  }

  const messages = Object.fromEntries(Object.entries(parsed).filter(([key]) => key !== "_meta"));
  const keys = Object.keys(messages);
  const sortedKeys = [...keys].sort((left, right) => left.localeCompare(right, "en"));
  if (keys.join("\u0000") !== sortedKeys.join("\u0000")) {
    throw new Error(`${filename}: translation keys must be sorted alphabetically`);
  }

  for (const [key, value] of Object.entries(messages)) {
    if (!KEY_PATTERN.test(key)) {
      throw new Error(`${filename}: ${key} is not a semantic localization key`);
    }
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`${filename}: ${key} must contain non-empty text`);
    }
  }

  return { code, filename, messages };
}

// The texts an expression can give as a key: both of `flag ? "a.b" : "c.d"`, and the start of a template with a value.
function possibleKeys(node) {
  if (ts.isConditionalExpression(node)) return [...possibleKeys(node.whenTrue), ...possibleKeys(node.whenFalse)];
  const isFallback =
    ts.isBinaryExpression(node) &&
    [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(node.operatorToken.kind);
  if (isFallback) return [...possibleKeys(node.left), ...possibleKeys(node.right)];
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return possibleKeys(node.expression);
  if (ts.isStringLiteralLike(node)) return [{ key: node.text }];
  if (ts.isTemplateExpression(node)) return [{ key: node.head.text, isStart: true }];
  return [];
}

// A key the client renders but English lacks shows up as the raw key text: a literal key, also as one of two choices, the
// start of a key that ends with a value, and a key that has only number forms used without a count. The desktop app's
// main process takes its text from the same catalog (desktop/language.mjs).
async function findMissingUsedKeys(keys) {
  const exact = new Set(keys);
  const withNumberForms = new Set(keys.map((key) => key.replace(/_(?:zero|one|two|few|many|other)$/u, "")));
  const clientSource = join(ROOT, "packages", "client", "src");
  const missing = [];
  for (const entry of [
    ...(await readdir(clientSource, { recursive: true, withFileTypes: true })),
    ...(await readdir(join(ROOT, "desktop"), { withFileTypes: true })),
  ]) {
    if (!entry.isFile() || !/\.(?:tsx?|mjs)$/u.test(entry.name)) continue;
    const file = join(entry.parentPath, entry.name);
    const visit = (node) => {
      ts.forEachChild(node, visit);
      if (!ts.isCallExpression(node) || !/^(?:t|localizeUi)$/u.test(node.expression.text) || !node.arguments[0]) return;
      const options = node.arguments[1];
      const withoutCount =
        !options ||
        (ts.isObjectLiteralExpression(options) &&
          options.properties.every((option) => option.name && option.name.text !== "count"));
      for (const { key, isStart } of possibleKeys(node.arguments[0])) {
        if (!/^[a-z]\w*\./u.test(key)) continue;
        const found = isStart
          ? keys.some((known) => known.startsWith(key))
          : exact.has(key) || (!withoutCount && withNumberForms.has(key));
        if (!found) missing.push(`${relative(ROOT, file)}: ${key}`);
      }
    };
    visit(ts.createSourceFile(file, await readFile(file, "utf8"), ts.ScriptTarget.Latest));
  }
  return missing;
}

// Every searchable settings control names its label and description in English, and the keys must resolve to
// that same text, so the search registry cannot drift from what the Settings panel shows.
async function findRegistryKeyProblems(messages) {
  const source = await readFile(join(ROOT, "packages", "client", "src", "lib", "settings-registry.ts"), "utf8");
  // The entries are in ALL_SETTINGS_CONTROLS and PHONE_APP_CONTROLS, above the exported, filtered list.
  const start = source.indexOf("const ALL_SETTINGS_CONTROLS");
  if (start < 0) return ["settings-registry.ts no longer has ALL_SETTINGS_CONTROLS, so no control was checked"];
  const controls = source.slice(start);
  // Prettier leaves a string single-quoted when it contains double quotes.
  const string = String.raw`("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')`;
  // One pass over the single-quoted body: keep escape sequences, unescape \', and escape bare double quotes.
  const parse = (literal) =>
    literal.startsWith("'")
      ? JSON.parse(
          `"${literal.slice(1, -1).replace(/\\(.)|"/gsu, (match, escaped) => (escaped === undefined ? '\\"' : escaped === "'" ? "'" : match))}"`,
        )
      : JSON.parse(literal);
  const entry = new RegExp(
    String.raw`\n    id: ([^\n]+),\n    sectionId: [^\n]+,\n    labelKey: ${string},\n    label:\s*${string},\n    description:\s*${string},\n    descriptionKey: ${string},`,
    "gu",
  );
  const problems = [];
  let found = 0;
  for (const [, id, labelKey, label, description, descriptionKey] of controls.matchAll(entry)) {
    found += 1;
    for (const [field, key, english] of [
      ["labelKey", parse(labelKey), parse(label)],
      ["descriptionKey", parse(descriptionKey), parse(description)],
    ]) {
      if (messages[key] === undefined) problems.push(`${id}: ${field} ${key} is not in en.json`);
      else if (messages[key] !== english)
        problems.push(`${id}: ${field} ${key} no longer matches the registry English`);
    }
  }
  const total = [...controls.matchAll(/\n    id: /gu)].length;
  if (total === 0) problems.push("no settings-registry control was found, so none was checked");
  if (found !== total) problems.push(`${total - found} settings-registry control(s) lack labelKey/descriptionKey`);
  return problems;
}

async function main() {
  // Community packs and their coverage/token validator live on docs-i18n/ui.
  const canonical = await readLocale(`${DEFAULT_LOCALE}.json`);
  const canonicalKeys = Object.keys(canonical.messages);
  if (canonicalKeys.length === 0) {
    throw new Error(`${canonical.filename}: canonical locale cannot be empty`);
  }

  for (const key of canonicalKeys) extractTokens(canonical.messages[key], `${canonical.filename}: ${key}`);
  // A plural ending with a text of its own ("Exported 3 tool" + "s") can't be translated: other languages change the word.
  // The unit for seconds looks the same, so it is let through by name.
  const endings = canonicalKeys.filter(
    (key) => /^(?:s|es|y|ies)$/u.test(canonical.messages[key].trim()) && key !== "settings.units.secondsAfterField",
  );
  if (endings.length > 0) {
    throw new Error(
      `${canonical.filename}: write each message with a number as one text with _one and _other instead of adding a plural ending:\n${endings.join("\n")}`,
    );
  }
  const missing = await findMissingUsedKeys(canonicalKeys);
  if (missing.length > 0) {
    throw new Error(
      `keys used in the client or the desktop app are missing from ${canonical.filename}:\n${missing.join("\n")}`,
    );
  }
  const registryProblems = await findRegistryKeyProblems(canonical.messages);
  if (registryProblems.length > 0) {
    throw new Error(
      `settings-registry.ts keys are out of sync with ${canonical.filename}:\n${registryProblems.join("\n")}`,
    );
  }
  console.info(`[localization] en: ${canonicalKeys.length} canonical keys`);
}

main().catch((error) => {
  console.error(`[localization] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
