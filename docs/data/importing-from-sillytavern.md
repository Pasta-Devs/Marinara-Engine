# Importing from SillyTavern

Bring your SillyTavern data into Marinara Engine. Import one file at a time, or scan a whole SillyTavern folder and import everything at once.

Coming from Character.AI or JanitorAI instead? See [Coming from Character.AI or JanitorAI](coming-from-character-ai.md).

## What you can bring over

| SillyTavern data | In Marinara |
| --- | --- |
| Characters | Characters |
| Chats and group chats | Chats |
| Presets | Presets (the prompt's sections and the preset's sampler settings) |
| World Info | Lorebooks (notes the AI reads when certain words come up) |
| Backgrounds | Chat backgrounds |
| Personas | Personas (the profile that stands in for you) |
| Regex scripts | Regex scripts (find-and-replace rules for text): each card's own, each preset's own, and the global ones from `settings.json` (folder import) |
| Lorebook links | A card's World Info book, a persona's lorebook, a character's extra books and the books on for every chat (folder import) |
| Chat variables, reasoning | The chat's variables and each reply's reasoning |

## Quick single-file imports

1. Open **Settings → Data → SillyTavern import**.
2. Click the button for your file type.
3. Choose the file. **Import character (JSON/PNG)**, **Import preset (JSON)** and **Import lorebook (JSON)** open the same window as **Import** in the Library, with the same choices and the same report of what came along and what didn't.

| Button | File |
| --- | --- |
| **Import character (JSON/PNG)** | A `.json` or `.png` character card. |
| **Import chat (JSONL)** | A `.jsonl` chat log (one JSON record per line, the format SillyTavern saves chats in). |
| **Import preset (JSON)** | A `.json` preset. |
| **Import lorebook (JSON)** | A `.json` World Info file. |

Above the buttons, **Tag imported** and **Tag source** (both on by default) add the tags **Imported** and **ST** to what you import. Untick either one to leave that tag off. The window that opens starts with the same choice. Imports keep their own name and description. A regex script is a find-and-replace rule for text. See [Importing and Exporting Character Cards](../characters/import-export.md).

If a character card has a lorebook inside it, the Import character strip asks what to do with it: **Import lorebook** keeps it as a lorebook you can reuse, **Import hidden** keeps it linked to the character but out of the Lorebook list, and **Skip lorebook** imports only the character.

After a card comes in, its row says what came with it: its regex scripts, its Character's Note (kept as the **Depth prompt**), lorebook entries moved to the closest place, and its World Info lorebook. A card names its World Info book, and it is linked when a lorebook of that name is here. Otherwise the row names the book. Import it with **Import lorebook (JSON)** and it links to the card then.

A single World Info file has no scan depth or recursion setting of its own, since SillyTavern keeps them in its global settings. It gets scan depth 2 with recursive scanning off, unless its entries use the recursion switches (then recursion is on), and the import says which. Change them in the lorebook's settings.

**Import chat (JSONL)** creates a Roleplay chat, unless the file records another mode, and opens it. A report says what came along: the Author's Note, the persona, the chat variables, and messages that stay hidden from the AI. It stays until you click **Close**. When no persona has the name of the chat's user, it offers **Create persona “name”**, which makes that persona and puts the chat on it.

### Import regex scripts from a JSON file

SillyTavern exports regex scripts as `.json` files. Open Library → **Regex scripts** and click **Import** at the top. A card's own scripts come in with the card, and the global ones from `settings.json` come with a folder import.

### Import a chat into a mode you choose

To pick the mode, import the chat file from the **Chats** list: click the tab of the mode you want, then the **Import** button (the download arrow) next to **New**. A SillyTavern chat opens in the mode of that tab. See [Import a chat as a new chat](../chats/export-import.md#import-a-chat-as-a-new-chat).

## Import a SillyTavern folder

Before you start: when the phone app runs Marinara on the phone itself, there is no folder import, so import single files instead. The wizard reads files on the server computer. If SillyTavern is on another computer, copy its folder (the one where you installed SillyTavern) to the Marinara computer first. On the Marinara computer the wizard works without extra setup. From another device, set the admin secret and enter it in **Settings → Advanced → Security**. See [Backing Up and Restoring Marinara](backup-and-restore.md) and the "Privileged APIs (ADMIN_SECRET)" section of the [Server Configuration Reference](../CONFIGURATION.md).

1. Open **Settings → Data → SillyTavern import**.
2. Click **Import from SillyTavern folder**.
3. Choose your SillyTavern folder. Pick the main folder, usually the one that contains a `data/` or `public/` folder. Use one of these ways:
   - Click **Browse** and pick the folder.
   - If there is no folder chooser (a remote server), an in-app folder browser opens. It lists only folders inside the home folder of the user that runs the server. Click **Select this folder**.
   - Type the path in **Folder**, for example `/home/you/SillyTavern`. A typed path works if it is inside the home folder of the user that runs the server. If the server's `IMPORT_ALLOWED_ROOTS` setting is set, it must be inside one of those folders instead.
4. Click **Scan folder**. Marinara shows how many items it found in each category.
5. On **Choose exactly what to import**, check the items you want. Each category has **All** and **None** buttons and an arrow that shows or hides its single items.
6. Click **Import selected**. A progress bar shows the current item and a count per category.
7. When everything is imported, the window closes and an **Import complete!** message shows the count for each category. If something failed, was skipped or needs a check, the window stays open: read the results and click **Done**. Each row says how many came in and how many were skipped because you already had them. Below the counts, **Not brought over** names what the folder holds with no matching feature here, and a short list says how many chats kept their Author's Note, persona and chat variables, which SillyTavern user names had no persona here, how presets place World Info, which preset settings were left out, and which lorebooks were linked or made global. A chat's own lorebook (SillyTavern's chat lore) is turned on in that chat when the folder has that lorebook. A single chat import turns it on when a lorebook of that name is already here; otherwise the result names it, and you can add it in **Chat settings > Lorebooks** after importing it.

**Skip what's already here** (on by default) leaves out characters, chats, personas, presets and lorebooks you already have, whether they came from an earlier folder import or one file at a time. A preset or lorebook counts as already here when one of the same name has the file's date, so a file you changed in SillyTavern comes in again as a new copy. A SillyTavern persona with the same name as one of yours is not copied: its chats are linked to yours. A chat that an older version imported as a single file is not recognised and is imported again.

Under **Keyboard**, **Use SillyTavern keys (Enter sends in Roleplay, ←/→ swipe)** is off by default. Tick it and, when the import finishes, Marinara turns on **Send on Enter** for Roleplay and **Left/Right Arrow move between swipes**, so the keys work as in SillyTavern. Both are ordinary settings. To get the same keys without importing, or to turn them off again, use **Use SillyTavern keys** in **Settings → Chatting → Message box**: one switch for both (off puts both back to the defaults). You can also change each one on its own there, under **Message box** and **Editing & swipes**.

Most items start selected. Marinara leaves SillyTavern's stock presets unchecked, such as `deterministic`, `neutral` and the `universal-*` presets, and a banner says so. Leave them unchecked unless you want copies.

If the scan finds characters, three more options appear:

**Card tags** (default **All**):

- **All** keeps the source tags.
- **None** skips them.
- **Existing only** keeps only tags you already have.

**Regex scripts** (default **Each character**):

- **Each character** keeps each card's scripts scoped to that character. Chats with that character start with **Scoped regex scripts** set to **Exclusive**, so the scripts change that character's messages, as in SillyTavern. See [Regex Scripts](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting).
- **Global** adds them to **Library → Regex scripts**, where they run in every chat. See [Regex Scripts](../extending/regex-scripts.md#manage-your-scripts).

**Lorebooks** (default **All**), for lorebooks inside character cards:

- **All** imports each card's lorebook into the Lorebook library.
- **Hidden** imports it hidden from the Lorebook library. It still works for its character.
- **None** keeps lorebooks only inside the cards.

If it did not work:

- "Could not find SillyTavern data directory." means Marinara cannot read that folder. Pick the main SillyTavern folder.
- "Marinara can only read folders inside your home folder" means the folder is outside the home folder of the user that runs the server. Move the SillyTavern folder into it, or ask whoever runs the server to allow its location with the `IMPORT_ALLOWED_ROOTS` setting. If that setting is set, even a picked folder must be inside one of its folders. See the [Server Configuration Reference](../CONFIGURATION.md).
- If **Browse** gets a typed path outside the home folder, the folder browser opens at the home folder instead.
- If one item fails, Marinara skips it, keeps going and lists it under warnings on the last step, for example `Character "Foo": error message`.

## What happens to your data

- Chat files that belong to one character import as branches of one chat. A branch is a copy of a chat that you continue separately. Each chat is named after its SillyTavern file, as a single import is. A file still called "New Chat" takes the character's name.
- Group chats import as Roleplay chats in **Individual** mode, so each character replies in turn, in SillyTavern's speaking order. A single group chat file links each reply to the character of the same name already in your Library, so import the characters first; a speaker with no match keeps its lines without a character.
- Messages hidden from the AI in SillyTavern stay hidden.
- Imported items keep the source file's last-changed date, not the date of the import. Each chat message keeps the date SillyTavern saved it with.
- A chat's **Author's Note** is imported with its depth, frequency and role. If SillyTavern placed it before or after the story string, Marinara adds it in the chat at its depth, and the import says so. A note that was turned off in SillyTavern (frequency 0) stays off. A JSONL export writes the note back in SillyTavern's own keys.
- A chat file gets your default prompt preset, as a chat you start here does, and a single import names it. With no default preset the chat has none, and the import says so. Pick another in **Chat settings > Prompt preset**. A chat imported as a branch keeps the open chat's preset.
- A card's **System prompt** that holds `{{original}}` replaces the preset's **Main Prompt** in one-character Roleplay chats, as in SillyTavern: `{{original}}` becomes the main prompt's text, so it is sent once, and the card leaves its system prompt out. A Main Prompt that had **Forbid Overrides** on in SillyTavern is kept, and so is the preset's main prompt in group chats. A card system prompt without `{{original}}` is sent inside the card, as before.
- A chat is linked to the persona SillyTavern used: the persona it was locked to, else the persona with the same name as the chat's user. Import personas in the same run, or make one with that name first. When there is no match, the chat has no persona and the import names the missing persona.
- A preset keeps SillyTavern's two World Info places. **World Info (before)** and **World Info (after)** become their own sections, so entries set after the character still come after it. A preset that turns one of them off leaves those entries out, as SillyTavern does. A preset with only one World Info spot gets one **World Info** section that sends both. A preset imported by an older version may have one **World Info** section. To split it, import it again, or in its **Prompt order** add **Lorebook marker (before)** and **Lorebook marker (after)** where you want them and remove the old **World Info** section.
- World Info entries placed around SillyTavern's Author's Note go in at depth 4 as system, where the Author's Note is (entries after the note come right behind those before it: their order goes up by 1, and the import says so). Entries placed around the example messages go after the character definitions. The import says how many moved.
- A preset brings its sampler settings: temperature, Top P, Top K, Min P, frequency and presence penalty, reasoning effort, the assistant prefill and **Squash system messages**. They are the starting values for chats that use the preset; a connection's or chat's own values still win. Max response length and context size stay on your connection, and the import names the file's numbers so you can set them there. Repetition penalty is not kept in presets: the import names its value, and you can set it in **Advanced parameters** under **Samplers for your own server**, on the connection or the chat. Top A has no setting here and is left out.
- A preset's own regex scripts are imported with it and run only while you use that preset. See [Regex Scripts](../extending/regex-scripts.md#import-from-sillytavern).
- SillyTavern fills in its marker prompts (Chat History, Char Description, World Info and the like) itself, so some files name them only in the prompt order. Those still get their sections, and the import lists them. Prompt order entries with no prompt in the file are named as left out. A preset with no **Chat history** section sends none of the chat's messages: the import warns about it, and so does **Chat settings > Prompt preset** while a chat uses it.
- Lorebooks are linked as SillyTavern linked them. A card's World Info book is linked to the character, and so are the extra books `settings.json` gives a character. A persona's lorebook is linked to the persona. Books SillyTavern had on for every chat become global. A book that is named but not in the folder or already here is listed, so you can import it and link it in the lorebook's settings. When a card's own lorebook has the same name as its World Info book, only the card's copy is linked.
- Lorebooks from the folder use SillyTavern's World Info settings from `settings.json`: scan depth, recursive scanning, the recursion step limit (no limit becomes 10, the most here) and the token budget cap. SillyTavern's main budget is a share of the context, which has no match here, so books keep 2048 tokens unless a cap was set.
- A chat's variables (`{{setvar}}` and `{{getvar}}`) become its chat variables, and each reply's reasoning becomes its thinking.
- A checkpoint becomes a branch of the chat it came from, forked after the last message they share, when both come in the same run.
- A card's Character's Note becomes its **Depth prompt** (Advanced tab), sent at the same depth and role.
- Characters, personas, lorebooks, presets and chats get the tags **Imported** and **ST**, unless you untick **Tag imported** or **Tag source** above **Import selected**. Their names and descriptions stay as they were.

## What does not transfer

The wizard reads only the categories in the first table. Other SillyTavern data, such as global app settings and connection profiles, is not imported. The folder result's **Not brought over** list counts what it found with no matching feature here: Quick Reply sets, instruct templates, context templates and system prompts.

Also left behind:

- Regex scripts that run only on slash commands, World Info or reasoning, which regex scripts here don't cover. The import counts them.
- The Author's Note position. The note always goes in the chat at its depth.
- STscript, logit bias and CFG, which have no match here. See [Coming from SillyTavern](coming-from-sillytavern.md#not-available-or-different).

Chats imported before message dates were read got the import time as their message dates. To fix one, delete it and import its file again (in a folder import, untick **Skip what's already here**).

## Related guides

- [Importing and Exporting Character Cards](../characters/import-export.md)
- [Importing and Exporting Lorebooks](../lorebooks/import-export.md)
- [Exporting and Importing Chats](../chats/export-import.md)
- [Regex Scripts](../extending/regex-scripts.md)
