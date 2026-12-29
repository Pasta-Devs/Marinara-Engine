/**
 * The lorebook entry wand: writes one entry's content from the author's draft of it, with the lorebook and its other
 * entries as reference, on the summary connection like the card field wand. An entry without primary keys gets
 * suggestions for them in the same call.
 */
import { z } from "zod";
import {
  collectEffectivelyDisabledFolderIds,
  estimateTextTokens,
  recordOrEmpty,
  sliceTextToTokenBudget,
  type Lorebook,
  type LorebookEntry,
  type LorebookFolder,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { debugJson, logDebugOverride } from "../../lib/logger.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { refuse } from "../characters/card-refusal.js";
import { runWithEditorConnection } from "../characters/card-text-generation.js";
import { jsonishLooksTruncated, parseGameJsonish, parseStoredJson } from "../game/jsonish.js";
import { runLorebookTestScan } from "../lorebook/test-scan.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { SHARED_DRAFT_RULES, completeCardGeneration } from "./card-field-generation.js";

/** What the other entries' contents may take together; the rest of the book goes along by name only. */
const REFERENCE_TOKENS = 6_000;
const REFERENCE_NAMES = 200;
/** Imported books can carry a whole web page here. */
const LOREBOOK_DESCRIPTION_TOKENS = 1_000;

const draftTextSchema = z.string().max(200_000);
const draftKeysSchema = z.array(z.string().max(2_000)).max(1_000);

/** The editor's unsaved entry. */
const lorebookEntryDraftSchema = z.object({
  name: z.string().max(200),
  description: draftTextSchema,
  keys: draftKeysSchema,
  secondaryKeys: draftKeysSchema,
  content: draftTextSchema,
  /** An entry that is always on needs no keys. */
  constant: z.boolean(),
});

type LorebookEntryDraft = z.infer<typeof lorebookEntryDraftSchema>;

const draftText = (entry: LorebookEntryDraft) =>
  [entry.name, entry.description, ...entry.keys, ...entry.secondaryKeys, entry.content].join("\n");

export const lorebookEntryGenerationSchema = z.object({
  entry: lorebookEntryDraftSchema.refine((entry) => draftText(entry).trim() !== "", "Give the entry a name first"),
  debugMode: z.boolean().optional(),
});

type LorebookEntryReference = {
  lorebook: { name: string; description: string };
  otherEntries: Array<{ name: string; content: string }>;
  otherEntryNames: string[];
};

/**
 * The other entries the draft's own text activates (as the Keyword test finds them), then the always-on ones, with
 * their contents while they fit. What is left is listed by name, also an entry that its own filters, such as a
 * character's, keep out of the Keyword test. Switched-off entries stay out.
 */
export function collectLorebookEntryReference(
  lorebook: Lorebook,
  entries: LorebookEntry[],
  folders: LorebookFolder[],
  draft: LorebookEntryDraft,
): LorebookEntryReference {
  const switchedOffFolders = collectEffectivelyDisabledFolderIds(folders);
  const others = new Map(
    entries
      .filter((entry) => entry.enabled && !(entry.folderId && switchedOffFolders.has(entry.folderId)))
      .map((entry) => [entry.id, entry]),
  );
  const { activated } = runLorebookTestScan({
    lorebook,
    entries: [...others.values()],
    folders,
    messages: [{ role: "user", content: draftText(draft) }],
  });
  const alwaysOn = (item: (typeof activated)[number]) => Number(item.activationSources.includes("constant"));
  const otherEntries: LorebookEntryReference["otherEntries"] = [];
  const otherEntryNames: string[] = [];
  let tokensLeft = REFERENCE_TOKENS;
  for (const { entryId } of activated.sort((a, b) => alwaysOn(a) - alwaysOn(b))) {
    const { name, content } = others.get(entryId)!;
    others.delete(entryId);
    const tokens = estimateTextTokens(name) + estimateTextTokens(content);
    if (!content.trim() || tokens > tokensLeft) {
      otherEntryNames.push(name);
      continue;
    }
    tokensLeft -= tokens;
    otherEntries.push({ name, content });
  }
  for (const { name } of others.values()) otherEntryNames.push(name);
  return {
    lorebook: {
      name: lorebook.name,
      description: sliceTextToTokenBudget(lorebook.description, LOREBOOK_DESCRIPTION_TOKENS),
    },
    otherEntries,
    otherEntryNames: otherEntryNames.slice(0, REFERENCE_NAMES),
  };
}

/** Instructions stay separate from the author's draft, which is reference data. */
export function buildLorebookEntryMessages(
  { constant: _constant, ...entry }: LorebookEntryDraft,
  reference: LorebookEntryReference,
  withKeys: boolean,
) {
  return [
    {
      role: "system" as const,
      content: [
        withKeys
          ? 'Write the content and the primary keys of one lorebook entry. Return only a JSON object with these two keys, with no code fence or commentary: {"content": "...", "keys": ["...", "..."]}.'
          : "Write only the content of one lorebook entry. Return only the finished text, with no heading, code fence, or commentary.",
        "The entry is added to a story's prompt when its keywords come up, so it must make sense on its own: name its subject and state facts the story can use.",
        "Write between 50 and 200 words of clear prose, or about as long as the current content when that is longer.",
        ...(withKeys
          ? [
              "keys: 3 to 6 words or short names that people would write in a chat when this entry matters, such as the subject's name and other names for it. Leave out everyday words that come up in any chat.",
            ]
          : []),
        SHARED_DRAFT_RULES[0],
        "Use the entry's current content as the basis: keep its facts, keywords, format, and intended direction while expanding it. When it is empty, work from the entry's name, description, and keywords.",
        "Use the lorebook's name and description and its other entries as reference for the same world. Keep existing facts consistent and add only compatible detail where the draft leaves room.",
        SHARED_DRAFT_RULES[1],
      ].join("\n"),
    },
    { role: "user" as const, content: JSON.stringify({ entry, ...reference }) },
  ];
}

/** Prose in place of the asked-for JSON is the content, without keys. The editor trims and splits the keys. */
export function parseLorebookEntryWithKeys(raw: string): { content: string; keys: string[] } {
  let parsed: unknown;
  try {
    parsed = parseGameJsonish(raw);
  } catch {
    parsed = undefined;
  }
  const { content, keys } = recordOrEmpty(parsed);
  const answer = raw.trim();
  // JSON under other names, or a list, is no text for the field. "{{char}} …" and "[1] …" are prose.
  const isJson = /^(?:```\w*\s*)?(?:\{\s*["}]|\[\s*["{\]])/u.test(answer) || Array.isArray(parseStoredJson(answer));
  if (content === undefined && keys === undefined && !isJson) return { content: raw, keys: [] };
  // JSON that breaks off is repaired above, but half a text is none for the field either.
  const text = typeof content === "string" && !(isJson && jsonishLooksTruncated(answer)) ? content.trim() : "";
  if (!text) throw new Error("Lorebook entry generation returned no text. Your original field was kept.");
  return {
    content: text,
    keys: (Array.isArray(keys) ? keys : [keys]).filter((key): key is string => typeof key === "string"),
  };
}

export async function generateLorebookEntry(
  db: DB,
  lorebookId: string,
  entryId: string,
  request: z.infer<typeof lorebookEntryGenerationSchema>,
  signal: AbortSignal,
) {
  const storage = createLorebooksStorage(db);
  const lorebook = (await storage.getById(lorebookId)) as unknown as Lorebook | null;
  if (!lorebook) return refuse(404, "Lorebook not found");
  const [entries, folders] = (await Promise.all([
    storage.listEntries(lorebookId),
    storage.listFolders(lorebookId),
  ])) as unknown as [LorebookEntry[], LorebookFolder[]];
  if (!entries.some((entry) => entry.id === entryId)) return refuse(404, "Entry not found");
  return runWithEditorConnection(db, signal, async (connection) => {
    const draft = request.entry;
    const withKeys = !draft.constant && !draft.keys.some((key) => key.trim());
    const reference = collectLorebookEntryReference(
      lorebook,
      entries.filter((entry) => entry.id !== entryId),
      folders,
      draft,
    );
    const messages = buildLorebookEntryMessages(draft, reference, withKeys);
    logDebugOverride(
      request.debugMode === true || isDebugAgentsEnabled(),
      "[debug/lorebook-entry/%s/%s] prompt:\n%s",
      lorebookId,
      entryId,
      debugJson(messages),
    );
    const text = await completeCardGeneration({
      connection,
      messages,
      // Long content comes back about as long, so it needs more room than a card field.
      maxTokens: Math.min(8192, Math.max(2048, estimateTextTokens(draft.content) * 2)),
      signal,
      subject: "Lorebook entry",
    });
    return withKeys ? parseLorebookEntryWithKeys(text) : { content: text };
  });
}
