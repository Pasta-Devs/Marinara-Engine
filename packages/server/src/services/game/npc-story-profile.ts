// Who an NPC is, read from the story, for a portrait asked for before anything described them (#10307 follow-up).
// The Character Tracker is optional in a game, and with it off a name-only portrait request had nothing to draw
// from or to save to the Journal, even when the story had introduced the NPC several times.
import type { ChatMessage } from "../llm/base-provider.js";
import { parseGameJsonish } from "./jsonish.js";
import { normalizeCharacterLookupName } from "./name-normalization.js";

export type NpcStoryProfile = { description: string; gender: string | null; pronouns: string | null };

/** The most recent part of the transcript the profiles are read from. */
export const NPC_STORY_PROFILE_TRANSCRIPT_CHARS = 16_000;

export function buildNpcStoryProfileMessages(args: {
  names: string[];
  transcript: string;
  setting?: string | null;
}): ChatMessage[] {
  const transcript =
    args.transcript.length > NPC_STORY_PROFILE_TRANSCRIPT_CHARS
      ? args.transcript.slice(-NPC_STORY_PROFILE_TRANSCRIPT_CHARS)
      : args.transcript;
  const system = [
    "You keep the NPC journal of a roleplaying game.",
    "For each NPC named below, write who they are as the story so far shows them: what they are (species, kind or role) and how they look, in one or two sentences, then their manner if the story shows it.",
    "Use only what the transcript says. Do not invent details the story never gave. If the story never shows the NPC, return an empty description for them.",
    'Return JSON only, with this shape: {"npcs":[{"name":"...","description":"...","gender":"... or null","pronouns":"... or null"}]}.',
  ].join("\n");
  const user = [
    args.setting?.trim() ? `<setting>\n${args.setting.trim()}\n</setting>` : "",
    `<npcs>\n${args.names.map((name) => `- ${name}`).join("\n")}\n</npcs>`,
    `<transcript>\n${transcript}\n</transcript>`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** The model's answer, by normalized name; only the names asked for, and only with a description. */
export function parseNpcStoryProfiles(raw: string, names: string[]): Map<string, NpcStoryProfile> {
  const wanted = new Set(names.map((name) => normalizeCharacterLookupName(name)).filter(Boolean));
  const profiles = new Map<string, NpcStoryProfile>();
  let parsed: unknown;
  try {
    parsed = parseGameJsonish(raw);
  } catch {
    return profiles;
  }
  const rows = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { npcs?: unknown }).npcs)
      ? (parsed as { npcs: unknown[] }).npcs
      : [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const record = row as Record<string, unknown>;
    const key = normalizeCharacterLookupName(text(record.name, 200));
    const description = text(record.description, 500);
    if (!key || !wanted.has(key) || !description || profiles.has(key)) continue;
    const gender = text(record.gender, 80);
    const pronouns = text(record.pronouns, 80);
    profiles.set(key, {
      description,
      gender: gender && gender.toLowerCase() !== "null" ? gender : null,
      pronouns: pronouns && pronouns.toLowerCase() !== "null" ? pronouns : null,
    });
  }
  return profiles;
}

/** The profiles a prompt review was built from, under the names asked for, to come back with the confirmed prompts. */
export function npcStoryProfilesForReview(
  npcs: Array<{ name: string }>,
  profiles: ReadonlyMap<string, NpcStoryProfile>,
): Array<NpcStoryProfile & { name: string }> | undefined {
  const rows: Array<NpcStoryProfile & { name: string }> = [];
  const seen = new Set<string>();
  for (const npc of npcs) {
    const key = normalizeCharacterLookupName(npc.name);
    const profile = profiles.get(key);
    if (!profile || seen.has(key)) continue;
    seen.add(key);
    rows.push({ name: npc.name, ...profile });
  }
  return rows.length > 0 ? rows : undefined;
}

/** The reviewed profiles a confirmed `generate-assets` request carries, by normalized name. */
export function npcStoryProfilesFromRequest(
  rows:
    Array<{ name: string; description: string; gender?: string | null; pronouns?: string | null }> | null | undefined,
): Map<string, NpcStoryProfile> {
  const profiles = new Map<string, NpcStoryProfile>();
  for (const row of rows ?? []) {
    const key = normalizeCharacterLookupName(row.name);
    const description = text(row.description, 500);
    if (!key || !description || profiles.has(key)) continue;
    profiles.set(key, {
      description,
      gender: text(row.gender, 80) || null,
      pronouns: text(row.pronouns, 80) || null,
    });
  }
  return profiles;
}
