# Settings Overview

Find which part of **Settings** holds a control, set up the **General** tab, and learn how your settings sync between devices.

## The Settings panel and its six tabs

Open **Settings** with the gear icon in the top bar. The **Search all settings** box at the top finds a setting by name. Type a word such as `delete`, `streaming` or `quotes`, then choose a result to open its topic. It matches names in your interface language and in English.

The panel has six tabs. Choose a topic within a tab, or select **All settings** to browse every section.

### I want to…

| I want to…                 | Go to                                            |
| -------------------------- | ------------------------------------------------ |
| Change the language        | **Settings → General → App behavior → Language** |
| Make text bigger           | **Settings → Appearance → Text & scale**         |
| Change the theme or colors | **Settings → Appearance → App style**            |
| Set a notification sound   | **Settings → General → Notifications**           |
| Add quick replies          | **Settings → General → Input & editing**         |
| Make a backup              | **Settings → Data → Backup & restore**            |
| Delete my data             | **Settings → Advanced → Danger zone**            |
| Update Marinara            | **Settings → Advanced → Server & updates**                |

### What each tab holds

- **General**: **App behavior**, **Search and Professor Mari**, **Notifications**, **Responses** and **Input & editing**.
- **Appearance**: nine topics covering app style, themes, text, each chat mode and backgrounds. See [Appearance Settings](../appearance/appearance-settings.md).
- **Images & video**: **Overall generations**, **Style profiles**, **Canvases**, **Video generation** and **Prompt overrides**. These controls are available without Illustrator installed.
- **Addons**: **Revision history** and **Personal extensions**, with **External extensions** when unlocked. See [Personal Extensions](../extending/personal-extensions.md).
- **Data**: **Backup & restore**, **Game assets**, **SillyTavern import**, and **Storage optimization**. See [Backup and Restore](../data/backup-and-restore.md).
- **Advanced**: access, multiplayer, feature switches, updates, diagnostics, timeouts, parameters, message tools and data deletion. See [The Advanced tab](#the-advanced-tab).

### Float a panel beside your work (computer)

<a id="float-an-editor-over-the-chat-computer"></a>

On a computer, click **Float Settings** in the Settings header (the picture-in-picture button) to open Settings in its own window that you can move, resize or dock at a screen edge. The other panels and the editors float the same way: see [Float a panel beside your work](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer) and [Float an editor over the chat](../chats/windows-and-layouts.md#float-an-editor-over-the-chat-computer).

## The General tab

Each section of the **General** tab is at **Settings → General**.

| Section                       | What it controls                                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **App behavior**              | Language, the chat **Help** button, achievements and the **Music player**. See [App behavior](#app-behavior).                     |
| **Notifications**             | Notification sounds, browser and Android notifications, and push notifications through ntfy. See [Notifications](#notifications). |
| **Responses**                 | Streaming, trimming and **Messages per page**. See [Sending and Streaming Messages](../chats/sending-and-streaming.md).           |
| **Input & editing**           | **Send on Enter**, **Quick replies**, swipe and edit shortcuts. See [Input and Editing](#input-and-editing).                      |
| **Search and Professor Mari** | Search, quick answers and Mari settings, also available directly from Search and Mari.                                            |

### App behavior

| Setting                     | What it does                                                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Language**                | Sets the interface language. It does not change model prompts or chat content. Text not yet translated shows in English. Arabic uses a right-to-left layout. A new install asks for the language first. Default: English. |
| **Documentation language**  | Sets the language of the built-in guides. See below. Default: English.                                                                                                                     |
| **Chat Help button**        | Shows the **Help** button in Conversation, Roleplay and Game chats. Default: on.                                                                                                           |
| **Show Android status bar** | Keeps the time, battery and notification icons visible above Marinara. Works only in the Android app. Default: off.                                                                        |
| **Achievements**            | Tracks achievements, shows unlock notices and the Home bookmark and widget. See [Achievements](../home/achievements.md). Default: on.                                                      |
| **Music player**            | Shows the compact music player. It needs the **Music DJ** or **Procedural Music** agent from **Agents → Agent organizer**, and stays greyed out until you install one. See [Music](../media/music.md). Default: on. |

Open **General → Search and Professor Mari** to edit these controls inline. The settings buttons in Search and Mari open the same controls in their own windows. See [Professor Mari](../home/professor-mari.md).

The interface languages are Arabic, Simplified Chinese, English, French, German, Hindi, Japanese, Korean, Polish, Brazilian Portuguese, Russian and Spanish. To improve a translation or add a language, see [UI Localization](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/localization.md) on GitHub.

For **Documentation language**, English is built in. Choose another language and click **Download & replace**. Marinara downloads that language pack once and removes the previous one, so it keeps only one downloaded language. Guides not yet translated open in English with a small `EN` badge. Docs search works in the active language. Your choice survives updates, and the pack refreshes after an update when its translations changed. If the downloaded guides go missing or break, a **Fix documentation** button appears. It downloads the pack again, or resets the guides to English if the download source cannot be reached.

### Notifications

Marinara plays a built-in tone for notifications. To use your own sound:

1. Open **Settings → General → Notifications**.
2. Upload a **Reply sound** file (MP3, WAV, OGG, M4A, MP4 or WebM, up to 10 MB).

The sound plays on every device connected to this server. You can preview, replace or remove it. If the file cannot be read, Marinara plays the built-in tone. The file is part of backups and profile exports.

Under **System notifications**, choose **Browser** or **Android** for **Automatic Conversation replies** and **Generation completions**. Turn on **Show notifications when Marinara is focused** if you want either kind to appear while you use Marinara. Browser and Android alerts omit message text.

In the Marinara Engine app on your phone, both kinds are under **This app**. They appear only while the app is off your screen. The first time you turn one on, your phone asks whether the app may send you notifications.

#### Get notifications on your phone while Marinara is closed

**Push notifications (ntfy)** reach your phone even when every Marinara tab and the Android app are closed. Your Marinara server sends them through ntfy, a free notification service with an app for Android and iPhone.

Before you start, install the ntfy app on your phone. You need to open Marinara on the computer that runs it, or have the admin secret on this device. See [Remote Access](../REMOTE_ACCESS.md).

1. Open **Settings → General → Notifications** and turn on **Send push notifications**. Marinara makes a random **Topic**, the private channel your notifications go to.
2. Click **Open in ntfy** on your phone, or click **Copy** and subscribe to the topic in the ntfy app.
3. Click **Send test notification**. Your phone shows "Marinara test notification".

Two switches choose what notifies you:

- **Messages characters send on their own**: Conversation messages characters write without you. The server also writes these while no device has Marinara open.
- **Replies that finish after I close Marinara**: a reply notifies only if you closed Marinara or left the page before it was saved. While Marinara is open, its own notifications cover it.

A notification says who wrote and "Open Marinara to read it." Turn on **Show a message preview** to send the start of the reply instead, up to 200 characters. Tapping a notification opens the chat at **Marinara address**, which is the address you used when you turned the notifications on. Change it if your phone reaches Marinara at another address.

> **Note:** With `ntfy.sh`, notification titles and previews pass through a public server, and anyone who knows the topic can read them. Click **New topic** if someone else has learned the topic. To keep everything on your own machines, run your own ntfy server and enter its address in **ntfy server**. A server on your local network works.

If the test fails, Marinara shows a message that says why. The most common cause is an **ntfy server** address your Marinara server cannot reach.

### Input and Editing

Settings in **Settings → General → Input & editing**:

| Setting                              | What it does                                                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| **Send on Enter**                    | Picks which modes send when you press Enter.                                                                            |
| **Use drafts to guide replies** | Uses your draft as direction when you regenerate or request a character reply. |
| **Keep guidance after regenerating** | Leaves your direction in the message box after a guided regenerate. On by default.                                      |
| **Add CYOA choices to draft**        | Puts a clicked choice in your message box so you can edit it first.                                                     |
| **Quick replies**                    | Adds draft actions beside the Send button. See [Guided Generation and Impersonate](../chats/guided-and-impersonate.md). |
| **Speech-to-text**                   | Shows a microphone button in chat inputs.                                                                               |
| **Intuitive swipe navigation**       | Moves between swipes (several answers kept on one message) with arrow keys or a touch swipe.                            |
| **Reroll past the newest swipe**     | Makes a new reply when you swipe past the newest one.                                                                   |
| **Up arrow edits last message**      | Press Up Arrow on an empty input to edit the newest message, yours or the character's.                                  |
| **Double-click edits messages in Roleplay** | Double-click a Roleplay message to edit it.                                                                             |

The **Responses** section has **Stream responses**, **Streaming speed**, **Trim incomplete sentences from the response**, **Add a new line before /continue text** (on by default) and **Messages per page**. See [Sending and Streaming Messages](../chats/sending-and-streaming.md). For message actions, see [Message Actions](../chats/messages.md).

### Text rules

<a id="bold-dialogue-in-quotes"></a>
<a id="convert-latex-symbols"></a>

**Bold dialogue in quotes**, **Quote style** and **Convert LaTeX symbols** are in **Settings → Appearance → Text & scale**. See [Display size and Chat font size](../appearance/appearance-settings.md#display-size-and-chat-font-size).

### Automatically load external images

Find this switch in **Settings → General → App behavior**. With it off, an image from another website in a message, greeting or card preview shows the website's name and a **Load image** button. This stops a message from contacting other sites automatically. Select **Load image** to show that image. Marinara remembers your choice on all your devices. Turn the setting on to show every image immediately. Images stored in Marinara, such as gallery pictures, avatars and sprites, always show.

## The Advanced tab

The sections appear in this order. Some show only in an app or only on a computer.

| Section | What it holds | Read more |
| --- | --- | --- |
| **Engine in this app** | Which Engine the phone app opens: the one on the phone or one on another device. Phone apps only. | [Android App](../installation/android-app.md#switch-between-your-phone-and-another-device), [iPhone and iPad App](../installation/iphone-app.md#switch-between-your-iphone-and-another-device) |
| **Access** | The login that lets other devices open Marinara. Not shown while Marinara runs on the phone itself. | [Remote Access](../REMOTE_ACCESS.md) |
| **Multiplayer** | Hosting and joining shared sessions. Not shown while Marinara runs on the phone itself. | [Multiplayer](multiplayer.md) |
| **Features** | Optional server behaviors, all off by default. | [Feature Switches](features.md) |
| **Server & updates** | Admin access, server restart, updates and **Refresh app**. While Marinara runs on the phone itself, this section is **App version**. | [Upgrading Marinara Engine](../UPGRADING.md) and [Admin access](../REMOTE_ACCESS.md#admin-access-and-privileged-actions) |
| **Source mode** | Runs the desktop app from a copy of its source. Desktop app window only. | [Desktop App](../installation/desktop-app.md#turn-on-source-mode) |
| **Debug & support** | Support diagnostics, debug logging and the server console. | [Debug and support](#debug-and-support) |
| **Background requests** | Turns off notices and background model list refresh when Marinara runs on the phone itself. | [Marinara notices](../CONFIGURATION.md#marinara-notices) |
| **Custom script tools** | Lets custom tools run a script when Marinara runs on the phone itself. | [Privileged APIs](../CONFIGURATION.md#privileged-apis-admin_secret) |
| **Request timeouts** | How long text, agents and media wait for a slow backend. | [Timeouts](../CONFIGURATION.md#timeouts) |
| **Model request parameters** | Extra request fields you can reuse, such as Top A or a seed. | [Generation Parameters](../prompts/generation-parameters.md) |
| **Message tools** | Message display and export switches. | [Message tools](#message-tools) |
| **Danger zone** | Data deletion and the switches that unlock custom agent and extension imports. | [Clearing or Resetting Your Data](../data/clearing-data.md) |

### Message tools

These switches are in **Settings → Advanced → Message tools**. All are off by default, except **Show context usage** and **Show when older messages were left out**.

| Switch                                  | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Show message timestamps**             | Shows message times in Conversation and Classic Roleplay. Grouped messages share a time.                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Show characters in persona pickers**  | Lists your characters in persona pickers so you can play as one.                                                                                                                                                                                                                                                                                                                                                                                  |
| **Show model name on messages**         | Shows which model wrote each reply.                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Show token usage on messages**        | Shows prompt and reply token counts per message.                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Show context usage**                  | Shows how full the context window was on the last measured request, in the connection switchers and Game chat settings.                                                                                                                                                                                                                                                                                                                           |
| **Show cache timer**                    | Shows beside the message box how long the chat's prompt cache still lasts, with Anthropic and Claude (Subscription). In Roleplay without Advanced Memory, it also shows when the prompt changed since.                                                                                                                                                                                                                                            |
| **Show message numbers**                | Shows a number on each message.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Show when older messages were left out** | Shows a note under the newest reply when older messages did not fit the prompt. A cut-off or empty reply still shows its own note.                                                                                                                                                                                                                                                                                                                |
| **Include reasoning in exports**        | Adds the model's hidden thinking to chat exports.                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Include private notes in exports**    | Adds your private message notes to JSONL and text exports. Keep it off when you share a transcript.                                                                                                                                                                                                                                                                                                                                               |

For more, see [Message Actions](../chats/messages.md), [Personas](../characters/personas.md), [Choosing a model for one chat](../connections/connecting-to-a-provider.md#choosing-a-model-for-one-chat), [Peek prompt](../chats/peek-prompt.md), [Guided Generation and Impersonate](../chats/guided-and-impersonate.md), [Exporting and Importing Chats](../chats/export-import.md) and [Troubleshooting](../TROUBLESHOOTING.md).

### Debug and support

Open **Settings → Advanced → Debug & support**. **Copy support diagnostics** copies details for a support request. **Debug mode** logs model requests and replies. **Show tap timings** measures how quickly this device responds to taps and clicks.

**Open console** shows recent server logs in a movable, read-only window. Use it on the server computer or save the admin secret under **Server & updates → Admin access**. On a computer, use the pop-out button to open the console in a separate window.

## How settings sync across devices

Marinara saves most settings on the server, so the same settings apply in every browser and device you use.

1. You change a setting in **Settings**.
2. About one second later, Marinara saves it to the server.
3. Another browser that opens the same server loads those settings.

The newest change wins. If you open Marinara on a second device soon after a change, its older copy can replace your change. Wait a moment before you switch devices.

Some settings never sync. Set them again on each device:

- **Display size** and **Chat font size**, at **Settings → Appearance → Text & scale**
- **Pulse accent colors**, **RGB mode**, **Tint menus with the accent color** and **Marinara mouse pointer**, at **Settings → Appearance → App style**
- **Roleplay avatars**, **Message avatar scale** and **Simplify Roleplay effects**, at **Settings → Appearance → Roleplay presentation**
- **Send on Enter**, at **Settings → General → Input & editing**
- **Debug mode**, at **Settings → Advanced → Debug & support**

See [Appearance Settings](../appearance/appearance-settings.md). If the server cannot be reached, the app keeps working from your local settings and tries again at your next change.

## Related guides

- [Appearance Settings](../appearance/appearance-settings.md)
- [Message Actions](../chats/messages.md)
- [Where Marinara Stores Your Data](../data/where-data-is-stored.md)
- [Troubleshooting](../TROUBLESHOOTING.md)
