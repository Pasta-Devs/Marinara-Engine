import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LOCALES_DIR = join(ROOT, "packages", "client", "src", "localization", "locales");
const WORDING_EXCEPTIONS = join(ROOT, "scripts", "ui-wording-exceptions.txt");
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

/** The client's source files and the desktop app's, which takes its text from the same catalog (desktop/language.mjs). */
async function readSources() {
  const sources = [];
  for (const entry of [
    ...(await readdir(join(ROOT, "packages", "client", "src"), { recursive: true, withFileTypes: true })),
    ...(await readdir(join(ROOT, "desktop"), { withFileTypes: true })),
  ]) {
    if (!entry.isFile() || !/\.(?:tsx?|mjs)$/u.test(entry.name)) continue;
    const file = join(entry.parentPath, entry.name);
    sources.push({ file, source: await readFile(file, "utf8") });
  }
  return sources;
}

function isTextCall(node) {
  return ts.isCallExpression(node) && /^(?:t|localizeUi)$/u.test(node.expression.text) && node.arguments.length > 0;
}

/** The key written in a string or template. A value inside it becomes "*": "a.*.label". */
function writtenKey(node) {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node))
    return node.head.text + node.templateSpans.map((span) => `*${span.literal.text}`).join("");
  return undefined;
}

// The keys an expression can give: both of `flag ? "a.b" : "c.d"`.
function possibleKeys(node) {
  if (ts.isConditionalExpression(node)) return [...possibleKeys(node.whenTrue), ...possibleKeys(node.whenFalse)];
  const isFallback =
    ts.isBinaryExpression(node) &&
    [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(node.operatorToken.kind);
  if (isFallback) return [...possibleKeys(node.left), ...possibleKeys(node.right)];
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return possibleKeys(node.expression);
  const key = writtenKey(node);
  return key === undefined ? [] : [key];
}

/**
 * Every text the source asks for by its key (`calls`), and what the code says about a text that its key does not: which
 * texts label a switch, which are a dialog's main button (`confirmLabel`), and which are the text of another button.
 * ponytail: it sees the keys written at the switch or button itself. A label that arrives through a variable, a
 * component of its own or a list is left to review. Upgrade path: follow the value with the TypeScript type checker.
 */
export function findTexts(sources) {
  const calls = [];
  const labels = { switches: new Set(), confirms: new Set(), buttons: new Set() };
  const add = (kind, node) => {
    if (!node) return;
    const key = writtenKey(node);
    if (key === undefined) ts.forEachChild(node, (child) => add(kind, child));
    else if (/^[a-z]\w*(?:\.[\w*]+)+$/u.test(key)) labels[kind].add(key);
  };
  const valuesByName = (nodes, isNamed) =>
    new Map(nodes.filter(isNamed).map((node) => [node.name.text, node.initializer]));
  const isButton = (tagName) => /button$/iu.test(tagName.getText());
  const addText = (children) => {
    for (const child of children) {
      if (ts.isJsxExpression(child)) add("buttons", child);
      else if (ts.isJsxElement(child) || ts.isJsxFragment(child)) addText(child.children);
    }
  };
  const visit = (file, node) => {
    if (isTextCall(node)) {
      const [key, options] = node.arguments;
      const withoutCount =
        !options ||
        (ts.isObjectLiteralExpression(options) &&
          options.properties.every((option) => option.name && option.name.text !== "count"));
      calls.push({ file, keys: possibleKeys(key), withoutCount });
    } else if (ts.isJsxOpeningLikeElement(node)) {
      const attributes = valuesByName(node.attributes.properties, ts.isJsxAttribute);
      // Switch, SettingsSwitch, ToggleSetting, AgentSettingsToggle and the like, but no QuickPersonaSwitcher.
      const isSwitch =
        /(?:Switch|Toggle)(?!er)/u.test(node.tagName.getText()) ||
        attributes.get("role")?.getText().includes('"switch"');
      for (const name of ["label", "aria-label", "ariaLabel"]) {
        if (isSwitch) add("switches", attributes.get(name));
        if (isButton(node.tagName)) add("buttons", attributes.get(name));
      }
      add("confirms", attributes.get("confirmLabel"));
    } else if (ts.isObjectLiteralExpression(node)) {
      const properties = valuesByName(node.properties, ts.isPropertyAssignment);
      // An on/off control in settings-registry.ts.
      if (properties.get("kind")?.text === "Toggle") add("switches", properties.get("labelKey"));
      add("confirms", properties.get("confirmLabel"));
    } else if (ts.isJsxElement(node) && isButton(node.openingElement.tagName)) {
      addText(node.children);
    }
    ts.forEachChild(node, (child) => visit(file, child));
  };
  for (const { file, source } of sources) visit(file, ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true));
  return { calls, labels };
}

// A key the client renders but English lacks shows up as the raw key text: a literal key, also as one of two choices, the
// start of a key that ends with a value, and a key that has only number forms used without a count.
export function findMissingKeys(calls, keys) {
  const exact = new Set(keys);
  const withNumberForms = new Set(keys.map((key) => key.replace(/_(?:zero|one|two|few|many|other)$/u, "")));
  const missing = [];
  for (const { file, keys: used, withoutCount } of calls) {
    for (const key of used) {
      if (!/^[a-z]\w*\./u.test(key)) continue;
      const [start, value] = key.split("*");
      const found =
        value === undefined
          ? exact.has(key) || (!withoutCount && withNumberForms.has(key))
          : keys.some((known) => known.startsWith(start));
      if (!found) missing.push(`${relative(ROOT, file)}: ${key}`);
    }
  }
  return missing;
}

function keyMatcher(keys) {
  const patterns = [...keys].map((key) => key.replaceAll(".", "\\.").replaceAll("*", "\\w+"));
  const pattern = new RegExp(`^(?:${patterns.join("|")})(?:_(?:zero|one|two|few|many|other))?$`, "u");
  return (key) => pattern.test(key);
}

/**
 * The wording rules in AGENTS.md § Frontend Changes that a machine can decide (#12001). `listed` names the texts that
 * broke one before the check arrived: they pass, and `settled` holds those that no longer have to be listed.
 */
export function checkWording(messages, labelKeys, listed) {
  const isSwitch = keyMatcher(labelKeys.switches);
  const isConfirm = keyMatcher(labelKeys.confirms);
  const isButton = keyMatcher(labelKeys.buttons);
  const known = new Set(listed);
  const problems = [];
  for (const [key, text] of Object.entries(messages)) {
    const advice = [];
    if (/^(?:Disable|Enable|Hide|Don['’]t|Do not)\b/iu.test(text) && isSwitch(key)) {
      advice.push(
        'name the feature this switch turns on: "Message timestamps", not "Hide message timestamps" or "Enable message timestamps"',
      );
    }
    // Three dots inside code or an address ("https://...", `text="..."`, "[...]") are not an ellipsis.
    if (/(?:^|[\p{L}\p{N})}!?] ?)\.{3}/u.test(text.replace(/\S+:\/\/\S+/gu, "")))
      advice.push('write the one character "…" instead of three dots');
    if (/^Failed to\b/iu.test(text)) {
      advice.push(
        'start with "Couldn\'t" and say how to fix it: "Couldn\'t save the chat. Check your connection and try again."',
      );
    }
    if (
      (/^(?:OK|Okay|Confirm|Yes)[.!]?$/iu.test(text) &&
        (isConfirm(key) || /(?:^|\.)(?:dialog|button)s?\./u.test(key))) ||
      // "Yes" on another button can be the answer to a question, which is fine.
      (/^(?:OK|Okay|Confirm)[.!]?$/iu.test(text) && isButton(key))
    ) {
      advice.push('name what the button does, such as "Delete chat"');
    }
    if (advice.length > 0) problems.push({ key, message: `${key}: "${text}": ${advice.join("; ")}` });
  }
  const broken = new Set(problems.map(({ key }) => key));
  return {
    problems: problems.filter(({ key }) => !known.has(key)).map(({ message }) => message),
    settled: listed.filter((key) => !broken.has(key)),
  };
}

/** `--tidy` takes the texts that were fixed or removed off the list. It never adds one. */
async function checkWordingAgainstList(labelKeys, messages) {
  const lines = (await readFile(WORDING_EXCEPTIONS, "utf8")).split(/\r?\n/u).filter(Boolean);
  const listed = lines.filter((line) => !line.startsWith("#"));
  const { problems, settled } = checkWording(messages, labelKeys, listed);
  if (problems.length > 0) {
    throw new Error(
      `new texts break the wording rules in AGENTS.md § Frontend Changes. Reword them in en.json:\n${problems.join("\n")}`,
    );
  }
  if (settled.length === 0) return;
  if (process.argv.includes("--tidy")) {
    const gone = new Set(settled);
    await writeFile(WORDING_EXCEPTIONS, `${lines.filter((line) => !gone.has(line)).join("\n")}\n`);
    console.info(
      `[localization] took the texts that are fixed or gone off scripts/ui-wording-exceptions.txt (${settled.length})`,
    );
  } else {
    console.info(
      `[localization] scripts/ui-wording-exceptions.txt still lists texts that are fixed or gone (${settled.length}). Take them off with: node scripts/check-locales.mjs --tidy`,
    );
  }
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
  const texts = findTexts(await readSources());
  const missing = findMissingKeys(texts.calls, canonicalKeys);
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
  await checkWordingAgainstList(texts.labels, canonical.messages);
  console.info(`[localization] en: ${canonicalKeys.length} canonical keys`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error(`[localization] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
