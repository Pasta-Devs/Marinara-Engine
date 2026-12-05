import { useCallback, useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { cardWardrobe, chatWardrobeAvatar, type PresentCharacter } from "@marinara-engine/shared";
import { characterKeys } from "../../../hooks/use-characters";
import { api, ApiError } from "../../../lib/api-client";
import { parseCharacterDisplayData } from "../../../lib/character-display";
import {
  mergeTrackerCardPortraitFields,
  parseTrackerCardColorConfig,
  useTrackerCardColorPreviews,
} from "../../../lib/tracker-card-colors";
import type { TrackerSpriteLookup } from "../tracker-panel.types";
import { isSpriteLookupCharacterId } from "../lib/sprite-expressions";
import { buildCharacterLookupMap, normalizeLookupText, normalizeStringArray } from "../lib/tracker-metadata";
import { getCharacterProfileColors } from "../lib/tracker-profile-style";

interface UseTrackerSpriteLookupOptions {
  enabled: boolean;
  chatCharacterIds: string[];
  presentCharacters: PresentCharacter[];
  /** The chat's metadata, for what each character wears in it (#10274). */
  chatMetadata: unknown;
}

interface TrackerLookupCharacterRow {
  id: string;
  data: unknown;
  comment?: string | null;
  avatarPath?: string | null;
}

function normalizeLookupCharacterIds(characterIds: unknown[]) {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const id of normalizeStringArray(characterIds)) {
    const trimmed = id.trim();
    if (!isSpriteLookupCharacterId(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    normalized.push(trimmed);
  }

  return normalized;
}

function isTrackerLookupCharacterRow(value: unknown): value is TrackerLookupCharacterRow {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof (value as { id?: unknown }).id === "string" &&
    (value as { id: string }).id.length > 0
  );
}

export function useTrackerSpriteLookup({
  enabled,
  chatCharacterIds,
  presentCharacters,
  chatMetadata,
}: UseTrackerSpriteLookupOptions) {
  const lookupCharacterIds = useMemo(
    () =>
      normalizeLookupCharacterIds([
        ...chatCharacterIds,
        ...presentCharacters.map((character) => character.characterId),
      ]),
    [chatCharacterIds, presentCharacters],
  );
  const previewValues = useTrackerCardColorPreviews();
  const characterQueries = useQueries({
    queries: lookupCharacterIds.map((id) => ({
      queryKey: characterKeys.detail(id),
      queryFn: () => api.get<TrackerLookupCharacterRow>(`/characters/${id}`),
      enabled,
      retry: false,
      staleTime: 5 * 60_000,
    })),
  });
  const characterSpriteLookup = useMemo<TrackerSpriteLookup>(() => {
    const rows = characterQueries.map((query) => query.data).filter(isTrackerLookupCharacterRow);
    const knownIds = new Set(rows.map((character) => character.id));
    const pictureById: Record<string, string> = {};
    const profileColorsById: TrackerSpriteLookup["profileColorsById"] = {};
    const displayRows = rows.map((character) => ({
      character,
      display: parseCharacterDisplayData(character),
    }));
    const idByName = buildCharacterLookupMap(displayRows);

    for (const character of rows) {
      // A worn item's avatar picture (#10274) stands in for the avatar; sprites and scene portraits still win.
      const worn = chatWardrobeAvatar(chatMetadata, "character", character.id, cardWardrobe(character.data));
      const picture = worn?.path ?? character.avatarPath;
      if (picture) pictureById[character.id] = picture;
      const profileColors = getCharacterProfileColors(character.data);
      const preview = previewValues.get(`character:${character.id}`);
      if (preview && profileColors) {
        profileColors.trackerCardColors = mergeTrackerCardPortraitFields(
          parseTrackerCardColorConfig(preview),
          profileColors.trackerCardColors ?? parseTrackerCardColorConfig(null),
        );
      } else if (preview) {
        profileColorsById[character.id] = { trackerCardColors: parseTrackerCardColorConfig(preview) };
      }
      if (profileColors) profileColorsById[character.id] = profileColors;
    }

    return { knownIds, idByName, pictureById, profileColorsById };
  }, [characterQueries, previewValues, chatMetadata]);
  const pendingKey = enabled
    ? lookupCharacterIds.filter((_id, index) => characterQueries[index]?.isPending).join("\0")
    : "";
  const failedKey = enabled
    ? lookupCharacterIds
        .filter((_id, index) => {
          const query = characterQueries[index];
          return !!query?.isError && !(query.error instanceof ApiError && query.error.status === 404);
        })
        .join("\0")
    : "";
  const pendingLookupIds = useMemo(() => new Set(pendingKey ? pendingKey.split("\0") : []), [pendingKey]);
  const failedLookupIds = useMemo(() => new Set(failedKey ? failedKey.split("\0") : []), [failedKey]);
  const hasPendingCharacterLookups = pendingLookupIds.size > 0;
  const hasFailedCharacterLookups = failedLookupIds.size > 0;

  const resolveSpriteCharacterId = useCallback(
    (character: PresentCharacter) => {
      const rawId = typeof character.characterId === "string" ? character.characterId.trim() : "";
      if (rawId && characterSpriteLookup.knownIds.has(rawId)) return rawId;
      const idNameMatch = characterSpriteLookup.idByName.get(normalizeLookupText(rawId));
      if (idNameMatch) return idNameMatch;
      const nameMatch = characterSpriteLookup.idByName.get(normalizeLookupText(character.name));
      if (nameMatch) return nameMatch;
      return isSpriteLookupCharacterId(rawId) ? rawId : null;
    },
    [characterSpriteLookup],
  );

  return {
    characterSpriteLookup,
    pendingLookupIds,
    failedLookupIds,
    hasPendingCharacterLookups,
    hasFailedCharacterLookups,
    resolveSpriteCharacterId,
  };
}
