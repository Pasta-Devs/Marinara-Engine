# Settings Profiles

A settings profile is a named bundle of reusable chat settings: connection, prompt preset, agents, tools, translation, memory recall, advanced parameters and more. Apply it to another chat instead of setting those options again.

Profiles live at the top of **Chat Settings**. They work in Conversation and Roleplay. Game chats do not show the profile controls.

A **prompt preset** is different. It controls the system prompt structure and generation values, and you edit it in the Presets panel. See [Preset Editor and Prompt Manager](../prompts/presets.md). A settings profile is the wider bundle, and it can include a prompt preset as one item.

## Apply a profile

1. Open the chat you want to change, then open **Chat Settings**. See [Chat Settings](chat-settings.md).
2. Open the **Profile** dropdown (labeled **Apply a settings profile to this chat**).
3. Choose a profile by name.

The chat updates at once. If the profile turns **Hide summarised messages** on or off, the chat's summarised messages are hidden from the model, or shown again, at the same moment.

To apply a profile to many chats at once, or to reset them with **Default**, select them in the chats list. See [Applying a profile to several chats](managing-chats.md#applying-a-profile-to-several-chats).

If it did not work: when the chat's values match no saved profile, the dropdown shows **Custom settings profile**. If the applied profile was deleted, it shows **Missing profile - choose a profile**. Choose another profile.

## Create or edit a profile

1. Next to the dropdown, tap **New** ("New profile from this chat's settings"). The profile builder opens with this chat's settings in its slots. To change a saved profile, select it and click **Edit**. The Default profile cannot be edited.
2. Type a **Profile name**.
3. Fill the slots (see the table below).
4. Tap **Save and choose chats…**.
5. To use the profile for new chats, tick **Make this the default**. The list starts with **New conversation chats** or **New roleplay chats**.
6. Tick the existing chats that should get the profile now.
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
- **Parameters**, **Memory & summary** and **Translation** only show whether the profile holds them. Change them in Chat Settings, then save into the profile.

In the new chat wizard, the **Use a Profile** step has **New** beside the profile field, and **Edit** beside a saved profile. After you save, the wizard selects that profile.

## The Profiles tab

To manage profiles outside a chat, open the **Presets** panel and choose the **Profiles** tab. It lists every Conversation and Roleplay profile, the **Default** of each mode first. The pills above the list (**All**, **Conversation**, **Roleplay**) filter it by mode, and **Search profiles** filters it by name. A star marks each mode's default for new chats.

- Click a profile to open it in the profile editor in the middle of the screen. **Back** saves your changes; **Cancel** discards them. The **Default** profiles cannot be edited, so they don't open.
- **Create settings profile** opens an empty profile. Pick its mode with the **Conversation** and **Roleplay** pills; a saved profile keeps its mode.
- Hover a row to star it as the default, duplicate it, export it or delete it. On a phone these buttons always show at the row's right edge.
- **Select profiles** exports or deletes several at once. **Select all profiles** skips the Default profiles, which cannot be deleted. Each profile exports as its own file.
- **Import settings profile (.json)** loads a `.marinara-settings-profile.json` file.

**Edit** in Chat Settings still opens the builder as a window over the chat.

## Save chat settings into a profile

To update a profile from a chat, apply it, change the chat, then use the icon row below the dropdown.

| Button | Label | Result |
| --- | --- | --- |
| Save | **Save current chat settings into this profile** | Replaces the profile's saved values. |
| Rename | **Rename profile** | Changes the name. |
| Import | **Import settings profile (.json)** | Loads a profile file. |
| Export | **Export settings profile (.json)** | Downloads the profile. |
| Delete | **Delete profile** | Removes the profile for good. |

### Update other chats that use the profile

Each chat keeps its own copy of a profile's settings, so saving a profile does not change other chats by itself. When other chats of the same mode use it, the **Other chats use this profile** dialog asks:

- **Save to this profile only** saves the profile and leaves other chats alone.
- **Save and update N other chats** also copies the profile's Chat Settings into those chats. It replaces their own changes to those settings, and a setting you left at its default in the chat you save from goes back to its default in them.

When no other chat uses the profile, **Save** works without asking. Multiplayer rooms are never updated this way.

## Choosing the default profile

The star beside the dropdown marks the profile used automatically for new chats in that mode. Only one profile per mode can be the default. The labels are **Mark this profile as default for new chats in this mode**, **This profile is the default for new chats in this mode** and **Select a profile to mark it as default**. You can also tick **Make this the default** in the builder.

## Import and export a profile

**Export settings profile (.json)** downloads a `.marinara-settings-profile.json` file you can keep as a backup or share. **Import settings profile (.json)** makes a new profile from a compatible file and never overwrites an existing one. Older exports still import. A failed import shows **Import failed**.

Profiles store settings, not provider secrets. An exported or imported profile also leaves out the Discord mirror webhook, the DeepLX address, the DeepL key, the Intiface address and the Music DJ folder. Profiles you save on this install keep them. Exported files leave out the persona, lorebooks and preset variable choices, because they belong to this install.

## The Default profile

Conversation and Roleplay each have a built-in **Default** profile. Applying it restores the profile-controlled settings to Marinara's defaults for that mode. It cannot be renamed, overwritten or deleted. The disabled controls say **Cannot save into the Default profile**, **Cannot rename the Default profile** and **Cannot delete the Default profile**.

## Favorite window layouts

A profile with a saved layout takes priority over the favorite layout (the star beside **Reset View**, not the star beside the **Profile** dropdown), and a profile without one keeps the chat's arrangement. See [Choose a layout for new chats](windows-and-layouts.md#choose-a-layout-for-new-chats).

## What a profile includes

A profile stores how the chat talks to the model:

- Connection.
- Prompt preset (called the prompt source in Conversation), with the choices you made for its [preset variables](../prompts/preset-variables.md). Applying the profile gives the chat those choices. If a profile was saved before profiles stored these choices, the chat keeps its current choices.
- Agents and tools.
- Translation, Memory Recall and Advanced Parameters.
- Window and button layout: positions, sizes, pins, locks, which tools are inside Chat Settings or popped out, open control windows, and button positions on computers and phones. Profiles without a saved layout, such as **Default**, leave the chat's layout as it is.
- Whether the layout tips are hidden. Applying **Default**, or an older profile without this choice, shows the tips again.
- Other reusable chat options.

A profile can also hold **starting picks**: a persona, lorebooks to switch on, and a background.

- Applying the profile copies the picks into the chat. If the profile has no pick for one of them, the chat keeps what it already has.
- Other settings in the profile still replace the chat's settings.
- The picks are not linked to the profile. Later changes in the chat do not change the profile.
- **Save current chat settings into this profile** replaces the profile's lorebooks with the ones added to the chat, with **Add Lorebook** or by applying a profile. A lorebook that Lorebook Keeper made for the chat is not saved. If no lorebooks were added, the profile has none after the save. The profile keeps its own persona and background. A profile without a background takes the chat's background when you save into it.
- Updating other chats never changes their persona, lorebooks or background.

A profile does not replace content that belongs to the chat: characters, sprites, summary, tags, scene prompt and **Author's Notes**. It also stores no conversation history and no runtime state such as macro variables, the characters you turned off, or a multiplayer room. A profile saved in an earlier version may still contain **Author's Notes**, but applying it keeps the chat's existing notes.

### What Save and update copies

**Save and update** copies these into the other chats:

- Generation and context options.
- Group chat options.
- Feature and command switches.
- Agents and their options.
- Memory and summary settings.
- Translation.
- The window layout.
- Preset variable choices, only in chats that use the same prompt preset as the profile.

Each chat keeps its own:

- Connection, prompt preset and custom prompt.
- Story and characters.
- Lorebooks and background.
- **Author's Notes** and progress.
- Choice of which Roleplay commands only its narrator may use.
- Choice of whether Noodle may use its messages.

Advanced Parameters and image captioning (on or off, and which connection describes images) change only in chats that use the profile's connection, because they are set for that connection. Character schedules change only if they were turned on or off in the chat you save from. Knowledge Retrieval, Knowledge Router, Lorebook Keeper and Expression Engine stay on or off in each chat as before, with the same prompt templates. Each chat keeps its own choice of sources, lorebook or sprites for them.

## Related guides

- [Chat Settings Overview](chat-settings.md): the settings a profile saves.
- [Preset Editor and Prompt Manager](../prompts/presets.md): prompt presets, which a profile can include.
- [Windows, Panels and Layouts](windows-and-layouts.md): the window layout a profile can save.
- [Managing Your Chat List](managing-chats.md#applying-a-profile-to-several-chats): apply a profile to many chats.
