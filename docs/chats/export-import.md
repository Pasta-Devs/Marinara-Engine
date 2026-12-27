# Exporting and Importing Chats

Save a chat to a file, share it as a readable story, or load a chat file from Marinara or SillyTavern (another roleplay chat app) back in. You can export one chat, part of a chat, or many chats at once.

## File formats you will see

| Format | What it is | Import it back? |
| --- | --- | --- |
| **JSONL** | JSON Lines, a plain text file with one message per line. The default format. | Yes |
| **Text** | A readable `.txt` transcript. | No |
| **Markdown** | A readable `.md` file. It starts with the chat name and the dates it covers, then each message under its speaker's name. | No |
| **Story** | A styled `.html` web page with each speaker's name and avatar. Open it in a browser to read, share or print it. | No |

**Markdown** and **Story** files leave out system messages and messages hidden from you. Chat import accepts `.jsonl` only, so export as **JSONL** if you want to import the chat later.

A **JSONL** file leaves out a few addresses saved with the chat: the Discord mirror webhook, the DeepLX address, the DeepL key and the Intiface address. Importing also ignores these addresses. Enter them again in the imported chat's **Chat settings** if you use them.

A whole-chat **JSONL** file also keeps the chat's memory: the Memory Recall memories of any chat, and in a Roleplay chat its Advanced Memory scene summaries, recollections and settings. The imported chat keeps this memory, whether you import it on this install or another one. Its characters are matched by id first, then by name. The file has no search vectors, so your embedding source rebuilds them in the background after the import. Advanced Memory recalls its scenes from the first reply, and Memory Recall memories are recalled once their vectors are built. A range export leaves the memory out.

## Export a single chat

1. Open the chat.
2. Open **Chat settings** and expand **Chat branches**, under **Chat name**. The export buttons are in this section even if the chat has only one branch.
3. Select **Export**, then choose **JSONL**, **Plain text**, **Markdown** or **Story**.

You can also open a chat's **⋯** menu in the chat list and choose **Export**, then a format.

Your browser downloads the file. The file contains the branch you are viewing, with its messages.

## Export part of a chat

Use **Export a range** to save only some messages. It is not available in Game chats.

1. In **Chat branches**, click **Export a range**.
2. Click the first message, then the last message. A hint reads "Select the first and last message to export."
3. Click **Export selected**.
4. In the **Export messages** dialog, check the message count and the first and last message, then choose **Text**, **Markdown**, **JSONL** or **Story**.

Marinara exports every message from the first to the last one you picked. Click **Cancel** to stop without exporting.

## Export several chats at once

1. In the **Chats** sidebar, click the tab for the mode you want: **Conversation**, **Roleplay** or **Game**. Each tab exports only its own chats.
2. Click **Select chats** (the check mark) at the top of the sidebar.
3. Click each chat you want. A bar at the bottom shows the count, such as "3 selected".
4. Click **Export** in the bar.

Your browser downloads a `.zip` file with one JSONL transcript per chat. Bulk export always uses **JSONL**. See [Managing Your Chat List](managing-chats.md#selecting-multiple-chats).

## Import a chat as a new chat

This makes a new chat from a `.jsonl` file saved by Marinara or exported from SillyTavern.

1. In the **Chats** sidebar, click the tab for the mode you want. The imported chat uses the mode of the tab you have open, not the mode in the file.
2. Click the **Import** button (the download arrow) next to **New**. Its label is **Import SillyTavern or Marinara chat JSONL**. The **Import chat** strip opens at the top of the chat list with the import options. It scrolls with your chats, so search, tags and sort stay at the top. Click its **X** to close it.
3. Leave **Tag imported** and **Tag source** ticked to tag the chat **Imported** and **ST** (or **Marinara** for a chat Marinara exported), or untick them.
4. Drop your `.jsonl` file on the strip, or click **Browse…** and choose it.

You see "Imported N messages", and Marinara opens the new chat. For SillyTavern files in more depth, see [Importing from SillyTavern](../data/importing-from-sillytavern.md).

If it did not work: a small message at the bottom of the screen reads **Import failed** with the reason. Check that the file ends in `.jsonl`. A file that is not a chat (a character card or a preset, for example) is refused with `That file isn't a chat.` and nothing is imported.

## Import a chat as a new branch

This loads a `.jsonl` file into a chat you already have, as a new branch. See [Chat Branches](branches.md).

1. Open the chat you want to add the branch to.
2. Open **Chat settings**, expand **Chat branches**, and click **Import**.
3. Choose your `.jsonl` file.

You see "Imported N messages as a new branch". The branch reuses the open chat's characters, persona, connection and prompt preset.

## Include reasoning and private notes in exports

Two settings decide whether hidden text goes into export files. Both are toggles in **Settings → Data → Chat exports**, and both are off by default. They affect single-chat and `.zip` exports.

| Setting | When on |
| --- | --- |
| **Include reasoning in exports** | Adds the model's saved thinking to every format. In **Markdown** and **Story** files it sits in a collapsible **Thinking** section under the message. |
| **Include private notes in exports** | Adds your private message notes to **JSONL** and **Text** exports. |

> **Warning:** Keep both off before you share a transcript. Hidden reasoning and private notes can contain things you did not mean to share.
