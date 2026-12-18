#!/usr/bin/env node
// Stops new private copies of small helpers that packages/shared, the server or the client already export (#10605).
// A top-level function in packages/*/src that does what one of HELPERS does fails the check, unless
// scripts/helper-copies.txt lists its file and name with the reason it stays. The list held the copies that were left
// when the check arrived and is meant to shrink: a listed copy that is gone, renamed or no longer matches must leave it.
// ponytail: a text scan of Prettier-formatted top-level declarations against a few helper shapes, so it misses a copy
// written inside another function, as a method or under another layout. Upgrade path: compare normalized syntax trees
// from the TypeScript compiler API, as the #10605 audit did, and add a family here when a helper gets shared.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readSourceFiles } from "./check-node-imports.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LIST_FILE = "scripts/helper-copies.txt";
const LIST_LINE = /^(\S+) ([\w$]+): (\S.*)$/u;

const LARGE_JSON = "utils/large-json.ts";
const JSON_RECORD = "packages/shared/src/utils/json-record.ts";
const VALUE_READERS = "packages/shared/src/utils/value-readers.ts";

/** What each package imports for a helper that packages/shared exports: shared code imports the module itself. */
const sharedUse = (names, module) => ({
  client: `${names} from @marinara-engine/shared`,
  server: `${names} from @marinara-engine/shared`,
  shared: `${names} from ${module}`,
});

/**
 * The shared helpers whose copies fail the check. `use` names what each package imports instead, and a helper is
 * checked only in the packages it names; `originals` are the files that declare it; `matches` reads one declaration
 * from topLevelFunctions and tells whether it does the same thing, whatever its name.
 */
export const HELPERS = [
  {
    helper: "isRecord",
    use: {
      client: "isJsonRecord from @marinara-engine/shared",
      server: `isRecord from ${LARGE_JSON}`,
      shared: "isJsonRecord from utils/json-record.ts",
    },
    originals: [JSON_RECORD],
    // `value` is an object and not null or an array, and nothing else is checked.
    matches: ({ params, body }) => oneParameter(params) && isRecordTest(returned(body)),
  },
  ...["{}", "null"].map((fallback) => ({
    helper: fallback === "{}" ? "recordOrEmpty" : "recordOrNull",
    use: sharedUse(fallback === "{}" ? "recordOrEmpty" : "recordOrNull", "utils/json-record.ts"),
    originals: [JSON_RECORD],
    // The value itself when the isRecord test passes, cast or not, and the fallback otherwise.
    matches: ({ params, body }) => {
      const choice = /^(.+)\?(?:\$0|\(\$0 as [^()?:]+\)):(\{\}|null)$/u.exec(returned(body) ?? "");
      const test = choice?.[1];
      return (
        oneParameter(params) &&
        choice?.[2] === fallback &&
        (/^(?:isRecord|isJsonRecord)\(\$0\)$/u.test(test) || isRecordTest(test))
      );
    },
  })),
  {
    helper: "parseJsonRecord",
    use: { server: `parseJsonRecord from ${LARGE_JSON}` },
    originals: ["packages/server/src/utils/large-json.ts"],
    // Stored JSON text parsed into an object, with `{}` when that fails, and no other work: the parsed value comes back
    // whole, so a function that returns one of its properties is not a copy.
    matches: ({ name, params, returns, body }) =>
      oneParameter(params) &&
      !/null|undefined/u.test(returns) &&
      body.includes("JSON.parse($0)") &&
      /(?:return|:)\{\}/u.test(body) &&
      callsOnly(body, name, /^(?:JSON\.parse|Array\.isArray|is\w*(?:Record|Object)|\$0\.trim)$/u) &&
      !readsMember(body.replace(/\b(?:JSON\.parse|Array\.isArray)\b|\$0\.trim\b/gu, "")),
  },
  {
    helper: "trimmedStringOrNull",
    use: {
      ...sharedUse("trimmedStringOrNull or trimmedStringOrEmpty", "utils/trimmed-string.ts"),
      server: `trimmedStringOrNull or trimmedStringOrEmpty from ${LARGE_JSON}`,
    },
    originals: ["packages/shared/src/utils/trimmed-string.ts"],
    // A string's trimmed text, with null or "" for anything else, and no other work: the body reads nothing but the
    // parameter and its own locals, so a length limit or another check makes it something else.
    matches: ({ name, params, returns, body }) =>
      oneParameter(params) &&
      /typeof \$0[!=]=="string"/u.test(body) &&
      body.includes(".trim()") &&
      /null|""/u.test(body) &&
      !/undefined|`|\b[1-9]|(?:\?|return )\$0(?![\w$.])/u.test(returns + body) &&
      [...body.matchAll(/"[^"]*"/gu)].every(([literal]) => literal === '"string"' || literal === '""') &&
      callsOnly(body, name, /^[\w$]+\.trim$/u) &&
      readsOnlyOwnNames(body, name),
  },
  {
    helper: "sleep",
    use: { server: "sleep from utils/sleep.ts" },
    originals: ["packages/server/src/utils/sleep.ts"],
    // A promise that resolves after `ms` milliseconds.
    matches: ({ params, body }) =>
      /^\$0(?::number)?$/u.test(params) &&
      /^new Promise(?:<void>)?\(\(?([\w$]+)\)?=>\{?(?:globalThis\.)?setTimeout\(\1,\$0\);?\}?\)$/u.test(
        returned(body) ?? "",
      ),
  },
  {
    helper: "escapeRegExp",
    use: sharedUse("escapeRegExp", "utils/escape-regexp.ts"),
    originals: ["packages/shared/src/utils/escape-regexp.ts"],
    // `text.replace(/[…]/g, "\\$&")` over exactly the characters a regular expression gives a meaning, in any order.
    matches: ({ params, body }) => {
      const set = /^\$0\.replace\(\/\[(.+)\]\/gu?,"\\\\\$&"\)$/u.exec(returned(body) ?? "")?.[1];
      return oneParameter(params) && set !== undefined && characterSet(set) === REGEXP_SYNTAX;
    },
  },
  {
    helper: "clamp",
    use: sharedUse("clamp", "utils/clamp.ts"),
    originals: ["packages/shared/src/utils/clamp.ts"],
    // Math.min(Math.max(value, min), max), the arguments of each in either order. Math.max(min, Math.min(max, value))
    // is not a copy: it returns `min` where `min` is larger than `max`.
    matches: ({ params, body }) =>
      /^\$0(?::number)?,\$1(?::number)?,\$2(?::number)?$/u.test(params) &&
      /^Math\.min\((?:Math\.max\((?:\$0,\$1|\$1,\$0)\),\$2|\$2,Math\.max\((?:\$0,\$1|\$1,\$0)\))\)$/u.test(
        returned(body) ?? "",
      ),
  },
  ...[
    ["stringOrEmpty", /^typeof \$0==="string"\?\$0:""$/u],
    ["finiteNumberOrNull", /^typeof \$0==="number"&&Number\.isFinite\(\$0\)\?\$0:null$/u],
    ["isTrueFlag", /^(?:\$0===true\|\|\$0==="true"|\$0==="true"\|\|\$0===true)$/u],
  ].map(([helper, expression]) => ({
    helper,
    use: sharedUse(helper, "utils/value-readers.ts"),
    originals: [VALUE_READERS],
    // Returns exactly this expression of its one parameter.
    matches: ({ params, body }) => oneParameter(params) && expression.test(returned(body) ?? ""),
  })),
  {
    helper: "errorMessage",
    use: sharedUse("errorMessage", "utils/value-readers.ts"),
    originals: [VALUE_READERS],
    // An Error's message, and any other thrown value as text.
    matches: ({ params, body }) =>
      oneParameter(params) && returned(body) === "$0 instanceof Error?$0.message:String($0)",
  },
  {
    helper: "Object.hasOwn",
    use: { client: "Object.hasOwn", server: "Object.hasOwn", shared: "Object.hasOwn" },
    originals: [],
    // Whether an object has a key of its own: the built-in Object.hasOwn does it.
    matches: ({ params, body }) =>
      /^\$0(?::.+)?,\$1(?::.+)?$/u.test(params) &&
      !params.includes("$2") &&
      /^Object\.(?:prototype\.hasOwnProperty\.call|hasOwn)\(\$0,\$1\)$/u.test(returned(body) ?? ""),
  },
  {
    helper: "escapeXmlAttribute",
    use: sharedUse("escapeXmlAttribute", "utils/xml-wrapper.ts"),
    originals: ["packages/shared/src/utils/xml-wrapper.ts"],
    // `&` first, then `"`, `<` and `>` in any order, each to its entity, and no other character.
    matches: ({ params, body }) => {
      const steps = /^\$0\.replace\(\/&\/gu?,"&amp;"\)((?:\.replace\(\/[^/]\/gu?,"&\w+;"\)){3})$/u.exec(
        returned(body) ?? "",
      )?.[1];
      return (
        oneParameter(params) &&
        steps !== undefined &&
        [...steps.matchAll(/\/(.)\/gu?,"(&\w+;)"/gu)]
          .map(([, character, entity]) => `${character}${entity}`)
          .sort()
          .join() === '"&quot;,<&lt;,>&gt;'
      );
    },
  },
  {
    helper: "crc32",
    use: { client: "crc32 from lib/crc32.ts", server: "crc32Buffer from utils/crc32.ts" },
    originals: ["packages/client/src/lib/crc32.ts", "packages/server/src/utils/crc32.ts"],
    // The CRC-32 ZIP and PNG use, in a table or a loop: the polynomial with the shifts and masks that compute it, so a
    // function that only names the constant is not a copy.
    matches: ({ text }) =>
      /\b(?:0xedb88320|3988292384)\b/iu.test(text) &&
      />>>(?:1|8)\b/u.test(text) &&
      text.includes("^") &&
      /&(?:1|0xff|255)\b/iu.test(text),
  },
];

// A declaration that starts in the first column: a function, or a const set to an arrow or function expression.
const DECLARATION =
  /^(?:export )?(?:(?:async )?function\*? ?([\w$]+)|const ([\w$]+)(?::[^=]*)? = (?:async )?(?:function\b|<|\())/u;
const FUNCTION_PARTS =
  /^(?:export )?(?:(?:async )?function\*? ?[\w$]+(?:<[^(]*>)?\((.*?)\)(?::(.*?))?(\{.*\})|const [\w$]+(?::[^=]*)?=(?:async )?(?:<[^(]*>)?\((.*?)\)(?::(.*?))?=>(.*?);?)$/u;
const MAX_LINES = 30;
const KEYWORDS = new Set(["if", "for", "while", "switch", "catch", "return", "typeof", "function"]);

/** One parameter, of any type or none. */
const oneParameter = (params) => /^\$0\??(?::[^,]*)?$/u.test(params);

/** Whether `expression` tests that `$0` is an object and not null or an array, and nothing else. */
function isRecordTest(expression = "") {
  const conjuncts = expression.split("&&");
  return (
    conjuncts.length === 3 &&
    conjuncts.some((part) => /^(?:!!\$0|\$0|\$0!==?null|Boolean\(\$0\))$/u.test(part)) &&
    conjuncts.includes('typeof $0==="object"') &&
    conjuncts.includes("!Array.isArray($0)")
  );
}

/** The characters a regular expression gives a meaning outside a class, sorted, as escapeRegExp escapes them. */
const REGEXP_SYNTAX = [..."$()*+.?[\\]^{|}"].sort().join("");

/** The characters a regular-expression class source lists, escapes read, sorted and without repeats. */
function characterSet(source) {
  const characters = new Set();
  for (let index = 0; index < source.length; index++) {
    if (source[index] === "\\") index++;
    characters.add(source[index]);
  }
  return [...characters].sort().join("");
}

/** The expression a function returns when its body is that expression or a single return statement. */
function returned(body) {
  let expression = body.startsWith("{") ? /^\{return ?(.*?);?\}$/u.exec(body)?.[1] : body;
  if (expression?.startsWith("(") && expression.endsWith(")") && balanced(expression.slice(1, -1))) {
    expression = expression.slice(1, -1);
  }
  return expression;
}

function balanced(text) {
  let depth = 0;
  for (const character of text) {
    if (character === "(") depth++;
    else if (character === ")" && --depth < 0) return false;
  }
  return depth === 0;
}

const STRING_LITERAL = /(["'`])(?:\\.|(?!\1)[^\\])*\1/gu;
const OWN_WORDS = new Set(["typeof", "return", "const", "let", "var", "if", "else", "null", "string", "unknown", "as"]);

/** Whether `body`, outside its string literals, reads a property (`a.b`, `a?.b`) or an index (`a[b]`). */
function readsMember(body) {
  const code = body.replace(STRING_LITERAL, '""');
  return /(?<![.\d])\.(?![.\d])|[\w$)\]]\[(?!\])/u.test(code);
}

/** Whether every name `body` reads, outside string literals and after a dot, is the parameter, a local or a keyword. */
function readsOnlyOwnNames(body, name) {
  const code = body.replace(STRING_LITERAL, '""');
  const locals = declaredLocals(code);
  return [...code.matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/gu)].every(
    ([word]) => word === "$0" || word === name || locals.has(word) || OWN_WORDS.has(word),
  );
}

/** The names `code` declares with const, let or var, every declarator in a list included (`const a = 1, b = a`). */
function declaredLocals(code) {
  const locals = new Set();
  for (const declaration of code.matchAll(/\b(?:const|let|var) /gu)) {
    let depth = 0;
    let next = true;
    for (let index = declaration.index + declaration[0].length; index < code.length; index++) {
      if (next) {
        const local = /^[A-Za-z_$][\w$]*/u.exec(code.slice(index))?.[0];
        if (local) locals.add(local);
        next = false;
      }
      const character = code[index];
      if ("([{".includes(character)) depth++;
      else if (")]}".includes(character) && --depth < 0) break;
      else if (depth === 0 && character === ";") break;
      else if (depth === 0 && character === ",") next = true;
    }
  }
  return locals;
}

/** Whether every call in `body` is to the function itself or to a callee `allowed` matches. */
function callsOnly(body, name, allowed) {
  return [...body.matchAll(/([\w$.]+)\(/gu)].every(
    ([, callee]) => KEYWORDS.has(callee) || callee === name || allowed.test(callee),
  );
}

/**
 * A declaration's text as one line to compare: comments and layout dropped, and its parameters renamed `$0`, `$1` …
 * in order, so `isRecord(value)` and `isObject(input)` read the same.
 */
function compact(text) {
  let line = text
    .replace(/\/\*[\s\S]*?\*\//gu, " ")
    .replace(/(^|\s)\/\/.*$/gmu, "$1")
    .replace(/\s+/gu, " ")
    .replace(/ ?([^\w$\s]) ?/gu, "$1")
    .replace(/,([)\]}>])/gu, "$1")
    .trim();
  const open = line.indexOf("(");
  let depth = 0;
  let close = -1;
  for (let index = open; open >= 0 && index < line.length; index++) {
    if (line[index] === "(") depth++;
    else if (line[index] === ")" && --depth === 0) {
      close = index;
      break;
    }
  }
  if (close < 0) return line;
  const names = [];
  depth = 0;
  let parameter = "";
  for (const character of `${line.slice(open + 1, close)},`) {
    if ("<({[".includes(character)) depth++;
    else if (">)}]".includes(character)) depth--;
    if (character !== "," || depth > 0) {
      parameter += character;
      continue;
    }
    const parameterName = /^(?:\.\.\.)?([A-Za-z_$][\w$]*)/u.exec(parameter)?.[1];
    if (parameterName) names.push(parameterName);
    parameter = "";
  }
  // A string literal matches first and stays as written, so a parameter named `object` keeps `typeof $0==="object"`.
  names.forEach((parameterName, index) => {
    const escaped = parameterName.replaceAll("$", "\\$");
    const pattern = new RegExp(`(["'\`])(?:\\\\.|(?!\\1)[^\\\\])*\\1|(?<![\\w$.])${escaped}(?![\\w$])`, "gu");
    line = line.replace(pattern, (match, quote) => (quote ? match : `$${index}`));
  });
  return line;
}

/**
 * The top-level functions in a Prettier-formatted source file, with their name, first line and compacted text. A
 * declaration runs until the next line that starts in the first column with anything but a closing bracket. One longer
 * than MAX_LINES is left out: the helpers are short, and compacting whole components would slow the check down.
 */
export function topLevelFunctions(source) {
  const lines = source.split(/\r?\n/u);
  const found = [];
  for (let index = 0; index < lines.length; index++) {
    const match = DECLARATION.exec(lines[index]);
    if (!match) continue;
    let end = index + 1;
    while (end < lines.length && !/^[^\s)\]}]/u.test(lines[end])) end++;
    if (end - index > MAX_LINES) {
      index = end - 1;
      continue;
    }
    const text = compact(lines.slice(index, end).join("\n"));
    const parts = FUNCTION_PARTS.exec(text) ?? [];
    found.push({
      name: match[1] ?? match[2],
      line: index + 1,
      text,
      params: parts[1] ?? parts[4] ?? "",
      returns: parts[2] ?? parts[5] ?? "",
      body: parts[3] ?? parts[6] ?? "",
    });
    index = end - 1;
  }
  return found;
}

/** The helper copies in `files` (`{ path, text }` with repository-relative `/` paths), outside the originals. */
export function findHelperCopies(files) {
  const copies = [];
  for (const { path, text } of files) {
    const area = /^packages\/(\w+)\/src\//u.exec(path)?.[1];
    const helpers = HELPERS.filter(({ use, originals }) => use[area] && !originals.includes(path));
    if (helpers.length === 0) continue;
    for (const declaration of topLevelFunctions(text)) {
      const copied = helpers.find(({ matches }) => matches(declaration));
      if (copied) {
        copies.push({
          path,
          name: declaration.name,
          line: declaration.line,
          helper: copied.helper,
          use: copied.use[area],
        });
      }
    }
  }
  return copies;
}

/**
 * The problems with a set of source files. `listed` is the lines of scripts/helper-copies.txt. Returns readable
 * messages; none means every helper copy is a known one.
 */
export function checkHelperCopies(files, listed) {
  const problems = [];
  const keys = [];
  for (const line of listed) {
    const match = LIST_LINE.exec(line);
    if (match) keys.push(`${match[1]} ${match[2]}`);
    else problems.push(`${LIST_FILE}: "${line}" should read "<path> <name>: <the reason this copy stays>".`);
  }
  const known = new Set(keys);
  const found = new Set();
  for (const { path, name, line, helper, use } of findHelperCopies(files)) {
    const key = `${path} ${name}`;
    found.add(key);
    if (known.has(key)) continue;
    problems.push(
      `${path}:${line}: ${name} does what ${helper} does. ${use.includes(" from ") ? "Import" : "Call"} ${use} ` +
        `instead of keeping a private copy, so a fix to the shared helper reaches this file too. If this copy has to ` +
        `differ, add the line ` +
        `"${key}: <the reason>" to ${LIST_FILE} and give the reason in the pull request.`,
    );
  }
  for (const key of known) {
    if (!found.has(key)) problems.push(`${LIST_FILE}: "${key}" is gone or no longer copies a helper; remove its line.`);
  }
  if (listed.join("\n") !== [...listed].sort().join("\n") || known.size !== keys.length) {
    problems.push(`${LIST_FILE}: keep the lines sorted, one copy each.`);
  }
  return problems;
}

/** Checks the source tree under `root` against its scripts/helper-copies.txt. */
export function checkHelperCopiesIn(root = repositoryRoot) {
  const listed = readFileSync(join(root, LIST_FILE), "utf8").split(/\r?\n/u).filter(Boolean);
  return { listed, problems: checkHelperCopies(readSourceFiles(root), listed) };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { listed, problems } = checkHelperCopiesIn();
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(`Helper copies OK: ${listed.length} known copies, no new ones.`);
}
