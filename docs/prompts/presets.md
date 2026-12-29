# Preset Editor and Prompt Manager

A preset is a saved blueprint for the prompt, the text Marinara sends to the model for each reply. It decides what goes in and in what order: your instructions, the character card, your persona, the chat history, lorebook entries and more. Use the **Preset editor** to build one, then assign it to a chat.

Presets build the whole prompt from Sections in **Roleplay** chats. **Conversation** and **Game** chats use a preset too, but only for one prompt text: its Conversation prompt or Game prompt (the **Conversation mode** and **Game mode** boxes in the editor), plus its **Parameters**. That is the **Preset** you pick when you start a Conversation. See [Conversation and Game chats](#conversation-and-game-chats). Presets need no API key, but you still need a working connection to send the prompt. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

## Assign a preset to a chat

A preset does nothing until a chat uses it. In a **Roleplay** chat, you can assign a preset in either of two places. To make your own preset, see [Create a preset](#create-a-preset).

From the **Presets** panel:

1. Open the chat.
2. In the **Presets** panel, find a preset row. On a computer, point at the row to show its buttons.
3. Click the chat button with a plus (**Add … to the active chat**). A check mark shows the preset is in use. Click the check mark to unassign it.

From **Chat settings**:

1. Open the chat, then **Chat settings**.
2. Find **Prompt preset** and pick a preset from the dropdown.

If the preset has variables, the **Configure preset variables** window opens. See [Preset Variables](preset-variables.md). Switching presets clears earlier variable choices.

## Create a preset

1. Open **Library → Presets**. The Library is on the right.
2. Click **New preset**. A new, unsaved preset opens as a page.
3. Type a **Name**. It is required. Add a **Description** if you want.
4. Click **Save** at the top. Nothing is saved before this. The preset opens in the **Preset editor** with the default prompt order.
5. Build the prompt under **Prompt order** on the left.
6. If you changed anything on the other tabs, click **Save** in the top right.

The **Sections** tab saves by itself: sections, groups and variables are saved as you edit them. On the other tabs, click **Save** after a change. **Revert** goes back to the last save. If you leave the editor with unsaved edits, Marinara saves them.

To export a preset, open the **⋯** menu at the top and choose **Export**. Marinara asks you to save first if you have unsaved edits. For a file SillyTavern can import, choose **Export for SillyTavern** in the same menu. See [Export for SillyTavern](#export-for-sillytavern). To delete it, open the **⋯** menu at the top and choose **Delete preset**. In the classic layout, export is the up-arrow icon (tooltip **Export preset**) and delete is the trash icon.

### Export for SillyTavern

**Export for SillyTavern** saves the preset as a SillyTavern chat-completion preset. Import it in SillyTavern's **AI Response Configuration** panel. The file keeps:

- the prompt order, each prompt's role, its on/off state and depth injections,
- the XML or Markdown wrapping, written into the prompt text. A group becomes an opening and a closing prompt around its prompts,
- the Character, Persona, World Info, Chat Examples and chat history markers, as SillyTavern's own markers,
- preset variables such as `{{POV}}`, filled in with the preset's default choice,
- temperature, Top P, Top K, Min P, the penalties and the assistant prefill,
- the regex scripts linked to the preset.

Markers SillyTavern has no place for, such as Chat summary, memory recall and agent data, are left out. **Export** (Marinara's own file) keeps everything.

## The Presets page

**Library → Presets** lists your presets in a table with **Description**, **Sections**, **Author**, **Default** and **Updated** columns. Along the top are **Import** (load a `.json` file) and **New preset**. **All** / **Defaults** narrows the list, **Tags** beside search shows only presets with the tags you pick (imported presets carry **Imported** and where they came from, such as **ST**), **List** / **Gallery** switches the view, and the sort menu offers **Recently edited**, **A to Z**, **Z to A** and **My order**. Click a preset to open it.

To organize presets:

- **⋯** at the end of a row (or right-click the row) has **Duplicate**, **Move to folder**, **Export**, **Export for SillyTavern**, **Select** and **Delete**. **Duplicate** makes an editable copy and opens it, which is how you customize a built-in preset. The default preset can't be deleted.
- Drag a row above or below another to set your own order. The sort menu switches to **My order**.
- **New folder** (the folder icon next to the title) groups presets. Drag a preset onto a folder, or use **Move to folder**.
- **Delete** moves a preset you made to **Recently deleted**, with **Undo** in the message that confirms it. Restore it there within 30 days. Deleting a built-in preset restores its defaults instead. See [Recently deleted](../chats/managing-chats.md#recently-deleted).
- **Select** (the check icon next to the title) lets you pick several presets, then **Move to folder**, **Export** (one `marinara-presets.zip`) or **Delete** them from the bar at the bottom.

Regex scripts have their own page, [Library → Regex scripts](../extending/regex-scripts.md), and so do custom tools, [Library → Custom tools](../extending/custom-tools.md).

## In the classic layout: the Presets panel

The panel has four tabs: **Prompts**, **Regexes**, **Tools** and **Chat setups**. Each tab has the same row of buttons at the top and a search box. On the **Prompts** tab, use **Add** to make a preset, or **Import / Export** to load a `.json` or `.zip` file or save presets as files. To move, export or delete several at once, click **More actions** (the three dots beside the search box), then **Select presets**; **Select all** ticks every preset the search shows. The **Regexes** tab holds your regex scripts; see [Regex Scripts](../extending/regex-scripts.md#manage-your-scripts). The **Tools** tab holds your custom tools; see [Custom Tools](../extending/custom-tools.md). The **Chat setups** tab holds your chat setups; see [Chat Setups](../chats/settings-profiles.md#the-chat-setups-tab).

- **Search presets** filters the list.
- The sort menu offers **Manual order**, **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** and **Fewest tokens**. The size counts only the text of enabled sections, which is what the preset always sends. Marker sections, such as the character, lorebook and chat history, are filled in per chat and are not counted. Each row shows the estimate. With **Manual order**, drag a row, or press <kbd>Alt</kbd>+<kbd>Up</kbd> or <kbd>Alt</kbd>+<kbd>Down</kbd> on a focused row. On a touch screen, press and hold a row to pick it up.
- **New folder** groups presets. Drag a preset onto a folder, and double-click or double-tap a folder to rename it. Folders can hold folders: see [Folders inside folders](../characters/library-organization.md#folders-inside-folders).

Each row shows the name, wrap format, section count and author. A **DEFAULT** badge marks the default. Click a row to open it.

## The preset editor's pages

The editor's left column lists the preset's pages under **preset**, and below them **Prompt order**, the list of its sections. Click a page or a section to open it on the right. On a phone, the editor opens on a list of the same pages; **Overview** is called **Details** there. In the classic layout, the pages are tabs along the top, and **Prompt order** is the **Sections** tab.

| Page | What it contains |
| --- | --- |
| **Overview** | Name, author, description, picture and wrap format. |
| **Mode prompts** | The mode prompts for Conversation and Game chats, and **Game story settings**. The classic layout's **Prompts** tab. |
| **Variables** | The preset's variables. See [Preset Variables](preset-variables.md). |
| **Prompts** | The mode prompts for Conversation and Game chats. |
| **Regex** | Regex scripts linked to this preset and the **Scoped regex default**. See [Regex Scripts](../extending/regex-scripts.md). |
| **Prompt order** | The prompt structure, built from blocks and markers. See [Sections and markers](#sections-and-markers). |

### Overview

- **Name** is the title in the **Presets** panel.
- **Description** is a short summary.
- **Wrap format** controls how sections are formatted (see [Wrap formats](#wrap-formats)).
- **Author** is an optional creator name, useful when you share a preset.
- **Tags** sort presets for the **Tags** filter on the Presets page. Type a tag and press Enter, or click a tag's **×** to remove it.

Two read-only cards show the **Sections** and **Groups** counts.

### Mode prompts

- **Conversation mode** is a text box for this preset's Conversation prompt. Leave it empty to use the built-in prompt.
- **Roleplay mode** is not editable here. Roleplay uses the prompt assembled from your **Sections**.
- **Game mode** is a text box for this preset's Game prompt. Leave it empty to use the built-in prompt.
- **Game story settings** brings a story style, violence and content boundaries to Game mode. See [Game story settings](#game-story-settings).

#### Game story settings

A preset can include a story style, violence level and content boundaries for Game mode, so you do not have to set them for every game. See [Story style, violence and content boundaries](../game/story-settings.md#story-style-violence-and-content-boundaries).

1. On **Mode prompts**, under **Game story settings**, turn on **Bring story settings to games that use this preset**.
2. Pick a **Story style** and a **Violence** level. **Follow rating** keeps each game's violence at its rating's default.
3. Optional: write **Content boundaries**, one per line.
4. Click **Save**.

When you pick the preset for a game, on the setup page or in **Chat settings → Prompt preset**, the game takes the preset's story style and violence. The preset's boundaries are added to the ones the game already has, so none of the game's own boundaries are removed. Later edits to the preset do not change games that already picked it. The setting is kept when you duplicate, export or import the preset.

## Edit Marinara's Universal Preset

**Marinara's Universal Preset** is the built-in preset, marked **Built-in** in the **Presets** panel. Open it and edit it like any other preset. Your edits stay when you update Marinara.

To undo your edits, put the built-in version back:

1. Open the preset and click **More** (the three dots) in the top bar. Once the preset differs from the built-in version, the menu has **Restore defaults**.
2. Click **Restore defaults**, then click **Restore defaults** again to confirm. Your saved and unsaved edits to the preset are replaced.

Deleting the preset from the **Presets** panel also restores its defaults instead of removing it, so chats that use it keep it.

When an update brings a new version of the preset, Marinara applies it only if you have not edited the preset. If you have, your edits stay, and **Restore defaults** replaces your preset with the new version.

The preset supplies prompt text but no generation parameters, so its **Parameters** page has no settings. Its older saved sampling, reasoning, formatting and token settings are ignored, and your connection settings, chat overrides and app defaults apply instead.

## Sections and markers

**Prompt order** is where you build the prompt. Sections are assembled from top to bottom.

1. Click **Add section**.
2. Pick **Prompt block**, a marker or an agent section. The list is grouped by what a section inserts, and the search box finds one by its name or description. **In preset** shows what the preset already has.

A **Prompt block** is text you write: system instructions, tone rules, anything you want in every prompt. A marker has no text of its own. Marinara fills it with live content from the chat when it sends the prompt.

| Marker | What it inserts |
| --- | --- |
| **Character info** | The active character card details. |
| **Persona** | Your active persona details. |
| **Chat history** | The chat messages. |
| **Recent history** | The newest chat messages, taken from **Chat history**. See [Split the history with Recent history](#split-the-history-with-recent-history). |
| **Chat summary** | The compiled chat summary. |
| **Older summaries** | The older summaries that **Semantic retrieval** recalls for a reply, taken from **Chat summary**. See [Move recalled summaries with Older summaries](#move-recalled-summaries-with-older-summaries). |
| **Dialogue examples** | The character's example dialogue. |
| **Lorebook marker (all)** | All active lorebook entries. |
| **Lorebook marker (before)** | Lorebook entries set to go before. |
| **Lorebook marker (after)** | Lorebook entries set to go after. |
| **Memory recall** | The memories [Memory recall](../agents/memory.md) finds for each reply. Without this marker, they go right before the chat history. |

A marker row shows a **MARKER** badge. You cannot type into most markers. Use **Lorebook marker (all)** unless you want to split lorebook entries into before and after.

Five rarer markers:

- **Current scene summary** and **Recalled scenes** place the summaries that advanced memory recall makes. Without a **Recalled scenes** marker, they appear before the chat history. See [Advanced Memory Recall](../agents/advanced-memory.md#preset-placement).
- **Others' Public summaries** places the other characters' public summaries in a group Roleplay chat in Individual mode with **Others' Public summaries** on. Put it next to **Character info** or **Persona** so that the character descriptions stay together. Without this marker, or with it hidden, they go right after the first system message. See [Group chats](../chats/group-chats.md).
- **Current wardrobe** places the note that says what each character is wearing in this chat. Without this marker, it goes right after the chat history. Hide the marker to leave the note out. See [Creating and Editing Characters](../characters/creating-and-editing-characters.md).
- **ID macro cards** places character cards that you pull into a prompt by typing a character's card ID in double braces. Without this marker, they go in the default position. See [Prompt Macros](macros.md).

Without an enabled **Dialogue examples** marker, non-empty example dialogue is added to **Character info** after the scenario, in the preset's wrap format. Add the marker to choose the placement. Marinara never includes it twice.

If your chat has active lorebooks but the preset has no lorebook marker, a warning says: "Add a lorebook marker when this preset should receive active lorebook entries." Add one so the entries reach the model. See [Lorebooks Overview](../lorebooks/overview.md).

If you have custom agents with "inject as section" turned on, the add menu shows **Agent sections**. Each inserts that agent's latest output, and you can add your own instructions around it.

### Edit a section

1. Click a section's name or arrow to expand it.
2. Change its **Name** or its role (**System**, **User** or **Assistant**).
3. For a **Prompt block**, edit the text. It supports [macros](macros.md).

Each change saves by itself.

The row's controls:

- **Duplicate** copies the section.
- The eye icon turns it on or off.
- **Delete** removes it.
- To reorder, drag the grip handle, use the up and down arrows, or long-press on a touch screen.

### Groups

A group wraps several sections in one container.

1. Under **Prompt order**, click **Groups**, then **New group**.
2. Click the group's name to rename it.
3. Expand a section and pick the group in its **Group** dropdown.

With **XML**, a group becomes one parent tag. With **Markdown**, it becomes one heading. Sections of one group that are not next to each other each get their own tag or heading. Deleting a group does not delete its sections. The sections stay, but they no longer belong to a group.

### Position and depth

Each section has a **Position** in its editor.

- **Ordered (in sequence)** places the section where it sits in the list. This is the normal choice.
- **Depth (from end of chat)** places it a set number of messages up from the end of the chat, using the **Depth** number. A depth of 0 goes after the last message. Use it for reminders the model should see near the newest messages. With **Post-processing messages** on **Merge same-role messages** (the default), a System section placed this way, or after **Chat history**, is sent inside the message it lands after, whether that is yours or the AI's.

## Wrap formats

**Wrap format** on the **Overview** page sets how each section is wrapped.

| Format | Result |
| --- | --- |
| **XML** | Each section is wrapped in tags. Groups become parent tags. This is the default. |
| **Markdown** | Each section gets a heading. Groups become higher-level headings. |
| **None** | No wrapping. Content is sent as written. |

XML suits most models. Try the others only if a model answers better without tags.

To send one **Prompt block** without its tag or heading, expand it and turn on **Send without wrapper**. A group's tag can still surround it, so to send the block with no tag or heading at all, also remove it from its group. Markers always keep their wrapper, and the switch is hidden when the format is **None**.

## Conversation and Game chats

These chats do not build a prompt from Sections. They use one mode prompt, taken from the preset's **Conversation mode** or **Game mode** box, or the built-in prompt when that box is empty. The **Preset** picker on the New conversation screen chooses it, and you can change it later in Chat settings. In **Chat settings**, the **Prompt preset** section has a **Prompt source** dropdown with your presets. It starts on **Default conversation prompt** or **Default game prompt**, or says **No presets available** when you have none. While a Conversation chat is open, the **Presets** panel has no button to add a preset to the chat.

Below the dropdown, a badge shows where the prompt comes from.

| Badge | Meaning |
| --- | --- |
| **Default** | The built-in prompt. |
| **Preset** | The chosen preset's prompt. |
| **Style** | The prompt of the selected GM prompt style. Game chats only. |
| **Custom** | A chat-local edit for this chat only. It overrides all the others. |

The text box shows the prompt in use. Edit it to make a chat-local copy. If your text matches the preset or default exactly, Marinara treats it as not customized. While a custom edit exists, a reset icon appears (tooltip **Reset to default prompt**).

Game chats add more controls. **Story style**, **Violence**, **Content boundaries** and **Rating guidelines** set what the game's story may contain. See [Change them during a game](../game/story-settings.md#change-them-during-a-game). Two more shape the prompt. **GM prompt style** replaces only the Game prompt, and a chat-local edit still overrides it. **Extra instructions** adds text to the Game prompt, up to 2000 characters, such as "Write in the style of Terry Pratchett."

## Order sections for prompt caching

Prompt caching lets a service reuse the start of a prompt it has already read, so long chats cost less and answer sooner. The service reuses the prompt only up to the first text that changed since the last message. So keep text that stays the same near the top, and put text that changes often late in the prompt. Billing and minimum cache lengths depend on the provider and model.

Text that often changes from one message to the next:

- **Recalled memories.** By default they come before the chat history, so when they change, the service can't reuse the cached history. To place them yourself, add a **Memory recall** marker to the preset. Drag it below **Chat history**, or set its **Position** to **Depth (from end of chat)** to put it inside the history. Replies follow memories more closely when the model reads them before the story, which is why they go before the history by default.
- **Recalled summaries.** Summaries that **Semantic retrieval** recalls change in the same way. An **Older summaries** marker moves them below the history. See [Move recalled summaries with Older summaries](#move-recalled-summaries-with-older-summaries).
- **Details that change during the story**, such as lorebook entries or agent sections. Put them between **Chat history** and **Recent history**. See [Split the history with Recent history](#split-the-history-with-recent-history).
- **Decision blocks and preset variables.** A changed decision branch, or a variable value that a decision changes, stops reuse from that point on. An unchanged earlier part can still be reused. See [Decision blocks and prompt caching](#decision-blocks-and-prompt-caching).
- **Trimmed chat history.** When **Limit context messages** drops the oldest message every turn, the start of the history changes every turn. See [Drop old messages in steps](generation-parameters.md#drop-old-messages-in-steps).

On a direct Anthropic account with **Enable prompt caching** on, Marinara marks the end of the system prompt and a chat message **Cache depth** messages back from the newest (5 by default). A change before the history can invalidate the system boundary and the later history. A change after the marked history boundary can keep the cached part. When the chat has a summary, a third mark goes just before **Past Events**: the turn a new summary is saved re-sends Past Events and the history, while the system prompt in front of it is still read from the cache. OpenRouter's Claude models get the same mark. See the provider's current [Anthropic prompt-caching guide](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) or [OpenAI prompt-caching guide](https://developers.openai.com/api/docs/guides/prompt-caching).

### Decision blocks and prompt caching

A section can hold a decision block, `{{#if decision:"..."}}`, so that part is sent only when a statement about the chat is true. See [Asking the decision model](conditional-prompts.md#asking-the-decision-model).

Put decision blocks that change often late in the prompt, such as post-history instructions or a shallow author's note. Keep a decision near the top only when its answer rarely changes. Preset variable options work the same way, because their text is inserted wherever `{{name}}` appears. Marinara's own answer cache, which reuses decision answers on a regeneration, is separate from the provider's prompt cache. See [Answer reuse](conditional-prompts.md#answer-reuse).

Statements in disabled sections and groups are never asked and do not count toward **Decision statements per turn**.

## Check what the AI received

**Peek prompt** shows the fully assembled prompt for a message. It is the quickest way to debug an odd reply. See [Peek Prompt: See What the AI Received](../chats/peek-prompt.md).

## Split the history with Recent history

**Recent history** inserts the newest chat messages at its position in the list, and **Chat history** inserts the older ones. Sections you place between the two markers go between older and newer messages. Use it for details that change during the story, such as where the scene takes place or who is present. Details that never change stay above **Chat history**.

1. Under **Prompt order**, click **Add section**, then **Recent history**. It is placed right after **Chat history**.
2. Expand it and set **Recent messages**. The default is 4.
3. Drag the sections that change, such as a **Lorebook marker** or an agent section, between **Chat history** and **Recent history**.

This helps in two ways. The model reads the changing details close to the newest messages, so it keeps them in mind. The older messages stay the same from one message to the next, so a service with prompt caching can reuse them. With Claude and caching on, the history cache point goes at the end of the older messages.

- **Max messages** on **Chat history** counts both parts together. Leave it empty to send every message.
- With fewer messages than **Recent messages**, all of them go to **Recent history**.
- A section with **Depth (from end of chat)** counts chat messages only. A depth larger than **Recent messages** places the section among the older messages and stops the cache from reusing them.
- Without **Chat history**, **Recent history** sends the whole history. A **Recent history** above **Chat history**, or a second one, sends nothing. The row shows a warning in each case.
- With **XML**, the older messages are wrapped in `<chat_history>`, the newer ones in `<recent_history>`, and the newest message in `<last_message>`.
- Older Marinara versions do not know **Recent history** and may refuse a preset that has it when you import it.

## Move recalled summaries with Older summaries

In a long Roleplay chat with **Semantic retrieval** on, a reply gets the newest summaries plus the older ones that match what is happening now. Without this marker, **Chat summary** holds both. With it, **Chat summary** keeps the recent summaries and **Older summaries** inserts the recalled ones at its position. See [Semantic retrieval](../agents/memory.md#semantic-retrieval).

This order works well:

1. **Chat summary**: the recent summaries, right before the messages that follow them.
2. **Chat history**: the older messages.
3. **Older summaries**: older summaries that match what is happening now.
4. Lorebook markers and other sections that change.
5. **Recent history**: the newest messages.

The recalled summaries can change with every message. Below **Chat history**, they no longer keep the history out of the prompt cache.

To add it, click **Add section**, then **Older summaries**. It is placed right before **Recent history**. Without **Recent history**, it goes right after **Chat summary**, and you can drag it lower.

- The number of recent and recalled summaries comes from the sliders under **Semantic retrieval** in the chat's **Chat summary** panel.
- With **Semantic retrieval** off, or when it has no embedding source, every summary stays in **Chat summary** and the marker sends nothing.
- With the marker hidden, the recalled summaries go back into **Chat summary**.
- With advanced memory on, the marker sends nothing, because advanced memory places the summaries itself.
- Only the first **Older summaries** in a preset is used.
- **Peek prompt** shows where each summary went under the badge **Exact text model request**. Its **Live preview** recalls nothing, so every summary is in **Chat summary** there.
- Older Marinara versions do not know **Older summaries** and may refuse a preset that has it when you import it.

## Related guides

- [Preset Variables](preset-variables.md)
- [Prompt Macros](macros.md)
- [Generation Parameters](generation-parameters.md)
- [Chat Setups](../chats/settings-profiles.md)
- [Chat Settings Overview](../chats/chat-settings.md)
- [Peek Prompt: See What the AI Received](../chats/peek-prompt.md)
