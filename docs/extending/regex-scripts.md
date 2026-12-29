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

Your global scripts live on the **Regexes** tab of the **Presets** panel.

<a id="creating-a-regex-script"></a>

1. Open **Presets → Regexes** from the top bar.
2. Click **Add**. The full editor opens.
3. Type a name at the top. A new script is named "New Regex Script".
4. In **Find Pattern (Regex)**, type `\*([^*]+)\*` (see [Editor fields](#editor-fields)).
5. In **Replace With**, type `$1`.
6. In **Apply To**, leave **AI Output** selected. The default **Only Display** apply mode is the safe choice (see [Choose where a script runs](#choose-where-a-script-runs)).
7. Paste `*She smiles* Hello there.` into **Live Test**. **Result:** should read `She smiles Hello there.`
8. Click **Save**. A green **Saved** note appears for a moment.
9. Check it in a chat: when an AI reply has text between asterisks, the asterisks no longer show.

If it did not work: a red error under **Find Pattern (Regex)** blocks saving. The pattern is invalid or unsafe; see [Safety and performance](#safety-and-performance).

### Manage your scripts

Each row shows the script name, an **AI** or **User** tag, and the pattern as `/pattern/flags`. Click the name or **Edit regex** to open the editor. Use the switch beside the script to change whether it runs, or **Delete regex** to remove it. With no scripts or folders, the tab reads "No regexes yet". Character-specific scripts live with the character. See [Limit a script to one character](#limit-a-script-to-one-character).

To find a script, type in **Search regexes**. It matches script names and patterns, and opens any folder that contains a match. You cannot drag scripts to reorder them while a search is active.

### Organize scripts in folders

1. Click **New Folder** and name the folder.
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

### Find Pattern (Regex)

The search pattern. Write only the pattern, without a slash at the start or end. The placeholder shows an example: `\*([^*]+)\*`.

### Replace With

The text that replaces each match. Leave it empty to delete the match. Reuse captured text with `$1`, `$2` and so on. `$0`, `$&` and `{{match}}` put back the whole match, as in SillyTavern. These case changes work before a capture:

| Write    | Result                                      |
| -------- | ------------------------------------------- |
| `\u$1`   | Capitalizes the first letter of the capture |
| `\U$1\E` | Makes the whole capture uppercase           |
| `\l$1`   | Lowercases the first letter of the capture  |
| `\L$1\E` | Makes the whole capture lowercase           |

Literal backslash text, such as a Windows path like `C:\Users`, is kept as written.

### Regex Flags

Toggle buttons that change how the pattern matches. A new script starts with `g` and `i` on.

| Flag          | Meaning                                              |
| ------------- | ---------------------------------------------------- |
| `g`           | Global: replace every match, not only the first      |
| `i`           | Case-insensitive                                     |
| `m`           | Multiline: `^` and `$` match at line breaks          |
| `s`           | dotAll: `.` also matches newline characters          |
| `u`, `y`, `d` | Unicode, sticky and match indices, for special cases |

### Trim Strings

An optional list of plain strings to remove. Click **Add trim string** to add a row and the **X** button to remove one. Use it for a fixed piece of text that is easier to type than to match with a pattern.

Once a script has a trim string, **Trim from** decides where they are removed:

- **Whole result**: from the whole message after the replacement, even where the pattern doesn't match. New scripts start here.
- **Matched text (like SillyTavern)**: only from the matched text that `$0`, `{{match}}` or `$1` put back. Text you typed in **Replace With** and the rest of the message stay as they are, and nothing changes where the pattern doesn't match.

Scripts imported from SillyTavern use **Matched text**. If an older imported script removes too much, see [Older scripts and messages](#older-scripts-and-messages).

### Live Test

Paste sample text, and the result appears under **Result:**. **Live Test** checks only the find, replace and trim logic. To check placement, folder pause, script switches, character scope or depth, try the script in a chat. You can use macros such as `{{user}}` and `{{char}}` in the pattern, replacement and trim strings. In **Live Test** they use sample values. See [Macros](../prompts/macros.md).

## Choose where a script runs

### Apply To

**Apply To** decides which side of the chat a script runs on. Keep at least one selected. You can pick both.

- **AI Output**: runs on AI replies.
- **User Input**: runs on your own messages.

### Apply Mode

**Apply Mode** is inside **Advanced Options**. It decides what the rewrite changes. A new script starts on **Only Display**.

- **Only Display**: changes what you see in chat. The saved message and the model's later context stay the same. Safest for tidying how a reply looks.
- **Only Prompt**: changes what the model receives, also shown in the prompt preview. The display and the saved message stay the same. Use it to strip something the model keeps copying.
- **Both**: changes the display and the prompt text.

**User Input** scripts work the same way as on AI replies, as in SillyTavern. An **Only Display** script changes how your message looks in chat, and the message is saved as you typed it. **Both** also changes what the model receives, and **Only Prompt** changes only that. Messages imported from SillyTavern are saved as typed, so the scripts apply to them.

### Execution Order and Depth Range

Both are in **Advanced Options**.

- **Execution Order** is a number. Lower numbers run first, which matters when several scripts can match the same text. A new script starts at 0, and the app assigns the next free number when you save. To change the order from the panel, see [Organize scripts in folders](#organize-scripts-in-folders).
- **Depth Range** limits how far back a script runs, with **Min** and **Max**. The newest message is depth 0, the one before it is depth 1, and so on. Leave both empty to run at any depth. Saving is blocked if **Min** is larger than **Max**.

### Group chats

This applies to **Only Prompt** and **Both** in a **Roleplay** chat with **Individual** group mode.

- Placement follows the character receiving the prompt.
- Your messages and other characters' messages count as **User Input**.
- The responding character's own replies count as **AI Output**, including earlier replies in the same group turn.
- Character limits still decide who receives the rewritten prompt. A narrator left out of a thought-hiding script keeps the original thoughts.

## Limit a script to one character

A script can belong to specific characters instead of running everywhere. There are two ways.

- In the editor, turn on **Specific Characters** in the **Apply To** card and pick one or more characters. With the toggle off, the script "Applies to all characters". Pick at least one character when it is on.
- On the character: open the character, go to the **Prompts & scripts** section and find **Regex Scripts**. It lists only that character's scripts and has its own **Create regex**, import and export buttons. Save the character first, or it says it cannot add scripts yet.

Opening the full editor from this card leaves the Character Editor. If the character has unsaved changes, the app warns you first.

### The per-chat Scoped Regex Scripts setting

Character-scoped scripts do not run in every chat on their own. A per-chat setting controls them. Open **Chat Settings**. The **Scoped Regex Scripts** section appears only when at least one character in that chat has scoped scripts.

| Mode                   | What happens                                                     |
| ---------------------- | ---------------------------------------------------------------- |
| **Disabled** (default) | Scoped scripts are off. Only global scripts run.                 |
| **Exclusive**          | Each scoped script changes only messages from its own character. |
| **Chat**               | Every scoped script changes every message in the chat.           |

**Use preset default** follows the prompt preset's **Scoped regex default**. Choosing a mode overrides it for this chat. To start new chats with a mode, use one of these:

- Set it as the preset default.
- Save it in your [default settings profile](../chats/settings-profiles.md#choosing-the-default-profile).
- Choose it, then click the favorite layout star beside **Reset View** (see [Choose a layout for new chats](../chats/windows-and-layouts.md#choose-a-layout-for-new-chats)).

Below the modes, the panel lists each character's scoped scripts with a switch for each. That switch belongs to the script itself, so it changes the script in every chat. The mode controls display-side scripts. Prompt scripts always follow the character that is generating the reply.

## Limit a script to prompt presets

A script can also run only while certain prompt presets are in use. There are two ways.

- In the editor, turn on **Specific Prompt Presets** in the **Apply To** card and pick one or more presets with **Add prompt preset…**. The script then runs only while one of those presets is active. With the toggle off, the script "Applies to all prompt presets". Pick at least one preset when it is on.
- On the preset: open the preset and go to its **Regex** section. Its **Regex Scripts** card lists the scripts linked to that preset. Click **Create regex** to make a script that starts linked to that preset, or use **Add existing script** to link one you already have.

Linking a global script to a preset stops it from running with other presets. The same section holds the preset's **Scoped regex default**; see [Presets](../prompts/presets.md).

## Import and replace scripts

### Import from SillyTavern

Marinara reads regex scripts bundled in a SillyTavern character card. When you import a card, an **Imported regex scripts** section offers two choices:

- **Character only** (default): the scripts stay scoped to that character.
- **Global**: the scripts go to **Presets → Regexes** and can run across chats.

The choice appears in the single-character import dialog and in the bulk **Import from SillyTavern Folder** flow. Scripts with an empty pattern or one that fails the safety check are skipped. To import a plain JSON file of scripts, click **Import / Export** in **Regexes**, then **Import**. See [Importing from SillyTavern](../data/importing-from-sillytavern.md).

**Export regexes to JSON** in **More actions** (**…**) saves all global scripts to one file. To save only some, click **Import / Export**, then **Export**, or use **Export** while selecting scripts. A regex JSON export keeps individual script settings. Use **Export Profile** with **Marinara Native** to keep folder membership and pause settings too. See [Export a profile](../data/backup-and-restore.md#export-a-profile). Scripts imported from regex JSON appear at the top level. Move them into a folder after importing.

### Replace a regex pack

1. In **Presets → Regexes**, open **More actions** (**…**) and choose **Select regex scripts**.
2. Check the old pack's entries. **Select all** selects the whole library, including scripts in collapsed folders.
3. Click **Delete** in the action bar. Marinara asks you to confirm. To keep a copy first, click **Export** before deleting.
4. Import the updated pack.
5. If you use a folder for the pack, move the new scripts into it.

Failed deletions stay selected so you can retry. Unselected scripts stay in place. To run the new scripts only with certain prompt presets, see [Limit a script to prompt presets](#limit-a-script-to-prompt-presets).

## Safety and performance

Every pattern is checked before it can be saved or run. A pattern likely to run slowly and hang the app is blocked with this message, and saving stops until you fix it:

```text
Regex pattern is unsafe: avoid nested quantifiers, ambiguous quantified alternatives, and oversized patterns.
```

If you see this message, make the pattern shorter and simpler. Avoid these shapes:

- Patterns longer than 1000 characters.
- A repeating group inside another repeating group, such as `(a+)+`.
- Two broad wildcards in a row, such as `.*.*` or `\s*\w*`. A broad wildcard is a token like `.*`, `\s*` or `\w+` that can match unlimited text.
- Three or more broad wildcards anywhere in one pattern, even with other text between them.

A single repeat like `a+` or `(a+)`, or one broad wildcard such as a single `.*`, is fine.

When a script changes the text the model receives, even a safe pattern has a time limit on a long message. If a script takes too long on one message, the app skips that script for that message only. The script stays on and tries again on the next message. Test a new pattern in **Live Test** on short sample text first.

## Older scripts and messages

- **Trim from** on older imports: scripts imported before **Trim from** existed use **Whole result**. If one of them removes too much, import it again or switch it to **Matched text**.
- Older messages you sent: some of your older messages already have their **Only Display** and **Both** scripts written into the saved text. Those messages show as they were saved, so a script is not applied twice.

## Related guides

- [Macros](../prompts/macros.md)
- [Creating and Editing Characters](../characters/creating-and-editing-characters.md)
- [Importing from SillyTavern](../data/importing-from-sillytavern.md)
