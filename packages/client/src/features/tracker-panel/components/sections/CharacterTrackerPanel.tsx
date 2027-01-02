import type { ReactNode } from "react";
import { Users } from "lucide-react";
import type { PresentCharacter } from "@marinara-engine/shared";
import type {
  TrackerPanelSide,
  TrackerPanelSizeProfile,
  TrackerStatDisplayMode,
  TrackerThoughtBubbleDisplay,
} from "../../../../stores/ui.store";
import { cn } from "../../../../lib/utils";
import type { StatIconLookup } from "../../hooks/use-stat-icons";
import { getCharacterFeatureKey, getCharacterRowKey } from "../../lib/character-tracker-data";
import { getSpriteExpressionForCharacter } from "../../lib/sprite-expressions";
import type { TrackerProfileColors } from "../../lib/tracker-profile-style";
import { AddRowButton, EmptySection, SectionHeader, TRACKER_SECTION_SHELL_CLASS } from "../controls/SectionControls";
import { TRACKER_PROFILE_NAMEPLATE_ICON_BUTTON_CLASS } from "../controls/TrackerProfileNameplate";
import { CharacterTrackerCard } from "../character-card/CharacterTrackerCard";
import { FeaturedCharacterTrackerCard } from "../character-card/FeaturedCharacterTrackerCard";
import { RpNpcVoicePicker, useRpNpcVoicesAvailable } from "../../../../components/chat/RpNpcVoicePicker";
import { useTranslation as useUiTranslation } from "react-i18next";

const COMPACT_CHARACTER_GHOST_SLOT_CLASS =
  "pointer-events-none relative hidden min-h-0 self-stretch overflow-hidden rounded-md border border-[color-mix(in_srgb,var(--border)_28%,transparent)] bg-[var(--tracker-panel-card-background,linear-gradient(135deg,color-mix(in_srgb,var(--card)_18%,transparent),color-mix(in_srgb,var(--background)_12%,transparent)_48%,transparent))] opacity-55 shadow-[inset_0_1px_0_color-mix(in_srgb,var(--foreground)_3%,transparent),inset_0_-1px_0_color-mix(in_srgb,var(--background)_18%,transparent)] @min-[260px]:block before:pointer-events-none before:absolute before:left-0 before:right-2 before:top-0.5 before:h-5 before:rounded-l-[4px] before:rounded-r-[2px] before:bg-[linear-gradient(180deg,color-mix(in_srgb,var(--background)_78%,var(--card)_22%),color-mix(in_srgb,var(--card)_42%,transparent))] before:opacity-65 after:pointer-events-none after:absolute after:inset-1 after:rounded-[4px] after:bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--border)_12%,transparent)_0_1px,transparent_1px_7px)] after:opacity-35";
const COMPACT_CHARACTER_CARD_SLOT_CLASS =
  "flex min-h-0 h-full flex-col [&>*:first-child]:h-auto [&>*:first-child]:flex-1";
const CHARACTER_CARD_RENDER_CONTAINMENT_CLASS = "[content-visibility:auto] [contain-intrinsic-size:10rem]";

export function CharacterTrackerPanel({
  activeChatId,
  characters,
  featuredCharacterCards,
  spriteExpressions,
  expressionSpritesEnabled,
  characterPictures,
  characterProfileColors,
  resolveSpriteCharacterId,
  trackerPanelSide,
  trackerPanelSizeProfile,
  thoughtBubbleDisplay,
  statDisplayMode,
  resolveStatIcon,
  dockedThoughtsAlwaysVisible,
  onUpdateCharacter,
  onRemoveCharacter,
  onAddCharacter,
  onToggleFeatured,
  onUploadAvatar,
  onGeneratePortrait,
  onRevertScenePortrait,
  isCardLookupPending,
  isNpc,
  deleteMode,
  addMode,
  action,
  collapsed = false,
  onToggleCollapsed,
}: {
  activeChatId: string;
  characters: PresentCharacter[];
  featuredCharacterCards: Set<string>;
  spriteExpressions: Record<string, string>;
  expressionSpritesEnabled: boolean;
  characterPictures: Record<string, string>;
  characterProfileColors: Record<string, TrackerProfileColors>;
  resolveSpriteCharacterId: (character: PresentCharacter) => string | null;
  trackerPanelSide: TrackerPanelSide;
  trackerPanelSizeProfile: TrackerPanelSizeProfile;
  thoughtBubbleDisplay: TrackerThoughtBubbleDisplay;
  statDisplayMode: TrackerStatDisplayMode;
  resolveStatIcon: StatIconLookup;
  dockedThoughtsAlwaysVisible: boolean;
  onUpdateCharacter: (index: number, character: PresentCharacter) => void;
  onRemoveCharacter: (index: number) => void;
  onAddCharacter: () => void;
  onToggleFeatured: (key: string) => void;
  onUploadAvatar: (index: number) => void;
  onGeneratePortrait?: (index: number, includeOutfit: boolean) => Promise<void>;
  onRevertScenePortrait?: (index: number) => void;
  isCardLookupPending?: (character: PresentCharacter) => boolean;
  isNpc?: (character: PresentCharacter) => boolean;
  deleteMode: boolean;
  addMode: boolean;
  action?: ReactNode;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const voicesAvailable = useRpNpcVoicesAvailable(activeChatId);
  const renderCharacterCards = () => {
    if (characters.length === 0) {
      return (
        <div className="p-1">
          <EmptySection>{localizeUi("ui.trackerPanel.charactertrackerpanel.noCharactersTracked")}</EmptySection>
        </div>
      );
    }

    const characterEntries = characters.map((character, index) => {
      const cardKey = getCharacterFeatureKey(character, index);
      const spriteCharacterId = resolveSpriteCharacterId(character);
      return {
        character,
        cardKey,
        spriteCharacterId,
        cardLookupPending: isCardLookupPending?.(character) ?? false,
        characterPicture: spriteCharacterId ? characterPictures[spriteCharacterId] : undefined,
        profileColors: spriteCharacterId ? characterProfileColors[spriteCharacterId] : undefined,
        featured: featuredCharacterCards.has(cardKey),
        index,
      };
    });
    const featuredEntries = characterEntries.filter((entry) => entry.featured);
    const compactEntries = characterEntries.filter((entry) => !entry.featured);
    const getCharacterEntryKey = (entry: (typeof characterEntries)[number]) =>
      `${activeChatId}-${getCharacterRowKey(characters, entry.index)}`;
    const useCompactCardColumns = trackerPanelSizeProfile !== "compact";
    const shouldRenderCompactGhostSlot = useCompactCardColumns && compactEntries.length % 2 === 1;
    const renderCompactCharacterCard = (entry: (typeof characterEntries)[number]) => (
      <div
        key={getCharacterEntryKey(entry)}
        className={cn(COMPACT_CHARACTER_CARD_SLOT_CLASS, CHARACTER_CARD_RENDER_CONTAINMENT_CLASS)}
      >
        <CharacterTrackerCard
          character={entry.character}
          characterPicture={entry.characterPicture}
          profileColors={entry.profileColors}
          trackerPanelSizeProfile={trackerPanelSizeProfile}
          statDisplayMode={statDisplayMode}
          resolveStatIcon={resolveStatIcon}
          onUpdate={(updated) => onUpdateCharacter(entry.index, updated)}
          onRemove={() => onRemoveCharacter(entry.index)}
          characterIndex={entry.index}
          deleteMode={deleteMode}
          addMode={addMode}
          onToggleFeatured={() => onToggleFeatured(entry.cardKey)}
          voiceControl={
            voicesAvailable && isNpc?.(entry.character) ? (
              <RpNpcVoicePicker
                chatId={activeChatId}
                target={entry.character}
                iconClassName={TRACKER_PROFILE_NAMEPLATE_ICON_BUTTON_CLASS}
              />
            ) : undefined
          }
          onUploadAvatar={entry.cardLookupPending ? undefined : () => onUploadAvatar(entry.index)}
        />
      </div>
    );
    const renderFeaturedCharacterCard = (entry: (typeof characterEntries)[number]) => (
      <div key={getCharacterEntryKey(entry)} className={CHARACTER_CARD_RENDER_CONTAINMENT_CLASS}>
        <FeaturedCharacterTrackerCard
          character={entry.character}
          spriteCharacterId={entry.spriteCharacterId}
          spriteExpression={
            expressionSpritesEnabled
              ? getSpriteExpressionForCharacter(spriteExpressions, entry.character, entry.spriteCharacterId)
              : undefined
          }
          expressionSpritesEnabled={expressionSpritesEnabled}
          characterPicture={entry.characterPicture}
          profileColors={entry.profileColors}
          trackerPanelSide={trackerPanelSide}
          trackerPanelSizeProfile={trackerPanelSizeProfile}
          thoughtBubbleDisplay={thoughtBubbleDisplay}
          statDisplayMode={statDisplayMode}
          resolveStatIcon={resolveStatIcon}
          dockedThoughtsAlwaysVisible={dockedThoughtsAlwaysVisible}
          onUpdate={(updated) => onUpdateCharacter(entry.index, updated)}
          onRemove={() => onRemoveCharacter(entry.index)}
          characterIndex={entry.index}
          deleteMode={deleteMode}
          addMode={addMode}
          onToggleFeatured={() => onToggleFeatured(entry.cardKey)}
          voiceControl={
            voicesAvailable && isNpc?.(entry.character) ? (
              <RpNpcVoicePicker
                chatId={activeChatId}
                target={entry.character}
                iconClassName={TRACKER_PROFILE_NAMEPLATE_ICON_BUTTON_CLASS}
              />
            ) : undefined
          }
          onUploadAvatar={entry.cardLookupPending ? undefined : () => onUploadAvatar(entry.index)}
          onGeneratePortrait={
            onGeneratePortrait && !entry.cardLookupPending
              ? (includeOutfit) => onGeneratePortrait(entry.index, includeOutfit)
              : undefined
          }
          onRevertScenePortrait={onRevertScenePortrait ? () => onRevertScenePortrait(entry.index) : undefined}
        />
      </div>
    );

    return (
      <div className="space-y-1">
        {featuredEntries.map(renderFeaturedCharacterCard)}
        {compactEntries.length > 0 && (
          <div
            className={cn(
              "grid auto-rows-auto grid-cols-1 items-stretch gap-1 px-1 pb-1",
              useCompactCardColumns && "@min-[260px]:grid-cols-2",
              featuredEntries.length === 0 && "pt-1",
            )}
          >
            {compactEntries.map(renderCompactCharacterCard)}
            {shouldRenderCompactGhostSlot && <div aria-hidden="true" className={COMPACT_CHARACTER_GHOST_SLOT_CLASS} />}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      className={cn(TRACKER_SECTION_SHELL_CLASS, "group/characters")}
      aria-label={localizeUi("navigation.topbar.characters")}
    >
      <SectionHeader
        icon={<Users size="0.6875rem" />}
        title={localizeUi("ui.trackerPanel.charactertrackerpanel.presentCharacters")}
        action={action}
        addAction={
          addMode ? (
            <AddRowButton
              title={localizeUi("ui.trackerPanel.charactertrackerpanel.addCharacter")}
              onClick={onAddCharacter}
              className="rounded-sm"
            />
          ) : undefined
        }
        collapsed={collapsed}
        onToggle={onToggleCollapsed}
      />

      {!collapsed && renderCharacterCards()}
    </section>
  );
}
