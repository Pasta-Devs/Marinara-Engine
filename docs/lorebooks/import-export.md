# Importing and Exporting Lorebooks

Import lorebooks to add world facts from files, and export them to share or back them up. This guide covers single files, many files at once, and the four export formats. A lorebook is a set of keyword-triggered notes that Marinara adds to the prompt when a matching word comes up. Other tools call this feature World Info.

## What you can import

Marinara detects the file type for you, and you need no account or API key.

| File | What it is |
| --- | --- |
| `.json` | A lorebook exported from Marinara, which keeps every field and every folder, or a World Info file from another tool, such as SillyTavern World Info or the V2 character card "character-book" format. Marinara maps the fields onto its own. |
| `.md` or `.csv` | A Markdown or CSV file in the format Marinara exports. Each file becomes a new lorebook named after the file. See [Import entries from Markdown or CSV](#import-entries-from-markdown-or-csv) for the format. |
| `.zip` | Several of the files above in one zip, such as a bulk export. Marinara unpacks it and imports each file. |

## Import a lorebook

1. Open the **Lorebooks** panel.
2. Click the download-arrow icon in the top row, the middle of three icons. Its tooltip is **Import**. The plus icon is **New** and the check-mark icon is **Select**.
3. In the **Import lorebook** window, tap or click the box that says **Drop one or more lorebook files here or click to browse**, and pick your files. On a computer you can also drop files on the box. You can pick several at once, and mix the file types.
4. Wait until the window closes by itself. A message names the lorebook, or says how many were imported. The new lorebooks are in the **Lorebooks** panel.
5. If the window stays open, read the note next to each file, then click **Close**. This happens when a file failed (a red mark with an error) or when Marinara moved entries to another place in the prompt, such as those SillyTavern puts beside the Author's Note.

Marinara keeps the file's own date as the created date.

If it did not work: read the error next to the file. A file that is not a lorebook, or that is damaged, fails on its own while the other files import.

## Download a lorebook from Chub

Lorebooks shared on [Chub](https://chub.ai/lorebooks) can be imported without saving a file first. When the phone app runs Marinara on the phone itself, **Download** is greyed out, and you import a lorebook file instead.

1. Open the **Lorebooks** panel.
2. Click **Download** at the top. The Card Browser opens with the title **Browse lorebooks online**.
3. Search, sort or filter by tags, then click a lorebook. Its page shows the description and its first 30 entries. Click an entry to read it.
4. Under **Imported tags**, choose **All tags**, **No tags** or **Existing only** (only tags your lorebooks already use).
5. Click **Import**. The lorebook, all its entries, its picture and the tags you chose appear in the **Lorebooks** panel.

Chub cannot filter adult lorebooks, so they are never hidden. A lorebook whose tags mention NSFW shows an **NSFW** badge, and its picture stays blurred while the **NSFW** checkbox is off. Tick it to see those pictures. Lorebooks without such a tag are not blurred, whatever their content.

## After you import

An imported lorebook works with keywords right away. If you use semantic search, build its vectors again. See [Semantic Search for Lorebooks](semantic-search.md).

## Export a lorebook

1. In the **Lorebooks** panel, click a lorebook to open it.
2. Click **…** (**More actions**) in the editor header, then **Export lorebook**.
3. In the **Export Lorebook** window, pick a format. Your browser downloads the file.

| Format | What you get | Use it for |
| --- | --- | --- |
| **Marinara Native** | Every entry field and folder. The file ends in `.marinara.json`. | Moving a lorebook to another Marinara install. |
| **Compatible JSON** | A folderless World Info file ending in `.json`. Some Marinara-only details are dropped. | Other roleplay tools. |
| **Markdown** | One `## Name` heading per entry with a `Keys:` line. | Reading and editing in a text editor. |
| **CSV** | A spreadsheet with name, keys, content, folder, enabled, constant and probability columns. | Editing many entries in a spreadsheet. |

## Export many lorebooks at once

1. In the **Lorebooks** panel, click the check-mark icon (**Select**).
2. Check each lorebook you want.
3. Click **Export** in the bar at the bottom. The **Export Lorebook** window opens.
4. Pick a format. Your browser downloads one zip with one file per lorebook in that format, such as `marinara-lorebooks.zip`.

With one lorebook selected, you get that lorebook's file without a zip. To bring a zip back, import it in the **Import lorebook** window. Use **Marinara Native** so every field and folder comes back.

## Import entries from Markdown or CSV

You can add entries to a lorebook from a Markdown or CSV text file, for example one you edited after exporting.

1. Open the lorebook, click **…** (**More actions**) in the editor header, then **Import entries from Markdown or CSV**.
2. In the **Import entries** window, click **Choose file**, or paste text into the box.
3. Check **Format**. Marinara guesses it from the text.
4. Read the preview. For Markdown, use one `## Name` heading per entry, an optional `Keys: a, b` line, then the text. For CSV, use a header row with name, keys and content, and optional folder, enabled, constant and probability columns. It shows how many entries are ready and lists errors and warnings by line.
5. Under **Import into**, pick **This lorebook** or **New lorebook**. For a new one, type a name under **New lorebook name**.
6. Under **When an entry name already exists**, pick **Skip the imported entry**, **Import as a renamed copy** or **Overwrite the existing entry**.
7. Click the **Import** button, which shows the entry count.

A toast tells you how many entries were added, overwritten and skipped.

If it did not work: the button stays off when the file has an error that affects the whole file, such as missing required columns, or when no entry is valid. Fix the lines the preview lists.

## Import a whole SillyTavern folder

To import from a full SillyTavern folder, with characters, chats and presets, see [Importing from SillyTavern](../data/importing-from-sillytavern.md).

## Related guides

- [Lorebooks Overview](overview.md)
- [Linking Lorebooks to Characters and Personas](linking-to-characters.md)
- [Semantic Search for Lorebooks](semantic-search.md)
- [Importing from SillyTavern](../data/importing-from-sillytavern.md)
