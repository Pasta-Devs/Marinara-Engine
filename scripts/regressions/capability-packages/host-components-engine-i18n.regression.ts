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
const { i18n: engineI18n } = await import("../../../packages/client/src/localization/i18n.js");
engineI18n.addResourceBundle(
  "en",
  "translation",
  JSON.parse(
    readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  ),
  true,
  true,
);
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

console.log("host-components-engine-i18n regression passed");
