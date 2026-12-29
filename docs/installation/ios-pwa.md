# iOS / iPadOS PWA Guide

Use Marinara Engine on an iPhone or iPad without the app. You open a Marinara that runs on another device in Safari. Then you can save it to your Home Screen as a PWA. A PWA (Progressive Web App) is a website that opens in its own window, like an app.

To run Marinara on the iPhone or iPad itself, see the [iPhone and iPad app](iphone-app.md). The app is in testing and will come to the App Store once Apple has approved it.

## Someone sent you the address

If Marinara already runs on another device and someone gave you its address and a login, you only need Safari:

1. Open the address in **Safari** and sign in.
2. Tap **Share** (in some Safari layouts, tap **⋯** first, then **Share**).
3. Tap **Add to Home Screen**, then **Add**.

That's it. The rest of this guide is for setting up the server yourself. See also [What the Home Screen app keeps](#what-the-home-screen-app-keeps).

## Quick path

1. Install and start Marinara on a computer, home server or Android phone (see the list below). Keep it running.
2. Set a login on that computer. See [Remote Access](../REMOTE_ACCESS.md#option-1-login-recommended).
3. In Marinara on that computer, go to **Settings → Advanced → Access**. Under **Open on a phone or tablet**, you see the address and a QR code of it. If it shows no address, see [Find the address yourself](#find-the-address-yourself) below.
4. On your iPhone or iPad, scan the QR code with the camera, or open **Safari** and go to the address.

Do not use `127.0.0.1` on your iPhone or iPad. That address means the iPhone itself.

## Where the server runs

Run Marinara on one of these and keep it running:

- A Windows, macOS or Linux computer with the [desktop app](desktop-app.md). Then follow [Let other devices connect](desktop-app.md#let-other-devices-connect).
- A home server or computer with [Docker or Podman](containers.md).
- An earlier install: [Windows](windows.md), [macOS or Linux](macos-linux.md) or [Termux on Android](android-termux.md).

The [Android app](android-app.md) and the [iPhone and iPad app](iphone-app.md) cannot serve other devices.

<a id="quick-path"></a>
<a id="connect-from-safari"></a>
<a id="find-the-address-yourself"></a>

## Open Marinara in Safari

1. Follow [Access from a phone or tablet](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet) on the server device: set a login and find the address under **Settings → Advanced → Access**. If it shows no address, see [Find the address yourself](../REMOTE_ACCESS.md#find-the-address-yourself).
2. On your iPhone or iPad, scan the QR code with the camera, or open **Safari** and go to the address, for example `http://192.168.1.42:7860`.
3. Sign in with the server's username and password. If you see a setup page instead, type the one-time setup code from the server's log and choose a username and password.

The Marinara home screen loads. Do not use `127.0.0.1` on your iPhone or iPad. That address means the iPhone itself. To connect from another network, use [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

If it did not work: check that the server is still running and that both devices are on the same network or Tailscale. Check the IP address and port. See [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

## Add to Home Screen

1. Open your Marinara server in **Safari**.
2. Tap the Share button, the square icon with an arrow pointing up. In some Safari layouts, such as the compact tab bar, tap **⋯** first, then **Share**.
3. Scroll down the share sheet and tap **Add to Home Screen**.
4. Change the name if you want, then tap **Add**.

A Marinara icon appears on your Home Screen. Tap it to open Marinara in its own window, without the Safari address bar.

### What the Home Screen app keeps

The Home Screen app keeps its own browser storage, apart from Safari. Your chats, characters and most settings live on the server, so they are all there. What Marinara saves per browser starts fresh in the app: **Things to try** progress, the Home widget layout and the chat mode tips you already saw.

## Use HTTPS if the app misbehaves

A PWA works best over HTTPS, a secure connection that starts with `https://`. A plain `http://` address works in Safari. Some iOS and iPadOS versions limit a Home Screen app on a plain `http://` address. If that happens, serve Marinara over HTTPS, or keep it as a Safari bookmark.

Tailscale alone does not make an address HTTPS. Use a Tailscale setup that serves HTTPS, or ask the server owner to put Marinara behind HTTPS. See [Remote Access](../REMOTE_ACCESS.md#serving-over-https).

## Clearing and reinstalling the PWA

Safari sometimes keeps an older version of the app, or the saved app gets stuck. Reinstalling it usually fixes this. Your chats, characters and settings are on the server, so reinstalling does not delete them.

1. Press and hold the Marinara icon on your Home Screen.
2. Tap the option to remove the app, then confirm.
3. Open the **Settings** app on your iPhone or iPad.
4. Tap **Safari**. On newer iOS and iPadOS versions, it may be under **Apps**, then **Safari**.
5. Tap **Advanced**, then **Website Data**.
6. Find the entry for your Marinara address. If you do not see it, tap **Show All Sites**.
7. Swipe left on the entry and tap **Delete**.
8. Open Marinara in **Safari** again and add it to the Home Screen again, using the steps above.

## Troubleshooting

**The page will not load in Safari.** Check that the server is running, that both devices are on the same network or Tailscale, and that the IP address and port `7860` are right. See [Remote Access](../REMOTE_ACCESS.md) and [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

**Safari shows a sign-in or setup page after an update.**

- Sign in on `/login` with the server's username and password.
- If no login exists, type the one-time setup code from the server log on the setup page.
- If the server prints no code, set the login on the server device under **Settings → Advanced → Access**.
- A **403** can mean your iPhone is not in `IP_ALLOWLIST`. The server owner changes that list.
- The PWA cannot reset the server login. The server owner can reset it: see [Option 1: Login](../REMOTE_ACCESS.md#option-1-login-recommended).

See [Locked out after updating](../REMOTE_ACCESS.md#locked-out-after-updating).

**Safari keeps showing an old build.** Reload the page. If it still looks old, reinstall the PWA with the steps above.

**The Home Screen app closes or turns blank during generation.** Reopen it and return to the chat. A healthy server keeps working: chat replies and Illustrator image requests keep running on the server, and the reopened chat refreshes when they finish. **Stop** still cancels the generation in the selected chat. If the blank screen keeps coming back, report it with your Support Diagnostics.

**A red banner says saves will silently fail.** This is a network trust warning from the server, not a problem with your iPhone or iPad. The server owner needs to trust your address. See [Remote Access](../REMOTE_ACCESS.md#why-is-my-save-blocked-csrf).

**Privileged actions are blocked.** Some maintenance actions need the admin secret (a second password) from the server owner. Save it on your iPhone or iPad in **Settings → Advanced → Security**. See [Remote Access](../REMOTE_ACCESS.md#the-admin-secret-and-privileged-actions).

## Related guides

- [iPhone and iPad App Installation Guide](iphone-app.md)
- [Remote Access: Login and IP Allowlist](../REMOTE_ACCESS.md)
- [Frequently Asked Questions](../FAQ.md)
- [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md)
- [Android (Termux) Installation Guide](android-termux.md)
