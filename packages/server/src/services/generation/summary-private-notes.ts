import {
  DEFAULT_LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT,
  normalizeChatSummaryPrivateNotes,
  scopeCharacterSummary,
  stripCharacterConditions,
  type ChatSummaryEntry,
  type ChatSummaryPrivateNote,
} from "@marinara-engine/shared";

/**
 * Private notes (#10960): facts only some characters know, returned by the summary model as data beside the
 * shared summary instead of handwritten `{{#if char == …}}` conditions, and stored on the summary entry.
 */

/** What a summary request adds to the system prompt while private notes are on. */
export const CHAT_SUMMARY_PRIVATE_NOTES_INSTRUCTION = `Private notes: some events in the log are known only to some characters, such as messages marked "[Message visibility: only [...] can know this message.]", whispers, or scenes other characters were not present for. Keep those facts out of "summary" and add them to the JSON object as:
"private": [{ "characters": ["Exact character name"], "text": "..." }]
- "summary" holds only what every character in the scene could know. Leave private events out of it completely: do not mention or hint at them ("hid something", "spoke to him privately"). Leave it empty when nothing was shared.
- Each note is one self-contained fact in the third person that names who did what, so it makes sense on its own long after. Do not write a character's inner reaction or a first-person memory.
- "characters" lists everyone who knows the fact, with names written exactly as the chat log or the character list writes them.
- Do not write {{#if}} conditions or any other macros; private notes replace them.
- Use an empty list when nothing is private.`;

/**
 * Whether a summary request asks for private notes: the setting is on and the prompt isn't Long-term memory's,
 * whose output is an import contract that gets no extra field. Earlier notes go to the model only then, next to
 * the instruction that keeps them out of the shared text.
 */
export function privateNotesAsked(rawPrompt: string, enabled: boolean): boolean {
  return enabled && rawPrompt.trim() !== DEFAULT_LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT.trim();
}

/** The summary prompt with the private-notes instruction, unless notes are off or the LTM import prompt is used. */
export function withPrivateNotesInstruction(summaryPrompt: string, rawPrompt: string, enabled: boolean): string {
  if (!privateNotesAsked(rawPrompt, enabled)) return summaryPrompt;
  return `${summaryPrompt.trimEnd()}\n\n${CHAT_SUMMARY_PRIVATE_NOTES_INSTRUCTION}`;
}

/** The notes a summary model returned, as written: names and text, nothing checked yet. */
export type RawPrivateNote = { characters: string[]; text: string };

/** Read `private` (or `privateNotes`) from a parsed summary result. */
export function readRawPrivateNotes(value: unknown): RawPrivateNote[] {
  if (!Array.isArray(value)) return [];
  const notes: RawPrivateNote[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const record = raw as Record<string, unknown>;
    const text = typeof record.text === "string" ? record.text.trim() : "";
    const names = Array.isArray(record.characters) ? record.characters : [record.characters];
    const characters = names
      .filter((name): name is string => typeof name === "string")
      .map((name) => name.trim())
      .filter(Boolean);
    if (text && characters.length > 0) notes.push({ characters, text });
  }
  return notes;
}

/**
 * Turn the model's names into the chat's character ids (`characterNames`: id → name, every chat character).
 * Names match case-insensitively; a name two characters share maps to both. Unknown names are dropped, and a
 * note left with no character is dropped: a private fact never turns into shared text.
 */
export function mapPrivateNotesToCharacters(
  raw: readonly RawPrivateNote[],
  characterNames: ReadonlyMap<string, string>,
): ChatSummaryPrivateNote[] {
  const idsByName = new Map<string, string[]>();
  for (const [id, name] of characterNames) {
    const key = name.trim().toLowerCase();
    if (key) idsByName.set(key, [...(idsByName.get(key) ?? []), id]);
  }
  return normalizeChatSummaryPrivateNotes(
    raw.map((note) => ({
      text: note.text,
      characterIds: note.characters.flatMap((name) => idsByName.get(name.trim().toLowerCase()) ?? []),
    })),
  );
}

/** One "Known only to" group: the names of a character set and its notes, as prompt lines. */
type PrivateNoteGroup = { names: string[]; lines: string[] };

/** Text a summary is built from must not open or close a macro, so a note can't break out of its condition. */
function inertBraces(text: string): string {
  // Every brace followed by another gets a space, so `{{{` can't leave a working `{{` behind.
  return text.replace(/\{(?=\{)/gu, "{ ").replace(/\}(?=\})/gu, "} ");
}

/**
 * Group notes by character set, in first-seen order, naming each set by its characters' current names.
 * Characters without a usable name are left out of their set; a set left empty is dropped with its notes.
 * A note repeated in the same set (a combined source turned back on) shows once.
 */
function groupPrivateNotes(
  notes: readonly ChatSummaryPrivateNote[],
  characterNames: ReadonlyMap<string, string>,
): PrivateNoteGroup[] {
  const groups = new Map<string, PrivateNoteGroup & { seen: Set<string> }>();
  for (const note of notes) {
    const names = [
      ...new Set(
        note.characterIds
          .map((id) => characterNames.get(id)?.trim() ?? "")
          .filter((name) => name && !name.includes("{{") && !name.includes("}}")),
      ),
    ];
    if (names.length === 0) continue;
    const key = JSON.stringify([...names].sort());
    const group = groups.get(key) ?? { names, lines: [], seen: new Set<string>() };
    groups.set(key, group);
    // One line per note, and every note after the first starts with "- " (below): a bare `[` line would switch the
    // summary to group-block mode, which resolves it for one character only.
    const line = inertBraces(note.source ? `${note.source}: ${note.text}` : note.text).replace(/\s+/gu, " ");
    if (group.seen.has(line)) continue;
    group.seen.add(line);
    group.lines.push(line);
  }
  return [...groups.values()].map(({ names, lines }) => ({ names, lines }));
}

/**
 * An entry's notes for the reply prompt: one `[Known only to …]` block per character set, each inside a
 * `{{#if char == …}}` condition on those characters, so every way the Chat Summary is resolved for a reader
 * (one responder, a merged group turn, individual group replies) shows it only to them. "" without notes.
 */
export function privateNotesPromptText(
  notes: readonly ChatSummaryPrivateNote[] | undefined,
  characterNames: ReadonlyMap<string, string>,
): string {
  if (!notes?.length) return "";
  return groupPrivateNotes(notes, characterNames)
    .map(({ names, lines }) =>
      scopeCharacterSummary(`[Known only to ${names.join(", ")}: ${lines.join("\n- ")}]`, names),
    )
    .join("\n\n");
}

/** An entry's notes for the summary model, which sees everything: plain lines naming who knows each. "" without. */
export function privateNotesForSummaryModel(
  notes: readonly ChatSummaryPrivateNote[] | undefined,
  characterNames: ReadonlyMap<string, string>,
): string {
  if (!notes?.length) return "";
  const lines = groupPrivateNotes(notes, characterNames).flatMap(({ names, lines }) =>
    lines.map((line) => `- Known only to ${names.join(", ")}: ${line}`),
  );
  return lines.length > 0 ? `Private notes:\n${lines.join("\n")}` : "";
}

/**
 * The text a summary's vector is made from: its shared text only. Private notes are left out, and so is every
 * part of an older summary's handwritten `{{#if char == …}}` conditions; a condition on anything else stays.
 */
export function summaryEmbeddingText(entry: Pick<ChatSummaryEntry, "content">): string {
  const content = entry.content.trim();
  if (!content.includes("{{")) return content;
  return stripCharacterConditions(content)
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

/**
 * Notes a combine carries over: every selected entry's notes, unchanged, each labelled with the entry it was
 * written for unless an earlier combine already labelled it.
 */
export function carryPrivateNotes(
  entries: readonly ChatSummaryEntry[],
  sourceLabel: (entry: ChatSummaryEntry) => string,
): ChatSummaryPrivateNote[] {
  return normalizeChatSummaryPrivateNotes(
    entries.flatMap((entry) => {
      const label = sourceLabel(entry);
      return (entry.privateNotes ?? []).map((note) => ({
        ...note,
        ...(!note.source && label ? { source: label } : {}),
      }));
    }),
  );
}
