# Release channels

A release channel is the version of Marinara you run. Most people stay on **Latest stable**. Switch to another channel to try new features before they are released, then switch back whenever you like.

| Channel | Branch | What it is |
| --- | --- | --- |
| **Latest stable** | `main` | The newest release. This is the normal choice. |
| **Staging/UAT** | `staging` | The next release while it is tested. It gets new features first and can have bugs. |
| **ui/kolacheee** | `ui/kolacheee` | kolacheee's version with a different layout and design. It gets the **Staging/UAT** changes every day, plus changes of its own. |

A branch is one line of work in the Marinara code on GitHub. The list of channels can change without an app update.

> **Warning:** A pre-release channel can save your data in a newer storage format, which **Latest stable** cannot open. Make a backup with **Download backup** before you switch. See [Downgrading to an older version](../UPGRADING.md#downgrading-to-an-older-version).

## Which way works on your device

| Your install | How you switch |
| --- | --- |
| Desktop app on Windows, macOS or Linux | In the app's **Settings**. See [Desktop app](#desktop-app). |
| Android app from GitHub | In the app's **Settings**. See [Android app](#android-app). |
| Android app from Google Play | Not possible. Google Play installs have no **Release channel**. Use the app from GitHub to try a channel. |
| iPhone or iPad app | With a TestFlight link for each channel. See [iPhone and iPad app](#iphone-and-ipad-app). |
| `start.bat`, `start.sh` or Termux | In **Settings** or with two commands. See [Launcher and source installs](#launcher-and-source-installs). |
| Docker or Podman | **Latest stable** and **Staging/UAT** only. See [Docker or Podman](#docker-or-podman). |

## Desktop app

The desktop app comes with **Latest stable**. You switch it in the app. For a new install, install the app first, see [Desktop app](desktop-app.md), then switch.

### Switch to ui/kolacheee or Staging/UAT

1. Open **Settings → Advanced → Server & updates** and find **Release channel**.
2. Pick **ui/kolacheee** or **Staging/UAT**. The line below it says what that channel is.
3. Click **Switch channel**, then **Accept** in the app's question.
4. Click **Restart now**, or **Later** to switch the next time you start the app.

The first start on a channel takes ten minutes or more, because the app downloads the branch from GitHub and builds it. The menu of the tray icon then shows **Channel:** followed by the channel's name.

### Go back to Latest stable

Pick **Latest stable** under **Release channel**, click **Switch channel**, then restart the app. To move between **ui/kolacheee** and **Staging/UAT**, pick the other one the same way.

For updates, backups and what happens when a build fails, see [Switch to a pre-release channel](desktop-app.md#switch-to-a-pre-release-channel).

## Android app

Release channels are only in the Android app from GitHub. A copy from Google Play gets its versions from Google Play. To install the app from GitHub, see [Android app](android-app.md).

### Switch to ui/kolacheee or Staging/UAT

1. Open **Settings → Advanced → App version** and find **Release channel**.
2. Pick **ui/kolacheee** or **Staging/UAT**.
3. Tap **Switch channel**. The app downloads the channel and shows how far it is.
4. Tap **Restart now**. Marinara starts again on the new channel.

The download needs an internet connection and some free storage.

### Go back to Latest stable

Pick **Latest stable** under **Release channel**, tap **Switch channel**, then **Restart now**.

For updates and what happens when a channel does not start, see [Switch to a pre-release channel](android-app.md#switch-to-a-pre-release-channel).

## iPhone and iPad app

An iPhone app cannot download a new version of itself. Each pre-release channel comes as its own TestFlight build instead. TestFlight is Apple's app for testing apps before they are in the App Store.

### Switch to ui/kolacheee or Staging/UAT

1. Install **TestFlight** from the App Store.
2. On your iPhone or iPad, open the link of the channel you want: [ui/kolacheee on TestFlight](https://testflight.apple.com/join/dQFpkG5g) or [Staging/UAT on TestFlight](https://testflight.apple.com/join/j5NWcw7e).
3. Tap **Accept**, then **Install** in TestFlight. The TestFlight build replaces the app you have, and your data stays.

Join one channel only. With two, TestFlight installs whichever build is newest. To move from one channel to the other, open the channel you leave in TestFlight, tap **Stop Testing**, then open the link of the other one.

To see which channel you run, open **Settings → Advanced → App version** and find **Release channel**.

### Go back to Latest stable

Install Marinara Engine from the App Store once Apple has approved it. Until then, the TestFlight channels are the only way to run the app. See [Try a pre-release version](iphone-app.md#try-a-pre-release-version).

## Launcher and source installs

This is for Marinara installed with `start.bat`, `start.sh` or Termux, or set up by hand from the code. These installs are a Git copy of one branch. Each time the launcher starts, it updates from the branch you are on, as long as that branch is a listed channel.

### Switch in Settings

1. Open Marinara at `http://127.0.0.1:7860` on the computer that runs it.
2. Open **Settings → Advanced → Server & updates** and find **Release channel**.
3. Pick **ui/kolacheee**, **Staging/UAT** or **Latest stable**.
4. Click **Switch to** followed by the channel's name. The button shows **Switching…** while it runs.
5. Wait for "Update applied successfully. Please relaunch the app to use the new version." Marinara then stops. Start it again with your launcher.

Version 2.5.4 and older list only **Latest stable** and **Staging/UAT**. On those, switch to **Staging/UAT** first. **ui/kolacheee** then shows up in the list, and you can switch again.

The button works from the computer that runs Marinara. Another device needs the settings in [Apply update](../UPGRADING.md#apply-update).

### Switch with commands

Stop Marinara, then open a terminal in the Marinara folder: Command Prompt on Windows, Termux on Android. The commands are the same on every system.

For **ui/kolacheee**:

```bash
git fetch origin +refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee
git checkout -B ui/kolacheee origin/ui/kolacheee
```

For **Staging/UAT**:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

Back to **Latest stable**:

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
git checkout -B main origin/main
```

Then start Marinara with your launcher as usual (`start.bat`, `./start.sh` or `./start-termux.sh`). It installs and builds the new branch, then keeps following it at each start.

If `git checkout` says that your local changes would be overwritten, you changed files in the Marinara folder. Save a copy of them, run `git stash`, then run the commands again.

### Install ui/kolacheee from the start

To set up a new copy on **ui/kolacheee**, add the branch when you download the code:

```bash
git clone --branch ui/kolacheee https://github.com/Pasta-Devs/Marinara-Engine.git
```

Then follow the rest of [Windows installation](windows.md#install-from-source) or [macOS and Linux installation](macos-linux.md).

## Docker or Podman

Container images exist only for **Latest stable** and **Staging/UAT**, so containers cannot run **ui/kolacheee**. To switch between those two, change the image tag, see [Container installation](containers.md). Give **Staging/UAT** its own volume so it cannot change your stable data.

To try **ui/kolacheee** on a server, use a [launcher or source install](#launcher-and-source-installs) instead.
