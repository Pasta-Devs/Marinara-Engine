# Marinara Engine Installation

Marinara runs on your own device. Pick the guide for your device below.

## Choose your platform

| Your device             | Guide                                                |
| ----------------------- | ---------------------------------------------------- |
| Windows, macOS or Linux | [Desktop app](installation/desktop-app.md)           |
| Android phone or tablet | [Android app](installation/android-app.md)           |
| Docker or Podman        | [Container installation](installation/containers.md) |
| iPhone or iPad          | [iOS and iPadOS](installation/ios-pwa.md)            |

## Which one should I pick?

- **Windows, macOS or Linux:** use the desktop app. You download one file, and Marinara opens in its own window. If you already use Marinara on the computer, the app offers to copy your data.
- **Android:** use the Android app. It runs Marinara on the phone by itself. It can also open a Marinara on another device.
- **A home server or another computer without a screen:** use Docker or Podman. The container needs no Node.js and builds nothing, but you install Docker first.
- **iPhone or iPad:** Marinara cannot run the server on these devices. Run it on a computer, a home server or an Android device, then open it in Safari. The iOS guide explains how.
- **You want to edit the code:** run from source. This means you download the code and build the app on your computer. See [Windows without the launcher](installation/windows.md#manual-setup-without-the-launcher) or [macOS and Linux without the launcher](installation/macos-linux.md#manual-setup-without-the-launcher).

### Earlier ways to install

These ways still work in this release, and a later release removes them. For a new install, use one of the apps above. To move your data into an app, see [Move an existing install into an app](UPGRADING.md#move-an-existing-install-into-an-app).

| Earlier way                      | Guide                                                              |
| -------------------------------- | ------------------------------------------------------------------ |
| Windows installer or `start.bat` | [Windows installation](installation/windows.md)                    |
| `start.sh` on macOS or Linux     | [macOS and Linux installation](installation/macos-linux.md)        |
| Termux on Android                | [Android installation with Termux](installation/android-termux.md) |

## What you need

- An AI service to write the replies, added after you install. Marinara is free, but most AI services charge for what you use. AI Horde and OpenRouter's free models are free ways to start. See [Connecting to an AI Provider](connections/connecting-to-a-provider.md).
- For the desktop app: nothing else.
- For the Android app: Android 8 or newer. To run Marinara on the phone itself, it also needs a recent **Android System WebView**. See [Before you start](installation/android-app.md#before-you-start).
- To run from source: **Node.js** 24, 25 or 26, and **Git**. Node.js runs the app. Git downloads the code and updates it. The platform guides link to both downloads.
- For Docker or Podman: no Node.js. The recommended Compose setup uses Git once, to download the project files.

## Open Marinara

The desktop app and the Android app show Marinara in their own window. With any other install, open this address in a browser on the same device while Marinara runs. Do not use it from another device.

```text
http://127.0.0.1:7860
```

`127.0.0.1` means this device. `7860` is the default port, the number the app listens on. The launchers (the scripts that start Marinara) also let other devices on your network reach it, but they stay blocked until you set a login. The desktop app only answers on this computer until you [let other devices connect](installation/desktop-app.md#let-other-devices-connect). A Docker or Podman install only answers on this device until you change its port line; see [Containers](installation/containers.md#open-marinara-from-another-device).

## Open Marinara on your phone (same Wi-Fi)

This is the common case: Marinara runs on a computer at home, and you want it on a phone or tablet on the same Wi-Fi. On an Android phone, the [Android app](installation/android-app.md) can also run Marinara without another device.

1. Start Marinara on the computer with its launcher: `start.bat`, `start.sh`, `start-termux.sh` or the Windows installer. The launchers let other devices connect. If you run `pnpm start` instead, first add `HOST=0.0.0.0` to the `.env` file. For Docker or Podman, first follow [Open Marinara from another device](installation/containers.md#open-marinara-from-another-device).
2. Set a login. On the computer, open `http://localhost:7860`, go to **Settings → Advanced → Access** and set a username and password under **Remote login**. (Or open Marinara on the phone: the page that blocks it takes the one-time setup code from the server log.)
3. Still in **Settings → Advanced → Access**, look under **Open on a phone or tablet**. It shows the address, for example `http://192.168.1.50:7860`, and a QR code of it. If there are several addresses, pick the one for the network your phone uses.
4. On the phone, connected to the same Wi-Fi, scan the QR code with the camera, or open the address in a browser.
5. Sign in with your username and password. The browser stays signed in.

No address there? In Docker, Marinara cannot see the computer's own address. Find it yourself: on Windows, run `ipconfig` and read **IPv4 Address**. On macOS or Linux, run `hostname -I`. Then open `http://` followed by that address, a colon and your port (`7860`, or your `PORT` if you changed it).

Away from home, or on another network? Use Tailscale: see [Connect from anywhere with Tailscale](REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale). For an iPhone, see [iOS and iPadOS](installation/ios-pwa.md). If the page does not load, see [Troubleshooting](TROUBLESHOOTING.md).

## After you install

Read [Getting Started with Marinara Engine](home/welcome.md) to add a connection, make or import a character and start a chat. To update later, see [Upgrading Marinara Engine](UPGRADING.md).

## Related guides

- [Desktop app installation](installation/desktop-app.md)
- [Android app installation](installation/android-app.md)
- [Container installation](installation/containers.md)
- [Windows installation](installation/windows.md)
- [macOS and Linux installation](installation/macos-linux.md)
- [Android (Termux) installation](installation/android-termux.md)
- [iOS and iPadOS](installation/ios-pwa.md)
- [Upgrading Marinara Engine](UPGRADING.md)
- [Getting Started with Marinara Engine](home/welcome.md)
