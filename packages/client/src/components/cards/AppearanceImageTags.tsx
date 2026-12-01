/**
 * The Appearance field's Prose | Image tags pair (#9605), shared by the card's
 * Appearance field and each Appearance alternative, so a later wardrobe outfit
 * can reuse it too. Image tags are the per-look twin of the card's Image
 * Appearance Override (#7053): sent to image models as written while ticked.
 */
import { useId } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";

import { cn } from "../../lib/utils";
import { SettingsCheckbox } from "../panels/settings/SettingControls";
import { Tabs } from "../ui/Tabs";

export type AppearanceTab = "prose" | "imageTags";

export type AppearanceImageTagsState = {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  value: string;
  onChange: (value: string) => void;
  /** Negative image tags (#10009), under the same checkmark. Empty tags above still fall back to Prose. */
  negative: string;
  onNegativeChange: (value: string) => void;
};

/** The tags replace Prose in image prompts. */
function positiveTagsInUse(state: Pick<AppearanceImageTagsState, "enabled" | "value">) {
  return state.enabled && state.value.trim() !== "";
}

/** Anything on the Image tags tab reaches image prompts: the tab's dot. */
export function imageTagsInUse(state: Pick<AppearanceImageTagsState, "enabled" | "value" | "negative">) {
  return positiveTagsInUse(state) || (state.enabled && state.negative.trim() !== "");
}

/** Typing into empty tags ticks the checkmark, or filled-in tags would silently do nothing. */
export function shouldAutoTick(state: Pick<AppearanceImageTagsState, "enabled" | "value">, next: string) {
  return !state.enabled && !state.value.trim() && next.trim() !== "";
}

/** The same for negatives, while both fields are empty; a tab someone filled and switched off stays off. */
export function shouldAutoTickNegative(
  state: Pick<AppearanceImageTagsState, "enabled" | "value" | "negative">,
  next: string,
) {
  return shouldAutoTick(state, next) && !state.negative.trim();
}

/** For setters that compose (the editors' drafts); a single-write owner checks `shouldAutoTick` itself. */
export function changeImageTags(state: AppearanceImageTagsState, next: string) {
  if (shouldAutoTick(state, next)) state.onToggle(true);
  state.onChange(next);
}

/** `changeImageTags` for the negative field. */
export function changeNegativeImageTags(state: AppearanceImageTagsState, next: string) {
  if (shouldAutoTickNegative(state, next)) state.onToggle(true);
  state.onNegativeChange(next);
}

/** The tab row; the checkmark sits at its end while the Image tags tab is open. */
export function AppearanceTabs({
  tab,
  onTabChange,
  state,
}: {
  tab: AppearanceTab;
  onTabChange: (tab: AppearanceTab) => void;
  state: AppearanceImageTagsState;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    // The shared Tabs underline and SettingsCheckbox paint with --primary, which stays on the default accent in the
    // editor while its newer controls follow the chrome accent; rescoped as MacroTextarea does.
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 [--primary:var(--marinara-editor-accent)]">
      <Tabs
        variant="underline"
        label={localizeUi("ui.cards.appearanceImageTags.tabs")}
        value={tab}
        onChange={onTabChange}
        className="min-w-0"
        items={[
          { id: "prose", label: localizeUi("ui.cards.appearanceImageTags.prose") },
          {
            id: "imageTags",
            label: localizeUi("ui.cards.appearanceImageTags.imageTags"),
            badge: imageTagsInUse(state) ? (
              <span
                aria-label={localizeUi("ui.cards.appearanceImageTags.inUse")}
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]"
              />
            ) : undefined,
          },
        ]}
      />
      {tab === "imageTags" && (
        <SettingsCheckbox
          label={localizeUi("ui.cards.appearanceImageTags.useForImagePrompts")}
          checked={state.enabled}
          onChange={state.onToggle}
          className="py-1"
        />
      )}
    </div>
  );
}

/** One line under the textarea saying who reads what is on screen. */
export function AppearanceTabHint({ tab, state }: { tab: AppearanceTab; state: AppearanceImageTagsState }) {
  const { t: localizeUi } = useUiTranslation();
  const key =
    tab === "prose"
      ? positiveTagsInUse(state)
        ? "ui.cards.appearanceImageTags.proseHintTagsInUse"
        : imageTagsInUse(state)
          ? "ui.cards.appearanceImageTags.proseHintNegativesOnly"
          : "ui.cards.appearanceImageTags.proseHint"
      : state.enabled
        ? "ui.characters.charactercardtab.imageAppearanceSubtitle"
        : "ui.cards.appearanceImageTags.imageTagsHintOff";
  return <p className="text-xs text-[var(--muted-foreground)]">{localizeUi(key)}</p>;
}

/**
 * The negative tags under the image tags (#10009), stacked like a style profile's
 * Positive / Negative pair. Its hint says where they go, since that differs per model.
 */
export function NegativeImageTagsField({
  enabled,
  value,
  onChange,
  label,
}: {
  enabled: boolean;
  value: string;
  onChange: (value: string) => void;
  /** The textarea's accessible name, e.g. an alternative's name. */
  label?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-[var(--muted-foreground)]">
        {localizeUi("ui.cards.appearanceImageTags.negativeTags")}
      </label>
      <textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={2}
        aria-label={label}
        placeholder={localizeUi("ui.cards.appearanceImageTags.negativeTagsPlaceholder")}
        className={cn(
          "w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm leading-relaxed outline-none placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20",
          !enabled && "opacity-60",
        )}
      />
      <p className="text-xs text-[var(--muted-foreground)]">
        {localizeUi("ui.cards.appearanceImageTags.negativeTagsHint")}
      </p>
    </div>
  );
}
