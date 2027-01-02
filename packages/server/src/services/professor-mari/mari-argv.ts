// A `mari` command typed on its own, split into the arguments the CLI takes. One parser for every host: the shell tool
// runs what it returns inside the Engine's own process, on a computer, in the installed app and on a phone.
import { pathExists } from "../../platform/files.js";
import { getHostCapabilities } from "../../platform/host.js";
import { resolve } from "../../platform/host-path.js";

const DIRECT_MARI_PATH_FLAGS = new Set([
  "--json-file",
  "--file",
  "--css-file",
  "--image",
  "--image-file",
  "--avatar-file",
  "--path",
]);

/** "--" alone, or "--" and a name, with or without "=<value>". */
const FLAG_SHAPE = /^--(?:[A-Za-z][\w-]*)?(?:=|$)/;
/** What newId() makes. The lookahead leaves out words of letters in lower case, such as --alternate-greetings. */
const RECORD_ID = /^(?=.*[A-Z\d])[\w-]{21}$/;

/**
 * Whether the `mari` CLI reads a word as a flag. "--" at the start is not enough: about 1 record id in 4,096 starts
 * with it (#11723), and so can the text after a flag ("--- a scene break ---").
 * ponytail: goes by the look of the word, so an unknown flag stays a flag, wherever it stands. An id whose other 19
 * characters are all lower case still reads as one: 1 id in 29 billion. Upgrade path: name each command's flags, as
 * `mari db` does.
 */
export const isMariFlagWord = (word: string) => FLAG_SHAPE.test(word) && !RECORD_ID.test(word);

function shellLikeSplit(command: string): string[] | null {
  const tokens: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  let escaped = false;
  for (const char of command) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }
    if (char === "\\" && quote !== "'") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
      continue;
    }
    current += char;
  }
  if (quote || escaped) return null;
  if (current) tokens.push(current);
  return tokens;
}

/** An escaped character or a quoted piece, as shellLikeSplit reads them. */
export const QUOTED_TEXT = /\\.|'[^']*'|"(?:\\.|[^"\\])*"/gsu;

function commandHasShellOperators(command: string): boolean {
  // ponytail: a computer counts a quoted " > " as shell text and misses the ";" of "list; ls", as it always has.
  if (getHostCapabilities().mariWorkspace) return /(^|\s)(?:&&|\|\||[|;<>])/.test(command);
  // A phone reads no files, so CSS and JSON come in the command itself, and an operator inside quotes is text there.
  // One with text on both sides is part of a word: the ";" of data:image/png;base64.
  return /(?:^|\s)(?:&&|[|;<>])|(?:&&|[|;<>])(?:\s|$)/.test(command.replace(QUOTED_TEXT, "_"));
}

function normalizeMariPathFlagArgs(argv: string[], cwd: string): string[] {
  const out: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]!;
    out.push(token);
    const equalsIndex = token.indexOf("=");
    const inlineFlag = equalsIndex > 0 ? token.slice(0, equalsIndex) : null;
    const inlineValue = equalsIndex > 0 ? token.slice(equalsIndex + 1) : null;
    if (inlineFlag && inlineValue !== null && DIRECT_MARI_PATH_FLAGS.has(inlineFlag)) {
      const candidates = [inlineValue];
      let consumed = 0;
      for (let cursor = index + 1; cursor < argv.length && !argv[cursor]!.startsWith("--"); cursor += 1) {
        candidates.push(argv[cursor]!);
        const joined = candidates.join(" ");
        if (pathExists(resolve(cwd, joined))) consumed = cursor - index;
      }
      if (consumed > 0) {
        out[out.length - 1] = `${inlineFlag}=${candidates.slice(0, consumed + 1).join(" ")}`;
        index += consumed;
      }
      continue;
    }
    if (!DIRECT_MARI_PATH_FLAGS.has(token) || index + 1 >= argv.length) continue;
    const candidates: string[] = [];
    let consumed = 0;
    for (let cursor = index + 1; cursor < argv.length && !argv[cursor]!.startsWith("--"); cursor += 1) {
      candidates.push(argv[cursor]!);
      const joined = candidates.join(" ");
      if (pathExists(resolve(cwd, joined))) consumed = cursor - index;
    }
    if (consumed > 0) {
      out.push(candidates.slice(0, consumed).join(" "));
      index += consumed;
    }
  }
  return out;
}

/** The arguments of a `mari` command sent alone, or null for anything else: other shell text, or an open quote. */
export function parseDirectMariArgv(command: string, cwd: string): string[] | null {
  const trimmed = command.trim();
  if (!/^mari(?:\s|$)/.test(trimmed) || commandHasShellOperators(trimmed)) return null;
  const tokens = shellLikeSplit(trimmed);
  if (!tokens || tokens[0] !== "mari") return null;
  return normalizeMariPathFlagArgs(tokens.slice(1), cwd);
}

/** A run of shell text up to the next operator or line. An operator in a comment or inside quotes does not end it. */
const SHELL_COMMAND = new RegExp(String.raw`(?:(?<!\S)#[^\n]*|${QUOTED_TEXT.source}|[^;&|\n])+`, "gsu");

/** The commands in a line of shell text. A `mari` command that runs without a shell stays whole, as the CLI gets it. */
export function splitShellCommands(command: string): string[] {
  const trimmed = command.trim();
  if (/^mari\s/.test(trimmed) && !commandHasShellOperators(trimmed)) return [trimmed];
  return trimmed.match(SHELL_COMMAND) ?? [];
}

/** Whether a `mari` command changes something: `--apply` saves it, and making a picture asks a provider without it. */
export function mariCommandWrites(command: string): boolean {
  const [program, group = "", sub = "", ...rest] = shellLikeSplit(command.trim()) ?? [];
  if (program !== "mari") return false;
  return (
    [group, sub, ...rest].some((token) => token === "--apply" || token.startsWith("--apply=")) ||
    (/^(?:images?|media)$/.test(group) && (sub === "generate" || sub === "edit"))
  );
}
