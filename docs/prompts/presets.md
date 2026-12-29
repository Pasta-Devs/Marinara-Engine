# Preset Editor and Prompt Manager

A preset is a saved blueprint for the prompt, the text Marinara sends to the model for each reply. It decides what goes in and in what order: your instructions, the character card, your persona, the chat history, lorebook entries and more. Use the **Preset Editor** to build one, then assign it to a chat.

Presets build the prompt in **Roleplay** chats. **Conversation** and **Game** chats use a single prompt box instead (see [Conversation and Game chats](#conversation-and-game-chats)). Presets need no API key, but you still need a working account to send the prompt. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

## Assign a preset to a chat

A preset does nothing until a chat uses it. In a **Roleplay** chat, you can assign a preset in either of two places. To make your own preset, see [Create a preset](#create-a-preset).

From the **Presets** panel:

1. Open the chat.
2. In the **Presets** panel, find a preset row. On a computer, point at the row to show its buttons.
3. Click the chat button with a plus (**Add … to the active chat**). A check mark shows the preset is in use. Click the check mark to unassign it.

From **Chat Settings**:

1. Open the chat, then **Chat Settings**.
2. Find **Prompt Preset** and pick a preset from the dropdown.

If the preset has variables, the **Configure Preset Variables** window opens. See [Preset Variables](preset-variables.md). Switching presets clears earlier variable choices.

## Create a preset

1. Open the **Presets** panel from the top bar.
2. Click **Add** (the plus icon). The **Create preset** window opens.
3. Type a **Name**. It is required. Add a **Description** if you want.
4. Click **Create**. The preset opens in the **Preset Editor**.
5. Build the prompt on the **Sections** tab.
6. If you changed anything on the other tabs, click **Save** in the top right.

The **Sections** tab saves by itself: sections, groups and variables are saved as you edit them. On the other tabs, click **Save** after a change. **Revert** goes back to the last save. If you leave the editor with unsaved edits, Marinara saves them.

To export a preset, click **More** (the three dots) in the top bar, then **Export preset**. Marinara asks you to save first if you have unsaved edits. To delete it, click **More**, then **Delete preset**.

## The Presets panel

The panel has four tabs: **Prompts**, **Regexes**, **Tools** and **Profiles**. Each tab has the same row of buttons at the top and a search box. On the **Prompts** tab, use **Add** to make a preset, or **Import / Export** to load a `.json` or `.zip` file or save presets as files. To move, export or delete several at once, click **More actions** (the three dots beside the search box), then **Select presets**; **Select all** ticks every preset the search shows. The **Regexes** tab holds your regex scripts; see [Regex Scripts](../extending/regex-scripts.md#manage-your-scripts). The **Tools** tab holds your custom tools; see [Custom Tools](../extending/custom-tools.md). The **Profiles** tab holds your chat settings profiles; see [Settings Profiles](../chats/settings-profiles.md#the-profiles-tab).

- **Search presets** filters the list.
- The sort menu offers **Manual order**, **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** and **Fewest tokens**. The size counts only the text of enabled sections, which is what the preset always sends. Marker sections, such as the character, lorebook and chat history, are filled in per chat and are not counted. Each row shows the estimate. With **Manual order**, drag a row, or press <kbd>Alt</kbd>+<kbd>Up</kbd> or <kbd>Alt</kbd>+<kbd>Down</kbd> on a focused row. On a touch screen, press and hold a row to pick it up.
- **New Folder** groups presets. Drag a preset onto a folder, and double-click or double-tap a folder to rename it. Folders can hold folders: see [Folders inside folders](../characters/library-organization.md#folders-inside-folders).

Each row shows the name, wrap format, section count and author. A **DEFAULT** badge marks the starred default. Click a row to open it.

### Float the Presets panel (computer)

Click **Float Presets** in the panel's header (the picture-in-picture button), or pull the header firmly, to open the panel in its own window beside your work. When the window is wide, each tab's list shows its rows in two columns, or three in a very wide window. You move, dock and close it the same way as the Settings window: see [Float a panel beside your work](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

## The Preset Editor's tabs

| Tab | What it contains |
| --- | --- |
| **Overview** | Name, author, description, picture and wrap format. |
| **Parameters** | Starting generation settings. See [Generation Parameters](generation-parameters.md). |
| **Sections** | The prompt structure, built from blocks and markers. |
| **Prompts** | The mode prompts for Conversation and Game chats. |
| **Regex** | Regex scripts linked to this preset and the **Scoped regex default**. See [Regex Scripts](../extending/regex-scripts.md). |

### Overview tab

- **Name** is the title in the **Presets** panel.
- **Description** is a short summary.
- **Wrap Format** controls how sections are formatted (see [Wrap formats](#wrap-formats)).
- **Author** is an optional creator name, useful when you share a preset.

Two read-only cards show the **Sections** and **Groups** counts.

### Prompts tab

- **Conversation Mode** is a text box for this preset's Conversation prompt. Leave it empty to use the built-in prompt.
- **Roleplay Mode** is not editable here. Roleplay uses the prompt assembled from your **Sections**.
- **Game Mode** is a text box for this preset's Game prompt. Leave it empty to use the built-in prompt.

#### Game story settings

A preset can include a story style, violence level and content boundaries for Game Mode, so you do not have to set them for every game. See [Story style, violence and content boundaries](../game/story-settings.md#story-style-violence-and-content-boundaries).

1. On the **Prompts** tab, under **Game story settings**, turn on **Bring story settings to games that use this preset**.
2. Pick a **Story style** and a **Violence** level. **Follow rating** keeps each game's violence at its rating's default.
3. Optional: write **Content boundaries**, one per line.
4. Click **Save**.

When you pick the preset for a game, in the setup wizard or in **Chat Settings → Prompt Preset**, the game takes the preset's story style and violence. The preset's boundaries are added to the ones the game already has, so none of the game's own boundaries are removed. Later edits to the preset do not change games that already picked it. The setting is kept when you duplicate, export or import the preset.

## Edit Marinara's Universal Preset

**Marinara's Universal Preset** is the built-in preset, marked **Built-in** in the **Presets** panel. Open it and edit it like any other preset. Your edits stay when you update Marinara.

To undo your edits, put the built-in version back:

1. Open the preset and click **More** (the three dots) in the top bar. Once the preset differs from the built-in version, the menu has **Restore defaults**.
2. Click **Restore defaults**, then click **Restore defaults** again to confirm. Your saved and unsaved edits to the preset are replaced.

Deleting the preset from the **Presets** panel also restores its defaults instead of removing it, so chats that use it keep it.

When an update brings a new version of the preset, Marinara applies it only if you have not edited the preset. If you have, your edits stay, and **Restore defaults** replaces your preset with the new version.

The preset supplies prompt text but no generation parameters, so its **Parameters** tab has no settings. Its older saved sampling, reasoning, formatting and token settings are ignored, and your model settings, chat overrides and app defaults apply instead.

## Sections and markers

The **Sections** tab is where you build the prompt. Sections are assembled from top to bottom.

1. Click **Add Section**.
2. Pick **Prompt Block**, a marker or an agent section. The list is grouped by what a section inserts, and the search box finds one by its name or description. **In preset** shows what the preset already has.

A **Prompt Block** is text you write: system instructions, tone rules, anything you want in every prompt. A marker has no text of its own. Marinara fills it with live content from the chat when it sends the prompt.

| Marker | What it inserts |
| --- | --- |
| **Character Info** | The active character card details. |
| **Persona** | Your active persona details. |
| **Chat History** | The chat messages. |
| **Recent History** | The newest chat messages, taken from **Chat History**. See [Split the history with Recent History](#split-the-history-with-recent-history). |
| **Chat Summary** | The compiled chat summary. |
| **Older Summaries** | The older summaries that **Semantic retrieval** recalls for a reply, taken from **Chat Summary**. See [Move recalled summaries with Older Summaries](#move-recalled-summaries-with-older-summaries). |
| **Dialogue Examples** | The character's example dialogue. |
| **Lorebook Marker (All)** | All active lorebook entries. |
| **Lorebook Marker (Before)** | Lorebook entries set to go before. |
| **Lorebook Marker (After)** | Lorebook entries set to go after. |
| **Memory Recall** | The memories [Memory Recall](../agents/memory.md) finds for each reply. Without this marker, they go right before the chat history. |

A marker row shows a **MARKER** badge. You cannot type into most markers. Use **Lorebook Marker (All)** unless you want to split lorebook entries into before and after.

Five rarer markers:

- **Current Scene Summary** and **Recalled Scenes** place the summaries that Advanced Memory Recall makes. Without a **Recalled Scenes** marker, they appear before the chat history. See [Advanced Memory Recall](../agents/advanced-memory.md#preset-placement).
- **Others' Public Faces** places the other characters' Public Faces in a group Roleplay chat in Individual mode with **Others' Public Faces** on. Put it next to **Character Info** or **Persona** so that the character descriptions stay together. Without this marker, or with it hidden, they go right after the first system message. See [Group Chats](../chats/group-chats.md).
- **Current Wardrobe** places the note that says what each character is wearing in this chat. Without this marker, it goes right after the chat history. Hide the marker to leave the note out. See [Creating and Editing Characters](../characters/creating-and-editing-characters.md).
- **ID Macro Cards** places character cards that you pull into a prompt by typing a character's card ID in double braces. Without this marker, they go in the default position. See [Prompt Macros](macros.md).

Without an enabled **Dialogue Examples** marker, non-empty example dialogue is added to **Character Info** after the scenario, in the preset's wrap format. Add the marker to choose the placement. Marinara never includes it twice.

If your chat has active lorebooks but the preset has no lorebook marker, a warning says: "Add a lorebook marker when this preset should receive active lorebook entries." Add one so the entries reach the model. See [Lorebooks Overview](../lorebooks/overview.md).

If you have custom agents with "inject as section" turned on, the add menu shows **Agent Sections**. Each inserts that agent's latest output, and you can add your own instructions around it.

### Edit a section

1. Click a section's name or arrow to expand it.
2. Change its **Name** or its role (**System**, **User** or **Assistant**).
3. For a **Prompt Block**, edit the text. It supports [macros](macros.md).

Each change saves by itself.

The row's controls:

- **Duplicate** copies the section.
- The eye icon turns it on or off.
- **Delete** removes it.
- To reorder, drag the grip handle, use the up and down arrows, or long-press on a touch screen.

### Groups

A group wraps several sections in one container.

1. On the **Sections** tab, click **Groups**, then **New Group**.
2. Click the group's name to rename it.
3. Expand a section and pick the group in its **Group** dropdown.

With **XML**, a group becomes one parent tag. With **MARKDOWN**, it becomes one heading. Sections of one group that are not next to each other each get their own tag or heading. Deleting a group does not delete its sections. The sections stay, but they no longer belong to a group.

### Position and depth

Each section has a **Position** in its editor.

- **Ordered (in sequence)** places the section where it sits in the list. This is the normal choice.
- **Depth (from end of chat)** places it a set number of messages up from the end of the chat, using the **Depth** number. A depth of 0 goes after the last message. Use it for reminders the model should see near the newest messages.

## Wrap formats

**Wrap Format** on the **Overview** tab sets how each section is wrapped.

| Format | Result |
| --- | --- |
| **XML** | Each section is wrapped in tags. Groups become parent tags. This is the default. |
| **MARKDOWN** | Each section gets a heading. Groups become higher-level headings. |
| **NONE** | No wrapping. Content is sent as written. |

XML suits most models. Try the others only if a model answers better without tags.

To send one **Prompt Block** without its tag or heading, expand it and turn on **Send without wrapper**. A group's tag can still surround it, so to send the block with no tag or heading at all, also remove it from its group. Markers always keep their wrapper, and the switch is hidden when the format is **NONE**.

## Conversation and Game chats

These chats do not build a prompt from Sections. They use one mode prompt. In **Chat Settings**, the **Prompt Preset** section has a **Prompt source** dropdown with your presets. It starts on **Default conversation prompt** or **Default game prompt**, or says **No presets available** when you have none. While a Conversation chat is open, the **Presets** panel has no button to add a preset to the chat.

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

- **Recalled memories.** By default they come before the chat history, so when they change, the service can't reuse the cached history. To place them yourself, add a **Memory Recall** marker to the preset. Drag it below **Chat History**, or set its **Position** to **Depth (from end of chat)** to put it inside the history. Replies follow memories more closely when the model reads them before the story, which is why they go before the history by default.
- **Recalled summaries.** Summaries that **Semantic retrieval** recalls change in the same way. An **Older Summaries** marker moves them below the history. See [Move recalled summaries with Older Summaries](#move-recalled-summaries-with-older-summaries).
- **Details that change during the story**, such as lorebook entries or agent sections. Put them between **Chat History** and **Recent History**. See [Split the history with Recent History](#split-the-history-with-recent-history).
- **Decision blocks and preset variables.** A changed decision branch, or a variable value that a decision changes, stops reuse from that point on. An unchanged earlier part can still be reused. See [Decision blocks and prompt caching](#decision-blocks-and-prompt-caching).
- **Trimmed chat history.** When **Limit Context Messages** drops the oldest message every turn, the start of the history changes every turn. See [Drop old messages in steps](generation-parameters.md#drop-old-messages-in-steps).

On a direct Anthropic account with **Enable prompt caching** on, Marinara marks the end of the system prompt and a chat message **Cache depth** messages back from the newest (5 by default). A change before the history can invalidate the system boundary and the later history. A change after the marked history boundary can keep the cached part. See the provider's current [Anthropic prompt-caching guide](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) or [OpenAI prompt-caching guide](https://developers.openai.com/api/docs/guides/prompt-caching).

### Decision blocks and prompt caching

A section can hold a decision block, `{{#if decision:"..."}}`, so that part is sent only when a statement about the chat is true. See [Asking the Decision model](conditional-prompts.md#asking-the-decision-model).

Put decision blocks that change often late in the prompt, such as post-history instructions or a shallow author's note. Keep a decision near the top only when its answer rarely changes. Preset variable options work the same way, because their text is inserted wherever `{{name}}` appears. Marinara's own answer cache, which reuses decision answers on a regeneration, is separate from the provider's prompt cache. See [Answer reuse](conditional-prompts.md#answer-reuse).

Statements in disabled sections and groups are never asked and do not count toward **Decision statements per turn**.

## Check what the AI received

**Peek Prompt** shows the fully assembled prompt for a message. It is the quickest way to debug an odd reply. See [Peek Prompt: See What the AI Received](../chats/peek-prompt.md).

## Split the history with Recent History

**Recent History** inserts the newest chat messages at its position in the list, and **Chat History** inserts the older ones. Sections you place between the two markers go between older and newer messages. Use it for details that change during the story, such as where the scene takes place or who is present. Details that never change stay above **Chat History**.

1. On the **Sections** tab, click **Add Section**, then **Recent History**. It is placed right after **Chat History**.
2. Expand it and set **Recent messages**. The default is 4.
3. Drag the sections that change, such as a **Lorebook Marker** or an agent section, between **Chat History** and **Recent History**.

This helps in two ways. The model reads the changing details close to the newest messages, so it keeps them in mind. The older messages stay the same from one message to the next, so a service with prompt caching can reuse them. With Claude and caching on, the history cache point goes at the end of the older messages.

- **Max messages** on **Chat History** counts both parts together. Leave it empty to send every message.
- With fewer messages than **Recent messages**, all of them go to **Recent History**.
- A section with **Depth (from end of chat)** counts chat messages only. A depth larger than **Recent messages** places the section among the older messages and stops the cache from reusing them.
- Without **Chat History**, **Recent History** sends the whole history. A **Recent History** above **Chat History**, or a second one, sends nothing. The row shows a warning in each case.
- With **XML**, the older messages are wrapped in `<chat_history>`, the newer ones in `<recent_history>`, and the newest message in `<last_message>`.
- Older Marinara versions do not know **Recent History** and may refuse a preset that has it when you import it.

## Move recalled summaries with Older Summaries

In a long Roleplay chat with **Semantic retrieval** on, a reply gets the newest summaries plus the older ones that match what is happening now. Without this marker, **Chat Summary** holds both. With it, **Chat Summary** keeps the recent summaries and **Older Summaries** inserts the recalled ones at its position. See [Semantic retrieval](../agents/memory.md#semantic-retrieval).

This order works well:

1. **Chat Summary**: the recent summaries, right before the messages that follow them.
2. **Chat History**: the older messages.
3. **Older Summaries**: older summaries that match what is happening now.
4. Lorebook markers and other sections that change.
5. **Recent History**: the newest messages.

The recalled summaries can change with every message. Below **Chat History**, they no longer keep the history out of the prompt cache.

To add it, click **Add Section**, then **Older Summaries**. It is placed right before **Recent History**. Without **Recent History**, it goes right after **Chat Summary**, and you can drag it lower.

- The number of recent and recalled summaries comes from the sliders under **Semantic retrieval** in the chat's **Chat Summary** panel.
- With **Semantic retrieval** off, or when it has no embedding source, every summary stays in **Chat Summary** and the marker sends nothing.
- With the marker hidden, the recalled summaries go back into **Chat Summary**.
- With Advanced Memory on, the marker sends nothing, because Advanced Memory places the summaries itself.
- Only the first **Older Summaries** in a preset is used.
- **Peek Prompt** shows where each summary went under the badge **Exact Text Model Request**. Its **Live Preview** recalls nothing, so every summary is in **Chat Summary** there.
- Older Marinara versions do not know **Older Summaries** and may refuse a preset that has it when you import it.

## Related guides

- [Preset Variables](preset-variables.md)
- [Prompt Macros](macros.md)
- [Generation Parameters](generation-parameters.md)
- [Settings Profiles](../chats/settings-profiles.md)
- [Chat Settings Overview](../chats/chat-settings.md)
- [Peek Prompt: See What the AI Received](../chats/peek-prompt.md)
