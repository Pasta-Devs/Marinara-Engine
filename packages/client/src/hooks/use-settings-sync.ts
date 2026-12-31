// Hook: Cross-device UI settings sync
// On mount: fetches the server's saved settings blob and overlays it onto the
// UI store so every browser/device sees the same shared preferences. Device-
// local preferences such as interface and chat text size stay in browser
// storage and are ignored when older server blobs still contain them. If the
// server has no blob yet, the current local shared state is pushed as the
// initial seed (one-time migration for users upgrading from browser-only
// storage).
//
// While the app runs: subscribes to UI store changes, debounces serialization,
// and pushes the synced subset to the server. Only user-facing preference
// edits trigger a push — transient UI state (modal open, detail panels, etc.)
// is filtered out via `pickSyncedSettings`.
import { useEffect } from "react";
import { toast } from "sonner";
import {
  MAX_APP_SETTINGS_VALUE_LENGTH,
  normalizeImageStyleProfileSettings,
  normalizeQuoteFormat,
  type AppSettingsResponse,
} from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import {
  applyServerBrowserKeys,
  applySharedBrowserKeys,
  markSharedBrowserKeysMerged,
  readSharedBrowserKeys,
  watchSharedBrowserKeys,
} from "../lib/shared-browser-keys";
import { applyOverhaulPrefs, pickOverhaulPrefs, useOverhaulStore } from "../stores/overhaul.store";
import { normalizeBasicPanelSort, normalizeLibrarySort } from "../lib/panel-sort";
import { writeStoredText } from "../lib/stored-settings";
import { translate } from "../localization/i18n";
import { normalizeConversationTimeZone } from "../lib/conversation-time-zone";
import { resolveFirstStartLanguage } from "../lib/first-start-language";
import { normalizeApprovedRemoteImageUrls } from "../lib/remote-images";
import { normalizeComposerMenuPins } from "../lib/composer-menu-pins";
import { normalizeUiStyleOverrides, normalizeUiStylePresets } from "../lib/ui-style-overrides";
import { normalizeChatWidgetFont } from "../lib/font-family";
import { followHardwareAcceleration, savedReducedEffectsSetBy } from "../lib/hardware-acceleration";
import { freshIntroduction, isNewInstall } from "../lib/ai-introduction-state";
import {
  normalizeChatWidgetColor,
  normalizeChatWidgetButtonSize,
  normalizeChatWidgetPreset,
  normalizeChatWidgetShape,
  normalizeTrackerPanelCollapsedSections,
  normalizeTrackerPanelSectionOrder,
  normalizeTrackerPanelSizeProfile,
  normalizeTrackerStatDisplayMode,
  normalizeTrackerTemperatureUnit,
  normalizeTrackerThoughtBubbleDisplay,
  normalizeScenePromptPreferences,
  migrateConvoGradient,
  normalizeConversationBackgroundImageOpacity,
  normalizeMariWindowHeightRem,
  normalizeMariWindowWidthRem,
  normalizeChatBackgroundOverlays,
  normalizeMariCompanionWidthRem,
  normalizeRoleplayChatWidthPercent,
  normalizeConversationWidthPercent,
  normalizeSidebarSide,
  normalizeChatListSort,
  normalizeCharacterLibrarySort,
  normalizeLorebookPanelSort,
  normalizeOmnibarWindowWidthRem,
  normalizeOmnibarWindowHeightRem,
  pickSyncedSettings,
  useUIStore,
} from "../stores/ui.store";
import {
  DEVICE_LOOK_KEYS,
  SETTINGS_PUSH_NOW_EVENT,
  pickLook,
  useDeviceLookStore,
  withSharedLook,
} from "../stores/device-look.store";
import { mergeSyncedChanges, readSyncBase, writeSyncBase } from "../lib/settings-sync-merge";
import { SEASONAL_THEMES, SeasonalThemeId, seasonYear, seasonalThemeAt } from "../lib/seasonal-themes";
import { getMariAppearancePack } from "../lib/mari-work-animations";
import { readStoredText, removeStoredValue } from "../lib/stored-settings";
import { requestTimeoutSignal } from "../lib/api-client";
import { useUIStoreAtMinute } from "./use-seasonal-theme";

const SETTINGS_KEY = "ui";
const SETTINGS_PATH = `/app-settings/${SETTINGS_KEY}`;
const LOCAL_SETTINGS_KEY = "marinara-engine-ui";
const LOCAL_UPDATED_AT_KEY = "marinara-engine-ui-updated-at";
const DEBOUNCE_MS = 1000;
const SETTINGS_TOO_LARGE_TOAST_ID = "settings-sync-too-large";

type SyncedSettingsObject = ReturnType<typeof pickSyncedSettings> & {
  /** Preferences their own code saves in browser storage (lib/shared-browser-keys.ts). */
  browserKeys?: Record<string, string>;
  /** The new layout's own settings (Message buttons, Chat settings sections, Library views): overhaul.store. */
  overhaulPrefs?: ReturnType<typeof pickOverhaulPrefs>;
};
/** Sent alongside the UI store's settings; checked for like them so an older server copy gets them once. */
const EXTRA_SYNCED_KEYS = ["browserKeys", "overhaulPrefs"] as const;
type ServerSettingsPayload = SyncedSettingsObject & { __updatedAt?: number };
type ParsedSettings = Partial<SyncedSettingsObject> & Record<string, unknown>;

const LOCAL_ONLY_SETTING_KEYS = [
  // Synced separately. An old UI snapshot must never replace a player's event choice.
  "mariSeasonChoices",
  "connectionTestFailures",
  "appAccentPulseMode",
  "fontSize",
  "chatFontSize",
  "trackerPanelOpen",
  "impersonatePromptTemplate",
  "activeImpersonatePromptTemplateId",
  // The New Game wizard's goals and preferences belong to the browser they were typed in.
  "rememberedGameSetupText",
  // Whether the chat list is open, and the side panes' widths, belong to the screen they were set on:
  // closing the chat list on a phone must not close it on the PC.
  "sidebarOpen",
  "sidebarWidth",
  "rightPanelWidth",
  // Phone swipe gestures are a habit of the hand holding that phone.
  "swipeGestures",
  // Send on Enter depends on the device's keyboard: a phone wants Enter for new lines, a PC wants it to send.
  "enterToSendRP",
  "enterToSendConvo",
  "enterToSendGame",
  "enterToSendProfessorMari",
  // The background on screen is the open chat's (its metadata has the saved one). Another device's would be
  // saved to whatever chat is open here when it arrives.
  "chatBackground",
  // Roleplay message avatar layout and scale depend on screen width: a PC fits a side panel, a phone needs text room.
  "roleplayAvatarStyle",
  "roleplayAvatarScale",
] as const;

export function omitLocalOnlySettings(settings: ParsedSettings): ParsedSettings {
  const sanitized = { ...settings };
  for (const key of LOCAL_ONLY_SETTING_KEYS) {
    delete sanitized[key];
  }
  // While Dark/Light follows the clock or the system, each device works out its own scheme.
  const auto = sanitized.themeAuto ?? useUIStore.getState().themeAuto;
  if (auto && auto !== "off") delete sanitized.theme;
  if ("conversationBackgroundImageOpacity" in sanitized) {
    sanitized.conversationBackgroundImageOpacity = normalizeConversationBackgroundImageOpacity(
      sanitized.conversationBackgroundImageOpacity,
    );
  }
  if ("chatBackgroundOverlays" in sanitized) {
    sanitized.chatBackgroundOverlays = normalizeChatBackgroundOverlays(sanitized.chatBackgroundOverlays);
  }
  if ("sidebarSide" in sanitized) {
    sanitized.sidebarSide = normalizeSidebarSide(sanitized.sidebarSide);
  }
  if ("roleplayChatWidthPercent" in sanitized) {
    sanitized.roleplayChatWidthPercent = normalizeRoleplayChatWidthPercent(sanitized.roleplayChatWidthPercent);
  }
  if ("mariWindowHeightRem" in sanitized) {
    sanitized.mariWindowHeightRem = normalizeMariWindowHeightRem(sanitized.mariWindowHeightRem);
  }
  if ("mariWindowWidthRem" in sanitized) {
    sanitized.mariWindowWidthRem = normalizeMariWindowWidthRem(sanitized.mariWindowWidthRem);
  }
  for (const key of ["conversationBubbleWidthPercent", "conversationMessageBoxWidthPercent"] as const) {
    if (key in sanitized) sanitized[key] = normalizeConversationWidthPercent(sanitized[key]);
  }
  if ("mariCompanionWidthRem" in sanitized) {
    sanitized.mariCompanionWidthRem = normalizeMariCompanionWidthRem(sanitized.mariCompanionWidthRem);
  }
  if ("omnibarWindowWidthRem" in sanitized) {
    sanitized.omnibarWindowWidthRem = normalizeOmnibarWindowWidthRem(sanitized.omnibarWindowWidthRem);
  }
  if ("omnibarWindowHeightRem" in sanitized) {
    sanitized.omnibarWindowHeightRem = normalizeOmnibarWindowHeightRem(sanitized.omnibarWindowHeightRem);
  }
  if ("uiStyleOverrides" in sanitized) {
    sanitized.uiStyleOverrides = normalizeUiStyleOverrides(sanitized.uiStyleOverrides);
  }
  if ("uiStylePresets" in sanitized) {
    sanitized.uiStylePresets = normalizeUiStylePresets(sanitized.uiStylePresets);
  }
  if ("composerMenuPins" in sanitized) {
    sanitized.composerMenuPins = normalizeComposerMenuPins(sanitized.composerMenuPins);
  }
  return sanitized;
}

/** The synced list sorts and small preferences, made safe whatever a server blob holds. */
export function normalizeSyncedSorts(settings: ParsedSettings): void {
  const fix = <K extends string>(key: K, normalize: (value: unknown) => unknown) => {
    if (key in settings) settings[key] = normalize(settings[key]);
  };
  fix("chatListSort", normalizeChatListSort);
  fix("characterLibrarySort", normalizeCharacterLibrarySort);
  fix("personaLibrarySort", normalizeLibrarySort);
  fix("lorebookLibrarySort", normalizeLibrarySort);
  fix("presetPanelSort", normalizeLibrarySort);
  fix("lorebookPanelSort", normalizeLorebookPanelSort);
  fix("agentPanelSort", normalizeBasicPanelSort);
  fix("botBrowserPanelSort", normalizeBasicPanelSort);
  fix("customCursorEnabled", (value) => value !== false);
  fix("recentChatBackgrounds", (value) =>
    Array.isArray(value) ? value.filter((url): url is string => typeof url === "string").slice(0, 4) : [],
  );
}

export function hasMissingSyncedSettings(settings: Record<string, unknown>, expectedKeys: readonly string[]): boolean {
  return expectedKeys.some((key) => !(key in settings));
}

export function mergeUndatedSyncedSettings(
  localSettings: SyncedSettingsObject,
  serverSettings: ParsedSettings,
): SyncedSettingsObject {
  return { ...localSettings, ...serverSettings } as SyncedSettingsObject;
}

function readLocalUpdatedAt(): number | null {
  const value = window.localStorage.getItem(LOCAL_UPDATED_AT_KEY);
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** Full or blocked browser storage must not stop the push; the server copy stays the source of truth. */
function writeLocalUpdatedAt(updatedAt: number): void {
  writeStoredText(LOCAL_UPDATED_AT_KEY, String(updatedAt));
}

/** After a rewrite lands: a change made meanwhile has a newer local stamp, which must stay. */
function keepNewerLocalUpdatedAt(updatedAt: number): void {
  const local = readLocalUpdatedAt();
  if (local === null || local < updatedAt) writeLocalUpdatedAt(updatedAt);
}

function hasLocalPersistedUiState(): boolean {
  return window.localStorage.getItem(LOCAL_SETTINGS_KEY) !== null;
}

/** What this device sends: the synced settings, with the shared look kept in place while the device has its own. */
function syncedPayload(state = useUIStore.getState()): SyncedSettingsObject {
  const payload: SyncedSettingsObject = {
    ...withSharedLook(pickSyncedSettings(state)),
    browserKeys: readSharedBrowserKeys(),
    overhaulPrefs: pickOverhaulPrefs(useOverhaulStore.getState()),
  };
  // Follow time of day / Follow system decide Dark or Light on each device by its own clock and
  // system setting, so the scheme they pick isn't sent (one device's night would overwrite
  // another's day). A fixed value keeps the payload from changing at every switch.
  if (payload.themeAuto && payload.themeAuto !== "off") return { ...payload, theme: "dark" };
  return payload;
}

function serializeSettings(settings: SyncedSettingsObject): string {
  return JSON.stringify(settings);
}

function buildServerSettingsValue(settings: SyncedSettingsObject, updatedAt: number): string {
  return JSON.stringify({ ...settings, __updatedAt: updatedAt } satisfies ServerSettingsPayload);
}

/** Saves the settings value, or says so plainly when it is too large for the server instead of failing silently. */
async function putServerSettingsValue(value: string, signal?: AbortSignal): Promise<void> {
  if (value.length > MAX_APP_SETTINGS_VALUE_LENGTH) {
    toast.error(translate("settings.sync.tooLarge"), { id: SETTINGS_TOO_LARGE_TOAST_ID });
    throw new Error("Settings are larger than the server accepts");
  }
  await api.put(SETTINGS_PATH, { value }, { signal });
}

function parseServerSettingsValue(value: string): {
  settings: ParsedSettings;
  updatedAt: number | null;
} {
  const parsed = JSON.parse(value) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid settings payload");
  }

  const payload = { ...(parsed as ServerSettingsPayload) };
  const updatedAt =
    typeof payload.__updatedAt === "number" && Number.isFinite(payload.__updatedAt) ? payload.__updatedAt : null;
  delete payload.__updatedAt;
  payload.imageCharacterSheetWidth ??= payload.imageBackgroundWidth ?? 1280;
  payload.imageCharacterSheetHeight ??= payload.imageBackgroundHeight ?? 720;
  return { settings: payload, updatedAt };
}

/** Coming back to the front more often than this asks the server again only once. */
const RETURN_REFRESH_GAP_MS = 3_000;

const pendingSeasonKey = (id: SeasonalThemeId) => `marinara:pending-mari-season-${id}`;
const seasonPath = (id: SeasonalThemeId) => `/app-settings/mari-season-${id}`;
type SeasonEdit = { year: number; packId: string | null };

function currentSeasonEdit(id: SeasonalThemeId, value: string): SeasonEdit | undefined {
  try {
    const edit = JSON.parse(value) as Partial<SeasonEdit> | null;
    const year = seasonYear(id, new Date());
    if (edit?.year !== year) return;
    if (edit.packId === null) return { year, packId: null };
    const pack = getMariAppearancePack(edit.packId);
    if (pack.id === edit.packId) return { year, packId: pack.id };
  } catch {
    // A damaged choice cannot replace a valid choice on another device.
  }
}

function pendingSeasonEdit(id: SeasonalThemeId) {
  const key = pendingSeasonKey(id);
  const value = readStoredText(key);
  if (value === null) return;
  const edit = currentSeasonEdit(id, value);
  if (!edit) removeStoredValue(key);
  return edit;
}

// A delayed request must finish before the next pick for that holiday, even across a change of season.
const seasonWrites = new Map<SeasonalThemeId, Promise<void>>();
function saveSeasonChoice(id: SeasonalThemeId, edit: SeasonEdit) {
  const key = pendingSeasonKey(id);
  // Date even a pending reset so last year's failed clear cannot erase this year's choice.
  const pending = JSON.stringify(edit);
  const value = edit.packId === null ? "null" : pending;
  writeStoredText(key, pending);
  const task = (seasonWrites.get(id) ?? Promise.resolve())
    .then(() => api.put<void>(seasonPath(id), { value }, { signal: requestTimeoutSignal(10_000) }))
    .then(() => {
      if (seasonWrites.get(id) === task && readStoredText(key) === pending) removeStoredValue(key);
    })
    .catch(() => {
      // The pending value survives a reload. Retry when this browser comes online again.
    })
    .finally(() => {
      if (seasonWrites.get(id) === task) seasonWrites.delete(id);
    });
  seasonWrites.set(id, task);
}

/** The calendar controls reads. The store action determines which event to save, even at 4 AM. */
function useMariSeasonSync() {
  const event = useUIStoreAtMinute((state, now) => (state.seasonalPreview ? null : seasonalThemeAt(now)));
  useEffect(() => {
    let ignoreRead = false;
    let applyingRemote = false;
    const unsubscribe = useUIStore.subscribe((state, previous) => {
      const choices = state.mariSeasonChoices;
      if (applyingRemote || choices === previous.mariSeasonChoices) return;
      ignoreRead = true;
      // Reset Appearance clears every holiday, including in preview and outside the local event window.
      const reset = Object.keys(choices).length === 0;
      for (const { id } of SEASONAL_THEMES) {
        if (reset || choices[id] !== previous.mariSeasonChoices[id]) {
          saveSeasonChoice(id, choices[id] ?? { year: seasonYear(id, new Date()), packId: null });
        }
      }
    });

    const applyChoice = (choice: SeasonEdit | undefined) => {
      if (!event || ignoreRead || !choice) return;
      const choices = { ...useUIStore.getState().mariSeasonChoices };
      if (choice.packId === null) delete choices[event];
      else choices[event] = { year: choice.year, packId: choice.packId };
      applyingRemote = true;
      try {
        useUIStore.setState({ mariSeasonChoices: choices });
      } finally {
        applyingRemote = false;
      }
    };

    const retryPending = () => {
      for (const { id } of SEASONAL_THEMES) {
        const retryIfUnsaved = () => {
          if (seasonWrites.has(id)) return;
          const pending = pendingSeasonEdit(id);
          if (pending) saveSeasonChoice(id, pending);
        };
        // A reconnect can precede the failed request's timeout. Recheck after it settles without replaying a success.
        const inFlight = seasonWrites.get(id);
        if (inFlight) void inFlight.then(retryIfUnsaved);
        else retryIfUnsaved();
      }
    };
    if (event) {
      const pending = pendingSeasonEdit(event);
      if (pending) {
        applyChoice(pending);
      } else if (!seasonWrites.has(event)) {
        void api
          .get<AppSettingsResponse>(seasonPath(event), { signal: requestTimeoutSignal(10_000) })
          .then(({ value }) => {
            if (value === "null") applyChoice({ year: seasonYear(event, new Date()), packId: null });
            else if (value) applyChoice(currentSeasonEdit(event, value));
          })
          .catch(() => {
            // Keep the local choice if the server is unreachable or the setting is malformed.
          });
      }
    }
    retryPending();
    window.addEventListener("online", retryPending);
    return () => {
      ignoreRead = true;
      unsubscribe();
      window.removeEventListener("online", retryPending);
    };
  }, [event]);
}

export function useSettingsSync() {
  useMariSeasonSync();
  useEffect(() => {
    let disposed = false;
    let ready = false;
    let pushTimer: ReturnType<typeof setTimeout> | null = null;
    let lastPushed = "";
    let pendingUpdatedAt: number | null = null;
    /** "Use this look on every device": the next push sends this device's whole copy, not only its changes. */
    let pushWhole = false;
    let rewrite: AbortController | null = null;

    const serialize = () => serializeSettings(syncedPayload());

    const pushNow = () => {
      pushTimer = null;
      if (disposed) return;
      const settings = syncedPayload();
      const settingsFingerprint = serializeSettings(settings);
      if (settingsFingerprint === lastPushed) return;
      const updatedAt = pendingUpdatedAt ?? readLocalUpdatedAt() ?? Date.now();
      pendingUpdatedAt = null;
      writeLocalUpdatedAt(updatedAt);
      lastPushed = settingsFingerprint;
      // This sends every setting while a start-up write is still on its way: that one must not land after it.
      const whole = pushWhole || rewrite !== null;
      rewrite?.abort();
      rewrite = null;
      pushWhole = false;
      void pushMerged(settings, updatedAt, whole);
    };

    // Only the settings this device changed since it last agreed with the server go over the server's current copy;
    // the server's newer values for the rest come back here (QC panel 6 p9-01: a phone's Visual style change sent
    // its stale Dark scheme over the computer's Light). With no remembered copy yet, the whole set goes, as before.
    const pushMerged = async (settings: SyncedSettingsObject, updatedAt: number, whole = false) => {
      let toSend = settings;
      const base = whole ? null : readSyncBase();
      if (base) {
        try {
          const data = await api.get<AppSettingsResponse>(SETTINGS_PATH);
          if (disposed) return;
          if (data.value) {
            const { merged, incoming } = mergeSyncedChanges(
              parseServerSettingsValue(data.value).settings,
              settings,
              base,
            );
            toSend = merged;
            applyIncoming(incoming);
          }
        } catch {
          // Can't read the server's copy: send this device's, as before.
        }
      }
      try {
        await putServerSettingsValue(buildServerSettingsValue(toSend, updatedAt));
        writeSyncBase(toSend);
        markSharedBrowserKeysMerged();
      } catch {
        // Server unreachable — next change will retry. We keep `lastPushed`
        // as the failed payload so we only re-send when the user actually
        // changes something again.
      }
    };

    /** The server's newer values for settings this device did not change, taken without sending them back. */
    const applyIncoming = (incoming: Partial<SyncedSettingsObject>) => {
      const { browserKeys, overhaulPrefs, ...rest } = incoming as ParsedSettings;
      const settings = omitLocalOnlySettings(rest);
      normalizeSyncedSorts(settings);
      if (useDeviceLookStore.getState().enabled) {
        const look = pickLook(settings);
        if (Object.keys(look).length)
          useDeviceLookStore.getState().setSharedLook({ ...useDeviceLookStore.getState().sharedLook, ...look });
        for (const key of DEVICE_LOOK_KEYS) delete settings[key];
      }
      if (!Object.keys(settings).length && browserKeys === undefined && overhaulPrefs === undefined) return;
      const wasReady = ready;
      ready = false;
      try {
        if (Object.keys(settings).length) useUIStore.setState(settings);
        if (browserKeys && typeof browserKeys === "object")
          applySharedBrowserKeys(browserKeys as Record<string, string>);
        if (overhaulPrefs !== undefined) applyOverhaulPrefs(overhaulPrefs);
      } finally {
        ready = wasReady;
      }
      lastPushed = serialize();
    };

    // The writes below are best-effort and not waited for: one that stalls must hold up neither the app's start nor the
    // changes made meanwhile, which are pushed as always.
    const rewriteServerSettings = (updatedAt: number) => {
      const settings = syncedPayload();
      const controller = new AbortController();
      rewrite = controller;
      putServerSettingsValue(buildServerSettingsValue(settings, updatedAt), controller.signal)
        .then(() => {
          writeSyncBase(settings);
          // A change made meanwhile has a newer time of its own.
          keepNewerLocalUpdatedAt(updatedAt);
          markSharedBrowserKeysMerged();
        })
        .catch(() => {
          // This browser keeps the merged settings in memory, and the next change sends all of them.
        })
        .finally(() => {
          if (rewrite === controller) rewrite = null;
        });
    };

    const schedulePush = () => {
      if (pushTimer) clearTimeout(pushTimer);
      pushTimer = setTimeout(pushNow, DEBOUNCE_MS);
    };

    const flushNow = () => {
      if (pushTimer) {
        clearTimeout(pushTimer);
        pushTimer = null;
        pushNow();
      }
    };

    const unsubscribe = useUIStore.subscribe((state, prev) => {
      if (!ready || disposed) return;
      const current = serializeSettings(syncedPayload(state));
      const previous = serializeSettings(syncedPayload(prev));
      if (current !== previous) {
        pendingUpdatedAt = Date.now();
        writeLocalUpdatedAt(pendingUpdatedAt);
        schedulePush();
      }
    });

    // The new layout's settings and the browser-saved preferences change outside the UI store: same timestamped push.
    const markChanged = () => {
      if (!ready || disposed) return;
      pendingUpdatedAt = Date.now();
      writeLocalUpdatedAt(pendingUpdatedAt);
      schedulePush();
    };
    const unsubscribeOverhaul = useOverhaulStore.subscribe((state, prev) => {
      if (JSON.stringify(pickOverhaulPrefs(state)) !== JSON.stringify(pickOverhaulPrefs(prev))) markChanged();
    });
    const unwatchBrowserKeys = watchSharedBrowserKeys(markChanged);

    // Flush any pending edits before the tab closes so they reach the server.
    const handleBeforeUnload = () => flushNow();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    // "Use this look on every device": send now, with a fresh timestamp so other devices take it.
    const handlePushNow = () => {
      if (!ready || disposed) return;
      pendingUpdatedAt = Date.now();
      lastPushed = "";
      pushWhole = true;
      pushNow();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener(SETTINGS_PUSH_NOW_EVENT, handlePushNow);

    // `again`: the app came back to the front. Settings changed on another device (a visual style picked on the
    // phone) are taken then, instead of only at the next reload (QC panel 2, p5-20). Only a newer server copy is
    // taken, and never while this device has its own change waiting to be sent.
    let hydrating = false;
    const hydrate = async (again = false) => {
      if (again && (!ready || hydrating || pushTimer)) return;
      hydrating = true;
      let settingsRead = false;
      try {
        const localSettings = pickSyncedSettings(useUIStore.getState());
        const localFingerprint = serializeSettings(localSettings);
        const defaultFingerprint = serializeSettings(pickSyncedSettings(useUIStore.getInitialState()));
        const localCustomized = hasLocalPersistedUiState() && localFingerprint !== defaultFingerprint;
        const localUpdatedAt = readLocalUpdatedAt();
        const hasTrustedLocalTimestamp = localUpdatedAt !== null;

        const data = await api.get<AppSettingsResponse>(SETTINGS_PATH);
        if (disposed) return;
        if (again) {
          if (pushTimer || pendingUpdatedAt !== null || !data.value) return;
          const remoteUpdatedAt = parseServerSettingsValue(data.value).updatedAt;
          if (remoteUpdatedAt === null || (localUpdatedAt !== null && remoteUpdatedAt <= localUpdatedAt)) return;
          // What is applied below came from the server: it is not this device's change to send back.
          ready = false;
        }
        settingsRead = true;
        if (data.value) {
          try {
            const parsed = parseServerSettingsValue(data.value);
            if (parsed.settings && typeof parsed.settings === "object") {
              const hadLocalOnlySettings = LOCAL_ONLY_SETTING_KEYS.some((key) => key in parsed.settings);
              const hadMissingSyncedSettings = hasMissingSyncedSettings(parsed.settings, [
                ...Object.keys(localSettings),
                ...EXTRA_SYNCED_KEYS,
              ]);
              parsed.settings = omitLocalOnlySettings(parsed.settings);
              // Not UI store fields: taken below, each into its own place.
              const incomingBrowserKeys = parsed.settings.browserKeys;
              const incomingOverhaulPrefs = parsed.settings.overhaulPrefs;
              delete parsed.settings.browserKeys;
              delete parsed.settings.overhaulPrefs;
              // A device with its own look remembers the shared one and keeps its own values.
              if (useDeviceLookStore.getState().enabled) {
                useDeviceLookStore.getState().setSharedLook(pickLook(parsed.settings));
                for (const key of DEVICE_LOOK_KEYS) delete parsed.settings[key];
              }

              if ("trackerPanelSizeProfile" in parsed.settings || "trackerPanelWidth" in parsed.settings) {
                parsed.settings.trackerPanelSizeProfile = normalizeTrackerPanelSizeProfile(
                  parsed.settings.trackerPanelSizeProfile,
                  parsed.settings.trackerPanelWidth,
                );
                delete parsed.settings.trackerPanelWidth;
              }
              // The synced blob predates every section added after it was written, so a
              // server order captured before a new tracker section shipped would hide
              // that section forever — `migrate` only normalizes the browser-local copy,
              // and the `setState` below overwrites it. `staleSyncedShape` forces the
              // corrected value back to the server; without it the stale array survives
              // and re-arrives on every other device.
              let staleSyncedShape = migrateConvoGradient(parsed.settings);
              // Staging folds Background color into the UI Editor's Whole app part here; the overhaul keeps
              // it as its own per-scheme setting, so the synced value is left as it is.
              if ("trackerPanelSectionOrder" in parsed.settings) {
                const normalizedOrder = normalizeTrackerPanelSectionOrder(parsed.settings.trackerPanelSectionOrder);
                if (!Array.isArray(parsed.settings.trackerPanelSectionOrder)) {
                  staleSyncedShape = true;
                } else if (
                  parsed.settings.trackerPanelSectionOrder.length !== normalizedOrder.length ||
                  normalizedOrder.some(
                    (section, index) => parsed.settings.trackerPanelSectionOrder?.[index] !== section,
                  )
                ) {
                  staleSyncedShape = true;
                }
                parsed.settings.trackerPanelSectionOrder = normalizedOrder;
              }
              if ("trackerPanelCollapsedSections" in parsed.settings) {
                const normalizedCollapsed = normalizeTrackerPanelCollapsedSections(
                  parsed.settings.trackerPanelCollapsedSections,
                );
                if (
                  JSON.stringify(parsed.settings.trackerPanelCollapsedSections) !== JSON.stringify(normalizedCollapsed)
                ) {
                  staleSyncedShape = true;
                }
                parsed.settings.trackerPanelCollapsedSections = normalizedCollapsed;
              }
              if ("trackerPanelThoughtBubbleDisplay" in parsed.settings) {
                parsed.settings.trackerPanelThoughtBubbleDisplay = normalizeTrackerThoughtBubbleDisplay(
                  parsed.settings.trackerPanelThoughtBubbleDisplay,
                );
              }
              if ("trackerStatDisplayMode" in parsed.settings) {
                parsed.settings.trackerStatDisplayMode = normalizeTrackerStatDisplayMode(
                  parsed.settings.trackerStatDisplayMode,
                );
              }
              if ("trackerPanelDockedThoughtsAlwaysVisible" in parsed.settings) {
                parsed.settings.trackerPanelDockedThoughtsAlwaysVisible =
                  parsed.settings.trackerPanelDockedThoughtsAlwaysVisible === true;
              }
              if ("trackerTemperatureUnit" in parsed.settings) {
                parsed.settings.trackerTemperatureUnit = normalizeTrackerTemperatureUnit(
                  parsed.settings.trackerTemperatureUnit,
                );
              }
              // List sorts and the other preferences that follow you since Dec 2026: a value another build sent
              // that this one doesn't know falls back to the default instead of breaking the list.
              normalizeSyncedSorts(parsed.settings);
              if ("quoteFormat" in parsed.settings) {
                parsed.settings.quoteFormat = normalizeQuoteFormat(parsed.settings.quoteFormat);
              }
              if ("imageStyleProfiles" in parsed.settings) {
                parsed.settings.imageStyleProfiles = normalizeImageStyleProfileSettings(
                  parsed.settings.imageStyleProfiles,
                );
              }
              if ("scenePromptPreferences" in parsed.settings) {
                parsed.settings.scenePromptPreferences = normalizeScenePromptPreferences(
                  parsed.settings.scenePromptPreferences,
                );
              }
              if ("conversationTimeZone" in parsed.settings) {
                parsed.settings.conversationTimeZone = normalizeConversationTimeZone(
                  parsed.settings.conversationTimeZone,
                );
              }
              if ("chatWidgetPreset" in parsed.settings) {
                parsed.settings.chatWidgetPreset = normalizeChatWidgetPreset(parsed.settings.chatWidgetPreset);
              }
              if ("chatWidgetFont" in parsed.settings) {
                parsed.settings.chatWidgetFont = normalizeChatWidgetFont(parsed.settings.chatWidgetFont);
              }
              if ("chatWidgetShape" in parsed.settings) {
                parsed.settings.chatWidgetShape = normalizeChatWidgetShape(parsed.settings.chatWidgetShape);
              }
              if ("chatWidgetButtonSize" in parsed.settings) {
                parsed.settings.chatWidgetButtonSize = normalizeChatWidgetButtonSize(
                  parsed.settings.chatWidgetButtonSize,
                );
              }
              for (const key of ["chatWidgetApplyFont", "chatWidgetApplyShape", "chatWidgetApplyColors"] as const) {
                if (key in parsed.settings) parsed.settings[key] = parsed.settings[key] === true;
              }
              for (const key of [
                "chatWidgetBorderColor",
                "chatWidgetBackgroundColor",
                "chatWidgetTextColor",
              ] as const) {
                if (key in parsed.settings) {
                  parsed.settings[key] = normalizeChatWidgetColor(parsed.settings[key]);
                }
              }

              parsed.settings.reduceAmbientEffectsSetBy = savedReducedEffectsSetBy(
                parsed.settings,
                useUIStore.getState().reduceAmbientEffectsSetBy,
              );

              // Dismissal is permanent, even if it happened while this request was pending.
              // A newer preference blob must not restore guidance dismissed on either device.
              for (const key of ["chatSettingsMoveTipDismissed", "chatWindowIntroDismissed"] as const) {
                const locallyDismissed = useUIStore.getState()[key] === true;
                if (locallyDismissed || parsed.settings[key] === true) {
                  if (parsed.settings[key] !== true) staleSyncedShape = true;
                  parsed.settings[key] = true;
                  if (!locallyDismissed) {
                    useUIStore.setState({ [key]: true });
                  }
                }
              }

              // Set in the store as well, because newer settings of this browser are pushed from there.
              const firstStartLanguage = resolveFirstStartLanguage(useUIStore.getState(), parsed.settings);
              // A new browser goes by the server's answer, so a wrong one is corrected there too.
              if (parsed.settings.firstStartLanguage !== firstStartLanguage) staleSyncedShape = true;
              parsed.settings.firstStartLanguage = firstStartLanguage;
              useUIStore.setState({ firstStartLanguage });

              // A tour that ended here before this answer came does not come back, which would also close the open chat
              // on a phone. Replay tutorial still opens it: that clears the mark in this store first. The server hears
              // of it with the next change of a setting.
              if (useUIStore.getState().hasCompletedOnboarding) parsed.settings.hasCompletedOnboarding = true;

              // The introduction moves on while this answer is on its way (#11696): its newer place stays.
              const { aiIntroduction } = useUIStore.getState();
              if (aiIntroduction !== localSettings.aiIntroduction) {
                parsed.settings.aiIntroduction = aiIntroduction;
                staleSyncedShape = true;
              }

              // A newer settings snapshot from a different device cannot revoke an earned Mari.
              const localUnlocks = useUIStore.getState().mariUnlockedPackIds;
              const remoteUnlocks = parsed.settings.mariUnlockedPackIds;
              const savedUnlocks = Array.isArray(remoteUnlocks)
                ? remoteUnlocks.filter((id) => typeof id === "string")
                : [];
              const unlocks = [...new Set([...localUnlocks, ...savedUnlocks])];
              if (unlocks.some((id) => !savedUnlocks.includes(id))) staleSyncedShape = true;
              parsed.settings.mariUnlockedPackIds = unlocks;
              if (unlocks.length > localUnlocks.length) useUIStore.setState({ mariUnlockedPackIds: unlocks });

              // A loaded image stays loaded: keep approvals from this browser and the server alike.
              const localApprovals = useUIStore.getState().approvedRemoteImageUrls;
              const serverApprovals = normalizeApprovedRemoteImageUrls(parsed.settings.approvedRemoteImageUrls);
              const approvals = normalizeApprovedRemoteImageUrls([...localApprovals, ...serverApprovals]);
              if (JSON.stringify(approvals) !== JSON.stringify(serverApprovals)) staleSyncedShape = true;
              parsed.settings.approvedRemoteImageUrls = approvals;
              if (JSON.stringify(approvals) !== JSON.stringify(localApprovals)) {
                useUIStore.setState({ approvedRemoteImageUrls: approvals });
              }

              const serverUpdatedAt = parsed.updatedAt;
              const localIsNewer =
                hasTrustedLocalTimestamp &&
                (serverUpdatedAt === null ? localCustomized : localUpdatedAt > serverUpdatedAt);

              if (!hasTrustedLocalTimestamp) {
                // An undated browser cache has no trustworthy ordering signal.
                // Keep its values only for keys absent from the server, then
                // rewrite the merged complete profile with a real timestamp.
                useUIStore.setState(mergeUndatedSyncedSettings(localSettings, parsed.settings));
                // Same rule for the browser-saved preferences and the new layout's settings: the server's win where it
                // has them, this browser keeps the rest.
                if (incomingBrowserKeys && typeof incomingBrowserKeys === "object") {
                  applySharedBrowserKeys({
                    ...readSharedBrowserKeys(),
                    ...(incomingBrowserKeys as Record<string, string>),
                  });
                }
                if (incomingOverhaulPrefs !== undefined) applyOverhaulPrefs(incomingOverhaulPrefs);
                lastPushed = serialize();
                // The server copy is applied: a change made while the rewrite below is on its way is the user's.
                ready = true;
                rewriteServerSettings(Date.now());
              } else if (localIsNewer) {
                lastPushed = "";
                pushNow();
              } else {
                // Test failures belong to this browser. Never let the shared
                // settings blob replace them during cross-device hydration.
                useUIStore.setState({
                  ...parsed.settings,
                  connectionTestFailures: useUIStore.getState().connectionTestFailures,
                });
                // An older server copy has none of these yet: this browser's stay and are sent with the rewrite below.
                // The first time, this browser's own tours, tips and the like that the server lacks are kept and sent.
                const keptLocalBrowserKeys =
                  incomingBrowserKeys !== undefined && applyServerBrowserKeys(incomingBrowserKeys).keptLocal;
                if (incomingBrowserKeys !== undefined && !keptLocalBrowserKeys) markSharedBrowserKeysMerged();
                if (incomingOverhaulPrefs !== undefined) applyOverhaulPrefs(incomingOverhaulPrefs);
                lastPushed = serialize();
                // What this device now agrees with the server on: later pushes send only changes from it.
                writeSyncBase(syncedPayload());
                if (serverUpdatedAt !== null) writeLocalUpdatedAt(serverUpdatedAt);
                // The server copy is applied: a change made while the rewrite below is on its way is the user's,
                // so it is timestamped and pushed after it instead of being dropped.
                ready = true;
                if (hadLocalOnlySettings || hadMissingSyncedSettings || staleSyncedShape || keptLocalBrowserKeys) {
                  rewriteServerSettings(
                    hadMissingSyncedSettings || staleSyncedShape || keptLocalBrowserKeys
                      ? Date.now()
                      : (serverUpdatedAt ?? Date.now()),
                  );
                }
              }
            }
          } catch {
            // Corrupt blob on the server — ignore and let the next edit overwrite it.
            settingsRead = false;
            lastPushed = serialize();
          }
        } else {
          // Server has no settings yet — seed it with whatever is in the local
          // store (either defaults or previously-localStorage-persisted values).
          useUIStore.setState({
            firstStartLanguage: resolveFirstStartLanguage(useUIStore.getState(), null),
            ...(isNewInstall(localSettings) ? { aiIntroduction: freshIntroduction("new") } : {}),
          });
          const settings = syncedPayload();
          const updatedAt = localUpdatedAt ?? Date.now();
          writeLocalUpdatedAt(updatedAt);
          lastPushed = serializeSettings(settings);
          rewriteServerSettings(updatedAt);
        }
      } catch {
        // Server unreachable at startup — run with local state only.
        if (!again) lastPushed = serialize();
      } finally {
        hydrating = false;
        if (!disposed) {
          ready = true;
          // The app's own change counts as an edit from now on, so it reaches the server too. Not when the saved settings
          // could not be read: it would save this page's, which may be the defaults, over them.
          if (!useUIStore.getState().settingsSyncReady) {
            useUIStore.setState({
              settingsSyncReady: true,
              ...(settingsRead && followHardwareAcceleration(useUIStore.getState())),
            });
          }
        }
      }
    };
    void hydrate();

    let lastReturn = 0;
    const handleReturn = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastReturn < RETURN_REFRESH_GAP_MS) return;
      lastReturn = now;
      void hydrate(true);
    };
    document.addEventListener("visibilitychange", handleReturn);
    window.addEventListener("focus", handleReturn);

    return () => {
      flushNow();
      disposed = true;
      unsubscribe();
      unsubscribeOverhaul();
      unwatchBrowserKeys();
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("visibilitychange", handleReturn);
      window.removeEventListener("focus", handleReturn);
      window.removeEventListener(SETTINGS_PUSH_NOW_EVENT, handlePushNow);
    };
  }, []);
}
