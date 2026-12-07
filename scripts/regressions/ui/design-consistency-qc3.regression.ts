// Visual consistency fixes from QC panel 3 (team g-design) that live in components: the side panel's share of a
// narrow window, dialog footer buttons, the pill search field, persona initials and display size names. The
// stylesheet rules are in ui/design-consistency-qc3-stylesheet.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const realWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("zustand persist")) return;
  realWarn(...args);
};
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
(globalThis as { React?: unknown }).React = React;

// p9-13: the side panel takes at most 30% under 1200px, so a 1024px window keeps its Library table's columns.
{
  const { sidebarWindowShare } = await import("../../../packages/client/src/stores/ui.store.js");
  assert.equal(sidebarWindowShare(1024), 0.3);
  assert.equal(sidebarWindowShare(1199), 0.3);
  assert.equal(sidebarWindowShare(1200), 0.38);
}

// p9-08: paired dialog footer buttons share one size.
{
  const { PRIMARY_CLASS, SECONDARY_CLASS } =
    await import("../../../packages/client/src/components/modals/create-connection/dialog-buttons.js");
  assert.ok(PRIMARY_CLASS.split(" ").includes("mari-chrome-control--dialog"));
  assert.ok(SECONDARY_CLASS.split(" ").includes("mari-chrome-control--dialog"));
}

// p9-03: the shared search field is the pill one.
{
  const { SearchInput } = await import("../../../packages/client/src/components/ui/SearchInput.js");
  const html: string = renderToStaticMarkup(
    React.createElement(SearchInput, { value: "", onChange() {}, label: "Find" }),
  );
  assert.match(html, /class="[^"]*\bmari-search-field\b/u);
}

// p1-15 / p9-10: a persona with no picture shows its initial.
{
  const { avatarInitial } = await import("../../../packages/client/src/lib/avatar-initial.js");
  assert.equal(avatarInitial("ada"), "A");
}

// p1-16: display size names grow in order; the phone composer hint fits.
{
  const en = JSON.parse(
    readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  ) as Record<string, string>;
  assert.equal(en["settings.appearance.displaySize.huge"], "Larger (22 px)");
  // The phone composer drops "/ for commands" (one wording per mode on every device since QC panel 5, X14).
  const { composerPlaceholder } = await import("../../../packages/client/src/lib/composer-placeholder.js");
  const t = (key: string, options?: Record<string, unknown>) =>
    en[key]!.replace(/\{\{(\w+)\}\}/gu, (_, name: string) => String(options?.[name] ?? ""));
  assert.equal(
    composerPlaceholder(t, { mode: "roleplay", sendHint: false, mod: "Ctrl", narrow: true }),
    "Write your response",
  );
}

console.warn = realWarn;
console.log("design-consistency-qc3 regression passed");
