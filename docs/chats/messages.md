# Message Actions: Edit, Delete, Swipe, Regenerate

Every message, yours or the AI's, has a toolbar. Use it to edit, delete, regenerate, hide or branch from one message.

On a computer, point at a message and its toolbar appears. In Roleplay it shows **Edit**, **Copy**, **Branch from here** and **⋯** (**More actions**), with **Regenerate** and the swipe arrows under the reply. In Conversation it shows quick reactions, **Reply** and **⋯**, and **Edit** is inside **⋯**. On the newest reply, **Regenerate** and the swipe arrows stay in view without pointing at it. On a phone or tablet, long-press a message: the same actions open in a sheet. The newest reply also shows **Regenerate**, the swipe arrows and **⋯** under it, and **⋯** opens that sheet with one tap (handy with VoiceOver or TalkBack, where a double-tap is a tap).

While you read the newest message, the chat stays on it when the window changes size, a tablet turns, or a reply grows after an edit. Scroll up and a round **Jump to the latest message** arrow appears above the message box; it takes you back down.

## The message toolbar

Most used:

- **Edit** changes the message text.
- **Regenerate** asks the model for a new version of an AI reply. Each version is called a swipe.
- **Delete** removes the message.

The buttons are icons. Their labels are below. Some appear only in certain situations.

| Button                                                          | What it does                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Copy**                                                        | Copies the message text.                                                                                                                                                                                                                                                                                    |
| **Edit**                                                        | Opens the message for editing.                                                                                                                                                                                                                                                                              |
| **Regenerate**                                                  | Creates a new swipe (another version of the reply). AI messages only. Also on your messages in Roleplay, and on your Impersonate messages in Conversation.                                                                                                                                                  |
| **Delete**                                                      | Deletes the message.                                                                                                                                                                                                                                                                                        |
| **Translate** / **Hide translation**                            | Translates the message into your language, then hides the translation.                                                                                                                                                                                                                                      |
| **Add reaction**                                                | Opens an emoji picker. Conversation only.                                                                                                                                                                                                                                                                   |
| **Change speaker** | Group chats only. Gives an AI message to another character, or to the narrator in Roleplay. See [Change who said a message](#change-who-said-a-message). |
| **Hide from AI** / **Unhide from AI**                           | Stops or resumes sending this message to the model. In a Roleplay group chat it reads **Choose who to hide this from** and opens a character chooser.                                                                                                                                                    |
| **Bookmark, pin or note**                                       | Bookmarks the message, pins it so it stays in the prompt past the history limit (up to 10 per chat), or adds a **Private note**. The model never sees a note unless you turn on **Narrator sees the note**, which works in one-character chats and in group chats with individual replies. |
| **Masks** | Roleplay only, while the **Masks** command is on. Shows the truth behind the message's masked phrases, so you can read, change or remove it. See [Hide a truth behind a phrase](../roleplay/commands.md#hide-a-truth-behind-a-phrase). |
| **Branch from here**                                            | Copies the chat up to this message into a new branch. Not in scene chats.                                                                                                                                                                                                                                   |
| **Clone from here**                                             | Copies a scene chat up to this message into a new Roleplay. Scene chats only.                                                                                                                                                                                                                               |
| **Peek prompt**                                                 | Shows the exact prompt for this reply. Latest AI message only.                                                                                                                                                                                                                                              |
| **Stored guidance**                                             | Shows the direction that steered this reply. Only for replies made with guidance or Impersonate.                                                                                                                                                                                                            |
| **View model thoughts**                                         | Opens the model's hidden reasoning. Only if the model returned reasoning.                                                                                                                                                                                                                                   |
| **Show original before rewrite** / **Show rewritten version**   | Switches between the original and rewritten text when an agent (a helper that runs alongside replies) rewrote the message.                                                                                                                                                                                  |
| **Mark as new start**                                           | Roleplay only. Starts the model's memory of the chat at this message, when advanced memory (Marinara's long-term memory feature) is on. See [Advanced Memory](../agents/memory.md).                                                                                                                         |
| **Pause speaking** / **Resume speaking** / **Restart speaking** | Controls spoken audio when text to speech (a voice reads messages aloud) is on and speaking.                                                                                                                                                                                                                |

More: [Peek prompt](peek-prompt.md), [Chat Branches](branches.md), [Scenes](../roleplay/scenes.md) (a scene chat is a short Roleplay branched off a chat), [Message Translation](../integrations/message-translation.md), [Text to Speech (TTS) Setup](../media/tts-setup.md), [Guided Generation and Impersonate](guided-and-impersonate.md), [private notes](../roleplay/commands.md#your-private-notes).

## Edit a message

1. Open the message for editing:
   - In Roleplay, click **Edit** (the pencil) on the message.
   - In Conversation, click **⋯** (**More actions**) on the message, then **Edit**.
   - On a phone or tablet, long-press the message and tap **Edit**.
2. Change the text.
3. Click **Save** (**save** in Conversation), or press <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> on a Mac). <kbd>Enter</kbd> alone starts a new line. On a computer, the buttons show the keys: **Esc cancel** and **Ctrl+Enter save**.
4. To stop without saving, click **Cancel** (**cancel** in Conversation) or press <kbd>Esc</kbd>.

Two settings in **Settings → Chatting → Editing & swipes** start an edit faster. Both are on by default.

- **Up Arrow edits last message**: press <kbd>Up</kbd> while the input box is empty to edit the latest message, yours or the AI's. <kbd>Ctrl</kbd>+<kbd>Up</kbd> edits your own latest message instead. The cursor starts at the end of the text, and saving or cancelling puts you back in the input box.
- **Double-click edits messages in Roleplay**: double-click or double-tap a Roleplay message.

## Delete a message

1. Click **Delete** on the message. The **Delete message?** dialog opens.
2. Choose one option.

| Option                           | What it does                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| **Delete only this swipe (1/3)** | Removes the swipe you are viewing. Shown only with more than one swipe.                    |
| **Delete all other swipes**      | Keeps the swipe you are viewing and removes the rest. Shown only with more than one swipe. |
| **Delete this message**          | Removes the message and all its swipes.                                                    |
| **Delete more**                  | Selects this message and every message below it and opens the selection bar.               |
| **Cancel**                       | Closes the dialog.                                                                         |

In the selection bar, click messages to add them. **Select all messages above** and **Select all messages below** extend the selection, **Unselect all** clears it, and **Delete selected** deletes the selected messages. The bar shows how many are selected.

Deleted messages go to the chat's Trash. To bring one back, click **Undo** on the notice, or **Restore** it in the **Trash** tab of the chat's message search within 30 days.

## Swipes: alternate replies

A swipe is one version of an AI reply. One message can hold several, so you can compare answers and keep the one you like. In Conversation and Roleplay, AI replies have a swipe control that shows the active swipe and the total, such as "2/4". To show it only once a message has two or more swipes, turn off **Always show swipe controls** in **Settings → Appearance**.

- **Previous swipe** and **Next swipe** step through the swipes.
- The number box jumps to a swipe. Type a number and press <kbd>Enter</kbd>. Its label is **Jump to swipe 1-N**.
- On the newest swipe, the forward button becomes **Generate next swipe** and creates a new swipe.

You cannot delete the last swipe. The app says "Cannot delete the last remaining swipe". Use **Delete message** instead.

## Touch gestures

In the new layout on a phone or tablet, swipes and long-presses replace the buttons that show on hover on a computer.

- **Swipe the newest reply** left or right to move between its swipes. Swiping left past the last one asks "Generate a new reply?" before it makes one, because a new reply costs a request.
- **Swipe the title** in the top bar left or right to move between your open tabs. Home counts as the tab before the first one. This works in the phone layout, which a tablet uses when held upright; turned sideways, a tablet shows the tab bar instead.
- **Swipe a chat** in the chat list to the left to show **Pin**, **Rename**, **Tags** and **Delete**.
- **Long-press a message** for its actions: Regenerate, Edit, Copy, Branch and the rest. Holding a message doesn't select its text. To copy part of a message, open **Edit** and select the words there. On the newest reply, **⋯** under it opens the same actions with a tap.
- **Long-press a chat** in the chat list for the same actions.

Turn the swipes off with **Swipe gestures on touch screens** in **Settings › Touch gestures** on a phone, or at the end of **Settings › General** on a tablet. Long-press keeps working either way. See [Shortcuts and Gestures](../home/shortcuts-and-gestures.md#turning-swipes-off).

The first time Marinara opens on a phone, tablet or computer, a short walkthrough shows where things are on that kind of device, including these gestures on touch screens. After a chat's first reply, one small tip may show; a chat shows at most one a visit. Each chat mode's help opens from **What's on this screen?** in Chat settings (see [Help for each chat mode](../home/tutorial.md#help-for-each-chat-mode)). Replay the walkthrough, or reset the tips, from **Settings › General › Confirmations & help › Walkthroughs**.

## Read older messages

A chat opens on its newest messages. In Conversation and Roleplay, scroll up to the top and the next older messages load by themselves, twice. After that, keep scrolling up past the top, or pull down with a finger. A ring fills beside **Keep pulling**, and when it reads **Release to load**, let go. You can also click **Load more** at the top. Your place stays where it was.

In a long chat, Marinara draws only part of it at a time. When you have gone far back, **Show newer** and **Latest** at the bottom bring you forward again. Change how many messages load at once with **Messages per page** in **Settings → Chatting**.

## Regenerate, continue and retry

These three look alike and do different things.

| Action                        | Result                                                                                                                                                                            |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Regenerate**                | A new swipe. The original is kept. On a touch screen the app asks "Generate a new reply?" the first time only, as a computer never asks; after you pick **Generate** it doesn't ask again (turn the question back on with **Ask before Regenerate on touch screens** in **Settings › Chatting › Editing & swipes**). When **Use drafts to guide replies** is on and the message box has text, the button reads **Regenerate (guided)**. |
| **Continue** (or `/continue`) | More text on the same message, with no new swipe.                                                                                                                                 |
| Empty **Send**                | A fresh reply.                                                                                                                                                                    |

### Continue a reply

Open **⋯** on the last AI reply and pick **Continue** (on a phone or tablet, hold the message). The model picks up where its last reply stopped and the new text streams into the same message, on the swipe you are looking at. Continue only shows on the chat's last message, when it is an AI reply.

To keep Continue on the message, pick it in **Settings → Chatting → Message buttons**. It sits under the message, next to **Regenerate**.

You can also type `/continue` (or `/cont`) in the input box and send it:

```text
/continue
```

Marinara adds a blank line before the new text. To attach it directly to the last character, turn off **Settings → Chatting → Responses → Add a new line before Continue text**.

### Retry with an empty Send

If the last message is yours and the input box is empty, **Send** retries instead of sending. In Roleplay, an empty **Send** also starts a new turn after the AI already answered. It never adds to the previous reply. See [Sending and Streaming](sending-and-streaming.md#retry-without-retyping).

## Hide a message from the AI

Click **Hide from AI** to keep a message out of the prompt on later turns. The message stays visible to you with a **Hidden from AI** label. Click **Unhide from AI** to send it again.

In a Roleplay group chat, the item reads **Choose who to hide this from** (or **Change who this is hidden from** once it is hidden) and opens an avatar chooser. Pick the group avatar to hide the message from everyone, or pick one or more characters to hide it only from them. A crossed-eye marker on the message shows who cannot see it. In a one-character chat, the button hides or unhides directly.

If you hide a message from one character and the message contains a whisper to them, they still receive the whisper but not the rest of the message. Hiding from everyone removes the whispers too. See [Whispers and secrets](../roleplay/commands.md#whispers-and-secrets).

To hide a range, use `/hide` and `/unhide`. See [Slash Commands](slash-commands.md). Message numbers start at 1 at the first message.

When advanced memory's **Decide who sees new messages** is on, new messages in a one-by-one group chat are hidden from absent characters automatically. Your own choice always wins. See [Deciding who sees new messages](../agents/advanced-memory.md#deciding-who-sees-new-messages).

## Change who said a message

In a group chat, you can give an AI message to another speaker without deleting it.

1. Open **⋯** (**More actions**) on the message and click **Change speaker**. On a computer, you can also right-click the message.
2. Pick a character. In Roleplay, you can also pick **Narrator**.

The message shows the new speaker, and later turns read it as theirs. Its text, swipes, reasoning and time stay the same.

- Every swipe the message has now changes with it, also when different speakers wrote them. A swipe you generate later belongs to whoever writes it.
- If the message was hidden from the character you pick, that character can read it again.
- A **Grouped** Conversation message that names its speakers in the text has no **Change speaker** button. Edit the names in the text instead.

## Open a character's card from a message

Click or tap a character's picture beside their message to see it full size. The viewer's **Open {name}'s character card** button (the person icon) closes it and opens that character's card, so you can edit them without leaving through Chat settings. In a group reply with turning pictures, it opens the character shown when you tapped.

## Message display toggles

These are in **Settings → Chatting → Message info**.

| Toggle                                  | Default | What it shows                                                                                                                                                  |
| --------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Show message numbers**                | Off     | A number on each message, the same numbers `/goto`, `/hide` and `/unhide` use.                                                                                 |
| **Show token usage on messages**        | Off     | Prompt and completion tokens for each AI reply (tokens are small pieces of text the model counts), plus cache hits and reply time when available.              |
| **Show model name on messages**         | Off     | The model that wrote each reply.                                                                                                                               |
| **Show when older messages were left out** | On      | A note under a reply, such as "1109 older messages not sent", when older messages did not fit in the prompt. Notes about a cut-off or empty reply always show. |

## Related guides

- [Sending and Streaming Messages](sending-and-streaming.md): send, stop and retry replies.
- [Chat Branches](branches.md): **Branch from here** and the branch list.
- [Guided Generation and Impersonate](guided-and-impersonate.md): guided regenerates and stored guidance.
- [Slash Commands Reference](slash-commands.md): `/continue`, `/hide`, `/unhide` and `/goto`.
