import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

// QC panel 3 (p4-17, p8-12, p7-15): what screen readers hear, rendered with the real components. A settings switch
// with a text label carries it as its name too, and the quick-control switch's state word stays out of its name.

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
const render = (type: unknown, props: Record<string, unknown>) =>
  renderToStaticMarkup(React.createElement(type, props)) as string;

// p4-17, p8-12: WebKit left settings switches nameless for VoiceOver; a plain-text label is also the switch's name.
{
  const { SettingsSwitch } = await import("../../../packages/client/src/components/panels/settings/SettingControls.js");
  const html = render(SettingsSwitch, { label: "Show timestamps", checked: true, onChange() {} });
  assert.match(html, /role="switch"[^>]*aria-label="Show timestamps"|aria-label="Show timestamps"[^>]*role="switch"/u);
  const unlabelled = render(SettingsSwitch, { ariaLabel: "Streaming", checked: false, onChange() {} });
  assert.match(unlabelled, /aria-label="Streaming"/u, "a switch with no visible label keeps its own name");
}

// p7-15: the quick-control switch's state word is hidden from its name.
{
  const { CommandCenterToggle } =
    await import("../../../packages/client/src/components/command-center/CommandCenterToggle.js");
  const html = render(CommandCenterToggle, {
    checked: true,
    label: "Reduce motion",
    stateLabel: "Enabled",
    variant: "compact",
    onCheckedChange() {},
  });
  assert.match(html, /<span aria-hidden="true"[^>]*>Enabled<\/span>/u, "the state word stays out of the name");
  assert.match(html, /aria-label="Reduce motion"/u, "the switch is named by its setting");
}

// The names the components ask for exist in English.
{
  const en = JSON.parse(
    readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  ) as Record<string, string>;
  assert.match(en["ui.overhaul.ovrpmessagefooter.actionFor"] ?? "", /\{\{action\}\}[\s\S]*\{\{who\}\}/u);
  assert.ok(en["ui.game.gameinput.rollDice"], "the dice button's name");
  assert.ok(en["ui.game.gamenarration.startCombat"], "the combat button's name");
}

console.warn = realWarn;
console.log("screen reader names: ok");
