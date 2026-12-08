// The app shell: one visibility listener pauses effects and tells the avatar hook, the static accent gradient is set,
// toasts follow Notification position on every layout and move away from the open omnibar, chats
// sort by recent activity by default, and closing a detached Tracker window closes the Tracker. Reads component source
// until a test can drive these.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const appSource = readFileSync(new URL("../../../packages/client/src/App.tsx", import.meta.url), "utf8");
assert.equal(
  appSource.match(/document\.addEventListener\("visibilitychange", syncEffectsPausedState\)/gu)?.length,
  1,
  "Home effect pausing must keep one central visibility listener",
);
assert.match(appSource, /dispatchEvent\(new CustomEvent\("marinara:effects-paused"/u);
assert.match(appSource, /--marinara-app-accent-static-gradient/u);
// Notification position applies on every layout (toastPlacement, tested in ui/phone-toast-top): the toaster takes its
// position and swipe edge from it, a top toast is kept below the header rows (only those under its column on a
// computer), and a bottom one (the corner, or a phone's bottom edge) above the composer.
assert.match(appSource, /const toastPlace = toastPlacement\(\{ isMobileShell, omnibarOpen, toastPosition \}\);/u);
assert.match(appSource, /position=\{toastPlace\.position\}/u);
assert.match(appSource, /swipeDirections=\{\["left", "right", toastPlace\.swipe\]\}/u);
assert.match(appSource, /return watchPhoneToastTop\(toasterHostRef\.current, \{ column: !isMobileShell \}\);/u);
assert.match(appSource, /bottom: toastsAtTop \? "4rem" : `max\(1rem, var\(\$\{TOAST_BOTTOM_VARIABLE\}, 0px\)\)`/u);
assert.match(
  appSource,
  /if \(toastsAtTop \|\| !toasterHostRef\.current\) return;\s*return watchToastBottom\(toasterHostRef\.current\);/u,
);

const REPOSITORY_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const appShellSource = readFileSync(
  new URL("../../../packages/client/src/components/layout/AppShell.tsx", import.meta.url),
  "utf8",
);
const chatSidebarSource = readFileSync(
  join(REPOSITORY_ROOT, "packages/client/src/components/layout/ChatSidebar.tsx"),
  "utf8",
);
assert.match(
  readFileSync(join(REPOSITORY_ROOT, "packages/client/src/stores/ui.store.ts"), "utf8"),
  /chatListSort: "recent" as ChatListSort/u,
  "Recent activity must be the default chat sort",
);
assert.match(chatSidebarSource, /useUIStore\(\(s\) => s\.chatListSort\)/u, "the chat sort is a saved setting");
assert.match(
  appShellSource,
  /handleTrackerPanelWindowClosed[\s\S]{0,500}trackerPanelWindowTargetRef\.current\?\.popup !== closedTarget\.popup[\s\S]{0,300}closeTrackerPanel\(\)/u,
  "Closing a detached Tracker window must close the Tracker instead of silently docking it",
);
