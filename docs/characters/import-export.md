# Importing and Exporting Character Cards

A character card is one file that contains one character: name, description, personality, greetings and often an avatar image. Import cards to add characters from other apps and sites. Export your own characters to back them up or share them.

## Importing a character

Before you start: have a character card file on your device. To find cards online instead, see [Card Browser](bot-browser.md).

1. Open **Library**, then **Characters**.
2. Click **Import** at the top. The **Import character** strip opens at the top of the page, above your cards, with the import options.
3. Set the import options in the strip if you want, then click **Browse…** and pick your files. You can pick several, and the types can be mixed. The options apply to every file in this batch. You can also drop files on the strip. To import from a Chub or JannyAI page instead, paste its link in **Link** and click **Open**: the card opens in [Browse online](bot-browser.md#open-a-card-from-a-link), where **Import** downloads it.
4. Wait for the result list in the strip. Each file shows a green check, or a red mark with an error. The text is `Imported "Name"`, `Imported "Name" with its embedded lorebook`, or `Imported "Name" without creating the embedded lorebook`.
5. Each imported character has **Open** (its editor) and **Start a chat** under its line, and a message with **Open** also appears when one card came in. Or find the new character in **Characters**. Click **Close** or **×** to put the strip away.

The window stays open with a result list when something needs your attention: a file failed (a red mark with an error), you skipped a card, a built-in lorebook could not be created, or **Split description into fields** moved text.

Marinara accepts four file types:

| File type | What it is |
| --- | --- |
| **.json** | A card saved as text. Marinara exports (`.marinara.json`) are also .json files. |
| **.png** | A card image with the card data hidden inside the picture. |
| **.charx** | A card package saved as a zip file. |
| **.marinara** | A Marinara export file. |

A Marinara export keeps the most detail. The other types come from SillyTavern, Chub, Risu and similar tools.

If it did not work: read the red message next to the file. The other files in the batch still import.

### Import options

| Option | Choices |
| --- | --- |
| **Card tags** | **All** (default): keep every tag. |
| | **None**: skip them. |
| | **Existing only**: keep tags already in your library. |
| **Regex scripts** | **This character** (default): rules run for this character. |
| | **Global**: rules go to **Library → Regex scripts** (**Presets → Regexes** in the classic layout) and can run across chats. |
| **Lorebooks** | **Ask** (default): ask when a card has a built-in lorebook. See below. |
| | **All**: import each card's lorebook into your Lorebooks too. |
| | **Hidden**: import each card's lorebook but keep it out of your Lorebooks list. It still works for its character. |
| | **None**: keep lorebooks only inside the cards. |
| **Description** | **Split description into fields**, off by default. Tick it to move labelled personality, appearance and similar text out of **Description** into their own fields. |
| **Import tags** | **Tag imported** (on by default): adds the tag **Imported**. |
| | **Tag source** (on by default): adds where the file came from: **ST** for a SillyTavern card, **CharX** for a `.charx`, **Marinara** for a Marinara export. |

A card that Marinara itself exported (any **Compatible** or **Marinara Native** file) gets neither tag when you import it back, since it is your own card coming home. The hint under the boxes says so. Cards from the [Bot Browser](bot-browser.md) are still tagged with their site.

Imported items keep their own name and description. To find everything you imported, pick **Imported** in the **Tags** filter next to search. Every Library import strip (Characters, Personas, Lorebooks, Presets) and the chat import has the same two **Import tags** boxes. The [Bot Browser](bot-browser.md) uses the site's name as the source, for example **Chub**.

An imported character's **Created** date is when the card was made: the date saved in the card if it has one, otherwise the file's date on your computer. **Updated** is when you imported it. Updating a character from a newer card keeps its **Created** date. Sorting by **Newest** or **Oldest** uses **Created**.

Regex scripts are small text-replacement rules. Keep **Character only** unless you want the rules everywhere. The split leaves narrator, world and multi-character cards as they are.

### Cards with a built-in lorebook

A lorebook is a set of background facts the AI looks up during a chat. If a card has one built in and **Lorebooks** is set to **Ask**, the import pauses and shows **Embedded lorebook found**. It lists each file and how many entries it has. Choose one option for the whole batch:

- **Import lorebook** also creates a standalone Marinara lorebook linked to the character.
- **Import hidden** creates it too, but keeps it out of your Lorebooks list. It still works for its character. Pick this when the lorebook only matters to this one character and you don't want it among your own lorebooks.
- **Skip lorebook** keeps the lorebook only inside the card.

While the import waits for an answer here or on **Already in your library**, files you drop or browse to are not lost: the strip says how many are waiting, and they import right after you answer. The summary then counts every file, with cards you skipped (or cancelled) listed as **skipped** apart from the ones imported.

### Import a whole SillyTavern folder

To move a whole SillyTavern install, use the bulk importer in **Settings** on the **Imports** tab. It brings over characters, chats, presets and lorebooks together. See [Importing from SillyTavern](../data/importing-from-sillytavern.md).

## Update a character you already have

When a card's author releases a newer version, you can update your copy in place instead of adding a second one. The character keeps its **Title / comment**, chats, memories, gallery, sprites, folder, favorite star, colors and your own tags. Its current card is saved to **Version history** first (even with automatic versioning off), so you can go back.

### From the Import strip

1. Import the newer card file as usual (steps above).
2. If it looks like a character you already have, the import pauses on **Already in your library**, and the window scrolls up to it. Marinara matches a card downloaded from the same Card Browser page, or one with the same name and creator. The reason is shown under each choice.
3. For each card, pick one:
   - **Update "Name"**: update that character in place. This is the default only for a card from the same Card Browser page.
   - **Update another character…**: pick any character from a list. Use this for a card that came another way, for example from a website into SillyTavern and then into Marinara, so its name or creator no longer matches.
   - **Add as a new character**: keep both. This is the default when only the name and creator match, for example a card you exported yourself, so nothing is overwritten unless you choose to.
   - **Skip this card**: leave it out.
4. Choose whether to **Use the new card's picture**, and what happens to **Creator notes** (see below).
5. Click the button under the choices. For one card it says what it will do (**Update "Name"**, **Add as a new character** or **Skip this card**); for several it says **Continue**. **Cancel** leaves the cards out, and the result says how many were skipped. If the card has a built-in lorebook, the next step asks about it as usual. An updated character's linked lorebook is refreshed with the new entries, not copied a second time.
6. The window closes and a message says `Updated "Name". Its old card is in Version history.` If you skipped a card, the window stays open and lists the results.

### From the character editor

1. Open the character and save any changes first.
2. Click **⋯** at the top and choose **Update from card file…**.
3. Pick the newer card (.png, .json or .charx), check the choices and click **Update**.

For a character downloaded from the [Card Browser](bot-browser.md), the same menu has **Check for update**. It opens that card's page in the Card Browser, where you can compare and import the newer version.

### Creator notes

Creator notes are the short text under each card in **Characters**, and some people keep custom CSS there. Pick one:

| Choice | What happens |
| --- | --- |
| **Merge mine and theirs** (default) | Your text and CSS stay. Lines the author added go in before your first style block, and lines the author removed are dropped if you hadn't changed them. If you never edited the notes, they simply become the new card's. |
| **Use the card's notes** | Your notes are replaced by the card's. |
| **Keep mine** | Your notes stay exactly as they are. |

Cards imported before this feature don't remember their original notes, so the first merge only adds lines you don't have yet.

### Undo an update

Open the character, find **Version history** under **Details** and restore the version from before the update. See [Version history](creating-and-editing-characters.md#version-history).

## Export a character

1. Open the character in the editor.
2. Click **⋯** at the top, then **Export character**. The **Export character** window opens.
3. Pick a format. Marinara downloads the file.

| Format | What you get | Best for |
| --- | --- | --- |
| **Marinara Native** | A `.marinara.json` file with Marinara metadata, sprites, gallery images and attached lorebooks. | Moving a character between Marinara installs with full detail. |
| **Compatible JSON** | A plain card file other apps can read. It drops Marinara-only extras such as sprites and gallery images. | Other apps that read JSON cards. |
| **Compatible PNG Card** | A card image with the data inside the picture. It leaves out sprites and gallery images unless you tick **Include sprites** (see below). | Apps and sites that expect a PNG card, such as SillyTavern, Chub and Risu. |

When the character has sprites, the window shows an **Include sprites** checkbox under the formats with how much they add to the file (for example "about 7.5 MB more"). It starts unticked: other apps ignore Marinara sprites, and they can make a PNG card many times larger. Tick it when the PNG is going to another Marinara user, who then gets the sprites on import. **Marinara Native** always keeps them.

**Compatible PNG Card** uses the avatar as you cropped it in the editor, so the framing is the same in other apps. Without a crop, the whole picture is used.

Every format is made from the saved card. If the editor has unsaved changes, such as a crop you just set, the **Export character** window says so and offers **Save changes**; save before you pick a format to include them.

Both **Compatible** formats leave out what only matters to your own library: how and from where the card was imported, and the version-history switch. Marinara's short **Summary** moves into the card's Marinara extension, and comes back when you import the file into Marinara.

If the character has a linked lorebook from **Lorebooks** that isn't embedded in the card, the file won't include it. The **Export character** window says so before you pick a format:

- A **character** lorebook can travel inside the card: use **Embed into card** in the character's **Lorebook** section first.
- A **world** lorebook (or any lorebook that isn't a character lorebook) is only ever linked, never embedded, so no format carries it. The window offers an **Export** button for each one, which downloads it as its own Compatible JSON file to send along with the card.

Both **Compatible** formats append non-empty **Backstory** and **Appearance** fields to the standard **Description**, so other apps keep that information. Your saved card does not change.

All three formats keep the character's **Title / comment**, the short note under its name. When you or someone you share the card with imports the file into Marinara as a new character, the new character has the same one. Other apps ignore it.

A card's [Player Setup](interactive-onboarding.md) is kept by **Marinara Native** and **Compatible PNG Card**, so the card still asks its questions when someone imports it into Marinara. **Compatible JSON** leaves it out.

## Export many characters at once

1. Open **Library → Characters**.
2. Click **Select** next to the page title (the check icon) and click the characters you want.
3. Click **Export** in the bar at the bottom. Marinara downloads `marinara-characters.zip`.

The zip holds one **Marinara Native** file per character. Bulk export has no PNG or JSON option. Use single-character export for those. For more ways to select characters, see [Organizing Your Character Library](library-organization.md#export-or-delete-many-characters).

## Related guides

- [Creating and Editing Characters](creating-and-editing-characters.md)
- [Card Browser: Finding and Importing Characters](bot-browser.md)
- [Importing from SillyTavern](../data/importing-from-sillytavern.md)
