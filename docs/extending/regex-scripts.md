# Regex Scripts

A regex script is a find-and-replace rule that rewrites chat text automatically. Use one to clean up an AI reply, reshape your own message, or change the text the model receives. You do not need to know how to code to use one.

Regex is short for "regular expression", a search pattern that finds text matching a rule. You set the pattern once, and it runs on every matching message.

Example: some models wrap actions in asterisks.

```text
*She smiles* Hello there.
```

Copy this pattern exactly: `\*([^*]+)\*`. Replace it with `$1` to remove the asterisks and keep the text inside:

```text
She smiles Hello there.
```

`$1` means "the text captured by the first pair of parentheses". Other common uses are deleting out-of-character notes in parentheses, censoring a word, and fixing one character's formatting quirks.

## Create a regex script

Your global scripts live on the **Regex scripts** page: open **Library → Regex scripts**. The page lists your scripts on the left, **in run order**, and edits the selected one on the right. (In the classic layout, they are in the **Presets** panel's **Regexes** section.)

<a id="creating-a-regex-script"></a>

1. Open **Library → Regex scripts**.
2. Click **New script**. The editor opens on the new script.
3. Type a name at the top. A new script is named "New regex script".
4. In **Find pattern (regex)**, type `\*([^*]+)\*` (see [Editor fields](#editor-fields)).
5. In **Replace with**, type `$1`.
6. In **Apply to**, leave **AI output** selected. The default **Only display** apply mode is the safe choice (see [Choose where a script runs](#choose-where-a-script-runs)).
7. Paste `*She smiles* Hello there.` into **Live test**. **Result:** should read `She smiles Hello there.`
8. Click **Save**. A green **Saved** note appears for a moment.
9. Check it in a chat: when an AI reply has text between asterisks, the asterisks no longer show.

If it did not work:

- A red error under **Find pattern (regex)** blocks saving. It says what is wrong with the pattern, such as a missing closing bracket.
- A script with the **Took too long** label was stopped. See [Safety and performance](#safety-and-performance).

### Manage your scripts

On the **Regex scripts** page, each script in the list shows its run number, its name, its pattern and an on/off switch. **Import** at the top loads scripts from a file, and **Export** in the editor's **⋯** menu saves the selected script.

- Drag a script up or down the list to change its run order.
- **⋯** on a script (or right-click it) has **Duplicate**, **Export**, **Export for SillyTavern**, **Select** and **Delete**. On a touch screen, press and hold the script. **Export for SillyTavern** saves the script in the format SillyTavern's Regex extension imports. The script editor's **⋯** menu has it too. A script's character and preset limits stay in Marinara.
- **Select** above the list puts a check box on each script. Pick several, then use the bar under the list to turn them **On or off**, **Export** them to one file, or **Delete** them.

In the classic layout, each row in the **Regexes** list shows the script name, an **AI** or **User** tag, the pattern as `/pattern/flags`, an on/off toggle (takes effect right away), **Edit regex** (pencil) and **Delete regex** (trash). With no scripts, the list reads "No regexes yet". Drag a row by its handle to change the run order.

To find a script, type in **Search regexes**. It matches script names and patterns, and opens any folder that contains a match. You cannot drag scripts to reorder them while a search is active.

### Organize scripts in folders

1. Click **New folder** and name the folder.
2. Click the folder icon on a script row to open **Move to folder**.
3. Pick the folder. To move a script out, pick **No folder (top level)**.

Click a folder name to expand or collapse it. Turn the folder switch off to pause its scripts across chats. The header shows **Paused**. Each script keeps its saved switch position. A script that is enabled but sits in a paused folder shows a gray switch and a **Paused by folder** label. A folder inside a paused folder is paused too. Deleting the folder moves its scripts to the folder above it, or to the top level, where they follow their own switches. You can put folders inside other folders: see [Folders inside folders](../characters/library-organization.md#folders-inside-folders).

Folders group scripts without changing when they run. Click **Execution order** to see the full list in the order it runs. Drag a script by its handle to change that order. When you have no folders, the list is already in execution order.

### Change several scripts at once

1. Open **More actions** (**…**) next to the search box and choose **Select regex scripts**.
2. Check the scripts you want to change.
3. Click **Enable**, **Disable** or **Move**. You can also export or delete the selection.

**Enable** changes the individual switches. Resume a paused folder before its enabled scripts can run again.

## Editor fields

### Find pattern (regex)

The search pattern. Write only the pattern, without a slash at the start or end. The placeholder shows an example: `\*([^*]+)\*`.

### Replace with

The text that replaces each match. Leave it empty to delete the match. Reuse captured text with `$1`, `$2` and so on. `$0`, `$&` and `{{match}}` put back the whole match, as in SillyTavern. These case changes work before a capture:

| Write    | Result                                      |
| -------- | ------------------------------------------- |
| `\u$1`   | Capitalizes the first letter of the capture |
| `\U$1\E` | Makes the whole capture uppercase           |
| `\l$1`   | Lowercases the first letter of the capture  |
| `\L$1\E` | Makes the whole capture lowercase           |

Literal backslash text, such as a Windows path like `C:\Users`, is kept as written.

### Regex flags

Toggle buttons that change how the pattern matches. A new script starts with `g` and `i` on.

| Flag          | Meaning                                              |
| ------------- | ---------------------------------------------------- |
| `g`           | Global: replace every match, not only the first      |
| `i`           | Case-insensitive                                     |
| `m`           | Multiline: `^` and `$` match at line breaks          |
| `s`           | dotAll: `.` also matches newline characters          |
| `u`, `y`, `d` | Unicode, sticky and match indices, for special cases |

### Trim strings

An optional list of plain strings to remove. Click **Add trim string** to add a row and the **X** button to remove one. Use it for a fixed piece of text that is easier to type than to match with a pattern.

Once a script has a trim string, **Trim from** decides where they are removed:

- **Whole result**: from the whole message after the replacement, even where the pattern doesn't match. New scripts start here.
- **Matched text (like SillyTavern)**: only from the matched text that `$0`, `{{match}}` or `$1` put back. Text you typed in **Replace with** and the rest of the message stay as they are, and nothing changes where the pattern doesn't match.

Scripts imported from SillyTavern use **Matched text**. If an older imported script removes too much, see [Older scripts and messages](#older-scripts-and-messages).

### Live test

Paste sample text, and the result appears under **Result:**. **Live test** checks only the find, replace and trim logic. To check placement, folder pause, script switches, character scope or depth, try the script in a chat. You can use macros such as `{{user}}` and `{{char}}` in the pattern, replacement and trim strings. In **Live test** they use sample values. See [Macros](../prompts/macros.md).

## Choose where a script runs

### Apply to

**Apply to** decides which side of the chat a script runs on. Keep at least one selected. You can pick both.

- **AI output**: runs on AI replies.
- **User input**: runs on your own messages.

### Apply mode

**Apply mode** is inside **Advanced options**. It decides what the rewrite changes. A new script starts on **Only display**.

- **Only display**: changes what you see in chat. The saved message and the model's later context stay the same. Safest for tidying how a reply looks.
- **Only prompt**: changes what the model receives, also shown in the prompt preview. The display and the saved message stay the same. Use it to strip something the model keeps copying.
- **Both**: changes the display and the prompt text.

**Change the saved message** (the **Saved message** switch) makes the script rewrite the message itself and save the new text: an AI reply as it arrives, your own message as you send it, and any message when you edit it. The chat and the model both see the saved text, so the apply mode no longer matters. Use it for a fix you want to keep, such as a typo the model always makes.

**User input** scripts work the same way as on AI replies, as in SillyTavern. An **Only display** script changes how your message looks in chat, and the message is saved as you typed it. **Both** also changes what the model receives. Only **Change the saved message** rewrites the text that is saved.

Messages you sent before this worked this way already have their **Only display** and **Both** scripts written into the saved text. Those older messages show as they were saved, so a script is not applied twice. Messages imported from SillyTavern are saved as typed, so the scripts apply to them.

### Execution order and Depth range

Both are in **Advanced options**.

- **Execution order** is a number. Lower numbers run first, which matters when several scripts can match the same text. A new script starts at 0, and the app assigns the next free number when you save. To change the order from the panel, see [Organize scripts in folders](#organize-scripts-in-folders).
- **Depth range** limits how far back a script runs, with **Min** and **Max**. The newest message is depth 0, the one before it is depth 1, and so on. Leave both empty to run at any depth. Saving is blocked if **Min** is larger than **Max**.

### Group chats

This applies to **Only prompt** and **Both** in a **Roleplay** chat with **Individual** group mode.

- Placement follows the character receiving the prompt.
- Your messages and other characters' messages count as **User input**.
- The responding character's own replies count as **AI output**, including earlier replies in the same group turn.
- Character limits still decide who receives the rewritten prompt. A narrator left out of a thought-hiding script keeps the original thoughts.

## Show HTML in a message

A script can turn part of a message into HTML, such as a status panel with tabs. Roleplay messages show that HTML. A new script changes only the replies, so select **User input** in **Apply to** as well for your own messages. Keep **Apply mode** on **Only display**, so the model does not read the HTML.

This **Replace with** text puts the captured text in a box with a dropdown that changes the colors:

```html
<style>
.scene:has(option[value="night"]:checked) { background: #1b2340; color: #dfe6ff; }
</style>
<div class="scene"><select><option value="day">Day</option><option value="night">Night</option></select> $1</div>
```

| Part of the message                 | HTML to write                                                               |
| ----------------------------------- | --------------------------------------------------------------------------- |
| Text, lists, tables, pictures       | The usual tags, such as `<div>`, `<ul>`, `<table>` and `<img>`              |
| Text that folds open                | `<details>` with a `<summary>`                                              |
| Checkboxes and tabs                 | `<input type="checkbox">` or `<input type="radio">`, each with a `<label>`  |
| Dropdowns                           | `<select>` with `<option>` lines                                            |
| Pop-ups, and the buttons for them   | An element with `popover` and an `id`, and `<button popovertarget="the-id">` |
| Colors and layout                   | A `<style>` block or a `style` attribute                                    |

The CSS decides what a checkbox, a tab or a dropdown changes, with `:checked` and `:has()` as in the example. Card CSS can't use `:has()`, but a message can.

These parts are removed from a message:

- JavaScript and anything else that runs code, such as `onclick`.
- Forms, text fields, sliders and all other kinds of `<input>`.
- `!important`, `position: fixed` and other CSS that could cover the app.

Each message works on its own. A label or button reaches only the message it is in, also when several messages use the same names. A pop-up opens only when you press its button. Press beside it or press <kbd>Esc</kbd> to close it.

What you tick or choose is not saved. A reload or another swipe shows the message as it was written.

## Limit a script to one character

A script can belong to specific characters instead of running everywhere. There are two ways.

- In the editor, turn on **Specific characters** in the **Apply to** card and pick one or more characters. With the toggle off, the script "Applies to all characters". Pick at least one character when it is on.
- On the character: open the character, go to the **Prompts & scripts** section and find **Regex scripts**. It lists only that character's scripts and has its own **Create regex**, import and export buttons. Save the character first, or it says it cannot add scripts yet.

Opening the full editor from this card leaves the character editor. If the character has unsaved changes, the app warns you first.

Deleting a character also deletes the scripts scoped only to it. A script scoped to several characters stays, scoped to the others.

### The per-chat Scoped regex scripts setting

Character-scoped scripts do not run in every chat on their own. A per-chat setting controls them. Open **Chat settings**. The **Scoped regex scripts** section appears only when at least one character in that chat has scoped scripts.

| Mode                   | What happens                                                     |
| ---------------------- | ---------------------------------------------------------------- |
| **Disabled** (default) | Scoped scripts are off. Only global scripts run.                 |
| **Exclusive**          | Each scoped script changes only messages from its own character. |
| **Chat**               | Every scoped script changes every message in the chat.           |

**Use preset default** follows the prompt preset's **Scoped regex default**. Choosing a mode overrides it for this chat. A chat with a character imported from SillyTavern with its scripts kept to it (see below) starts at **Exclusive** when the preset default is **Disabled**. To start new chats with a mode, use one of these:

- Set it as the preset default.
- Save it in your [default chat setup](../chats/settings-profiles.md#choosing-the-default-chat-setup).
- Choose it, then click the favorite layout star beside **Reset view** (see [Choose a layout for new chats](../chats/windows-and-layouts.md#choose-a-layout-for-new-chats)).

Below the modes, the panel lists each character's scoped scripts with a switch for each. That switch belongs to the script itself, so it changes the script in every chat. The mode controls display-side scripts. Prompt scripts always follow the character that is generating the reply.

## Limit a script to prompt presets

A script can also run only while certain prompt presets are in use. There are two ways.

- In the editor, turn on **Specific prompt presets** in the **Apply to** card and pick one or more presets with **Add prompt preset…**. The script then runs only while one of those presets is active. With the toggle off, the script "Applies to all prompt presets". Pick at least one preset when it is on.
- On the preset: open the preset and go to its **Regex** section. Its **Regex scripts** card lists the scripts linked to that preset. Click **Create regex** to make a script that starts linked to that preset, **Import** to link every script from a regex file, or use **Add existing script** to link one you already have. In **Library → Regex scripts**, the preset's scripts are in a folder with its name.

Linking a global script to a preset stops it from running with other presets. The same section holds the preset's **Scoped regex default**; see [Presets](../prompts/presets.md).

## Import and replace scripts

### Import from SillyTavern

Marinara reads regex scripts bundled in a SillyTavern character card. When you import a card, the **Regex scripts** option offers two choices:

- **This character** (**Each character** in the folder import, the default): the scripts stay scoped to that character. Chats with that character start with **Scoped regex scripts** set to **Exclusive**, so the scripts change that character's messages, as SillyTavern's character scripts do.
- **Global**: the scripts go to **Library → Regex scripts** (**Presets → Regexes** in the classic layout) and run in every chat.

The choice appears in the single-character import window and in the **Import from SillyTavern folder** flow. Marinara leaves out scripts whose pattern is empty or broken, and scripts that run only on slash commands, World Info or reasoning. The import report counts them. A folder import also brings SillyTavern's global scripts from `settings.json`.

To import a regex `.json` file exported from SillyTavern, open **Library → Regex scripts** and click **Import** at the top. On a character's **Advanced** tab, **Import regexes from JSON** in the **Regex scripts** card imports scripts for that character. See [Importing from SillyTavern](../data/importing-from-sillytavern.md).

Every install also has a global script, **Clean HTML (Outgoing Prompt)**. It removes HTML from what is sent to the AI and leaves the shown messages alone. Turn it off if a card's HTML must reach the AI.

A SillyTavern preset can also bring its own regex scripts. When you [import the preset](../data/importing-from-sillytavern.md), its scripts are linked to it, so they run only while you use that preset. Each script stays on or off, as in the file. In **Library → Regex scripts** they are in a folder with the preset's name. Use the folder's switch to turn them off or on together.

**Export regexes to JSON** in **More actions** (**…**) saves all global scripts to one file. To save only some, click **Import / Export**, then **Export**, or use **Export** while selecting scripts. A regex JSON export keeps individual script settings. Use **Export profile** with **Marinara native** to keep folder membership and pause settings too. See [Export a profile](../data/backup-and-restore.md#export-a-profile). Scripts you import in **Regexes** appear at the top level. Move them into a folder after importing.

### Replace a regex pack

1. In **Library → Regex scripts** (**Presets → Regexes** in the classic layout), open **More actions** (**…**) and choose **Select regex scripts**.
2. Check the old pack's entries. **Select all** selects the whole library, including scripts in collapsed folders.
3. Click **Delete** in the action bar. Marinara asks you to confirm. To keep a copy first, click **Export** before deleting.
4. Import the updated pack.
5. If you use a folder for the pack, move the new scripts into it.

Failed deletions stay selected so you can retry. Unselected scripts stay in place. To run the new scripts only with certain prompt presets, see [Limit a script to prompt presets](#limit-a-script-to-prompt-presets).

## Safety and performance

Some patterns are quick on most texts but can search for minutes on others. Marinara recognizes the common ones by their shape and runs them with a time limit, so they don't freeze the app. A slow pattern that it doesn't recognize has no limit in the chat. While you edit a pattern that gets the limit, this line shows under **Find pattern (regex)**:

```text
This regex can take long on some texts. Marinara then stops it and shows the text without it.
```

This is a hint, not an error. You can save the script, and it runs.

### When a regex takes too long

- **In the chat**: Marinara stops the regex after about one second and shows the message without it. Your other scripts still change that message. The first time, a short notice names the script. If it keeps happening, the script stays off until you reload the page or change its pattern or flags.
- **In the text the model receives**: the script is skipped for that message only. If a pattern with the hint keeps taking too long in one prompt, it is also left out of the older messages.

A script that was stopped in the chat has a gray **Took too long** label. You see it in **Library → Regex scripts** (**Presets → Regexes** in the classic layout), in the character's or preset's list of scripts, and under the pattern in the editor. The label goes away when you reload the page or change the pattern or flags.

### Make a regex faster

Open the script and paste the slow message into **Live test**. Change the pattern until **Result:** is right and **Took too long** does not come back. These shapes cause most of the trouble. A wildcard here is a part like `.*`, `\s*` or `\w+`.

| Shape | Example | What helps |
| --- | --- | --- |
| A repeating group inside another one | `(a+)+` | Repeat once: `(a+)`. Keep the parentheses if the replacement uses `$1` |
| Two wildcards in a row | `\s*\w*` | Remove one of them |
| Three or more wildcards, even with text between them | `<b>.*<i>.*<u>.*` | Write `[^<]*` in place of `.*`, so each part stops at the next `<` |
| More than 1000 characters | | Split it into several scripts |

## Older scripts and messages

- Scripts that Marinara called unsafe: older versions kept some imported scripts but never ran them. They run now, with the time limit above. Turn off the ones you don't want.
- **Trim from** on older imports: scripts imported before **Trim from** existed use **Whole result**. If one of them removes too much, import it again or switch it to **Matched text**.
- Older messages you sent: some of your older messages already have their **Only display** and **Both** scripts written into the saved text. Those messages show as they were saved, so a script is not applied twice.

## Related guides

- [Macros](../prompts/macros.md)
- [Creating and Editing Characters](../characters/creating-and-editing-characters.md)
- [Importing from SillyTavern](../data/importing-from-sillytavern.md)
