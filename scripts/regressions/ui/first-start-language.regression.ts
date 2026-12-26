// The language screen before the tour (#11696): which install counts as new, from what the browser and the server have
// saved, and which language the screen suggests for a device. An install from before the screen never gets it.
import assert from "node:assert/strict";
import {
  matchDeviceLanguage,
  readFirstStartLanguage,
  resolveFirstStartLanguage,
} from "../../../packages/client/src/lib/first-start-language.js";
import { UI_LANGUAGE_CODES } from "../../../packages/shared/src/utils/ui-locales.js";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const { pickSyncedSettings, useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
const { UI_PERSISTENCE } = await import("../../../packages/client/src/lib/ui-persistence.js");

type Saved = Record<string, unknown> | null;
/** The answer for a browser that has `browser` saved and a server that has `server`, as the settings sync asks it. */
function firstStart(browser: Saved, server: Saved) {
  return resolveFirstStartLanguage(
    {
      firstStartLanguage: readFirstStartLanguage(browser),
      hasCompletedOnboarding: browser?.hasCompletedOnboarding === true,
    },
    server,
  );
}

const cases: [name: string, browser: Saved, server: Saved, expected: "ask" | "done"][] = [
  ["nothing saved anywhere", null, null, "ask"],
  ["the screen was closed before a choice", { firstStartLanguage: "ask" }, { firstStartLanguage: "ask" }, "ask"],
  ["another browser opens before a choice was made", null, { firstStartLanguage: "ask" }, "ask"],
  ["the server could not save the first time", { firstStartLanguage: "ask" }, null, "ask"],
  ["a choice made here", { firstStartLanguage: "done" }, { firstStartLanguage: "done" }, "done"],
  ["a choice made on another device meanwhile", { firstStartLanguage: "ask" }, { firstStartLanguage: "done" }, "done"],
  ["a choice made here that the server did not hear of", { firstStartLanguage: "done" }, null, "done"],
  // Installs from before the screen: their settings do not have the mark.
  ["an old install", { hasCompletedOnboarding: true }, { hasCompletedOnboarding: true }, "done"],
  ["an old install, tour replayed", { hasCompletedOnboarding: false }, { hasCompletedOnboarding: false }, "done"],
  ["an old install, new or cleared browser", null, { hasCompletedOnboarding: true }, "done"],
  ["an old install, cleared browser, tour never ended", null, { hasCompletedOnboarding: false }, "done"],
  ["an old install whose server never had settings", { hasCompletedOnboarding: false }, null, "done"],
  // A tour that has ended means the first start is over, whatever the mark says.
  ["tour ended without the server", { firstStartLanguage: "unknown", hasCompletedOnboarding: true }, null, "done"],
  ["tour ended elsewhere", null, { firstStartLanguage: "ask", hasCompletedOnboarding: true }, "done"],
  // This browser opened once while the server's settings could not be read, and nobody chose.
  ["first settings request failed", { firstStartLanguage: "unknown" }, null, "ask"],
  ["the same with an old install's server", { firstStartLanguage: "unknown" }, { theme: "dark" }, "done"],
];
for (const [name, browser, server, expected] of cases) {
  assert.equal(firstStart(browser, server), expected, name);
}
// A damaged mark must not bring the screen to an install that has settings.
assert.equal(readFirstStartLanguage({ firstStartLanguage: 7 }), "done");

// The store keeps the mark in the browser and sends it to the server, and reads older settings as "done".
const { merge, partialize } = useUIStore.persist.getOptions();
const initial = useUIStore.getInitialState();
assert.equal(initial.firstStartLanguage, "unknown", "a browser without settings waits for the server's");
assert.equal(merge!(undefined, initial).firstStartLanguage, "unknown", "nothing saved yet");
assert.equal(merge!({ hasCompletedOnboarding: false }, initial).firstStartLanguage, "done", "settings from before");
assert.equal(merge!({ firstStartLanguage: "ask" }, initial).firstStartLanguage, "ask", "still to be asked");
useUIStore.getState().finishFirstStartLanguage();
assert.equal((partialize!(useUIStore.getState()) as Record<string, unknown>).firstStartLanguage, "done");
assert.equal(pickSyncedSettings(useUIStore.getState()).firstStartLanguage, "done");
assert.equal(JSON.parse(stored.get(UI_PERSISTENCE.name)!).state.firstStartLanguage, "done", "saved in the browser");

// The app also opens without the screen, when the server does not answer in time. A tour that ends then ends the first
// start, whatever the server says meanwhile, and replaying the tour does not bring the screen.
useUIStore.setState({ firstStartLanguage: "ask" });
useUIStore.getState().setHasCompletedOnboarding(true);
assert.equal(useUIStore.getState().firstStartLanguage, "done", "the tour has ended");
useUIStore.getState().setHasCompletedOnboarding(false);
assert.equal(useUIStore.getState().firstStartLanguage, "done", "the tour is replayed");
useUIStore.setState({ firstStartLanguage: "ask" });
useUIStore.getState().setHasCompletedOnboarding(false);
assert.equal(useUIStore.getState().firstStartLanguage, "ask", "only a tour that ends says so");

const suggestions: [device: string[], expected: string | null][] = [
  [["de-AT", "de", "en"], "de"],
  [["pl"], "pl"],
  [["pt-BR"], "pt-BR"],
  [["pt-PT", "pt"], "pt-BR"],
  [["zh-CN", "zh"], "zh-Hans"],
  [["zh-TW"], "zh-Hans"],
  [["PT-br"], "pt-BR"],
  // The device's order wins: an unsupported first language falls through to the next one, not to English.
  [["sv-SE", "sv", "fr-FR", "en-US"], "fr"],
  [["en-GB", "de"], "en"],
  [["sv-SE"], null],
  [[], null],
];
for (const [device, expected] of suggestions) {
  assert.equal(matchDeviceLanguage(device, UI_LANGUAGE_CODES), expected, `device languages ${device.join(", ")}`);
}
// The full code goes before the base language, as in the tour's guide picker.
assert.equal(matchDeviceLanguage(["zh-Hant"], ["zh-Hans", "zh-Hant"]), "zh-Hant");

console.log("First start language regression passed.");
