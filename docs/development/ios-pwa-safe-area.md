# iOS PWA Bottom Safe Area (Developers)

This developer guide explains a colored stripe that can appear at the bottom of the screen. It shows up when Marinara Engine runs as an iPhone home screen app. It covers the fix Marinara ships, the trade-off that fix forces, and how to diagnose the stripe if a future change brings it back.

A PWA (Progressive Web App) is a website a user installs to the home screen and opens like a native app. This is code-level material for contributors, not an end-user guide.

## The problem

On iPhones with a home indicator (Face ID models), the bottom of the screen is a reserved safe area for the home gesture. iOS treats this zone as roughly 34px tall. It equals the value of the CSS variable `env(safe-area-inset-bottom)`.

When the PWA status bar style is set to `black-translucent`, iOS stops any `position: fixed` element from painting into this zone. Every CSS workaround fails. WebKit clamps negative bottom offsets, `calc(100dvh + env(safe-area-inset-bottom))`, and negative height overrides.

The result is a visible strip below the chat input box. This strip, often called the "chin", shows a different color from the rest of the UI.

## The fix we ship

Marinara sets the status bar style to `black` instead of `black-translucent`. The meta tag lives in `packages/client/index.html`.

```html
<meta name="apple-mobile-web-app-status-bar-style" content="black" />
```

The viewport tag keeps `viewport-fit=cover`. Its `interactive-widget=resizes-content` is for Android browsers: the page shrinks when the keyboard opens, so the message box stays above it.

```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content" />
```

In `black` mode iOS does not lock the bottom zone. The app shell uses `fixed inset-0`, so it paints all the way down into the safe area. On iPhone and iPad, `globals.css` gives it the height of the visible screen that `AppShell.tsx` measures (`--mari-visual-viewport-height`), so it ends above an open keyboard. The className on the shell in `packages/client/src/components/layout/AppShell.tsx` is:

```
mari-app mari-app-background-paint fixed inset-0 flex overflow-hidden
```

## The trade-off

You cannot have both a glass status bar and a filled bottom. In `black` mode the status bar is a solid dark bar. `black-translucent` gives a prettier transparent top, but it makes the bottom stripe impossible to remove. This is a hard iOS limitation.

## Landscape: the camera's side insets

When an iPhone is turned sideways, its camera (the notch or Dynamic Island) sits at the left or right edge. With `viewport-fit=cover` the page extends under it, and iOS reports the space as `env(safe-area-inset-left)` and `env(safe-area-inset-right)`. On Dynamic Island models that is about 59px on each side, whichever way the phone is turned. The Android app that opens Marinara in Termux (`android/`, target SDK 34, not edge-to-edge) is laid out clear of the cutout, so both insets are 0 there. The Android app in `mobile/` draws edge to edge and reports the real insets, as other Android browsers can in fullscreen or edge-to-edge, and the same variables cover them.

Marinara keeps the app out of that space, much like the status-bar strip does in portrait:

- `packages/client/src/styles/globals.css` reads the two insets once, into `--mari-safe-area-inset-left` and `--mari-safe-area-inset-right` on `:root`. Everything else reads these variables, never `env()` directly. `scripts/regressions/ui/mobile-safe-area-inset.regression.ts` enforces this. Dialogs, the omnibar, full-screen editors and TopBar controls retain this protection against the camera and rounded corners.
- On iPhone, `AppShell.tsx` identifies the camera side from `window.orientation` (or `screen.orientation.angle` when unavailable). At 90° the camera is on the left; at −90°/270° it is on the right. A `data-mari-camera-side` attribute on `<html>` lets CSS zero only the opposite **shell** inset, `--mari-shell-inset-left` or `--mari-shell-inset-right`. Unknown rotations, iPad and Android keep the system's insets.
- In the phone shell, `.mari-app` takes its `left` and `right` from the shell variables. The body's page background fills the camera area in the same colour as the status-bar strip in portrait, without a mirrored gutter on the opposite edge.
- Fixed elements inside the shell are positioned against the screen, not the shell, so each one has to avoid the camera area itself. The phone sheets and their backdrops in `AppShell.tsx` use `MOBILE_SHELL_PANEL_X_CLASS` with the shell variables. Decorations such as the shell's stars are `absolute`, so they stay inside the shell.

To check it without a phone, open a 874×402 touch viewport and set both variables to `59px` in a `:root` stylesheet rule (inline styles override the camera-side selector). On Chromium you can instead emulate the real insets with the DevTools Protocol command `Emulation.setSafeAreaInsetsOverride`. `e2e/phone-camera-side.e2e.ts` checks both rotation directions, the older and newer orientation APIs, unknown rotations, and other devices. The e2e test "a phone turned sideways keeps the app out from under its camera" checks the fallback that preserves both insets.

## How it was diagnosed

The stripe was traced by coloring each layer and reopening the app. Inject the diagnostic styles into `packages/client/dist/index.html`, inside its inline `<style>` block. The browser asks the server for that file every time. Changes show on the next reopen with no cache clear.

```
html, body { background-color: #ff0000 !important; }
.mari-chat-input-box { background-color: #00ff00 !important; }
.mari-app { background: #0000ff !important; }
```

Read the result like this:

- Chin red means the html canvas is painting there. No fixed element can cover it in `black-translucent` mode.
- Chin blue means the app shell box reaches the bottom. This is the working state.
- Chin green means the input box itself fills down to the edge.

## If an update breaks it

### Symptom: the chin stripe returns below the input box

Check 1. Confirm `apple-mobile-web-app-status-bar-style` is still `black` in `packages/client/index.html`. If it was changed back to `black-translucent`, change it back to `black`.

Check 2. Confirm the AppShell className in `packages/client/src/components/layout/AppShell.tsx` still reads `mari-app mari-app-background-paint fixed inset-0 flex overflow-hidden`. Do not combine `inset-0` with `h-screen`, `h-dvh`, or `max-h-screen`. That over-constrains the fixed shell and lets the mobile keyboard push the UI around.

Check 3. Run the color diagnostic above to see which layer paints the chin. Force-kill and reopen the app. No cache clear is needed, because the browser asks for `dist/index.html` every time.

- Chin red with a blue shell elsewhere means the shell box does not reach the bottom. Confirm the status bar style is `black`.
- Chin still red with a blue shell means the shell is not covering. Confirm `fixed inset-0` is intact and `--mari-visual-viewport-height` on `<html>` is the full screen height.
- Chin blue means the shell covers it but the input box does not fill down. Check the input wrapper padding below.

### Symptom: the input box sits flush against the screen edge

The chat inputs need bottom padding on their outer wrapper for natural float spacing, not `pb-0`. On phones, the `.chat-input-container` rule in `globals.css` replaces the first two values with `max(0.5em, var(--mari-bottom-clearance))`.

- `packages/client/src/components/chat/ChatInput.tsx`: the wrapper reads `mari-chat-input chat-input-container px-3 pb-3`.
- `packages/client/src/components/chat/ConversationInput.tsx`: the wrapper reads `mari-chat-input chat-input-container relative px-2 sm:px-3 pb-3`.
- `packages/client/src/components/game/GameNarration.tsx`, which holds Game Mode's input: the wrapper reads `pb-[max(0.75rem,var(--mari-bottom-clearance))]`.

## Rebuilding

The server serves the built client from `packages/client/dist`, so any source change needs a rebuild.

```
pnpm build:client
```

Then force-kill the PWA and reopen it. The new `index.html` names the new JS and CSS files, so no site-data clear is needed.

The browser asks for `dist/index.html` every time. Use it for quick diagnostic style injections without a full rebuild.

## Key facts

- `black-translucent` gives a transparent status bar but locks the bottom safe area. No CSS workaround exists.
- `black` or `default` gives a solid status bar and lets fixed elements reach the bottom safe area.
- `env(safe-area-inset-bottom)` is about 34px on Face ID iPhones. Use it to pad interactive content above the home indicator when needed.
- In `black-translucent` mode the `dvh` and `lvh` viewport units equal the safe content height, not the physical screen height. Do not use them to extend the shell past that boundary.
- `interactive-widget=resizes-content` keeps the message box above the keyboard in Android browsers. Leave it in the viewport tag; `e2e/core-flows.e2e.ts` checks that it is there.

## Related guides

- [Frontend Architecture (Developers)](frontend.md)
- [iOS / iPadOS PWA Guide](../installation/ios-pwa.md)
