# Roleplay Commands

Commands are actions a character can take on its own in a Roleplay chat. The character writes a command inside its reply as short bracketed text, such as `[illustrate: ...]`. Marinara reads the bracket, does the action and hides the bracket from the message. Use them when you want characters to show a picture, play a sound, keep a secret, hide who someone is or start a fight without you asking. All of them are optional and start off.

## Turn on a command

1. Open **Chat settings → Agents** and expand **Commands**.
2. Turn on the **Commands** switch at the top. Every command inside starts off.
3. Turn on the commands you want. A command that is greyed out shows what it still needs.

- **Illustrations**, **Video clips**: add the Illustrator agent to this chat.
- **Combat**: add the Combat agent to this chat.
- **Soundtrack**: add the Music DJ agent, and turn agents on.
- **Whisper**: use a solo chat, or a group chat with **Individual** generation.
- **Sound cues**: nothing extra to play sounds from Game assets. To generate new sounds, choose a music & sound effects account with sound effects on.
- **Gallery pictures**: pictures with a description in each character's Gallery. Up to 20 of the newest are offered, leaving out emojis and stickers. See [Describe pictures](../characters/galleries.md#describe-pictures).
- **Documents**, **HTML artifacts**, **Masks**, **Personal notes**, **Reminders**, **Rolls**, **Direct messages**, **Interruptions**: nothing extra.

**Rolls**, **Combat**, **Documents**, **Whisper** and **Masks** also ask who may use them: **All** characters, or only the **Narrator**. The narrator is the character you choose under **Narrator character**. The narrator can use narrator-only commands and read everyone's notes, reminders, whispers and masks.

If it did not work: a greyed-out command is missing its agent or chat type. Read the line under its switch.

## Illustrations

Before you start: add the Illustrator agent to the chat and turn on **Illustrations**.

A character can ask for an image with `[illustrate: subject="..." characters="..."]`. The image uses the chat's Illustrator settings and appears below the message.

Turn on **Render in-line** to show each image inside the message, where the character wrote the command. Select an image to see its prompt. To remove an image, right-click it, or press and hold it on a phone, and select **Remove from message**. The setting applies to new images only. Images the Illustrator agent makes on its own, and the visual novel layout, do not change.

You can also make an illustration yourself with `/illustrate`. In Roleplay it needs the Illustrator agent.

## Sound cues

Turn on **Sound cues** to let a character play a short sound with `[sound: description="..."]`. Marinara first looks for a matching sound effect in [Game assets](../game/game-assets.md): the starter sounds, your uploads and sounds generated before. Marinara searches the same way as in Game mode: by the words in folder and file names, and by meaning when [Match assets by meaning](../game/game-assets.md#match-assets-by-meaning) is on.

**Sound source** sets what happens when no sound matches:

| Option                               | When no sound effect matches                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| **Library, then generate** (default) | Marinara generates a new sound with the **Sound effects account** and saves it in Game assets, where later cues can find it. |
| **Library only**                     | No sound plays. Marinara generates nothing, so you need no account.                                                          |

If it did not work: with **Library only**, upload a sound whose file name says what it is, or turn on **Match assets by meaning**.

## Artifacts on demand

Turn on **HTML artifacts** to let the narrator make one in-world object, such as a spellbook page, a sign, a sketch on a letter or a terminal readout. The command is `[html: prompt="..."]`. It needs no agent. You can also ask for one yourself with `/html <what you want>`.

The artifact appears where the narrator placed the command, after the reply finishes. In the visual novel layout you see only a marker. A reply can make at most 3 artifacts, and each is a separate model request. The request uses the **Immersive HTML** agent's connection if it has one, then your default agent connection, then the chat's connection. That connection's **Parallel requests** setting (in the account editor) sets how many run at once. For a plain styled page, the built-in **Documents** kinds are free and instant.

The narrator does not see the artifact's HTML. In later turns, the narrator sees a short plain-text version: the artifact's readable text and one line on how it looks. Open the "used html command" marker under the message to read or edit that text, or to delete the artifact, which also removes it from the narrator's memory. If making the artifact fails, the marker says why.

## Let characters start a fight

Before you start: install **Combat** from **Agents → Agent organizer**, add the **Combat** agent to this chat, and turn on the **Combat** command.

A character can then start a fight with `[combat]` when the scene turns to combat. The Combat agent then starts tracking an encounter based on the current scene. With this command on, the Combat agent does not run on every reply. It runs only after a `[combat]` command or while an encounter is already running.

Choose **Who can start combat**: **All** characters, or only the **Narrator**. You can still start a fight yourself with **Encounter**. See [Combat Encounters (Roleplay)](combat-encounters.md).

## Whispers and secrets

Turn on **Whisper** for private asides, secrets and visions inside a reply. The command is `[whisper: character="name" text="the secret"]`. Name exactly one character in the chat, or your persona. Only that character, the narrator and the sender get the text in their prompts. The sender is the character who whispered, or your persona when you use Impersonate. Marinara ignores a whisper with an unknown or ambiguous name, so the secret does not leak.

- **Reveal a secret** shows a whisper on your screen. It changes only what you see, not what characters know. Whispers to your persona are visible at once.
- When a voice reads the reply, it whispers what was whispered to your persona. Whispers to a character are never read aloud. See [Whispers to your persona](../media/tts-setup.md#whispers-to-your-persona).
- **Edit whisper** lets you change the text, then **Save**. To remove a whisper, clear its text and **Save**. **Cancel** leaves it as it was.
- You can write a whisper in your own message to whisper to one character. The same bracketed command works when you edit a character's or narrator's message. The text can span lines and keep quotes, such as `text=""I love you.""`.
- A message that contains only a whisper is hidden from the characters who are not meant to receive it.
- If you use **Hide from AI** on a message for some characters, the whisper's recipient still gets the whisper but none of the rest of the message.

Agents can read whispers too:

- These agents read them: Echo Chamber, trackers, Lorebook Keeper and Long-Term Memory. In group chats, **Smart** response order reads them too, so a whisper can make that character reply next.
- Each whisper is marked private and names its recipient. An agent may use a whisper in what it writes, such as a lorebook entry or a tracker note, and other characters can then see that text.
- In a hosted multiplayer room, agents and **Smart** response order get no whispers.
- Relationship Tracker and Memory Nag read the chat themselves and do not see whispers.

## Hide a truth behind a phrase

Turn on **Masks** to let a character or the narrator hide something from you, such as who a stranger is or what a box holds, and settle the truth in advance. The command is `[mask: show="a man in a green sweater" truth="Joe Smith"]`. You read only the phrase, as part of the sentence. Later replies get the phrase and the truth, so the story stays consistent. Masks work in solo chats and in both kinds of group chat.

Who gets the truth in their prompt:

- In a solo chat, or with **Merged (narrator)** generation: the character or narrator who replies.
- With **Individual** generation: the character who wrote the mask, the narrator, and characters the mask names with `known="name, name"`. Marinara ignores a name it does not know, or one that fits two characters. Everyone else gets only the phrase.
- Your persona gets only the phrase when you use **Impersonate**.

**Masked phrases**, under the switch, sets what you see:

| Option               | What you see                                                                           |
| -------------------- | -------------------------------------------------------------------------------------- |
| **Hidden** (default) | Nothing marks the phrase, and no notice says that a character used a mask.             |
| **Spoiler**          | The phrase has a dotted underline. Select it to read its truth, or to choose **Edit**. |

To read, change or remove a mask, also with **Hidden**:

1. Under the message, open **More actions** and choose **Masks**. While the command is on, every message has this entry, so it does not give a mask away.
2. Change the text under **Truth**, then choose **Save**. With **Individual** generation you can also turn characters on under **Who else knows the truth**.
3. To take a mask off, choose **Remove**. The phrase stays in the message. Later replies no longer get the truth.

You can write a mask in your own message, or when you edit any message. When you edit a message that has a mask, keep its phrase in the text. If you delete or reword the phrase, the mask goes too.

> **Note:** The truth can still reach you in other ways. A character may let it slip in a reply. Agents that read whispers, such as trackers and Lorebook Keeper, read masks too, and what they write may give the truth away. [Peek prompt](../chats/peek-prompt.md) shows the whole prompt, with every truth in it.

Chat summaries and [Advanced Memory Recall](../agents/advanced-memory.md) read only the phrase. In a hosted multiplayer room, guests and agents get only the phrase too.

## Notes in a Merged group

With **Merged (narrator)** generation, one reply voices every character, so the narrator keeps all the notes and reminders:

- A note that names no character is the narrator's own, for story threads it wants to keep in mind. If you picked a **Narrator character**, it is that character's note.
- The narrator can also keep a note for one character, such as their secrets or plans. In the prompt, the note is marked as known only to that character.
- If you switch the group to **Individual** generation, each note belongs to its owner again. A character gets only their own notes again, and the narrator character still reads all of them.

## Your private notes

Turn on **Personal notes**, then write `[notes: content="your private note"]` in your own message. Only the narrator gets these notes, not other characters or shared agents. Use the message's command details to edit or delete one. If a character is disabled or removed from the group, the narrator stops receiving that character's notes. Turning the character back on restores them.

You can also keep a note on one message:

1. Choose **Bookmark, pin or note** under the message.
2. Write a **Private note**. By default it stays private and is not sent to the model.
3. To share it with the model, turn on **Show the note to the narrator character** and pick a character. Only that character gets the note, next to that message. Sharing needs a solo chat or **Individual** group generation.

**Remove note** also stops sharing it.

## Video clips

Before you start: add the Illustrator agent to the chat and choose a video connection under Illustrator's **Scene videos**.

Turn on **Video clips** to let characters ask for a short clip of a key moment with `[video: subject="the moment" motion="what moves and how the camera moves" characters="names"]`. The model is told to prefer it over `[illustrate]` when the moment is about motion. The clip starts from the picture chosen in Illustrator's **First frame** setting (a new Illustrator picture, the character's avatar or sprite, or none). The clip plays in the reply when it is ready. Characters can ask for a clip only when the **Video run interval** allows it, and each clip counts toward **Max videos per reply** (**Settings → Images & video → Video generation**).

## Character interruptions

Turn on **Interruptions** to let a character cut off the latest message when an interruption fits. The command is `[interrupt: part="a verbatim phrase of at least three words"]`. Marinara finds that phrase in the message just before the reply, cuts the message off after the phrase, and adds a dash. A cut-off line of dialogue keeps its closing quotation mark. If the phrase is missing or appears twice, the message is not changed.

To get the original back, open the reply's command information and choose **Restore original message**. Rerolling first restores the full original, so the new reply can choose again. Picking an existing swipe applies that swipe's interruption unless you restored it. Your later manual edits are kept.

## Related guides

- [Roleplay Mode: Getting Started](getting-started.md)
- [Combat Encounters (Roleplay)](combat-encounters.md)
- [Illustrator Agent](../media/illustrator-agent.md)
- [Slash Commands Reference](../chats/slash-commands.md)
- [Choose which Commands a character can use](../conversation/getting-started.md#choose-which-commands-a-character-can-use) (Conversation mode)
