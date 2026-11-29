// A custom theme's "Made for" scheme is honoured, and the editor can tell when page colours land in both schemes.
import assert from "node:assert/strict";
import { themeShowsInScheme, themeUnscopedSchemeColors } from "../../../packages/client/src/lib/theme-css.ts";

// QC Nov 28 p3-H1: a Dark theme shown in Light left dark cards under the app's light text and blank Settings menus.
assert.equal(themeShowsInScheme("dark", "dark"), true);
assert.equal(themeShowsInScheme("dark", "light"), false, "a Dark-only theme is off in Light");
assert.equal(themeShowsInScheme("light", "dark"), false, "a Light-only theme is off in Dark");
assert.equal(themeShowsInScheme("light", "light"), true);
assert.equal(themeShowsInScheme("both", "light"), true);
assert.equal(themeShowsInScheme(undefined, "light"), true, "a theme that doesn't say stays on, as before");

// The "New theme" template filled in the way the panel did: page colours on :root.
assert.deepEqual(
  themeUnscopedSchemeColors(`
    :root { --mari-tokens-version: 1; --primary: #4caf50; --background: #0f1a12; --foreground: #e0f0e3; --card: #16241a; }
    [data-theme="dark"] { --border: #23402b; }
  `),
  ["--background", "--foreground", "--card"],
);
// Colours per scheme, accent-only themes, commented-out template lines and other selectors don't count.
assert.deepEqual(
  themeUnscopedSchemeColors(`
    :root { --primary: #a78bfa; /* --background: #0a0a0f; */ }
    [data-theme="dark"] { --background: #0a0a0f; --card: #111118; }
    :root[data-theme="light"] { --background: #fafaf9; }
    .mari-chat-area { --card: #000; }
  `),
  [],
);
// Inside @media and in a selector list with html, it still counts.
assert.deepEqual(themeUnscopedSchemeColors(`@media (min-width: 40rem) { html, body { --sidebar: #101010; } }`), [
  "--sidebar",
]);
