# Desktop App Installation Guide

The Marinara Engine desktop app runs Marinara on your computer, in its own window. It works on Windows, macOS and Linux, and it is the first choice for a new install on them. You do not need a browser, Node.js or Git.

## Download the app

1. Open the [latest release](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest).
2. Download the file for your computer. In the table, `<version>` stands for the version number.

| Your computer                                                                               | File                                           |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Windows, 64-bit Intel or AMD processor                                                      | `Marinara-Engine-<version>-windows-x64.exe`    |
| Mac with Apple Silicon                                                                      | `Marinara-Engine-<version>-macos-arm64.dmg`    |
| Mac with an Intel processor                                                                 | `Marinara-Engine-<version>-macos-x64.dmg`      |
| Ubuntu, Debian and other Linux systems that use `.deb` files, 64-bit Intel or AMD processor | `Marinara-Engine-<version>-linux-x64.deb`      |
| Other Linux systems, 64-bit Intel or AMD processor                                          | `Marinara-Engine-<version>-linux-x64.AppImage` |

`Marinara-Engine-Installer-<version>.exe` is a different file. It is the earlier [Windows installer](windows.md).

If the release has no file for your computer, install Marinara with the [Windows guide](windows.md), the [macOS and Linux guide](macos-linux.md) or a [container](containers.md). Apart from the Mac, there is no file for ARM processors.

## Install the app

### Windows

1. Open the downloaded `.exe` file. It installs the app for your Windows account. It asks no questions and needs no administrator rights.
2. Open **Marinara Engine** from the Start menu or the desktop shortcut.

The desktop shortcut has the same name as the one from the earlier [Windows installer](windows.md). After you install the app, the **Marinara Engine** shortcut on the desktop opens the app, and the earlier install still starts with `start.bat` in its own folder. If you uninstall the earlier install, that desktop shortcut goes too. The app's Start menu entry stays, and you can make a new shortcut from it.

### macOS

1. Open the downloaded `.dmg` file. A window shows the app and the Applications folder.
2. Drag the app onto the Applications folder.
3. Open **Marinara Engine** from the Applications folder.

### Linux with the .deb file

1. Open a terminal, a window where you type commands, in the folder with the downloaded file.
2. Install the file.

   ```bash
   sudo apt-get install ./Marinara-Engine-*-linux-x64.deb
   ```

3. Open **Marinara Engine** from the applications menu, or run `marinara-engine`.

### Linux with the AppImage

An AppImage is one file that holds the whole app. Nothing is installed.

1. Move the file to a folder where it can stay. The app updates itself only in a folder it can write to, and the file keeps its name.
2. Open a terminal in that folder.
3. Make the file executable, then start it.

   ```bash
   chmod +x Marinara-Engine-*-linux-x64.AppImage
   ./Marinara-Engine-*-linux-x64.AppImage
   ```

> **Warning:** On Ubuntu 24.04, use the `.deb` file. The AppImage starts there without the sandbox, the protection that keeps the pages in the app's window apart from the rest of your computer.

## Start the app for the first time

The first time, the app asks one question: **Do you already use Marinara Engine on this computer?**

- **Start fresh** opens a new, empty Marinara.
- **Bring my data** copies your characters, chats, connections and settings from an install you already have. See the steps below.

The app asks only while it has no data of its own. To bring data in later, or from another computer, use **Download backup** there and **Import profile** here. See [Backing Up and Restoring Marinara](../data/backup-and-restore.md).

### Bring your data from an earlier install

The app copies your data. It never changes, moves or deletes anything in the earlier install.

Before you start, close the earlier Marinara. A copy made while it is saving could be corrupted.

1. Click **Bring my data**.
2. Choose the folder you installed Marinara in, the one with `start.bat` or `start.sh`. You can also choose its data folder. On Windows, the folder window starts at the Windows installer's folder when there is one.
3. Check the folder and the size, then click **Copy**. A progress window opens, and **Cancel** stops the copy.
4. Wait until the message **Your data is in the app** appears.
5. Look at your chats and characters. When everything is there, you can delete the earlier install.

Good to know:

- The disk with the app's data needs room for the copy, plus a tenth of its size or 512 MiB, whichever is more.
- Saved API keys keep working when the earlier install has its encryption key. If the app says that it found no key, enter your API keys again.
- The settings in the earlier install's `.env` file are copied too, so Marinara uses the same port as before. Only one of the two can run at a time.
- If the message **Your data is in the app** names settings that still use files in the earlier install, keep those files.

If it did not work, the message says what to do, such as closing the earlier Marinara or making room. A copy that was cancelled or failed leaves nothing behind, and the app asks its question again.

## Close the window or quit

- **On Windows and macOS**, Marinara keeps running after you close the window. The app tells you so the first time.
- **On Linux**, closing the window quits the app, because some Linux desktops show no tray icon.

To change this, use **Keep running when the window is closed** in the menu of the tray icon. To stop Marinara, choose **Quit Marinara Engine** in the same menu.

## Use the tray icon

While the app runs, its icon is in the notification area of the Windows taskbar, in the macOS menu bar or in the system tray on Linux. Windows can hide it under the arrow.

- **Windows:** click the icon to open the window. Right-click it for the menu.
- **macOS:** click the icon for the menu. The Dock icon opens the window.
- **Linux:** a click opens the menu or the window. It depends on your desktop.

| Menu entry                                         | What it does                                                                                              |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Open Marinara Engine**                           | Shows the window.                                                                                         |
| **Open in browser**                                | Opens Marinara in your browser.                                                                           |
| **Update to Marinara Engine** and a version number | Installs the new version. Shows only when there is one.                                                   |
| **Check for updates now**                          | Looks for a new version at once.                                                                          |
| **Check for updates automatically**                | Turns the automatic check on or off.                                                                      |
| **Keep running when the window is closed**         | Keeps Marinara running in the background. On by default on Windows and macOS.                             |
| **Hardware acceleration**                          | Draws the window with the graphics card. On by default. A change needs a restart, and the app offers one. |
| **Move data folder…**                              | Moves your data to another folder or drive.                                                               |
| **Quit Marinara Engine**                           | Stops Marinara.                                                                                           |

If you run a model on this computer, turn **Hardware acceleration** off so the model can use the graphics card's memory. Your processor then draws the window, so the app also turns on [**Reduce motion and effects**](../appearance/appearance-settings.md#other-app-style-controls). Other devices that open this Marinara share that setting.

To keep the effects, turn **Reduce motion and effects** off in **Settings → Appearance → App style**. The app turns it on again only when you next turn **Hardware acceleration** off. When you turn **Hardware acceleration** back on, the effects come back too, unless you changed the setting yourself.

If your Linux desktop shows no icon, start the app again to bring the window back. To quit, press <kbd>Ctrl</kbd>+<kbd>Q</kbd>.

To give the app a different icon, use [**App icon**](../appearance/appearance-settings.md#app-icon) in **Settings → Appearance → App style**. The icon in the macOS menu bar stays the same.

The menu and the app's own messages use the language you choose in **Settings → General → App behavior → Language**.

## Update the app

The app looks for a new version when it starts. If you leave it running, **Check for updates now** in the menu of the tray icon looks at once. The app downloads nothing until you agree, and an update does not touch your data folder.

1. When the app says that a new version is available, click **Install and restart**. With **Later**, the new version stays in the menu of the tray icon.
2. Wait while the app downloads it. Marinara keeps running. Then it stops, which interrupts any reply it is writing, and starts again on the new version.

To stop the automatic checks, turn off **Check for updates automatically** in the menu of the tray icon. The app then looks only when you choose **Check for updates now**.

The `.deb` install cannot replace itself, and neither can an AppImage in a folder it cannot write to. The app then offers **Open the download page**. Download the new version, quit Marinara and install it over the one you have.

## Switch to a pre-release channel

The app comes with **Latest stable**, the newest release. You can switch it to a pre-release branch, such as **Staging/UAT**, to try new features before they are released. Pre-release builds may be unfinished.

1. Open **Settings → Advanced → Server & updates** and find **Release channel**.
2. Pick a channel. The line below it says what that channel is.
3. Click **Switch channel**, then **Accept** in the app's question.
4. Click **Restart now**, or **Later** to switch the next time you start the app.

The first start on a new channel takes ten minutes or more. The app downloads the branch from GitHub, checks every file, then installs and builds it in a window that shows the progress. After that, Marinara starts on that channel, and the menu of the tray icon shows **Channel:** followed by its name.

When a channel saves your data in a newer storage format than your data has, the app first copies your data into the `storage-backups` folder inside your data folder and tells you where. Older versions cannot open data in a newer format, so keep that copy until you are sure you want to stay.

### Update a pre-release channel

Each time the app starts, it checks whether the channel's branch has a newer version and asks before it updates. It checks the channel only once the app itself is up to date. Click **Update** to build the new version while Marinara keeps running. Marinara restarts once it is built. With **Later**, the app asks again for the next newer version, or when you choose **Check for updates now** in the menu of the tray icon.

### Go back to Latest stable

Pick **Latest stable** under **Release channel**, click **Switch channel**, then restart the app. The app deletes the channel's files at the next start.

If the channel already saved your data in a newer storage format, the app refuses to switch back, because Latest stable cannot open that data. Stay on the channel until Latest stable has caught up, or restore the copy in `storage-backups`.

If a channel's build fails or does not start, Marinara runs Latest stable for that start, tells you why, and tries again the next time it starts. The channel and [source mode](#let-professor-mari-change-marinaras-own-code) cannot be on at the same time: switching to a channel turns source mode off.

## Find your data and settings

Your characters, chats and files are in one folder, the data folder.

| System  | Data folder, unless you moved it                     |
| ------- | ---------------------------------------------------- |
| Windows | `%APPDATA%\Marinara Engine\data`                     |
| macOS   | `~/Library/Application Support/Marinara Engine/data` |
| Linux   | `~/.config/Marinara Engine/data`                     |

Two more things are in it:

- `.env`, the text file with the server settings. See the [Server Configuration Reference](../CONFIGURATION.md).
- `logs/server.log`, the log that error messages point to.

If you moved the folder and forgot where, open `desktop-settings.json`. It stays in the `Marinara Engine` folder of your system, for example `%APPDATA%\Marinara Engine` on Windows. The `dataDir` line names the place.

For what the other folders hold, see [Where Marinara Stores Your Data](../data/where-data-is-stored.md).

### Move the data folder

You can move your data, for example to a second drive.

1. Choose **Move data folder…** in the menu of the tray icon.
2. Choose an empty folder, or a drive or a folder with other files in it. For those, the app offers to make a new folder named `Marinara Engine Data` there. Click **Make the folder**.
3. Check both folders, then click **Move**. Marinara stops, which interrupts any reply it is writing. The app copies your data, checks the copy and starts again on the new folder.
4. The app asks **Do you want to remove the old folder?** Click **Keep old folder** to keep it. You can delete it yourself later.

> **Warning:** **Remove old folder** deletes that folder and everything in it.

If the move fails or you cancel it, the app keeps using the old folder.

If `FILE_STORAGE_DIR` in your `.env` keeps chats, characters and settings in a folder outside the data folder, that folder stays where it is. The app says so before the move.

On Windows, a new folder on a second drive takes the permissions of the place it is in. Other accounts on the computer may be able to read it.

## Let other devices connect

The desktop app answers only its own computer, unless the `HOST` line in its `.env` file says otherwise. The launchers of earlier installs let your network connect without that line. So you may need these steps even if your phone could connect before. If you brought your data and its `.env` had a `HOST` line, the app uses it.

1. Open the `.env` file in the data folder with a text editor.
2. Add this line, or change the `HOST` line that is there. Then save the file.

   ```env
   HOST=0.0.0.0
   ```

3. In Marinara, click **Restart server** in **Settings → Advanced → Server & updates**.
4. Set a login. See [Remote Access](../REMOTE_ACCESS.md#option-1-login-recommended).

**Settings → Advanced → Access** then shows the address for your phone and a QR code of it. For the rest of the steps, see [Access from a phone or tablet](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet).

## Let Professor Mari change Marinara's own code

Source mode is for people who want [Professor Mari](../home/professor-mari.md) to change how Marinara itself works. The app then runs Marinara from a copy of its source, the files that the program is built from, and she can edit that copy. You need it for nothing else. It is off until you turn it on.

Before you start, check that the disk that holds `desktop-settings.json` has 4 GB free (see [Find your data and settings](#find-your-data-and-settings)). About 2.5 GB of that stays in use.

### Turn on source mode

1. In the app's own window, open **Settings → Advanced → Source mode**. The section does not show in a browser.
2. Turn on **Run Marinara Engine from its source**. The app asks **Turn on source mode?** and says what it downloads.
3. Click **Accept**. The app downloads nothing before that, and **Decline** changes nothing.
4. Wait. The app downloads the source from GitHub and its libraries from the npm registry, a public store for program libraries, about 650 MB in all. Then it builds the copy. This can take ten minutes or more. Marinara keeps running meanwhile, and **Cancel** in the progress window stops it.
5. When it is done, Marinara restarts, which interrupts any reply it is writing. The section then says **On. Marinara Engine runs from the copy of its source.**

Your characters, chats and settings stay the same. Both versions use the same data folder.

If it did not work, the app says why, and Marinara keeps running its built-in version. Turn the switch on again to continue where it stopped.

### Turn it on through Professor Mari

Ask Professor Mari for a change to Marinara's own code, such as another color for a button. The app shows the same question on the computer it runs on, with her reason above it. Click **Accept** or **Decline**.

She does not continue on her own after the restart. Write to her again when Marinara is back. After **Decline**, her requests show no new question for ten minutes. The switch in **Settings** works at once.

### Build the copy after a change

A change in the copy takes effect after the app has built it again. Professor Mari starts the build herself when she has changed something. After a change of your own, click **Build again** in **Settings → Advanced → Source mode**.

**Settings → Advanced → Source mode** shows where the copy is. It is in the `source` folder, next to `desktop-settings.json` (see [Find your data and settings](#find-your-data-and-settings)). It is not part of your data folder, so a backup does not include it.

### If a build fails

The app says what failed and runs its built-in version. Source mode stays on, and nothing in the copy is deleted. The same happens when a changed copy stops right after it starts.

- Ask Professor Mari to repair the change. She can read what failed and still reaches the copy.
- Or undo the change in the copy, then click **Build again**.

The app refuses a change that would save your data in a way that its built-in version cannot read. Marinara then keeps running as before.

### When the app updates

The app updates as always, and the changes in your copy are applied to the new version. If source mode is on, this happens after the update:

1. Marinara starts with its built-in version, so you can keep using it right away.
2. The app downloads the source of the new version and applies your changes to it. A progress window shows how far it is. **Cancel** stops it for now.
3. When the new copy is built, Marinara restarts, which interrupts any reply it is writing. It then runs from the new copy, and the app deletes the old one.

This downloads about 150 MB and the libraries that are new in this version. It needs 2 GB of free space. If you are offline or click **Cancel**, the app keeps your old copy and tries again at its next start.

If source mode is off, the app downloads nothing after an update. Your changes are applied when you turn source mode on again.

### If a change conflicts with the new version

A new version can have other text in the same lines that you or Professor Mari changed. The app then names these files, up to ten of them, and applies none of your changes. `logs/server.log` in the data folder names all of them. Marinara runs its built-in version, source mode is off, and your old copy stays as it was.

1. Click **Accept** in that message to continue without the changes to these files. All other changes are applied. To do it later, turn on source mode again. The app names the same files before you accept.
2. When Marinara runs from the new copy, ask Professor Mari to make the missing changes again. She finds them in the `left-out-changes` folder of the new copy, next to the files as they were before the change. **Settings → Advanced → Source mode** shows where that folder is.
3. Delete the `left-out-changes` folder when you no longer need it.

The app also keeps the old copy with all its changes, in the `source` folder next to `desktop-settings.json`. The folder has the old version number in its name. You can delete it, together with the folder of the same name that ends in `.tools`.

A change can also apply without a conflict but not work with the new version, so that the new copy does not build or start at first. The app then keeps the old copy too. See [If a build fails](#if-a-build-fails).

### Turn off source mode

1. Turn off **Run Marinara Engine from its source** in **Settings → Advanced → Source mode**.
2. Click **Accept**. Marinara restarts and runs its built-in version.

The copy stays on the disk with its changes, and the app uses it again when you turn source mode on. To free the space, turn source mode off, then delete the `source` folder.

## What differs from running from source

- **Professor Mari** cannot read or change program files, run shell commands or install libraries. The app has no program files for her to change until you turn on [source mode](#let-professor-mari-change-marinaras-own-code). She still creates and edits characters, personas, lorebooks and presets.
- **Claude (Subscription)** has a **Sign in** button while Claude Code, the program behind it, is not signed in. The button shows only in the app's own window, not in a browser.
- **Claude Code** is not part of the app. Marinara uses the one on your computer when it is new enough. Otherwise it downloads its own copy the first time you test or use the account. See [When Marinara downloads Claude Code](../connections/subscription-clis.md#when-marinara-downloads-claude-code).
- **On a Mac with an Intel processor**, the small local models for memory recall, speech to text, voices and the avatar mood reader do not run. For the first three, you can use an account for a service instead.
- **Speech-to-text**, the microphone button in chat inputs, does not work in the app's window. Choose **Open in browser** in the menu of the tray icon and dictate there, in a browser that supports it, such as Chrome or Safari. On a Mac, the app cannot use the microphone at all.
- **Spell-check** on Windows and Linux follows your system's language and works without an internet connection in English, French, German, Hindi, Korean, Polish, Portuguese, Russian and Spanish. For any other language, there is no spell-check on Linux, and Windows uses its own if it has that language installed. macOS uses its own spell-checker.
- **Right-click** an underlined word to pick a suggestion or choose **Add to dictionary**. On macOS and Windows, **Add to dictionary** also puts the word in the system's dictionary, which other programs use. In any text field, a right-click offers **Cut**, **Copy** and **Paste**.
- **Updates** come from the app itself. **Settings** has **Release channel** but no **Apply update**. See [Switch to a pre-release channel](#switch-to-a-pre-release-channel).

## Uninstall the app

- **Windows:** uninstall **Marinara Engine** in **Installed apps**.
- **macOS:** quit the app, then delete it from the Applications folder.
- **Linux, `.deb` file:** run `sudo apt-get remove marinara-engine-desktop`.
- **Linux, AppImage:** quit the app, then delete the file.

Your data stays on the computer, so a later install finds it again. To delete it too, delete the `Marinara Engine` folder that holds the data folder (see [Find your data and settings](#find-your-data-and-settings)). If you moved the data folder, delete that one as well. Before you do, look for `FILE_STORAGE_DIR` in the `.env` file in the data folder, and in your computer's environment variables if you ever set it there. The one in the environment [takes priority](../CONFIGURATION.md#edit-the-env-file). If it names a folder elsewhere, your characters and chats are in that folder, so delete it too.

> **Warning:** Deleting these folders deletes your characters and chats. [Download a backup](../data/backup-and-restore.md#download-backup) first.

On a Mac, the folder `~/Library/Caches/marinara-engine-desktop-updater` stays too. It holds the last downloaded update, and you can delete it.

## If something goes wrong

See [Desktop app problems](../TROUBLESHOOTING.md#desktop-app-problems).

## Related guides

- [Marinara Engine Installation](../INSTALLATION.md)
- [Upgrading Marinara Engine](../UPGRADING.md)
- [Remote Access: Login and IP Allowlist](../REMOTE_ACCESS.md)
- [Where Marinara Stores Your Data](../data/where-data-is-stored.md)
