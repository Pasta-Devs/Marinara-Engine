# Settings Overview

Find which part of **Settings** holds a control, set up the **General** tab, and learn how your settings sync between devices.

## Opening Settings

Open **Library → Settings**: click **Library** at the top right, then **Settings** under the Library list. You can also press <kbd>Ctrl</kbd>+<kbd>K</kbd> (<kbd>⌘</kbd>+<kbd>K</kbd> on a Mac) and type the name of a setting, such as `streaming` or `font`, to jump straight to it. On a phone, Settings is in the Library behind the stack button at the top right.

**Search all settings** at the top of the page finds a setting by name. Type a word such as `delete`, `streaming` or `quotes`, and Marinara jumps to the matching section. Every word you type has to match, in any order. It matches names in your interface language and in English. When nothing matches it says so. For words like `temperature`, `max tokens` or `stop` it says under the results where those live: they are set per chat in **Chat settings → Advanced parameters**, and per connection.

Settings has ten tabs. On a tablet, **Touch gestures** sits at the end of **General**, and the **Shortcuts** tab is called **Keyboard shortcuts** and shows only once a keyboard is attached, so with no keyboard there are nine tabs. On a phone, Settings is a list: **Touch gestures** has its own row, and a **Keyboard shortcuts** row shows once a keyboard is attached. Under the tabs, a row of buttons jumps to each section of the open tab. On a computer the sections sit in two columns, read top to bottom on the left and then on the right. A section is never split between the columns. On a very wide screen (about 2560 pixels and up, measured on the page itself, so each side of a split view counts on its own) the two columns keep the usual page width of about 1300 pixels, and the Live preview (below) sits right beside them. Settings and the preview are centred on the page together, with the preview's room kept on every tab, so the title and tabs stay put when you switch tabs. With the panel hidden, Settings is centred on its own.

**Live preview (very wide screens).** On **Appearance**, **Chatting**, **Conversation** and **Roleplay**, a **Live preview** panel sits beside the columns: your last chat of that kind, drawn with your current settings, so a change shows at once. Pick **Roleplay** or **Conversation** at its top. With no chat yet it shows a short sample. Nothing in the preview can be sent or edited. **Hide panel** puts it away on every device you use; **Show panel**, next to the search box, brings it back. Below that width, or when the page is split, there is no panel and Settings looks as it always has. In these guides a path such as **Settings → Chatting → Message box** means: the **Chatting** tab, the **Message box** section.

### I want to…

| I want to… | Go to |
| --- | --- |
| Change the language | **Settings → General → Language** |
| Choose which widgets show on Home | **Settings → General → Home** |
| Make text bigger | **Settings → Appearance → Fonts & text size** |
| Change the theme or colors | **Settings → Appearance → Theme**, or a ready-made look in **Settings → Appearance → CSS themes** |
| Set a notification sound | **Settings → General → Notifications** |
| Ask before every delete | **Settings → General → Confirmations & help** |
| Replay the tour | **Settings → General → Confirmations & help → Walkthroughs** |
| Add quick replies | **Settings → Chatting → Message box** |
| Choose the buttons on each message | **Settings → Chatting → Message buttons** |
| See every keyboard shortcut | **Settings → Shortcuts → Keyboard shortcuts** (on a phone or tablet with a keyboard, **Settings → Keyboard shortcuts**) |
| Turn off touch swipes | **Settings → Touch gestures** (on a tablet, at the end of **Settings → General**) |
| Import from SillyTavern | **Settings → Data → SillyTavern import** |
| Make a backup | **Settings → Data → Backup & restore** |
| Delete my data | **Settings → Data → Delete data** |
| Update Marinara | **Settings → Advanced → Updates** |
| Use Marinara from my phone | **Settings → Advanced → Access** and **Security** |
| Find out why taps feel slow | **Settings → Advanced → Troubleshooting → Show tap timings** |
| Change the pictures beside messages on my phone | **Settings → Appearance → Conversation → Profile pictures on phones** |

### What each tab holds

| Tab | Sections |
| --- | --- |
| **General** | **Language**, **Home**, **Confirmations & help**, **Extras**, **Professor Mari**, **Notifications** |
| **Chatting** | **Responses**, **Message box**, **Editing & swipes**, **Thinking**, **Text formatting**, **Message info**, **Message buttons** |
| **Shortcuts** | **Keyboard shortcuts**, **Touch gestures**. See [Keyboard Shortcuts and Touch Gestures](../home/shortcuts-and-gestures.md). |
| **Appearance** | **Theme**, **CSS themes**, **Fonts & text size**, **Accessibility**, **Text colors**, **Layout**, **Effects**, **Backgrounds**, **Chat buttons & windows**. See [Appearance Settings](../appearance/appearance-settings.md). |
| **Conversation** | **Conversation layout**, **Schedules & time zone** (the time zone every character's schedule follows, and **Character schedules**), **Conversation background**. See [Schedules](../conversation/schedules.md). |
| **Roleplay** | **Tracker panel**, **Roleplay messages**, **Avatars**, **Visual Novel** |
| **Game** | **Game text**, **Game art**, **Game assets**. See [Game Assets](../game/game-assets.md). |
| **Media** | **Generation defaults**, **Image generation**, **Video generation**, **Prompt overrides**. Picture sizes (canvases), styles and image prompt templates are in **Library → Chat setups → Image settings**; **Image generation** here shows what is set and opens it. Until you install the Illustrator agent, this tab shows only **Download Illustrator agent**: its other sections (generation defaults, the media queue, prompt overrides) appear once the agent is installed. Making pictures from a chat or a gallery works without it. See [Style Profiles](../media/style-profiles.md) and [Prompt Overrides](../media/prompt-overrides.md). |
| **Data** | **SillyTavern import**, **Backup & restore**, **Recently deleted**, **Chat exports**, **Storage cleanup**, **Delete data**. See [Backing Up and Restoring Marinara](../data/backup-and-restore.md) and [Clearing or Resetting Your Data](../data/clearing-data.md). |
| **Advanced** | **Updates**, **Server**, **Timeouts & retries**, **Custom request parameters**, **Lorebooks**, **Security**, **Access**, **Multiplayer**, **Troubleshooting**. See [The Advanced tab](#the-advanced-tab). |

Personal and External Extensions are not in Settings. They have their own page, **Library → Extensions**. See [Personal Extensions](../extending/personal-extensions.md).

### In the classic layout

If you turned off **New layout** in **Settings → Appearance → Theme**, Settings is a panel with six tabs and the same sections, grouped differently:

| Classic tab | Holds the new layout's |
| --- | --- |
| **General** | General tab, plus **Responses**, **Message box**, **Editing & swipes**, **Thinking**, **Text formatting** and **Game text** |
| **Appearance** | Appearance, Conversation and Roleplay tabs, plus **Game art**, behind four buttons: **App**, **Conversation**, **Roleplay** and **Game** |
| **Generations** | Media tab |
| **Addons** | **CSS themes** and Personal Extensions |
| **Imports** | **SillyTavern import**, **Game assets** and profile import |
| **Advanced** | Advanced tab, plus **Message info**, **Backup & restore**, **Chat exports**, **Storage cleanup** and **Delete data** |

## The General tab

| Section | What it controls |
| --- | --- |
| **Language** | The interface language and the language of these guides. See [Language](#language). |
| **Home** | One switch per Home widget, under **Built-in**, **Agents** and **Personal**. **Widgets** on Home opens this section. See [Home widgets](../home/welcome.md#home-widgets). |
| **Confirmations & help** | **Confirm deletes you can undo**, **Show chat help in Chat settings**, **Feature tips** (with **Show tips again**) and **Walkthroughs**. |
| **Extras** | **Achievements**, **Seasonal themes** and **Music player**. |
| **Professor Mari** | Search, quick answers, the size of the Search and Professor Mari windows, her permissions and how she looks. See [Professor Mari](../home/professor-mari.md). |
| **Notifications** | Where notices appear, notification sounds, browser and Android notifications, and push notifications through ntfy. See [Notifications](#notifications). |

### Language

| Setting | What it does |
| --- | --- |
| **Language** | Sets the interface language. It does not change model prompts or chat content. Text not yet translated shows in English. Arabic uses a right-to-left layout. Default: English. |
| **Documentation language** | Sets the language of the built-in guides. See below. Default: English. |

The interface languages are Arabic, Simplified Chinese, English, French, German, Hindi, Japanese, Korean, Polish, Brazilian Portuguese, Russian and Spanish. To improve a translation or add a language, see [UI Localization](../development/localization.md).

For **Documentation language**, English is built in. Choose another language and click **Download & replace**. Marinara downloads that language pack once and removes the previous one, so it keeps one downloaded language. Guides not yet translated open in English with a small `EN` badge. Docs search works in the active language. Your choice survives updates, and the pack refreshes after an update when its translations changed. If the downloaded guides go missing or break, a **Fix documentation** button appears. It downloads the pack again, or resets the guides to English if the download source cannot be reached.

### Confirmations, help and extras

| Setting | What it does |
| --- | --- |
| **Confirm deletes you can undo** | Asks before a chat, character, persona, lorebook or preset goes to Recently deleted. Default: off, because Undo and Recently deleted bring it back. Deleting for good always asks. |
| **Show chat help in Chat settings** | Shows **What's on this screen?** in Chat settings for Conversation, Roleplay and Game chats (the **?** button in the classic layout). Turn it off to remove it. Default: on. |
| **Walkthroughs** | **Replay the welcome tour**, replay this device's walkthrough, or **Reset chat tips**. See [The First-Time Tutorial](../home/tutorial.md). |
| **Achievements** | Tracks achievements, shows unlock notices and the Achievements widget. See [Achievements](../home/achievements.md). Default: on. |
| **Seasonal themes** | Marinara's seasonal looks turn on by themselves at their time of year. Turn it off to keep your own look. Default: on. |
| **Music player** | Shows the compact Music Player. It needs the **Music DJ** agent from **Library → Agents**, and stays greyed out until you install it. See [Music](../media/music.md). Default: on. |

**Show Android status bar** and **Open Android launcher** are in **Settings → Appearance → Layout**, and only in the Android app.

### Notifications

Marinara plays a built-in tone for notifications. To use your own sound:

1. Open **Settings → General → Notifications**.
2. Click **Choose sound** under **Custom sound**: MP3, WAV, OGG, M4A, MP4 or WebM, up to 10 MB.

**Conversation reply sound**, **Roleplay reply sound** and **Game reply sound** choose which chats ping when a reply arrives while you are on a different chat. **Sounds only when Marinara isn't focused** keeps them quiet while you are looking at Marinara.

The sound plays on every device connected to this server. You can preview, replace or remove it. If the file cannot be read, Marinara plays the built-in tone. The file is part of backups and profile exports.

**Background notifications** cover Conversation messages that characters send on their own. **Generation completion notifications** cover replies you start yourself in Conversation, Roleplay and Game Mode. Both work while Marinara is open but not in focus. They never show message contents. **Notification position** chooses where error messages and other notices appear, on computers, tablets and phones alike. **Bottom** (the default) shows them in the bottom-right corner on a computer or a tablet held sideways, and along the bottom edge on a phone or an upright tablet, always above the message box and a dialog's buttons. **Top** shows them at the top centre, just below the top bar and any page header, toolbar or chat buttons under it, so they don't cover those controls. When you move to another page, notices about the page you left go away.

In the Marinara Engine app on your phone, both kinds are under **This app**. They appear only while the app is off your screen. The first time you turn one on, your phone asks whether the app may send you notifications.

#### Get notifications on your phone while Marinara is closed

**Push notifications (ntfy)** reach your phone even when every Marinara tab and the Android app are closed. Your Marinara server sends them through ntfy, a free notification service with an app for Android and iPhone.

Before you start, install the ntfy app on your phone. You need to open Marinara on the computer that runs it, or have the admin secret on this device. See [Remote Access](../REMOTE_ACCESS.md).

1. Open **Settings → General → Notifications** and turn on **Send push notifications**. Marinara makes a random **Topic**, the private channel your notifications go to.
2. Click **Open in ntfy** on your phone, or click **Copy** and subscribe to the topic in the ntfy app.
3. Click **Send test notification**. Your phone shows "Marinara test notification".

Two switches choose what notifies you:

- **Messages characters send on their own**: Conversation messages characters write without you. The server also writes these while no device has Marinara open.
- **Replies you started, when you closed Marinara before they finished**: a reply notifies only if you closed Marinara or left the page before it was saved. While Marinara is open, its own notifications cover it.

A notification says who wrote and "Open Marinara to read it." Turn on **Show a message preview** to send the start of the reply instead, up to 200 characters. Tapping a notification opens the chat at **Address to open**, which is the address you used when you turned the notifications on. Change it if your phone reaches Marinara at another address.

> **Note:** With `ntfy.sh`, notification titles and previews pass through a public server, and anyone who knows the topic can read them. Click **New topic** if someone else has learned the topic. To keep everything on your own machines, run your own ntfy server and enter its address in **ntfy server**. A server on your local network works.

If the test fails, Marinara shows a message that says why. The most common cause is an **ntfy server** address your Marinara server cannot reach.

## The Chatting tab

### Message box and Editing & swipes

| Setting | Section | What it does |
| --- | --- | --- |
| **Send on Enter** | Message box | Picks which modes send when you press Enter. |
| **Keep guidance after regenerating** | Message box | Leaves your direction in the message box after a guided regenerate. On by default. |
| **Add CYOA choices to the message box instead of sending them** | Message box | Puts a clicked choice in your message box so you can edit it first. |
| **Quick replies** | Message box | Adds draft actions beside the Send button. See [Guided Generation and Impersonate](../chats/guided-and-impersonate.md). |
| **Speech-to-text microphone** | Message box | Shows a microphone button in chat inputs. |
| **Show characters in Persona pickers** | Message box | Lists your characters in persona pickers so you can play as one. |
| **Up Arrow edits last message** | Editing & swipes | Press Up Arrow on an empty input to edit the latest message (Ctrl+Up: your own latest message). |
| **Double-click edits messages** | Editing & swipes | Double-click a Roleplay message to edit it. |
| **Left/Right Arrow move between swipes** | Editing & swipes | Moves between swipes (several answers kept on one message) with arrow keys or a touch swipe. |
| **Reroll past the newest swipe** | Editing & swipes | Makes a new reply when you swipe past the newest one. |
| **Guide swipes/regens with chat input** | Editing & swipes | Uses your draft as direction when you regenerate. |
| **Show swipe arrows from the first reply (Conversation)** / **(Roleplay)** | Editing & swipes | Shows the swipe arrows and the counter from the first reply. When off, they show only after you regenerate. |
| **Ask before Regenerate on touch screens** | Editing & swipes | On a phone or tablet, the next Regenerate or new swipe asks "Generate a new reply?" once. Picking **Generate** turns this off again. |

**Swipe gestures on touch screens** is in **Settings → Touch gestures** on a phone, and at the end of **Settings → General** on a tablet. See [The Shortcuts tab](#the-shortcuts-tab).

### Message buttons

**Settings → Chatting → Message buttons** chooses which buttons sit on each message. The rest wait in the **⋯** menu. On phones and tablets, holding a message shows all of them.

- **Always show the buttons**: with a mouse, every message shows its buttons all the time, not only while the pointer is over it.
- **Roleplay** / **Conversation** picks which mode you set up. Each mode keeps its own buttons.
- **Show all** and **Only ⋯** set every button at once. **Defaults** goes back to the starting set.
- A preview message shows the result. Below it the buttons are grouped: **Top of the message** (free, nothing is sent to the AI, such as **Edit**, **Copy** and **Branch from here**) and **Under the message** (these ask the AI or a voice or translation service, so they can cost money, such as **Regenerate** and **Translate**).

The **Responses** section has **Type out replies as they arrive (streaming)**, **Streaming speed**, **Trim incomplete sentences from the response**, **Add a new line before Continue text** (on by default) and **Messages per page**. See [Sending and Streaming Messages](../chats/sending-and-streaming.md). **Thinking** has **Show thinking in messages** and **Don't collapse thinking**. For message actions, see [Message Actions](../chats/messages.md).

### Text formatting

These rules change how chat text is handled in **Settings → Chatting → Text formatting**. **Bold dialogue in quotes** and **Convert LaTeX symbols** only change how text looks, so your saved messages stay the same. **Quote style** rewrites the quotation marks in text you type and save.

| Setting | What it does |
| --- | --- |
| **Bold dialogue in quotes** | Shows text inside quotation marks in bold. On by default. |
| **Convert LaTeX symbols** | Shows LaTeX math commands as symbols. Code is left alone. On by default. |
| **Force solid colors for inline names** | Shows character names inside messages in one solid color instead of a gradient. |
| **Quote style** | **Straight** keeps plain marks (default). **Typographic** rewrites them as curved quotation marks and apostrophes. |

#### Bold dialogue in quotes

With this on, the words inside the quotation marks in `"I missed you," she said.` appear in bold. Turn it off to keep the dialogue color without the bold.

#### Convert LaTeX symbols

Some models write math as LaTeX commands. With this on, `\rightarrow`, `\neq`, `\times` and `\alpha` show as `→`, `≠`, `×` and `α`.

#### Load images from other websites in messages

This switch is in **Settings → Advanced → Security**. Off by default. With it off, an image from another website in a message, greeting or card preview shows the website's name and a **Load image** button. This stops a message from contacting other sites on its own. Select **Load image** to show that image. Marinara remembers your choice on all your devices. Turn the setting on to show every image right away. Images stored in Marinara, such as gallery pictures, avatars and sprites, always show.

### Message info

These switches are in **Settings → Chatting → Message info**. All are off by default, except **Show context usage**, **Show "older messages not sent" note** and **Show model switch notice**.

| Switch | What it does |
| --- | --- |
| **Show the date on every message** | Roleplay messages always show their time, and their date when they are from another day. On, every message shows its date too. Hold the pointer on a time for the full date. |
| **Show model name on messages** | Shows which model wrote each reply. |
| **Show token usage on messages** | Shows prompt and reply token counts per message. |
| **Show context usage** | Shows how full the context window was on the last measured request, in the connection switchers and Game chat settings. |
| **Show message numbers** | Shows a number on each message. |
| **Show "older messages not sent" note** | Shows a note under the newest reply when older messages did not fit the prompt. A cut-off or empty reply still shows its own note. |
| **Show model switch notice** | After a chat's model changes, a message names the new one, with **Undo** and **Make it my Main model**. |

**Include reasoning in exports** and **Include private notes in exports** are in **Settings → Data → Chat exports**. See [Exporting and Importing Chats](../chats/export-import.md).

## The Shortcuts tab

- **Keyboard shortcuts** lists every key Marinara answers to, grouped by where it works, with **Read the guide**. Press <kbd>?</kbd> while not typing to open it.
- **Touch gestures** lists the swipes and pulls on phones and tablets, and holds **Swipe gestures on touch screens** (on by default). Hold a message to open its actions.

On a phone or tablet the two are apart: **Touch gestures** is a row of its own on a phone and the end of **General** on a tablet, and the keys are a **Keyboard shortcuts** row or tab that shows once a keyboard is attached.

See [Keyboard Shortcuts and Touch Gestures](../home/shortcuts-and-gestures.md) and [Touch gestures](../chats/messages.md#touch-gestures).

## The Advanced tab

| Section | What it holds | Read more |
| --- | --- | --- |
| **Updates** | **Release channel**, **Check for updates** and **Refresh app** | [Upgrading Marinara Engine](../UPGRADING.md) |
| **Engine in this app** | Which Engine the phone app opens: the one on the phone or one on another device. Phone apps only. | [Android App](../installation/android-app.md#switch-between-your-phone-and-another-device), [iPhone and iPad App](../installation/iphone-app.md#switch-between-your-iphone-and-another-device) |
| **Server** | **Restart server** | |
| **Timeouts & retries** | How long to wait for slow backends, and **Retry failed provider calls** | [Server Configuration Reference](../CONFIGURATION.md) |
| **Custom request parameters** | Reusable controls for provider-specific request fields | [Generation Parameters](../prompts/generation-parameters.md) |
| **Lorebooks** | **Stable lorebook picks** and **Lorebook activation stats** | [Feature Switches](features.md) |
| **Security** | The admin secret, **Allow custom Agent imports**, **Allow third-party extension imports** and **Load images from other websites in messages** | [Remote Access](../REMOTE_ACCESS.md#the-admin-secret-and-privileged-actions) |
| **Access** | The remote login, **Open on a phone or tablet** (the address and a QR code), **Add a device** and what this server lets in | [Remote Access](../REMOTE_ACCESS.md) |
| **Multiplayer** | Playing one chat together across devices (work in progress) | [Server Configuration Reference](../CONFIGURATION.md) |
| **Troubleshooting** | **Copy support diagnostics**, **Debug mode** (logs model payloads in the server console), **Open console** and **Show tap timings** | [Troubleshooting](../TROUBLESHOOTING.md#the-app-feels-slow-on-a-phone-or-tablet) |

## How settings sync across devices

Marinara saves most settings on the server, so the same settings apply in every browser and device you use.

1. You change a setting in **Settings**.
2. About one second later, Marinara saves it to the server.
3. Another browser that opens the same server loads those settings. One that is already open takes them when you come back to it from another app or browser tab.

The newest change wins. If you open Marinara on a second device soon after a change, its older copy can replace your change. Wait a moment before you switch devices.

Besides **Settings**, these follow you too: how each list is sorted (the chat list and the Library pages), **Message buttons**, the order and Quick pins of **Chat settings** sections, the Library's **List** view and **Folders** switch, your **Home** widgets, the Agents page's view, recent colours in the colour picker, the AIO viewer's options, and which tours, tips and **What's new** you have already seen.

### Settings that stay on one device

A setting marked **This device only** next to its name is saved in this browser only. Set it again on each device. These are:

| Setting                                                             | Where                                         |
| ------------------------------------------------------------------- | --------------------------------------------- |
| **Display size**, **Chat font size**                                | **Settings → Appearance → Fonts & text size** |
| **Desktop sidebar width** (also set by dragging the sidebar's edge) | **Settings → Appearance → Layout**            |
| **New layout**, **Accent pulse**, **RGB mode**                      | **Settings → Appearance → Theme**             |
| **Reduced paint effects**                                           | **Settings → Appearance → Effects**           |
| **Roleplay avatars** (avatar style), **Message avatar scale**       | **Settings → Appearance → Avatars**           |
| **Send on Enter**                                                   | **Settings → Chatting → Message box**         |
| **Swipe gestures on touch screens**                                 | **Settings → Shortcuts** (phone or tablet: **Touch gestures**) |
| **Debug mode**, **Show tap timings**                                | **Settings → Advanced → Troubleshooting**     |

Your device's own layout also stays on it: open tabs and tab groups, split view, which panes are open, window sizes, unsent drafts, the game's sound, and your search history. A device with its own look (**Settings → Appearance → Theme**) keeps that look.

See [Appearance Settings](../appearance/appearance-settings.md). If the server cannot be reached, the app keeps working from your local settings and tries again at your next change.

## Related guides

- [Appearance Settings](../appearance/appearance-settings.md)
- [Message Actions](../chats/messages.md)
- [Where Marinara Stores Your Data](../data/where-data-is-stored.md)
- [Troubleshooting](../TROUBLESHOOTING.md)
