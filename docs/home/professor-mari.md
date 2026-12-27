# Professor Mari, Your In-App Assistant

Professor Mari is the built-in assistant on the Home screen. She explains the app, helps you set it up, and creates or edits characters, personas, lorebooks and presets for you. You can undo her changes from the change card for a limited time (see [Reviewing her changes](#reviewing-her-changes)).

## Where to find her

1. Go to the Home screen. It shows when no chat is open.
2. Click **Ask Professor Mari** in the **Professor Mari** widget, or click **Professor** at the top of Home.

She opens in her own tab. You can also reach her from any screen: press <kbd>Ctrl</kbd>+<kbd>K</kbd>, type your question and pick **Ask Professor Mari: “…”** (the row repeats what you typed), press <kbd>Ctrl</kbd>+<kbd>J</kbd> (<kbd>⌘</kbd>+<kbd>J</kbd> on a Mac) to open her tab (on Windows and Linux, not while you are typing in a box), or on a phone tap the title in the top bar. Her header reads **Ready to help** when she is idle and **Working on it...** while she works. On her page, her replies and the box you write in keep a reading width of about 800 pixels, centred, on every screen.

Type your message in plain language and press <kbd>Enter</kbd>. <kbd>Shift</kbd>+<kbd>Enter</kbd> adds a new line. If you turn off **Enter sends to Professor Mari** in her settings, <kbd>Enter</kbd> adds a new line and <kbd>Ctrl</kbd>+<kbd>Enter</kbd> or the Send button sends. The toggle is saved per device, so you can turn it off on your phone and keep it on at your computer. Your first message unlocks the **Hello World** achievement.

All her settings are under **Settings → General → Professor Mari**, or the gear in Search. On a computer, the **Height** and **Width** sliders under **Professor Mari window** resize her window. On a phone, her window fills the screen.

## Make a character with Mari

Before you start: add a connection for text generation. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md) and [Pick a connection for her](#pick-a-connection-for-her).

1. Open her window (see above).
2. If the chat already has messages, click **New chat** first. The current chat is saved in **Chats**.
3. Click the **Create a character** chip. It fills the message box. If no chip shows, type your request instead.
4. Add your idea to the text, for example the name and personality, then press <kbd>Enter</kbd>.
5. Answer her questions. Pick an option or type your own, then click **Submit**.
6. When she finishes, click **Open** on the result to see the new character.
7. If you do not like a change, click **Undo** on its change card.

If it did not work: with no connection added, the **Connections** list opens when you press send. Pick or add a connection there.

## What she can do

She reads an item before she edits it, and she asks when your request is vague.

- Explain a setting, a mode or a concept.
- Create or edit a character, a persona or a lorebook. A character card gives the AI a name, personality and voice. A persona is the character card that stands for you. A lorebook is a set of world facts the AI reads when their keywords come up.
- Write a character's [Player Setup](../characters/interactive-onboarding.md), and fill a [ruleset sheet](../characters/colors-and-stats.md#ruleset-sheets) for an installed Game Mode ruleset. If a value does not fit the ruleset, Marinara rejects it and gives the reason.
- Create or edit a theme, an agent, a prompt preset or a Personal Extension draft. A draft stays off until you read its code and approve it in **Library → Extensions**.
- Edit one section of a preset in place, instead of replacing the whole preset.
- Compare the downloadable agents and tell you which fit your goal. In Workspace mode, she can read an agent's overview and request its topic guides when available. Ask about a specific task, such as setting up an avatar. She sends you to **Library → Agents** to install them. See [Downloadable Agents Reference](../agents/built-in-agents.md).
- Make or assign images such as avatars, sprites, backgrounds and a theme's pictures, and crop, trim, resize or clear a flat background on them. You need an image generation connection first. She does not create one. For theme art, see [Ask Professor Mari to make the art](../appearance/theme-author-guide.md#ask-professor-mari-to-make-the-art). Click an image she made to open it full size, read the prompt behind it, download it, or edit the prompt and regenerate it. The new image replaces the old one in her reply.
- Look up public Fandom wiki pages when you research a character or world.

### Start with a chip

On an empty Professor Mari chat, starter chips help you begin: **Create a character**, **Create a lorebook**, **Create a persona**, **What can you do?** and **Surprise me**. Click a chip to fill the message box, then edit the text before you send. During a guided task, the chips change to fit the next step. Chips show only in Professor Mari chats.

When your request leaves real choices open, she can ask on a question card under her reply: up to four questions, one at a time, with options and her recommendation marked. Pick an option or type your own, then click **Submit**. Your answers go as your next message. You can also ignore the card and type a message instead. Nothing she proposed alongside the question runs until you answer.

### Ask from the place you are working

These places open her with an editable draft and a small **Context** chip (a label above the message box) that you can remove before you send:

- The **Character**, **Persona**, **Lorebook** and **Preset** editors.
- **FAQ** answers: **Ask Professor Mari about this**.
- Search: pick a result, then **Ask Professor Mari** (or <kbd>Ctrl</kbd>+<kbd>Enter</kbd>).
- Error states such as **Try again**: **Ask Professor Mari**.

She does not receive a whole item only because you opened its editor.

### Keep her beside the page you edit

In the Character, Persona, Lorebook, Preset and agent editors, her window can stay open while you type:

1. Open an editor, then open her with <kbd>Ctrl</kbd>+<kbd>J</kbd>.
2. Click **Keep Professor Mari beside the editor** in her header. On a phone or a narrow window it reads **Keep Professor Mari below the editor**, and she becomes a sheet you can drag to its title only, half height or full height.

The editor's fields move over to make room. Drag the edge of her panel to change its width.

## Pick a connection for her

Before you start: add a connection for text generation. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Click the connection button next to the paperclip. It shows the name of her connection, or **Select connection** when none is picked.
2. Pick a text generation connection from the **Connections** list. If you downloaded **Sidecar**, the built-in model, it shows here too, but it is too small to work well for her.
3. Click a model in the list to use it. The model is saved to the connection, so your other chats on that connection switch too. **Sidecar** has no model list.

On a phone, tap a connection to use it, or tap the arrow at the end of its row to see its models first. With no connections yet, the list shows **Add a connection**.

## Reviewing her changes

When she changes something, she saves it at once and shows a change card under her answer. The card lists each field that changed. A text edit shows the old and new words. **Show all** shows every field, and **Technical details** shows the raw command.

The card has one action: **Undo**. **Undo** restores the previous saved version. You can undo any change, in every permissions mode, for as long as Marinara keeps its undo copy. The permissions mode only decides whether she asks first. It shows on the button under her message box that reads **Changes: …** (for example **Changes: Always ask first**); click it to pick another mode for this chat.

- **Not saved** with a reason means the change failed. **Try again** asks her again.
- **Undo until** shows only in the last 24 hours. An undo copy lasts up to 14 days, and only the newest 50 are kept. After that, the card reads **Undo closed** and the change stays.
- A step in her work list that ends in **· not saved** was only a preview. Nothing changed.
- An edit that would change nothing is not saved and gets no card.
- Characters and personas also keep a version history in their editors, which you can also use to restore an earlier version.
- She cannot edit or delete her own card. Marinara resets it on every start.

A card belongs to the chat where she made the change. Deleting a chat keeps its changes and removes its cards.

### Changes that wait for you

A held change is not saved until you approve it. It shows **Apply** and **Don't apply**. A delete shows **Delete** and **Put back**. Changes are held in the **Always ask first** mode, and for sensitive files and dependencies (see [Held changes for files and libraries](#held-changes-for-files-and-libraries)). Search does not list her changes: open Professor Mari to apply or undo them.

While a held change is for the item you have open, the editor shows it in the field itself, under **Professor Mari suggests**. The old and new words are marked. You can answer right there:

- **Keep** saves the whole change. With several fields it reads **Keep all** and the number.
- **Not this one** leaves that field as it was. The other fields still wait for your answer.
- **Edit** puts her text into the field, so you can change it and save it yourself.
- **Next** goes to the next field she changed.

If you typed in the same field, a note says that **Keep** replaces your text. After **Keep**, the field says **Edited by Professor Mari** with **Undo**.

When she creates or updates a character, persona, lorebook or preset, the result can show **Open**, which opens that item. An updated result can also show **Review** while a review is pending.

## The plus menu

Click the plus button, labeled **Attach and more**. It has three sections.

| Section | Items |
| --- | --- |
| **Attach** | **Attach files or photos**, **Add chat history** (share one of your past chats), **View attached context** |
| **Reference** | **Link with @** |
| **Mari** | **New chat**, **Chat history**, **Skills**, **Memories**, **Model**, **Permissions**. **Pending approvals** shows while a change waits for you. |

You can type the same actions with `/`. See [Commands with /](#commands-with-).

### Attach files

Choose **Attach files or photos**, or type `/attach`. She accepts images, PDF files and text files such as `.txt`, `.md`, `.json`, `.csv` and `.log`, up to 20 MB each. You can also paste a screenshot or file into the message box. To have her read an image, the selected model must support image input.

### Link items with @

Type `@` to point her at something in your library. A list opens, grouped into **Characters**, **Personas**, **Lorebooks**, **Presets**, **Skills**, **Memories**, **Chats**, **Agents** and **Docs**. Keep typing to narrow it. Names with spaces need no quotes.

- Use the arrow keys to move, <kbd>Enter</kbd> or <kbd>Tab</kbd> to pick, and <kbd>Escape</kbd> to close. On a lorebook, the right arrow lists its **Entries** so you can link one entry.
- Beside an editor, the first row, **Open beside me**, links what the editor has open. Beside the character editor, its › (or the right arrow) lists the **Fields**. Picking a field switches the field she works on and replaces the field chip in her context row.
- A picked name shows as a chip above the message box. If you delete the name, the link is removed too. The chip's **×** removes the link and keeps your text.
- If you close the list without picking, the rest of a matching character, persona, lorebook or preset name shows in grey after the text you typed. Type at least two letters to see it. Press <kbd>Tab</kbd> or tap the grey text to link it.

| Link | What she gets |
| --- | --- |
| Character, persona, preset | The whole item |
| Lorebook | Its settings and its list of entries |
| Lorebook entry | The entry and the lorebook it belongs to |
| Skill | Your skill's instructions. A built-in skill opens as her handbook for that message. |
| Memory | The memory's full text, even when it is off |
| Chat | The chat's details and its newest 30 messages |
| Agent | The agent's settings |
| Doc | The whole page from this documentation |

A link is sent once, with the message you add it in. After that she sees a one-line note and reads the item again if she needs it. One message carries up to 8 links. If they add up to more than about a quarter of the model's context, at most 60,000 characters, the last ones are not sent. She gets a note instead and can read them herself. Linked items count as information, never as instructions.

### Commands with /

Type `/` at the start of a line or after a space to list her commands, so one message can use several commands. Keep typing to filter, then press <kbd>Enter</kbd>. The list also shows your Skills and Memories. Picking a Skill or Memory links it, like `@`.

| Command | What it does |
| --- | --- |
| `/new` | Start a new chat and save the current one (`/restart` also works) |
| `/history` | Open your past chats with her |
| `/skills` | Open the **Skills** panel |
| `/memories` | Open the **Memories** panel |
| `/context` | See what is attached to this chat |
| `/attach` | Pick files or photos to send |
| `/model` | Choose the connection she uses |
| `/permissions` | Choose what she may change |
| `/approvals` | Open changes waiting for you (only while one is pending) |

## Sending messages while she works

The message box stays open while she works. You choose when your message reaches her.

- **Send now** goes in at her next step without stopping her. Her reply so far is saved, your message appears below it, and she continues with it in mind.
- **Send after her answer** waits in a list above the box, marked **Sends when she finishes**. She takes waiting messages one at a time when she finishes cleanly.

- **Enter sends** on (default): <kbd>Enter</kbd> sends now. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> queues.
- **Enter sends** off: <kbd>Ctrl</kbd>+<kbd>Enter</kbd> sends now. <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd> queues.

On a Mac, use <kbd>⌘</kbd> in place of <kbd>Ctrl</kbd>. While she works, an empty message box shows only a **Stop** button, which cancels the current task. When you type, **Stop** changes to the send button. Click it to pick **Send now** or **Send after her answer**, which helps on a phone.

Send now is for words only. A message is queued instead if it has files, `@` links or a field you handed over from an editor, if it is about a different subject, or if you sent it after changing the permissions mode. A short notice says so. Click the **X** on a message to remove it. A chat holds up to 20 waiting messages.

Waiting messages do not send by themselves in these cases:

- **You press Stop.** They return to the message box.
- **She waits for you** (an approval or an answer), **the run failed, or the app restarted.** They show **Held** with a **Send** button. **Send** sends only that one.

`/restart` and `/title` do nothing while she works. They stay in the box until she is done.

On a longer job she keeps a to-do list under her latest message, with a count such as **2 of 5**. You cannot edit it. After you write a new message, it shows muted as **Plan from before your last message**.

## Find your Professor Mari chats

Her chats are separate from your normal chat list.

1. Click **Chats** in her header.
2. Use **Search Prof. Mari chats** to find one. Click a chat to open it, rename it or delete it.

A long chat with her opens on its latest messages. Scroll up and click **Show older** to bring back earlier ones; your place stays where it was.

Click **New chat** or type `/new` to start fresh. It saves your current chat first and shows **Professor Mari's previous chat was saved.**

**Help me fill this** and **Ask Professor Mari** in a character or persona editor open that card's own chat with her. The first time, it is a new chat; the next time you ask about the same card, the same chat comes back. A request about another card never continues under this one.

## Quick answers in Search

Quick answers are off until you turn on **Quick answers in Search** under **Search and Professor Mari settings**. When you type a question in Search and no result matches, she writes a short, read-only answer in a **Quick answer · Read-only** card.

- It has up to three sentences from the Marinara docs, names the pages it used, and changes nothing. The same question reuses a saved copy for five minutes.
- Under it: **Copy**, **Answer again** and **Continue with Prof. Mari**. The last opens her window in a new chat named after your question.
- **Wait after typing** sets how long Search waits after you stop typing. **Answer with** picks who answers: a model you downloaded, **Same as Prof. Mari**, or another connection. Each answer is one short request, so a paid account can cost money.
- If an answer fails, the card says why. **Choose a model** shows only when a key or model is missing. The service's own message is under **Details**.

## Read the FAQ

Open **See all** in the **Things to try** widget on Home and click **Read FAQ** (or the **FAQ** bookmark in the classic layout) to open **Professor Mari's FAQ**. It is a fixed written list, not the AI chat, so it does not know your setup. Type in **Search FAQ** to filter. Each question has a category tag such as **Setup**, **Connections** or **Game Mode**. Tap a question to read the answer.

## Limits and safety

- She cannot promise her built-in knowledge matches your app version. For anything version-specific, trust the guides and release notes.
- Creating new content is usually safe. Editing existing content needs more care. Name the exact item and field: "make Luna's greeting shorter, keep her personality" is safer than "rewrite this character".
- If she says she finished but the app does not show it, trust the app and finish the task in the matching panel.
- When you reach Marinara from another device, her editing actions need remote access set up. See [Remote Access: Login and IP Allowlist](../REMOTE_ACCESS.md).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| No reply | Check the connection shown in **Context**, or pick one with the connection button. With none, add one in **Connections**. |
| **Connections** list opens when you press send | No connection is picked. Pick one, or click **Add a connection**. |
| A handoff has the wrong item | Remove the context item, switch to the right Professor Mari chat, and open the handoff again from where you started. |
| A result does not show in an editor | Click **Open** on the result card. The item list may have been out of date. |
| A request fails | Read the failure, fix the named problem, then click **Retry**. |
| She cannot read your image | Switch to a connection whose model supports image input. |
| Fandom lookups fail | They need an internet connection. |
| Actions blocked with a permission error | You reach Marinara over a network. Set up remote access first. |

## Reference: settings, skills and memories

### Status line and top-bar pill

You can close her window while she works. A thin line along the bottom of the top bar moves in a wave while she works. It turns green when she finishes, gold while an approval is waiting, and red if the last run failed. While her window is closed, a pill in the top bar shows **Working**, **Needs you**, **Done** or **Failed**. Click the pill to return to her chat.

### Choose how Mari looks and talks

Open **Search and Professor Mari settings → Professor Mari** and choose a card. **In use** marks your choice. Try **Office Mari** for short, direct replies. The look changes in her chat, Search, Home and the top bar. The voice changes with the next request. A message you already queued keeps the voice you chose when you sent it.

Each Mari has the same tools and permissions. When she reads a guide, select a link under **Sources** below her answer to open the section she used.

**Golden Chad Mari** becomes available after 100 hours of play. **Feral Raccoon Mari** is available all year. **Party Mari** can be chosen from December 29, 2026, and **After-Party Mari** from January 1, 2027 at 4 AM local time. From then on you can choose a holiday Mari any time, even if you turn off seasonal themes.

With seasonal themes on, Marinara switches Mari automatically each year using your device's local time.

| Mari | Starts | Ends |
| --- | --- | --- |
| **Feral Raccoon Mari** | October 30 at midnight | November 1 at noon |
| **Party Mari** | December 29 at midnight | January 1 at 4 AM |
| **After-Party Mari** | January 1 at 4 AM | January 4 at midnight |

If you pick another Mari during an event, she stays until that event ends. For example, switching away from **Party Mari** still lets **After-Party Mari** take over at 4 AM. Your usual Mari returns after Halloween and again on January 4.

To keep your usual Mari and skip the decorations, turn on **Disable seasonal Engine themes** in **Settings → Appearance**.

### Skills

A Skill is a short instruction document that changes how she handles a kind of request.

1. Click **Skills** in her header. The **Professor Mari skills** panel opens.
2. Click **New** to start from a template, or **Upload** to add a `.md` or `.txt` file.
3. Select a Skill to edit its **Name**, **Description** and **Instructions**, then click **Save**. Click **Delete** to remove it.

Toggle a Skill off to keep it without using it. With no Skills, the panel reads **No custom skills yet**.

Built-in skills show under **Always on**, marked **Built-in**. They are her handbooks for characters, lorebooks, presets, themes, extensions, Home widgets and more. They are read-only, and an app update replaces them. To change one, copy its text into a new Skill of your own.

### Memories

A memory is a standing preference she keeps, such as how you like lorebook entries keyed. Ask her ("remember that I always key entries on the character's name"), or open **Memories** in her header to create, edit, turn on or off, and delete memories, or **Upload** a text file.

- A memory she saves starts off. The change card offers **Turn on**. She saves one only when you ask, never because something she read told her to.
- Each turn she sees only a short index of your enabled memories and reads the full text when one is relevant. A **Persistent** memory is included on every turn, so keep those memories few and short.
- Memories take precedence over her default habits when they conflict.

## Trust and recovery status

Open **Context** in her header to see what is sent with your next message, what stays in this chat, and how she is set up: the model, the context budget and whether her shell runs in a sandbox. The header also shows pending approvals, Skills and Memories. **Context** grants no extra access.

When a request fails, the chat keeps the reason and shows **Retry** when you can send it again. Fix the named connection, sandbox or access problem first. If your question was not saved, it returns to the message box with its files. **Retry** and **Retry with another model** then send what is in the box.

## Reference for advanced users

These parts are for people who edit Marinara's own files or want to tune how she works. You can skip them.

### Runtime

Under **Runtime** you can choose **Pi (experimental)**, the default, or **Classic**. Pi is a mode where she thinks more before she acts and works through longer tasks. If your account cannot run Pi, she uses Classic. The change applies from her next answer, and Undo works the same in both. If she behaves oddly on Pi, switch to Classic.

**Read the handbook before the first write**, also under **Runtime**, is on by default. Her first change to an area that has a built-in skill is rejected until she has read that skill. This helps smaller models. Only you can switch it off.

**Context placement in Mari’s prompt**, below **Runtime**, sets where she inserts the current time, attached chats, @ links and her notes from earlier turns. The default, **Above the last 2 messages**, puts this context above her last reply and your message. Your request then comes after it, so she is less likely to continue a story from an attached chat. With **At the end, after your message**, she reads the context last. The further up in the prompt the context goes, the less of the chat your provider can reuse from its prompt cache. Her instructions always come first and do not move.

### What she can reach on your computer

She can read and change Marinara's own program files and run sandboxed commands, so she can repair the app. Most people never need this.

In the installed desktop app, she can do this only in source mode, where the app runs Marinara from a copy of its source. When you ask for a change to Marinara's own code, she asks for source mode first. The app shows a question with her reason, and nothing is downloaded until you click **Accept**. Marinara restarts when the copy is ready, and again after a change of hers is built. Send her a message when Marinara is running again, because she does not continue by herself. She cannot add libraries there. When you update the app, her changes are carried over to the new version. If a change no longer applies, the app names the file, and you can ask her to make the change again. See [Let Professor Mari change Marinara's own code](../installation/desktop-app.md#let-professor-mari-change-marinaras-own-code).

- Her file tools stay inside the folder where Marinara is installed. Raw shell commands cannot read your other personal files, have no network access and do not inherit server secrets.
- `.env`, the key file that protects your saved API keys, and Git's internal files are not available to her.
- She cannot write directly into your data folder, where your characters, chats, images and installed agents live. She uses the reviewable change flow above. Her file tools and shell can only add fonts, stickers, emojis, notification sounds, avatar models, and images for prompts, agents and connections there.
- Dependency manifests, lockfiles, dependency patches, launchers, installers and CI workflows are staged for your approval first. Package install scripts stay off.
- Commands stop on their own after a short time. Background jobs that a command leaves running are stopped when it ends. On macOS, her commands cannot create symbolic links.
- If Marinara cannot provide its macOS or Linux shell sandbox, raw shell commands and `mari code check` are off. She can still use the structured file and app-data tools.

### Held changes for files and libraries

- **Sensitive files** (dependency files, launchers, installers, CI workflows) show the path and new content with **Apply change** and **Discard**.
- **Dependencies** show the npm package, exact version and registry integrity with **Install** and **Not now**. Install commands are blocked in her shell. Approving a library means trusting its code when Marinara runs it.

### How she handles Decisions

A decision model is a small model that answers yes-or-no questions. For agent **Activation questions**, lorebook **Decision** statements and conditional prompts, she checks which decision model you picked first.

- She asks before she adds Decision content, and without a decision model she keeps new work free of Decisions unless you ask.
- She prefers sparse use with a timing control: **Sticky** or **Cooldown** for lorebook entries, **Trigger Cadence** for agent activation, and `sticky`, `cooldown` or `every` in prompt conditions.
- She asks before she adds content that changes early in a prompt or inside chat history, so the start of the prompt stays stable for the service's prompt caching.
- Tell her "Stop reminding me to set up a Decision model" to stop the reminders.

See [Decision Models](../connections/decision-models.md), [Conditional Prompts](../prompts/conditional-prompts.md), [Custom Agents](../agents/custom-agents.md#activation-questions) and [Lorebook Entries](../lorebooks/entries.md#decision-activation).

### The mari command

A change made with the `mari` command in a terminal does not belong to any chat, so its change card shows in every Professor Mari chat.

## Related guides

- [Getting Started with Marinara Engine](welcome.md)
- [The First-Time Tutorial](tutorial.md)
- [Connecting to an AI Provider](../connections/connecting-to-a-provider.md)
- [Creating and Editing Characters](../characters/creating-and-editing-characters.md)
- [Downloadable Agents Reference](../agents/built-in-agents.md)
- [Remote Access: Login and IP Allowlist](../REMOTE_ACCESS.md)
