# Getting Started with Marinara Engine

Marinara Engine is an app for chatting and roleplaying with AI characters. It runs on your own computer. This guide shows the Home screen and the steps to your first chat.

## Start your first chat

Before you start: you need an AI service to write the replies. Most services give you an API key (a secret code, like a password) to paste into Marinara.

> **Is it free?** Marinara is free. The AI service usually is not: most charge for what you use. To start for free, pick **AI Horde** (no sign-up, but replies can wait in a queue) or a free model on **OpenRouter** (free account, limited requests per day). See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Install Marinara Engine and open it in your browser. Pick your platform in [Marinara Engine Installation](../INSTALLATION.md).
2. Add a connection: one API key for one AI service. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).
3. Pick the models the connection should use. The same guide shows how.
4. Make or import a character. Open **Library → Characters** (click **Library** at the top right), then click **New character**, or click **Import** to bring in a card from a file. See [Creating and Editing Characters](../characters/creating-and-editing-characters.md).
5. Click **Conversation**, **Roleplay** or **Game** on Home. Or open your chats: click **Library** at the top right, pick **Chats** at the top of the sidebar, choose the **Conversation**, **Roleplay** or **Game** tab and click **New**.
6. The setup page opens in the new tab. Pick a character, then click **Start**. In Roleplay you can also pick a **Content rating**; it is optional.

What you see: the new chat opens, and you can write your first message.

If you have no connection yet, Marinara opens the add-connection window first.

Marinara does not include an online AI. Most people connect to an online service. You can also download **Sidecar**, the built-in model that runs on the computer Marinara runs on, with no API key. It is good for small helper jobs such as trackers, not for your chats. See [Sidecar Setup](../connections/local-model.md).

The first time you open Marinara, it asks for your age and your language. A short guided tour starts after that. See [The First-Time Tutorial](tutorial.md). Its last card offers the [introduction to AI roleplay](tutorial.md#play-the-introduction-to-ai-roleplay), which helps you make your first character and chat. You can also start it later from **Things to try** on Home. Stuck on a step? Ask Professor Mari, the built-in assistant: [Professor Mari, Your In-App Assistant](professor-mari.md).

### Confirm your age and accept the terms

Marinara Engine is for adults only. Before anything else, it asks whether you are 18 or older and shows the terms of use. An install from before this screen asks after its update.

1. Under **Are you 18 or older?**, click **Yes**. Marinara asks this once and never again on that install.
2. Read the main points. The links open the full **Terms of use** and the **Privacy policy**.
3. Click **Accept**. If the terms change later, Marinara may show them once more.

The server keeps both answers, so your other browsers do not ask again, on any device. The app on each phone asks once for itself. On a server that several people use, one answer counts for all of them.

**No** closes the desktop app and the Android app. A browser and an iPhone show **Marinara Engine is for adults only** instead, and you close the page or the app yourself. If you clicked **No** by mistake, close the browser tab or the app and open Marinara again.

### Choose your language

Then a new install shows the languages, each by its own name. If Marinara has your device's language, it is already selected.

1. Pick a language.
2. Click **Continue**. Every language except English is downloaded once, so this step needs an internet connection.

If the download fails, click **Try again**, or click **Continue in English**. You can change the language later in **Settings → General → Language**.

## Finding your way around

Marinara has two fixed places, and they stay put whatever theme you use:

- **The top bar.** On the left, the Marinara logo, which takes you Home (it lights up when you point at it), and a tab for each chat, character or page you open. On the right, the **+** button (Search, or <kbd>Ctrl</kbd>+<kbd>K</kbd>, <kbd>⌘</kbd>+<kbd>K</kbd> on a Mac) finds or opens anything: a chat, a character, a regex script, a background, a setting, a guide, or a question for Professor Mari (see [Search](search.md)). After it, the pancake button 🥞 (**AIO**, short for All-in-one) shows the prompt a chat sends (see [AIO](../prompts/prompt-viewer.md)). Next come **Docs** for these guides, **Chat settings** while a chat is open, and **Library**, which opens the sidebar on its Library view. While the sidebar shows, the button is lit (on Chats too) and hides it when you press it again. To dock the sidebar on the left instead, see **Library side** in [Appearance settings](../appearance/appearance-settings.md); **Library** then moves to the left of the top bar, next to the logo.
- **The sidebar** on the right, with a **Chats | Library** switch at its top. **Chats** lists your chats under the **Conversation**, **Roleplay** and **Game** tabs (see [Managing Your Chat List](../chats/managing-chats.md)). **Library** lists **Characters**, **Personas**, **Lorebooks**, **Presets**, **Chat setups**, **Regex scripts**, **Connections**, **Agents**, **Custom tools** and **Assets**, then **Settings** and **Extensions**. Pick one to open its page in the middle.

While the Engine works on something you are not looking at, a **Working** chip appears in the top bar, left of **+** (on a phone, a round button with a number). Click it to see what runs and with which model:

- pictures and videos being made, including a whole sprite set (one row with how many run and how many wait for their turn)
- add-ons such as Noodle writing with a model, for example a scheduled timeline refresh
- the built-in model busy with work beside your reply, with **Your reply is waiting for it** when a reply waits behind that work
- a character writing to you on their own, and past days of a chat being summarized
- picture reading for search, files made searchable by page, lorebook vectorizing and memory updates after a reply
- model downloads, automatic backups, add-on installs and Marinara Engine updates

Pictures and videos have **Stop**, and picture reading has **Pause**. Rows about a chat have **Open**. Work that ends within two seconds never shows. The chip goes away when nothing runs.

On a computer you can also show two pages side by side. See [Split view](tabs-and-drafts.md#split-view-two-pages-at-once).

On a phone or tablet, the logo at the top left takes you Home, and **Library** (the stack button) at the top right. Library slides the sidebar over the page on its Library view, and closes it when you tap it again, also from **Chats** (with **Library side** set to **Left**, the button sits next to the logo and the sidebar slides in from the left), with the same **Chats | Library** switch at its top; its Library view has **Settings**, **Docs** and **All tabs** at the bottom. Tap the title in the top bar to search, and the number button to see your open tabs. See [Tabs, Split View and Unsaved Changes](tabs-and-drafts.md) and [Touch gestures](../chats/messages.md#touch-gestures).

## The Home screen at a glance

Home shows when no chat is open. At the top are a greeting, the version number and **Conversation**, **Roleplay** and **Game**, which each start a new chat in that mode. With no model set up yet, **New connection** opens the **New connection** window. **Professor** opens Professor Mari in her own tab, an installed app (such as Story Writer) adds a button here too, and **Widgets** chooses which cards show below.

**Continue panel (very wide screens).** On a screen of about 2560 pixels and up (measured on the page itself, so each side of a split view counts on its own), the widgets keep Home's usual width, each as tall as its content, and a **Continue** panel sits right beside them, the two centred on the page together. The panel holds the latest turns of your last Conversation or Roleplay chat, a reply box that sends into that chat (click **Send** or press <kbd>Ctrl</kbd>+<kbd>Enter</kbd>), **Open chat**, **Open beside** (opens the chat on the other side of a [split view](tabs-and-drafts.md#split-view-two-pages-at-once)) and **Also waiting for you**, your other recent chats. **Hide panel** puts it away; **Show panel**, next to **Widgets**, brings it back. Below that width Home is unchanged.

In the classic layout (switched off under **Settings → Appearance → Theme → New layout**), Home looks like a web browser instead, with tabs, a search bar and bookmarks for **Discord**, **Support**, **Credits**, **Documentation**, **Tutorial**, **FAQ**, **Achievements** and **Widgets**.

## Choose a chat mode

You pick a mode when you start a chat.

- **Conversation**: a plain AI chat, styled like a messaging app. See [Conversation Mode: Getting Started](../conversation/getting-started.md).
- **Roleplay**: a story with one or more characters. The app keeps track of the scene, such as place and time. See [Roleplay Mode: Getting Started](../roleplay/getting-started.md).
- **Game**: a single-player game. The AI acts as the Game Master who narrates the story. You get a group of companions (a party), dice rolls, maps and quests. See [Game Mode: Getting Started](../game/getting-started.md).

## Home widgets

Widgets are small cards you can show, hide and move.

1. Click **Widgets** on Home. **Settings → General → Home** opens. It lists widgets under **Built-in**, **Agents** and **Personal**.
2. Turn a widget's switch on or off to show or hide it. A widget you show again goes to the first free place on Home.
3. To move a widget, drag the handle in its top-right corner on Home. On a computer, the handle appears when you point at the widget.

Your layout is saved in this browser. Personal widgets also have buttons to edit or delete them. In the classic layout, **Browser chrome** at the bottom of the Widgets window has one switch: **Show URL bar** shows or hides Home's search bar on a computer.

Professor Mari can make a personal widget for you if you ask her. Installed agents can add widgets too.

## Reference: built-in widgets

Each widget has one name: the title of its card on Home, which is also its switch in **Settings → General → Home**. The small line above a card's title only sets the mood.

| Widget | What it does | Shown at first |
| --- | --- | --- |
| **Professor Mari** | **Ask Professor Mari** opens her chat. | Yes |
| **Recent chats** | Your latest chats. Click one to reopen it. Empty: **Your chats will show here**. | Yes |
| **Things to try** | The next three small things to try, one feature each. When you've tried them all, or turn tips off, it shows **Documentation**, **Replay the welcome tour** and **Read FAQ** instead. See [Things to try](#things-to-try). | Yes |
| **What's new** | The version you're running, **See what's new** and **Read release notes**. | Yes |
| **Community** | Links to **Discord**, **Support** and **Credits**. | Yes |
| **Character library** | A fresh selection of your characters each day. | No |
| **Agents to try** | Agents you have not installed. **Browse agents** opens the catalog. | No |
| **Character of the day** | One character from your library, with **Start a chat** and **View character**. | No |
| **Clock & calendar** | Today's date and time. | No |
| **Achievements** | Your latest and closest achievements. Needs the Achievements setting on. | No |

## Things to try

The **Things to try** widget suggests the next three features to try. Each task builds on the one before it: a gallery picture becomes a sticker, and the sticker gets sent in a chat.

It starts with the **Core** trail, the first things a new user needs: add an AI model with **New connection**, find a character (browse online or import a card file), make a persona, start a Conversation and a Roleplay chat, swipe to another reply, edit a message, and find things with search. If you're coming from SillyTavern or Character.AI, **Coming from SillyTavern or Character.AI? Bring your data** shows from the start; it is optional, so skip it if it isn't for you. Once you have made a character of your own, **Find a character** is no longer suggested, and once you are chatting, neither is the SillyTavern import; both stay in **See all**. Starting a Game opens the **Game mode** trail, and adding Home widgets and saving a Chat settings layout are in **Your workspace**.

- Click a task to open the spot in the app. A search task opens search, a Start task starts that chat's setup, and the widget task rings the **Widgets** button. If a task has no spot, its guide opens at the section that explains it; on a phone or tablet, swiping and editing open the touch gestures.
- Click the check to mark it done, or the cross to skip it. A skipped task never shows again.
- Most tasks tick themselves when Marinara sees you've done them, such as a chat in that mode, a swipe or an edit, or a sticker label. Tick the others yourself.
- **See all**, at the foot of the card, lists every task by trail, with **Show me**. Until the Core trail is done, its button counts only Core, for example **See all (3/10 to start)**. A trail's tasks show once the tasks they build on are done. Trails under **Only in this layout** cover features of the new layout. A phone-only task, such as swiping the top bar, shows only on a phone or tablet. Things to try covers the main features; the Docs cover the rest.
- Finishing a trail unlocks its **Explorer** achievement. Optional tasks aren't needed for it.

The widget follows **Feature tips** in **Settings > General > Confirmations & help**. With tips off, it shows the guide links. Progress is saved in this browser.

### AI basics and Deep dives

**See all** has two more tabs:

- **AI basics**: a short tour for people new to AI. It explains what a model is, the kinds Marinara uses, tokens and context, characters, personas and lorebooks, and helps you set up a model if you want to (you can skip that step). It ends with Professor Mari. It's offered on the welcome tutorial's last card. If you skip the tutorial, a small window asks once later, after you set up your first Main model. See [AI Basics](ai-basics.md).
- **Deep dives**: settings where the choice isn't obvious, and features few people find, such as CSS in a card's **Creator notes**. Groups you use most are listed first. Only **Got it** on a deep dive's card ticks it; a row has no tick of its own.

Each one opens its guide at the passage that matters, highlighted, with a card under it that explains it in plain words. Click **Got it** to tick it; in AI basics this opens the next stop. Once you finish the Core trail, the widget's last row suggests a deep dive. Finishing AI basics or a group of deep dives unlocks an **Explorer** achievement, and finishing every deep dive unlocks one more. The offer window also follows **Feature tips**.

## Where to get help

- Ask Professor Mari on the Home screen.
- Open **See all** in the **Things to try** widget, then **Read FAQ**, for quick answers.
- Click **Docs** in the top bar for the in-app guides.
- Click **Discord** in the **Community** widget to reach the community, or **Support** to back the project.

If something is broken, see [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

## Related guides

- [Marinara Engine Installation](../INSTALLATION.md)
- [Connecting to an AI Provider](../connections/connecting-to-a-provider.md)
- [Creating and Editing Characters](../characters/creating-and-editing-characters.md)
- [The First-Time Tutorial](tutorial.md)
- [Tabs, Split View and Unsaved Changes](tabs-and-drafts.md)
- [Professor Mari, Your In-App Assistant](professor-mari.md)
