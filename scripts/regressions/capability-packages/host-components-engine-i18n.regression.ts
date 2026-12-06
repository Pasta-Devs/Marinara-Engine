/**
 * Host components (`__MARINARA_HOST__.components`) translate their own labels with the Engine's i18n instance, even
 * inside a package's own `I18nextProvider` (the documented package pattern), so a package never shows raw keys such
 * as `connections.list.clearSearch`. What the package renders itself keeps the package's instance.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const clientRequire = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = clientRequire("react");
// The Node regression host compiles JSX in classic mode, so components create elements through this React.
Object.assign(globalThis, { React });
const { renderToStaticMarkup } = clientRequire("react-dom/server");
const { I18nextProvider, useTranslation } =
  await import("../../../packages/client/node_modules/react-i18next/dist/es/index.js");
// The Engine loads en.json by URL; under Node that is a file URL, read here.
globalThis.fetch = (async (url: string | URL) =>
  new Response(readFileSync(new URL(String(url))), { status: 200 })) as typeof fetch;
const { initializeLocalization } = await import("../../../packages/client/src/localization/i18n.js");
await initializeLocalization("en");
const { useLocalizedUiText } = await import("../../../packages/client/src/localization/use-localized-ui-text.js");
const { SearchInput } = await import("../../../packages/client/src/components/ui/SearchInput.js");

// A package's own instance, with only its own strings.
const packageI18n = clientRequire("i18next").createInstance();
await packageI18n.init({
  lng: "en",
  keySeparator: false,
  nsSeparator: false,
  resources: { en: { translation: { "pkg.heading": "Compendium" } } },
});

function PackageHeading() {
  const { t } = useTranslation();
  return React.createElement("h2", null, t("pkg.heading"), " / ", t("connections.list.clearSearch"));
}

const html: string = renderToStaticMarkup(
  React.createElement(
    I18nextProvider,
    { i18n: packageI18n },
    React.createElement(PackageHeading),
    React.createElement(SearchInput, { value: "court", onChange: () => {}, placeholder: "Search" }),
  ),
);

// The provider is in effect: the package's own component reads the package instance (and has no Engine strings).
assert.match(html, /<h2>Compendium \/ connections\.list\.clearSearch<\/h2>/);
// The host component reads the Engine's, inside the same provider.
assert.match(html, /aria-label="Clear search"/);
assert.doesNotMatch(html.replace(/<h2>[\s\S]*?<\/h2>/, ""), /connections\.list\.clearSearch/);

// A package provider with its own default namespace: host labels still come from the Engine's `translation`.
const namespaced: string = renderToStaticMarkup(
  React.createElement(
    I18nextProvider,
    { i18n: packageI18n, defaultNS: "compendium" },
    React.createElement(SearchInput, { value: "court", onChange: () => {}, placeholder: "Search" }),
  ),
);
assert.match(namespaced, /aria-label="Clear search"/);

// Modal's title goes through useLocalizedUiText (English label -> catalog key -> text), as the phone picker's does.
function PickerTitle() {
  const localize = useLocalizedUiText();
  return React.createElement("h1", null, localize("Characters"));
}
assert.equal(
  renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: packageI18n }, React.createElement(PickerTitle))),
  "<h1>Characters</h1>",
);

console.log("host-components-engine-i18n regression passed");
