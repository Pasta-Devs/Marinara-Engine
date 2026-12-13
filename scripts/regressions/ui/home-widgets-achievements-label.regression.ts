// QC panel 8, O-09: Settings › General has two switches that were both called "Achievements" (Extras turns the
// feature on, Home turns its widget on). The Home one now reads "Achievements widget"; the others keep their names.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
await import("../fixtures/vite-module-shim.js");
const clientRequire = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = clientRequire("react");
const { renderToStaticMarkup } = clientRequire("react-dom/server");
Object.assign(globalThis, { React });
const { I18nextProvider } = await import("../../../packages/client/node_modules/react-i18next/dist/es/index.js");
const { QueryClient, QueryClientProvider } =
  await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
const { HomeWidgetsSettings } =
  await import("../../../packages/client/src/components/panels/settings/HomeWidgetsSettings.js");

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
const i18n = clientRequire("i18next").createInstance();
await i18n.init({ lng: "en", keySeparator: false, nsSeparator: false, resources: { en: { translation: en } } });

Object.assign(useUIStore.getInitialState(), { achievementsEnabled: true });
const html: string = renderToStaticMarkup(
  React.createElement(
    I18nextProvider,
    { i18n },
    React.createElement(QueryClientProvider, { client: new QueryClient() }, React.createElement(HomeWidgetsSettings)),
  ),
);

// Each switch's name, put back together (a long name is split so its last word wraps with the "?" button).
const names = new Map<string, string>();
for (const [, id, text] of html.matchAll(/<label for="([^"]+)"[^>]*>([^<]*)<\/label>/gu)) {
  names.set(id!, (names.get(id!) ?? "") + text);
}
const labels = [...names.values()];
assert.ok(labels.includes("Achievements widget"), "the Home switch says it is the widget");
assert.ok(!labels.includes("Achievements"), "no second switch called just Achievements");
assert.ok(labels.includes(en["home.widgets.community"]!), "other widgets keep their names");

console.log("home-widgets-achievements-label: ok");
