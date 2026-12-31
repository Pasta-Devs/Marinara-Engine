import { withChatPersona, mergeCardsById } from "../../../lib/chat-cards";
import { useCardDetails, useCardsByIds } from "../../../hooks/use-chat-cards";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Palette, RotateCcw, Save, TriangleAlert } from "lucide-react";
import type { Persona, PresentCharacter, TrackerCardColorConfig } from "@marinara-engine/shared";
import {
  useCharacterListRows,
  usePersonas,
  usePersona,
  useUpdateCharacter,
  useUpdatePersonaTrackerCard,
} from "../../../hooks/use-characters";
import { useChat } from "../../../hooks/use-chats";
import { useChatStore } from "../../../stores/chat.store";
import { useUIStore } from "../../../stores/ui.store";
import { parseCharacterDisplayData } from "../../../lib/character-display";
import { cn } from "../../../lib/utils";
import {
  mergeTrackerCardPortraitFields,
  parseTrackerCardColorConfig,
  serializeTrackerCardColorConfig,
  setTrackerCardColorPreview,
  type TrackerCardColorTargetKey,
  type TrackerCardPaintColors,
} from "../../../lib/tracker-card-colors";
import { useTrackerGameState } from "../../../features/tracker-panel/hooks/use-tracker-game-state";
import {
  buildCharacterLookupMap,
  normalizeLookupText,
  normalizeMaybeJsonStringArray,
} from "../../../features/tracker-panel/lib/tracker-metadata";
import { TrackerCardColorControls, type TrackerCardColorEntityLabel } from "../../ui/TrackerCardColorControls";
import { CardDetailsError } from "../../characters/CardDetailsError";
import { SettingsButton } from "./SettingControls";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Select } from "../../ui/Select";
import { Spinner } from "../../ui/Spinner";
import { isJsonRecord, stringOrEmpty } from "@marinara-engine/shared";

type TrackerCardColorSaveState = "idle" | "saving" | "saved" | "error";

interface CharacterRow {
  id: string;
  data: unknown;
  comment?: string | null;
  avatarPath?: string | null;
}

interface TrackerCardColorTarget {
  key: TrackerCardColorTargetKey;
  id: string;
  kind: "persona" | "character";
  entityLabel: TrackerCardColorEntityLabel;
  optionLabel: string;
  chatColors: TrackerCardPaintColors;
  config: TrackerCardColorConfig;
}

interface SavedTrackerCardColorConfig {
  key: string;
  config: TrackerCardColorConfig;
  serializedConfig: string;
}

function parseCharacterData(raw: unknown): Record<string, unknown> | null {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return isJsonRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function getCharacterExtensions(data: Record<string, unknown>) {
  return isJsonRecord(data.extensions) ? data.extensions : {};
}

function getCharacterChatColors(data: Record<string, unknown>): TrackerCardPaintColors {
  const extensions = getCharacterExtensions(data);
  return {
    nameColor: stringOrEmpty(extensions.nameColor),
    dialogueColor: stringOrEmpty(extensions.dialogueColor),
    boxColor: stringOrEmpty(extensions.boxColor),
  };
}

function getPersonaChatColors(persona: Persona): TrackerCardPaintColors {
  return {
    nameColor: persona.nameColor,
    dialogueColor: persona.dialogueColor,
    boxColor: persona.boxColor,
  };
}

function getTargetSavedConfig(target: TrackerCardColorTarget): SavedTrackerCardColorConfig {
  return {
    key: target.key,
    config: target.config,
    serializedConfig: serializeTrackerCardColorConfig(target.config),
  };
}

function resolvePresentCharacterId(
  character: PresentCharacter,
  charactersById: Map<string, CharacterRow>,
  idByLookupText: Map<string, string>,
) {
  const rawId = character.characterId?.trim() ?? "";
  if (rawId && charactersById.has(rawId)) return rawId;
  if (rawId.startsWith("manual-")) return null;
  return (
    idByLookupText.get(normalizeLookupText(rawId)) ?? idByLookupText.get(normalizeLookupText(character.name)) ?? null
  );
}

export function TrackerCardColorSettings() {
  const { t: localizeUi } = useUiTranslation();
  const activeChatId = useChatStore((s) => s.activeChatId);
  const settingsTab = useUIStore((s) => s.settingsTab);
  const { data: activeChat } = useChat(activeChatId);
  const { currentGameState, gameStateLoadStatus, retryGameState } = useTrackerGameState(activeChatId);
  const { data: personasData } = usePersonas(!!activeChatId);
  const { data: charactersData } = useCharacterListRows({ enabled: !!activeChatId });
  const { data: chatPersona } = usePersona(activeChat?.personaId ?? null, { inChat: true });
  const chatCards = useCardsByIds(normalizeMaybeJsonStringArray(activeChat?.characterIds), !!activeChatId);
  const updatePersonaTrackerCard = useUpdatePersonaTrackerCard();
  const updateCharacter = useUpdateCharacter();
  const [selectedTargetKey, setSelectedTargetKey] = useState("");
  const [draftConfig, setDraftConfig] = useState<TrackerCardColorConfig | null>(null);
  const [saveState, setSaveState] = useState<TrackerCardColorSaveState>("idle");
  const savedConfigRef = useRef<SavedTrackerCardColorConfig | null>(null);
  const previewTargetKeyRef = useRef<TrackerCardColorTargetKey | null>(null);

  const restorePreviewSnapshot = useCallback(() => {
    const previewTargetKey = previewTargetKeyRef.current;
    if (!previewTargetKey) return false;
    setTrackerCardColorPreview(previewTargetKey, null);
    previewTargetKeyRef.current = null;
    return true;
  }, []);

  useEffect(() => {
    return () => {
      restorePreviewSnapshot();
    };
  }, [restorePreviewSnapshot]);

  useEffect(() => {
    if (settingsTab === "appearance") return;
    const restored = restorePreviewSnapshot();
    if (!restored) return;
    savedConfigRef.current = null;
    setDraftConfig(null);
    setSaveState("idle");
  }, [restorePreviewSnapshot, settingsTab]);

  const presentIds = useMemo(() => {
    const characterRows = mergeCardsById<CharacterRow>(chatCards, charactersData ?? []);
    const charactersById = new Map(characterRows.map((character) => [character.id, character]));
    const activeChatCharacterIds = normalizeMaybeJsonStringArray(
      (activeChat as { characterIds?: unknown } | null | undefined)?.characterIds,
    );
    const activeChatCharacterIdSet = new Set(activeChatCharacterIds);
    const displayRows = characterRows.map((character) => ({
      character,
      display: parseCharacterDisplayData(character),
    }));
    const chatDisplayRows = displayRows.filter(({ character }) => activeChatCharacterIdSet.has(character.id));
    const fallbackDisplayRows = displayRows.filter(({ character }) => !activeChatCharacterIdSet.has(character.id));

    const idByLookupText = buildCharacterLookupMap(chatDisplayRows, fallbackDisplayRows);

    const presentCharacterIds = new Set(activeChatCharacterIds);
    for (const character of currentGameState?.presentCharacters ?? []) {
      const resolvedId = resolvePresentCharacterId(character, charactersById, idByLookupText);
      if (resolvedId) presentCharacterIds.add(resolvedId);
    }
    return [...presentCharacterIds];
  }, [activeChat, charactersData, currentGameState?.presentCharacters, chatCards]);
  const {
    data: presentCards,
    isLoading: cardsLoading,
    failed,
    retryFailed,
  } = useCardDetails(presentIds, !!activeChatId);
  const targets = useMemo<TrackerCardColorTarget[]>(() => {
    const personas = withChatPersona(personasData as Persona[] | undefined, chatPersona);
    const nextTargets: TrackerCardColorTarget[] = [];
    const chatPersonaId =
      activeChat && typeof activeChat.personaId === "string" && activeChat.personaId.trim()
        ? activeChat.personaId
        : null;
    const activePersona = (chatPersonaId ? personas.find((persona) => persona.id === chatPersonaId) : null) ?? null;

    if (activePersona) {
      const config = parseTrackerCardColorConfig(activePersona.trackerCardColors);
      nextTargets.push({
        key: `persona:${activePersona.id}`,
        id: activePersona.id,
        kind: "persona",
        entityLabel: "Persona",
        optionLabel: activePersona.name || localizeUi("ui.panels.backgroundpicker.persona"),
        chatColors: getPersonaChatColors(activePersona),
        config,
      });
    }

    for (const character of presentCards) {
      const id = character.id;
      const characterData = parseCharacterData(character.data);
      if (!characterData) continue;
      const display = parseCharacterDisplayData(character);
      const extensions = getCharacterExtensions(characterData);
      const config = parseTrackerCardColorConfig(extensions.trackerCardColors);
      nextTargets.push({
        key: `character:${id}`,
        id,
        kind: "character",
        entityLabel: "Character",
        optionLabel: display.name,
        chatColors: getCharacterChatColors(characterData),
        config,
      });
    }

    return nextTargets;
  }, [activeChat, personasData, chatPersona, presentCards, localizeUi]);

  const selectedTarget = targets.find((target) => target.key === selectedTargetKey) ?? null;
  const getSavedConfigForTarget = useCallback((target: TrackerCardColorTarget): SavedTrackerCardColorConfig => {
    const targetSavedConfig = getTargetSavedConfig(target);
    if (
      savedConfigRef.current?.key === target.key &&
      savedConfigRef.current.serializedConfig === targetSavedConfig.serializedConfig
    ) {
      return savedConfigRef.current;
    }
    return targetSavedConfig;
  }, []);
  const draftSerializedConfig = useMemo(
    () => (draftConfig ? serializeTrackerCardColorConfig(draftConfig) : ""),
    [draftConfig],
  );
  const savedConfig = selectedTarget ? getSavedConfigForTarget(selectedTarget) : null;
  const hasUnsavedChanges =
    !!selectedTarget && !!draftConfig && !!savedConfig && draftSerializedConfig !== savedConfig.serializedConfig;

  useEffect(() => {
    if (targets.length === 0) {
      setSelectedTargetKey("");
      return;
    }
    if (!selectedTargetKey || !targets.some((target) => target.key === selectedTargetKey)) {
      setSelectedTargetKey(targets[0]!.key);
    }
  }, [selectedTargetKey, targets]);

  useEffect(() => {
    if (!selectedTarget) {
      restorePreviewSnapshot();
      savedConfigRef.current = null;
      setDraftConfig(null);
      setSaveState("idle");
      return;
    }

    if (savedConfigRef.current?.key !== selectedTarget.key) {
      const previewTargetKey = previewTargetKeyRef.current;
      if (previewTargetKey && previewTargetKey !== selectedTarget.key) {
        restorePreviewSnapshot();
      }
      savedConfigRef.current = getTargetSavedConfig(selectedTarget);
      setDraftConfig(selectedTarget.config);
      setSaveState("idle");
      return;
    }

    const targetSavedConfig = getTargetSavedConfig(selectedTarget);
    if (previewTargetKeyRef.current === selectedTarget.key) {
      if (savedConfigRef.current?.serializedConfig !== targetSavedConfig.serializedConfig) {
        savedConfigRef.current = targetSavedConfig;
      }
      return;
    }

    savedConfigRef.current = targetSavedConfig;
    setDraftConfig(selectedTarget.config);
  }, [restorePreviewSnapshot, selectedTarget]);

  useEffect(() => {
    if (settingsTab !== "appearance" || !selectedTarget || draftConfig) return;

    savedConfigRef.current = getTargetSavedConfig(selectedTarget);
    setDraftConfig(selectedTarget.config);
    setSaveState("idle");
  }, [draftConfig, selectedTarget, settingsTab]);

  const persistTargetConfig = useCallback(
    async (target: TrackerCardColorTarget, config: TrackerCardColorConfig) => {
      if (target.kind === "persona") {
        const updatedPersona = await updatePersonaTrackerCard.mutateAsync({
          id: target.id,
          trackerCardPaint: config,
        });
        return parseTrackerCardColorConfig(updatedPersona?.trackerCardColors);
      }

      const updatedCharacter = await updateCharacter.mutateAsync({
        id: target.id,
        trackerCardPaint: config,
      });
      const updatedCharacterData = isJsonRecord(updatedCharacter) ? parseCharacterData(updatedCharacter.data) : null;
      if (!updatedCharacterData) return config;
      const extensions = getCharacterExtensions(updatedCharacterData);
      return parseTrackerCardColorConfig(extensions.trackerCardColors);
    },
    [updateCharacter, updatePersonaTrackerCard],
  );

  const handleChange = (nextConfig: TrackerCardColorConfig) => {
    if (!selectedTarget) return;

    const cleanConfig = mergeTrackerCardPortraitFields(nextConfig, selectedTarget.config);
    const serializedConfig = serializeTrackerCardColorConfig(cleanConfig);
    const savedTargetConfig = getSavedConfigForTarget(selectedTarget);
    const matchesSavedConfig = serializedConfig === savedTargetConfig.serializedConfig;
    setTrackerCardColorPreview(selectedTarget.key, matchesSavedConfig ? null : serializedConfig);

    if (matchesSavedConfig) {
      previewTargetKeyRef.current = null;
    } else {
      previewTargetKeyRef.current = selectedTarget.key;
    }
    setSaveState("idle");
    setDraftConfig(cleanConfig);
  };

  const handleSave = useCallback(async () => {
    if (!selectedTarget || !draftConfig) return;

    const cleanConfig = mergeTrackerCardPortraitFields(draftConfig, selectedTarget.config);
    const serializedConfig = serializeTrackerCardColorConfig(cleanConfig);
    const savedTargetConfig = getSavedConfigForTarget(selectedTarget);

    if (serializedConfig === savedTargetConfig.serializedConfig) {
      previewTargetKeyRef.current = null;
      setDraftConfig(savedTargetConfig.config);
      setSaveState("idle");
      return;
    }

    setSaveState("saving");
    try {
      const persistedConfig = await persistTargetConfig(selectedTarget, cleanConfig);
      const persistedSerializedConfig = serializeTrackerCardColorConfig(persistedConfig);
      setTrackerCardColorPreview(selectedTarget.key, null);
      savedConfigRef.current = {
        key: selectedTarget.key,
        config: persistedConfig,
        serializedConfig: persistedSerializedConfig,
      };
      previewTargetKeyRef.current = null;
      setDraftConfig(persistedConfig);
      setSaveState("saved");
    } catch (error) {
      console.error("[TrackerCardColorSettings] Save failed:", error);
      setSaveState("error");
    }
  }, [draftConfig, getSavedConfigForTarget, persistTargetConfig, selectedTarget]);

  const handleRevert = useCallback(() => {
    if (!selectedTarget) return;

    const savedTargetConfig = getSavedConfigForTarget(selectedTarget);
    setTrackerCardColorPreview(selectedTarget.key, null);
    previewTargetKeyRef.current = null;
    setDraftConfig(savedTargetConfig.config);
    setSaveState("idle");
  }, [getSavedConfigForTarget, selectedTarget]);

  const saveMessage =
    saveState === "saving"
      ? localizeUi("game.ruleset.sheet.saving")
      : saveState === "error"
        ? localizeUi("ui.panels.ttsconfigcard.saveFailed")
        : hasUnsavedChanges
          ? localizeUi("ui.panels.trackercardcolorsettings.unsavedPreview")
          : saveState === "saved"
            ? localizeUi("chat.settings.inlineEditor.saved")
            : "";

  return (
    <div
      data-tracker-card-colors=""
      className="mt-2 flex flex-col gap-1.5 rounded-lg bg-[var(--background)]/36 p-1.5 ring-1 ring-[var(--border)]"
    >
      <div className="flex min-h-5 items-center justify-between gap-2 px-0.5">
        <span className="inline-flex min-w-0 items-center gap-1 text-[0.625rem] font-medium text-[var(--foreground)]">
          <Palette size="0.6875rem" className="text-[var(--primary)]" />
          {localizeUi("ui.panels.trackercardcolorsettings.cardColors")}
        </span>
        {saveMessage && (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 text-[0.5625rem] text-[var(--muted-foreground)]",
              saveState === "error" && "text-[var(--destructive)]",
              saveState === "saved" && "text-[var(--primary)]",
              hasUnsavedChanges && saveState !== "error" && "text-[var(--primary)]",
            )}
          >
            {saveState === "saving" ? (
              <Spinner size="sm" />
            ) : saveState === "error" ? (
              <TriangleAlert size="0.625rem" />
            ) : hasUnsavedChanges ? (
              <Palette size="0.625rem" />
            ) : (
              <CheckCircle2 size="0.625rem" />
            )}
            {saveMessage}
          </span>
        )}
      </div>

      {activeChatId && failed.length > 0 && <CardDetailsError onRetry={retryFailed} />}
      {activeChatId && (cardsLoading || gameStateLoadStatus === "loading") && (
        <p
          role="status"
          className="mari-chrome-text-muted rounded-md bg-[var(--secondary)]/42 px-2 py-2 text-[0.625rem] leading-relaxed"
        >
          {localizeUi("ui.panels.trackercardcolorsettings.loadingCurrentTrackerCards")}
        </p>
      )}
      {!activeChatId ? (
        <p className="rounded-md bg-[var(--secondary)]/42 px-2 py-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.trackercardcolorsettings.selectAChatToEditTrackerCardColors")}
        </p>
      ) : gameStateLoadStatus === "error" ? (
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-md bg-[var(--secondary)]/42 px-2 py-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
          <span>{localizeUi("ui.chat.agentsuitemodal.couldNotLoadTrackerData")}</span>
          <SettingsButton onClick={retryGameState}>{localizeUi("capabilities.actions.tryAgain")}</SettingsButton>
        </div>
      ) : gameStateLoadStatus === "loading" ? null : targets.length === 0 ? (
        !cardsLoading &&
        failed.length === 0 && (
          <p className="rounded-md bg-[var(--secondary)]/42 px-2 py-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
            {localizeUi("ui.panels.trackercardcolorsettings.noActivePersonaOrPresentCharacterIdsAreAvailable")}
          </p>
        )
      ) : (
        <>
          <div
            className="grid gap-1"
            title={
              hasUnsavedChanges
                ? localizeUi("ui.panels.trackercardcolorsettings.saveOrRevertBeforeChoosingAnotherCard")
                : undefined
            }
          >
            <span className="px-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.panels.imagestyleprofileseditor.editing")}
            </span>
            <Select
              value={selectedTargetKey}
              options={targets.map((target) => ({ value: target.key, label: target.optionLabel }))}
              onChange={setSelectedTargetKey}
              disabled={saveState === "saving" || hasUnsavedChanges}
              label={localizeUi("ui.panels.imagestyleprofileseditor.editing")}
              className="min-w-0 rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 py-1.5 text-[0.6875rem] text-[var(--foreground)] outline-none transition-shadow focus:ring-1 focus:ring-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-65"
            />
          </div>

          {selectedTarget && (
            <div className="flex min-w-0 items-center justify-end gap-1 px-0.5">
              <SettingsButton
                onClick={handleRevert}
                disabled={!hasUnsavedChanges || saveState === "saving"}
                title={localizeUi("ui.panels.trackercardcolorsettings.revertToPreviousSave")}
              >
                <RotateCcw size="0.75rem" />
                <span>{localizeUi("ui.panels.trackercardcolorsettings.revert")}</span>
              </SettingsButton>
              <SettingsButton
                onClick={() => void handleSave()}
                disabled={!hasUnsavedChanges || saveState === "saving"}
                variant="primary"
              >
                {saveState === "saving" ? <Spinner size="sm" /> : <Save size="0.75rem" />}
                <span>{localizeUi("ui.noodle.noodlehome.save")}</span>
              </SettingsButton>
            </div>
          )}

          {selectedTarget && draftConfig && (
            <TrackerCardColorControls
              value={draftConfig}
              onChange={handleChange}
              chatColors={selectedTarget.chatColors}
              entityLabel={selectedTarget.entityLabel}
              disabled={saveState === "saving"}
            />
          )}
        </>
      )}
    </div>
  );
}
