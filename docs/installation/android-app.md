# Android App Installation Guide

The Marinara Engine Android app runs Marinara on your phone or tablet by itself. It needs no computer and no Termux. It can also open a Marinara that runs on another device, such as your computer.

## Before you start

- You need Android 8 or newer.
- To run Marinara on the phone itself, you also need version 124 or newer of **Android System WebView**, the part of Android that shows web pages inside apps. Google Play updates it. On some phones Chrome does this work, and the app names the one to update.

With an older version, the app can still open a Marinara on another device.

## Install the app

1. On your phone, tap [Download the Android app](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk). The file is `marinara-engine-android-app.apk`. An APK is an Android app install file.
2. Open the downloaded file and let Android install the app.
3. Open **Marinara Engine**.
4. Under **Are you 18 or older?**, tap **Yes**. **No** closes the app.
5. Read the main points of the terms of use and tap **Accept**.

The app asks for your age once. If the terms change later, it may show them once more.

> **Note:** `marinara-engine-android.apk`, without `-app` in the name, is the Termux APK. It is the earlier way to run Marinara on Android, and a separate app. See the [Termux guide](android-termux.md).

## Start Marinara on your phone

1. Tap **Start Marinara Engine**.
2. Wait until the Home screen opens.
3. Add an account for an AI service. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

The next time you open the app, it starts Marinara by itself.

Your chats and characters are saved on the phone. Only the app can open this Marinara. A browser or another device cannot.

If it did not work:

- **There is no Start Marinara Engine button.** Android System WebView or Chrome is too old. Update the app that the screen names in Google Play, then open Marinara Engine again.
- **This is taking longer than usual.** Keep waiting, or tap **Try again**.

For other messages, see [Android app problems](../TROUBLESHOOTING.md#android-app-problems).

## Connect to Marinara on another device

Before you start, make sure that the other device lets your phone in and has a login. See [Remote Access](../REMOTE_ACCESS.md#option-1-login-recommended). Both devices must be on the same network, unless you use [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. On the start screen, tap **Click here to connect to it**. The box **Connect to your Engine** opens.
2. Type the address of the other device, such as `192.168.1.50:7860`.
   Or tap **Scan** and point the phone at the QR code in **Settings → Advanced → Access** on the other device. The app then connects by itself.
3. Tap **Connect**.
4. Sign in when Marinara asks for the login.

A [login proxy](../REMOTE_ACCESS.md#login-proxies-forward-auth) in front of Marinara can show its own sign-in page in the app, but Google's sign-in page refuses to open there.

The app asks for the camera when you tap **Scan**. On Android 17 and newer, Android also asks about **Nearby devices** the first time. Allow it, because the app cannot reach your network without it.

### Switch between your phone and another device

The app opens the Marinara you used last. To switch, go to **Settings → Advanced → Engine in this app**. Tap **Connect to another device** when Marinara runs on your phone, or **Switch Engine** when it runs on another device. You can also touch and hold the app's icon and tap **Change server**.

## What works differently on a phone

Some things do not run when Marinara runs on the phone itself.

| Not on a phone                                                                     | What you can do                                                                                            |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| The built-in model, local speech to text and the built-in voices                   | Use an account for a service.                                                                              |
| Claude, ChatGPT and Grok subscriptions                                             | Use an API key. The subscriptions need a program on a computer.                                            |
| Agents without a phone version, such as Calls, Noodle and Slurp                    | Look in **Agent organizer**. It shows **No phone version yet** on them.                                    |
| Downloading character cards and lorebooks inside Marinara                          | Download the file in your browser, then [import it](../characters/import-export.md#importing-a-character). |
| Making sprites, removing backgrounds and editing pictures                          | Do it on a computer.                                                                                       |
| Importing a whole SillyTavern folder                                               | Import characters, chats, presets and lorebooks one by one.                                                |
| Professor Mari's work on program files                                             | There is no replacement. She still creates and edits characters, personas, lorebooks and presets.          |
| Extensions from other people                                                       | Use a Marinara on a computer. The ones Professor Mari writes for you on the phone do run.                  |
| Multiplayer, GIF search, separate windows and the `.env` file with server settings | Use a Marinara on a computer.                                                                              |

Custom tools that run a script work on the phone, but they are off at first. Turn on **Run custom script tools** in **Settings → Advanced → Custom script tools**.

When the app shows a Marinara on another device, that device does the work. Only separate windows are missing then.

When Marinara runs on the phone itself, you can turn off two background downloads in **Settings → Advanced → Background requests**. **Marinara notices** is the hourly download of [warnings from the maintainers](../CONFIGURATION.md#marinara-notices), for example about a security problem. **Background model list refresh** is the daily download of [your online services' model lists](../CONFIGURATION.md#background-model-list-refresh). After you turn the second one on or off, close the app and open it again.

When Marinara runs on the phone itself, it asks once for each AI service before your chats go there. The question is, for example, **Send your chats to …?** with the name of the service. Tap **Allow** to agree. If you tap **Not now**, nothing is sent there. To change your answer, open **Connections**, tap **⋯** on the account, choose **Edit account** and look under **What this phone sends**. There is no question for a model on your phone or on your home network. Google Translate and DeepL get the same question when you first translate a message with them. You change that answer in **Chat settings**, under **Translation**. Other services that you set up yourself, such as the [Discord mirror](../integrations/discord-mirror.md) or a custom tool's webhook, get no question.

### Change the app's icon

Open **Settings → Appearance → App style** and pick one under **App icon**. The home screen shows it a few seconds after you leave the app. The change closes the app, so it starts anew the next time you open it. See [App icon](../appearance/appearance-settings.md#app-icon).

### Leave the app during a reply

You can use another app or lock the phone while Marinara writes a reply. It finishes in the background. Android can show the notification **Finishing your reply** while it does.

To get a notification when the reply is ready:

1. Open **Settings → General → Notifications**.
2. Under **System notifications**, turn on **Generation completions**. Android asks whether the app may send you notifications.
3. Tap **Allow**.

The notification shows who wrote and "Open Marinara to read it." Tap it to open the app. If you did not allow notifications, you can still allow them for Marinara Engine in Android's settings.

When the app shows a Marinara on another device, you get this notification only for a reply that is ready within a few seconds after you leave the app. For longer replies, use [push notifications](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

Do not swipe the app away from the list of recent apps, and do not tap **Stop** in Android's list of active apps. The unfinished reply would be lost. A reply can also be cut off when the app's battery use is set to **Restricted** in Android's settings.

## Update the app

The app does not look for new versions by itself. To see the version you have, open **Settings → Advanced → App version**.

If you installed the app from Google Play, Google Play updates it. If you installed the file from GitHub:

1. Tap [Download the Android app](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk) again. The link always gives the newest release.
2. Open the downloaded file and let Android install it over the app you have.

Your chats and settings stay.

> **Warning:** Do not remove the app to update it. Android deletes your chats and characters with the app.

If the app shows a Marinara on another device, update Marinara there too. See [Upgrading Marinara Engine](../UPGRADING.md).

## Switch to a pre-release channel

A release channel is the version of Marinara the app runs. **Latest Stable** comes with the app. The other channels, such as **Staging/UAT**, are versions still in testing: they get new features first, and they can have bugs.

Release channels are only in the app from GitHub. A copy from Google Play gets its versions from Google Play and has no **Release Channel**.

1. Open **Settings → Advanced → App Version** and find **Release Channel**.
2. Pick a channel. The line below it says what that channel is.
3. Tap **Switch channel**. The app downloads the channel and shows how far it is.
4. Tap **Restart now**. Marinara starts again on the new channel.

The download needs an internet connection and some free storage. The app checks each download before it uses it. If a channel stops twice while it starts, the app goes back to **Latest Stable** and says why under **Release Channel**. When your data is already in a format that **Latest Stable** cannot open, the app stays on the channel instead.

When a channel saves your data in a newer storage format than your data has, the app copies your data to a backup in its private storage first. The **Latest Stable** in your app may not open data in the newer format. To keep a copy you can restore anywhere, [download a backup](#keep-a-copy-of-your-data) before you switch.

### Update a pre-release channel

When the channel has a newer version, Marinara asks when it starts. Tap **Download update**, then **Restart now** once it is ready. With **Later**, Marinara asks again the next time.

Some channel versions need a newer version of the app itself. **Release Channel** then says to update the app first: see [Update the app](#update-the-app).

### Go back to Latest Stable

Pick **Latest Stable** under **Release Channel**, tap **Switch channel**, then **Restart now**. If your data is in a storage format newer than the app's own **Latest Stable** can open, the app refuses to switch back. Stay on the channel until an update of the app brings a **Latest Stable** that opens it, or restore a backup from before the switch.

## Keep a copy of your data

Your data is in the app's private storage, which no other app can read. Android deletes it when you remove the app or use **Clear storage**. Automatic backups are in the same storage, so they are deleted with it.

1. Open **Settings → Data → Backup & restore**.
2. Tap **Download backup**. The app saves a ZIP file in Downloads.
3. Copy the file to another device.

> **Warning:** A backup holds your saved API keys and the file that unlocks them. Never share it.

### Move to a new phone

From Android 12 on, Android's own transfer from phone to phone also moves your data, up to 2 GB. Above that it moves nothing and does not tell you. Google's cloud backup never holds your data. Make a backup first, and keep the old phone until you see your chats on the new one.

The address of a Marinara on another device and its login are not transferred. Connect again on the new phone.

## Move your data over from Termux

You move your data from Termux into the app with a backup file. Both apps can be on the phone at the same time, so nothing is lost if you have to start again.

Before you start, [install the app](#install-the-app). Free some space: the import needs about twice the size of the backup file, besides the file itself.

1. Start Marinara in Termux and open `http://127.0.0.1:7860` in Chrome on the same phone. If you changed `PORT` or `HOST` or set a certificate (`SSL_CERT`), open the address that Termux prints after `Local browser URL` instead. If that line is missing, open the one after `Starting Marinara Engine on`.
   If you use the Termux APK, tap **Open in browser** on its launcher, then **Retry connection**. Do not use the APK's own window, because it cannot save the backup.
2. Wait until Marinara has finished its replies and pictures. Then open **Settings → Data → Backup & restore** and tap **Download backup**. Chrome saves a file named `marinara-backup-` and the date in Downloads.
3. Open the Android app and tap **Start Marinara Engine**. Go to **Settings → Data → Backup & restore**, tap **Import profile (JSON/ZIP)** and choose the file. The app lists what it found. Tap **Import** and wait for **Profile import complete with warnings**. The warnings list what was imported but is switched off.
4. Enter your API keys again, switch on what you want to use and install your agents again.
5. Before you remove Termux, check that everything was imported, because removing Termux deletes its data. Look at your chats and pictures. Then open the backup file in a files app and read `RESTORE.txt` in it. If Marinara could not read a file or a folder, the note ends with a warning that names it, and that part was not imported. When nothing is missing, delete the backup file from Downloads or move it somewhere safe. It holds every chat and your saved API keys.

If it did not work:

- **The app says that an asset file is missing from the ZIP.** Tap **Cancel** and make a new backup. If the app names the same file again, Marinara in Termux cannot read that file. Import anyway. Everything else is imported.
- **`Import failed: ENOSPC: no space left on device`.** The phone is full. Your data in the app is as before. Free some space, then import again.
- **The JSON file is too large.** You chose a file from **Export profile**. Use **Download backup** instead.

### What is imported

- Characters, personas and groups.
- Every chat with its messages, swipes and branches, and its summaries and memories.
- Lorebooks, presets, settings profiles, regex scripts, agents and games.
- Galleries, backgrounds, sprites, avatars, fonts, emojis, stickers, sounds and knowledge sources.
- Your settings, apart from the few that belong to one install, such as push notifications and the address of your speech server. See [the list](../data/backup-and-restore.md#enter-your-keys-again).

### What is imported switched off

A file can come from somebody else, so every import switches these off. Check them, then turn on the ones you want.

- Your accounts in **Connections**. Each account stays off until you open, check and save it, and none is the default.
- Custom tools that run a script or call a webhook. A tool that runs a script also needs **Run custom script tools** in **Settings → Advanced → Custom script tools**. See [Script](../extending/custom-tools.md#script).
- Professor Mari's instructions.
- Extensions. You cannot turn these on while Marinara runs on the phone, even if Professor Mari wrote them for you. Marinara treats every imported extension as one from somebody else.
- The theme you used.

### What is not imported

- API keys, the values of an account's own headers, webhook addresses and agents' keys.
- The link between a branch and the chat it came from. The branches are there, with their names.
- Installed agents. Most of their data is imported, and you see it again when you install the agent. Slurp's data does not.
- Models you downloaded, older backups and logs.

## Report a problem

The app has a form for bugs. You do not need a GitHub or Discord account to use it.

1. Open **Settings** and tap **Report a problem** at the bottom. On Home, it is also in the bookmarks, next to **FAQ**.
2. Choose the kind of problem and write what happened. Do not include passwords, keys or personal details. You cannot send pictures, so describe what they show.
3. For **Offensive AI reply**, you can also paste the reply. The app fills in the AI service and the model of the open chat.
4. Tap **Check before sending**. The app shows everything the report contains. To change or remove something, tap **Go back**.
5. Tap **Send**.

If it did not work, the app tells you why and keeps what you wrote. Tap **Try again**.

The report goes to Marinara's team on Discord and is deleted after 90 days. Nobody can answer it, because it has no contact details. If you want an answer, write to marinara_spaghetti@proton.me.

As with any website you open, the request also shows your internet address. When the app shows a Marinara on another device, it also shows the address of that Marinara.

## Related guides

- [Marinara Engine Installation](../INSTALLATION.md)
- [Upgrading Marinara Engine](../UPGRADING.md)
- [Backing Up and Restoring Marinara](../data/backup-and-restore.md)
- [Remote Access: Login and IP Allowlist](../REMOTE_ACCESS.md)
