// Hides keys in a held shell command before the "Needs you" card shows it (#11453).
import { scrubSecretText } from "../../lib/log-redaction.js";
import { QUOTED_TEXT } from "./mari-argv.js";

// scrubSecretText knows a key by its shape. In a command line the name beside a value can also say what it is.
const CREDENTIAL_NAME = "(?:api[_-]?key|token|secret|password|passwd|authorization|webhook[_-]?url)";
/** A character of a value without quotes. `;`, `|` and `&` count, because the whole line can be quoted. */
const WORD_CHARACTER = String.raw`\\[^"']|[^\s"'\\;|&]|[;|](?![\s"'])|&(?![\s"'&]|[\w.%-]+=)`;
/** What each pattern keeps in front of the value is its first group. A value that never closes runs to the end. */
const COMMAND_SECRET_PATTERNS: Array<[RegExp, string]> = [
  // A JSON field, its quotes escaped or not: "apiKey":"..." and \"apiKey\":\"...\". An escaped quote is in the value.
  [
    new RegExp(String.raw`(${CREDENTIAL_NAME}\\*["']\s*:\s*(\\*["']))(?!\2)(?:(?:.+?(?<!\\)|.+)(?=\2)|\S.*)`, "gisu"),
    "$1[redacted]",
  ],
  // Every custom header value: a connection can keep its key in any of them.
  [/(customHeaders\\*["']\s*:\s*)\{(?!\s*\})(?:(?:.+?["']\s*|[^}]+)\}|.+)/gisu, "$1{[redacted]}"],
  // A flag (--api-key ...) or an assignment (API_KEY=..., --token=...), with every quoted or escaped part that touches
  // it: 'ab'"c d" is one value.
  [
    new RegExp(
      String.raw`(--[\w-]{0,40}${CREDENTIAL_NAME}\s+|${CREDENTIAL_NAME}=)(?!-)` +
        String.raw`(?:"(?:\\.|[^"\\])*"|'(?:[^']|'\\'')*'|(\\+["']).+?\2|\\*["'](?=\S).*|${WORD_CHARACTER})` +
        String.raw`(?:${WORD_CHARACTER}|"(?=\S)(?:\\.|[^"\\])*"|'(?=\S)(?:[^']|'\\'')*')*`,
      "gisu",
    ),
    "$1[redacted]",
  ],
  // A quoted request header (-H "X-Api-Key: ...") and the password in a web address.
  [
    new RegExp(
      String.raw`((\\*["'])[\w-]{0,40}${CREDENTIAL_NAME}\s*:\s*)(?!\2|\s)(?:'\\''|(?!\2)(?:\\+["']|.))+`,
      "gisu",
    ),
    "$1[redacted]",
  ],
  [/(:\/\/[^\s/:@"']*:)[^\s/@"']+@/gu, "$1[redacted]@"],
];

/** Shell text that can start another command. An `&` inside a web address in quotes does not. */
const COMMAND_BREAK = /([;|<>\n`]|\$\(|&(?![\w.%-]+=[^\s"']*["']))/gu;

/** How much of a line is read for keys: ten times what the card shows. The rest counts as hidden. */
const COMMAND_READ = 4_000;

function hideSecrets(text: string): string {
  return COMMAND_SECRET_PATTERNS.reduce(
    (shown, [pattern, replacement]) => shown.replace(pattern, replacement),
    scrubSecretText(text),
  );
}

/** Whether the operator at `index` is in quotes or escaped, so that this shell reads it as text. */
function isQuotedBreak(command: string, index: number): boolean {
  const before = command.slice(0, index);
  // A substitution has quotes of its own. Where it may have ended already, both readings count.
  const inside = before.slice(Math.max(before.lastIndexOf("$("), before.lastIndexOf("`")) + 1);
  return (inside.startsWith("(") && !inside.includes(")") ? [inside] : [before, inside]).some((text) => {
    const open = /["']|\\$/u.exec(text.replace(QUOTED_TEXT, ""))?.[0];
    // In double quotes the shell still runs a substitution.
    return open !== undefined && !(open === '"' && /[$`]/u.test(command[index]!));
  });
}

/**
 * The start of a command line as the card may show it: each key, token or password in it reads `[redacted]`.
 * In a line that a shell runs, `[redacted]` never stands for text with an operator in it, so it cannot hide a command.
 * A key can have one between its quotes, and `sh -c` runs quoted text: there the text ends at the key, as it does at a
 * key that goes on past COMMAND_READ. `hidden` says how many characters were left out.
 */
export function scrubCommandSecrets(command: string, runsInShell: boolean): { text: string; hidden: number } {
  const read = command.slice(0, COMMAND_READ);
  const quoted = runsInShell
    ? [...read.matchAll(COMMAND_BREAK)].map((match) => match.index).filter((index) => isQuotedBreak(read, index))
    : [];
  let end = read.length;
  for (const [pattern] of COMMAND_SECRET_PATTERNS) {
    pattern.lastIndex = 0;
    for (let match; (match = pattern.exec(read)); pattern.lastIndex = match.index + 1) {
      const start = match.index + match[1]!.length;
      const stop = match.index + match[0].length;
      if (start >= end) break;
      const goesOn = stop === read.length && command.length > read.length;
      if (goesOn || quoted.some((index) => index >= start && index < stop)) end = start;
    }
  }
  const shown = read.slice(0, end);
  // Each piece between two operators is read alone.
  const text = runsInShell
    ? shown
        .split(COMMAND_BREAK)
        .map((piece, index) => (index % 2 === 1 ? piece : hideSecrets(piece)))
        .join("")
    : hideSecrets(shown);
  return { text: end < read.length ? `${text}[redacted]` : text, hidden: command.length - end };
}
