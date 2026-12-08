// "Use SillyTavern keys" on the SillyTavern import: the defaults stay as they are (Enter adds a line in Roleplay,
// arrow-key swipes off), and applying it turns on exactly Enter sends in Roleplay, Left/Right Arrow swipes and Right
// Arrow past the newest swipe making a new one (QC panel 5, M3), leaving every other mode's Send on Enter alone.
import assert from "node:assert/strict";

const uiStorage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => uiStorage.get(key) ?? null,
    setItem: (key: string, value: string) => uiStorage.set(key, value),
    removeItem: (key: string) => uiStorage.delete(key),
  },
});
const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
const { applySillyTavernKeys, clearSillyTavernKeys, sillyTavernKeysOn } =
  await import("../../../packages/client/src/lib/sillytavern-keys.js");

const keys = () => {
  const s = useUIStore.getState();
  return {
    enterToSendRP: s.enterToSendRP,
    enterToSendConvo: s.enterToSendConvo,
    enterToSendGame: s.enterToSendGame,
    enterToSendProfessorMari: s.enterToSendProfessorMari,
    intuitiveSwipeNavigation: s.intuitiveSwipeNavigation,
    intuitiveSwipeRerollLatest: s.intuitiveSwipeRerollLatest,
  };
};

const before = keys();
assert.equal(before.enterToSendRP, false, "Enter adds a line in Roleplay by default");
assert.equal(before.intuitiveSwipeNavigation, false, "Arrow-key swipes are off by default");
assert.equal(before.intuitiveSwipeRerollLatest, false, "Right Arrow past the newest swipe does nothing by default");

// Someone who turned Enter off in Conversation keeps that choice.
useUIStore.getState().setEnterToSendConvo(false);
applySillyTavernKeys();
assert.deepEqual(keys(), {
  ...before,
  enterToSendConvo: false,
  enterToSendRP: true,
  intuitiveSwipeNavigation: true,
  intuitiveSwipeRerollLatest: true,
});

// Applying it twice changes nothing more.
applySillyTavernKeys();
assert.equal(keys().enterToSendRP, true);
assert.equal(keys().intuitiveSwipeNavigation, true);

// QC Dec 6 p3-06: the same keys as one row in Settings › Chatting › Message box, found by Settings search and Ctrl+K.
// It shows on only when both are set, turns both on, and off puts both back to the defaults.
const { readFileSync } = await import("node:fs");
const { SETTINGS_SEARCHABLE_CONTROLS, searchSettings } =
  await import("../../../packages/client/src/lib/settings-registry.js");
const { OMNIBAR_SETTINGS_TOGGLE_BINDINGS } =
  await import("../../../packages/client/src/lib/omnibar-settings-toggle-bindings.js");
const { getOmnibarSettingsDestinations } = await import("../../../packages/client/src/lib/omnibar-settings.js");
const { searchOmnibar } = await import("../../../packages/client/src/lib/omnibar-search.js");

assert.equal(sillyTavernKeysOn(useUIStore.getState()), true, "on once all three are set");
useUIStore.getState().setIntuitiveSwipeNavigation(false);
assert.equal(sillyTavernKeysOn(useUIStore.getState()), false, "off while one of them is not set");
clearSillyTavernKeys();
assert.equal(keys().enterToSendRP, false, "off: Enter adds a line in Roleplay again");
assert.equal(keys().intuitiveSwipeNavigation, false, "off: arrow-key swipes off again");
assert.equal(keys().intuitiveSwipeRerollLatest, false, "off: Right Arrow past the newest swipe off again");
assert.equal(keys().enterToSendConvo, false, "off leaves the other modes alone");

const control = SETTINGS_SEARCHABLE_CONTROLS.find((entry) => entry.id === "sillytavern-keys");
assert.ok(control, "the registry lists Use SillyTavern keys");
assert.equal(control.sectionId, "input-editing", "it sits in Message box");
assert.equal(control.kind, "Toggle");
const t = (_key: string, fallback: string) => fallback;
for (const query of ["sillytavern keys", "st keys"]) {
  assert.ok(
    searchSettings(query, (text) => text, t).some(
      (result) => result.type === "control" && result.control.id === control.id,
    ),
    `Settings search finds it for "${query}"`,
  );
  const destinations = getOmnibarSettingsDestinations()
    .filter((destination) => destination.controlId)
    .map((destination) => ({
      id: destination.id,
      title: destination.title,
      category: "settings" as const,
      score: 165,
      aliases: destination.aliases,
      keywords: destination.keywords,
    }));
  const top = searchOmnibar(query, {
    commands: [],
    chats: [],
    resources: [],
    connections: [],
    controls: destinations,
  }).find((result) => result.id !== "ask-professor-mari");
  assert.equal(top?.id, "settings-control:sillytavern-keys", `Ctrl+K lists it first for "${query}"`);
}

// Ctrl+K flips it in place, through the same two settings.
const binding = OMNIBAR_SETTINGS_TOGGLE_BINDINGS["sillytavern-keys"];
assert.ok(binding, "Ctrl+K can flip it");
binding.set(true);
assert.equal(binding.get(useUIStore.getState()), true);
assert.equal(keys().enterToSendRP && keys().intuitiveSwipeNavigation, true);
binding.set(false);
assert.equal(binding.get(useUIStore.getState()), false);
assert.equal(keys().enterToSendRP || keys().intuitiveSwipeNavigation, false);

// The row itself, in Message box: drawn with the real Settings page, it shows both keys' state and sets both.
{
  const { createRequire } = await import("node:module");
  await import("../fixtures/vite-module-shim.js");
  const clientRequire = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
  const React = clientRequire("react");
  const { renderToStaticMarkup } = clientRequire("react-dom/server");
  // The id Settings search and Ctrl+K scroll to.
  const anchorId = "settings-control-sillytavern-keys";
  // The Node regression host compiles JSX in classic mode through this React; it keeps the row's props.
  let row: { checked?: boolean; onChange?: (on: boolean) => void } | undefined;
  Object.assign(globalThis, {
    React: {
      ...React,
      createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => {
        if (props?.anchorId === anchorId) row ??= props as typeof row;
        return React.createElement(type, props, ...children);
      },
    },
  });
  const { I18nextProvider } = await import("../../../packages/client/node_modules/react-i18next/dist/es/index.js");
  const { QueryClient, QueryClientProvider } =
    await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
  const { OverhaulSettingsSections } = await import("../../../packages/client/src/components/panels/SettingsPanel.js");
  const en = JSON.parse(
    readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  ) as Record<string, string>;
  const i18n = clientRequire("i18next").createInstance();
  await i18n.init({ lng: "en", keySeparator: false, nsSeparator: false, resources: { en: { translation: en } } });
  const draw = () => {
    row = undefined;
    // Server rendering reads a store's first state rather than its current one, so the page is drawn with the
    // current state copied there.
    const { enterToSendRP, intuitiveSwipeNavigation, intuitiveSwipeRerollLatest } = useUIStore.getState();
    Object.assign(useUIStore.getInitialState(), {
      enterToSendRP,
      intuitiveSwipeNavigation,
      intuitiveSwipeRerollLatest,
    });
    const html: string = renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          QueryClientProvider,
          { client: new QueryClient() },
          React.createElement(OverhaulSettingsSections, { sectionIds: ["input-editing"] }),
        ),
      ),
    );
    return html;
  };
  clearSillyTavernKeys();
  const html = draw();
  assert.match(html, new RegExp(`id="${anchorId}"`, "u"), "Message box has the row Settings search scrolls to");
  assert.ok(html.includes(en["settings.controls.sillyTavernKeys.label"]!), "named Use SillyTavern keys");
  assert.equal(row?.checked, false, "off with neither key set");
  useUIStore.getState().setEnterToSendRP(true);
  draw();
  assert.equal(row?.checked, false, "off while one of them is not set");
  useUIStore.getState().setIntuitiveSwipeNavigation(true);
  draw();
  assert.equal(row?.checked, false, "off until Right Arrow past the newest swipe is on too");
  useUIStore.getState().setIntuitiveSwipeRerollLatest(true);
  draw();
  assert.equal(row?.checked, true, "on once all three are set");
  row!.onChange!(false);
  assert.equal(keys().enterToSendRP || keys().intuitiveSwipeNavigation, false, "turning it off clears both");
  row!.onChange!(true);
  assert.equal(
    keys().enterToSendRP && keys().intuitiveSwipeNavigation && keys().intuitiveSwipeRerollLatest,
    true,
    "turning it on sets all three",
  );
  assert.equal(keys().enterToSendConvo, false, "and leaves the other modes alone");
}

console.log("sillytavern-keys-import: ok");
