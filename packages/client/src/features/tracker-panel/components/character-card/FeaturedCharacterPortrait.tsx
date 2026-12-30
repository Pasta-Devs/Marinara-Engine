import { useState } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Eye, Loader2, Shirt, Undo2 } from "lucide-react";
import { clamp, type PresentCharacter } from "@marinara-engine/shared";
import { useCharacterSprites, type SpriteInfo } from "../../../../hooks/use-characters";
import {
  TRACKER_PORTRAIT_DEFAULT_FOCUS_X,
  TRACKER_PORTRAIT_DEFAULT_FOCUS_Y,
  TRACKER_PORTRAIT_DEFAULT_ZOOM,
  TRACKER_PORTRAIT_EXPRESSION_DEFAULT_FOCUS_Y,
  TRACKER_PORTRAIT_EXPRESSION_FOCUS_Y_MAX,
  TRACKER_PORTRAIT_MAX_ZOOM,
  TRACKER_PORTRAIT_MIN_ZOOM,
} from "../../lib/tracker-panel.constants";
import { getCharacterPortraitFallback } from "../../lib/character-tracker-data";
import { visibleText } from "../../lib/tracker-display";
import type { TrackerProfileSide } from "../../lib/tracker-profile-layout";
import { getCharacterExpressionHint, isSpriteLookupCharacterId, resolveSpriteUrl } from "../../lib/sprite-expressions";
import {
  TrackerPortraitStage,
  type TrackerPortraitStageAction,
  type TrackerPortraitStageMediaKind,
} from "../controls/TrackerPortraitStage";
import { useCharacterTrackerFieldOn } from "../TrackerLockContext";

export function FeaturedCharacterPortrait({
  character,
  spriteCharacterId,
  spriteExpression,
  expressionSpritesEnabled,
  characterPicture,
  outsideSide,
  onUploadAvatar,
  onGeneratePortrait,
  onRevertScenePortrait,
  onPortraitFocusChange,
}: {
  character: PresentCharacter;
  spriteCharacterId?: string | null;
  spriteExpression?: string;
  expressionSpritesEnabled: boolean;
  characterPicture?: string | null;
  outsideSide: TrackerProfileSide;
  onUploadAvatar?: () => void;
  /** Set when the Character Tracker has an image connection. */
  onGeneratePortrait?: (includeOutfit: boolean) => Promise<void>;
  onRevertScenePortrait?: () => void;
  onPortraitFocusChange: (focusX: number, focusY: number, zoom: number) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const fieldOn = useCharacterTrackerFieldOn();
  const [generating, setGenerating] = useState<"look" | "outfit" | null>(null);
  const resolvedSpriteCharacterId =
    expressionSpritesEnabled && isSpriteLookupCharacterId(spriteCharacterId) ? (spriteCharacterId ?? null) : null;
  const expression = expressionSpritesEnabled
    ? getCharacterExpressionHint(character, spriteExpression, {
        allowMood: fieldOn("mood"),
        allowThoughts: fieldOn("thoughts"),
      })
    : null;
  const { data: sprites } = useCharacterSprites(resolvedSpriteCharacterId);
  const spriteUrl = expression ? resolveSpriteUrl(sprites as SpriteInfo[] | undefined, expression) : null;
  const scenePortrait =
    typeof character.scenePortraitPath === "string" && character.scenePortraitPath.trim()
      ? character.scenePortraitPath.trim()
      : null;
  const media = spriteUrl ?? scenePortrait ?? characterPicture ?? character.avatarPath ?? null;
  const mediaKind: TrackerPortraitStageMediaKind | null = spriteUrl ? "expression" : media ? "art" : null;
  const canEditPortrait = !spriteUrl;
  const canRevertScenePortrait = canEditPortrait && Boolean(scenePortrait) && Boolean(onRevertScenePortrait);
  const defaultPortraitFocusY =
    mediaKind === "expression" ? TRACKER_PORTRAIT_EXPRESSION_DEFAULT_FOCUS_Y : TRACKER_PORTRAIT_DEFAULT_FOCUS_Y;
  const portraitFocusYMax = mediaKind === "expression" ? TRACKER_PORTRAIT_EXPRESSION_FOCUS_Y_MAX : 100;
  const portraitFocusX = clamp(
    typeof character.portraitFocusX === "number" ? character.portraitFocusX : TRACKER_PORTRAIT_DEFAULT_FOCUS_X,
    0,
    100,
  );
  const portraitFocusY = clamp(
    typeof character.portraitFocusY === "number" ? character.portraitFocusY : defaultPortraitFocusY,
    0,
    portraitFocusYMax,
  );
  const portraitZoom = clamp(
    typeof character.portraitZoom === "number" ? character.portraitZoom : TRACKER_PORTRAIT_DEFAULT_ZOOM,
    TRACKER_PORTRAIT_MIN_ZOOM,
    TRACKER_PORTRAIT_MAX_ZOOM,
  );
  const setPortraitFocus = (nextFocusX: number, nextFocusY: number, nextZoom: number) =>
    onPortraitFocusChange(
      clamp(Math.round(nextFocusX), 0, 100),
      clamp(Math.round(nextFocusY), 0, portraitFocusYMax),
      Math.round(clamp(nextZoom, TRACKER_PORTRAIT_MIN_ZOOM, TRACKER_PORTRAIT_MAX_ZOOM) * 100) / 100,
    );
  const characterName = visibleText(
    character.name,
    localizeUi("ui.trackerPanel.charactertrackercard.unnamedCharacter"),
  );
  const generatePortrait = (mode: "look" | "outfit") => {
    if (!onGeneratePortrait || generating) return;
    setGenerating(mode);
    void onGeneratePortrait(mode === "outfit").finally(() => setGenerating(null));
  };
  const portraitActions: TrackerPortraitStageAction[] = [];
  if (canEditPortrait && onGeneratePortrait) {
    const modes =
      typeof character.outfit === "string" && character.outfit.trim()
        ? (["look", "outfit"] as const)
        : (["look"] as const);
    for (const mode of modes) {
      const Icon = generating === mode ? Loader2 : mode === "look" ? Eye : Shirt;
      portraitActions.push({
        key: mode,
        icon: <Icon size="0.75rem" className={generating === mode ? "animate-spin" : undefined} />,
        onClick: () => generatePortrait(mode),
        title: localizeUi(
          mode === "look"
            ? "ui.trackerPanel.featuredcharacterportrait.newPortraitFromLook"
            : "ui.trackerPanel.featuredcharacterportrait.newPortraitFromLookAndOutfit",
        ),
        disabled: !!generating,
      });
    }
  }
  if (canRevertScenePortrait && onRevertScenePortrait) {
    portraitActions.push({
      key: "revert",
      icon: <Undo2 size="0.75rem" />,
      onClick: onRevertScenePortrait,
      title: localizeUi("ui.trackerPanel.featuredcharacterportrait.revertToCardPortrait"),
      disabled: !!generating,
    });
  }

  return (
    <TrackerPortraitStage
      accessibleLabel={
        media
          ? localizeUi("ui.trackerPanel.charactertrackercard.portrait", { name: characterName })
          : localizeUi("ui.trackerPanel.charactertrackercard.portraitPlaceholder", { name: characterName })
      }
      media={media}
      mediaKind={mediaKind}
      outsideSide={outsideSide}
      frameTone="featured"
      placeholder={getCharacterPortraitFallback(character, { allowEmoji: fieldOn("emoji") })}
      placeholderVariant="avatar"
      uploadAction={
        canEditPortrait && onUploadAvatar
          ? {
              ariaLabel: media
                ? localizeUi("ui.trackerPanel.charactertrackercard.changeArtOf", { name: characterName })
                : localizeUi("ui.trackerPanel.charactertrackercard.uploadArtOf", { name: characterName }),
              onClick: onUploadAvatar,
              title: media
                ? localizeUi("ui.trackerPanel.charactertrackercard.changeArt")
                : localizeUi("ui.trackerPanel.charactertrackercard.uploadArt"),
            }
          : undefined
      }
      actions={portraitActions.length > 0 ? portraitActions : undefined}
      view={{
        defaultY: defaultPortraitFocusY,
        onChange: setPortraitFocus,
        x: portraitFocusX,
        y: portraitFocusY,
        zoom: portraitZoom,
      }}
    />
  );
}
