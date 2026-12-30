# iPhone and iPad App Installation Guide

The Marinara Engine app for iPhone and iPad runs Marinara on the device by itself. It needs no computer. It can also open a Marinara that runs on another device, such as your computer.

The app is in testing and will come to the App Store once Apple has approved it. For the ways to use Marinara until then, see [Marinara Engine Installation](../INSTALLATION.md).

Where this guide says iPhone, it means the iPad too. The app itself says "phone" on both.

## Before you start

- To install the app, you need iOS 16 or iPadOS 16 or newer.
- To run Marinara on the iPhone itself, you need iOS 17.4 or iPadOS 17.4 or newer.

With an older version, the app can still open a Marinara on another device.

## Open the app for the first time

1. Open **Marinara Engine**.
2. Under **Are you 18 or older?**, tap **Yes**. If you tap **No**, the app goes no further. It asks again the next time you open it.
3. Read the main points of the terms of use and tap **Accept**.

The app asks for your age once. If the terms change later, it may show them once more.

In some places, iOS asks you to share your age range with the app instead. The app remembers only that you are an adult, not the range. If you do not share it, the app asks its own question.

## Start Marinara on your iPhone

1. Tap **Start Marinara Engine**.
2. Wait until the Home screen opens.
3. Add an account for an AI service. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

The next time you open the app, it starts Marinara by itself.

Your chats and characters are saved on the iPhone. Only the app can open this Marinara. Safari, another app or another device cannot.

If it did not work:

- **There is no Start Marinara Engine button.** Your iOS is too old. Update it in the iPhone's settings under **General → Software Update**, then open Marinara Engine again.
- **This is taking longer than usual.** Keep waiting, or tap **Try again**.

For other messages, see [iPhone and iPad app problems](../TROUBLESHOOTING.md#iphone-and-ipad-app-problems).

## Connect to Marinara on another device

Before you start, make sure that the other device lets your iPhone in and has a login. See [Remote Access](../REMOTE_ACCESS.md#option-1-login-recommended). Both devices must be on the same network, unless you use [Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

1. On the start screen, tap **Click here to connect to it**. The box **Connect to your Engine** opens.
2. Type the address of the other device, such as `192.168.1.50:7860`.
   Or tap **Scan** and point the iPhone at the QR code in **Settings → Advanced → Access** on the other device. The app then connects by itself.
3. Tap **Connect**.
4. The first time, iOS asks whether the app may reach devices on your local network. Allow it.
5. Sign in when the app asks for the login.

An address with `http://` must be an IP address, a name without dots or a name that ends in `.local`. Every other address needs `https://`.

A [login proxy](../REMOTE_ACCESS.md#login-proxies-forward-auth) in front of Marinara can show its own sign-in page in the app, but Google's sign-in page refuses to open there.

If it did not work:

- **This phone does not let the app reach your network.** In the iPhone's settings, open **Privacy & Security → Local Network** and turn on Marinara Engine. Then tap **Try again** in the app. Marinara on the iPhone itself needs the same permission to use a model on your home network.
- **This phone keeps the app off the camera.** Tap **Open the app's settings** and turn on Camera, or type the address. The app asks for the camera only when you tap **Scan**.

### Switch between your iPhone and another device

The app opens the Marinara you used last. To switch, go to **Settings → Advanced → Engine in this app**. Tap **Connect to another device** when Marinara runs on your iPhone, or **Switch Engine** when it runs on another device. You can also touch and hold the app's icon and tap **Change server**.

The chats on your iPhone stay there while you use another device. The two do not share their chats.

## What works differently on an iPhone

Some things do not run when Marinara runs on the iPhone itself.

| Not on an iPhone                                                                   | What you can do                                                                                      |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| The built-in model, local speech to text and the built-in voices                   | Use an account for a service.                                                                        |
| Claude, ChatGPT and Grok subscriptions                                             | Use an API key. The subscriptions need a program on a computer.                                      |
| Agents without a phone version, such as Calls, Noodle and Slurp                    | Look in **Agent organizer**. It shows **No phone version yet** on them.                              |
| Downloading character cards and lorebooks inside Marinara                          | Download the file in Safari, then [import it](../characters/import-export.md#importing-a-character). |
| Making sprites, removing backgrounds and editing pictures                          | Do it on a computer.                                                                                 |
| Importing a whole SillyTavern folder                                               | Import characters, chats, presets and lorebooks one by one.                                          |
| Professor Mari's work on program files                                             | There is no replacement. She still creates and edits characters, personas, lorebooks and presets.    |
| Extensions from other people                                                       | Use a Marinara on a computer. The ones Professor Mari writes for you on the iPhone do run.           |
| Multiplayer, GIF search, separate windows and the `.env` file with server settings | Use a Marinara on a computer.                                                                        |

Custom tools that run a script work on the iPhone, but they are off at first. Turn on **Run custom script tools** in **Settings → Advanced → Custom script tools**.

When the app shows a Marinara on another device, that device does the work. Only separate windows are missing then.

When Marinara runs on the iPhone itself, you can turn off two background downloads in **Settings → Advanced → Background requests**. **Marinara notices** is the hourly download of [warnings from the maintainers](../CONFIGURATION.md#marinara-notices), for example about a security problem. **Background model list refresh** is the daily download of [your online services' model lists](../CONFIGURATION.md#background-model-list-refresh). After you turn the second one on or off, close the app and open it again.

When Marinara runs on the iPhone itself, it asks once for each AI service before your chats go there. The question is, for example, **Send your chats to …?** with the name of the service. Tap **Allow** to agree. If you tap **Not now**, nothing is sent there. To change your answer, open **Connections**, tap **⋯** on the account, choose **Edit account** and look under **What this phone sends**. There is no question for a model on your home network. Google Translate and DeepL get the same question when you first translate a message with them. You change that answer in **Chat settings**, under **Translation**. Other services that you set up yourself, such as the [Discord mirror](../integrations/discord-mirror.md) or a custom tool's webhook, get no question.

### Play music from YouTube

When Marinara runs on the iPhone itself, YouTube plays only while you can see its player. The player opens under the top bar with the first song. It pauses when something covers it, when you leave the app or when you tap **Pause and hide video**, and goes on when you see it again. Use the volume buttons of the iPhone, because the player has no volume control.

YouTube's cookies are not saved on the iPhone. They are gone when you stop the music, choose another music source or close the app. YouTube needs a free API key. See [Set up YouTube](../media/music.md#set-up-youtube).

### Change the app's icon

This setting needs iOS 16.4 or iPadOS 16.4 or newer. Open **Settings → Appearance → App style** and pick one under **App icon**. The Home Screen shows it at once, and iOS tells you about the change in a message. See [App icon](../appearance/appearance-settings.md#app-icon).

### Leave the app during a reply

You can use another app or lock the iPhone while Marinara writes a reply. How long it can go on depends on iOS:

- **iOS 26 and newer:** Marinara goes on for as long as iOS allows. iOS shows a Live Activity with the title "Finishing what you started" while it does, and you can stop it there. If **Background App Refresh** is off in the iPhone's settings, you get about half a minute.
- **Older versions:** about half a minute.

If iOS or you stop it, the reply stops too. What was already saved stays. When you come back, the rest may still arrive, or Marinara says that the reply broke off and offers **Retry**.

To get a notification when the reply is ready:

1. Open **Settings → General → Notifications**.
2. Under **System notifications**, turn on **Generation completions** in the column **This app**. iOS asks whether the app may send you notifications.
3. Tap **Allow**.

The notification shows who wrote and "Open Marinara to read it." Tap it to open the app. If you did not allow notifications, you can still allow them for Marinara Engine in the iPhone's settings, under **Notifications**.

When the app shows a Marinara on another device, that device finishes the reply whatever the iPhone does. You get this notification only for a reply that is ready within a few seconds after you leave the app. For longer replies, use [push notifications](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed).

## Update the app

The app does not look for new versions by itself. Once it is in the App Store, updates come from there. To see the version you have, open **Settings → Advanced → App version**.

> **Warning:** Do not remove the app to update it. iOS deletes your chats and characters with the app.

If the app shows a Marinara on another device, update Marinara there too. See [Upgrading Marinara Engine](../UPGRADING.md).

## Try a pre-release version

A release channel is the version of Marinara the app runs. The App Store app, once Apple has approved it, follows **Latest Stable**. On an iPhone, the other channels come as TestFlight builds, because an App Store app cannot download a new version of itself. TestFlight is Apple's app for testing apps before they are in the App Store.

| Channel          | What it is                                                                                                            | Join                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **Staging/UAT**  | The next release, while it is tested                                                                                  | [Staging/UAT on TestFlight](https://testflight.apple.com/join/j5NWcw7e)  |
| **ui/kolacheee** | A version with a different layout and design. It gets the **Staging/UAT** changes every day, plus changes of its own. | [ui/kolacheee on TestFlight](https://testflight.apple.com/join/dQFpkG5g) |

1. Install **TestFlight** from the App Store.
2. Open the link of the channel you want on your iPhone, and tap **Accept**.
3. Tap **Install** in TestFlight. The TestFlight build replaces the app you have, and your data stays.

Join one channel only. With two, TestFlight installs whichever build is newest. To see which channel you run, open **Settings → Advanced → App Version** and find **Release Channel**. To go back to **Latest Stable**, install Marinara Engine from the App Store once it is there.

> **Warning:** A channel can save your data in a newer storage format, which the App Store version cannot open. [Keep a copy of your data](#keep-a-copy-of-your-data) before you join.

## Keep a copy of your data

Your data is in the app's own storage. The Files app does not show it, and iOS deletes it when you delete the app. Automatic backups are in the same storage, so they are deleted with it.

The iPhone's own backup, in iCloud or on a computer, includes your data. To keep a copy that you can open and move yourself:

1. Open **Settings → Data → Backup & restore**.
2. Tap **Download backup**. When the ZIP file is ready, iOS asks where to save it.
3. Choose a folder in Files, for example in iCloud Drive, and save the file. If you cancel, nothing is saved.

> **Warning:** A backup holds every chat and all your characters. Never share it.

The backup also holds your API keys, but encrypted and without the key that unlocks them. After an import, enter your API keys again.

### Move to a new iPhone

The transfer from iPhone to iPhone and a backup of the whole iPhone also move your data. Make a backup with **Download backup** first, and keep the old iPhone until you see your chats on the new one. Two things can need you on the new iPhone:

- **API keys.** They move with the transfer from iPhone to iPhone and with an encrypted backup on a computer. An iCloud backup brings them back only to the iPhone it was made on. On another one, Marinara shows **Some API keys are needed again** with the names of the accounts.
- **Agents.** **Agent organizer** shows "Not downloaded on this device. Get it again to use it." Download them again. Their data is still there.

## Move your data over from another Marinara

You move your data into the app with a backup file. The other Marinara keeps its data, so nothing is lost if you have to start again.

If you want to go on using the Marinara on your computer or home server, you do not have to move anything. [Connect the app to it](#connect-to-marinara-on-another-device) and you see the same chats on both. This is also true if you used Marinara in Safari or from an icon on your Home Screen until now: your chats are on the device that runs Marinara.

Before you start, free some space on the iPhone. The import needs more room than the backup file itself.

1. On the device that runs Marinara, wait until it has finished its replies and pictures. Then open **Settings → Data → Backup & restore** and click **Download backup**. You get a file named `marinara-backup-` and the date. On any other device, Marinara asks for the admin secret first. See [Backing Up and Restoring Marinara](../data/backup-and-restore.md).
2. Put the file where the Files app on your iPhone shows it, for example in iCloud Drive.
3. Open the app and tap **Start Marinara Engine**. Go to **Settings → Data → Backup & restore**, tap **Import profile (JSON/ZIP)** and choose the file. The app lists what it found. Tap **Import** and wait for **Profile import complete with warnings**. The warnings list what was imported but is switched off.
4. Enter your API keys again, switch on what you want to use and install your agents again.
5. Before you delete the other Marinara, check that everything was imported. Look at your chats and pictures. Then open the backup file on the computer and read `RESTORE.txt` in it. If Marinara could not read a file or a folder, the note ends with a warning that names it, and that part was not imported. When nothing is missing, delete the backup file or move it somewhere safe. It can hold your saved API keys and the file that unlocks them.

If it did not work:

- **The app says that an asset file is missing from the ZIP.** Tap **Cancel** and make a new backup. If the app names the same file again, the other Marinara cannot read that file. Import anyway. Everything else is imported.
- **`Import failed: ENOSPC: no space left on device`.** The iPhone is full. Free some space, then import again.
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
- Extensions. You cannot turn these on while Marinara runs on the iPhone, even if Professor Mari wrote them for you. Marinara treats every imported extension as one from somebody else.
- The theme you used.

### What is not imported

- API keys, the values of an account's own headers, webhook addresses and agents' keys.
- The link between a branch and the chat it came from. The branches are there, with their names.
- Installed agents. Most of their data is imported, and you see it again when you install the agent. Slurp's data is not imported.
- Models you downloaded, older backups and logs.

## Report a problem

The app has a form for bugs. You do not need a GitHub or Discord account to use it.

1. Open **Settings** and tap **Report a problem** at the bottom. On Home, it is also in the bookmarks, next to **FAQ**.
2. Choose the kind of problem and write what happened. Do not include passwords, keys or personal details. You cannot send pictures, so describe what they show.
3. For **Offensive AI reply**, you can also paste the reply. The app fills in the AI service and the model of the open chat.
4. Under **Phone system**, the app fills in iOS without its version. Add the version if you know it.
5. Tap **Check before sending**. The app shows everything the report contains. To change or remove something, tap **Go back**.
6. Tap **Send**.

If it did not work, the app tells you why and keeps what you wrote. Tap **Try again**.

The report goes to Marinara's team on Discord and is deleted after 90 days. Nobody can answer it, because it has no contact details. If you want an answer, write to marinara_spaghetti@proton.me.

As with any website you open, the request also shows your internet address. When the app shows a Marinara on another device, it also shows the address of that Marinara.

## Related guides

- [Marinara Engine Installation](../INSTALLATION.md)
- [Upgrading Marinara Engine](../UPGRADING.md)
- [Backing Up and Restoring Marinara](../data/backup-and-restore.md)
- [Remote Access: Login and IP Allowlist](../REMOTE_ACCESS.md)
