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
import { api, requestTimeoutSignal } from "../lib/api-client";
import { readStoredText, removeStoredValue, writeStoredText } from "../lib/stored-settings";
import { translate } from "../localization/i18n";
import { normalizeConversationTimeZone } from "../lib/conversation-time-zone";
import { resolveFirstStartLanguage } from "../lib/first-start-language";
import { normalizeApprovedRemoteImageUrls } from "../lib/remote-images";
import { normalizeComposerMenuPins } from "../lib/composer-menu-pins";
import { normalizeMessageActionPins } from "../lib/message-action-pins";
import { getMariAppearancePack } from "../lib/mari-work-animations";
import { SEASONAL_THEMES, seasonalThemeAt, seasonYear, type SeasonalThemeId } from "../lib/seasonal-themes";
import { useUIStoreAtMinute } from "./use-seasonal-theme";
import { foldAppBackgroundColor, normalizeUiStyleOverrides, normalizeUiStylePresets } from "../lib/ui-style-overrides";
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
  normalizeMariCompanionWidthRem,
  normalizeRoleplayChatWidthPercent,
  normalizeConversationWidthPercent,
  normalizeSidebarSide,
  normalizeOmnibarWindowWidthRem,
  normalizeOmnibarWindowHeightRem,
  normalizeAppBackgroundColor,
  pickSyncedSettings,
  useUIStore,
} from "../stores/ui.store";

const SETTINGS_KEY = "ui";
const SETTINGS_PATH = `/app-settings/${SETTINGS_KEY}`;
const LOCAL_SETTINGS_KEY = "marinara-engine-ui";
const LOCAL_UPDATED_AT_KEY = "marinara-engine-ui-updated-at";
const DEBOUNCE_MS = 1000;
const SETTINGS_TOO_LARGE_TOAST_ID = "settings-sync-too-large";

type SyncedSettingsObject = ReturnType<typeof pickSyncedSettings>;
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
  // Send on Enter depends on the device's keyboard: a phone wants Enter for new lines, a PC wants it to send.
  "enterToSendRP",
  "enterToSendConvo",
  "enterToSendGame",
  "enterToSendProfessorMari",
  // Roleplay message avatar layout and scale depend on screen width: a PC fits a side panel, a phone needs text room.
  "roleplayAvatarStyle",
  "roleplayAvatarScale",
] as const;

export function omitLocalOnlySettings(settings: ParsedSettings): ParsedSettings {
  const sanitized = { ...settings };
  for (const key of LOCAL_ONLY_SETTING_KEYS) {
    delete sanitized[key];
  }
  if ("conversationBackgroundImageOpacity" in sanitized) {
    sanitized.conversationBackgroundImageOpacity = normalizeConversationBackgroundImageOpacity(
      sanitized.conversationBackgroundImageOpacity,
    );
  }
  if ("sidebarSide" in sanitized) {
    sanitized.sidebarSide = normalizeSidebarSide(sanitized.sidebarSide);
  }
  if ("roleplayChatWidthPercent" in sanitized) {
    sanitized.roleplayChatWidthPercent = normalizeRoleplayChatWidthPercent(sanitized.roleplayChatWidthPercent);
  }
  for (const key of ["conversationBubbleWidthPercent", "conversationMessageBoxWidthPercent"] as const) {
    if (key in sanitized) sanitized[key] = normalizeConversationWidthPercent(sanitized[key]);
  }
  // #9818 retired her window sliders; a copy saved before that must not come back as a stray setting.
  delete sanitized.mariWindowHeightRem;
  delete sanitized.mariWindowWidthRem;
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
  if ("messageActionPins" in sanitized) {
    sanitized.messageActionPins = normalizeMessageActionPins(sanitized.messageActionPins);
  }
  if ("composerMenuPins" in sanitized) {
    sanitized.composerMenuPins = normalizeComposerMenuPins(sanitized.composerMenuPins);
  }
  if ("chatSettingsQuickAccess" in sanitized) {
    const pinned = sanitized.chatSettingsQuickAccess;
    sanitized.chatSettingsQuickAccess = Array.isArray(pinned)
      ? pinned.filter((id): id is string => typeof id === "string")
      : [];
  }
  return sanitized;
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

function hasLocalPersistedUiState(): boolean {
  return window.localStorage.getItem(LOCAL_SETTINGS_KEY) !== null;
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
    let rewrite: AbortController | null = null;

    const serialize = () => serializeSettings(pickSyncedSettings(useUIStore.getState()));

    const pushNow = () => {
      pushTimer = null;
      if (disposed) return;
      const settings = pickSyncedSettings(useUIStore.getState());
      const settingsFingerprint = serializeSettings(settings);
      if (settingsFingerprint === lastPushed) return;
      const updatedAt = pendingUpdatedAt ?? readLocalUpdatedAt() ?? Date.now();
      pendingUpdatedAt = null;
      writeLocalUpdatedAt(updatedAt);
      lastPushed = settingsFingerprint;
      // This sends every setting. A start-up write still on its way must not land after it.
      rewrite?.abort();
      putServerSettingsValue(buildServerSettingsValue(settings, updatedAt)).catch(() => {
        // Server unreachable — next change will retry. We keep `lastPushed`
        // as the failed payload so we only re-send when the user actually
        // changes something again.
      });
    };

    // The writes below are best-effort and not waited for: one that stalls must hold up neither the app's start nor the
    // changes made meanwhile, which are pushed as always.
    const rewriteServerSettings = (updatedAt: number) => {
      const timeBefore = readLocalUpdatedAt();
      rewrite = new AbortController();
      putServerSettingsValue(
        buildServerSettingsValue(pickSyncedSettings(useUIStore.getState()), updatedAt),
        rewrite.signal,
      )
        .then(() => {
          // A change made meanwhile has a newer time of its own.
          if (readLocalUpdatedAt() === timeBefore) writeLocalUpdatedAt(updatedAt);
        })
        .catch(() => {
          // This browser keeps the merged settings in memory, and the next change sends all of them.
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
      const current = serializeSettings(pickSyncedSettings(state));
      const previous = serializeSettings(pickSyncedSettings(prev));
      if (current !== previous) {
        pendingUpdatedAt = Date.now();
        writeLocalUpdatedAt(pendingUpdatedAt);
        schedulePush();
      }
    });

    // Flush any pending edits before the tab closes so they reach the server.
    const handleBeforeUnload = () => flushNow();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    void (async () => {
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
        settingsRead = true;
        if (data.value) {
          try {
            const parsed = parseServerSettingsValue(data.value);
            if (parsed.settings && typeof parsed.settings === "object") {
              const hadLocalOnlySettings = LOCAL_ONLY_SETTING_KEYS.some((key) => key in parsed.settings);
              const hadMissingSyncedSettings = hasMissingSyncedSettings(parsed.settings, Object.keys(localSettings));
              parsed.settings = omitLocalOnlySettings(parsed.settings);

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
              // Background Color became the Whole app part (persist v105). A blob written before that, or by
              // an older client, still carries it: fold it in, as `migrate` does locally, and rewrite the blob.
              // A value the part cannot hold stays put (App.tsx still paints it), so it is not rewritten.
              if (parsed.settings.appBackgroundColor) {
                const folded = foldAppBackgroundColor(
                  normalizeAppBackgroundColor(parsed.settings.appBackgroundColor),
                  parsed.settings.uiStyleOverrides ?? useUIStore.getState().uiStyleOverrides,
                );
                if (!folded.appBackgroundColor) {
                  Object.assign(parsed.settings, folded);
                  staleSyncedShape = true;
                }
              }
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
                lastPushed = serialize();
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
                lastPushed = serialize();
                if (serverUpdatedAt !== null) writeLocalUpdatedAt(serverUpdatedAt);
                if (hadLocalOnlySettings || hadMissingSyncedSettings || staleSyncedShape) {
                  rewriteServerSettings(
                    hadMissingSyncedSettings || staleSyncedShape ? Date.now() : (serverUpdatedAt ?? Date.now()),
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
          const settings = pickSyncedSettings(useUIStore.getState());
          const updatedAt = localUpdatedAt ?? Date.now();
          writeLocalUpdatedAt(updatedAt);
          lastPushed = serializeSettings(settings);
          rewriteServerSettings(updatedAt);
        }
      } catch {
        // Server unreachable at startup — run with local state only.
        lastPushed = serialize();
      } finally {
        if (!disposed) {
          ready = true;
          // The app's own change counts as an edit from now on, so it reaches the server too. Not when the saved settings
          // could not be read: it would save this page's, which may be the defaults, over them.
          useUIStore.setState({
            settingsSyncReady: true,
            ...(settingsRead && followHardwareAcceleration(useUIStore.getState())),
          });
        }
      }
    })();

    return () => {
      flushNow();
      disposed = true;
      unsubscribe();
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);
}
