// Visual styles in Light: SillyTavern and Stage keep their own font, and the chat-mode labels stay readable.
// regression-layout: source-path these are stylesheet rules, so the stylesheets' text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) =>
  readFileSync(new URL(`../../../packages/client/src/styles/${path}`, import.meta.url), "utf8");
const globals = read("globals.css");
const overhaul = read("overhaul.css");

/** The declarations of the first rule whose selector list is exactly `selector`. */
function block(css: string, selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, "u").exec(css);
  assert.ok(match, `${selector} has a rule`);
  return match[1]!;
}

// The app sets its own font on `:root, [data-theme="dark"]` after the visual styles are imported. A visual style's
// font has to outrank that in Light too, which only a :root-qualified selector does (p3-M1: Light fell back to Inter).
assert.match(
  globals,
  /:root,\s*\[data-theme="dark"\]\s*\{[^}]*--font-y2k:/u,
  "the app's own font rule this guards against",
);
for (const [file, theme, font] of [
  ["themes/sillytavern.css", "sillytavern", "Noto Sans"],
  ["themes/stage.css", "stage", "Figtree"],
] as const) {
  const css = read(file);
  assert.match(block(css, `:root[data-visual-theme="${theme}"]`), new RegExp(`--font-y2k:[^;]*"${font}`, "u"));
  // No scheme-specific copy that a later edit could let drift from the shared one.
  assert.doesNotMatch(block(css, `[data-visual-theme="${theme}"][data-theme="light"]`), /--font-y2k/u);
}

// p3-M3: the tab strip's CO / RP / GM labels are the mode colours as text, so Light needs 4.5:1 on every light look.
function luminance(hex: string) {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const lightModes = block(overhaul, ':root[data-theme="light"]');
const lightBackgrounds = {
  marinara: /--background:\s*(#[0-9a-f]{6})/iu.exec(block(globals, '[data-theme="light"]'))?.[1],
  sillytavern: /--background:\s*(#[0-9a-f]{6})/iu.exec(
    block(read("themes/sillytavern.css"), '[data-visual-theme="sillytavern"][data-theme="light"]'),
  )?.[1],
  stage: /--sidebar:\s*(#[0-9a-f]{6})/iu.exec(
    block(read("themes/stage.css"), '[data-visual-theme="stage"][data-theme="light"]'),
  )?.[1],
};
for (const mode of ["conversation", "roleplay", "game"]) {
  const color = new RegExp(`--ov-mode-${mode}:\\s*(#[0-9a-f]{6})`, "iu").exec(lightModes)?.[1];
  assert.ok(color, `Light sets --ov-mode-${mode}`);
  for (const [look, background] of Object.entries(lightBackgrounds)) {
    assert.ok(background, `${look} light background found`);
    assert.ok(
      contrast(color, background) >= 4.5,
      `${mode} label on ${look} light is ${contrast(color, background).toFixed(2)}:1, under 4.5:1`,
    );
  }
}

// p3-L2: the empty Accent picker names and previews the visual style's own accent, the colour its stylesheet gives
// --primary in each scheme (not the Marinara gradient while every button is brass, crimson or blue).
const storage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  },
});
const {
  getVisualStyleDefaultAccent,
  getDefaultAppAccentColor,
  selectTextStrokeColor,
  selectTextStrokeWidth,
  chatFontSizeCss,
  useUIStore,
} = await import("../../../packages/client/src/stores/ui.store.ts");
for (const theme of ["sillytavern", "stage"] as const) {
  const css = read(`themes/${theme}.css`);
  for (const scheme of ["dark", "light"] as const) {
    const primary = /--primary:\s*(#[0-9a-f]{6})/iu.exec(
      block(css, `[data-visual-theme="${theme}"][data-theme="${scheme}"]`),
    )?.[1];
    assert.equal(getVisualStyleDefaultAccent(theme, scheme).color, primary, `${theme} ${scheme} default accent`);
  }
}
assert.equal(getVisualStyleDefaultAccent("default", "light").color, getDefaultAppAccentColor());

// p3-P4: the text outline colour has a Light value of its own, like the other text colours; until one is picked
// Light uses the Dark one.
const ui = useUIStore.getState();
const outline = (theme: "dark" | "light", light: string) =>
  selectTextStrokeColor({ ...ui, theme, textStrokeColor: "#000000", textStrokeColorLight: light });
assert.equal(outline("dark", "#ffffff"), "#000000");
assert.equal(outline("light", "#ffffff"), "#ffffff");
assert.equal(outline("light", ""), "#000000", "Light follows Dark until it has its own outline colour");
ui.setTextStrokeColorLight("#cccccc");
assert.equal(useUIStore.getState().textStrokeColorLight, "#cccccc");
assert.equal(useUIStore.getState().textStrokeColor, "#000000", "setting Light's outline leaves Dark's alone");

// p9-23: Light does not draw the default black outline (dark text over a light page looked faux-bold); a Light
// outline colour of its own, or a non-black shared one, draws it; Dark keeps the setting.
const width = (theme: "dark" | "light", shared: string, light: string) =>
  selectTextStrokeWidth({ ...ui, theme, textStrokeWidth: 0.5, textStrokeColor: shared, textStrokeColorLight: light });
assert.equal(width("dark", "#000000", ""), 0.5);
assert.equal(width("light", "#000000", ""), 0, "Light skips the default black outline");
assert.equal(width("light", "#000000", "#cccccc"), 0.5, "a Light outline colour turns it back on");
assert.equal(width("light", "#3b2a1a", ""), 0.5, "a non-black shared outline still draws in Light");

// p7-07: chat text is sized against the Default display size, so Display size scales it with the rest of the app.
assert.equal(chatFontSizeCss(17), "var(--mari-chat-font-size, 1rem)");
assert.equal(chatFontSizeCss(16), "var(--mari-chat-font-size, 0.9412rem)");
