// #10605: Button, IconButton, Input and Textarea replace hand-written `.mari-chrome-control` buttons and
// `.mari-chrome-field` fields, and SettingsButton and SettingsPrimaryButton the Settings button class constants.
// Moving a site onto them must not change what it renders: the same element, the same classes and the same attributes
// as the hand-written markup it replaced.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { runNamedCases } from "../fixtures/named-cases";

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
// tsx compiles the client's JSX to React.createElement here.
(globalThis as { React?: unknown }).React = React;
const { Button, IconButton } = await import("../../../packages/client/src/components/ui/Button.js");
const { Input, Textarea } = await import("../../../packages/client/src/components/ui/Input.js");
const { Slider } = await import("../../../packages/client/src/components/ui/Slider.js");
const settings = await import("../../../packages/client/src/components/panels/settings/SettingControls.js");

const h = React.createElement;

/** The root element's tag and attributes, with `class` as a sorted list: class order does not change the look. */
function rootOf(element: unknown) {
  const markup: string = renderToStaticMarkup(element);
  const open = /^<([a-z]+)([^>]*)>/u.exec(markup);
  assert.ok(open, markup);
  const attributes: Record<string, string> = {};
  for (const [, name, value] of open[2]!.matchAll(/\s([a-z-]+)(?:="([^"]*)")?/gu)) {
    attributes[name!] = name === "class" ? value!.split(/\s+/u).sort().join(" ") : (value ?? "");
  }
  return { tag: open[1], attributes, inner: markup.slice(open[0].length) };
}

function same(shared: unknown, handWritten: unknown) {
  assert.deepEqual(rootOf(shared), rootOf(handWritten));
}

const icon = h("svg", { width: 12 });

await runNamedCases([
  {
    name: "a small button keeps its classes, title and label",
    run: () =>
      same(
        h(Button, { size: "small", className: "p-1.5", title: "Duplicate", "aria-label": "Duplicate preset" }, icon),
        h(
          "button",
          {
            type: "button",
            className: "mari-chrome-control mari-chrome-control--small p-1.5",
            title: "Duplicate",
            "aria-label": "Duplicate preset",
          },
          icon,
        ),
      ),
  },
  {
    name: "every modifier at once on a submit button",
    run: () =>
      same(
        h(
          Button,
          { variant: "danger", size: "compact", selected: true, type: "submit", className: "w-full" },
          "Delete",
        ),
        h(
          "button",
          {
            type: "submit",
            className:
              "mari-chrome-control mari-chrome-control--danger mari-chrome-control--compact w-full mari-chrome-control--selected",
          },
          "Delete",
        ),
      ),
  },
  {
    name: "a selected state that is off adds nothing",
    run: () =>
      same(
        h(Button, { variant: "primary", selected: false, disabled: true }, "Save"),
        h(
          "button",
          { type: "button", className: "mari-chrome-control mari-chrome-control--primary", disabled: true },
          "Save",
        ),
      ),
  },
  {
    name: "an icon button names itself and shows the same words as its tooltip",
    run: () =>
      same(
        h(IconButton, { label: "Edit regex", size: "small", className: "shrink-0 p-1" }, icon),
        h(
          "button",
          {
            type: "button",
            className: "mari-chrome-control mari-chrome-control--small shrink-0 p-1",
            title: "Edit regex",
            "aria-label": "Edit regex",
          },
          icon,
        ),
      ),
  },
  {
    name: "a square icon button is the small height with the icon modifier",
    run: () =>
      same(
        h(IconButton, { label: "Remove", size: "icon", variant: "danger" }, icon),
        h(
          "button",
          {
            type: "button",
            className: `${settings.SETTINGS_ICON_BUTTON_CLASS} mari-chrome-control--danger`,
            title: "Remove",
            "aria-label": "Remove",
          },
          icon,
        ),
      ),
  },
  {
    name: "a Settings button draws SETTINGS_BUTTON_CLASS and keeps the site's layout classes",
    run: () => {
      same(
        h(settings.SettingsButton, { className: "max-sm:!min-h-11 max-sm:!text-[13px]" }, "Unfiled"),
        h(
          "button",
          { type: "button", className: `${settings.SETTINGS_BUTTON_CLASS} max-sm:!min-h-11 max-sm:!text-[13px]` },
          "Unfiled",
        ),
      );
      same(
        h(settings.SettingsButton, { variant: "danger", className: "w-full" }, "Delete"),
        h(
          "button",
          { type: "button", className: `${settings.SETTINGS_BUTTON_CLASS} mari-chrome-control--danger w-full` },
          "Delete",
        ),
      );
    },
  },
  {
    name: "a primary Settings button at the small size is the old compact primary",
    run: () =>
      same(
        h(settings.SettingsButton, { variant: "primary" }, "Save"),
        h(
          "button",
          {
            type: "button",
            className: "mari-chrome-control mari-chrome-control--primary mari-chrome-control--small text-[0.6875rem]",
          },
          "Save",
        ),
      ),
  },
  {
    name: "a Settings primary button keeps a submit type and draws the full-width class",
    run: () =>
      same(
        h(settings.SettingsPrimaryButton, { type: "submit", className: "w-full" }, "Sign in"),
        h("button", { type: "submit", className: settings.SETTINGS_PRIMARY_FULL_BUTTON_CLASS }, "Sign in"),
      ),
  },
  {
    name: "a choice card keeps aria-pressed for its chosen look",
    run: () =>
      same(
        h(Button, { variant: "card", className: "text-xs", "aria-pressed": true }, "Bubbles"),
        h(
          "button",
          {
            type: "button",
            className: "mari-chrome-control mari-chrome-control--card text-xs",
            "aria-pressed": true,
          },
          "Bubbles",
        ),
      ),
  },
  {
    name: "a slider with its own accent keeps only that accent",
    run: () =>
      same(
        h(Slider, {
          min: 0,
          max: 100,
          value: 40,
          onChange: () => {},
          className: "h-1.5 w-full cursor-pointer accent-[var(--foreground)]",
        }),
        h("input", {
          type: "range",
          min: 0,
          max: 100,
          value: 40,
          onChange: () => {},
          className: "h-1.5 w-full cursor-pointer accent-[var(--foreground)]",
        }),
      ),
  },
  {
    name: "a volume slider without the accent keeps only its own classes",
    run: () =>
      same(
        h(Slider, {
          accent: false,
          min: 0,
          max: 100,
          step: 1,
          value: 40,
          onChange: () => {},
          className: "mari-youtube-volume-slider w-full",
          title: "Volume",
          style: { "--range-progress": "40%" },
        }),
        h("input", {
          type: "range",
          min: 0,
          max: 100,
          step: 1,
          value: 40,
          onChange: () => {},
          className: "mari-youtube-volume-slider w-full",
          title: "Volume",
          style: { "--range-progress": "40%" },
        }),
      ),
  },
  {
    name: "a chip is the Settings button with tighter sides and the site's own label",
    run: () => {
      same(
        h(
          settings.SettingsButton,
          {
            variant: "chip",
            title: "name",
            "aria-label": "Insert {{name}}",
            className: "mari-chrome-control--regular-label font-mono text-[0.6rem]",
          },
          icon,
        ),
        h(
          "button",
          {
            type: "button",
            title: "name",
            "aria-label": "Insert {{name}}",
            className:
              "mari-chrome-control mari-chrome-control--small mari-chrome-control--chip mari-chrome-control--regular-label font-mono text-[0.6rem]",
          },
          icon,
        ),
      );
      same(
        h(settings.SettingsButton, { variant: "chip", "aria-pressed": true, className: "min-h-11! px-3" }, "Warn"),
        h(
          "button",
          {
            type: "button",
            "aria-pressed": true,
            className: `${settings.SETTINGS_BUTTON_CLASS} min-h-11! mari-chrome-control--chip px-3`,
          },
          "Warn",
        ),
      );
    },
  },
  {
    name: "a voice card field on Input draws SETTINGS_CHROME_FIELD_CLASS once",
    run: () =>
      same(
        h(Input, { type: "password", className: `${settings.SETTINGS_CHROME_INPUT_CLASS} pl-8` }),
        h("input", { type: "password", className: `${settings.SETTINGS_CHROME_FIELD_CLASS} pl-8` }),
      ),
  },
  {
    name: "a password field keeps its type and every attribute",
    run: () =>
      same(
        h(Input, { type: "password", value: "key", readOnly: true, className: "h-11 w-full px-3 text-xs md:h-9" }),
        h("input", {
          type: "password",
          value: "key",
          readOnly: true,
          className: "mari-chrome-field h-11 w-full px-3 text-xs md:h-9",
        }),
      ),
  },
  {
    name: "a compact field with no type keeps none",
    run: () =>
      same(
        h(Input, { compact: true, placeholder: "Folder name", className: "w-20 px-2 py-1 text-xs" }),
        h("input", {
          placeholder: "Folder name",
          className: "mari-chrome-field mari-chrome-field--compact w-20 px-2 py-1 text-xs",
        }),
      ),
  },
  {
    name: "a textarea keeps its rows, value and classes",
    run: () =>
      same(
        h(Textarea, {
          rows: 4,
          defaultValue: "{}",
          className: "min-h-[120px] w-full resize-y px-3 py-2 font-mono text-xs",
        }),
        h("textarea", {
          rows: 4,
          defaultValue: "{}",
          className: "mari-chrome-field min-h-[120px] w-full resize-y px-3 py-2 font-mono text-xs",
        }),
      ),
  },
]);

console.log("Shared controls regression passed.");
