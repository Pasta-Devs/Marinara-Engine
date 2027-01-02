import { useCallback, useState } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import type {
  GameState,
  CharacterStat,
  CustomTrackerField,
  PlayerStats,
  PresentCharacter,
  QuestProgress,
  TrackerHiddenFields,
} from "@marinara-engine/shared";
import {
  characterTrackerLockPrefix,
  normalizeTrackerHiddenFields,
  removeTrackerCharacterLocks,
  removeTrackerQuestLocks,
  renameTrackerFieldLockPrefix,
} from "@marinara-engine/shared";
import { api, requestTimeoutSignal } from "../../../lib/api-client";
import { readBlobAsDataUrl } from "../../../lib/read-file";
import { useChatStore } from "../../../stores/chat.store";
import { useGameStateStore } from "../../../stores/game-state.store";
import { useUIStore } from "../../../stores/ui.store";
import { trackerDeleteReloads } from "../../../hooks/use-chats";
import { patchNpcPortrait, type GameStatePatchField } from "../../../hooks/use-game-state-patcher";
import { getCharacterFeatureKey, resolveCharacterTargetIndex } from "../lib/character-tracker-data";
import { useTrackerFieldLockUpdater } from "./use-tracker-field-lock-updater";
import { translate } from "../../../localization/i18n";

/** Marks a character added by hand, whose pictures are theirs alone, as the server does too. */
const MANUAL_ID_PREFIX = "manual-";

function makeManualTrackerId() {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${MANUAL_ID_PREFIX}${id}`;
}

function shallowRecordEqual(left: unknown, right: unknown) {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const keys = new Set([...Object.keys(leftRecord), ...Object.keys(rightRecord)]);
  for (const key of keys) {
    if (!Object.is(leftRecord[key], rightRecord[key])) return false;
  }
  return true;
}

function mergeChangedRecord<T extends Record<string, unknown>>(live: T, rendered: T | undefined, updated: T): T {
  if (!rendered) return updated;
  const merged: Record<string, unknown> = { ...live };
  for (const key of Object.keys(updated)) {
    if (!Object.is(updated[key], rendered[key])) {
      merged[key] = updated[key];
    }
  }
  return merged as T;
}

function findUniqueNamedIndex<T extends { name?: string }>(items: T[], item: T | undefined) {
  const name = item?.name?.trim().toLowerCase();
  if (!name) return -1;
  const matches = items
    .map((candidate, index) => ({ index, name: candidate.name?.trim().toLowerCase() }))
    .filter((candidate) => candidate.name === name);
  return matches.length === 1 ? matches[0]!.index : -1;
}

function resolveIndexedMutationTarget<T extends { name?: string }>(liveItems: T[], renderedItems: T[], index: number) {
  const renderedItem = renderedItems[index];
  const namedIndex = findUniqueNamedIndex(liveItems, renderedItem);
  const targetIndex = namedIndex >= 0 ? namedIndex : index;
  return {
    renderedItem,
    targetIndex: targetIndex >= 0 && targetIndex < liveItems.length ? targetIndex : -1,
  };
}

function reconcileListUpdate<T extends { name?: string }>(liveItems: T[], renderedItems: T[], updatedItems: T[]) {
  if (updatedItems.length === renderedItems.length + 1) {
    return [...liveItems, ...updatedItems.slice(renderedItems.length)];
  }

  if (updatedItems.length === renderedItems.length - 1) {
    const removedIndex = renderedItems.findIndex(
      (renderedItem, index) => !shallowRecordEqual(renderedItem, updatedItems[index]),
    );
    const fallbackIndex = removedIndex >= 0 ? removedIndex : renderedItems.length - 1;
    const { targetIndex } = resolveIndexedMutationTarget(liveItems, renderedItems, fallbackIndex);
    if (targetIndex < 0) return liveItems;
    return liveItems.filter((_, index) => index !== targetIndex);
  }

  if (updatedItems.length === renderedItems.length) {
    const changedIndex = updatedItems.findIndex(
      (updatedItem, index) => !shallowRecordEqual(updatedItem, renderedItems[index]),
    );
    if (changedIndex < 0) return liveItems;
    const { renderedItem, targetIndex } = resolveIndexedMutationTarget(liveItems, renderedItems, changedIndex);
    if (targetIndex < 0) return updatedItems;
    const next = [...liveItems];
    next[targetIndex] = mergeChangedRecord(
      liveItems[targetIndex]! as T & Record<string, unknown>,
      renderedItem as (T & Record<string, unknown>) | undefined,
      updatedItems[changedIndex]! as T & Record<string, unknown>,
    ) as T;
    return next;
  }

  return updatedItems;
}

function withoutPortraitFraming(character: PresentCharacter): PresentCharacter {
  const { portraitFocusX: _x, portraitFocusY: _y, portraitZoom: _z, ...rest } = character;
  return rest;
}

type CardCharacterStatus = { status: "card"; characterId: string } | { status: "npc" | "pending" | "error" };
type PictureTarget = {
  chatId: string;
  characterId: string;
  index: number;
  name: string;
  snapshot: PortraitSnapshotTarget | null;
};
type PortraitSnapshotTarget = Pick<GameState, "chatId" | "messageId" | "swipeIndex" | "createdAt"> & {
  deleteReloads: number;
};

function isCardLookupBlocked(status: CardCharacterStatus | undefined): boolean {
  return status?.status === "pending" || status?.status === "error";
}

// Shared across hook instances so reverting in one tracker surface supersedes pending writes in another.
let sharedPortraitActionSerial = 0;
const sharedPortraitActionTokenByKey = new Map<string, number>();

function portraitActionKey(chatId: string | null | undefined, characterId: string): string {
  return `${chatId ?? ""}\u0000${characterId}`;
}

/** Tracker edits are dropped while the game state reloads, so a finished picture waits for the reload to end. */
function trackerReloadEnd(): Promise<void> {
  return new Promise((resolve) => {
    if (!useGameStateStore.getState().isRefreshing) return resolve();
    const unsubscribe = useGameStateStore.subscribe((state) => {
      if (state.isRefreshing) return;
      unsubscribe();
      resolve();
    });
  });
}

export function useTrackerMutations({
  activeChatId,
  customFields,
  personaStats,
  personaPools,
  presentCharacters,
  quests,
  patchField,
  patchPlayerStats,
  removeFeaturedCharacterCard,
  resolveCardCharacterStatus,
}: {
  activeChatId: string | null;
  customFields: CustomTrackerField[];
  personaStats: CharacterStat[];
  personaPools: CharacterStat[];
  presentCharacters: PresentCharacter[];
  quests: QuestProgress[];
  patchField: (field: GameStatePatchField, value: unknown) => void;
  patchPlayerStats: (field: keyof PlayerStats, value: unknown) => void;
  removeFeaturedCharacterCard: (key: string) => void;
  resolveCardCharacterStatus?: (character: PresentCharacter) => CardCharacterStatus;
}) {
  const { t: localizeUi } = useUiTranslation();
  const [pictureTarget, setPictureTarget] = useState<PictureTarget | null>(null);
  const updateFieldLocks = useTrackerFieldLockUpdater({ chatId: activeChatId, patchField });
  const updateHiddenTrackerFields = useCallback(
    (updater: (hiddenFields: TrackerHiddenFields | null | undefined) => TrackerHiddenFields) => {
      const current = activeChatId ? useGameStateStore.getState().current : null;
      const base =
        current?.chatId === activeChatId ? normalizeTrackerHiddenFields(current.hiddenTrackerFields) : undefined;
      patchField("hiddenTrackerFields", updater(base));
    },
    [activeChatId, patchField],
  );

  const readCurrentGameState = useCallback(() => {
    if (!activeChatId) return null;
    const current = useGameStateStore.getState().current;
    return current?.chatId === activeChatId ? current : null;
  }, [activeChatId]);

  const readPresentCharacters = useCallback(
    () => readCurrentGameState()?.presentCharacters ?? presentCharacters,
    [presentCharacters, readCurrentGameState],
  );
  const readPlayerStats = useCallback(() => readCurrentGameState()?.playerStats ?? null, [readCurrentGameState]);
  const readQuests = useCallback(() => readPlayerStats()?.activeQuests ?? quests, [quests, readPlayerStats]);
  const readPersonaStats = useCallback(
    () => readCurrentGameState()?.personaStats ?? personaStats,
    [personaStats, readCurrentGameState],
  );
  const readCustomFields = useCallback(() => readPlayerStats()?.customTrackerFields ?? [], [readPlayerStats]);
  const readPersonaPools = useCallback(
    () => readCurrentGameState()?.personaPools ?? personaPools,
    [personaPools, readCurrentGameState],
  );

  const captureSnapshotTarget = useCallback((): PortraitSnapshotTarget | null => {
    const current = readCurrentGameState();
    if (!current) return null;
    const { chatId, messageId, swipeIndex, createdAt } = current;
    return { chatId, messageId, swipeIndex, createdAt, deleteReloads: trackerDeleteReloads(chatId) };
  }, [readCurrentGameState]);

  const matchesSnapshotTarget = useCallback(
    (expected: PortraitSnapshotTarget | null) => {
      // Saving after a chat switch would put this chat's state in the store the open chat reads.
      if (useChatStore.getState().activeChatId !== activeChatId) return false;
      const current = readCurrentGameState();
      if (!expected) return !current || !current.messageId;
      if (!current || current.chatId !== expected.chatId) return false;
      if (current.messageId === expected.messageId) return current.swipeIndex === expected.swipeIndex;
      // A new reply, which starts at swipe 0, carries the tracker on, and a picture on its way goes with it.
      // Another swipe is another scene, and so is the older reply shown again when this one is deleted. Its tracker can
      // be the newer one if it was run again, so the delete itself counts; one made in another tab shows by its age.
      return (
        current.swipeIndex === 0 &&
        trackerDeleteReloads(expected.chatId) === expected.deleteReloads &&
        !(current.createdAt < expected.createdAt)
      );
    },
    [activeChatId, readCurrentGameState],
  );

  const openPicturePicker = useCallback(
    (index: number) => {
      const targetCharacter = presentCharacters[index] ?? readPresentCharacters()[index];
      const characterId = targetCharacter?.characterId ?? null;
      if (
        !activeChatId ||
        !characterId ||
        (targetCharacter && isCardLookupBlocked(resolveCardCharacterStatus?.(targetCharacter)))
      ) {
        return;
      }
      // Dialogs open in the main window, which a tracker panel detached into its own window can be covering.
      window.focus();
      setPictureTarget({
        chatId: activeChatId,
        characterId,
        index,
        name: targetCharacter?.name ?? "",
        snapshot: captureSnapshotTarget(),
      });
    },
    [activeChatId, captureSnapshotTarget, presentCharacters, readPresentCharacters, resolveCardCharacterStatus],
  );

  /** Point the character at a saved portrait, unless a newer action or snapshot change took over. */
  const savePortraitPath = useCallback(
    async (
      actionKey: string,
      characterId: string,
      fallbackIndex: number,
      token: number,
      portraitPath: string,
      isCardRow: boolean,
      targetSnapshot: PortraitSnapshotTarget | null,
    ) => {
      await trackerReloadEnd();
      if (sharedPortraitActionTokenByKey.get(actionKey) !== token) return;
      if (!matchesSnapshotTarget(targetSnapshot)) return;
      const latestCharacters = readPresentCharacters();
      const targetIndex = resolveCharacterTargetIndex(latestCharacters, characterId, fallbackIndex);
      if (targetIndex < 0) return;
      const nextCharacters = [...latestCharacters];
      const current = latestCharacters[targetIndex]!;
      nextCharacters[targetIndex] = isCardRow
        ? { ...withoutPortraitFraming(current), scenePortraitPath: portraitPath }
        : { ...current, avatarPath: portraitPath };
      if (activeChatId && !isCardRow && !current.characterId?.startsWith(MANUAL_ID_PREFIX)) {
        patchNpcPortrait(activeChatId, nextCharacters, current.name, portraitPath);
      } else {
        patchField("presentCharacters", nextCharacters);
      }
    },
    [activeChatId, matchesSnapshotTarget, patchField, readPresentCharacters],
  );

  const savePicture = useCallback(
    (
      { characterId, index: fallbackIndex, snapshot: targetSnapshot }: PictureTarget,
      readPicture: () => Promise<Blob>,
    ) => {
      if (!activeChatId || !matchesSnapshotTarget(targetSnapshot)) return;
      const currentCharacters = readPresentCharacters();
      const initialIndex = resolveCharacterTargetIndex(currentCharacters, characterId, fallbackIndex);
      const character = initialIndex >= 0 ? currentCharacters[initialIndex] : undefined;
      if (!character) return;

      const cardStatus = resolveCardCharacterStatus?.(character);
      if (isCardLookupBlocked(cardStatus)) return;
      const cardId = cardStatus?.status === "card" ? cardStatus.characterId : null;
      const actionKey = portraitActionKey(activeChatId, characterId);
      const uploadToken = ++sharedPortraitActionSerial;
      sharedPortraitActionTokenByKey.set(actionKey, uploadToken);

      void (async () => {
        try {
          const dataUrl = await readBlobAsDataUrl(await readPicture());
          await trackerReloadEnd();
          if (sharedPortraitActionTokenByKey.get(actionKey) !== uploadToken) return;
          if (!matchesSnapshotTarget(targetSnapshot)) return;
          // Give each pick its own file, even for NPCs. A timed-out POST can still finish on the server.
          const response = await api.post<{ avatarPath: string }>(
            `/avatars/npc/${activeChatId}`,
            { name: character.name, avatar: dataUrl, scenePortrait: true },
            { signal: requestTimeoutSignal(60_000) },
          );
          await savePortraitPath(
            actionKey,
            characterId,
            fallbackIndex,
            uploadToken,
            response.avatarPath,
            Boolean(cardId),
            targetSnapshot,
          );
        } catch (error) {
          // The tracker keeps its old picture; a newer action on this character has its own outcome to show.
          if (
            sharedPortraitActionTokenByKey.get(actionKey) === uploadToken &&
            useChatStore.getState().activeChatId === activeChatId
          ) {
            toast.error(localizeUi("ui.trackerPanel.picturepicker.saveFailed"), {
              description: error instanceof Error ? error.message : undefined,
            });
          }
        } finally {
          if (sharedPortraitActionTokenByKey.get(actionKey) === uploadToken) {
            sharedPortraitActionTokenByKey.delete(actionKey);
          }
        }
      })();
    },
    [
      activeChatId,
      localizeUi,
      matchesSnapshotTarget,
      readPresentCharacters,
      resolveCardCharacterStatus,
      savePortraitPath,
    ],
  );

  /** A new tracker portrait from the look, and the outfit when asked; the old one stays if this fails. */
  const generateAvatar = useCallback(
    async (index: number, includeOutfit: boolean) => {
      const characterId = presentCharacters[index]?.characterId ?? readPresentCharacters()[index]?.characterId;
      if (!activeChatId || !characterId) return;
      const currentCharacters = readPresentCharacters();
      const character = currentCharacters[resolveCharacterTargetIndex(currentCharacters, characterId, index)];
      if (!character) return;

      const cardStatus = resolveCardCharacterStatus?.(character);
      if (isCardLookupBlocked(cardStatus)) return;
      const cardId = cardStatus?.status === "card" ? cardStatus.characterId : null;
      const targetSnapshot = captureSnapshotTarget();
      const actionKey = portraitActionKey(activeChatId, characterId);
      const token = ++sharedPortraitActionSerial;
      sharedPortraitActionTokenByKey.set(actionKey, token);
      try {
        const response = await api.post<{ avatarPath: string }>(`/avatars/npc/${activeChatId}/generate`, {
          name: character.name,
          ...(cardId ? { characterId: cardId } : {}),
          // Tracker fields are raw model output; send only text.
          appearance: typeof character.appearance === "string" ? character.appearance : null,
          outfit: typeof character.outfit === "string" ? character.outfit : null,
          mood: typeof character.mood === "string" ? character.mood : null,
          includeOutfit,
          debugMode: useUIStore.getState().debugMode,
        });
        await savePortraitPath(
          actionKey,
          characterId,
          index,
          token,
          response.avatarPath,
          Boolean(cardId),
          targetSnapshot,
        );
      } catch (error) {
        toast.error(localizeUi("ui.trackerPanel.featuredcharacterportrait.newPortraitFailed"), {
          description: error instanceof Error ? error.message : undefined,
        });
      } finally {
        if (sharedPortraitActionTokenByKey.get(actionKey) === token) {
          sharedPortraitActionTokenByKey.delete(actionKey);
        }
      }
    },
    [
      activeChatId,
      captureSnapshotTarget,
      localizeUi,
      presentCharacters,
      readPresentCharacters,
      resolveCardCharacterStatus,
      savePortraitPath,
    ],
  );

  const revertScenePortrait = useCallback(
    (index: number) => {
      const latestCharacters = readPresentCharacters();
      const targetCharacterId = presentCharacters[index]?.characterId ?? latestCharacters[index]?.characterId;
      const targetIndex = resolveCharacterTargetIndex(latestCharacters, targetCharacterId, index);
      if (targetIndex < 0) return;
      const target = latestCharacters[targetIndex]!;
      const tokenKey = target.characterId || targetCharacterId;
      if (tokenKey) {
        // Bump the shared token so an in-flight upload or generation on any surface cannot overwrite the revert.
        sharedPortraitActionTokenByKey.set(portraitActionKey(activeChatId, tokenKey), ++sharedPortraitActionSerial);
      }
      const nextCharacters = [...latestCharacters];
      nextCharacters[targetIndex] = { ...withoutPortraitFraming(target), scenePortraitPath: null };
      patchField("presentCharacters", nextCharacters);
    },
    [activeChatId, patchField, presentCharacters, readPresentCharacters],
  );

  const pickPicture = (readPicture: () => Promise<Blob>) => {
    if (!pictureTarget) return;
    setPictureTarget(null);
    savePicture(pictureTarget, readPicture);
  };
  const pickerSceneShown =
    pictureTarget?.chatId === activeChatId && matchesSnapshotTarget(pictureTarget?.snapshot ?? null);
  // Closed for good, so coming back to the scene does not open it again.
  if (pictureTarget && !pickerSceneShown) setPictureTarget(null);
  /** The open picker's props; null while it is closed, or when the chat or scene changed under it. */
  const picturePicker =
    pictureTarget && pickerSceneShown
      ? {
          chatId: pictureTarget.chatId,
          characterName: pictureTarget.name,
          onClose: () => setPictureTarget(null),
          onPickFile: (file: File) => pickPicture(async () => file),
          onPickPicture: (url: string) =>
            pickPicture(() => api.blob(url.replace(/^\/api(?=\/)/, ""), { signal: requestTimeoutSignal(60_000) })),
        }
      : null;

  const updateCharacter = useCallback(
    (index: number, character: PresentCharacter) => {
      const liveCharacters = readPresentCharacters();
      const renderedCharacter = presentCharacters[index];
      const targetCharacterId = character.characterId || renderedCharacter?.characterId;
      const targetIndex = resolveCharacterTargetIndex(liveCharacters, targetCharacterId, index);
      if (targetIndex < 0) return;

      const previous = liveCharacters[targetIndex];
      const nextCharacter = mergeChangedRecord(
        previous as PresentCharacter & Record<string, unknown>,
        renderedCharacter as (PresentCharacter & Record<string, unknown>) | undefined,
        character as PresentCharacter & Record<string, unknown>,
      ) as PresentCharacter;
      if (previous && previous.name !== character.name) {
        updateFieldLocks((locks) =>
          renameTrackerFieldLockPrefix(
            locks,
            characterTrackerLockPrefix(previous, targetIndex),
            characterTrackerLockPrefix(nextCharacter, targetIndex),
          ),
        );
        updateHiddenTrackerFields((hiddenFields) =>
          renameTrackerFieldLockPrefix(
            hiddenFields,
            characterTrackerLockPrefix(previous, targetIndex),
            characterTrackerLockPrefix(nextCharacter, targetIndex),
          ),
        );
      }
      const next = [...liveCharacters];
      next[targetIndex] = nextCharacter;
      patchField("presentCharacters", next);
    },
    [patchField, presentCharacters, readPresentCharacters, updateFieldLocks, updateHiddenTrackerFields],
  );

  const removeCharacter = useCallback(
    (index: number) => {
      const liveCharacters = readPresentCharacters();
      const renderedCharacter = presentCharacters[index];
      const targetIndex = resolveCharacterTargetIndex(liveCharacters, renderedCharacter?.characterId, index);
      if (targetIndex < 0) return;

      const removed = liveCharacters[targetIndex];
      if (removed) {
        removeFeaturedCharacterCard(getCharacterFeatureKey(removed, targetIndex));
        updateFieldLocks((locks) => removeTrackerCharacterLocks(locks, removed, targetIndex));
        updateHiddenTrackerFields((hiddenFields) => removeTrackerCharacterLocks(hiddenFields, removed, targetIndex));
      }
      patchField(
        "presentCharacters",
        liveCharacters.filter((_, characterIndex) => characterIndex !== targetIndex),
      );
    },
    [
      patchField,
      presentCharacters,
      readPresentCharacters,
      removeFeaturedCharacterCard,
      updateFieldLocks,
      updateHiddenTrackerFields,
    ],
  );

  const addCharacter = useCallback(() => {
    const liveCharacters = readPresentCharacters();
    patchField("presentCharacters", [
      ...liveCharacters,
      {
        characterId: makeManualTrackerId(),
        name: translate("ui.chat.roleplayhudpanels.newCharacter"),
        emoji: "?",
        mood: "",
        appearance: null,
        outfit: null,
        customFields: {},
        stats: [],
        thoughts: null,
      },
    ]);
  }, [patchField, readPresentCharacters]);

  const updateQuests = useCallback(
    (nextQuests: QuestProgress[]) => patchPlayerStats("activeQuests", nextQuests),
    [patchPlayerStats],
  );

  const updateQuest = useCallback(
    (index: number, quest: QuestProgress) => {
      const liveQuests = readQuests();
      const renderedQuest = quests[index];
      const targetQuestId = quest.questEntryId || renderedQuest?.questEntryId;
      const targetIndex = targetQuestId
        ? liveQuests.findIndex((candidate) => candidate.questEntryId === targetQuestId)
        : index;
      if (targetIndex < 0 || targetIndex >= liveQuests.length) return;
      const next = [...liveQuests];
      next[targetIndex] = mergeChangedRecord(
        liveQuests[targetIndex]! as QuestProgress & Record<string, unknown>,
        renderedQuest as (QuestProgress & Record<string, unknown>) | undefined,
        quest as QuestProgress & Record<string, unknown>,
      ) as QuestProgress;
      updateQuests(next);
    },
    [quests, readQuests, updateQuests],
  );

  const removeQuest = useCallback(
    (index: number) => {
      const liveQuests = readQuests();
      const renderedQuest = quests[index];
      const targetIndex = renderedQuest?.questEntryId
        ? liveQuests.findIndex((candidate) => candidate.questEntryId === renderedQuest.questEntryId)
        : index;
      if (targetIndex < 0 || targetIndex >= liveQuests.length) return;
      const removed = liveQuests[targetIndex];
      if (removed) updateFieldLocks((locks) => removeTrackerQuestLocks(locks, removed, targetIndex));
      updateQuests(liveQuests.filter((_, questIndex) => questIndex !== targetIndex));
    },
    [quests, readQuests, updateFieldLocks, updateQuests],
  );

  const addQuest = useCallback(() => {
    const liveQuests = readQuests();
    updateQuests([
      ...liveQuests,
      {
        questEntryId: makeManualTrackerId(),
        name: translate("ui.chat.roleplayhudpanels.newQuest"),
        currentStage: 0,
        objectives: [{ text: translate("ui.trackerPanel.questrow.firstObjective"), completed: false }],
        completed: false,
      },
    ]);
  }, [readQuests, updateQuests]);

  const savePersonaStatus = useCallback((status: string) => patchPlayerStats("status", status), [patchPlayerStats]);

  const updatePersonaStats = useCallback(
    (stats: CharacterStat[]) =>
      patchField("personaStats", reconcileListUpdate(readPersonaStats(), personaStats, stats)),
    [patchField, personaStats, readPersonaStats],
  );

  const addPersonaStat = useCallback(() => {
    patchField("personaStats", [
      ...readPersonaStats(),
      { name: translate("ui.cards.cardstatssection.newStat"), value: 0, max: 100, color: "var(--primary)" },
    ]);
  }, [patchField, readPersonaStats]);

  const updatePersonaPools = useCallback(
    (pools: CharacterStat[]) =>
      patchField("personaPools", reconcileListUpdate(readPersonaPools(), personaPools, pools)),
    [patchField, personaPools, readPersonaPools],
  );

  const updateCustomFields = useCallback(
    (fields: CustomTrackerField[]) =>
      patchPlayerStats("customTrackerFields", reconcileListUpdate(readCustomFields(), customFields, fields)),
    [customFields, patchPlayerStats, readCustomFields],
  );

  return {
    addCharacter,
    addPersonaStat,
    addQuest,
    generateAvatar,
    openPicturePicker,
    picturePicker,
    removeCharacter,
    removeQuest,
    revertScenePortrait,
    savePersonaStatus,
    updateCharacter,
    updateCustomFields,
    updatePersonaStats,
    updatePersonaPools,
    updateQuest,
  };
}
