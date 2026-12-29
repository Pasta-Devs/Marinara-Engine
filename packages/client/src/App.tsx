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
import { ServerConsoleHost } from "./components/layout/ServerConsoleHost";
import { UiStyleOverridesInjector } from "./components/layout/UiStyleOverridesInjector";
import { PersonalExtensionInjector } from "./components/layout/PersonalExtensionInjector";
import { ModelDownloadModal } from "./components/modals/ModelDownloadModal";
import { WhatsNewModal } from "./components/modals/WhatsNewModal";
import { ServerRestartModal } from "./components/modals/ServerRestartModal";
import { useRestartSheetFromOtherTabs } from "./hooks/use-server-restart";
import { StorageMigrationNoticeModal } from "./components/modals/StorageMigrationNoticeModal";
import { SeasonalGreetingModal } from "./components/modals/SeasonalGreetingModal";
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
import {
  getDefaultAppAccentColor,
  getDefaultAppBackgroundColor,
  getDefaultChatChromeTextColor,
  isMobileShellViewport,
  MOBILE_SHELL_MEDIA_QUERY,
  normalizeAppBackgroundColor,
  selectSettingsShown,
  useUIStore,
} from "./stores/ui.store";
import { normalizeUiStyleOverride } from "./lib/ui-style-overrides";
import { useSidecarStore } from "./stores/sidecar.store";
import { useDialogStore } from "./stores/dialog.store";
import { useProviderPermissionStore } from "./stores/provider-permission.store";
import { accentMotion, createAccentClock, gradientAccentAt, solidAccentAt } from "./lib/accent-animation";
import { api, requestTimeoutSignal } from "./lib/api-client";
import {
  forceRefreshSpa,
  getMissingScriptRecovery,
  reloadBrowser,
  subscribeMissingScriptRecovery,
} from "./lib/browser-runtime";
import { describeRenderError, recordClientError } from "./lib/client-runtime-diagnostics";
import { showAppUpdatePrompt } from "./lib/app-update-prompt";
import { UI_PERSISTENCE_HOST_COPY } from "./lib/ui-persistence";
import { formatRuntimeBuild, getServerRuntimeBuild, isRuntimeBuildCurrent } from "./lib/runtime-build";
import {
  contrastRatio,
  getCssColorFallback,
  getCssGradientColorStops,
  isCssGradient,
  paintSrgbColor,
  RAINBOW_GRADIENT_PRESET,
  READABLE_TEXT_CONTRAST,
} from "./lib/css-colors";
import { normalizeThemeCss } from "./lib/theme-css";
import { syncChatAddress } from "./lib/chat-insights";
import {
  CHAT_WIDGET_COLOR_PROPERTIES,
  getChatWidgetColorRoles,
  getChatWidgetColorStyle,
} from "./lib/chat-widget-colors";
import { getChatWidgetFontFamily, stripFontFamilyQuotes, toCssFontFamilyValue } from "./lib/font-family";
import { useLegacyThemeMigration, useThemes } from "./hooks/use-themes";
import { useSettingsSync } from "./hooks/use-settings-sync";
import { useFirstStartTerms } from "./hooks/use-first-start-terms";
import { useStorageMigrationNotice } from "./hooks/use-storage-migration-notice";
import { useSeasonalTheme } from "./hooks/use-seasonal-theme";
import { useCustomNotificationSoundStatus } from "./hooks/use-custom-notification-sound";
import { useReducedAmbientEffects } from "./hooks/use-reduced-ambient-effects";
import { installLongTaskWarner } from "./lib/perf-diagnostics";
import { getStoreBackLayers } from "./lib/back-layers";
import { initBackNavigation, syncBackNavigation } from "./lib/back-navigation";
import { setCustomNotificationSoundUrl } from "./lib/notification-sound";
import { PHONE_TOAST_TOP_VARIABLE, watchPhoneToastTop } from "./lib/phone-toast-top";
import { useCombatScreenStore } from "./stores/combat-screen.store";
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
  const { appAccentColor, chatChromeTextColor, theme } = useUIStore.getState();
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
    "--marinara-chat-chrome-accent": accent,
    "--marinara-chat-chrome-accent-gradient": accentGradient,
    "--marinara-chat-chrome-text": chromeText,
  } as CSSProperties;
}

type RecoveryState = { error: unknown; hasError: boolean; componentStack?: string | null };

export class AppRecoveryBoundary extends Component<{ children: ReactNode }, RecoveryState> {
  state: RecoveryState = { error: null, hasError: false };

  static getDerivedStateFromError(error: unknown) {
    return { error, hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    recordClientError("render-error", error, info.componentStack);
    this.setState({ componentStack: info.componentStack });
    console.error("[AppRecoveryBoundary] Unhandled render error", error, info.componentStack);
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

  render() {
    if (!this.state.hasError) return this.props.children;
    const { error, componentStack } = this.state;
    return (
      <AppRecoveryPage error={error} componentStack={componentStack} onResetLocalUiState={this.resetLocalUiState} />
    );
  }
}

function AppRecoveryPage({
  error,
  componentStack,
  onResetLocalUiState,
}: {
  error: unknown;
  componentStack?: string | null;
  onResetLocalUiState: () => void;
}) {
  const { t } = useTranslation();
  const missingScript = useSyncExternalStore(subscribeMissingScriptRecovery, () => getMissingScriptRecovery(error));
  const serverUnreachable = missingScript === "unreachable";
  return (
    <div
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
            <pre className="mari-chrome-accent-text-muted mari-accent-animated mt-3 max-h-32 overflow-auto rounded-lg border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] p-2 text-xs">
              {describeRenderError(error, componentStack)}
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
              <button type="button" onClick={onResetLocalUiState} className="mari-chrome-control px-3 py-2 text-sm">
                {t("ui.app.recovery.reset")}
              </button>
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

function setAccentCursorVariable(root: HTMLElement, accent: string, theme: "dark" | "light") {
  const { fill, stroke } = getAccentCursorColors(accent, theme);
  const nextCursor = getAccentCursorValue(fill, stroke);

  root.style.setProperty("--marinara-custom-cursor-fill", fill);
  root.style.setProperty("--marinara-custom-cursor-stroke", stroke);
  root.style.setProperty("--cursor-pink", nextCursor);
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
  root.style.setProperty("--primary", accent);
  root.style.setProperty("--ring", accent);
  root.style.setProperty("--accent", getAccentSurface(surfaceAccent, theme));
  root.style.setProperty("--sidebar-accent", `color-mix(in srgb, ${surfaceAccent} 12%, transparent)`);
  root.style.setProperty("--sidebar-accent-foreground", accent);
  root.style.setProperty("--glow-primary", getAccentGlow(surfaceAccent, theme));
  root.style.setProperty("--marinara-app-accent-solid", accent);
  root.style.setProperty("--marinara-app-accent-gradient", gradient);
  root.style.setProperty("--marinara-chat-chrome-accent", accent);
  root.style.setProperty("--marinara-chat-chrome-accent-gradient", gradient);
  if (updateCursor) setAccentCursorVariable(root, accent, theme);
}

function clearCustomAppAccentVariables(root: HTMLElement) {
  APP_ACCENT_CUSTOM_VARIABLES.forEach((variable) => root.style.removeProperty(variable));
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
  const notificationPosition = useUIStore((s) => s.notificationPosition);
  const omnibarOpen = useUIStore((s) => s.omnibarOpen);
  const [isMobileShell, setIsMobileShell] = useState(isMobileShellViewport);
  const fontSize = useUIStore((s) => s.fontSize);
  const language = useUIStore((s) => s.language);
  const visualTheme = useUIStore((s) => s.visualTheme);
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
  // The Whole app part's background (draft first, as Save keeps it) also sets the page backing, theme-color and,
  // when the app's text reads on it, --background. A legacy Background Color the part could not hold still paints
  // when the part has none.
  const appBackgroundColor = useUIStore(
    (s) =>
      (s.uiStylePreview?.target === "app"
        ? normalizeUiStyleOverride(s.uiStylePreview.override)?.background
        : s.uiStyleOverrides.app?.background) ?? normalizeAppBackgroundColor(s.appBackgroundColor),
  );
  // The same part's text color recolors every text in the app, so the background's readability is checked against it.
  const appTextColor = useUIStore(
    (s) =>
      (s.uiStylePreview?.target === "app"
        ? normalizeUiStyleOverride(s.uiStylePreview.override)?.color
        : s.uiStyleOverrides.app?.color) ?? "",
  );
  const appAccentColor = useUIStore((s) => s.appAccentColor);
  const appAccentPulseMode = useUIStore((s) => s.appAccentPulseMode);
  const appAccentRgbMode = useUIStore((s) => s.appAccentRgbMode);
  const tintMenus = useUIStore((s) => s.tintMenus);
  const customCursorEnabled = useUIStore((s) => s.customCursorEnabled);
  const reduceAmbientEffects = useReducedAmbientEffects();
  // In a fight on a board colour is information (whose turn, what may be aimed at), so the accent
  // holds still while one is on screen rather than drifting as if something changed.
  const fightOnScreen = useCombatScreenStore((state) => state.round !== null || state.tacticalShowing);
  const chatChromeTextColor = useUIStore((s) => s.chatChromeTextColor);
  const hasModalOpen = useUIStore((s) => s.modal !== null);
  // The question about the introduction to AI roleplay, or one of its cards (#11696): the other first windows wait.
  const introductionOpen = useUIStore(isIntroductionOpen);
  // A card of the introduction leads on to the first chat, which needs the answer. The tour and the question do not.
  const introductionQuestion = useUIStore(
    (s) => !s.hasCompletedOnboarding || introductionStatus(s.aiIntroduction) === "new",
  );
  useRestartSheetFromOtherTabs();
  const restartModal = useUIStore((s) => (s.modal?.type === "server-restart" ? s.modal : null));
  const settingsTab = useUIStore((s) => s.settingsTab);
  const settingsShown = useUIStore(selectSettingsShown);
  const appearanceSettingsActive = settingsShown && settingsTab === "appearance";
  const { data: syncedThemes = [] } = useThemes();
  const { data: customNotificationSound } = useCustomNotificationSoundStatus();
  const activeCustomTheme = useMemo(() => syncedThemes.find((themeItem) => themeItem.isActive) ?? null, [syncedThemes]);
  const themeAccentPulseConfig = useMemo(
    () => getThemeAccentPulseConfig(activeCustomTheme?.css),
    [activeCustomTheme?.css],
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
  const handleWhatsNewResolved = useCallback(() => setWhatsNewResolved(true), []);
  // Shares the modal's query via the cache; gating the prompter on the QUERY
  // (pending or a notice still waiting) instead of the modal's open state
  // closes the race where the prompter fires in the window before the notice
  // fetch resolves.
  const { data: migrationNotice, isPending: migrationNoticePending } = useStorageMigrationNotice();

  useEffect(() => {
    setCustomNotificationSoundUrl(customNotificationSound?.url ?? null);
  }, [customNotificationSound?.url]);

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

  // A phone toast sits below the header rows at the top, never over their controls (lib/phone-toast-top).
  const toasterHostRef = useRef<HTMLDivElement>(null);
  const phoneToastsAtTop = isMobileShell && (omnibarOpen || notificationPosition !== "bottom");
  // Top toasts, such as the lasting update notice, stack under an app banner instead of over it.
  const belowAppBanner = `calc(var(${APP_BANNER_BOTTOM_VARIABLE}, 0px) + 8px)`;
  const phoneToastOffsetTop = omnibarOpen
    ? "calc(env(safe-area-inset-top) + 5rem)"
    : `max(calc(env(safe-area-inset-top) + 3.5rem), var(${PHONE_TOAST_TOP_VARIABLE}, 0px), ${belowAppBanner})`;
  useLayoutEffect(() => {
    if (!phoneToastsAtTop || !toasterHostRef.current) return;
    return watchPhoneToastTop(toasterHostRef.current);
  }, [phoneToastsAtTop, firstStart]);

  // Hardware / gesture back dismisses the topmost overlay instead of exiting.
  useEffect(() => {
    initBackNavigation(getStoreBackLayers);
    // Overlay state is persisted, so the app can boot with panels already open.
    syncBackNavigation();
    const unsubscribeUI = useUIStore.subscribe(syncBackNavigation);
    const unsubscribeDialog = useDialogStore.subscribe(syncBackNavigation);
    // Whether a shell panel counts as an overlay depends on the viewport.
    const shellQuery = window.matchMedia(MOBILE_SHELL_MEDIA_QUERY);
    shellQuery.addEventListener("change", syncBackNavigation);
    return () => {
      unsubscribeUI();
      unsubscribeDialog();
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
      root.style.setProperty("--marinara-app-background-paint", background);
    } else {
      root.style.removeProperty("--marinara-app-background-paint");
      root.style.removeProperty("--marinara-app-background-color");
    }

    const syncLiteralBackground = () => {
      // The app background becomes --background below only once its contrast check passes, so a
      // background that fails it leaves the theme's own surface rather than an unreadable one.
      root.style.removeProperty("--background");
      // iOS paints the safe-area/overscroll backing from the literal html/body
      // background-color, not from resolved custom properties (see index.html).
      // Read the rendered variables so visual themes, seasonal themes and injected
      // custom theme CSS are reflected instead of falling back to the stock scheme.
      const computedStyle = getComputedStyle(root);
      const computedBackground = computedStyle.getPropertyValue("--background").trim();
      // The page backing follows what the shell paints, even when --background stays the theme's.
      const paintedBackground = computedStyle.getPropertyValue("--marinara-app-background-paint").trim();
      let literalBackground = getCssColorFallback(paintedBackground || computedBackground, resolvedBackground);
      // Surfaces that lay a card wash over the app background (Home, Professor Mari, opaque modal backings)
      // stay readable on any color, so they keep the painted one even when --background stays the theme's.
      if (background) root.style.setProperty("--marinara-app-background-color", literalBackground);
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
      if (background) {
        // Editors, libraries and fields paint --background under the app's text: the Whole app part's
        // text color when it has one, otherwise the chrome text color. A dark app background in Light
        // mode (or a light one in Dark) would leave that text unreadable there, so the app background
        // becomes --background only while that text stays readable on it. Otherwise it still paints
        // the backdrop and those surfaces keep the theme's (#9741).
        const text = paint(
          backdrop,
          getCssColorFallback(appTextColor, "") || computedStyle.getPropertyValue("--marinara-chat-chrome-text").trim(),
        );
        if (contrastRatio(backdrop, text) >= READABLE_TEXT_CONTRAST) {
          root.style.setProperty("--background", resolvedBackground);
        }
      }
      // The stock dark background already matches the editor. Only blend a card over a
      // custom surface or the light theme, otherwise the built-in wash would be applied twice.
      const card = computedStyle.getPropertyValue("--card").trim();
      const defaultDarkCard = computedStyle.getPropertyValue("--marinara-default-dark-card").trim();
      const stockDark =
        theme === "dark" && !background && literalBackground === defaultBackground && card === defaultDarkCard;
      root.style.setProperty("--marinara-shell-surface", toRgb(stockDark ? backdrop : paint(backdrop, card)));
      literalBackground = toRgb(paint(backdrop, computedStyle.getPropertyValue("--marinara-topbar-surface").trim()));
      probe.remove();
      root.style.setProperty("--marinara-page-backing", literalBackground);
      root.style.setProperty("background-color", literalBackground, "important");
      document.body.style.setProperty("background-color", literalBackground, "important");
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", literalBackground);
    };

    syncLiteralBackground();
    const frame = requestAnimationFrame(syncLiteralBackground);
    return () => cancelAnimationFrame(frame);
  }, [
    activeCustomTheme?.css,
    appBackgroundColor,
    appTextColor,
    chatChromeTextColor,
    seasonal.themeId,
    theme,
    visualTheme,
  ]);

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
    const defaultAccent = getDefaultAppAccentColor();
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
    const accentAnimationEnabled = appAccentRgbMode || appAccentPulseMode || themeAccentPulseConfig.enabled;
    const usesTimerDrivenAccentAnimation = accentAnimationEnabled;

    root.style.setProperty("--marinara-app-accent-static", solidAccent);
    root.style.setProperty(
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
      // Pulse and RGB only touch the foreground-facing accent tokens. Recomputing surface,
      // sidebar, and glow tokens on every tick forces Firefox to restyle most
      // of the app and can briefly starve an otherwise independent canvas.
      root.style.setProperty("--primary", liveAccent);
      root.style.setProperty("--ring", liveAccent);
      root.style.setProperty("--marinara-app-accent-solid", liveAccent);
      root.style.setProperty("--marinara-app-accent-gradient", liveGradient);
      root.style.setProperty("--marinara-chat-chrome-accent", liveAccent);
      root.style.setProperty("--marinara-chat-chrome-accent-gradient", liveGradient);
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
              // Only the width slide of the slot or of a docked window's room (#10080); a theme animation on them
              // must not freeze the accent.
              animation instanceof CSSTransition &&
              animation.transitionProperty === "width" &&
              ["mari-shell-panel-slot", "mari-dock-space"].some((name) =>
                (animation.effect as KeyframeEffect | null)?.target?.classList.contains(name),
              ),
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
    reduceAmbientEffects,
    fightOnScreen,
    theme,
    themeAccentPulseConfig.enabled,
    themeAccentPulseConfig.source,
  ]);

  useEffect(() => {
    const root = document.documentElement;
    const textColor = chatChromeTextColor.trim();
    const variables = ["--marinara-chat-chrome-text"];

    if (textColor) {
      const resolvedColor = getCssColorFallback(textColor, getDefaultChatChromeTextColor(theme));
      variables.forEach((variable) => root.style.setProperty(variable, resolvedColor));
    } else {
      variables.forEach((variable) => root.style.removeProperty(variable));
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
    document.documentElement.style.fontSize = `${fontSize}px`;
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
    const rootStyle = document.documentElement.style;
    if (family) {
      rootStyle.setProperty("--font-user", toCssFontFamilyValue(family));
      // Prompt fields (mari-prompt-font) stay monospace until a font is picked, then use the full app stack.
      rootStyle.setProperty("--font-prompt", "var(--font-y2k)");
    } else {
      rootStyle.removeProperty("--font-user");
      rootStyle.removeProperty("--font-prompt");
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
    if (font) root.style.setProperty("--mari-widget-font-override", font);
    else root.style.removeProperty("--mari-widget-font-override");
  }, [chatWidgetPreset, chatWidgetFont, chatWidgetShape]);

  useEffect(() => {
    const root = document.documentElement;
    if (chatWidgetButtonSize === null) {
      delete root.dataset.chatWidgetButtonSize;
      root.style.removeProperty("--mari-window-bubble-size");
    } else {
      root.dataset.chatWidgetButtonSize = String(chatWidgetButtonSize);
      root.style.setProperty("--mari-window-bubble-size", `${chatWidgetButtonSize}px`);
    }
  }, [chatWidgetButtonSize]);

  useEffect(() => {
    // Root-authored gradient variables resolve their alpha here before inheritance.
    document.documentElement.style.setProperty("--mari-rp-bubble-opacity", String(chatFontOpacity / 100));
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
      if (value) document.documentElement.style.setProperty(property, value);
      else document.documentElement.style.removeProperty(property);
    }
  }, [chatWidgetBorderColor, chatWidgetBackgroundColor, chatWidgetTextColor, chatFontOpacity]);

  useEffect(() => {
    const root = document.documentElement;
    for (const [attribute, enabled] of [
      ["data-chat-widget-apply-font", chatWidgetApplyFont],
      ["data-chat-widget-apply-shape", chatWidgetApplyShape],
      ["data-chat-widget-apply-colors", chatWidgetApplyColors],
      ["data-menu-tint", tintMenus],
    ] as const) {
      if (enabled) root.setAttribute(attribute, "true");
      else root.removeAttribute(attribute);
    }
  }, [chatWidgetApplyFont, chatWidgetApplyShape, chatWidgetApplyColors, tintMenus]);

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
      <ServerConsoleHost />
      <UiStyleOverridesInjector />
      <PersonalExtensionInjector />
      <ChibiProfessorMariEasterEgg />
      <Suspense fallback={null}>
        <LazyAppShell
          chatWindowIntroAllowed={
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
            (!HAS_LOCAL_MODELS || !showDownloadModal)
          }
          onChatWindowIntroOpenChange={setChatWindowIntroOpen}
        />
      </Suspense>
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
          (!HAS_LOCAL_MODELS || !showDownloadModal)
        }
      />
      {HAS_LOCAL_MODELS && <ModelDownloadModal open={showDownloadModal} onClose={() => setShowDownloadModal(false)} />}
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
      <div
        ref={toasterHostRef}
        // Sonner slides top toasts upward and extends their hover area above the visible box.
        // Clip both at the header edge so they cannot intercept its controls, even during motion.
        className={
          phoneToastsAtTop
            ? "pointer-events-none fixed inset-0 z-(--mari-layer-toaster) [&_[data-sonner-toast]]:pointer-events-auto"
            : undefined
        }
        style={phoneToastsAtTop ? { clipPath: `inset(max(0px, calc(${phoneToastOffsetTop} - 8px)) 0 0 0)` } : undefined}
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
          position={
            omnibarOpen
              ? isMobileShell
                ? "top-center"
                : "bottom-right"
              : notificationPosition === "bottom"
                ? "bottom-center"
                : "top-center"
          }
          swipeDirections={[
            "left",
            "right",
            omnibarOpen ? (isMobileShell ? "top" : "bottom") : notificationPosition === "bottom" ? "bottom" : "top",
          ]}
          // Sonner's mobileOffset applies only up to 600px; wider touch shells and phone landscape
          // need the same clearance without changing desktop placement or bottom notifications.
          offset={{
            top: phoneToastsAtTop ? phoneToastOffsetTop : `max(4rem, ${belowAppBanner})`,
            bottom: "4rem",
            left: "4rem",
            right: "4rem",
          }}
          mobileOffset={{
            // On the mobile omnibar the toast sits under the omnibar's own header
            // (search field + status row) instead of the app's top bar, so it
            // needs more clearance than the app-shell top offset below. Elsewhere
            // it sits below the window, editor, panel or chat header rows, and
            // never higher than under the top bar.
            top: phoneToastOffsetTop,
            bottom: "max(1rem, var(--mari-bottom-clearance))",
          }}
          theme={theme}
          closeButton
          duration={TOAST_DURATION_MS}
          visibleToasts={TOAST_VISIBLE_LIMIT}
          toastOptions={{
            style: {
              fontFamily: "var(--font-y2k)",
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
