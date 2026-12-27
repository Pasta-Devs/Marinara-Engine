# Chat Setups

A chat setup is a named bundle of reusable chat settings: connection, prompt preset, agents, tools, translation, memory recall, advanced parameters and more. Apply it to another chat instead of setting those options again.

Chat setups live at the top of **Chat settings**: click **Edit** at the top of Chat settings to show the **Chat setup** row. They work in Conversation and Roleplay. Game chats do not show the chat setup controls.

A **Prompt preset** is different. It controls the system prompt structure and generation values, and you edit it on the **Library → Presets** page. See [Preset Editor and Prompt Manager](../prompts/presets.md). A chat setup is the wider bundle, and it can include a prompt preset as one item.

## Apply a chat setup

1. Open the chat you want to change, then open **Chat settings**. See [Chat settings](chat-settings.md).
2. Click **Edit** at the top of Chat settings (on a phone or tablet, the pencil).
3. Open the **Chat setup** dropdown at the top (labeled **Apply a chat setup to this chat**), and choose a chat setup by name. Typing `chat setup` in **Find a setting** takes you there too.
4. Click **Done**.

The chat updates at once. If the chat setup turns **Hide summarised messages** on or off, the chat's summarised messages are hidden from the model, or shown again, at the same moment.

To apply a chat setup to many chats at once, or to reset them with **Default**, select them in the chats list. See [Applying a chat setup to several chats](managing-chats.md#applying-a-chat-setup-to-several-chats).

If it did not work: when the chat's values match no saved chat setup, the dropdown shows **Custom chat setup**. If the applied chat setup was deleted, it shows **Missing chat setup - choose a chat setup**. Choose another chat setup.

## Create or edit a chat setup

1. Next to the dropdown, tap **New** ("New chat setup from this chat's settings"). The chat setup builder opens with this chat's settings in its slots. To change a saved chat setup, select it and click **Edit**. The Default chat setup cannot be edited.
2. Type a **Chat setup name**.
3. Fill the slots (see the table below).
4. Tap **Save and choose chats…**.
5. To use the chat setup for new chats, tick **Make this the default**. The list starts with **New conversation chats** or **New roleplay chats**.
6. Tick the existing chats that should get the chat setup now.
7. Tap **Apply to N chats**, or **Save** with none ticked.

The builder groups the slots like this:

| Group | Slots |
| --- | --- |
| **Chat** | **Connection**, **Prompt preset**, **Agents**, **Tools** |
| **Story** | **Persona**, **Background**, **Lorebooks** |
| **Pictures** | **Image style** |
| **Behind the scenes** | **Parameters**, **Memory & summary**, **Translation** |

How to fill the slots:

- Tap a slot's field to open a picker window with search and your library's folders, like the preset and lorebook pickers. For a single-item slot, choose **None** to clear it.
- **Agents** and **Lorebooks** allow several picks: tick them in the window, or use **Add all** on a folder. Each pick shows under the field with a remove button, and **Clear selection** empties the slot. **Tools** is a checkbox list: tick each tool to turn it on.
- On a computer you can open a library sidebar while the editor stays open and drag an item onto its field.
- **Parameters**, **Memory & summary** and **Translation** only show whether the chat setup holds them. Change them in Chat settings, then save into the chat setup.

On the **New Roleplay** setup page, **Use a chat setup** at the bottom opens a page to pick a chat setup, with **New** beside the chat setup field and **Edit** beside a saved chat setup. After you save, the setup selects that chat setup. **Apply and start** applies it and starts the roleplay, and **Back** returns to the setup page.

## The Chat setups tab

To manage chat setups outside a chat, open the **Presets** panel and choose the **Chat setups** tab. It lists every Conversation and Roleplay chat setup, the **Default** of each mode first. The pills above the list (**All**, **Conversation**, **Roleplay**) filter it by mode, and **Search chat setups** filters it by name. A pin marks each mode's default for new chats.

- Click a chat setup to open it in the chat setup editor in the middle of the screen. **Back** saves your changes; **Cancel** discards them. The **Default** chat setups cannot be edited, so they don't open.
- **Create chat setup** opens an empty chat setup. Pick its mode with the **Conversation** and **Roleplay** pills; a saved chat setup keeps its mode.
- Hover a row to pin it as the default, duplicate it, export it or delete it. On a phone these buttons always show at the row's right edge.
- **Select chat setups** exports or deletes several at once. **Select all chat setups** skips the Default chat setups, which cannot be deleted. Each chat setup exports as its own file.
- **Import chat setup (.json)** loads a `.marinara-settings-profile.json` file.

**Edit** in Chat settings still opens the builder as a window over the chat.

## Save chat settings into a chat setup

To update a chat setup from a chat, apply it, change the chat, then use the icon row below the dropdown.

| Button | Label | Result |
| --- | --- | --- |
| Save | **Save current chat settings into this chat setup** | Replaces the chat setup's saved values. |
| Rename | **Rename chat setup** | Changes the name. |
| Import | **Import chat setup (.json)** | Loads a chat setup file. |
| Export | **Export chat setup (.json)** | Downloads the chat setup. |
| Delete | **Delete chat setup** | Removes the chat setup for good. |

### Update other chats that use the chat setup

Each chat keeps its own copy of a chat setup's settings, so saving a chat setup does not change other chats by itself. When other chats of the same mode use it, the **Other chats use this chat setup** dialog asks:

- **Save to this chat setup only** saves the chat setup and leaves other chats alone.
- **Save and update N other chats** also copies the chat setup's Chat settings into those chats. It replaces their own changes to those settings, and a setting you left at its default in the chat you save from goes back to its default in them.

When no other chat uses the chat setup, **Save** works without asking. Multiplayer rooms are never updated this way.

## Choosing the default chat setup

The pin beside the dropdown marks the chat setup used automatically for new chats in that mode. Only one chat setup per mode can be the default. The labels are **Mark this chat setup as default for new chats in this mode**, **This chat setup is the default for new chats in this mode** and **Select a chat setup to mark it as default**. You can also tick **Make this the default** in the builder.

## Import and export a chat setup

**Export chat setup (.json)** downloads a `.marinara-settings-profile.json` file you can keep as a backup or share. **Import chat setup (.json)** makes a new chat setup from a compatible file and never overwrites an existing one. Older exports still import. A failed import shows **Import failed**.

Chat setups store settings, not provider secrets. An exported or imported chat setup also leaves out the Discord mirror webhook, the DeepLX address, the DeepL key, the Intiface address and the Music DJ folder. Chat setups you save on this install keep them. Exported files leave out the persona, lorebooks and preset variable choices, because they belong to this install.

## The Default chat setup

Conversation and Roleplay each have a built-in **Default** chat setup. Applying it restores the settings it controls to Marinara's defaults for that mode. It cannot be renamed, overwritten or deleted. The disabled controls say **Cannot save into the Default chat setup**, **Cannot rename the Default chat setup** and **Cannot delete the Default chat setup**.

## Favorite window layouts

The pin beside **Reset view** in the Chat settings title bar saves a favorite window layout for new chats. The pin beside the **Chat setup** dropdown chooses the default chat setup instead. See [Choosing a layout for new chats](chat-settings.md#choosing-a-layout-for-new-chats) for the steps.

When a new chat uses a default chat setup that has a saved layout, that layout takes priority over the favorite layout. A chat setup without a saved layout keeps the chat's arrangement, including one from a favorite. A chat setup still applies its own layout tips setting (older chat setups without one show the tips) and its own Scoped regex scripts mode, or the prompt preset's default when it has none.

## What a chat setup includes

A chat setup stores how the chat talks to the model:

- Connection.
- Prompt preset (called the prompt source in Conversation), with the choices you made for its [preset variables](../prompts/preset-variables.md). Applying the chat setup gives the chat those choices. If a chat setup was saved before profiles stored these choices, the chat keeps its current choices.
- Agents and tools.
- Translation, Memory Recall and Advanced parameters.
- Window and button layout: positions, sizes, pins, locks, which tools are inside Chat settings or popped out, open control windows, and button positions on computers and phones. Chat setups without a saved layout, such as **Default**, leave the chat's layout as it is.
- Whether the layout tips are hidden. Applying **Default**, or an older chat setup without this choice, shows the tips again.
- Other reusable chat options.

A chat setup can also hold **starting picks**: a persona, lorebooks to switch on, and a background.

- Applying the chat setup copies the picks into the chat. If the chat setup has no pick for one of them, the chat keeps what it already has.
- Other settings in the chat setup still replace the chat's settings.
- The picks are not linked to the profile. Later changes in the chat do not change the profile.
- **Save current chat settings into this chat setup** replaces the chat setup's lorebooks with the ones added to the chat, with **Add lorebook** or by applying a chat setup. A lorebook that Lorebook Keeper made for the chat is not saved. If no lorebooks were added, the chat setup has none after the save. The chat setup keeps its own persona and background. A chat setup without a background takes the chat's background when you save into it.
- Updating other chats never changes their persona, lorebooks or background.

A chat setup does not replace content that belongs to the chat: characters, sprites, summary, tags, scene prompt and **Author's Notes**. It also stores no conversation history and no runtime state such as macro variables, the characters you turned off, or a multiplayer room. A chat setup saved in an earlier version may still contain **Author's Notes**, but applying it keeps the chat's existing notes.

### What Save and update copies

**Save and update** copies these into the other chats:

- Generation and context options.
- Group chat options.
- Feature and command switches.
- Agents and their options.
- Memory and summary settings.
- Translation.
- The window layout.
- Preset variable choices, only in chats that use the same prompt preset as the chat setup.

Each chat keeps its own:

- Connection, prompt preset and custom prompt.
- Story and characters.
- Lorebooks and background.
- **Author's Notes** and progress.
- Choice of which Roleplay commands only its narrator may use.
- Choice of whether Noodle may use its messages.

Advanced parameters and image captioning (on or off, and which connection describes images) change only in chats that use the chat setup's connection, because they are set for that connection. Character schedules change only if they were turned on or off in the chat you save from. Knowledge Retrieval, Knowledge Router, Lorebook Keeper and Expression Engine stay on or off in each chat as before, with the same prompt templates. Each chat keeps its own choice of sources, lorebook or sprites for them.

## Related guides

- [Chat Settings Overview](chat-settings.md): the settings a profile saves.
- [Preset Editor and Prompt Manager](../prompts/presets.md): prompt presets, which a profile can include.
- [Windows, Panels and Layouts](windows-and-layouts.md): the window layout a profile can save.
- [Managing Your Chat List](managing-chats.md#applying-a-chat-setup-to-several-chats): apply a profile to many chats.
