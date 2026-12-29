// The UI store's saved settings: old and current tracker settings migrate to the same clean values, Send on Enter
// stays on the device while other settings sync, and every synced setting is also kept in browser storage. Also two
// store defaults: Narrator avatar cycling starts on, and opening a preset remembers which tab was asked for. Reset
// Appearance puts back every setting of its tab. Conversation bubble and message box widths are clamped wherever they
// are saved or loaded. Last, the helpers the client's other browser-only settings use: blocked storage reads as nothing
// saved, and a refused write is dropped; and the one-off media query read, which answers no match where there is no
// window or no matchMedia.
// Reduce motion and effects follows the desktop app's Hardware acceleration (#11698) without overriding the person's own
// choice, at each start and through a synced copy.
import assert from "node:assert/strict";
import type { ChatMode } from "../../../packages/shared/src/types/chat.js";

// The UI store needs browser storage while Zustand initializes its persisted state.
// Supply an isolated in-memory implementation so these checks exercise its real
// migration and projection functions in this Node-based regression lane.
const uiStorage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => uiStorage.get(key) ?? null,
    setItem: (key: string, value: string) => uiStorage.set(key, value),
    removeItem: (key: string) => uiStorage.delete(key),
  },
});
const { normalizeConversationWidthPercent, pickSyncedSettings, useUIStore } =
  await import("../../../packages/client/src/stores/ui.store.js");
const { omitLocalOnlySettings } = await import("../../../packages/client/src/hooks/use-settings-sync.js");
const { areSeasonalThemesOn } = await import("../../../packages/client/src/lib/seasonal-themes.js");
assert.equal(useUIStore.getState().compactAppHeader, false, "Compact navigation must be opt-in");
assert.equal(useUIStore.getState().fullWidthTopBar, false, "The full-width top bar must be opt-in");
useUIStore.getState().setFullWidthTopBar(true);
assert.equal(pickSyncedSettings(useUIStore.getState()).fullWidthTopBar, true);
assert.equal(useUIStore.persist.getOptions().partialize(useUIStore.getState()).fullWidthTopBar, true);
useUIStore.getState().resetAppearanceSettings();
assert.equal(useUIStore.getState().fullWidthTopBar, false, "Reset appearance turns the full-width top bar off");
useUIStore.getState().setCompactAppHeader(true);
assert.equal(pickSyncedSettings(useUIStore.getState()).compactAppHeader, true);
assert.equal(
  useUIStore.persist.getOptions().partialize(useUIStore.getState()).compactAppHeader,
  true,
  "The compact header must survive a browser reload",
);
useUIStore.getState().resetAppearanceSettings();
assert.equal(useUIStore.getState().compactAppHeader, false, "Reset appearance restores the two-row header");
// The phone top-bar docks sync and survive a reload; Reset appearance puts both buttons back over the chat.
useUIStore.getState().setChatSettingsInTopBar(true);
useUIStore.getState().setWorldStateInTopBar(true);
assert.equal(pickSyncedSettings(useUIStore.getState()).chatSettingsInTopBar, true);
assert.equal(pickSyncedSettings(useUIStore.getState()).worldStateInTopBar, true);
assert.equal(useUIStore.persist.getOptions().partialize(useUIStore.getState()).chatSettingsInTopBar, true);
assert.equal(useUIStore.persist.getOptions().partialize(useUIStore.getState()).worldStateInTopBar, true);
useUIStore.getState().resetAppearanceSettings();
assert.equal(useUIStore.getState().chatSettingsInTopBar, false, "Reset appearance floats Chat Settings again");
assert.equal(useUIStore.getState().worldStateInTopBar, false, "Reset appearance puts World State back over the chat");
useUIStore.getState().toggleHomeTabPin("story-writer");
assert.deepEqual(pickSyncedSettings(useUIStore.getState()).hiddenHomeTabIds, ["story-writer"]);
assert.deepEqual(useUIStore.persist.getOptions().partialize(useUIStore.getState()).hiddenHomeTabIds, ["story-writer"]);
useUIStore.getState().resetAppearanceSettings();
assert.deepEqual(
  useUIStore.getState().hiddenHomeTabIds,
  ["story-writer"],
  "Appearance reset preserves hidden destinations",
);
useUIStore.getState().toggleHomeTabPin("story-writer");
assert.deepEqual(useUIStore.getState().hiddenHomeTabIds, [], "An app can be pinned again");
useUIStore.getState().setHomeTabOrder(["story-writer", "noodle", "story-writer"]);
assert.deepEqual(pickSyncedSettings(useUIStore.getState()).homeTabOrder, ["story-writer", "noodle"]);
assert.deepEqual(useUIStore.persist.getOptions().partialize(useUIStore.getState()).homeTabOrder, [
  "story-writer",
  "noodle",
]);
useUIStore.getState().resetAppearanceSettings();
assert.deepEqual(
  useUIStore.getState().homeTabOrder,
  ["story-writer", "noodle"],
  "Appearance reset preserves app order",
);
// Conversation's Custom bubble width and Custom message box width (#10554) start off (null = the 32rem bubble cap and
// the full-width message box), keep Roleplay's 40–100% whole-number range, sync and survive a reload like Roleplay's
// Custom chat width, and come back from a saved or synced copy clamped. Reset appearance turns both off.
for (const [input, expected] of [
  [null, null],
  [undefined, null],
  ["75", null],
  [Number.NaN, null],
  [12, 40],
  [140, 100],
  [66.6, 67],
] as const) {
  assert.equal(normalizeConversationWidthPercent(input), expected, `width ${String(input)} normalizes to ${expected}`);
}
assert.equal(useUIStore.getState().conversationBubbleWidthPercent, null, "Custom bubble width starts off");
assert.equal(useUIStore.getState().conversationMessageBoxWidthPercent, null, "Custom message box width starts off");
useUIStore.getState().setConversationBubbleWidthPercent(12);
useUIStore.getState().setConversationMessageBoxWidthPercent(83.4);
for (const saved of [
  pickSyncedSettings(useUIStore.getState()),
  useUIStore.persist.getOptions().partialize(useUIStore.getState()),
]) {
  assert.equal(saved.conversationBubbleWidthPercent, 40, "A bubble width under 40% is saved as 40%");
  assert.equal(saved.conversationMessageBoxWidthPercent, 83, "The message box width is saved as a whole percent");
}
assert.deepEqual(
  pick(omitLocalOnlySettings({ conversationBubbleWidthPercent: 250, conversationMessageBoxWidthPercent: "wide" })),
  { conversationBubbleWidthPercent: 100, conversationMessageBoxWidthPercent: null },
  "A synced copy from another device is clamped, and a broken value turns the setting off",
);
assert.deepEqual(
  pick(
    useUIStore.persist.getOptions().merge!(
      { conversationBubbleWidthPercent: 250, conversationMessageBoxWidthPercent: 55 },
      useUIStore.getState(),
    ),
  ),
  { conversationBubbleWidthPercent: 100, conversationMessageBoxWidthPercent: 55 },
  "A saved browser copy is clamped on load",
);
useUIStore.getState().resetAppearanceSettings();
assert.deepEqual(
  pick(useUIStore.getState()),
  { conversationBubbleWidthPercent: null, conversationMessageBoxWidthPercent: null },
  "Reset appearance turns both Conversation widths off",
);
// #12011: the reset covers the whole Appearance tab, the seasonal switch with its yearly part included.
{
  const tab = {
    sidebarWidth: 440,
    rightPanelWidth: 440,
    boldDialogue: false,
    disableInlineNameGradients: true,
    quoteFormat: "typographic" as const,
    convertLatexSymbols: false,
    seasonalThemesDisabled: true,
    seasonalThemeOffYears: { newyearsday: 2027 },
    gameInstantTextReveal: true,
    gameTextSpeed: 90,
    gameAutoPlayDelay: 9000,
  };
  const defaults = useUIStore.getInitialState();
  useUIStore.setState(tab);
  useUIStore.getState().resetAppearanceSettings();
  for (const key of Object.keys(tab) as Array<keyof typeof tab>) {
    assert.notDeepEqual(tab[key], defaults[key], `${key} was changed before the reset`);
    assert.deepEqual(useUIStore.getState()[key], defaults[key], `Reset appearance resets ${key}`);
  }
  // Turned off in its greeting only: the main switch was never touched, and the reset still brings the holiday back.
  const newYearsDay = new Date(2027, 0, 2, 12);
  useUIStore.setState({ seasonalThemeOffYears: { newyearsday: 2027 } });
  assert.equal(areSeasonalThemesOn(useUIStore.getState(), newYearsDay), false);
  useUIStore.getState().resetAppearanceSettings();
  assert.equal(areSeasonalThemesOn(useUIStore.getState(), newYearsDay), true, "The seasonal switch reads as on");
}
function pick(
  settings: Partial<Record<"conversationBubbleWidthPercent" | "conversationMessageBoxWidthPercent", unknown>>,
) {
  return {
    conversationBubbleWidthPercent: settings.conversationBubbleWidthPercent,
    conversationMessageBoxWidthPercent: settings.conversationMessageBoxWidthPercent,
  };
}
// #11698: the desktop app's Hardware acceleration and Reduce motion and effects. A start takes the settings as they were
// saved on the server, then follows whether the app runs with acceleration.
const { followHardwareAcceleration, reducedEffectsByHand, savedReducedEffectsSetBy } =
  await import("../../../packages/client/src/lib/hardware-acceleration.js");
const start = (accelerated: boolean | undefined) => {
  const saved = JSON.parse(JSON.stringify(pickSyncedSettings(useUIStore.getState())));
  useUIStore.setState({ reduceAmbientEffects: false, reduceAmbientEffectsSetBy: null, ...saved });
  useUIStore.setState(followHardwareAcceleration(useUIStore.getState(), accelerated));
  const { reduceAmbientEffects: on, reduceAmbientEffectsSetBy: setBy } = useUIStore.getState();
  return { on, setBy };
};
const byHand = (on: boolean) => useUIStore.getState().setReduceAmbientEffects(on);
assert.deepEqual(start(undefined), { on: false, setBy: null }, "a browser or a phone follows nothing");
assert.deepEqual(start(true), { on: false, setBy: null }, "with acceleration on, nothing changes");
assert.deepEqual(start(false), { on: true, setBy: "app" }, "acceleration off, also before this version: turned on");
assert.deepEqual(start(false), { on: true, setBy: "app" }, "and known as the app's at the next start");
assert.deepEqual(start(undefined), { on: true, setBy: "app" }, "a browser on the same server leaves it");
assert.deepEqual(start(true), { on: false, setBy: null }, "acceleration back on: what the app turned on goes off");
start(false);
byHand(false);
assert.deepEqual(start(false), { on: false, setBy: "person" }, "turned off by hand, it stays off at the next start");
assert.deepEqual(start(true), { on: false, setBy: null });
assert.deepEqual(start(false), { on: true, setBy: "app" }, "the next change to off turns it on again");
byHand(false);
byHand(true);
assert.deepEqual(
  start(true),
  { on: true, setBy: null },
  "touched by hand since, it stays on with acceleration back on",
);
assert.deepEqual(start(true), { on: true, setBy: null }, "a person's own choice stays on with acceleration on");
assert.deepEqual(start(false), { on: true, setBy: "person" }, "already on: it stays the person's");
assert.deepEqual(start(true), { on: true, setBy: null }, "and is not turned off with acceleration back on");
byHand(false);
start(false);
useUIStore.getState().resetAppearanceSettings();
assert.deepEqual(start(false), { on: false, setBy: "person" }, "Reset appearance is a change by hand");
start(true);
// Changed by hand while the first start without acceleration still waits for the server: nothing turns it on again.
const early = reducedEffectsByHand({ reduceAmbientEffects: true, reduceAmbientEffectsSetBy: null }, false, false);
assert.deepEqual(early, { reduceAmbientEffects: false, reduceAmbientEffectsSetBy: "person" });
assert.deepEqual(followHardwareAcceleration(early, false), {}, "a change made before the app looked is the person's");
// A page of an older version saves the setting without saying who set it.
assert.equal(savedReducedEffectsSetBy({ reduceAmbientEffects: true }, "app"), "person", "it is not the app's any more");
assert.equal(savedReducedEffectsSetBy({ reduceAmbientEffects: false }, null), null, "nor is it before the first start");
assert.equal(savedReducedEffectsSetBy({ reduceAmbientEffectsSetBy: "app" }, null), "app");
// #11997: "Confirm before deleting" is gone. A saved or synced copy that still has its answer loads the settings around
// it and drops the answer at the next save.
{
  const { merge, partialize } = useUIStore.persist.getOptions();
  const old = { confirmBeforeDelete: false, messagesPerPage: 45 };
  const loaded = merge!(structuredClone(old), useUIStore.getState());
  assert.equal(loaded.messagesPerPage, 45);
  assert.ok(!("confirmBeforeDelete" in (partialize(loaded) as object)), "a reload does not save it again");
  assert.ok(!("confirmBeforeDelete" in pickSyncedSettings(loaded)), "nor does it reach the server or another device");
  const synced = omitLocalOnlySettings(old);
  assert.ok(!("confirmBeforeDelete" in pickSyncedSettings({ ...useUIStore.getState(), ...synced })));
}
// #11998: the switch in Search shows the saved "hidden" the other way round, as "Chat Help button".
{
  const { OMNIBAR_SETTINGS_TOGGLE_BINDINGS } =
    await import("../../../packages/client/src/lib/omnibar-settings-toggle-bindings.js");
  const helpButton = OMNIBAR_SETTINGS_TOGGLE_BINDINGS["hide-chat-help-button"]!;
  assert.equal(helpButton.get(useUIStore.getState()), true, "the button shows by default");
  helpButton.set(false);
  assert.equal(useUIStore.getState().chatHelpButtonHidden, true, "off hides it");
  assert.equal(helpButton.get(useUIStore.getState()), false);
  helpButton.set(true);
  assert.equal(useUIStore.getState().chatHelpButtonHidden, false);
}
const migrateUiSettings = useUIStore.persist.getOptions().migrate;
assert.ok(migrateUiSettings, "The UI store must retain its persisted-state migration");
const representativeTrackerSettings = {
  trackerPanelCollapsedSections: { world: true, invalid: true },
  trackerPanelUseExpressionSprites: undefined,
  trackerPanelSectionOrder: ["quests", "world", "world", "invalid"],
  summaryPopoverSettings: {
    sourceMode: "range",
    contextSize: 11.8,
    rangeStart: 4.2,
    rangeEnd: 9.7,
    hideSummarisedMessages: true,
    collapseHiddenMessages: false,
  },
  trackerPanelThoughtBubbleDisplay: "floating",
  trackerPanelSizeProfile: "invalid",
  trackerPanelWidth: 280,
  trackerTemperatureUnit: "kelvin",
  trackerPanelDockedThoughtsAlwaysVisible: undefined,
  quoteFormat: "invalid",
  trackerPanelBackgroundColor: "  #123456  ",
};
const migrateRepresentativeTrackerSettings = async (version: number) =>
  (await migrateUiSettings(structuredClone(representativeTrackerSettings), version)) as Record<string, unknown>;
const oldTrackerSettings = await migrateRepresentativeTrackerSettings(0);
const currentTrackerSettings = await migrateRepresentativeTrackerSettings(92);
const trackerMigrationProjection = (settings: Record<string, unknown>) => ({
  trackerPanelCollapsedSections: settings.trackerPanelCollapsedSections,
  trackerPanelUseExpressionSprites: settings.trackerPanelUseExpressionSprites,
  trackerPanelSectionOrder: settings.trackerPanelSectionOrder,
  summaryPopoverSettings: settings.summaryPopoverSettings,
  trackerPanelThoughtBubbleDisplay: settings.trackerPanelThoughtBubbleDisplay,
  trackerPanelSizeProfile: settings.trackerPanelSizeProfile,
  trackerTemperatureUnit: settings.trackerTemperatureUnit,
  trackerPanelDockedThoughtsAlwaysVisible: settings.trackerPanelDockedThoughtsAlwaysVisible,
  quoteFormat: settings.quoteFormat,
  trackerPanelBackgroundColor: settings.trackerPanelBackgroundColor,
});
assert.deepEqual(
  trackerMigrationProjection(oldTrackerSettings),
  trackerMigrationProjection(currentTrackerSettings),
  "Old and current persisted tracker settings must share the unconditional canonicalizers",
);
assert.deepEqual(trackerMigrationProjection(currentTrackerSettings), {
  trackerPanelCollapsedSections: { world: true },
  trackerPanelUseExpressionSprites: false,
  trackerPanelSectionOrder: ["quests", "world", "persona", "characters", "inventory", "custom"],
  summaryPopoverSettings: {
    sourceMode: "range",
    contextSize: 12,
    rangeStart: 4,
    rangeEnd: 10,
    hideSummarisedMessages: true,
    collapseHiddenMessages: false,
  },
  trackerPanelThoughtBubbleDisplay: "floating",
  trackerPanelSizeProfile: "compact",
  trackerTemperatureUnit: "celsius",
  trackerPanelDockedThoughtsAlwaysVisible: false,
  quoteFormat: "straight",
  trackerPanelBackgroundColor: "#123456",
});
const projectionState = {
  ...useUIStore.getState(),
  showHomeBrowserAddressBar: false,
  enterToSendGame: false,
  enterToSendProfessorMari: false,
  chatHelpSeenModes: ["game"] as ChatMode[],
};
assert.equal(
  pickSyncedSettings(projectionState).showHomeBrowserAddressBar,
  false,
  "Home URL bar visibility must be saved per installation",
);
// #9389: Send on Enter depends on the device's keyboard (a phone wants Enter for new lines, a PC wants it to
// send), so the four toggles are saved per device: kept in browser storage, never synced.
for (const key of ["enterToSendRP", "enterToSendConvo", "enterToSendGame", "enterToSendProfessorMari"] as const) {
  assert.ok(!(key in pickSyncedSettings(projectionState)), `${key} must stay off the cross-device settings blob`);
}
assert.deepEqual(
  pickSyncedSettings(projectionState).chatHelpSeenModes,
  ["game"],
  "The chat-help seen modes must be server-synced",
);
// Game text effects a user turned off stay off after synced settings are restored on another device.
assert.equal(
  pickSyncedSettings({ ...projectionState, gameTextEffectsEnabled: false }).gameTextEffectsEnabled,
  false,
  "Game text effects must remain off after synced settings are restored",
);
const localProjection = useUIStore.persist.getOptions().partialize(projectionState) as Record<string, unknown>;
const syncedSettingsMissingFromLocalPersistence = Object.keys(pickSyncedSettings(projectionState)).filter(
  (key) => !Object.prototype.hasOwnProperty.call(localProjection, key),
);
assert.deepEqual(
  syncedSettingsMissingFromLocalPersistence,
  [],
  "Every server-synced setting must also be browser-local persisted",
);
assert.deepEqual(localProjection.chatHelpSeenModes, ["game"], "Chat-help seen modes must be browser-local persisted");
assert.equal(localProjection.enterToSendGame, false, "Game's Send on Enter must be browser-local persisted");
assert.equal(
  localProjection.enterToSendProfessorMari,
  false,
  "Professor Mari's Send on Enter must be browser-local persisted",
);

assert.equal(
  useUIStore.getState().roleplayNarratorAvatarCycling,
  true,
  "Narrator avatar cycling must remain enabled by default",
);
useUIStore.getState().openPresetDetail("preset-1", { initialTab: "sections" });
assert.equal(useUIStore.getState().presetDetailId, "preset-1");
assert.equal(
  useUIStore.getState().presetDetailInitialTab,
  "sections",
  "Preset navigation must retain an optional initial tab request",
);
useUIStore.getState().openPresetDetail("preset-2");
assert.equal(useUIStore.getState().presetDetailInitialTab, null, "a plain open starts at the preset's first tab");

const { readStoredJson, readStoredText, removeStoredValue, writeStoredJson, writeStoredText } =
  await import("../../../packages/client/src/lib/stored-settings.js");
writeStoredJson("stored-settings:json", { a: [1] });
assert.deepEqual(readStoredJson("stored-settings:json"), { a: [1] });
writeStoredText("stored-settings:text", "1");
assert.equal(readStoredText("stored-settings:text"), "1");
removeStoredValue("stored-settings:text");
assert.equal(readStoredText("stored-settings:text"), null, "a removed setting reads as nothing saved");
assert.equal(readStoredJson("stored-settings:text"), undefined);
uiStorage.set("stored-settings:broken", "{not json");
assert.equal(readStoredJson("stored-settings:broken"), undefined, "malformed JSON reads as nothing saved");
const workingStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage")!;
const refuse = () => {
  throw new Error("storage is blocked");
};
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: refuse, setItem: refuse, removeItem: refuse },
});
try {
  assert.equal(readStoredText("stored-settings:json"), null, "blocked storage reads as nothing saved");
  assert.equal(readStoredJson("stored-settings:json"), undefined);
  assert.doesNotThrow(() => {
    writeStoredText("stored-settings:text", "1");
    writeStoredJson("stored-settings:json", {});
    removeStoredValue("stored-settings:json");
  }, "a refused write or removal is dropped");
} finally {
  Object.defineProperty(globalThis, "localStorage", workingStorage);
}
assert.deepEqual(readStoredJson("stored-settings:json"), { a: [1] }, "a refused write changed nothing");

// A one-off media query read: no match without a window or without matchMedia, else the query's own answer.
const { matchesMediaQuery } = await import("../../../packages/client/src/hooks/use-match-media.js");
assert.equal(matchesMediaQuery("(hover: hover)"), false, "no window reads as no match");
Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
try {
  assert.equal(matchesMediaQuery("(hover: hover)"), false, "a window without matchMedia reads as no match");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { matchMedia: (query: string) => ({ matches: query === "(hover: hover)" }) },
  });
  assert.equal(matchesMediaQuery("(hover: hover)"), true);
  assert.equal(matchesMediaQuery("(pointer: coarse)"), false);
} finally {
  Reflect.deleteProperty(globalThis, "window");
}
