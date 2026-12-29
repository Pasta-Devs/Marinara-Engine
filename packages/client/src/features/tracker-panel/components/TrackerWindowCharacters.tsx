import { TrackerHeadTools, useReportTrackerEditing } from "../../../components/chat/tracker-drawer-tools";
import { useState } from "react";
import { Lock, Pencil, RefreshCw, Sparkles, Unlock } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PlayerStats, PresentCharacter } from "@marinara-engine/shared";
import { useUpdateAgent } from "../../../hooks/use-agents";
import type { GameStatePatchField } from "../../../hooks/use-game-state-patcher";
import { useUIStore, type TrackerDataPanelSection } from "../../../stores/ui.store";
import { cn } from "../../../lib/utils";
import { useFeaturedCharacterCards } from "../hooks/use-featured-character-cards";
import { useStatIcons } from "../hooks/use-stat-icons";
import { useTrackerMutations } from "../hooks/use-tracker-mutations";
import { useTrackerPanelModel } from "../hooks/use-tracker-panel-model";
import { getCharacterRowKey } from "../lib/character-tracker-data";
import { getSpriteExpressionForCharacter } from "../lib/sprite-expressions";
import { FeaturedCharacterTrackerCard } from "./character-card/FeaturedCharacterTrackerCard";
import { AddRowButton, EmptySection, SectionIconButton } from "./controls/SectionControls";
import { useTrackerLockContext } from "./TrackerLockContext";
import { TrackerPicturePicker } from "./TrackerPicturePicker";

const CHARACTER_SECTIONS: TrackerDataPanelSection[] = ["characters"];

/** The standard tracker window and its popped-out drawer share the panel's readable character cards. */
export function TrackerWindowCharacters({
  chatId,
  characters,
  patchField,
  patchPlayerStats,
  onRerunSingleTracker,
  isTrackerRetryBusy,
}: {
  chatId: string;
  characters: PresentCharacter[];
  patchField: (field: GameStatePatchField, value: unknown) => void;
  patchPlayerStats: (field: keyof PlayerStats, value: unknown) => void;
  onRerunSingleTracker: (agentType: string) => void;
  isTrackerRetryBusy: boolean;
}) {
  const { t } = useTranslation();
  const trackerPanelSide = useUIStore((state) => state.trackerPanelSide);
  const trackerPanelSizeProfile = useUIStore((state) => state.trackerPanelSizeProfile);
  const trackerStatDisplayMode = useUIStore((state) => state.trackerStatDisplayMode);
  const trackerPanelUseExpressionSprites = useUIStore((state) => state.trackerPanelUseExpressionSprites);
  const { lockMode, onSetLockMode } = useTrackerLockContext();
  // One Edit switch (as in the Tracker panel) instead of separate add and delete modes: in a window's title bar
  // every button costs title room. Editing shows the add and remove buttons on each card and Add character.
  const [editing, setEditing] = useState(false);
  useReportTrackerEditing(editing);
  const addMode = editing;
  const deleteMode = editing;
  const {
    activePersona,
    characterSpriteLookup,
    characterTrackerConfig,
    characterTrackerSettings,
    enabledAgentTypes,
    expressionSpritesEnabled,
    featuredCharacterCardKeys,
    resolveCardCharacterStatus,
    resolveSpriteCharacterId,
    spriteExpressions,
    trackerStatIconOverrides,
  } = useTrackerPanelModel({
    activeChatId: chatId,
    presentCharacters: characters,
    trackerPanelSectionOrder: CHARACTER_SECTIONS,
    trackerPanelUseExpressionSprites,
  });
  const resolveStatIcon = useStatIcons({
    activeChatId: chatId,
    trackerStatIconOverrides,
    activePersona,
    presentCharacters: characters,
    characterProfileColorsById: characterSpriteLookup.profileColorsById,
    resolveProfileCharacterId: resolveSpriteCharacterId,
  });
  const { removeFeaturedCharacterCard } = useFeaturedCharacterCards({
    activeChatId: chatId,
    featuredCharacterCardKeys,
  });
  const {
    addCharacter,
    removeCharacter,
    updateCharacter,
    generateAvatar,
    openPicturePicker,
    picturePicker,
    revertScenePortrait,
  } = useTrackerMutations({
    activeChatId: chatId,
    customFields: [],
    personaStats: [],
    personaPools: [],
    presentCharacters: characters,
    quests: [],
    patchField,
    patchPlayerStats,
    removeFeaturedCharacterCard,
    resolveCardCharacterStatus,
  });
  const updateAgent = useUpdateAgent();
  const autoGenerateAvatars = characterTrackerSettings.autoGenerateAvatars === true;
  const canGeneratePortraits = !!characterTrackerSettings.imageConnectionId;
  const toggleAutoGenerateAvatars = () => {
    if (!characterTrackerConfig) return;
    const nextSettings = { ...characterTrackerSettings };
    if (autoGenerateAvatars) delete nextSettings.autoGenerateAvatars;
    else nextSettings.autoGenerateAvatars = true;
    updateAgent.mutate({ id: characterTrackerConfig.id, settings: nextSettings });
  };
  const toggleEditing = () => {
    onSetLockMode?.(false);
    setEditing((value) => !value);
  };

  return (
    <div data-component="TrackerWindowCharacters">
      {/* The drawer or detached window already supplies the Present Characters heading. */}
      <TrackerHeadTools className="flex flex-wrap items-center justify-end gap-1 px-2 py-1">
        {enabledAgentTypes.has("character-tracker") && (
          <SectionIconButton
            onClick={() => onRerunSingleTracker("character-tracker")}
            disabled={isTrackerRetryBusy}
            title={t("ui.chat.combinedplayerpanel.reRunCharacterTrackerOnly")}
          >
            <RefreshCw size="0.75rem" className={cn(isTrackerRetryBusy && "animate-spin")} />
          </SectionIconButton>
        )}
        {characterTrackerConfig && (
          <SectionIconButton
            onClick={toggleAutoGenerateAvatars}
            disabled={updateAgent.isPending}
            pressed={autoGenerateAvatars}
            tone="feature"
            title={t(
              autoGenerateAvatars
                ? "ui.chat.characterspanel.autoGenerateAvatarsOn"
                : "ui.chat.characterspanel.autoGenerateAvatarsOff",
            )}
          >
            <Sparkles size="0.75rem" />
          </SectionIconButton>
        )}
        {onSetLockMode && (
          <SectionIconButton
            onClick={() => {
              setEditing(false);
              onSetLockMode(!lockMode);
            }}
            pressed={lockMode}
            title={t(
              lockMode ? "ui.chat.hudlockmodetoggle.exitHudLockMode" : "ui.chat.hudlockmodetoggle.enterHudLockMode",
            )}
          >
            {lockMode ? <Lock size="0.75rem" /> : <Unlock size="0.75rem" />}
          </SectionIconButton>
        )}
        <SectionIconButton
          onClick={toggleEditing}
          pressed={editing}
          title={t(editing ? "ui.trackerPanel.header.done" : "ui.trackerPanel.header.edit")}
        >
          <Pencil size="0.75rem" />
        </SectionIconButton>
        {editing && (
          <AddRowButton onClick={addCharacter} title={t("ui.trackerPanel.charactertrackerpanel.addCharacter")} />
        )}
      </TrackerHeadTools>
      {characters.length === 0 ? (
        <EmptySection>{t("ui.trackerPanel.charactertrackerpanel.noCharactersTracked")}</EmptySection>
      ) : (
        <div
          data-tracker-character-grid
          className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start gap-y-2 pb-1"
        >
          {characters.map((character, index) => {
            const spriteCharacterId = resolveSpriteCharacterId(character);
            const cardLookupStatus = resolveCardCharacterStatus(character).status;
            const cardLookupPending = cardLookupStatus === "pending" || cardLookupStatus === "error";
            return (
              <div key={`${chatId}-${getCharacterRowKey(characters, index)}`} className="@container min-w-0">
                <FeaturedCharacterTrackerCard
                  character={character}
                  spriteCharacterId={spriteCharacterId}
                  spriteExpression={
                    expressionSpritesEnabled
                      ? getSpriteExpressionForCharacter(spriteExpressions, character, spriteCharacterId)
                      : undefined
                  }
                  expressionSpritesEnabled={expressionSpritesEnabled}
                  characterPicture={
                    spriteCharacterId ? characterSpriteLookup.pictureById[spriteCharacterId] : undefined
                  }
                  profileColors={
                    spriteCharacterId ? characterSpriteLookup.profileColorsById[spriteCharacterId] : undefined
                  }
                  trackerPanelSide={trackerPanelSide}
                  trackerPanelSizeProfile={trackerPanelSizeProfile}
                  thoughtBubbleDisplay="inline"
                  dockedThoughtsAlwaysVisible
                  statDisplayMode={trackerStatDisplayMode}
                  resolveStatIcon={resolveStatIcon}
                  onUpdate={(updated) => updateCharacter(index, updated)}
                  onRemove={() => removeCharacter(index)}
                  characterIndex={index}
                  deleteMode={deleteMode}
                  addMode={addMode}
                  onUploadAvatar={cardLookupPending ? undefined : () => openPicturePicker(index)}
                  onGeneratePortrait={
                    canGeneratePortraits && !cardLookupPending
                      ? (includeOutfit) => generateAvatar(index, includeOutfit)
                      : undefined
                  }
                  onRevertScenePortrait={() => revertScenePortrait(index)}
                />
              </div>
            );
          })}
        </div>
      )}
      {picturePicker && <TrackerPicturePicker {...picturePicker} />}
    </div>
  );
}
