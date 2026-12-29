import { useState } from "react";
import { Check, ChevronDown, Circle, Image, Layers, MessageSquareText, Palette, Sparkles, Square } from "lucide-react";
import type {
  TrackerCardColorConfig,
  TrackerCardColorMode,
  TrackerCardPortraitStageBackground,
} from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import {
  getTrackerCardFinish,
  getTrackerCardPaintEnabled,
  getTrackerCardPaintOpacity,
  getTrackerCardPortraitStageBackground,
  normalizeTrackerCardColorMode,
  type TrackerCardFinish,
  type TrackerCardPaintColors,
  type TrackerCardPaintEnabled,
  type TrackerCardPaintOpacity,
} from "../../lib/tracker-card-colors";
import { ColorPicker } from "./ColorPicker";
import { Slider } from "./Slider";
import { SettingsButton } from "../panels/settings/SettingControls";
import { useTranslation as useUiTranslation } from "react-i18next";

export type TrackerCardColorEntityLabel = "Character" | "Persona";

interface TrackerCardColorControlsProps {
  value: TrackerCardColorConfig;
  onChange: (value: TrackerCardColorConfig) => void;
  chatColors: TrackerCardPaintColors;
  entityLabel: TrackerCardColorEntityLabel;
  disabled?: boolean;
}

const MODE_OPTIONS: Array<{
  mode: TrackerCardColorMode;
  label: string;
  icon: typeof Palette;
}> = [
  { mode: "default", label: "ui.ui.trackercardcolorcontrols.modeDefault", icon: Palette },
  { mode: "chat", label: "ui.ui.trackercardcolorcontrols.modeChat", icon: MessageSquareText },
  { mode: "custom", label: "ui.ui.trackercardcolorcontrols.modeCustom", icon: Sparkles },
];

const FINISH_OPTIONS: Array<{
  key: "materialBrightness" | "glowIntensity" | "contrastIntensity";
  label: string;
  title: string;
}> = [
  {
    key: "materialBrightness",
    label: "ui.ui.trackercardcolorcontrols.material",
    title: "ui.ui.trackercardcolorcontrols.materialTitle",
  },
  {
    key: "glowIntensity",
    label: "ui.ui.trackercardcolorcontrols.glow",
    title: "ui.ui.trackercardcolorcontrols.glowTitle",
  },
  {
    key: "contrastIntensity",
    label: "ui.ui.trackercardcolorcontrols.contrast",
    title: "ui.ui.trackercardcolorcontrols.contrastTitle",
  },
];

const FINISH_PRESETS: Array<{
  label: string;
  title: string;
  finish: TrackerCardFinish;
}> = [
  {
    label: "ui.ui.trackercardcolorcontrols.presetSoft",
    title: "ui.ui.trackercardcolorcontrols.presetSoftTitle",
    finish: { materialBrightness: 54, glowIntensity: 24, contrastIntensity: 58 },
  },
  {
    label: "ui.ui.trackercardcolorcontrols.presetCrisp",
    title: "ui.ui.trackercardcolorcontrols.presetCrispTitle",
    finish: { materialBrightness: 50, glowIntensity: 46, contrastIntensity: 64 },
  },
  {
    label: "ui.ui.trackercardcolorcontrols.presetVivid",
    title: "ui.ui.trackercardcolorcontrols.presetVividTitle",
    finish: { materialBrightness: 44, glowIntensity: 82, contrastIntensity: 86 },
  },
];

const PAINT_OPACITY_OPTIONS: Array<{
  key: keyof TrackerCardPaintOpacity;
  enabledKey: keyof TrackerCardPaintEnabled;
  colorKey: "nameColor" | "dialogueColor" | "boxColor";
  emptyText: string;
  label: string;
  title: string;
}> = [
  {
    key: "nameColorOpacity",
    enabledKey: "displayEnabled",
    colorKey: "nameColor",
    emptyText: "ui.ui.trackercardcolorcontrols.displayEmpty",
    label: "ui.ui.trackercardcolorcontrols.display",
    title: "ui.ui.trackercardcolorcontrols.displayTitle",
  },
  {
    key: "dialogueColorOpacity",
    enabledKey: "accentEnabled",
    colorKey: "dialogueColor",
    emptyText: "ui.ui.trackercardcolorcontrols.accentEmpty",
    label: "ui.ui.trackercardcolorcontrols.accent",
    title: "ui.ui.trackercardcolorcontrols.accentTitle",
  },
  {
    key: "boxColorOpacity",
    enabledKey: "surfaceEnabled",
    colorKey: "boxColor",
    emptyText: "ui.ui.trackercardcolorcontrols.surfaceEmpty",
    label: "ui.ui.trackercardcolorcontrols.surface",
    title: "ui.ui.trackercardcolorcontrols.surfaceTitle",
  },
];

const PORTRAIT_STAGE_BACKGROUND_OPTIONS: Array<{
  value: TrackerCardPortraitStageBackground;
  label: string;
  icon: typeof Palette;
  title: string;
}> = [
  {
    value: "ambient",
    label: "ui.ui.trackercardcolorcontrols.stageAmbient",
    icon: Layers,
    title: "ui.ui.trackercardcolorcontrols.stageAmbientTitle",
  },
  {
    value: "spotlight",
    label: "ui.ui.trackercardcolorcontrols.stageSpotlight",
    icon: Circle,
    title: "ui.ui.trackercardcolorcontrols.stageSpotlightTitle",
  },
  {
    value: "soft",
    label: "ui.ui.trackercardcolorcontrols.stageHaze",
    icon: Image,
    title: "ui.ui.trackercardcolorcontrols.stageHazeTitle",
  },
  {
    value: "plain",
    label: "ui.ui.trackercardcolorcontrols.stagePlain",
    icon: Square,
    title: "ui.ui.trackercardcolorcontrols.stagePlainTitle",
  },
];

function getDisplayStyle(value: string | null | undefined) {
  if (!value) {
    return {
      backgroundImage: "repeating-conic-gradient(var(--border) 0% 25%, transparent 0% 50%)",
      backgroundSize: "0.5rem 0.5rem",
    };
  }

  return value.includes("gradient(") ? { background: value } : { backgroundColor: value };
}

function getEffectiveColors(
  mode: TrackerCardColorMode,
  config: TrackerCardColorConfig,
  chatColors: TrackerCardPaintColors,
): TrackerCardPaintColors {
  if (mode === "custom") return config;
  if (mode === "chat") return chatColors;
  return {};
}

function hasPaintForChannel(colors: TrackerCardPaintColors, colorKey: "nameColor" | "dialogueColor" | "boxColor") {
  const hasDisplayPaint = !!colors.nameColor?.trim();
  const hasAccentPaint = !!colors.dialogueColor?.trim();
  const hasSurfacePaint = !!colors.boxColor?.trim();

  if (colorKey === "boxColor") return hasSurfacePaint;
  if (colorKey === "nameColor") return hasDisplayPaint || hasAccentPaint;
  return hasAccentPaint || hasDisplayPaint;
}

function getPaintOpacitySummary(opacity: TrackerCardPaintOpacity, enabled: TrackerCardPaintEnabled) {
  return [
    enabled.displayEnabled ? opacity.nameColorOpacity : "off",
    enabled.accentEnabled ? opacity.dialogueColorOpacity : "off",
    enabled.surfaceEnabled ? opacity.boxColorOpacity : "off",
  ].join("/");
}

function getChannelValueLabel(enabled: boolean, hasPaint: boolean, value: number) {
  if (!enabled) return "off";
  return hasPaint ? `${value}%` : "none";
}

function ChannelToggle({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <label
      className={cn(
        "inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full bg-[var(--background)] p-0.5 ring-1 ring-[var(--border)] transition-colors",
        checked && "bg-[var(--primary)]/22 ring-[var(--primary)]/40",
        disabled && "cursor-not-allowed opacity-55",
      )}
      title={localizeUi("ui.ui.modal.value1Value2", {
        value1: checked
          ? localizeUi("ui.panels.extensionsettings.disable")
          : localizeUi("ui.presets.sectionstab.enable"),
        value2: label,
      })}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        aria-label={localizeUi("ui.ui.channeltoggle.value1Channel", { value1: label })}
        className="peer sr-only"
      />
      <span className="h-3 w-3 rounded-full bg-[var(--muted-foreground)] transition-transform peer-checked:translate-x-3 peer-checked:bg-[var(--primary)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--primary)]/60 peer-disabled:cursor-not-allowed" />
    </label>
  );
}

export function TrackerCardColorControls({
  value,
  onChange,
  chatColors,
  entityLabel,
  disabled = false,
}: TrackerCardColorControlsProps) {
  const { t: localizeUi } = useUiTranslation();
  const config = value;
  const mode = normalizeTrackerCardColorMode(config.mode);
  const finish = getTrackerCardFinish(config, mode);
  const paintEnabled = getTrackerCardPaintEnabled(config);
  const paintOpacity = getTrackerCardPaintOpacity(config);
  const portraitStageBackground = getTrackerCardPortraitStageBackground(config);
  const effectiveColors = getEffectiveColors(mode, config, chatColors);
  const [collapsed, setCollapsed] = useState(false);
  const modeLabel =
    MODE_OPTIONS.find((option) => option.mode === mode)?.label ?? "ui.ui.trackercardcolorcontrols.modeChat";
  const portraitStageBackgroundLabel =
    PORTRAIT_STAGE_BACKGROUND_OPTIONS.find((option) => option.value === portraitStageBackground)?.label ??
    "ui.ui.trackercardcolorcontrols.stageAmbient";
  const paintOpacitySummary = getPaintOpacitySummary(paintOpacity, paintEnabled);

  const updateMode = (nextMode: TrackerCardColorMode) => {
    onChange({
      ...config,
      mode: nextMode,
      ...(nextMode === "custom" && {
        nameColor: config.nameColor || chatColors.nameColor || "",
        dialogueColor: config.dialogueColor || chatColors.dialogueColor || "",
        boxColor: config.boxColor || chatColors.boxColor || "",
      }),
    });
  };

  const updateCustomColor = (key: "nameColor" | "dialogueColor" | "boxColor", color: string) => {
    onChange({ ...config, mode: "custom", [key]: color });
  };

  const updateFinish = (key: "materialBrightness" | "glowIntensity" | "contrastIntensity", nextValue: number) => {
    onChange({ ...config, [key]: nextValue });
  };

  const updateFinishPreset = (nextFinish: TrackerCardFinish) => {
    onChange({ ...config, ...nextFinish });
  };

  const updatePaintOpacity = (key: keyof TrackerCardPaintOpacity, nextValue: number) => {
    onChange({ ...config, [key]: nextValue });
  };

  const updatePaintEnabled = (key: keyof TrackerCardPaintEnabled, enabled: boolean) => {
    onChange({ ...config, [key]: enabled });
  };

  const updatePortraitStageBackground = (nextBackground: TrackerCardPortraitStageBackground) => {
    onChange({ ...config, portraitStageBackground: nextBackground });
  };

  return (
    <div className={cn("rounded-xl border border-[var(--border)] bg-[var(--card)] p-2.5", disabled && "opacity-75")}>
      <button
        type="button"
        onClick={() => setCollapsed((open) => !open)}
        aria-expanded={!collapsed}
        title={
          collapsed
            ? localizeUi("ui.ui.trackercardcolorcontrols.expandTrackerCardColors")
            : localizeUi("ui.ui.trackercardcolorcontrols.collapseTrackerCardColors")
        }
        className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1 rounded-lg px-1 py-0.5 text-left transition-colors hover:bg-[var(--accent)]/20 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)]/60"
      >
        <h4 className="min-w-0 truncate text-xs font-semibold text-[var(--foreground)]">
          {localizeUi(
            entityLabel === "Persona"
              ? "ui.ui.trackercardcolorcontrols.personaCard"
              : "ui.ui.trackercardcolorcontrols.characterCard",
          )}
        </h4>
        <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
          <span
            className={cn("h-4 w-4 rounded ring-1 ring-[var(--border)]", !paintEnabled.displayEnabled && "opacity-35")}
            style={getDisplayStyle(effectiveColors.nameColor)}
          />
          <span
            className={cn("h-4 w-4 rounded ring-1 ring-[var(--border)]", !paintEnabled.accentEnabled && "opacity-35")}
            style={getDisplayStyle(effectiveColors.dialogueColor)}
          />
          <span
            className={cn("h-4 w-4 rounded ring-1 ring-[var(--border)]", !paintEnabled.surfaceEnabled && "opacity-35")}
            style={getDisplayStyle(effectiveColors.boxColor)}
          />
          <ChevronDown
            size="0.875rem"
            className={cn(
              "ml-0.5 text-[var(--muted-foreground)] transition-transform duration-150",
              collapsed && "-rotate-90",
            )}
          />
        </div>
        <p className="col-span-2 text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.ui.trackercardcolorcontrols.colorsSummary", {
            mode: localizeUi(modeLabel),
            stage: localizeUi(portraitStageBackgroundLabel),
            material: finish.materialBrightness,
            glow: finish.glowIntensity,
            contrast: finish.contrastIntensity,
          })}
        </p>
      </button>

      {!collapsed && (
        <div className="mt-2 space-y-2">
          <div className="grid gap-1.5 rounded-lg bg-[var(--secondary)]/65 p-1.5 ring-1 ring-[var(--border)]/40">
            <div className="grid min-w-0 gap-1">
              <span className="px-0.5 text-[0.5625rem] font-semibold uppercase text-[var(--muted-foreground)]">
                {localizeUi("ui.noodle.wizard.source")}
              </span>
              <div className="flex flex-wrap gap-1">
                {MODE_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const selected = option.mode === mode;
                  return (
                    <SettingsButton
                      key={option.mode}
                      onClick={() => updateMode(option.mode)}
                      disabled={disabled}
                      aria-pressed={selected}
                      className="flex-auto"
                    >
                      {selected ? <Check size="0.75rem" /> : <Icon size="0.75rem" />}
                      <span className="truncate">{localizeUi(option.label)}</span>
                    </SettingsButton>
                  );
                })}
              </div>
            </div>

            <div className="grid min-w-0 gap-1">
              <span className="px-0.5 text-[0.5625rem] font-semibold uppercase text-[var(--muted-foreground)]">
                {localizeUi("ui.ui.trackercardcolorcontrols.stage")}
              </span>
              <div className="flex flex-wrap gap-1">
                {PORTRAIT_STAGE_BACKGROUND_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const selected = option.value === portraitStageBackground;

                  return (
                    <SettingsButton
                      key={option.value}
                      title={localizeUi(option.title)}
                      onClick={() => updatePortraitStageBackground(option.value)}
                      disabled={disabled}
                      aria-pressed={selected}
                      className="flex-auto"
                    >
                      {selected ? <Check size="0.75rem" /> : <Icon size="0.75rem" />}
                      <span className="truncate">{localizeUi(option.label)}</span>
                    </SettingsButton>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid gap-1.5 rounded-lg bg-[var(--secondary)]/65 p-1.5 ring-1 ring-[var(--border)]/40">
            <div className="grid min-w-0 gap-1">
              <span className="px-0.5 text-[0.5625rem] font-semibold uppercase text-[var(--muted-foreground)]">
                {localizeUi("ui.ui.trackercardcolorcontrols.finish")}
              </span>
              <div className="flex flex-wrap gap-1">
                {FINISH_PRESETS.map((preset) => {
                  const selected =
                    finish.materialBrightness === preset.finish.materialBrightness &&
                    finish.glowIntensity === preset.finish.glowIntensity &&
                    finish.contrastIntensity === preset.finish.contrastIntensity;

                  return (
                    <SettingsButton
                      key={preset.label}
                      title={localizeUi(preset.title)}
                      onClick={() => updateFinishPreset(preset.finish)}
                      disabled={disabled}
                      aria-pressed={selected}
                      className="flex-auto"
                    >
                      {localizeUi(preset.label)}
                    </SettingsButton>
                  );
                })}
              </div>
            </div>

            <div className="grid min-w-0 gap-1">
              {FINISH_OPTIONS.map((option) => {
                const value = finish[option.key];
                return (
                  <label
                    key={option.key}
                    className="grid min-w-0 grid-cols-[3.45rem_minmax(0,1fr)_2rem] items-center gap-1.5 rounded-md bg-[var(--background)]/24 px-1.5 py-1 ring-1 ring-[var(--border)]/25"
                    title={localizeUi(option.title)}
                  >
                    <span className="truncate text-[0.5625rem] font-semibold text-[var(--foreground)]/80">
                      {localizeUi(option.label)}
                    </span>
                    <Slider
                      aria-label={localizeUi("ui.ui.customemojitagbutton.value1Value2", {
                        value1: localizeUi(option.label),
                        value2: localizeUi(option.title),
                      })}
                      title={localizeUi(option.title)}
                      min={0}
                      max={100}
                      value={value}
                      onChange={(next) => updateFinish(option.key, next)}
                      disabled={disabled}
                      className="h-1.5 w-full min-w-0 cursor-pointer"
                    />
                    <span className="justify-self-end font-mono text-[0.5625rem] tabular-nums text-[var(--muted-foreground)]">
                      {value}%
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {mode === "chat" && (
            <div className="grid gap-1.5 rounded-lg bg-[var(--secondary)]/55 p-1.5 ring-1 ring-[var(--border)]/35">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[0.5625rem] font-semibold uppercase text-[var(--muted-foreground)]">
                  {localizeUi("ui.ui.trackercardcolorcontrols.sourceStrength")}
                </span>
                <span className="font-mono text-[0.5625rem] tabular-nums text-[var(--muted-foreground)]">
                  {paintOpacitySummary}
                </span>
              </div>
              <div className="grid gap-1">
                {PAINT_OPACITY_OPTIONS.map((option) => {
                  const value = paintOpacity[option.key];
                  const channelEnabled = paintEnabled[option.enabledKey];
                  const hasSourcePaint = hasPaintForChannel(effectiveColors, option.colorKey);
                  const sliderEnabled = channelEnabled && hasSourcePaint;
                  return (
                    <div
                      key={option.key}
                      className="grid min-w-0 grid-cols-[minmax(5rem,auto)_minmax(0,1fr)_2.1rem] items-center gap-1 rounded-md bg-[var(--background)]/18 px-1 py-0.5"
                      title={
                        channelEnabled
                          ? localizeUi(option.title)
                          : localizeUi("ui.ui.trackercardcolorcontrols.value1ChannelIsOff", {
                              value1: localizeUi(option.label),
                            })
                      }
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="min-w-0 truncate text-[0.5625rem] text-[var(--muted-foreground)]">
                          {localizeUi(option.label)}
                        </span>
                        <ChannelToggle
                          checked={channelEnabled}
                          disabled={disabled}
                          label={localizeUi(option.label)}
                          onChange={(checked) => updatePaintEnabled(option.enabledKey, checked)}
                        />
                      </span>
                      <Slider
                        aria-label={localizeUi("ui.ui.customemojitagbutton.value1Value2", {
                          value1: localizeUi(option.label),
                          value2: localizeUi(option.title),
                        })}
                        title={localizeUi(option.title)}
                        min={0}
                        max={100}
                        value={sliderEnabled ? value : 0}
                        onChange={(next) => updatePaintOpacity(option.key, next)}
                        disabled={disabled || !sliderEnabled}
                        className="h-1.5 w-full min-w-0 cursor-pointer"
                      />
                      <span className="justify-self-end font-mono text-[0.5625rem] tabular-nums text-[var(--muted-foreground)]">
                        {getChannelValueLabel(channelEnabled, hasSourcePaint, value)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {mode === "custom" && (
            <div className="rounded-lg bg-[var(--secondary)]/55 p-1.5 ring-1 ring-[var(--border)]/35">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[0.5625rem] font-semibold uppercase text-[var(--muted-foreground)]">
                  {localizeUi("ui.ui.trackercardcolorcontrols.customPaint")}
                </span>
                <span className="font-mono text-[0.5625rem] tabular-nums text-[var(--muted-foreground)]">
                  {paintOpacitySummary}
                </span>
              </div>
              <div className="grid gap-1.5">
                {PAINT_OPACITY_OPTIONS.map((option) => {
                  const value = paintOpacity[option.key];
                  const channelEnabled = paintEnabled[option.enabledKey];
                  const hasCustomPaint = hasPaintForChannel(config, option.colorKey);
                  const sliderEnabled = channelEnabled && hasCustomPaint;
                  return (
                    <div
                      key={option.key}
                      className={cn(
                        "min-w-0 space-y-1.5 rounded-lg bg-[var(--background)]/25 p-1.5 ring-1 ring-[var(--border)]/30",
                        !channelEnabled && "bg-[var(--background)]/12 ring-[var(--border)]/18",
                        disabled && "pointer-events-none",
                      )}
                    >
                      <ColorPicker
                        value={config[option.colorKey] ?? ""}
                        onChange={(color) => updateCustomColor(option.colorKey, color)}
                        gradient
                        compact
                        label={localizeUi(option.label)}
                        emptyText={localizeUi(option.emptyText)}
                        helpText={localizeUi(option.title)}
                        headerAction={
                          <ChannelToggle
                            checked={channelEnabled}
                            disabled={disabled}
                            label={localizeUi(option.label)}
                            onChange={(checked) => updatePaintEnabled(option.enabledKey, checked)}
                          />
                        }
                      />
                      <label className="grid min-w-0 gap-1">
                        <span className="flex min-w-0 items-center justify-between gap-2 text-[0.5625rem] text-[var(--muted-foreground)]">
                          <span className="min-w-0 truncate">
                            {localizeUi(option.label)} {localizeUi("ui.ui.trackercardcolorcontrols.strength")}
                          </span>
                          <span className="shrink-0 font-mono tabular-nums">
                            {getChannelValueLabel(channelEnabled, hasCustomPaint, value)}
                          </span>
                        </span>
                        <Slider
                          aria-label={localizeUi("ui.ui.customemojitagbutton.value1Value2", {
                            value1: localizeUi(option.label),
                            value2: localizeUi(option.title),
                          })}
                          title={localizeUi(option.title)}
                          min={0}
                          max={100}
                          value={sliderEnabled ? value : 0}
                          onChange={(next) => updatePaintOpacity(option.key, next)}
                          disabled={disabled || !sliderEnabled}
                          className="h-1.5 w-full min-w-0 cursor-pointer"
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
