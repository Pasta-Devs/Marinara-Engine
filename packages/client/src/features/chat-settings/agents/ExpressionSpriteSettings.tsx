import { Image } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AvatarCrop } from "@marinara-engine/shared";
import { Select } from "../../../components/ui/Select";
import { Avatar } from "../../../components/ui/Avatar";
import { cn } from "../../../lib/utils";
import {
  AgentSettingsActionButton,
  AgentSettingsSegmentedControl,
  AgentSettingsToggle,
  SpriteRangeSlider,
} from "../../../components/chat/AgentSettingsControls";
import {
  SPRITE_DISPLAY_OPACITY_PERCENT_MAX,
  SPRITE_DISPLAY_OPACITY_PERCENT_MIN,
  SPRITE_DISPLAY_SCALE_PERCENT_MAX,
  SPRITE_DISPLAY_SCALE_PERCENT_MIN,
  hasSpriteDisplayMode,
  type SpriteDisplayMode,
} from "../../../components/chat/sprite-display-modes";

type SpriteOwnerKind = "character" | "persona";

interface ExpressionSpriteOwner {
  id: string;
  kind: SpriteOwnerKind;
  name: string;
  title: string | null;
  avatarPath: string | null;
  avatarCrop: AvatarCrop | null;
  active: boolean;
}

interface SpriteLayoutSubject {
  id: string;
  name: string;
}

interface ExpressionSpriteSettingsProps {
  chatId: string;
  /** Roleplay only: where the sprites stand, behind the messages or on the Visual Novel stage. */
  displayStyle?: "classic" | "visual-novel";
  onDisplayStyleChange?: (style: "classic" | "visual-novel") => void;
  /** Asked once after the Engine is added to a Classic roleplay: show the sprites on the stage? */
  stageOffer?: boolean;
  onAnswerStageOffer?: (useStage: boolean) => void;
  displayModes: readonly SpriteDisplayMode[];
  onToggleDisplayMode: (mode: SpriteDisplayMode) => void;
  expressionAvatarsEnabled: boolean;
  onToggleExpressionAvatars: () => void;
  onlyActiveSprites: boolean;
  onToggleOnlyActiveSprites?: () => void;
  ownerCount: number;
  ownersLoading: boolean;
  choicesLoading: boolean;
  owners: ExpressionSpriteOwner[];
  onOpenOwner: (kind: SpriteOwnerKind, id: string) => void;
  onToggleOwner: (id: string) => void;
  enabledOwnerCount: number;
  layoutSubjects: SpriteLayoutSubject[];
  selectedLayoutSubjectId: string | null;
  onSelectLayoutSubject: (id: string | null) => void;
  selectedLayoutSubjectHasOverride: boolean;
  onResetSelectedLayoutSubject: () => void;
  spriteArrangeMode: boolean;
  onToggleSpriteArrange?: () => void;
  hasCustomSpritePlacements: boolean;
  onResetSpritePlacements: () => void;
  spritePosition: "left" | "right";
  onSpritePositionChange: (position: "left" | "right") => void;
  expressionSpriteScalePercent: number;
  fullBodySpriteScalePercent: number;
  expressionSpriteOpacityPercent: number;
  fullBodySpriteOpacityPercent: number;
  onExpressionSpriteScaleChange: (value: number) => void;
  onFullBodySpriteScaleChange: (value: number) => void;
  onExpressionSpriteOpacityChange: (value: number) => void;
  onFullBodySpriteOpacityChange: (value: number) => void;
}

export function ExpressionSpriteSettings({
  chatId,
  displayStyle,
  onDisplayStyleChange,
  stageOffer = false,
  onAnswerStageOffer,
  displayModes,
  onToggleDisplayMode,
  expressionAvatarsEnabled,
  onToggleExpressionAvatars,
  onlyActiveSprites,
  onToggleOnlyActiveSprites,
  ownerCount,
  ownersLoading,
  choicesLoading,
  owners,
  onOpenOwner,
  onToggleOwner,
  enabledOwnerCount,
  layoutSubjects,
  selectedLayoutSubjectId,
  onSelectLayoutSubject,
  selectedLayoutSubjectHasOverride,
  onResetSelectedLayoutSubject,
  spriteArrangeMode,
  onToggleSpriteArrange,
  hasCustomSpritePlacements,
  onResetSpritePlacements,
  spritePosition,
  onSpritePositionChange,
  expressionSpriteScalePercent,
  fullBodySpriteScalePercent,
  expressionSpriteOpacityPercent,
  fullBodySpriteOpacityPercent,
  onExpressionSpriteScaleChange,
  onFullBodySpriteScaleChange,
  onExpressionSpriteOpacityChange,
  onFullBodySpriteOpacityChange,
}: ExpressionSpriteSettingsProps) {
  const { t: localizeUi } = useTranslation();

  return (
    <>
      {displayStyle && onDisplayStyleChange && stageOffer && onAnswerStageOffer ? (
        // Offered once, never forced: Classic hides sprites behind long replies, the stage doesn't.
        <div
          role="group"
          aria-labelledby={`sprite-stage-offer-${chatId}`}
          data-sprite-stage-offer
          className="space-y-2 rounded-lg bg-[var(--primary)]/10 px-3 py-2.5 ring-1 ring-[var(--primary)]/30"
        >
          <p id={`sprite-stage-offer-${chatId}`} className="text-[0.6875rem] font-semibold text-[var(--foreground)]">
            {localizeUi("ui.chat.expressionSprites.stageOfferTitle")}
          </p>
          <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
            {localizeUi("ui.chat.expressionSprites.stageOfferBody")}
          </p>
          <div className="flex flex-wrap gap-2">
            <AgentSettingsActionButton variant="primary" onClick={() => onAnswerStageOffer(true)}>
              {localizeUi("ui.chat.expressionSprites.stageOfferUse")}
            </AgentSettingsActionButton>
            <AgentSettingsActionButton onClick={() => onAnswerStageOffer(false)}>
              {localizeUi("ui.chat.expressionSprites.stageOfferKeep")}
            </AgentSettingsActionButton>
          </div>
        </div>
      ) : (
        displayStyle &&
        onDisplayStyleChange && (
          // QC Nov 28 p2 H3: Classic keeps the sprites behind the message stack, where the newest reply covers
          // them; Visual Novel gives them the stage. The choice was only in the chat's first setup.
          <div className="space-y-1.5 rounded-lg bg-[var(--background)]/75 px-3 py-2 ring-1 ring-[var(--border)]">
            <span className="block text-[0.6875rem] font-medium text-[var(--foreground)]">
              {localizeUi("chat.roleplayVn.displayStyle")}
            </span>
            <AgentSettingsSegmentedControl
              value={displayStyle}
              options={[
                { id: "classic", label: localizeUi("chat.roleplayVn.classic") },
                { id: "visual-novel", label: localizeUi("chat.roleplayVn.visualNovel") },
              ]}
              onChange={onDisplayStyleChange}
            />
            <p className="text-[0.625rem] text-[var(--muted-foreground)]">
              {displayStyle === "classic"
                ? localizeUi("ui.chat.expressionSprites.classicStyleHint")
                : localizeUi("ui.chat.expressionSprites.visualNovelStyleHint")}
            </p>
          </div>
        )
      )}

      <SpriteDisplayModeToggle modes={displayModes} onToggle={onToggleDisplayMode} />

      {onToggleOnlyActiveSprites && (
        <AgentSettingsToggle
          label={localizeUi("ui.chat.expressionSprites.onlyActive")}
          description={localizeUi("ui.chat.expressionSprites.onlyActiveDescription")}
          enabled={onlyActiveSprites}
          onToggle={onToggleOnlyActiveSprites}
        />
      )}

      <AgentSettingsToggle
        label={localizeUi("ui.chat.expressionsetupfields.expressionAvatars")}
        description={localizeUi("ui.chat.expressionsetupfields.replaceMessageAvatarsWithTheSelectedExpressionSprite")}
        enabled={expressionAvatarsEnabled}
        onToggle={onToggleExpressionAvatars}
      />

      {ownerCount === 0 ? (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.chatsettingsdrawer.addCharactersToThisChatOrChooseAPersona")}
        </p>
      ) : ownersLoading ? (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.chatsettingsdrawer.loadingSpriteOwners")}
        </p>
      ) : owners.length > 0 ? (
        <div className="space-y-1.5">
          {owners.map((owner) => (
            <div
              key={`${owner.kind}:${owner.id}`}
              className="flex items-center gap-2.5 rounded-lg bg-[var(--background)]/75 px-3 py-2 ring-1 ring-[var(--border)]"
            >
              <button
                type="button"
                onClick={() => onOpenOwner(owner.kind, owner.id)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-colors hover:opacity-80"
                title={
                  owner.kind === "persona"
                    ? localizeUi("ui.chat.chatsettingsdrawer.openPersona")
                    : localizeUi("ui.chat.chatsettingsdrawer.openCharacterCard")
                }
              >
                <Avatar
                  src={owner.avatarPath}
                  alt={owner.name}
                  crop={owner.avatarCrop}
                  size="lg"
                  loading="lazy"
                  fallbackFrameClassName={cn(
                    "mari-avatar-placeholder",
                    owner.kind === "persona"
                      ? "mari-avatar-placeholder--persona"
                      : "mari-avatar-placeholder--character",
                  )}
                  fallbackClassName="text-[0.625rem] font-bold"
                  fallback={owner.name[0]}
                />
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{owner.name}</span>
                  {owner.title && (
                    <span className="block truncate text-[0.625rem] italic text-[var(--muted-foreground)]">
                      {owner.title}
                    </span>
                  )}
                </div>
              </button>

              <SpriteToggleButton active={owner.active} onToggle={() => onToggleOwner(owner.id)} />
            </div>
          ))}
        </div>
      ) : choicesLoading ? (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.expressionsetupfields.checkingAddedCharactersForUploadedSprites")}
        </p>
      ) : (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.chatsettingsdrawer.noneOfTheAddedCharactersHaveUploadedSpritesYet")}
        </p>
      )}

      <p className="text-[0.625rem] text-[var(--muted-foreground)]">
        {localizeUi("ui.chat.chatsettingsdrawer.onlyAddedCharactersAndTheActivePersonaWithUploaded")}
      </p>

      {enabledOwnerCount > 0 && (
        <div className="rounded-lg bg-[var(--background)]/75 px-3 py-2 ring-1 ring-[var(--border)]">
          <div className="flex items-center gap-2">
            <Image size="0.75rem" className="text-[var(--muted-foreground)]" />
            <span className="flex-1 text-[0.6875rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.expressionsetupfields.spriteLayout")}
            </span>
            <AgentSettingsActionButton
              onClick={onToggleSpriteArrange}
              disabled={!onToggleSpriteArrange}
              variant={spriteArrangeMode ? "primary" : "default"}
            >
              {spriteArrangeMode
                ? localizeUi("lorebook.editor.batch.done")
                : localizeUi("ui.chat.chatsettingsdrawer.arrange")}
            </AgentSettingsActionButton>
            <AgentSettingsActionButton onClick={onResetSpritePlacements} disabled={!hasCustomSpritePlacements}>
              {localizeUi("ui.characters.charactercliptrimmodal.reset")}
            </AgentSettingsActionButton>
          </div>

          <div className="mt-2 flex flex-col gap-2 @lg:flex-row @lg:items-center">
            <label
              htmlFor={`sprite-layout-apply-to-${chatId}`}
              className="text-[0.625rem] font-medium text-[var(--muted-foreground)]"
            >
              {localizeUi("ui.chat.chatsettingsdrawer.spriteLayoutApplyTo")}
            </label>
            <Select
              id={`sprite-layout-apply-to-${chatId}`}
              label={localizeUi("ui.chat.chatsettingsdrawer.spriteLayoutApplyTo")}
              value={selectedLayoutSubjectId ?? ""}
              options={[
                { value: "", label: localizeUi("ui.chat.chatsettingsdrawer.spriteLayoutAll") },
                ...layoutSubjects.map((subject) => ({ value: subject.id, label: subject.name })),
              ]}
              onChange={(value) => onSelectLayoutSubject(value || null)}
              className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-[0.625rem] text-[var(--foreground)] outline-none transition-colors focus:border-[var(--primary)]/60"
            />
            {selectedLayoutSubjectId && (
              <AgentSettingsActionButton
                onClick={onResetSelectedLayoutSubject}
                disabled={!selectedLayoutSubjectHasOverride}
              >
                {localizeUi("ui.chat.chatsettingsdrawer.useAllSpriteLayoutSettings")}
              </AgentSettingsActionButton>
            )}
          </div>

          <div className="mt-2 flex items-center gap-2">
            <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
              {selectedLayoutSubjectId
                ? localizeUi("ui.chat.chatsettingsdrawer.characterSide")
                : localizeUi("ui.chat.chatsettingsdrawer.defaultSide")}
            </span>
            <div className="min-w-32 flex-1">
              <AgentSettingsSegmentedControl
                value={spritePosition}
                options={[
                  { id: "left", label: localizeUi("ui.chat.chatsettingsdrawer.left") },
                  { id: "right", label: localizeUi("ui.chat.chatsettingsdrawer.right") },
                ]}
                onChange={onSpritePositionChange}
              />
            </div>
          </div>

          <div className="mt-3 grid gap-3 @lg:grid-cols-2">
            <SpriteRangeSlider
              label={localizeUi("ui.chat.expressionsetupfields.expressionSize")}
              value={expressionSpriteScalePercent}
              min={SPRITE_DISPLAY_SCALE_PERCENT_MIN}
              max={SPRITE_DISPLAY_SCALE_PERCENT_MAX}
              step={5}
              suffix="%"
              onChange={onExpressionSpriteScaleChange}
            />
            <SpriteRangeSlider
              label={localizeUi("ui.chat.expressionsetupfields.fullBodySize")}
              value={fullBodySpriteScalePercent}
              min={SPRITE_DISPLAY_SCALE_PERCENT_MIN}
              max={SPRITE_DISPLAY_SCALE_PERCENT_MAX}
              step={5}
              suffix="%"
              onChange={onFullBodySpriteScaleChange}
            />
            <SpriteRangeSlider
              label={localizeUi("ui.chat.expressionsetupfields.expressionOpacity")}
              value={expressionSpriteOpacityPercent}
              min={SPRITE_DISPLAY_OPACITY_PERCENT_MIN}
              max={SPRITE_DISPLAY_OPACITY_PERCENT_MAX}
              step={5}
              suffix="%"
              onChange={onExpressionSpriteOpacityChange}
            />
            <SpriteRangeSlider
              label={localizeUi("ui.chat.expressionsetupfields.fullBodyOpacity")}
              value={fullBodySpriteOpacityPercent}
              min={SPRITE_DISPLAY_OPACITY_PERCENT_MIN}
              max={SPRITE_DISPLAY_OPACITY_PERCENT_MAX}
              step={5}
              suffix="%"
              onChange={onFullBodySpriteOpacityChange}
            />
          </div>

          <p className="mt-2 text-[0.5625rem] leading-relaxed text-[var(--muted-foreground)]">
            {localizeUi("ui.chat.chatsettingsdrawer.arrangeModeLetsYouDragSpritesAnywhereInThe")}
          </p>
        </div>
      )}
    </>
  );
}

/**
 * Sprite Source: Expressions, Full-body or both; the last one on can't be turned off. `variant="setup"` is the
 * add-agent window's look: no tooltips, and a button that can't be pressed fades.
 */
export function SpriteDisplayModeToggle({
  modes,
  onToggle,
  disabled = false,
  variant = "card",
}: {
  modes: readonly SpriteDisplayMode[];
  onToggle: (mode: SpriteDisplayMode) => void;
  disabled?: boolean;
  variant?: "card" | "setup";
}) {
  const { t: localizeUi } = useTranslation();
  const setup = variant === "setup";
  const options: Array<{ id: SpriteDisplayMode; label: string }> = [
    { id: "expressions", label: localizeUi("ui.chat.spritedisplaymodetoggle.expressions") },
    { id: "full-body", label: localizeUi("ui.chat.spritedisplaymodetoggle.fullBody") },
  ];

  return (
    <div
      role="group"
      aria-label={localizeUi("ui.chat.spritedisplaymodetoggle.spriteSource")}
      className="space-y-1.5 rounded-lg bg-[var(--background)]/75 px-3 py-2 ring-1 ring-[var(--border)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.6875rem] font-medium text-[var(--foreground)]">
          {localizeUi("ui.chat.spritedisplaymodetoggle.spriteSource")}
        </span>
        <span className="text-[0.5625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.spritedisplaymodetoggle.chooseOneOrBoth")}
        </span>
      </div>
      <div className="grid grid-cols-2 overflow-hidden rounded-md ring-1 ring-[var(--border)]">
        {options.map((option, index) => {
          const active = hasSpriteDisplayMode(modes, option.id);
          const isLastActive = active && modes.length === 1;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onToggle(option.id)}
              disabled={disabled || isLastActive}
              aria-pressed={active}
              className={cn(
                "min-w-0 px-2.5 py-1.5 text-[0.625rem] font-medium transition-colors",
                setup && "disabled:cursor-not-allowed disabled:opacity-60",
                index > 0 && "border-l border-[var(--border)]",
                active
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]",
                !setup && isLastActive && "cursor-not-allowed",
                disabled && "cursor-not-allowed opacity-60",
              )}
              title={
                setup
                  ? undefined
                  : isLastActive
                    ? localizeUi("ui.chat.spritedisplaymodetoggle.atLeastOneSpriteSourceMustStayEnabled")
                    : localizeUi("ui.chat.spritedisplaymodetoggle.value1Sprites", { value1: option.label })
              }
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SpriteToggleButton({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  const { t: localizeUi } = useTranslation();
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[0.625rem] font-medium transition-colors ring-1",
        active
          ? "bg-[var(--primary)]/10 text-[var(--primary)] ring-[var(--primary)]/30 hover:bg-[var(--primary)]/15"
          : "text-[var(--muted-foreground)] ring-[var(--border)] hover:bg-[var(--accent)]",
      )}
      title={
        active
          ? localizeUi("ui.chat.spritetogglebutton.disableSprite")
          : localizeUi("ui.chat.spritetogglebutton.enableSprite")
      }
    >
      <Image size="0.6875rem" />
      <span>{active ? localizeUi("ui.noodle.noodlehome.enabled") : localizeUi("ui.presets.sectionstab.enable")}</span>
    </button>
  );
}
