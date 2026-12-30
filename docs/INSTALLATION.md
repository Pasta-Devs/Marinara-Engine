# Marinara Engine Installation

Marinara runs on your own device. Pick the guide for your device below.

## Choose your platform

| Your device             | Guide                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------------- |
| Windows, macOS or Linux | [Desktop app](installation/desktop-app.md)                                              |
| Android phone or tablet | [Android app](installation/android-app.md)                                              |
| Docker or Podman        | [Container installation](installation/containers.md)                                    |
| iPhone or iPad          | [iPhone and iPad app](installation/iphone-app.md), or [Safari](installation/ios-pwa.md) |

## Which one should I pick?

- **Windows, macOS or Linux:** use the desktop app. You download one file, and Marinara opens in its own window. If you already use Marinara on the computer, the app offers to copy your data.
- **Android:** use the Android app. It runs Marinara on the phone by itself. It can also open a Marinara on another device.
- **A home server or another computer without a screen:** use Docker or Podman. The container needs no Node.js and builds nothing, but you install Docker first.
- **iPhone or iPad:** the app runs Marinara on the iPhone or iPad by itself. It can also open a Marinara on another device. The app is in testing and will come to the App Store once Apple has approved it. Until then, run Marinara on a computer or a home server and [open it in Safari](installation/ios-pwa.md).
- **You want to edit the code:** run from source. This means you download the code and build the app on your computer. See [Windows without the launcher](installation/windows.md#manual-setup-without-the-launcher) or [macOS and Linux without the launcher](installation/macos-linux.md#manual-setup-without-the-launcher).

### Earlier ways to install

For a new install, use one of the apps above. These ways will be removed in a later release; see [Move an existing install into an app](UPGRADING.md#move-an-existing-install-into-an-app). Running Marinara headless (without a window), for example on a server, stays supported with Docker or Podman.

| Earlier way                      | Guide                                                              |
| -------------------------------- | ------------------------------------------------------------------ |
| Windows installer or `start.bat` | [Windows installation](installation/windows.md)                    |
| `start.sh` on macOS or Linux     | [macOS and Linux installation](installation/macos-linux.md)        |
| Termux on Android                | [Android installation with Termux](installation/android-termux.md) |

## What you need

- An AI service to write the replies, added after you install. Marinara is free, but most AI services charge for what you use. AI Horde and OpenRouter's free models are free ways to start. See [Connecting to an AI Provider](connections/connecting-to-a-provider.md).
- For the desktop app: nothing else.
- For the Android app: Android 8 or newer. To run Marinara on the phone itself, it also needs a recent **Android System WebView**. See [Before you start](installation/android-app.md#before-you-start).
- For the iPhone and iPad app: iOS 16 or iPadOS 16 or newer. To run Marinara on the device itself, it needs version 17.4 or newer.
- To run from source: **Node.js** 24, 25 or 26, and **Git**. Node.js runs the app. Git downloads the code and updates it. The platform guides link to both downloads.
- For Docker or Podman: no Node.js. The recommended Compose setup uses Git once, to download the project files.

## Open Marinara

The desktop app and the phone apps show Marinara in their own window. With any other install, open this address in a browser on the same device while Marinara runs. Do not use it from another device.

```text
http://127.0.0.1:7860
```

`127.0.0.1` means this device. `7860` is the default port, the number the app listens on.

## Open Marinara on your phone (same Wi-Fi)

The [Android app](installation/android-app.md) and the [iPhone and iPad app](installation/iphone-app.md) run Marinara without another device. To open a Marinara that runs on a computer or home server from your phone, see [Access from a phone or tablet](REMOTE_ACCESS.md#access-from-a-phone-or-tablet). To open it in Safari on an iPhone or iPad, see [iOS and iPadOS](installation/ios-pwa.md).

## After you install

Read [Getting Started with Marinara Engine](home/welcome.md) to add a connection, make or import a character and start a chat. To update later, see [Upgrading Marinara Engine](UPGRADING.md). To try a pre-release version such as **Staging/UAT** or **ui/kolacheee**, see [Release channels](installation/release-channels.md).

## Related guides

- [Upgrading Marinara Engine](UPGRADING.md)
- [Remote Access: Login and IP Allowlist](REMOTE_ACCESS.md)
- [Server Configuration Reference](CONFIGURATION.md)
- [Getting Started with Marinara Engine](home/welcome.md)
