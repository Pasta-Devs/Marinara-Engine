# Message Actions: Edit, Delete, Swipe, Regenerate

Every message, yours or the AI's, has a toolbar. Use it to edit, delete, regenerate, hide or branch from one message.

The toolbar appears when you tap a message on a phone or tablet, or point at it on a computer.

## The message toolbar

Most used:

- **Edit** changes the message text.
- **Regenerate** asks the model for a new version of an AI reply. Each version is called a swipe.
- **Delete** removes the message.

The toolbar shows a few pinned buttons and **More actions** (⋯). More lists every action for the message with its name, so you don't have to guess what an icon means. Some actions appear only in certain situations.

Pinned by default:

- **Roleplay**: Copy, Edit, Regenerate, Peek prompt, View model thoughts, Branch from here, Delete.
- **Conversation**: Reply, Add reaction, Copy, Edit, Regenerate, Peek prompt, View model thoughts, Branch from here.

### Choose what stays on the toolbar

1. Open **More actions** on any message.
2. Tap the pin beside an action to keep it on the toolbar, or tap a filled pin to move it back into More.
3. Drag the grip beside a pinned action to move it, or focus the grip and press <kbd>Alt</kbd>+<kbd>Up</kbd> or <kbd>Alt</kbd>+<kbd>Down</kbd>.

Roleplay and Conversation keep their own choice. It applies to every chat in that mode and on every device. A pinned action that doesn't fit a message (no reasoning, no rewrite, text to speech off) is skipped on that message.

### What each action does

| Button | What it does |
| --- | --- |
| **Copy** | Copies the message text. |
| **Edit** | Opens the message for editing. |
| **Regenerate** | Creates a new swipe (another version of the reply). AI messages only. Also on your messages in Roleplay, and on your Impersonate messages in Conversation. |
| **Delete** | Deletes the message. |
| **Translate** / **Hide translation** | Translates the message into your language, then hides the translation. |
| **Add reaction** | Opens an emoji picker. Conversation only. |
| **Change speaker** | Group chats only. Gives an AI message to another character, or to the narrator in Roleplay. See [Change who said a message](#change-who-said-a-message). |
| **Hide from AI** / **Unhide from AI** | Stops or resumes sending this message to the model. In a Roleplay group chat, opens a character chooser. |
| **Bookmark, pin or note** | Bookmarks the message, pins it so it stays in the prompt past the history limit (up to 10 per chat), or adds a **Private note**. The model never sees a note unless you turn on **Show the note to the narrator character**, which works in one-character chats and in group chats with individual replies. |
| **Masks** | Roleplay only, while the **Masks** command is on. Shows the truth behind the message's masked phrases, so you can read, change or remove it. See [Hide a truth behind a phrase](../roleplay/commands.md#hide-a-truth-behind-a-phrase). |
| **Branch from here** | Copies the chat up to this message into a new branch. Not in scene chats. |
| **Clone from here** | Copies a scene chat up to this message into a new Roleplay. Scene chats only. |
| **Peek prompt** | Shows the exact prompt for this reply. Latest AI message only. |
| **Stored guidance** | Shows the direction that guided this reply. Only for replies made with guidance or Impersonate. |
| **View model thoughts** | Opens the model's hidden reasoning. Only if the model returned reasoning. |
| **Show original before rewrite** / **Show rewritten version** | Switches between the original and rewritten text when an agent (a helper that runs alongside replies) rewrote the message. |
| **Mark as new start** | Roleplay only. Starts the model's memory of the chat at this message, when advanced memory (Marinara's long-term memory feature) is on. See [Advanced Memory Recall](../agents/advanced-memory.md). |
| **Speak** / **Stop speaking** | Reads the message aloud when text to speech is on. |
| **Voice controls** | Roleplay only. Opens speak, pause, clear cached audio and volume for this message. |
| **Pause speaking** / **Resume speaking** / **Restart speaking** | Controls spoken audio when text to speech (a voice reads messages aloud) is on and speaking. |

More: [Peek prompt](peek-prompt.md), [Chat Branches](branches.md), [Scenes](../roleplay/scenes.md) (a scene chat is a short Roleplay branched off a chat), [Message Translation](../integrations/message-translation.md), [Text to Speech (TTS) Setup](../media/tts-setup.md), [Guided Generation and Impersonate](guided-and-impersonate.md), [private notes](../roleplay/commands.md#your-private-notes).

## Edit a message

1. Click **Edit** on the message. The text becomes an editable box.
2. Change the text.
3. Click **Save**, or press <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> on a Mac).
4. To stop without saving, click **Cancel** or press <kbd>Esc</kbd>.

Two settings in **Settings → General → Input & editing** start an edit faster. Both are on by default.

- **Up arrow edits last message**: press <kbd>Up</kbd> while the input box is empty.
- **Double-click edits messages in Roleplay**: double-click or double-tap a Roleplay message.

## Delete a message

1. Click **Delete** on the message. The **Delete message?** dialog opens.
2. Choose one option.

| Option | What it does |
| --- | --- |
| **Delete this swipe only (1 of 3)** | Removes the swipe you are viewing. Shown only with more than one swipe. |
| **Delete other swipes** | Keeps the swipe you are viewing and removes the rest. Shown only with more than one swipe. |
| **Delete message** | Removes the message and all its swipes. |
| **Select more messages…** | Selects this message and every message below it and opens the selection bar. |
| **Cancel** | Closes the dialog. |

In the selection bar, click messages to add them. **Select all messages above** and **Select all messages below** extend the selection, **Unselect all** clears it, and **Delete selected** deletes the selected messages. The bar shows how many are selected.

## Swipes: alternate replies

A swipe is one version of an AI reply. One message can hold several, so you can compare answers and keep the one you like. In Conversation and Roleplay, AI replies have a swipe control that shows the active swipe and the total, such as "2/4". To show it only once a message has two or more swipes, turn off **Always show swipe controls** in **Settings → Appearance**.

- **Previous swipe** and **Next swipe** step through the swipes.
- The number box jumps to a swipe. Type a number and press <kbd>Enter</kbd>. Its label is **Jump to swipe 1-N**.
- On the newest swipe, the forward button becomes **Generate next swipe** and creates a new swipe.

You cannot delete the last swipe. The app says "Cannot delete the last remaining swipe". Use **Delete message** instead.

## Regenerate, continue and retry

These three look alike and do different things.

| Action | Result |
| --- | --- |
| **Regenerate** | A new swipe. The original is kept. On a touch screen the app first asks "Regenerate this message as a new swipe?". When **Use drafts to guide replies** is on and the message box has text, the button reads **Regenerate (guided)**. |
| `/continue` | More text on the same message, with no new swipe. |
| Empty **Send** | A fresh reply. |

### Continue a reply

Type `/continue` (or `/cont`) in the input box and send it. The model picks up where its last reply stopped.

```text
/continue
```

Marinara adds a blank line before the new text. To attach it directly to the last character, turn off **Settings → General → Responses → Add a new line before /continue text**.

### Retry with an empty Send

If the last message is yours and the input box is empty, **Send** retries instead of sending. In Roleplay, an empty **Send** also starts a new turn after the AI already answered. It never adds to the previous reply. See [Sending and Streaming](sending-and-streaming.md#retry-without-retyping).

## Hide a message from the AI

Click **Hide from AI** to keep a message out of the prompt on later turns. The message stays visible to you with a **Hidden from AI** label. Click **Unhide from AI** to send it again.

In a Roleplay group chat, **Hide from AI** opens an avatar chooser. Pick the group avatar to hide the message from everyone, or pick one or more characters to hide it only from them. A crossed-eye marker on the message shows who cannot see it. In a one-character chat, the button hides or unhides directly.

If you hide a message from one character and the message contains a whisper to them, they still receive the whisper but not the rest of the message. Hiding from everyone removes the whispers too. See [Whispers and secrets](../roleplay/commands.md#whispers-and-secrets).

To hide a range, use `/hide` and `/unhide`. See [Slash Commands](slash-commands.md). Message numbers start at 1 at the first message.

When advanced memory's **Decide who sees new messages** is on, new messages in a one-by-one group chat are hidden from absent characters automatically. Your own choice always wins. See [Deciding who sees new messages](../agents/advanced-memory.md#deciding-who-sees-new-messages).

## Change who said a message

In a group chat, you can give an AI message to another speaker without deleting it.

1. Open **More actions** on the message and click **Change speaker**. On a computer, you can also right-click the message.
2. Pick a character. In Roleplay, you can also pick **Narrator**.

The message shows the new speaker, and later turns read it as theirs. Its text, swipes, reasoning and time stay the same.

- Every swipe the message has now changes with it, also when different speakers wrote them. A swipe you generate later belongs to whoever writes it.
- If the message was hidden from the character you pick, that character can read it again.
- A **Grouped** Conversation message that names its speakers in the text has no **Change speaker** button. Edit the names in the text instead.

## Message display toggles

These are in **Settings → Advanced → Message tools**.

| Toggle | Default | What it shows |
| --- | --- | --- |
| **Show message numbers** | Off | A number on each message, the same numbers `/goto`, `/hide` and `/unhide` use. |
| **Show token usage on messages** | Off | Prompt and completion tokens for each AI reply (tokens are small pieces of text the model counts), plus cache hits and reply time when available. |
| **Show model name on messages** | Off | The model that wrote each reply. |
| **Show when older messages were left out** | On | A note under a reply, such as "1109 older messages not sent", when older messages did not fit in the prompt. Notes about a cut-off or empty reply always show. |

## Related guides

- [Sending and Streaming Messages](sending-and-streaming.md): send, stop and retry replies.
- [Chat Branches](branches.md): **Branch from here** and the branch list.
- [Guided Generation and Impersonate](guided-and-impersonate.md): guided regenerates and stored guidance.
- [Slash Commands Reference](slash-commands.md): `/continue`, `/hide`, `/unhide` and `/goto`.
