import { normalizeTextForMatch } from "@marinara-engine/shared";

/** Who a Conversation selfie is of and what it shows, as the Gallery's selfie route takes it. */
export type ConversationSelfieRequest = {
  /** A chat character. With neither this nor `persona`, the conversation's first character. */
  characterId?: string;
  /** A selfie of the user: the chat's persona, or the character played as the user. */
  persona?: boolean;
  /** What the picture should show, for the selfie's prompt writer. */
  context?: string;
  /** The other chat characters in it (`with="…"`); the sender takes the selfie. */
  withCharacterIds?: string[];
  /** The user's persona is in it too (`with="me"`). */
  withPersona?: boolean;
};

/** The most people `with=` adds to the sender: what the server accepts. */
export const SELFIE_WITH_MAX = 6;

export type SelfieCommandTarget =
  | { kind: "request"; request: ConversationSelfieRequest }
  /** "me" in a chat that has no persona. */
  | { kind: "no-persona" }
  /** A quoted name nobody has. */
  | { kind: "unknown"; name: string }
  /** A name more than one has; `matches` lists their names. */
  | { kind: "ambiguous"; name: string; matches: string[] }
  /** `with=` names more people than a selfie takes. */
  | { kind: "too-many" };

type Candidate = { id: string | null; name: string; words: string[] };
/** `used`: how many leading words the name took. */
type NameMatch =
  { kind: "match"; id: string | null; used: number } | { kind: "ambiguous"; matches: Candidate[]; used: number };

const SELF_WORDS = new Set(["me", "myself"]);
const CLOSING_QUOTES: Record<string, string> = { '"': '"', "“": "”" };

/**
 * `/selfie [name or me] [what it should show]`. A leading name picks who is in it: "me", "myself" or the persona's name
 * the user; a full name, longest first; else a first name only one has. What follows is guidance for the prompt
 * writer. Without a leading name the whole text is guidance and the default subject takes the selfie. A name never
 * matches by a fragment, so "a cozy morning" stays guidance; a quoted name must match someone.
 */
/**
 * The caption to send with a reviewed selfie prompt: the writer's caption describes the prompt it wrote, so an edited
 * prompt gets none (as Regenerate drops it after an edit).
 */
export function reviewedSelfieCaption(
  preview: { prompt: string; caption?: string } | undefined,
  reviewedPrompt: string,
): string | undefined {
  const caption = preview?.caption?.trim();
  return caption && preview!.prompt.trim() === reviewedPrompt.trim() ? caption : undefined;
}

export function parseSelfieCommandArgs(
  args: string,
  characters: ReadonlyArray<{ id: string; name: string }>,
  persona: { name: string } | null | undefined,
): SelfieCommandTarget {
  const target = parseSelfieSender(args, characters, persona);
  if (target.kind !== "request") return target;
  // `with="Name, Name"` follows the sender (or leads, when none is named).
  const request = target.request;
  const named = request.context?.match(WITH_RE);
  if (!named) return target;
  const rest = (request.context ?? "").slice(named[0].length).trim();
  const withNames = (named[1] ?? named[2] ?? named[3] ?? named[4] ?? "").split(",");
  const candidates = nameCandidates(characters, persona);
  const withCharacterIds: string[] = [];
  let withPersona = false;
  for (const entry of withNames) {
    const typed = entry.trim();
    if (!typed) continue;
    const words = nameWords(typed);
    const match = words.length > 0 ? matchLeadingName(words, candidates, !!persona) : null;
    if (match === "no-persona") return { kind: "no-persona" };
    // The whole entry has to be someone's name, as a quoted sender's does.
    if (!match || match.used !== words.length) return { kind: "unknown", name: typed };
    if (match.kind === "ambiguous") return ambiguous(typed, match.matches);
    if (match.id === null) withPersona = true;
    else if (!withCharacterIds.includes(match.id)) withCharacterIds.push(match.id);
  }
  // The sender takes the selfie, so naming them again adds no one.
  if (request.characterId) {
    const at = withCharacterIds.indexOf(request.characterId);
    if (at >= 0) withCharacterIds.splice(at, 1);
  }
  if (request.persona) withPersona = false;
  if (withCharacterIds.length + (withPersona ? 1 : 0) > SELFIE_WITH_MAX) return { kind: "too-many" };
  const { context: _context, ...sender } = request;
  return {
    kind: "request",
    request: {
      ...sender,
      ...(rest ? { context: rest } : {}),
      ...(withCharacterIds.length > 0 ? { withCharacterIds } : {}),
      ...(withPersona ? { withPersona: true } : {}),
    },
  };
}

/** `with="Name, Name"` (straight or curly quotes, or one bare word) at the start of what follows the sender. */
const WITH_RE = /^with=(?:"([^"]*)"|\u201c([^\u201d]*)\u201d|'([^']*)'|(\S*))(?=\s|$)/iu;

function nameCandidates(
  characters: ReadonlyArray<{ id: string; name: string }>,
  persona: { name: string } | null | undefined,
): Candidate[] {
  return [
    ...characters.map((character) => ({ id: character.id, name: character.name, words: nameWords(character.name) })),
    ...(persona?.name.trim() ? [{ id: null, name: persona.name, words: nameWords(persona.name) }] : []),
  ].filter((candidate) => candidate.words.length > 0);
}

function parseSelfieSender(
  args: string,
  characters: ReadonlyArray<{ id: string; name: string }>,
  persona: { name: string } | null | undefined,
): SelfieCommandTarget {
  const text = args.trim();
  if (!text) return { kind: "request", request: {} };
  const candidates = nameCandidates(characters, persona);

  const quoted = readLeadingQuote(text);
  if (quoted) {
    const words = nameWords(quoted.name);
    if (words.length === 0) return request(undefined, afterName(quoted.rest));
    const match = matchLeadingName(words, candidates, !!persona);
    if (match === "no-persona") return { kind: "no-persona" };
    // The whole quoted name has to be someone's: "Emma Smith" is nobody, even with two Emmas here.
    if (!match || match.used !== words.length) return { kind: "unknown", name: quoted.name };
    if (match.kind === "ambiguous") return ambiguous(quoted.name, match.matches);
    return request(match.id, afterName(quoted.rest));
  }

  const tokens = [...text.matchAll(/\S+/gu)];
  const match = matchLeadingName(
    tokens.map((token) => wordKey(token[0])),
    candidates,
    !!persona,
  );
  if (match === "no-persona") return { kind: "no-persona" };
  if (match?.kind === "ambiguous") {
    return ambiguous(
      tokens
        .slice(0, match.used)
        .map((token) => token[0])
        .join(" "),
      match.matches,
    );
  }
  // No name: all of it is guidance, as typed.
  if (!match) return request(undefined, text);
  const rest = match.used < tokens.length ? text.slice(tokens[match.used]!.index) : "";
  return request(match.id, afterName(rest));
}

/** "me" first, then the longest full name, then a first name only one candidate has. */
function matchLeadingName(
  words: readonly string[],
  candidates: readonly Candidate[],
  hasPersona: boolean,
): NameMatch | "no-persona" | null {
  if (SELF_WORDS.has(words[0] ?? "")) return hasPersona ? { kind: "match", id: null, used: 1 } : "no-persona";
  const full = candidates.filter((candidate) => candidate.words.every((word, index) => words[index] === word));
  const longest = Math.max(0, ...full.map((candidate) => candidate.words.length));
  const fullMatches = full.filter((candidate) => candidate.words.length === longest);
  if (fullMatches.length === 1) return { kind: "match", id: fullMatches[0]!.id, used: longest };
  if (fullMatches.length > 1) return { kind: "ambiguous", matches: fullMatches, used: longest };
  const firstName = candidates.filter((candidate) => candidate.words.length > 1 && candidate.words[0] === words[0]);
  if (firstName.length === 1) return { kind: "match", id: firstName[0]!.id, used: 1 };
  if (firstName.length > 1) return { kind: "ambiguous", matches: firstName, used: 1 };
  return null;
}

/** What follows a name, without the separator after it ("Emma: waving" is "waving"). */
function afterName(rest: string): string {
  return rest.replace(/^[\s,:;.\-–—]+/u, "");
}

/** `id` null is the persona; undefined is no name, so the default subject. */
function request(id: string | null | undefined, guidance: string): SelfieCommandTarget {
  const context = guidance.trim();
  return {
    kind: "request",
    request: {
      ...(id === null ? { persona: true } : id ? { characterId: id } : {}),
      ...(context ? { context } : {}),
    },
  };
}

function ambiguous(name: string, matches: readonly Candidate[]): SelfieCommandTarget {
  return { kind: "ambiguous", name, matches: matches.map((candidate) => candidate.name) };
}

function nameWords(name: string): string[] {
  return normalizeTextForMatch(name).split(" ").map(wordKey).filter(Boolean);
}

/** A word as names compare: case and width folded, punctuation around it dropped ("Emma," is "emma"). */
function wordKey(word: string): string {
  return normalizeTextForMatch(word).replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, "");
}

function readLeadingQuote(text: string): { name: string; rest: string } | null {
  const closing = CLOSING_QUOTES[text[0] ?? ""];
  if (!closing) return null;
  const end = text.indexOf(closing, 1);
  if (end < 0) return null;
  return { name: text.slice(1, end), rest: text.slice(end + 1) };
}
