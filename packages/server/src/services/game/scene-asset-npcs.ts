// Game: the NPCs a scene's assets are made for (#10605): names found in the narration, their portrait appearance and
// the avatars saved for them.
import { type GameNpc, escapeRegExp } from "@marinara-engine/shared";
import { npcAvatarSlug, sanitizeGameNpcAvatarUrls } from "./npc-avatar-utils.js";
import { trimmedStringOrNull } from "../../utils/large-json.js";
import { normalizeIllustratorAppearance } from "../../routes/generate/illustrator-references.js";
import { readAvatarBase64 } from "./game-asset-generation.js";
import type { NpcStoryProfile } from "./npc-story-profile.js";
import { normalizeCharacterLookupName } from "./name-normalization.js";
import { normalizeJournalMatch } from "./journal.service.js";
import { parseStoredJson } from "./jsonish.js";

export type SceneAssetNpcCandidate = {
  name: string;
  description: string;
  gender?: string | null;
  pronouns?: string | null;
  avatarUrl?: string | null;
};

export type SceneAssetNpcAvatarEntry = SceneAssetNpcCandidate & {
  avatarUrl: string;
  /** Where the scene is; a new or blank journal entry takes it as the NPC's location. */
  location?: string | null;
  /** Where a filled-in description came from; "narration" when not given. */
  descriptionSource?: GameNpc["descriptionSource"];
};

const NARRATION_NPC_SPEECH_VERB_PATTERN =
  "(?:said|says|whispered|whispers|muttered|mutters|replied|replies|called|calls|shouted|shouts|asked|asks|warned|warns|growled|growls|hissed|hisses|exclaimed|exclaims|murmured|murmurs|sighed|sighs|snapped|snaps|barked|barks|declared|declares|continued|continues|added|adds|spoke|speaks|began|begins|remarked|remarks|chuckled|chuckles|laughed|laughs|cried|cries)";

const NARRATION_NPC_REJECT_LABELS = new Set([
  "one",
  "someone",
  "somebody",
  "anyone",
  "anybody",
  "everyone",
  "everybody",
  "no one",
  "nobody",
  "other",
  "another",
  "figure",
  "voice",
  "stranger",
  "man",
  "woman",
  "boy",
  "girl",
]);

const NARRATION_NPC_REJECT_TOKENS = new Set([
  "accidentally",
  "word",
  "words",
  "line",
  "lines",
  "met",
  "not",
  "neutral",
  "acquired",
  "used",
  "lost",
  "removed",
]);

export function buildNpcAvatarUrl(chatId: string, name: string): string | null {
  const slug = npcAvatarSlug(name);
  return slug ? `/api/avatars/npc/${chatId}/${slug}.png` : null;
}

/** A Character Tracker row's field: top-level, or a custom field of that name (where the packaged tracker keeps it). */
function trackerRowField(row: Record<string, unknown> | null | undefined, key: string): string | null {
  if (!row) return null;
  const direct = trimmedStringOrNull(row[key]);
  if (direct) return direct.slice(0, 80);
  const custom = row.customFields;
  if (!custom || typeof custom !== "object" || Array.isArray(custom)) return null;
  for (const [name, value] of Object.entries(custom as Record<string, unknown>)) {
    if (name.trim().toLowerCase() === key) return trimmedStringOrNull(value)?.slice(0, 80) ?? null;
  }
  return null;
}

function normalizePortraitAppearancePart(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Remove legacy journal and reputation metadata before portrait prompt assembly. */
export function sanitizeNpcPortraitAppearanceText(value: string): string {
  return value
    .replace(/(?:^|\s+)Notable details:\s*[\s\S]*$/i, "")
    .replace(/\[[^\]\r\n]{0,500}\breputation\s*:\s*[^\]\r\n]{0,500}\]/gi, " ")
    .replace(/\s*\breputation\s*:\s*[^,.;\r\n]*\s*[,;]?/gi, " ")
    .replace(/\[[^\]\r\n]{1,500}\]\s*reputation\s*[+-]?\d+(?:\s*(?:→|->)\s*-?\d+)?(?:\s*\([^)]*\))?/gi, " ")
    .replace(/\breputation\s*[+-]?\d+\s*(?:→|->)\s*-?\d+(?:\s*\([^)]*\))?/gi, " ")
    .replace(/\s+([,.;])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function addPortraitAppearancePart(parts: string[], seenValues: Set<string>, value: unknown, label?: string): void {
  const raw = trimmedStringOrNull(value);
  const trimmed = raw ? sanitizeNpcPortraitAppearanceText(raw) : null;
  if (!trimmed) return;

  const normalizedValue = normalizePortraitAppearancePart(trimmed);
  if (!normalizedValue || seenValues.has(normalizedValue)) return;
  seenValues.add(normalizedValue);

  const part = label ? `${label}: ${trimmed}` : trimmed;
  parts.push(part);
}

function addPresentCharacterPortraitAppearance(
  parts: string[],
  seenValues: Set<string>,
  presentCharacter: Record<string, unknown> | null,
): void {
  if (!presentCharacter) return;

  addPortraitAppearancePart(parts, seenValues, presentCharacter.appearance);
  addPortraitAppearancePart(parts, seenValues, presentCharacter.outfit, "Current outfit");
  addPortraitAppearancePart(parts, seenValues, presentCharacter.mood, "Current expression or mood");
}

export function findNpcRecordByName(npcs: GameNpc[], name: string): GameNpc | null {
  const normalizedName = normalizeJournalMatch(name);
  if (!normalizedName) return null;
  return npcs.find((npc) => normalizeJournalMatch(npc.name) === normalizedName) ?? null;
}

export function findRecordByName(
  records: Array<Record<string, unknown>>,
  name: string,
): Record<string, unknown> | null {
  const normalizedName = normalizeJournalMatch(name);
  if (!normalizedName) return null;
  return (
    records.find(
      (record) => trimmedStringOrNull(record.name) && normalizeJournalMatch(String(record.name)) === normalizedName,
    ) ?? null
  );
}

export function resolveNpcPortraitAppearance(
  npc: { description?: string | null },
  metadataNpc: GameNpc | null,
  presentCharacter: Record<string, unknown> | null,
): string {
  // The player's own look (#10908) is the whole appearance, as a card's Image Appearance replaces its appearance.
  const playerLook = normalizeIllustratorAppearance(metadataNpc?.imageAppearance);
  if (playerLook) return playerLook;

  const parts: string[] = [];
  const seenValues = new Set<string>();
  const metadataDescriptionIsCanonical =
    metadataNpc?.descriptionSource === "model" ||
    metadataNpc?.descriptionSource === "library" ||
    metadataNpc?.descriptionSource === "user" ||
    metadataNpc?.descriptionSource === "world";

  if (metadataDescriptionIsCanonical) {
    addPortraitAppearancePart(parts, seenValues, metadataNpc?.description, "Canonical NPC profile");
  }

  addPortraitAppearancePart(parts, seenValues, npc.description);

  if (!metadataDescriptionIsCanonical) {
    addPortraitAppearancePart(parts, seenValues, metadataNpc?.description);
  }

  addPresentCharacterPortraitAppearance(parts, seenValues, presentCharacter);

  return parts.join(" ");
}

async function hasReadableAvatar(avatarUrl: string | null | undefined): Promise<boolean> {
  return !!avatarUrl && !!(await readAvatarBase64(avatarUrl));
}

export async function addExistingNpcAvatar(
  avatarByName: Map<string, string>,
  name: unknown,
  avatarUrl: unknown,
): Promise<void> {
  if (typeof name !== "string" || typeof avatarUrl !== "string") return;
  const normalizedName = normalizeJournalMatch(name);
  const normalizedAvatarUrl = avatarUrl.trim();
  if (!normalizedName || !normalizedAvatarUrl || !(await hasReadableAvatar(normalizedAvatarUrl))) return;
  avatarByName.set(normalizedName, normalizedAvatarUrl);
}

function isLikelyNarrationNpcName(rawName: string): boolean {
  const name = rawName.trim();
  if (!name || name.length > 48) return false;
  if (!/^\p{Lu}/u.test(name)) return false;
  if (/[<>{}\[\]"“”]/u.test(name)) return false;

  const normalized = normalizeJournalMatch(name);
  if (!normalized || NARRATION_NPC_REJECT_LABELS.has(normalized)) return false;

  const tokens = normalized.split(/\s+/);
  if (tokens.some((token) => NARRATION_NPC_REJECT_TOKENS.has(token))) return false;
  return true;
}

function extractNarrationSnippetForName(narration: string, name: string): string {
  const cleaned = narration
    .replace(/<[^>]+>/g, " ")
    .replace(/\[[^\]]+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return `${name} appears in the current scene.`;

  const nameRe = new RegExp(`\\b${escapeRegExp(name)}\\b`, "i");
  const sentenceMatches = cleaned.match(/[^.!?\n]+[.!?]?/g) ?? [];
  for (const rawSentence of sentenceMatches) {
    const sentence = rawSentence.trim();
    if (sentence && nameRe.test(sentence)) {
      return sentence.slice(0, 280);
    }
  }

  const matchIndex = cleaned.search(nameRe);
  if (matchIndex === -1) return `${name} appears in the current scene.`;

  const start = Math.max(0, matchIndex - 100);
  const end = Math.min(cleaned.length, matchIndex + 220);
  return cleaned.slice(start, end).trim();
}

function extractNarrationNpcCandidates(narration: string, excludedNames: string[]): SceneAssetNpcCandidate[] {
  const candidates = new Map<string, SceneAssetNpcCandidate>();
  const excluded = new Set(excludedNames.map(normalizeJournalMatch));
  const patterns = [
    /<speaker="([^"]+)">/gi,
    new RegExp(`(?:^|\\n)\\s*([A-Z][A-Za-z'’-]+(?:\\s+[A-Z][A-Za-z'’-]+)?)\\s*:\\s*["“«「]`, "gm"),
    new RegExp(
      `\"[^\"]+\"[,.]?\\s+([A-Z][A-Za-z'’-]+(?:\\s+[A-Z][A-Za-z'’-]+)?)\\s+${NARRATION_NPC_SPEECH_VERB_PATTERN}\\b`,
      "g",
    ),
    new RegExp(`\\b([A-Z][A-Za-z'’-]+(?:\\s+[A-Z][A-Za-z'’-]+)?)\\b\\s+${NARRATION_NPC_SPEECH_VERB_PATTERN}\\b`, "g"),
    /\b(?:named|called)\s+([A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+)?)\b/gi,
    /\b([A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+)?),\s+(?:a|an|the)\b/g,
  ];

  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(narration)) !== null) {
      const rawName = match[1]?.trim();
      if (!rawName) continue;
      if (!isLikelyNarrationNpcName(rawName)) continue;

      const normalizedName = normalizeJournalMatch(rawName);
      if (!normalizedName || excluded.has(normalizedName)) continue;
      if (candidates.has(normalizedName)) continue;

      candidates.set(normalizedName, {
        name: rawName,
        description: extractNarrationSnippetForName(narration, rawName),
      });
    }
  }

  return [...candidates.values()];
}

export function buildSceneAssetNpcCandidates(
  trackedNpcsRaw: GameNpc[],
  presentCharactersRaw: unknown,
  excludedNames: string[],
  narration: string,
): SceneAssetNpcCandidate[] {
  const excluded = new Set(excludedNames.map(normalizeJournalMatch));
  const candidates = new Map<string, SceneAssetNpcCandidate>();

  const upsertCandidate = (
    nameRaw: unknown,
    descriptionRaw: unknown,
    avatarUrlRaw: unknown,
    genderRaw?: unknown,
    pronounsRaw?: unknown,
  ) => {
    if (typeof nameRaw !== "string") return;

    const name = nameRaw.trim();
    if (!name) return;

    const normalizedName = normalizeJournalMatch(name);
    if (!normalizedName || excluded.has(normalizedName)) return;

    const description = typeof descriptionRaw === "string" ? descriptionRaw.trim() : "";
    const avatarUrl = typeof avatarUrlRaw === "string" && avatarUrlRaw.trim() ? avatarUrlRaw.trim() : null;
    const gender = typeof genderRaw === "string" && genderRaw.trim() ? genderRaw.trim().slice(0, 80) : null;
    const pronouns = typeof pronounsRaw === "string" && pronounsRaw.trim() ? pronounsRaw.trim().slice(0, 80) : null;
    const existing = candidates.get(normalizedName);

    if (existing) {
      if (!existing.description && description) existing.description = description;
      if (!existing.avatarUrl && avatarUrl) existing.avatarUrl = avatarUrl;
      if (!existing.gender && gender) existing.gender = gender;
      if (!existing.pronouns && pronouns) existing.pronouns = pronouns;
      return;
    }

    candidates.set(normalizedName, {
      name,
      description,
      gender,
      pronouns,
      avatarUrl,
    });
  };

  for (const npc of trackedNpcsRaw) {
    upsertCandidate(npc.name, npc.description, npc.avatarUrl, npc.gender, npc.pronouns);
  }

  const presentCharacters = parseStoredJson<Array<Record<string, unknown>>>(presentCharactersRaw) ?? [];
  for (const presentCharacter of presentCharacters) {
    upsertCandidate(
      presentCharacter.name,
      presentCharacter.appearance,
      presentCharacter.avatarPath,
      presentCharacter.gender,
      presentCharacter.pronouns,
    );
  }

  for (const candidate of extractNarrationNpcCandidates(narration, excludedNames)) {
    upsertCandidate(candidate.name, candidate.description, candidate.avatarUrl);
  }

  return [...candidates.values()];
}

/**
 * What generate-assets saves for each portrait it made. A request often has only a name (a portrait asked for from
 * the narration), so who the NPC is comes from the saved NPC, else the Character Tracker's row for them. The scene's
 * location goes to an NPC new to the list or one in the scene now, never to a known NPC redrawn from elsewhere.
 */
export function buildGeneratedNpcAvatarEntries(args: {
  generatedAvatars: Array<{ name: string; avatarUrl: string }>;
  requested: Array<{ name: string; description?: string | null; gender?: string | null; pronouns?: string | null }>;
  currentNpcs: GameNpc[];
  presentCharacters: Array<Record<string, unknown>>;
  sceneLocation: unknown;
  /** Who NPCs nothing else described are, read from the story (`readNpcStoryProfiles`). */
  storyProfiles?: ReadonlyMap<string, NpcStoryProfile>;
}): SceneAssetNpcAvatarEntry[] {
  return args.generatedAvatars.map((generatedAvatar) => {
    const candidate = args.requested.find(
      (npc) => normalizeJournalMatch(npc.name) === normalizeJournalMatch(generatedAvatar.name),
    );
    const metadataNpc = findNpcRecordByName(args.currentNpcs, generatedAvatar.name);
    const presentCharacter = findRecordByName(args.presentCharacters, generatedAvatar.name);
    const storyProfile = args.storyProfiles?.get(normalizeCharacterLookupName(generatedAvatar.name));
    const knownDescription =
      candidate?.description?.trim() ||
      metadataNpc?.description ||
      trimmedStringOrNull(presentCharacter?.appearance) ||
      "";
    return {
      ...generatedAvatar,
      description: knownDescription || storyProfile?.description || "",
      // The story profile is the model's reading of the story, like setup's NPCs.
      ...(!knownDescription && storyProfile?.description ? { descriptionSource: "model" as const } : {}),
      gender:
        trimmedStringOrNull(candidate?.gender) ??
        trimmedStringOrNull(metadataNpc?.gender) ??
        trackerRowField(presentCharacter, "gender") ??
        storyProfile?.gender ??
        null,
      pronouns:
        trimmedStringOrNull(candidate?.pronouns) ??
        trimmedStringOrNull(metadataNpc?.pronouns) ??
        trackerRowField(presentCharacter, "pronouns") ??
        storyProfile?.pronouns ??
        null,
      location: presentCharacter || !metadataNpc ? trimmedStringOrNull(args.sceneLocation) : null,
    };
  });
}

export function upsertGameNpcAvatarEntries(
  currentNpcs: GameNpc[],
  avatarEntries: SceneAssetNpcAvatarEntry[],
): GameNpc[] {
  if (avatarEntries.length === 0) return currentNpcs;

  const sanitizedCurrentNpcs = sanitizeGameNpcAvatarUrls(currentNpcs);
  const nextNpcs = [...sanitizedCurrentNpcs];
  let changed = sanitizedCurrentNpcs !== currentNpcs;

  for (const entry of avatarEntries) {
    const normalizedName = normalizeJournalMatch(entry.name);
    if (!normalizedName) continue;

    const existingIndex = nextNpcs.findIndex((npc) => normalizeJournalMatch(npc.name) === normalizedName);
    if (existingIndex !== -1) {
      const existing = nextNpcs[existingIndex]!;
      let nextNpc = existing;

      if (existing.avatarUrl !== entry.avatarUrl) {
        nextNpc = { ...nextNpc, avatarUrl: entry.avatarUrl };
      }
      if (!nextNpc.description && entry.description) {
        nextNpc = {
          ...nextNpc,
          description: entry.description,
          descriptionSource: entry.descriptionSource ?? "narration",
        };
      }
      if (!nextNpc.gender && entry.gender) {
        nextNpc = { ...nextNpc, gender: entry.gender };
      }
      if (!nextNpc.pronouns && entry.pronouns) {
        nextNpc = { ...nextNpc, pronouns: entry.pronouns };
      }
      const entryLocation = entry.location?.trim();
      if (entryLocation && !nextNpc.location?.trim()) {
        nextNpc = { ...nextNpc, location: entryLocation };
      }

      if (nextNpc !== existing) {
        nextNpcs[existingIndex] = nextNpc;
        changed = true;
      }
      continue;
    }

    // A full entry, like the ones setup makes: a portrait is often how an NPC met mid-session first
    // reaches the journal, and nothing else comes back later to fill a bare one in.
    nextNpcs.push({
      id: crypto.randomUUID(),
      name: entry.name,
      emoji: "👤",
      description: entry.description,
      ...(entry.description ? { descriptionSource: entry.descriptionSource ?? "narration" } : {}),
      gender: entry.gender ?? null,
      pronouns: entry.pronouns ?? null,
      location: entry.location?.trim() || "",
      reputation: 0,
      notes: [],
      avatarUrl: entry.avatarUrl,
    });
    changed = true;
  }

  return changed ? nextNpcs : currentNpcs;
}
