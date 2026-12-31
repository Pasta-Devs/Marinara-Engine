import "./styles/chat-background-overlays.css";
import { useRefreshLocalContext } from "./hooks/use-connections";
import { useMigrateFeatureModels } from "./hooks/use-connection-accounts";
import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { APP_VERSION, escapeRegExp, escapeXmlAttribute } from "@marinara-engine/shared";
import { CustomThemeInjector } from "./components/layout/CustomThemeInjector";
import { TapTimings } from "./components/layout/TapTimings";
import { SPLIT_PANE } from "./lib/split-view-env";
import { ThemeSafetyHost } from "./components/layout/ThemeSafetyHost";
import { useThemeSafetyStore } from "./lib/theme-safety";
import { applyAccessibilityCss } from "./lib/accessibility-css";
import { removeRootVar, setRootVar } from "./lib/root-vars";
import { useThemeChatHooks } from "./hooks/use-chat-theme";
import { ServerConsoleHost } from "./components/layout/ServerConsoleHost";
import { UiStyleOverridesInjector } from "./components/layout/UiStyleOverridesInjector";
import { PersonalExtensionInjector } from "./components/layout/PersonalExtensionInjector";
import { ModelDownloadModal } from "./components/modals/ModelDownloadModal";
import { WhatsNewModal } from "./components/modals/WhatsNewModal";
import { ServerRestartModal } from "./components/modals/ServerRestartModal";
import { useRestartSheetFromOtherTabs } from "./hooks/use-server-restart";
import { StorageMigrationNoticeModal } from "./components/modals/StorageMigrationNoticeModal";
import { SeasonalGreetingModal } from "./components/modals/SeasonalGreetingModal";
import { AiBasicsOffer } from "./components/onboarding/AiBasicsOffer";
import { AppDialogRenderer } from "./components/ui/AppDialogRenderer";
import { DelayedFallback } from "./components/ui/DelayedFallback";
import { Spinner } from "./components/ui/Spinner";
import { ChibiProfessorMariEasterEgg } from "./components/ui/ChibiProfessorMariEasterEgg";
import { AppBannerHost } from "./components/layout/AppBannerHost";
import { APP_BANNER_BOTTOM_VARIABLE } from "./components/ui/AppBanner";
import { AgentUpdatePrompter } from "./components/agents/AgentUpdatePrompter";
import { AppChannelUpdatePrompt } from "./components/panels/settings/PhoneChannelSettings";
import { Toaster, toast } from "sonner";
import { i18n } from "./localization/i18n";
import { isTouchDevice } from "./lib/touch-device";
import { startThingsToTrySync, THINGS_TO_TRY_SETTINGS_PATH } from "./lib/things-to-try-progress";
import {
  getDefaultAppAccentColor,
  getVisualStyleDefaultAccent,
  getDefaultAppBackgroundColor,
  getDefaultChatChromeTextColor,
  isMobileShellViewport,
  MOBILE_SHELL_MEDIA_QUERY,
  useUIStore,
  selectChatChromeTextColor,
  schemeForTime,
} from "./stores/ui.store";
import { useOverhaulLook, useOverhaulStore } from "./stores/overhaul.store";
import { loadOverhaulStyles } from "./lib/overhaul-styles";
import { normalizeUiStyleOverride } from "./lib/ui-style-overrides";
import { useSidecarStore } from "./stores/sidecar.store";
import { useDialogStore } from "./stores/dialog.store";
import { useRefreshOnReturn } from "./hooks/use-refresh-on-return";
import { useChatStore } from "./stores/chat.store";
import { useFloatingWindowStore } from "./stores/floating-window.store";
import { useMobileChatSettingsNav } from "./features/chat-settings/mobile-nav";
import { useChatSettingsSubpage } from "./features/chat-settings/subpage";
import { useProviderPermissionStore } from "./stores/provider-permission.store";
import { accentMotion, createAccentClock, gradientAccentAt, solidAccentAt } from "./lib/accent-animation";
import { api, requestTimeoutSignal } from "./lib/api-client";
import {
  forceRefreshSpa,
  getMissingScriptRecovery,
  reloadBrowser,
  subscribeMissingScriptRecovery,
} from "./lib/browser-runtime";
import { describeRenderError, isPageUnloading, recordClientError } from "./lib/client-runtime-diagnostics";
import { showAppUpdatePrompt } from "./lib/app-update-prompt";
import { UI_PERSISTENCE_HOST_COPY } from "./lib/ui-persistence";
import { formatRuntimeBuild, getServerRuntimeBuild, isRuntimeBuildCurrent } from "./lib/runtime-build";
import {
  getCssColorFallback,
  getCssGradientColorStops,
  isCssGradient,
  paintSrgbColor,
  RAINBOW_GRADIENT_PRESET,
} from "./lib/css-colors";
import { normalizeThemeCss, themeShowsInScheme } from "./lib/theme-css";
import { syncChatAddress } from "./lib/chat-insights";
import {
  CHAT_WIDGET_COLOR_PROPERTIES,
  getChatWidgetColorRoles,
  getChatWidgetColorStyle,
} from "./lib/chat-widget-colors";
import { holdChatWidgetTextLeaves } from "./lib/chat-widget-text-leaves";
import { getChatWidgetFontFamily, stripFontFamilyQuotes, toCssFontFamilyValue } from "./lib/font-family";
import { useLegacyThemeMigration, useThemes } from "./hooks/use-themes";
import { useSettingsSync } from "./hooks/use-settings-sync";
import { useFirstStartTerms } from "./hooks/use-first-start-terms";
import { useStorageMigrationNotice } from "./hooks/use-storage-migration-notice";
import { useSeasonalTheme } from "./hooks/use-seasonal-theme";
import { useCustomNotificationSoundStatus } from "./hooks/use-custom-notification-sound";
import { useReducedAmbientEffects, useReducedMotionSetting } from "./hooks/use-reduced-ambient-effects";
import { installLongTaskWarner } from "./lib/perf-diagnostics";
import { getStoreBackLayers, watchLibraryHubReturn } from "./lib/back-layers";
import { initBackNavigation, syncBackNavigation } from "./lib/back-navigation";
import { watchChatSettingsClose } from "./lib/chat-settings-close";
import { setCustomNotificationSoundUrl } from "./lib/notification-sound";
import {
  PHONE_TOAST_TOP_VARIABLE,
  TOAST_BOTTOM_VARIABLE,
  toastPlacement,
  watchPhoneToastTop,
  watchToastBottom,
} from "./lib/phone-toast-top";
import { useCombatScreenStore } from "./stores/combat-screen.store";
import { SpriteGeneratorHost } from "./components/ui/SpriteGeneratorHost";
import { REDUCED_MOTION_QUERY } from "./hooks/use-match-media";
import { BUILD_COMMIT, HAS_LOCAL_MODELS, RUNS_ON_PHONE } from "./lib/build-flags";
import { customFontKeys } from "./lib/query-keys";
import { introductionStatus, isIntroductionOpen } from "./lib/ai-introduction-state";

const VERSION_CHECK_INTERVAL_MS = 5 * 60_000;
// Against a frozen host the connection opens but is never answered; without a
// deadline every visibility flip leaks one permanently-pending health fetch
// until the browser's per-host connection pool is saturated (#5658).
const VERSION_CHECK_TIMEOUT_MS = 10_000;
const CLIENT_BUILD = formatRuntimeBuild(APP_VERSION, BUILD_COMMIT);
const LazyModalRenderer = lazy(() =>
  import("./components/layout/ModalRenderer").then((module) => ({ default: module.ModalRenderer })),
);
const loadAppShell = () => import("./components/layout/AppShell");
// The new layout's stylesheet downloads alongside the AppShell chunk instead of after it.
if (typeof window !== "undefined" && useOverhaulStore.getState().enabled) {
  void loadOverhaulStyles(isMobileShellViewport() ? "mobile" : "desktop").catch(() => undefined);
}
const LazyAppShell = lazy(() => loadAppShell().then((module) => ({ default: module.AppShell })));
const LazyProviderPermissionSheet = RUNS_ON_PHONE
  ? lazy(() =>
      import("./components/connections/ProviderPermission").then((module) => ({
        default: module.ProviderPermissionSheet,
      })),
    )
  : null;
const LazyFirstStartTermsScreen = lazy(() =>
  import("./components/onboarding/FirstStartTermsScreen").then((module) => ({
    default: module.FirstStartTermsScreen,
  })),
);
const LazyFirstStartLanguageScreen = lazy(() =>
  import("./components/onboarding/FirstStartLanguageScreen").then((module) => ({
    default: module.FirstStartLanguageScreen,
  })),
);

type HealthResponse = {
  status: string;
  timestamp?: string;
  version?: string;
  build?: string | null;
};

type CustomFontFace = {
  filename: string;
  family: string;
  url: string;
  weight?: string;
  style?: string;
  unicodeRange?: string;
};

const registeredCustomFontFaceKeys = new Set<string>();
const APP_ACCENT_CUSTOM_VARIABLES = [
  "--primary",
  "--ring",
  "--accent",
  "--sidebar-accent",
  "--sidebar-accent-foreground",
  "--glow-primary",
  "--marinara-app-accent-solid",
  "--marinara-app-accent-gradient",
  "--marinara-chat-chrome-accent",
  "--marinara-chat-chrome-accent-gradient",
] as const;
// How long a browser with nothing saved waits for the server's settings before the app opens without them.
const FIRST_START_WAIT_MS = 8_000;
const ACCENT_RGB_TICK_MS = 500;
const SHELL_PANEL_ACCENT_QUIET_MS = 600;
const CUSTOM_CURSOR_RECOLOR_SCROLL_FREEZE_MS = 360;
const TOAST_DURATION_MS = 6_000;
const TOAST_VISIBLE_LIMIT = 3;
// After this long without input the app's decorative loops rest (data-marinara-idle-rest in globals.css).
const IDLE_REST_MS = 30_000;
const IDLE_REST_INPUT_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
const IDLE_REST_CHANGE_EVENT = "marinara:idle-rest";
const accentClock = createAccentClock();
const THEME_ACCENT_PULSE_VARIABLE = "--marinara-theme-accent-pulse";
const THEME_ACCENT_PULSE_SOURCE_VARIABLE = "--marinara-theme-accent-pulse-source";
const THEME_ACCENT_PULSE_ENABLED_VALUES = new Set(["1", "true", "yes", "on", "enabled", "enable", "pulse"]);
const ACCENT_SOURCE_SELF_REFERENCE_RE =
  /var\(\s*--(?:primary|ring|accent|sidebar-accent|sidebar-accent-foreground|marinara-app-accent-solid|marinara-app-accent-gradient|marinara-chat-chrome-accent|marinara-chat-chrome-accent-gradient)\b/i;

function getRecoveryChromeStyle(): CSSProperties {
  const state = useUIStore.getState();
  const { appAccentColor: darkAccent, appAccentColorLight, theme } = state;
  const chatChromeTextColor = selectChatChromeTextColor(state);
  const appAccentColor = theme === "light" && appAccentColorLight.trim() ? appAccentColorLight : darkAccent;
  const defaultAccent = getDefaultAppAccentColor();
  const accentSource = appAccentColor.trim() || defaultAccent;
  const accent = getCssColorFallback(accentSource, getCssColorFallback(defaultAccent, "currentColor"));
  const accentGradient = isCssGradient(accentSource) ? accentSource : getSolidAccentGradient(accent);
  const textColor = chatChromeTextColor.trim();
  const chromeText = textColor
    ? getCssColorFallback(textColor, getDefaultChatChromeTextColor(theme))
    : getDefaultChatChromeTextColor(theme);

  return {
    "--primary": accent,
    "--ring": accent,
    "--marinara-app-accent-solid": accent,
    "--marinara-app-accent-gradient": accentGradient,
    "--marinara-chat-chrome-accent": `var(--mari-chrome-accent, ${accent})`,
    "--marinara-chat-chrome-accent-gradient": `var(--mari-chrome-accent-gradient, ${accentGradient})`,
    "--marinara-chat-chrome-text": chromeText,
  } as CSSProperties;
}

/** Surfaces that follow a custom background: [variable, share of the text colour mixed in, %]. */
const DERIVED_SURFACES: readonly [string, number][] = [
  ["--card", 6],
  ["--popover", 8],
  ["--secondary", 11],
  ["--muted", 11],
  ["--input", 14],
  ["--sidebar", 3],
  ["--border", 16],
  ["--sidebar-border", 16],
];

type RecoveryState = { error: unknown; hasError: boolean; componentStack: string };

/**
 * The innermost components the crash happened in, one per line ("at CardEditor (…/index.js:1:2)"), so a report of the
 * crash card says where it happened, not only what (QC panel 5, p2-08).
 */
function recoveryComponentTrail(componentStack: string | null | undefined, limit = 4): string {
  return (componentStack ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, limit)
    .join("\n");
}

export class AppRecoveryBoundary extends Component<{ children: ReactNode }, RecoveryState> {
  state: RecoveryState = { error: null, hasError: false, componentStack: "" };

  static getDerivedStateFromError(error: unknown) {
    return { error, hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    // A reload in Firefox fails the code still loading: not the app's error, and the page is going anyway.
    if (isPageUnloading()) return;
    recordClientError("render-error", error, info.componentStack);
    console.error("[AppRecoveryBoundary] Unhandled render error", error, info.componentStack);
    this.setState({ componentStack: recoveryComponentTrail(info.componentStack) });
  }

  private resetLocalUiState = () => {
    try {
      window.localStorage.removeItem("marinara-engine-ui");
      window.localStorage.removeItem(UI_PERSISTENCE_HOST_COPY);
      window.localStorage.removeItem("marinara-active-chat-id");
      window.localStorage.removeItem("marinara-input-drafts");
      window.sessionStorage.removeItem("marinara-input-drafts");
    } catch {
      /* ignore storage reset errors */
    }
    reloadBrowser("reset-ui");
  };

  /** Display Size is kept on this device only, so this reset never comes back from the server. */
  private resetTextSize = () => {
    useUIStore.getState().setFontSize(17 as Parameters<ReturnType<typeof useUIStore.getState>["setFontSize"]>[0]);
    reloadBrowser("render-recovery");
  };

  private safeModeReload = () => {
    useThemeSafetyStore.getState().enterSafeMode("url");
    reloadBrowser("render-recovery");
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <AppRecoveryPage
        error={this.state.error}
        trail={this.state.componentStack}
        onResetLocalUiState={this.resetLocalUiState}
        onResetTextSize={this.resetTextSize}
        onSafeMode={this.safeModeReload}
      />
    );
  }
}

function AppRecoveryPage({
  error,
  trail,
  onResetLocalUiState,
  onResetTextSize,
  onSafeMode,
}: {
  error: unknown;
  trail: string;
  onResetLocalUiState: () => void;
  onResetTextSize: () => void;
  onSafeMode: () => void;
}) {
  const { t } = useTranslation();
  const missingScript = useSyncExternalStore(subscribeMissingScriptRecovery, () => getMissingScriptRecovery(error));
  const serverUnreachable = missingScript === "unreachable";
  return (
    <div
      data-app-recovery=""
      className="mari-chrome-token-scope flex min-h-screen items-center justify-center bg-[var(--background)] px-4 text-[var(--marinara-chat-chrome-panel-text)]"
      style={getRecoveryChromeStyle()}
    >
      {/* The answer decides between a reload and the page below, so neither its text nor the error flashes by first. */}
      {missingScript === "asking" ? (
        <DelayedFallback>
          <Spinner size="lg" label={t("ui.characters.characterlibraryview.loading")} />
        </DelayedFallback>
      ) : (
        <div className="w-full max-w-lg rounded-xl border border-[var(--marinara-chat-chrome-accent)] bg-[var(--marinara-chat-chrome-panel-bg)] p-5 shadow-2xl ring-1 ring-[var(--marinara-chat-chrome-focus-ring)]">
          <h1 className="text-lg font-semibold text-[var(--marinara-chat-chrome-panel-title)]">
            {serverUnreachable ? t("ui.app.recovery.serverUnreachable.title") : t("ui.app.recovery.title")}
          </h1>
          <p className="mt-2 text-sm text-[var(--marinara-chat-chrome-panel-muted)]">
            {serverUnreachable ? t("ui.app.recovery.serverUnreachable.description") : t("ui.app.recovery.description")}
          </p>
          {!serverUnreachable && (
            <pre
              data-app-recovery-message=""
              className="mari-chrome-accent-text-muted mari-accent-animated mt-3 max-h-32 overflow-auto rounded-lg border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] p-2 text-xs"
            >
              {describeRenderError(error) + (trail ? `\n\n${trail}` : "")}
            </pre>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => reloadBrowser("render-recovery")}
              className="mari-chrome-control mari-chrome-control--selected px-3 py-2 text-sm"
            >
              {t("ui.app.recovery.reload")}
            </button>
            {/* A reset would throw away drafts and cannot bring the server back. */}
            {!serverUnreachable && (
              <>
                {useUIStore.getState().fontSize !== 17 ? (
                  <button type="button" onClick={onResetTextSize} className="mari-chrome-control px-3 py-2 text-sm">
                    {t("theming.recovery.resetTextSize", "Reset text size")}
                  </button>
                ) : null}
                <button type="button" onClick={onSafeMode} className="mari-chrome-control px-3 py-2 text-sm">
                  {t("theming.recovery.safeMode", "Reload without custom theme")}
                </button>
                <button type="button" onClick={onResetLocalUiState} className="mari-chrome-control px-3 py-2 text-sm">
                  {t("ui.app.recovery.reset")}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function customFontFaceKey(family: string, font: CustomFontFace): string {
  return [family, font.url, font.weight ?? "400", font.style ?? "normal", font.unicodeRange ?? ""].join("|");
}

function syncRangeSliderProgress(input: HTMLInputElement) {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const value = Number(input.value || 0);
  const span = max - min;
  const percent = Number.isFinite(span) && span > 0 ? ((value - min) / span) * 100 : 0;
  input.style.setProperty("--range-progress", `${Math.max(0, Math.min(100, percent))}%`);
}

let colorProbe: HTMLSpanElement | null = null;
let cursorCanvasContext: CanvasRenderingContext2D | null | undefined;

function clampCursorColorByte(value: number) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function parseCursorColorChannel(value: string, scaleUnit: boolean) {
  const clean = value.trim();
  if (!clean) return null;

  if (clean.endsWith("%")) {
    const percent = Number(clean.slice(0, -1));
    return Number.isFinite(percent) ? clampCursorColorByte((percent / 100) * 255) : null;
  }

  const channel = Number(clean);
  if (!Number.isFinite(channel)) return null;
  return clampCursorColorByte(scaleUnit ? channel * 255 : channel);
}

function parseCursorColorChannels(value: string, scaleUnit: boolean) {
  const clean = value.replace(/\s*\/\s*[^,\s)]+/g, " ").trim();
  const channels = clean.split(/\s*,\s*|\s+/).filter(Boolean);
  if (channels.length < 3) return null;

  const red = parseCursorColorChannel(channels[0], scaleUnit);
  const green = parseCursorColorChannel(channels[1], scaleUnit);
  const blue = parseCursorColorChannel(channels[2], scaleUnit);
  if (red === null || green === null || blue === null) return null;

  return `rgb(${red} ${green} ${blue})`;
}

function normalizeCursorColorWithCanvas(color: string) {
  if (typeof document === "undefined") return "";
  if (cursorCanvasContext === undefined) {
    cursorCanvasContext = document.createElement("canvas").getContext("2d");
  }
  if (!cursorCanvasContext) return "";

  cursorCanvasContext.fillStyle = "#010203";
  cursorCanvasContext.fillStyle = color;
  return cursorCanvasContext.fillStyle === "#010203" ? "" : cursorCanvasContext.fillStyle;
}

function normalizeCursorColorForSvg(color: string, fallback: string) {
  const clean = color.trim();
  if (!clean) return fallback;

  const rgbMatch = clean.match(/^rgba?\(\s*(.*?)\s*\)$/i);
  if (rgbMatch) return parseCursorColorChannels(rgbMatch[1], false) ?? fallback;

  const srgbMatch = clean.match(/^color\(\s*srgb\s+(.*?)\s*\)$/i);
  if (srgbMatch) return parseCursorColorChannels(srgbMatch[1], true) ?? fallback;

  return normalizeCursorColorWithCanvas(clean) || clean;
}

function resolveCssColor(color: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  // A plain hex accent needs no probe. Reading the probe's computed style forced a whole-page style pass
  // while the app was starting (~100 ms on a slowed phone).
  if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color.trim())) return color.trim();
  if (!colorProbe) {
    colorProbe = document.createElement("span");
    colorProbe.setAttribute("aria-hidden", "true");
    colorProbe.style.position = "fixed";
    colorProbe.style.pointerEvents = "none";
    colorProbe.style.visibility = "hidden";
    colorProbe.style.width = "0";
    colorProbe.style.height = "0";
    colorProbe.style.transition = "none";
    document.body.appendChild(colorProbe);
  } else if (!colorProbe.isConnected) {
    document.body.appendChild(colorProbe);
  }

  colorProbe.style.color = "";
  colorProbe.style.color = color;
  if (!colorProbe.style.color) return fallback;

  return getComputedStyle(colorProbe).color || fallback;
}

function getAccentCursorColors(accent: string, theme: "dark" | "light") {
  const fallback = getCssColorFallback(getDefaultAppAccentColor(), "currentColor");
  const fill = normalizeCursorColorForSvg(resolveCssColor(accent, fallback), fallback);
  const stroke = theme === "light" ? "#1a1025" : "#050312";

  return { fill, stroke };
}

function getAccentCursorValue(fill: string, stroke: string) {
  const svg = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 3L10 20L12 12L20 10L3 3Z" fill="${escapeXmlAttribute(fill)}" stroke="${stroke}" stroke-width="1"/></svg>`;

  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 3 3`;
}

function setAccentCursorVariable(_root: HTMLElement, accent: string, theme: "dark" | "light") {
  const { fill, stroke } = getAccentCursorColors(accent, theme);
  const nextCursor = getAccentCursorValue(fill, stroke);

  setRootVar("--marinara-custom-cursor-fill", fill);
  setRootVar("--marinara-custom-cursor-stroke", stroke);
  setRootVar("--cursor-pink", nextCursor);
}

function getSolidAccentGradient(accent: string) {
  return `linear-gradient(90deg, color-mix(in srgb, ${accent} 72%, var(--background) 28%), ${accent}, color-mix(in srgb, ${accent} 76%, var(--foreground) 24%), ${accent})`;
}

function getAccentSurface(accent: string, theme: "dark" | "light") {
  return `color-mix(in srgb, var(--secondary) ${theme === "light" ? "84%" : "78%"}, ${accent} ${
    theme === "light" ? "16%" : "22%"
  })`;
}

function getAccentGlow(accent: string, theme: "dark" | "light") {
  return `color-mix(in srgb, ${accent} ${theme === "light" ? "12%" : "18%"}, transparent)`;
}

function stripCssComments(css: string) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function readCssCustomProperty(css: string, name: string) {
  const match = css.match(new RegExp(`${escapeRegExp(name)}\\s*:\\s*([^;{}\\n\\r]+)`, "i"));
  return match?.[1]?.trim() ?? "";
}

function isEnabledCssValue(value: string) {
  return THEME_ACCENT_PULSE_ENABLED_VALUES.has(value.trim().toLowerCase());
}

function getFirstThemeAccentSource(css: string) {
  const sourceCandidates = [
    readCssCustomProperty(css, THEME_ACCENT_PULSE_SOURCE_VARIABLE),
    readCssCustomProperty(css, "--marinara-app-accent-gradient"),
    readCssCustomProperty(css, "--marinara-app-accent-solid"),
    readCssCustomProperty(css, "--primary"),
  ];

  return sourceCandidates.find((value) => value && !ACCENT_SOURCE_SELF_REFERENCE_RE.test(value)) ?? "";
}

function getThemeAccentPulseConfig(css: string | null | undefined) {
  const normalizedCss = stripCssComments(normalizeThemeCss(css ?? ""));
  const enabled = isEnabledCssValue(readCssCustomProperty(normalizedCss, THEME_ACCENT_PULSE_VARIABLE));

  return {
    enabled,
    source: getFirstThemeAccentSource(normalizedCss),
  };
}

function applyAppAccentVariables({
  root,
  accent,
  gradient,
  surfaceAccent,
  theme,
  updateCursor = true,
}: {
  root: HTMLElement;
  accent: string;
  gradient: string;
  surfaceAccent: string;
  theme: "dark" | "light";
  updateCursor?: boolean;
}) {
  setRootVar("--primary", accent);
  setRootVar("--ring", accent);
  setRootVar("--accent", getAccentSurface(surfaceAccent, theme));
  setRootVar("--sidebar-accent", `color-mix(in srgb, ${surfaceAccent} 12%, transparent)`);
  setRootVar("--sidebar-accent-foreground", accent);
  setRootVar("--glow-primary", getAccentGlow(surfaceAccent, theme));
  setRootVar("--marinara-app-accent-solid", accent);
  setRootVar("--marinara-app-accent-gradient", gradient);
  setRootVar("--marinara-chat-chrome-accent", `var(--mari-chrome-accent, ${accent})`);
  setRootVar("--marinara-chat-chrome-accent-gradient", `var(--mari-chrome-accent-gradient, ${gradient})`);
  if (updateCursor) setAccentCursorVariable(root, accent, theme);
}

function clearCustomAppAccentVariables(_root: HTMLElement) {
  APP_ACCENT_CUSTOM_VARIABLES.forEach((variable) => removeRootVar(variable));
}

function canRunAccentAnimation(reducedMotionQuery: MediaQueryList, forcePaused = false) {
  return document.visibilityState === "visible" && document.hasFocus() && !reducedMotionQuery.matches && !forcePaused;
}

function isTextEntryFocused() {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return false;
  if (active instanceof HTMLTextAreaElement) return true;
  if (active instanceof HTMLInputElement) {
    return !["button", "checkbox", "color", "file", "hidden", "radio", "range", "reset", "submit"].includes(
      active.type,
    );
  }
  return active.isContentEditable;
}

async function recoverFromVersionSkew(serverVersion: string) {
  await forceRefreshSpa({
    reason: "version-update",
    queryParamKey: "v",
    queryParamValue: serverVersion,
  });
}

export function App() {
  useRefreshLocalContext();
  const theme = useUIStore((s) => s.theme);
  const toastPosition = useUIStore((s) => s.toastPosition);
  const omnibarOpen = useUIStore((s) => s.omnibarOpen);
  const [isMobileShell, setIsMobileShell] = useState(isMobileShellViewport);
  const fontSize = useUIStore((s) => s.fontSize);
  const language = useUIStore((s) => s.language);
  const visualTheme = useUIStore((s) => s.visualTheme);
  const overhaulLook = useOverhaulLook();
  const fontFamily = useUIStore((s) => s.fontFamily);
  const chatWidgetPreset = useUIStore((s) => s.chatWidgetPreset);
  const chatWidgetFont = useUIStore((s) => s.chatWidgetFont);
  const chatWidgetShape = useUIStore((s) => s.chatWidgetShape);
  const chatWidgetButtonSize = useUIStore((s) => s.chatWidgetButtonSize);
  const chatWidgetBorderColor = useUIStore((s) => s.chatWidgetBorderColor);
  const chatWidgetBackgroundColor = useUIStore((s) => s.chatWidgetBackgroundColor);
  const chatWidgetTextColor = useUIStore((s) => s.chatWidgetTextColor);
  const chatWidgetApplyFont = useUIStore((s) => s.chatWidgetApplyFont);
  const chatWidgetApplyShape = useUIStore((s) => s.chatWidgetApplyShape);
  const chatWidgetApplyColors = useUIStore((s) => s.chatWidgetApplyColors);
  const chatFontOpacity = useUIStore((s) => s.chatFontOpacity);
  // Each scheme has its own background and accent (theming panel batch 2): Light mode's background
  // never falls back to Dark's, and its accent follows Dark's until it gets its own. The UI Editor's
  // Whole app background (its draft first, as Save keeps it) paints over the scheme background while set.
  const appBackgroundColor = useUIStore(
    (s) =>
      (s.uiStylePreview?.target === "app"
        ? normalizeUiStyleOverride(s.uiStylePreview.override)?.background
        : s.uiStyleOverrides.app?.background) ??
      (s.theme === "light" ? s.appBackgroundColorLight : s.appBackgroundColor),
  );
  const appAccentColor = useUIStore((s) =>
    s.theme === "light" && s.appAccentColorLight.trim() ? s.appAccentColorLight : s.appAccentColor,
  );
  const appAccentPulseMode = useUIStore((s) => s.appAccentPulseMode);
  const appAccentRgbMode = useUIStore((s) => s.appAccentRgbMode);
  const tintMenus = useUIStore((s) => s.tintMenus);
  const customCursorEnabled = useUIStore((s) => s.customCursorEnabled);
  const reduceAmbientEffects = useReducedAmbientEffects();
  // Accessibility › Reduce motion (transitions and animations); Effects › Reduce ambient effects alone leaves them.
  const reduceMotion = useReducedMotionSetting();
  // In a fight on a board colour is information (whose turn, what may be aimed at), so the accent
  // holds still while one is on screen rather than drifting as if something changed.
  const fightOnScreen = useCombatScreenStore((state) => state.round !== null || state.tacticalShowing);
  const chatChromeTextColor = useUIStore(selectChatChromeTextColor);
  const hasModalOpen = useUIStore((s) => s.modal !== null);
  // The question about the introduction to AI roleplay, or one of its cards (#11696): the other first windows wait.
  const introductionOpen = useUIStore(isIntroductionOpen);
  // A card of the introduction leads on to the first chat, which needs the answer. The tour and the question do not.
  const introductionQuestion = useUIStore(
    (s) => !s.hasCompletedOnboarding || introductionStatus(s.aiIntroduction) === "new",
  );
  useRestartSheetFromOtherTabs();
  const restartModal = useUIStore((s) => (s.modal?.type === "server-restart" ? s.modal : null));
  const rightPanelOpen = useUIStore((s) => s.rightPanelOpen);
  const rightPanel = useUIStore((s) => s.rightPanel);
  const settingsTab = useUIStore((s) => s.settingsTab);
  const appearanceSettingsActive = rightPanelOpen && rightPanel === "settings" && settingsTab === "appearance";
  const { data: syncedThemes = [] } = useThemes();
  const { data: customNotificationSound } = useCustomNotificationSoundStatus();
  const activeCustomTheme = useMemo(() => syncedThemes.find((themeItem) => themeItem.isActive) ?? null, [syncedThemes]);
  // A theme switched off for this colour scheme (Made for the other one) doesn't lend the app its accent either.
  const activeThemeFitsScheme = !!activeCustomTheme && themeShowsInScheme(activeCustomTheme.meta?.colorScheme, theme);
  const themeAccentPulseConfig = useMemo(
    () => getThemeAccentPulseConfig(activeThemeFitsScheme ? activeCustomTheme?.css : null),
    [activeThemeFitsScheme, activeCustomTheme?.css],
  );
  useLegacyThemeMigration();
  useSettingsSync();
  // Before anything else the app asks whether the person is an adult and shows the terms of use.
  const { status: termsStatus, confirmAdult, acceptTerms } = useFirstStartTerms();
  // A new install then chooses its language, on a screen of its own. A browser that has nothing saved waits for the
  // server's settings, which say whether the install is new; the app then opens as always when they do not arrive.
  // Settings that come later still apply, and a screen that is due waits for the next start.
  const [stoppedWaiting, setStoppedWaiting] = useState(false);
  const languageStatus = useUIStore((s) => {
    if (stoppedWaiting || s.firstStartLanguage === "done") return "over";
    if (!s.settingsSyncReady) return "waiting";
    return s.firstStartLanguage === "ask" ? "ask" : "over";
  });
  const firstStart = termsStatus === "over" ? languageStatus : "terms";
  useEffect(() => {
    // Ahead of time, so the app opens at once afterwards. A failure shows when the app is opened.
    if (firstStart !== "over") loadAppShell().catch(() => undefined);
    // An Engine on this phone may still be starting behind this page. Its relay answers or refuses every request.
    if (firstStart !== "waiting" || RUNS_ON_PHONE) return;
    const timer = setTimeout(() => setStoppedWaiting(true), FIRST_START_WAIT_MS);
    return () => clearTimeout(timer);
  }, [firstStart]);
  // "Things to try" progress follows you between devices (QC panel 4 #43).
  useEffect(
    () =>
      startThingsToTrySync({
        get: () => api.get<{ value: string | null }>(THINGS_TO_TRY_SETTINGS_PATH),
        put: (value) => api.put(THINGS_TO_TRY_SETTINGS_PATH, { value }),
      }),
    [],
  );
  useRefreshOnReturn();
  useMigrateFeatureModels();
  const showDownloadModal = useSidecarStore((s) => s.showDownloadModal);
  const setShowDownloadModal = useSidecarStore((s) => s.setShowDownloadModal);
  const fetchSidecarStatus = useSidecarStore((s) => s.fetchStatus);
  const askingPermission = useProviderPermissionStore((s) => s.host !== null);
  const hasAppDialogOpen = useDialogStore((s) => s.dialog !== null) || askingPermission;
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [whatsNewResolved, setWhatsNewResolved] = useState(false);
  const [agentUpdateOpen, setAgentUpdateOpen] = useState(false);
  const [agentUpdatesResolved, setAgentUpdatesResolved] = useState(false);
  const handleAgentUpdatesResolved = useCallback(() => setAgentUpdatesResolved(true), []);
  const [chatWindowIntroOpen, setChatWindowIntroOpen] = useState(false);
  const seasonal = useSeasonalTheme();
  const [seasonalGreetingOpen, setSeasonalGreetingOpen] = useState(false);
  const [aiBasicsOfferOpen, setAiBasicsOfferOpen] = useState(false);
  const handleWhatsNewResolved = useCallback(() => setWhatsNewResolved(true), []);
  // Shares the modal's query via the cache; gating the prompter on the QUERY
  // (pending or a notice still waiting) instead of the modal's open state
  // closes the race where the prompter fires in the window before the notice
  // fetch resolves.
  const { data: migrationNotice, isPending: migrationNoticePending } = useStorageMigrationNotice();

  useEffect(() => {
    setCustomNotificationSoundUrl(customNotificationSound?.url ?? null);
  }, [customNotificationSound?.url]);

  // Appearance > Color Scheme > Follow system / Follow time of day: flips Dark and Light by itself.
  // Themes already style both ([data-theme="dark"], [data-theme="light"]), so they follow too.
  const themeAuto = useUIStore((s) => s.themeAuto);
  const themeDayStart = useUIStore((s) => s.themeDayStart);
  const themeNightStart = useUIStore((s) => s.themeNightStart);
  useEffect(() => {
    if (themeAuto === "off") return;
    const query = window.matchMedia?.("(prefers-color-scheme: light)");
    const apply = () => {
      const want =
        themeAuto === "system"
          ? query?.matches
            ? "light"
            : "dark"
          : schemeForTime(new Date(), themeDayStart, themeNightStart);
      if (useUIStore.getState().theme !== want) useUIStore.setState({ theme: want });
    };
    apply();
    const timer = themeAuto === "time" ? window.setInterval(apply, 30_000) : undefined;
    query?.addEventListener("change", apply);
    document.addEventListener("visibilitychange", apply);
    // Anything else that writes the scheme while it is automatic (settings arriving from another
    // device, a restored backup) is corrected at once rather than at the next 30 s tick.
    const unsubscribe = useUIStore.subscribe((state, previous) => {
      if (state.theme !== previous.theme && state.themeAuto !== "off") apply();
    });
    return () => {
      unsubscribe();
      if (timer) window.clearInterval(timer);
      query?.removeEventListener("change", apply);
      document.removeEventListener("visibilitychange", apply);
    };
  }, [themeAuto, themeDayStart, themeNightStart]);

  // Appearance > Roleplay messages > Line under names (theme-tokens.css reads the attribute).
  const hideMessageNameRule = useUIStore((s) => s.hideMessageNameRule);
  useEffect(() => {
    const root = document.documentElement;
    if (hideMessageNameRule) root.dataset.mariHideNameRule = "";
    else delete root.dataset.mariHideNameRule;
  }, [hideMessageNameRule]);

  // Settings > Appearance > Chat backgrounds > Theme overlays: styles/chat-background-overlays.css reads it.
  const chatBackgroundOverlays = useUIStore((s) => s.chatBackgroundOverlays);
  useEffect(() => {
    const root = document.documentElement;
    if (chatBackgroundOverlays === "full") delete root.dataset.mariChatOverlays;
    else root.dataset.mariChatOverlays = chatBackgroundOverlays;
  }, [chatBackgroundOverlays]);

  // Settings > Appearance > Accessibility (theming panel batch 6): styles/accessibility.css reads these.
  const a11yLineHeight = useUIStore((s) => s.a11yLineHeight);
  const a11yLetterSpacing = useUIStore((s) => s.a11yLetterSpacing);
  const a11yStrongFocus = useUIStore((s) => s.a11yStrongFocus);
  const a11yContrast = useUIStore((s) => s.a11yContrast);
  const a11yColorBlindSafe = useUIStore((s) => s.a11yColorBlindSafe);
  const a11yBackdropStrength = useUIStore((s) => s.a11yBackdropStrength);
  const a11yScheme = useUIStore((s) => s.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (a11yLineHeight > 1) {
      root.dataset.mariA11yLineHeight = String(a11yLineHeight);
      root.style.setProperty("--mari-a11y-line-height", String(a11yLineHeight));
    } else {
      delete root.dataset.mariA11yLineHeight;
      root.style.removeProperty("--mari-a11y-line-height");
    }
    if (a11yLetterSpacing > 0) {
      root.dataset.mariA11yLetterSpacing = String(a11yLetterSpacing);
      root.style.setProperty("--mari-a11y-letter-spacing", `${a11yLetterSpacing}em`);
    } else {
      delete root.dataset.mariA11yLetterSpacing;
      root.style.removeProperty("--mari-a11y-letter-spacing");
    }
    if (a11yStrongFocus) root.dataset.mariA11yFocus = "";
    else delete root.dataset.mariA11yFocus;
    if (a11yColorBlindSafe) root.dataset.mariCvdSafe = "";
    else delete root.dataset.mariCvdSafe;

    const query = window.matchMedia?.("(prefers-contrast: more)");
    const applyContrast = () => {
      const more = a11yContrast === "on" || (a11yContrast === "system" && !!query?.matches);
      if (more) root.dataset.mariContrast = "more";
      else delete root.dataset.mariContrast;
      // The values themselves go into the protected layer as literals (lib/accessibility-css.ts).
      applyAccessibilityCss({
        lineHeight: a11yLineHeight,
        letterSpacing: a11yLetterSpacing,
        strongFocus: a11yStrongFocus,
        highContrast: more,
        colorBlindSafe: a11yColorBlindSafe,
        reduceMotion,
        backdropStrength: a11yBackdropStrength,
        scheme: a11yScheme === "light" ? "light" : "dark",
      });
    };
    applyContrast();
    if (a11yContrast !== "system" || !query) return;
    query.addEventListener("change", applyContrast);
    return () => query.removeEventListener("change", applyContrast);
  }, [
    a11yLineHeight,
    a11yLetterSpacing,
    a11yStrongFocus,
    a11yContrast,
    a11yColorBlindSafe,
    a11yBackdropStrength,
    a11yScheme,
    reduceMotion,
  ]);

  // [#3104 diagnostic] warn on long main-thread tasks (see lib/perf-diagnostics.ts)
  useEffect(() => {
    installLongTaskWarner();
  }, []);

  // The lockdown page's setup form lands here with ?loginSet=1 after the first login is set. A new install shows its
  // language screen then, and toasts only after it.
  useEffect(() => {
    if (firstStart !== "over") return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("loginSet")) return;
    url.searchParams.delete("loginSet");
    window.history.replaceState(window.history.state, "", url);
    // The URL alone proves nothing: announce only when the server says this browser is signed in.
    void api
      .get<{ sessions: { current: boolean }[] }>("/access/sessions")
      .then(({ sessions }) => {
        if (sessions.some((session) => session.current)) toast.success(i18n.t("ui.app.loginSet"));
      })
      .catch(() => undefined);
  }, [firstStart]);

  // While the omnibar is open the toast moves to bottom-right on desktop and to the top, under the
  // omnibar header, on the mobile shell, so it covers neither the search field nor Mari's
  // composer; same viewport check AppShell uses for layout decisions.
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_SHELL_MEDIA_QUERY);
    const handler = () => setIsMobileShell(isMobileShellViewport());
    mq.addEventListener("change", handler);
    window.addEventListener("resize", handler);
    return () => {
      mq.removeEventListener("change", handler);
      window.removeEventListener("resize", handler);
    };
  }, []);

  // A top toast sits below the header rows at the top, never over their controls (lib/phone-toast-top).
  const toasterHostRef = useRef<HTMLDivElement>(null);
  // Notification position picks the edge on every layout, bottom by default (toastPlacement in lib/phone-toast-top).
  const toastPlace = toastPlacement({ isMobileShell, omnibarOpen, toastPosition });
  const toastsAtTop = toastPlace.atTop;
  const cornerToasts = toastPlace.corner;
  // Top toasts, such as the lasting update notice, stack under an app banner instead of over it.
  const belowAppBanner = `calc(var(${APP_BANNER_BOTTOM_VARIABLE}, 0px) + 8px)`;
  const phoneToastOffsetTop = !isMobileShell
    ? `max(4rem, var(${PHONE_TOAST_TOP_VARIABLE}, 0px), ${belowAppBanner})`
    : omnibarOpen
      ? "calc(env(safe-area-inset-top) + 5rem)"
      : `max(calc(env(safe-area-inset-top) + 3.5rem), var(${PHONE_TOAST_TOP_VARIABLE}, 0px), ${belowAppBanner})`;
  useLayoutEffect(() => {
    if (!toastsAtTop || !toasterHostRef.current) return;
    return watchPhoneToastTop(toasterHostRef.current, { column: !isMobileShell });
  }, [toastsAtTop, isMobileShell]);
  // A bottom toast (the corner, or a phone's bottom edge) keeps above the composer and a dialog's buttons.
  useLayoutEffect(() => {
    if (toastsAtTop || !toasterHostRef.current) return;
    return watchToastBottom(toasterHostRef.current);
  }, [toastsAtTop, firstStart]);

  // Hardware / gesture back dismisses the topmost overlay instead of exiting.
  useEffect(() => {
    initBackNavigation(getStoreBackLayers);
    // Overlay state is persisted, so the app can boot with panels already open.
    syncBackNavigation();
    const unsubscribeUI = useUIStore.subscribe(syncBackNavigation);
    const unsubscribeDialog = useDialogStore.subscribe(syncBackNavigation);
    // New layout on phones: pages, the Chats / Library page and the Chat settings sheet are back layers too.
    const unsubscribeOverhaul = useOverhaulStore.subscribe(syncBackNavigation);
    const unsubscribeChat = useChatStore.subscribe(syncBackNavigation);
    const unsubscribeWindows = useFloatingWindowStore.subscribe(syncBackNavigation);
    const unsubscribeChatSettingsNav = useMobileChatSettingsNav.subscribe(syncBackNavigation);
    const unsubscribeChatSettingsSubpage = useChatSettingsSubpage.subscribe(syncBackNavigation);
    const unwatchLibraryHub = watchLibraryHubReturn();
    const unwatchChatSettingsClose = watchChatSettingsClose();
    // Whether a shell panel counts as an overlay depends on the viewport.
    const shellQuery = window.matchMedia(MOBILE_SHELL_MEDIA_QUERY);
    shellQuery.addEventListener("change", syncBackNavigation);
    return () => {
      unsubscribeUI();
      unsubscribeDialog();
      unsubscribeOverhaul();
      unsubscribeChat();
      unsubscribeWindows();
      unsubscribeChatSettingsNav();
      unsubscribeChatSettingsSubpage();
      unwatchLibraryHub();
      unwatchChatSettingsClose();
      shellQuery.removeEventListener("change", syncBackNavigation);
    };
  }, []);

  useEffect(() => {
    const syncAll = () => {
      document.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(syncRangeSliderProgress);
    };
    const syncNode = (node: Node) => {
      if (node instanceof HTMLInputElement && node.type === "range") {
        syncRangeSliderProgress(node);
        return;
      }
      if (node instanceof Element) {
        node.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(syncRangeSliderProgress);
      }
    };
    const syncEventTarget = (event: Event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "range") {
        syncRangeSliderProgress(event.target);
      }
    };

    syncAll();
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach(syncNode);
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("input", syncEventTarget, true);
    document.addEventListener("change", syncEventTarget, true);
    document.addEventListener("focusin", syncEventTarget, true);
    document.addEventListener("pointerover", syncEventTarget, true);

    return () => {
      observer.disconnect();
      document.removeEventListener("input", syncEventTarget, true);
      document.removeEventListener("change", syncEventTarget, true);
      document.removeEventListener("focusin", syncEventTarget, true);
      document.removeEventListener("pointerover", syncEventTarget, true);
    };
  }, []);

  // Fetch sidecar status on mount so the Local AI card is populated when opened later.
  useEffect(() => {
    if (HAS_LOCAL_MODELS) void fetchSidecarStatus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The address names the open chat as `/?chat=<id>` (#10436), the link a tapped push notification opens (#9752).
  useEffect(() => syncChatAddress(), []);

  // Apply theme + font size to the document root whenever they change
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (customCursorEnabled) {
      root.dataset.marinaraCustomCursor = "enabled";
    } else {
      delete root.dataset.marinaraCustomCursor;
    }
  }, [customCursorEnabled]);

  useEffect(() => {
    const root = document.documentElement;
    if (reduceAmbientEffects) root.dataset.marinaraReducedEffects = "true";
    else delete root.dataset.marinaraReducedEffects;
    return () => {
      delete root.dataset.marinaraReducedEffects;
    };
  }, [reduceAmbientEffects]);

  useEffect(() => {
    const root = document.documentElement;
    const background = appBackgroundColor.trim();
    const defaultBackground = getDefaultAppBackgroundColor(theme);
    const resolvedBackground = getCssColorFallback(background, defaultBackground);

    if (background) {
      setRootVar("--background", resolvedBackground);
      setRootVar("--marinara-app-background-paint", background);
      // Panels, inputs and cards take their shade from the chosen background, a step towards the text
      // colour each, instead of keeping the scheme's own surfaces (theming panel batch 2).
      for (const [variable, share] of DERIVED_SURFACES) {
        setRootVar(variable, `color-mix(in srgb, ${resolvedBackground} ${100 - share}%, var(--foreground) ${share}%)`);
      }
    } else {
      removeRootVar("--background");
      removeRootVar("--marinara-app-background-paint");
      for (const [variable] of DERIVED_SURFACES) removeRootVar(variable);
    }

    const syncLiteralBackground = () => {
      // iOS paints the safe-area/overscroll backing from the literal html/body
      // background-color, not from resolved custom properties (see index.html).
      // Read the rendered variable so visual themes and injected custom theme
      // CSS are reflected instead of falling back to the stock scheme.
      const computedStyle = getComputedStyle(root);
      const computedBackground = computedStyle.getPropertyValue("--background").trim();
      let literalBackground = getCssColorFallback(computedBackground, resolvedBackground);
      // Flatten translucent shell surfaces over the app background. Browser
      // chrome needs an opaque color, and sidebars retain the Home menu surface.
      // A hidden probe resolves each color against the theme's color scheme (so light-dark() takes the
      // theme's branch), and the blending is done here. Canvas pixels can't be trusted: Firefox's
      // resistFingerprinting and canvas blockers hand back random ones, which painted the sidebar and
      // editors a random color (#9791), and WebKit can refuse to read them under memory pressure (#7241).
      const probe = root.appendChild(document.createElement("span"));
      // Inline !important keeps theme CSS (a forced color, a transition) and forced-colors mode off it.
      probe.style.cssText =
        "display: none !important; transition: none !important; forced-color-adjust: none !important";
      const paint = (below: readonly number[], color: string) => {
        probe.style.setProperty("color", "transparent", "important");
        // Wrapped in an sRGB mix, hex, oklch() or an oklab mix reads back as color(srgb …) as well.
        probe.style.setProperty("color", `color-mix(in srgb, ${color} 100%, transparent)`, "important");
        return paintSrgbColor(below, getComputedStyle(probe).color);
      };
      const toRgb = (channels: readonly number[]) => `rgb(${channels.map(Math.round).join(", ")})`;
      const backdrop = paint(paint([0, 0, 0], defaultBackground), literalBackground);
      setRootVar("--marinara-shell-surface", toRgb(paint(backdrop, computedStyle.getPropertyValue("--card").trim())));
      literalBackground = toRgb(paint(backdrop, computedStyle.getPropertyValue("--marinara-topbar-surface").trim()));
      probe.remove();
      setRootVar("--marinara-page-backing", literalBackground);
      root.style.setProperty("background-color", literalBackground, "important");
      document.body.style.setProperty("background-color", literalBackground, "important");
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", literalBackground);
    };

    syncLiteralBackground();
    const frame = requestAnimationFrame(syncLiteralBackground);
    return () => cancelAnimationFrame(frame);
  }, [activeCustomTheme?.css, appBackgroundColor, seasonal.themeId, theme, visualTheme]);

  useEffect(() => {
    const root = document.documentElement;
    // Keep the accent preview independent of Home's covered ambient effects.
    const syncEffectsPausedState = () => {
      const paused = !(document.visibilityState === "visible" && document.hasFocus() && !appearanceSettingsActive);
      if (!paused) {
        delete root.dataset.marinaraEffectsPaused;
      } else {
        root.dataset.marinaraEffectsPaused = "true";
      }
      window.dispatchEvent(new CustomEvent("marinara:effects-paused", { detail: { paused } }));
    };

    syncEffectsPausedState();
    document.addEventListener("visibilitychange", syncEffectsPausedState);
    window.addEventListener("focus", syncEffectsPausedState);
    window.addEventListener("blur", syncEffectsPausedState);
    window.addEventListener("pageshow", syncEffectsPausedState);
    window.addEventListener("pagehide", syncEffectsPausedState);

    return () => {
      document.removeEventListener("visibilitychange", syncEffectsPausedState);
      window.removeEventListener("focus", syncEffectsPausedState);
      window.removeEventListener("blur", syncEffectsPausedState);
      window.removeEventListener("pageshow", syncEffectsPausedState);
      window.removeEventListener("pagehide", syncEffectsPausedState);
      delete root.dataset.marinaraEffectsPaused;
    };
  }, [appearanceSettingsActive]);

  useEffect(() => {
    const root = document.documentElement;
    // A flag of its own, not the effects-paused one: avatars follow that, and a talking avatar keeps going while
    // someone only listens. Input only records the time (pointermove fires hundreds of times a second); the flag
    // changes when the state flips, and no timer runs while the app rests.
    let lastInput = performance.now();
    let timer: number | undefined;
    const restWhenQuiet = () => {
      const quietMs = performance.now() - lastInput;
      if (quietMs < IDLE_REST_MS) {
        timer = window.setTimeout(restWhenQuiet, IDLE_REST_MS - quietMs);
        return;
      }
      timer = undefined;
      root.dataset.marinaraIdleRest = "true";
      window.dispatchEvent(new Event(IDLE_REST_CHANGE_EVENT));
    };
    const wake = () => {
      lastInput = performance.now();
      if (timer !== undefined) return;
      delete root.dataset.marinaraIdleRest;
      timer = window.setTimeout(restWhenQuiet, IDLE_REST_MS);
      window.dispatchEvent(new Event(IDLE_REST_CHANGE_EVENT));
    };

    timer = window.setTimeout(restWhenQuiet, IDLE_REST_MS);
    for (const type of IDLE_REST_INPUT_EVENTS) window.addEventListener(type, wake, { capture: true, passive: true });

    return () => {
      window.clearTimeout(timer);
      for (const type of IDLE_REST_INPUT_EVENTS) window.removeEventListener(type, wake, { capture: true });
      delete root.dataset.marinaraIdleRest;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const reducedMotionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    const accent = appAccentColor.trim();
    // The Stage visual theme (UI overhaul preview) brings its own steady brass accent.
    const stageDefaultAccent = visualTheme === "stage" && !accent;
    const defaultAccent = stageDefaultAccent
      ? getVisualStyleDefaultAccent("stage", theme).color
      : getDefaultAppAccentColor();
    const defaultSolidAccent = getCssColorFallback(defaultAccent, "currentColor");
    const accentSource = accent || themeAccentPulseConfig.source || defaultAccent;
    const solidAccent = getCssColorFallback(accentSource, defaultSolidAccent);
    const accentIsGradient = isCssGradient(accentSource);
    const animatedAccentSource = appAccentRgbMode ? RAINBOW_GRADIENT_PRESET : accentSource;
    const animatedSolidAccent = getCssColorFallback(animatedAccentSource, solidAccent);
    const animatedAccentIsGradient = isCssGradient(animatedAccentSource);
    const animatedGradientStops = animatedAccentIsGradient
      ? getCssGradientColorStops(animatedAccentSource, animatedSolidAccent)
      : [animatedSolidAccent];
    // The new layout keeps the accent steady: each pulse tick rewrites root tokens, which restyles
    // every element and restarts their color transitions, so big pages never get an idle frame.
    const accentAnimationEnabled =
      !overhaulLook &&
      (appAccentRgbMode || (appAccentPulseMode && !stageDefaultAccent) || themeAccentPulseConfig.enabled);
    const usesTimerDrivenAccentAnimation = accentAnimationEnabled;
    // The new layout's version: a CSS filter animation on a few accent spots (overhaul.css,
    // "Accent effects"). Nothing is rewritten per frame, so the rest of the page stays idle.
    const accentFx = !overhaulLook
      ? null
      : appAccentRgbMode
        ? "rgb"
        : (appAccentPulseMode && !stageDefaultAccent) || themeAccentPulseConfig.enabled
          ? "pulse"
          : null;
    if (accentFx && !reduceAmbientEffects) root.dataset.mariAccentFx = accentFx;
    else delete root.dataset.mariAccentFx;

    setRootVar("--marinara-app-accent-static", solidAccent);
    setRootVar(
      "--marinara-app-accent-static-gradient",
      accentIsGradient ? accentSource : getSolidAccentGradient(solidAccent),
    );

    let accentAnimationTimer: ReturnType<typeof window.setTimeout> | null = null;
    let cursorRecolorFreezeTimer: ReturnType<typeof window.setTimeout> | null = null;
    let cursorRecolorFrozen = false;
    let pendingCursorAccent: string | null = null;

    const applyCursorAccent = (cursorAccent: string) => {
      if (!customCursorEnabled) {
        pendingCursorAccent = null;
        return;
      }
      if (customCursorEnabled && cursorRecolorFrozen) {
        pendingCursorAccent = cursorAccent;
        return;
      }
      pendingCursorAccent = null;
      setAccentCursorVariable(root, cursorAccent, theme);
    };

    const unfreezeCursorRecolor = () => {
      if (cursorRecolorFreezeTimer !== null) {
        window.clearTimeout(cursorRecolorFreezeTimer);
        cursorRecolorFreezeTimer = null;
      }
      cursorRecolorFrozen = false;
      delete root.dataset.marinaraCursorRecolorFrozen;
      if (pendingCursorAccent !== null) {
        const nextCursorAccent = pendingCursorAccent;
        pendingCursorAccent = null;
        applyCursorAccent(nextCursorAccent);
      }
    };

    const freezeCursorRecolorDuringScroll = () => {
      if (!customCursorEnabled) return;
      cursorRecolorFrozen = true;
      root.dataset.marinaraCursorRecolorFrozen = "true";
      if (cursorRecolorFreezeTimer !== null) {
        window.clearTimeout(cursorRecolorFreezeTimer);
      }
      cursorRecolorFreezeTimer = window.setTimeout(unfreezeCursorRecolor, CUSTOM_CURSOR_RECOLOR_SCROLL_FREEZE_MS);
    };

    const setAccentModeDataset = () => {
      if (accentIsGradient) {
        root.dataset.marinaraChatChromeAccentMode = "gradient";
      } else {
        delete root.dataset.marinaraChatChromeAccentMode;
      }
    };

    const applyStaticAccent = () => {
      if (!accent) {
        clearCustomAppAccentVariables(root);
        applyCursorAccent("var(--primary)");
        setAccentModeDataset();
        return;
      }

      applyAppAccentVariables({
        root,
        accent: solidAccent,
        gradient: accentIsGradient ? accentSource : getSolidAccentGradient(solidAccent),
        surfaceAccent: solidAccent,
        theme,
        updateCursor: false,
      });
      applyCursorAccent(solidAccent);
      setAccentModeDataset();
    };

    const applyLiveAccent = () => {
      const time = accentClock.tick();
      const mixedAccent =
        animatedAccentIsGradient && animatedGradientStops.length > 1
          ? gradientAccentAt(animatedGradientStops, time)
          : solidAccentAt(animatedSolidAccent, time);
      // Resolve on the small probe before changing inherited tokens. Nested
      // color-mix() values can abort WebKit while it resolves control backgrounds.
      const liveAccent = resolveCssColor(mixedAccent, defaultSolidAccent);

      const liveGradient = getSolidAccentGradient(liveAccent);
      if (appAccentRgbMode) {
        applyAppAccentVariables({
          root,
          accent: liveAccent,
          gradient: liveGradient,
          surfaceAccent: accentIsGradient ? solidAccent : liveAccent,
          theme,
          updateCursor: false,
        });
      } else {
        // Pulse only the foreground-facing accent tokens. Recomputing surface,
        // sidebar, and glow tokens on every tick forces Firefox to restyle most
        // of the app and can briefly starve an otherwise independent canvas.
        setRootVar("--primary", liveAccent);
        setRootVar("--ring", liveAccent);
        setRootVar("--marinara-app-accent-solid", liveAccent);
        setRootVar("--marinara-app-accent-gradient", liveGradient);
        setRootVar("--marinara-chat-chrome-accent", `var(--mari-chrome-accent, ${liveAccent})`);
        setRootVar("--marinara-chat-chrome-accent-gradient", `var(--mari-chrome-accent-gradient, ${liveGradient})`);
      }
      setAccentModeDataset();
    };

    // Whether the steady accent is already on the page. Focus moves on every tap, and re-applying
    // it then re-resolved the cursor color on a probe element, which made Safari (WebKit) restyle
    // the whole page twice per tab switch.
    let staticAccentApplied = false;
    const stopAccentAnimation = () => {
      if (accentAnimationTimer !== null) {
        window.clearTimeout(accentAnimationTimer);
        accentAnimationTimer = null;
      }
      delete root.dataset.marinaraAccentAnimation;
      applyStaticAccent();
      staticAccentApplied = true;
    };

    // Only the ticks stop. The root attribute stays: rules such as `html[data-marinara-accent-animation] *`
    // key on it, so removing it on every text-field focus restyled the whole document (~340 ms on a
    // 212-entry lorebook when a picker's search field took focus), and again on blur.
    const pauseAccentAnimation = () => {
      if (accentAnimationTimer !== null) {
        window.clearTimeout(accentAnimationTimer);
        accentAnimationTimer = null;
      }
    };

    // Motion's spring slides do not necessarily appear in document.getAnimations().
    // Cover their opening/closing work and resize drags before a root-token tick can interrupt them.
    let shellPanelQuietUntil = 0;
    const unsubscribeShellMotion = useUIStore.subscribe((state, previous) => {
      if (
        state.sidebarOpen !== previous.sidebarOpen ||
        state.rightPanelOpen !== previous.rightPanelOpen ||
        state.trackerPanelOpen !== previous.trackerPanelOpen ||
        state.sidebarWidth !== previous.sidebarWidth ||
        state.rightPanelWidth !== previous.rightPanelWidth ||
        state.trackerPanelSizeProfile !== previous.trackerPanelSizeProfile
      ) {
        shellPanelQuietUntil = performance.now() + SHELL_PANEL_ACCENT_QUIET_MS;
      }
    });

    const queueAccentAnimationTick = () => {
      if (accentAnimationTimer !== null) return;

      accentAnimationTimer = window.setTimeout(() => {
        accentAnimationTimer = null;
        if (
          !accentAnimationEnabled ||
          !canRunAccentAnimation(reducedMotionQuery, reduceAmbientEffects || fightOnScreen)
        ) {
          stopAccentAnimation();
          return;
        }
        // A tick restyles the whole app; skip it while a sidebar slides so the slide does not stall.
        const sidebarSliding =
          document.documentElement.dataset.marinaraResizing === "col" ||
          performance.now() < shellPanelQuietUntil ||
          document.getAnimations?.()?.some(
            (animation) =>
              // Only the slot's own width slide; a theme animation on the slot must not freeze the accent.
              animation instanceof CSSTransition &&
              animation.transitionProperty === "width" &&
              (animation.effect as KeyframeEffect | null)?.target?.classList.contains("mari-shell-panel-slot"),
          );
        if (!sidebarSliding) applyLiveAccent();
        queueAccentAnimationTick();
      }, ACCENT_RGB_TICK_MS);
    };

    const startAccentAnimation = () => {
      staticAccentApplied = false;
      root.dataset.marinaraAccentAnimation =
        animatedAccentIsGradient && animatedGradientStops.length > 1 ? "gradient" : "solid";
      if (usesTimerDrivenAccentAnimation) {
        queueAccentAnimationTick();
      }
    };

    const syncAccentAnimationState = () => {
      const motion = accentMotion({
        canRun:
          accentAnimationEnabled && canRunAccentAnimation(reducedMotionQuery, reduceAmbientEffects || fightOnScreen),
        typing: isTextEntryFocused(),
        resting: root.dataset.marinaraIdleRest === "true",
      });
      if (motion === "run") {
        startAccentAnimation();
      } else if (motion === "hold") {
        // Root accent ticks invalidate styles across the entire Roleplay
        // surface in Firefox. Freeze the current accent while the user is
        // typing, then resume from the next tick after focus leaves. The same
        // while the app rests: two restyles a second for nobody.
        pauseAccentAnimation();
      } else if (!staticAccentApplied || accentAnimationTimer !== null) {
        stopAccentAnimation();
      }
    };

    const handleIdleRestChange = () => {
      if (root.dataset.marinaraIdleRest === "true") accentClock.rest();
      else accentClock.wake();
      syncAccentAnimationState();
    };

    const handleVisibilityChange = () => {
      syncAccentAnimationState();
    };

    if (accentAnimationEnabled) {
      // Ticks only touch foreground tokens, so set surface, sidebar and glow once here.
      if (accent) applyStaticAccent();
      else {
        for (const name of ["--accent", "--sidebar-accent", "--sidebar-accent-foreground", "--glow-primary"]) {
          root.style.removeProperty(name);
        }
      }
      // Keep the custom cursor on the selected solid accent. Resolving it after
      // live root-token writes forces a synchronous app-wide style flush.
      applyCursorAccent(solidAccent);
      setAccentModeDataset();
    } else {
      applyStaticAccent();
      staticAccentApplied = true;
    }
    syncAccentAnimationState();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", syncAccentAnimationState);
    window.addEventListener("blur", syncAccentAnimationState);
    window.addEventListener("pageshow", syncAccentAnimationState);
    window.addEventListener("pagehide", syncAccentAnimationState);
    document.addEventListener("focusin", syncAccentAnimationState);
    document.addEventListener("focusout", syncAccentAnimationState);
    window.addEventListener(IDLE_REST_CHANGE_EVENT, handleIdleRestChange);
    if (customCursorEnabled) {
      window.addEventListener("wheel", freezeCursorRecolorDuringScroll, { capture: true, passive: true });
    }
    reducedMotionQuery.addEventListener("change", syncAccentAnimationState);

    return () => {
      unsubscribeShellMotion();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", syncAccentAnimationState);
      window.removeEventListener("blur", syncAccentAnimationState);
      window.removeEventListener("pageshow", syncAccentAnimationState);
      window.removeEventListener("pagehide", syncAccentAnimationState);
      document.removeEventListener("focusin", syncAccentAnimationState);
      document.removeEventListener("focusout", syncAccentAnimationState);
      window.removeEventListener(IDLE_REST_CHANGE_EVENT, handleIdleRestChange);
      if (customCursorEnabled) {
        window.removeEventListener("wheel", freezeCursorRecolorDuringScroll, true);
      }
      reducedMotionQuery.removeEventListener("change", syncAccentAnimationState);
      if (accentAnimationTimer !== null) {
        window.clearTimeout(accentAnimationTimer);
      }
      if (cursorRecolorFreezeTimer !== null) {
        window.clearTimeout(cursorRecolorFreezeTimer);
      }
      delete root.dataset.marinaraAccentAnimation;
      delete root.dataset.marinaraCursorRecolorFrozen;
    };
  }, [
    appAccentColor,
    appAccentPulseMode,
    appAccentRgbMode,
    customCursorEnabled,
    overhaulLook,
    reduceAmbientEffects,
    fightOnScreen,
    theme,
    themeAccentPulseConfig.enabled,
    themeAccentPulseConfig.source,
    visualTheme,
  ]);

  useEffect(() => {
    const textColor = chatChromeTextColor.trim();
    const variables = ["--marinara-chat-chrome-text"];

    if (textColor) {
      const resolvedColor = getCssColorFallback(textColor, getDefaultChatChromeTextColor(theme));
      variables.forEach((variable) => setRootVar(variable, resolvedColor));
    } else {
      variables.forEach((variable) => removeRootVar(variable));
    }
  }, [chatChromeTextColor, theme]);

  // Apply visual theme (default / sillytavern) to the document root
  useEffect(() => {
    if (visualTheme && visualTheme !== "default") {
      document.documentElement.dataset.visualTheme = visualTheme;
    } else {
      delete document.documentElement.dataset.visualTheme;
    }
  }, [visualTheme]);

  // Seasonal look of the day (styles/themes/seasonal-*.css), layered over every theme until it ends.
  useEffect(() => {
    if (seasonal.themeId) document.documentElement.dataset.seasonalTheme = seasonal.themeId;
    else delete document.documentElement.dataset.seasonalTheme;
  }, [seasonal.themeId]);

  useEffect(() => {
    // The control just used (Display size, or the focused field) stays where it was on screen: every rem above it
    // grows or shrinks with the new size, which threw the page far up or down (QC panel 5, p7-14).
    const displaySize = document.querySelector<HTMLElement>('[id$="display-size"]');
    const displaySizeRect = displaySize?.getBoundingClientRect();
    const anchor =
      displaySizeRect &&
      displaySizeRect.height > 0 &&
      displaySizeRect.bottom > 0 &&
      displaySizeRect.top < window.innerHeight
        ? displaySize
        : document.activeElement instanceof HTMLElement && document.activeElement !== document.body
          ? document.activeElement
          : null;
    const anchorTop = anchor?.isConnected ? anchor.getBoundingClientRect().top : null;
    document.documentElement.style.fontSize = `${fontSize}px`;
    // Pixel-sized parts of the new layout (icons, the top bar's buttons) scale by this, so they grow
    // with the text instead of staying put (theming panel H4). 1 at the default size.
    setRootVar("--ov-ui-scale", String(Math.round((fontSize / 17) * 1000) / 1000));
    // Large text: layouts that would clip (the phone's chat title) switch to their roomier form.
    if (fontSize >= 19) document.documentElement.dataset.mariLargeText = "";
    else delete document.documentElement.dataset.mariLargeText;
    if (!anchor || anchorTop === null) return;
    const keepAnchor = () => {
      if (!anchor.isConnected) return;
      const shift = anchor.getBoundingClientRect().top - anchorTop;
      if (Math.abs(shift) <= 1) return;
      let scroller = anchor.parentElement;
      while (
        scroller &&
        !(scroller.scrollHeight > scroller.clientHeight && /auto|scroll/.test(getComputedStyle(scroller).overflowY))
      )
        scroller = scroller.parentElement;
      (scroller ?? document.scrollingElement)?.scrollBy({ top: shift, behavior: "instant" });
    };
    keepAnchor();
    // Parts that size themselves after the change (measured rows, the sidebar's scale) settle a frame or two later.
    const frame = requestAnimationFrame(() => requestAnimationFrame(keepAnchor));
    const late = window.setTimeout(keepAnchor, 400);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(late);
    };
  }, [fontSize]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    let cancelled = false;
    // In-flight guard: visibility flips against a frozen server must reuse the
    // one pending check instead of stacking a new leaked fetch each time.
    let checkInFlight = false;

    const checkVersion = async () => {
      if (checkInFlight) return;
      checkInFlight = true;
      try {
        const res = await fetch("/api/health", {
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
          signal: requestTimeoutSignal(VERSION_CHECK_TIMEOUT_MS),
        });

        if (!res.ok) {
          return;
        }

        const { version, build } = (await res.json()) as HealthResponse;
        // An untrusted caller gets only `{ status: "ok" }`, which says nothing about the build.
        if (cancelled || !version) {
          return;
        }

        const health = { version, build };
        const serverBuild = getServerRuntimeBuild(health);
        if (isRuntimeBuildCurrent(APP_VERSION, CLIENT_BUILD, health)) {
          return;
        }

        showAppUpdatePrompt(() => recoverFromVersionSkew(serverBuild));
      } catch {
        // Ignore version checks when the network is unavailable or timed out.
      } finally {
        checkInFlight = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void checkVersion();
      }
    };

    void checkVersion();
    const intervalId = window.setInterval(() => {
      void checkVersion();
    }, VERSION_CHECK_INTERVAL_MS);

    window.addEventListener("pageshow", checkVersion);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("pageshow", checkVersion);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Apply custom font family via CSS variable
  useEffect(() => {
    const family = fontFamily ? stripFontFamilyQuotes(fontFamily) : "";
    if (family) {
      setRootVar("--font-user", toCssFontFamilyValue(family));
      // Prompt fields (mari-prompt-font) stay monospace until a font is picked, then use the full app stack.
      setRootVar("--font-prompt", "var(--font-y2k)");
    } else {
      removeRootVar("--font-user");
      removeRootVar("--font-prompt");
    }
  }, [fontFamily]);

  useEffect(() => {
    const root = document.documentElement;
    if (chatWidgetPreset === "default") delete root.dataset.chatWidgetPreset;
    else root.dataset.chatWidgetPreset = chatWidgetPreset;
    const shape =
      chatWidgetShape !== "preset"
        ? chatWidgetShape
        : chatWidgetPreset === "dottore"
          ? "cut-corner"
          : chatWidgetPreset === "mari"
            ? "arched"
            : null;
    if (shape) root.dataset.chatWidgetShape = shape;
    else delete root.dataset.chatWidgetShape;
    const font = getChatWidgetFontFamily(chatWidgetFont);
    if (font) setRootVar("--mari-widget-font-override", font);
    else removeRootVar("--mari-widget-font-override");
  }, [chatWidgetPreset, chatWidgetFont, chatWidgetShape]);

  useEffect(() => {
    const root = document.documentElement;
    if (chatWidgetButtonSize === null) {
      delete root.dataset.chatWidgetButtonSize;
      removeRootVar("--mari-window-bubble-size");
    } else {
      root.dataset.chatWidgetButtonSize = String(chatWidgetButtonSize);
      setRootVar("--mari-window-bubble-size", `${chatWidgetButtonSize}px`);
    }
  }, [chatWidgetButtonSize]);

  useEffect(() => {
    // Root-authored gradient variables resolve their alpha here before inheritance.
    setRootVar("--mari-rp-bubble-opacity", String(chatFontOpacity / 100));
    const colors = getChatWidgetColorStyle({
      border: chatWidgetBorderColor,
      background: chatWidgetBackgroundColor,
      text: chatWidgetTextColor,
    });
    const roles = getChatWidgetColorRoles(colors);
    if (roles) document.documentElement.dataset.chatWidgetColors = roles;
    else delete document.documentElement.dataset.chatWidgetColors;
    for (const property of CHAT_WIDGET_COLOR_PROPERTIES) {
      const value = colors[property];
      if (value) setRootVar(property, value);
      else removeRootVar(property);
    }
    return roles.split(" ").includes("text") ? holdChatWidgetTextLeaves() : undefined;
  }, [chatWidgetBorderColor, chatWidgetBackgroundColor, chatWidgetTextColor, chatFontOpacity]);

  // A theme that sets --mari-chat-* hooks turns the matching part on by itself (theming batch 5).
  const themeChatHooks = useThemeChatHooks();
  useEffect(() => {
    const root = document.documentElement;
    for (const [attribute, enabled] of [
      ["data-chat-widget-apply-font", chatWidgetApplyFont || themeChatHooks.font],
      ["data-chat-widget-apply-shape", chatWidgetApplyShape || themeChatHooks.shape],
      ["data-chat-widget-apply-colors", chatWidgetApplyColors || themeChatHooks.colors],
      ["data-menu-tint", tintMenus],
    ] as const) {
      if (enabled) root.setAttribute(attribute, "true");
      else root.removeAttribute(attribute);
    }
  }, [chatWidgetApplyFont, chatWidgetApplyShape, chatWidgetApplyColors, themeChatHooks, tintMenus]);

  // Register custom font faces without forcing every shard to load at startup.
  const { data: customFonts } = useQuery<CustomFontFace[]>({
    queryKey: customFontKeys.all,
    queryFn: () => api.get("/fonts"),
    staleTime: Infinity,
  });

  useEffect(() => {
    if (!customFonts?.length) return;

    // Prefer FontFace API over injecting CSS into a <style> tag to avoid CSS injection
    if (typeof FontFace === "undefined" || !document.fonts) {
      return;
    }

    customFonts.forEach((f) => {
      if (!f.family || !f.url) {
        return;
      }

      try {
        const family = stripFontFamilyQuotes(f.family);
        if (!family) {
          return;
        }

        const key = customFontFaceKey(family, f);
        if (registeredCustomFontFaceKeys.has(key)) {
          return;
        }

        const fontFace = new FontFace(family, `url("${f.url}")`, {
          display: "swap",
          weight: f.weight ?? "400",
          style: f.style ?? "normal",
          ...(f.unicodeRange ? { unicodeRange: f.unicodeRange } : {}),
        });

        document.fonts.add(fontFace);
        registeredCustomFontFaceKeys.add(key);
      } catch {
        // Ignore construction errors for invalid font definitions
      }
    });
  }, [customFonts]);

  // Nothing else that shows is mounted meanwhile: no tour, notice, banner or toast can open over the screen or behind it.
  if (firstStart !== "over") {
    return (
      <div className="mari-app-background-paint fixed inset-0">
        {/* The effects above read the theme's colors from the page, and do not run again when the app opens. */}
        <CustomThemeInjector />
        {(termsStatus === "age" || termsStatus === "terms") && (
          <Suspense fallback={null}>
            <LazyFirstStartTermsScreen ask={termsStatus} onAdult={confirmAdult} onAccept={acceptTerms} />
          </Suspense>
        )}
        {firstStart === "ask" && (
          <Suspense fallback={null}>
            <LazyFirstStartLanguageScreen />
          </Suspense>
        )}
      </div>
    );
  }

  return (
    <>
      <CustomThemeInjector />
      <TapTimings />
      {/* The theme notices belong to the window, not each split side: one in the narrow second side
          covered its last messages and the composer (audit SV25). */}
      {SPLIT_PANE ? null : <ThemeSafetyHost />}
      <ServerConsoleHost />
      <UiStyleOverridesInjector />
      <PersonalExtensionInjector />
      {SPLIT_PANE ? null : <ChibiProfessorMariEasterEgg />}
      <Suspense fallback={null}>
        <LazyAppShell
          chatWindowIntroAllowed={
            !SPLIT_PANE &&
            !introductionOpen &&
            whatsNewResolved &&
            !hasModalOpen &&
            !hasAppDialogOpen &&
            !whatsNewOpen &&
            !migrationNoticePending &&
            !migrationNotice &&
            agentUpdatesResolved &&
            !agentUpdateOpen &&
            !seasonalGreetingOpen &&
            !aiBasicsOfferOpen &&
            (!HAS_LOCAL_MODELS || !showDownloadModal)
          }
          onChatWindowIntroOpenChange={setChatWindowIntroOpen}
        />
      </Suspense>
      {/* Split view: the second side leaves What's new, notices and downloads to the main window. */}
      {SPLIT_PANE ? null : (
        <>
          <WhatsNewModal
            presentationAllowed={
              !introductionOpen && !hasModalOpen && !hasAppDialogOpen && (!HAS_LOCAL_MODELS || !showDownloadModal)
            }
            onOpenChange={setWhatsNewOpen}
            onResolved={handleWhatsNewResolved}
          />
          <StorageMigrationNoticeModal
            presentationAllowed={
              !introductionOpen &&
              whatsNewResolved &&
              !hasModalOpen &&
              !hasAppDialogOpen &&
              !whatsNewOpen &&
              (!HAS_LOCAL_MODELS || !showDownloadModal)
            }
          />
          {RUNS_ON_PHONE && (
            <AppChannelUpdatePrompt
              allowed={
                !introductionOpen &&
                whatsNewResolved &&
                !hasModalOpen &&
                !hasAppDialogOpen &&
                !whatsNewOpen &&
                !migrationNoticePending &&
                !migrationNotice &&
                !agentUpdateOpen &&
                !seasonalGreetingOpen &&
                !chatWindowIntroOpen
              }
            />
          )}
          <AgentUpdatePrompter
            onOpenChange={setAgentUpdateOpen}
            onResolved={handleAgentUpdatesResolved}
            presentationAllowed={
              !introductionOpen &&
              whatsNewResolved &&
              !hasModalOpen &&
              !hasAppDialogOpen &&
              !whatsNewOpen &&
              !migrationNoticePending &&
              !migrationNotice &&
              !chatWindowIntroOpen &&
              !seasonalGreetingOpen &&
              (!HAS_LOCAL_MODELS || !showDownloadModal)
            }
          />
          <SeasonalGreetingModal
            themeId={seasonal.themeId}
            pending={seasonal.showGreeting}
            onShown={seasonal.markGreeted}
            onTurnOff={seasonal.turnOff}
            onOpenChange={setSeasonalGreetingOpen}
            presentationAllowed={
              !introductionOpen &&
              whatsNewResolved &&
              !hasModalOpen &&
              !hasAppDialogOpen &&
              !whatsNewOpen &&
              !migrationNoticePending &&
              !migrationNotice &&
              agentUpdatesResolved &&
              !agentUpdateOpen &&
              !chatWindowIntroOpen &&
              !aiBasicsOfferOpen &&
              (!HAS_LOCAL_MODELS || !showDownloadModal)
            }
          />
          <AiBasicsOffer
            onOpenChange={setAiBasicsOfferOpen}
            presentationAllowed={
              !introductionOpen &&
              whatsNewResolved &&
              !hasModalOpen &&
              !hasAppDialogOpen &&
              !whatsNewOpen &&
              !migrationNoticePending &&
              !migrationNotice &&
              agentUpdatesResolved &&
              !agentUpdateOpen &&
              !chatWindowIntroOpen &&
              !seasonalGreetingOpen &&
              (!HAS_LOCAL_MODELS || !showDownloadModal)
            }
          />
          {HAS_LOCAL_MODELS && (
            <ModelDownloadModal open={showDownloadModal} onClose={() => setShowDownloadModal(false)} />
          )}
        </>
      )}
      {/* Not in the lazy ModalRenderer: the server goes down right after this sheet opens. */}
      {restartModal ? (
        <ServerRestartModal open beforeBootId={restartModal.props?.beforeBootId as string | undefined} />
      ) : (
        hasModalOpen && (
          <Suspense fallback={null}>
            <LazyModalRenderer />
          </Suspense>
        )
      )}
      <AppDialogRenderer />
      {LazyProviderPermissionSheet && (
        <Suspense fallback={null}>
          <LazyProviderPermissionSheet
            presentationAllowed={
              !introductionQuestion &&
              !hasModalOpen &&
              !hasAppDialogOpen &&
              !whatsNewOpen &&
              !migrationNotice &&
              !agentUpdateOpen &&
              !seasonalGreetingOpen &&
              !chatWindowIntroOpen
            }
          />
        </Suspense>
      )}
      <AppBannerHost />
      <SpriteGeneratorHost />
      <div
        ref={toasterHostRef}
        // Sonner slides top toasts upward and extends their hover area above the visible box.
        // Clip both at the header edge so they cannot intercept its controls, even during motion.
        className={
          toastsAtTop
            ? "pointer-events-none fixed inset-0 z-(--mari-layer-toaster) [&_[data-sonner-toast]]:pointer-events-auto"
            : undefined
        }
        style={toastsAtTop ? { clipPath: `inset(max(0px, calc(${phoneToastOffsetTop} - 8px)) 0 0 0)` } : undefined}
        // Interacting with a toast (including its close button) must not count
        // as an outside click for chat floating panels — otherwise dismissing
        // a toast closes the settings/gallery drawer (and any modal inside it).
        data-chat-floating-panel
        onClickCapture={(event) => {
          if (!(event.target instanceof Element)) return;
          if (event.target.closest("[data-close-button],button[aria-label^='Close'],button[aria-label^='Dismiss']")) {
            toast.dismiss();
          }
        }}
      >
        <Toaster
          position={toastPlace.position}
          swipeDirections={["left", "right", toastPlace.swipe]}
          // Sonner's mobileOffset applies only up to 600px; wider touch shells and phone landscape
          // need the same clearance without changing desktop placement or bottom notifications.
          offset={{
            top: toastsAtTop ? phoneToastOffsetTop : `max(4rem, ${belowAppBanner})`,
            bottom: toastsAtTop ? "4rem" : `max(1rem, var(${TOAST_BOTTOM_VARIABLE}, 0px))`,
            left: "4rem",
            right: cornerToasts ? "1rem" : "4rem",
          }}
          mobileOffset={{
            // On the mobile omnibar the toast sits under the omnibar's own header
            // (search field + status row) instead of the app's top bar, so it
            // needs more clearance than the app-shell top offset below. Elsewhere
            // it sits below the window, editor, panel or chat header rows, and
            // never higher than under the top bar.
            top: phoneToastOffsetTop,
            // Above the composer (and above the home indicator), as on a computer.
            bottom: `max(calc(var(--mari-bottom-clearance) + 0.5rem), var(${TOAST_BOTTOM_VARIABLE}, 0px))`,
          }}
          theme={theme}
          // Screen readers hear "Notifications"; the Alt+T jump is only offered where there is a keyboard to press it.
          containerAriaLabel={i18n.t("ui.app.notificationsRegion")}
          hotkey={isTouchDevice() ? [] : undefined}
          closeButton
          duration={TOAST_DURATION_MS}
          visibleToasts={TOAST_VISIBLE_LIMIT}
          toastOptions={{
            style: {
              fontFamily: "var(--mari-font-ui)",
              background: "var(--card)",
              border: "1px solid var(--marinara-chat-chrome-panel-border)",
              color: "var(--foreground)",
              userSelect: "text",
              WebkitUserSelect: "text",
            },
          }}
        />
      </div>
    </>
  );
}
