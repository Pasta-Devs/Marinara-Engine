import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  areSeasonalThemesOn,
  readSeasonalPreview,
  resolveSeasonalTheme,
  seasonalThemeFor,
  withSeasonalYear,
  type SeasonalYears,
} from "../../../packages/client/src/lib/seasonal-themes.ts";
import { UI_PERSISTENCE } from "../../../packages/client/src/lib/ui-persistence.ts";

// Seasonal themes switch on by themselves from October 30 until noon on November 1 (local time), say hello once a year, and always yield to
// the Settings toggle; only the maintainer preview can force them.

const decide = (
  date: Date,
  options: {
    disabled?: boolean;
    turnedOff?: SeasonalYears;
    greeted?: SeasonalYears;
    preview?: "halloween" | "newyearseve" | "newyearsday";
  } = {},
) =>
  resolveSeasonalTheme({
    date,
    disabled: options.disabled ?? false,
    turnedOff: options.turnedOff ?? {},
    greeted: options.greeted ?? {},
    preview: options.preview ?? null,
  });
const local = (month: number, day: number, hours: number, minutes: number, year = 2026) =>
  new Date(year, month - 1, day, hours, minutes);
const ON = { themeId: "halloween", showGreeting: true };
const OFF = { themeId: null, showGreeting: false };

// Halloween runs from Oct 30 00:00 until Nov 1 12:00 on the device's own clock, and nothing either side of it.
assert.deepEqual(decide(local(10, 29, 23, 59)), OFF, "Oct 29 23:59 is not Halloween yet");
assert.deepEqual(decide(local(10, 30, 0, 0)), ON, "Oct 30 00:00 local is Halloween");
assert.deepEqual(decide(local(10, 31, 23, 59)), ON, "Oct 31 23:59 local is still Halloween");
assert.deepEqual(decide(local(11, 1, 11, 59)), ON, "Nov 1 11:59 local is still Halloween");
assert.deepEqual(decide(local(11, 1, 12, 0)), OFF, "Nov 1 12:00 the costume has come off");
assert.deepEqual(decide(local(10, 31, 12, 0, 2031)), ON, "it comes back every year");

const eve = { themeId: "newyearseve", showGreeting: true };
const newYear = { themeId: "newyearsday", showGreeting: true };
assert.deepEqual(decide(local(12, 28, 23, 59)), OFF, "Dec 28 is outside the New Year's Eve window");
assert.deepEqual(decide(local(12, 29, 0, 0)), eve, "Dec 29 00:00 starts New Year's Eve");
assert.deepEqual(decide(local(12, 31, 23, 59)), eve, "Dec 31 23:59 is inside New Year's Eve");
assert.deepEqual(decide(local(1, 1, 0, 0, 2027)), eve, "the party goes on past midnight");
assert.deepEqual(decide(local(1, 1, 3, 59, 2027)), eve, "Jan 1 03:59 is still the party");
assert.deepEqual(decide(local(1, 1, 4, 0)), newYear, "Jan 1 04:00 switches directly to New Year's Day");
// The party's hours after midnight belong to the December it started in: no second greeting, and "Turn it off" holds.
assert.deepEqual(
  decide(local(1, 1, 1, 0, 2027), { greeted: { newyearseve: 2026 } }),
  { themeId: "newyearseve", showGreeting: false },
  "greeted on Dec 31, not again after midnight",
);
assert.deepEqual(
  decide(local(1, 1, 1, 0, 2027), { turnedOff: { newyearseve: 2026 } }),
  OFF,
  "turned off on Dec 31 stays off after midnight",
);
assert.deepEqual(
  decide(local(1, 1, 5, 0, 2027), { turnedOff: { newyearseve: 2026 } }),
  newYear,
  "the hangover is its own season",
);
assert.deepEqual(decide(local(1, 3, 23, 59)), newYear, "Jan 3 23:59 is still New Year's Day");
assert.deepEqual(decide(local(1, 4, 0, 0)), OFF, "Jan 4 at midnight ends New Year's Day");

// "Local" means the device's time zone: one instant is before noon in Honolulu and already past it in UTC.
const originalTimeZone = process.env.TZ;
try {
  const instant = new Date("2026-11-01T13:00:00Z");
  process.env.TZ = "Pacific/Honolulu";
  assert.deepEqual(decide(instant), ON, "Nov 1 03:00 in Honolulu is Halloween");
  process.env.TZ = "UTC";
  assert.deepEqual(decide(instant), OFF, "Nov 1 13:00 in UTC is not");
} finally {
  if (originalTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimeZone;
}

// The Settings toggle wins over the date, and the greeting never shows while it is on.
assert.deepEqual(decide(local(10, 31, 9, 0), { disabled: true }), OFF, "seasonal themes switched off win");

// #11998: what the switch reads. On means the themes come. Off also while today's holiday was turned off in its greeting.
const switchReads = (date: Date, turnedOff: SeasonalYears = {}, seasonalThemesDisabled = false) =>
  areSeasonalThemesOn(
    {
      seasonalThemesDisabled,
      seasonalGreetingYears: {},
      seasonalThemeOffYears: turnedOff,
      seasonalPreview: null,
    },
    date,
  );
assert.equal(switchReads(local(10, 31, 9, 0)), true, "on by default, on a holiday");
assert.equal(switchReads(local(6, 1, 9, 0)), true, "and on any other day");
assert.equal(switchReads(local(6, 1, 9, 0), {}, true), false, "off when switched off");
assert.equal(switchReads(local(10, 31, 9, 0), { halloween: 2026 }), false, "off after this year's greeting");
assert.equal(switchReads(local(11, 1, 11, 59), { halloween: 2026 }), false, "until the holiday's last minute");
assert.equal(switchReads(local(11, 1, 12, 0), { halloween: 2026 }), true, "then on: New Year's Eve still comes");
assert.equal(switchReads(local(10, 30, 9, 0, 2027), { halloween: 2026 }), true, "last year's answer is over");
assert.equal(switchReads(local(12, 31, 23, 59), { newyearseve: 2026 }), false);
assert.equal(switchReads(local(1, 1, 3, 59, 2027), { newyearseve: 2026 }), false, "the party goes on after midnight");
assert.equal(switchReads(local(1, 1, 4, 0, 2027), { newyearseve: 2026 }), true, "New Year's Day is worn");
assert.equal(switchReads(local(1, 3, 23, 59, 2027), { newyearsday: 2027 }), false);
assert.equal(switchReads(local(10, 31, 9, 0), "corrupt" as never), true, "a malformed record does not switch it off");
for (const [month, day, hours] of [
  [10, 31, 9],
  [12, 30, 9],
  [1, 1, 2],
  [1, 2, 9],
] as const) {
  for (const turnedOff of [{}, { halloween: 2026 }, { newyearseve: 2026 }, { newyearsday: 2027 }]) {
    for (const disabled of [false, true]) {
      const date = local(month, day, hours, 0, month === 1 ? 2027 : 2026);
      assert.equal(
        switchReads(date, turnedOff, disabled),
        decide(date, { turnedOff, disabled }).themeId !== null,
        "on a holiday the switch reads on exactly when the theme is worn",
      );
    }
  }
}

// "Turn it off" from the greeting only covers that year's Halloween.
const offThisYear = { turnedOff: { halloween: 2026 } };
assert.deepEqual(decide(local(10, 31, 9, 0), offThisYear), OFF, "turned off for 2026");
assert.deepEqual(decide(local(10, 31, 9, 0, 2027), offThisYear), ON, "back on, with a greeting, in 2027");

// The greeting shows once per year.
const greetedThisYear = { greeted: { halloween: 2026 } };
assert.deepEqual(
  decide(local(10, 31, 21, 0), greetedThisYear),
  { themeId: "halloween", showGreeting: false },
  "seen in 2026: the theme stays, the greeting does not return",
);
assert.deepEqual(decide(local(10, 31, 9, 0, 2027), greetedThisYear), ON, "greeted again in 2027");

// The preview forces the theme and its greeting on any date, even with the toggle on; its own "Turn it off" still
// removes it (the store keeps those preview years for that page load only; see below).
assert.deepEqual(decide(local(3, 5, 10, 0), { preview: "halloween" }), ON, "preview on a March day");
assert.deepEqual(decide(local(3, 5, 10, 0), { preview: "halloween", disabled: true }), ON, "preview beats toggle");
assert.deepEqual(decide(local(3, 5, 10, 0), { preview: "halloween", turnedOff: { halloween: 2026 } }), OFF);
assert.equal(readSeasonalPreview("?seasonalPreview=halloween"), "halloween");
assert.equal(readSeasonalPreview("?v=2.5.0&seasonalPreview=halloween"), "halloween");
assert.equal(readSeasonalPreview("?seasonalPreview=newyearseve"), "newyearseve");
assert.equal(readSeasonalPreview("?seasonalPreview=newyearsday"), "newyearsday");
assert.equal(readSeasonalPreview("?seasonalPreview=christmas"), null, "only registered themes can be previewed");
assert.equal(readSeasonalPreview(""), null);

// Year records keep the other themes' years and survive a malformed synced value.
assert.deepEqual(withSeasonalYear({ halloween: 2025 }, "halloween", 2026), { halloween: 2026 });
assert.deepEqual(withSeasonalYear("corrupt", "halloween", 2026), { halloween: 2026 });
assert.deepEqual(withSeasonalYear(["x"], "halloween", 2026), { halloween: 2026 });
assert.deepEqual(decide(local(10, 31, 9, 0), { greeted: "corrupt" as never }), ON, "a malformed record never hides it");

// The toggle and year records are General settings: saved in the browser, synced to other devices.
const stored = new Map<string, string>();
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
try {
  const { useUIStore, pickPersistedUIState, pickSyncedSettings, shownMariAppearancePack } =
    await import("../../../packages/client/src/stores/ui.store.ts");
  const initial = useUIStore.getInitialState();
  assert.equal(initial.seasonalThemesDisabled, false, "seasonal themes are on by default");
  assert.deepEqual(initial.seasonalGreetingYears, {});
  assert.deepEqual(initial.seasonalThemeOffYears, {});

  const store = useUIStore.getState();
  const shown = (date: Date) => shownMariAppearancePack(useUIStore.getState(), null, date).id;
  useUIStore.setState({ mariAppearancePackId: "office" });
  assert.equal(shown(local(10, 30, 0, 0)), "raccoon");
  assert.equal(shown(local(11, 1, 12, 0)), "office");
  assert.equal(shown(local(12, 29, 0, 0, 2025)), "office", "no automatic selection before a debut");
  assert.equal(shown(local(1, 1, 4, 0, 2026)), "office");
  assert.equal(shown(local(12, 29, 0, 0)), "party");
  assert.equal(shown(local(1, 1, 3, 59, 2027)), "party");
  assert.equal(shown(local(1, 1, 4, 0, 2027)), "hungover");
  assert.equal(shown(local(1, 4, 0, 0, 2027)), "office");
  const choices = {
    newyearseve: { year: 2026, packId: "safari" },
    newyearsday: { year: 2027, packId: "raccoon" },
  };
  useUIStore.setState({ mariSeasonChoices: choices });
  assert.deepEqual(pickPersistedUIState(useUIStore.getState()).mariSeasonChoices, choices);
  assert.equal("mariSeasonChoices" in pickSyncedSettings(useUIStore.getState()), false, "event picks sync separately");
  assert.equal(shown(local(1, 1, 3, 59, 2027)), "safari");
  assert.equal(shown(local(1, 1, 4, 0, 2027)), "raccoon");
  assert.equal(shown(local(1, 4, 0, 0, 2027)), "office");
  assert.equal(shown(local(12, 29, 0, 0, 2027)), "party", "last year's choice expires");
  assert.equal(shown(local(1, 1, 4, 0, 2028)), "hungover");
  store.markSeasonalGreetingShown("halloween", 2026);
  assert.equal(shown(local(10, 31, 9, 0)), "raccoon");
  store.turnOffSeasonalTheme("halloween", 2026);
  assert.equal(shown(local(10, 31, 9, 0)), "office");
  store.setSeasonalThemesDisabled(true);
  assert.equal(shown(local(12, 29, 0, 0)), "office");
  assert.equal(shown(local(1, 1, 4, 0, 2027)), "office");
  useUIStore.setState({ mariAppearancePackId: "basic", mariSeasonChoices: {} });
  for (const pick of [pickPersistedUIState, pickSyncedSettings]) {
    const picked = pick(useUIStore.getState());
    assert.equal(picked.seasonalThemesDisabled, true);
    assert.deepEqual(picked.seasonalGreetingYears, { halloween: 2026 });
    assert.deepEqual(picked.seasonalThemeOffYears, { halloween: 2026 });
  }

  // The switch in Search shows the saved "disabled" the other way round. Turning it on also undoes this year's
  // "Turn it off"; the greeting stays seen.
  const { OMNIBAR_SETTINGS_TOGGLE_BINDINGS } =
    await import("../../../packages/client/src/lib/omnibar-settings-toggle-bindings.ts");
  const inSearch = OMNIBAR_SETTINGS_TOGGLE_BINDINGS["disable-seasonal-themes"]!;
  assert.equal(inSearch.get(useUIStore.getState()), false);
  inSearch.set(true);
  assert.equal(inSearch.get(useUIStore.getState()), true);
  assert.equal(useUIStore.getState().seasonalThemesDisabled, false);
  assert.deepEqual(useUIStore.getState().seasonalThemeOffYears, {});
  assert.deepEqual(useUIStore.getState().seasonalGreetingYears, { halloween: 2026 });

  // The browser copy is written after the store's short write delay.
  await new Promise((resolve) => setTimeout(resolve, 1_200));
  const saved = JSON.parse(stored.get(UI_PERSISTENCE.name) ?? "{}").state;
  assert.equal(saved?.seasonalThemesDisabled, false);
  assert.deepEqual(saved?.seasonalGreetingYears, { halloween: 2026 });

  // Decoration previews and saved decoration settings are independent of the preset.
  assert.equal(initial.seasonalPreview, null, "no preview without ?seasonalPreview=");
  useUIStore.setState({
    seasonalGreetingYears: {},
    seasonalPreview: { themeId: "halloween", greeted: {}, turnedOff: {} },
  });
  const thisYear = new Date().getFullYear();
  const previewDay = local(3, 5, 10, 0, thisYear);
  assert.deepEqual(seasonalThemeFor(useUIStore.getState(), previewDay), ON, "the preview wears Halloween in March");
  assert.equal(shownMariAppearancePack(useUIStore.getState(), null, previewDay).id, "basic");
  useUIStore.getState().setMariAppearancePack("raccoon");
  useUIStore.getState().markSeasonalGreetingShown("halloween", thisYear);
  assert.deepEqual(
    seasonalThemeFor(useUIStore.getState(), previewDay),
    { ...ON, showGreeting: false },
    "dismissing the greeting leaves the preview decorations on",
  );
  useUIStore.getState().turnOffSeasonalTheme("halloween", thisYear);
  assert.deepEqual(seasonalThemeFor(useUIStore.getState(), previewDay), OFF);
  assert.equal(shownMariAppearancePack(useUIStore.getState(), null, previewDay).id, "raccoon");
  useUIStore.setState({ seasonalPreview: null });
  inSearch.set(false);
  assert.equal(useUIStore.getState().seasonalThemesDisabled, true);
  assert.equal(shownMariAppearancePack(useUIStore.getState(), null, previewDay).id, "raccoon");
  for (const pick of [pickPersistedUIState, pickSyncedSettings]) {
    const picked = pick(useUIStore.getState());
    assert.ok(!("seasonalPreview" in picked), "the decoration preview is never saved or synced");
    assert.deepEqual(picked.seasonalThemeOffYears, {});
    assert.deepEqual(picked.seasonalGreetingYears, {});
    assert.equal(picked.mariAppearancePackId, "raccoon");
  }
  await new Promise((resolve) => setTimeout(resolve, 1_200));
  const savedPreset = JSON.parse(stored.get(UI_PERSISTENCE.name) ?? "{}").state;
  assert.equal(savedPreset?.mariAppearancePackId, "raccoon");
  assert.ok(!("seasonalPreview" in savedPreset));
  assert.deepEqual(savedPreset.seasonalThemeOffYears, {});
  assert.deepEqual(savedPreset.seasonalGreetingYears, {});
} finally {
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else Reflect.deleteProperty(globalThis, "localStorage");
}

// The palette keeps body text at WCAG AA or better in both modes.
const css = readFileSync(
  new URL("../../../packages/client/src/styles/themes/seasonal-halloween.css", import.meta.url),
  "utf8",
);
const paletteBlock = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `${selector} block exists`);
  return css.slice(start, css.indexOf("}", start));
};
const color = (block: string, name: string) => {
  const match = block.match(new RegExp(`--halloween-${name}:\\s*(#[0-9a-f]{6});`, "i"));
  assert.ok(match, `--halloween-${name} is a hex color`);
  return match[1];
};
const luminance = (hex: string) => {
  const [red, green, blue] = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
const contrast = (first: string, second: string) => {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};
for (const [mode, block] of [
  ["dark", paletteBlock(':root[data-seasonal-theme="halloween"]')],
  ["light", paletteBlock(':root[data-seasonal-theme="halloween"][data-theme="light"]')],
] as const) {
  for (const [text, background] of [
    ["text", "bg"],
    ["text", "surface"],
    ["muted-text", "bg"],
    ["muted-text", "surface"],
    ["on-pumpkin", "pumpkin"],
    ["pumpkin", "bg"],
    ["purple-text", "purple-surface"],
  ]) {
    const ratio = contrast(color(block, text), color(block, background));
    assert.ok(ratio >= 4.5, `${mode}: ${text} on ${background} is ${ratio.toFixed(2)}:1, below WCAG AA`);
  }
}

for (const [id, prefix, textPairs] of [
  [
    "newyearseve",
    "nye",
    [
      ["text", "bg"],
      ["text", "surface"],
      ["muted", "bg"],
      ["muted", "surface"],
      ["on-gold", "gold"],
      ["magenta-text", "magenta-surface"],
    ],
  ],
  [
    "newyearsday",
    "nyd",
    [
      ["text", "bg"],
      ["text", "surface"],
      ["muted", "bg"],
      ["muted", "surface"],
      ["on-rose", "rose"],
      ["secondary-text", "secondary"],
    ],
  ],
] as const) {
  const themeCss = readFileSync(
    new URL(`../../../packages/client/src/styles/themes/seasonal-${id}.css`, import.meta.url),
    "utf8",
  );
  const blockFor = (selector: string) => {
    const start = themeCss.indexOf(`${selector} {`);
    assert.ok(start >= 0, `${id}: ${selector} block exists`);
    return themeCss.slice(start, themeCss.indexOf("}", start));
  };
  const colorFor = (block: string, name: string) => {
    const match = block.match(new RegExp(`--${prefix}-${name}:\\s*(#[0-9a-f]{6});`, "i"));
    assert.ok(match, `${id}: ${name} is a hex color`);
    return match[1];
  };
  for (const [mode, block] of [
    ["dark", blockFor(`:root[data-seasonal-theme="${id}"]`)],
    ["light", blockFor(`:root[data-seasonal-theme="${id}"][data-theme="light"]`)],
  ] as const) {
    for (const [foreground, background] of textPairs) {
      const ratio = contrast(colorFor(block, foreground), colorFor(block, background));
      assert.ok(ratio >= 4.5, `${id} ${mode}: ${foreground} on ${background} is ${ratio.toFixed(2)}:1, below WCAG AA`);
    }
    // Chrome buttons (the greeting's "Turn it off") draw their text at 64% over the panel (globals.css).
    for (const background of ["bg", "surface"]) {
      const under = colorFor(block, background);
      const over = colorFor(block, "button-text");
      const mixed = [1, 3, 5]
        .map((index) => {
          const channel = (hex: string) => Number.parseInt(hex.slice(index, index + 2), 16);
          return Math.round(channel(over) * 0.64 + channel(under) * 0.36)
            .toString(16)
            .padStart(2, "0");
        })
        .join("");
      const ratio = contrast(`#${mixed}`, under);
      assert.ok(
        ratio >= 4.5,
        `${id} ${mode}: button text at 64% on ${background} is ${ratio.toFixed(2)}:1, below WCAG AA`,
      );
    }
  }
}

const datedPacks = (await import("../../../packages/client/src/lib/mari-work-animations.ts")).MARI_APPEARANCE_PACKS;
assert.equal(datedPacks.find(({ id }) => id === "raccoon")?.season, "halloween");
assert.equal(datedPacks.find(({ id }) => id === "party")?.season, "newyearseve");
assert.equal(datedPacks.find(({ id }) => id === "hungover")?.season, "newyearsday");

console.info("Seasonal themes regression passed.");
