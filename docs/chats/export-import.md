# Exporting and Importing Chats

Save a chat to a file, share it as a readable story, or load a chat file from Marinara or SillyTavern (another roleplay chat app) back in. You can export one chat, part of a chat, or many chats at once.

## File formats you will see

| Format | What it is | Import it back? |
| --- | --- | --- |
| **JSONL** | JSON Lines, a plain text file with one message per line. The default format. | Yes |
| **Text** | A readable `.txt` transcript. | No |
| **Markdown** | A readable `.md` file. It starts with the chat name and the dates it covers, then each message under its speaker's name. | No |
| **Story** | A styled `.html` web page with each speaker's name and avatar. Open it in a browser to read, share or print it. | No |

**Markdown** and **Story** files leave out system messages and messages hidden from you. Chat import accepts **JSONL** files, alone or packed in a `.zip`, so export as **JSONL** if you want to import the chat later.

A **JSONL** file leaves out a few addresses saved with the chat: the Discord mirror webhook, the DeepLX address, the DeepL key, the Intiface address and the Music DJ folder. Importing also ignores these addresses. Enter them again in the imported chat's **Chat settings** if you use them.

A whole-chat **JSONL** file also keeps the chat's memory: the memory recall memories of any chat, and in a Roleplay chat its Advanced Memory scene summaries, recollections and settings. The imported chat keeps this memory, whether you import it on this install or another one. Its characters are matched by id first, then by name. The file has no search vectors, so your embedding source rebuilds them in the background after the import. Advanced Memory recalls its scenes from the first reply, and memory recall memories are recalled once their vectors are built. A range export leaves the memory out.

## Export a single chat

1. Open the chat.
2. Open **Chat settings** and expand **Chat branches**, under **Chat name**. The export buttons are in this section even if the chat has only one branch.
3. Tap **JSONL**, **Text**, **Markdown** or **Story**.

Your browser downloads the file. The file contains the branch you are viewing, with its messages.

## Export part of a chat

Use **Export a range** to save only some messages. It is not available in Game chats.

1. In **Chat branches**, click **Export a range**.
2. Click the first message, then the last message. A hint reads "Select the first and last message to export."
3. Click **Export selected**.
4. In the **Export messages** dialog, check the message count and the first and last message, then choose **Text**, **Markdown**, **JSONL** or **Story**.

Marinara exports every message from the first to the last one you picked. Click **Cancel** to stop without exporting.

## Export several chats at once

You can pick chats in the **Import / Export** window, or select them in the list.

From the **Import / Export** window:

1. In **Chats**, click the tab for the mode you want: **CONVO**, **RP** or **GM**. The window lists only that tab's chats.
2. Click **Import / Export** at the top of the panel. The **Import / Export chats** window opens.
3. Click **Export**.
4. Tick the chats you want. **Select all** ticks every chat shown, and **Add all** on a folder adds the chats in it and its subfolders. Search to narrow the list.
5. Click **Export (N)**.

From the list:

1. Click **More actions** (the **⋯** button beside the sort menu), then **Select chats**.
2. Click each chat you want. A bar at the bottom shows the count, such as "3 selected".
3. Click **Export** in the bar.

Either way, your browser downloads a `.zip` file with one **JSONL** file per chat. Bulk export always uses **JSONL**. The selection bar can also delete, move and apply a profile to the chats: see [Selecting multiple chats](managing-chats.md#selecting-multiple-chats).

## Import a chat as a new chat

This makes new chats from `.jsonl` files saved by Marinara or exported from SillyTavern, or from a `.zip` of them, such as a bulk export.

1. In **Chats**, click **Import / Export** at the top of the panel. The **Import / Export chats** window opens.
2. Click **Import**.
3. Drop one or more files on the window, or click it to browse. Each file can be a `.jsonl` chat or a `.zip` of `.jsonl` chats.

The window closes automatically and a message says what was imported. Marinara then switches to the imported chat's mode tab and opens it. With several files, it opens the last one. The window stays open and shows a list if a file failed or a chat needs your attention, for example because its persona is not in your library.

A Marinara export keeps its mode. A SillyTavern file becomes a Roleplay chat. A chat whose file names a character is linked to the character with that name in your library. For SillyTavern files in more depth, see [Importing from SillyTavern](../data/importing-from-sillytavern.md).

If it did not work: the window shows the reason next to the file. A `.zip` with no `.jsonl` file inside reads "No importable files were found inside that ZIP archive."

## Import a chat as a new branch

This loads a `.jsonl` file into a chat you already have, as a new branch. See [Chat Branches](branches.md).

1. Open the chat you want to add the branch to.
2. Open **Chat settings**, expand **Chat branches**, and click **Import**.
3. Choose one `.jsonl` file exported from SillyTavern or Marinara.

You see "Imported N messages as a new branch", and Marinara switches to the new branch. It joins the chat's branch group and reuses the open chat's characters, persona, connection and prompt preset.

If it did not work: a message reads **Import failed** with the reason.

## Include reasoning and private notes in exports

Two settings decide whether hidden text goes into export files. Both are toggles in **Settings → Advanced → Message tools**, and both are off by default. They affect single-chat and `.zip` exports.

| Setting | When on |
| --- | --- |
| **Include reasoning in exports** | Adds the model's saved thinking to every format. In **Markdown** and **Story** files it sits in a collapsible **Thinking** section under the message. |
| **Include private notes in exports** | Adds your private message notes to **JSONL** and **Text** exports. |

> **Warning:** Keep both off before you share a transcript. Hidden reasoning and private notes can contain things you did not mean to share.

## Related guides

- [Chat Branches](branches.md): the **Chat branches** section and its export buttons.
- [Managing Your Chat List](managing-chats.md): select, move and delete many chats.
- [Importing from SillyTavern](../data/importing-from-sillytavern.md): move chats, characters and more from SillyTavern.
- [Backing Up and Restoring Marinara](../data/backup-and-restore.md): save all your data at once.
