# Slash Commands Reference

A slash command is a shortcut you type in the message box, starting with `/`, to do something quickly. Some change the screen at once. Others ask the model to write something.

## How slash commands work

1. Type the command in the message box at the bottom of a chat.
2. Click **Send**, or press <kbd>Enter</kbd> if **Send on Enter** is on for your chat mode. See [Sending and Streaming](sending-and-streaming.md#send-on-enter).

If a command can't run, for example because a name is misspelled, Marinara tells you why and puts what you typed, with any attached files, back in the box. Correct it and send it again.

As soon as you type `/`, a menu of matching commands appears above the box. Each row shows the command format and a short description. Click a row to fill it into the box, add any extra text, and send. The row stays visible while you type the space after a command's name, so you can still read its format. The first <kbd>Enter</kbd> then only closes the menu. The box hint also mentions commands: **Write your response, / for commands** in Roleplay, and "Message @Alice, / for commands" in Conversation. On a phone the box is too narrow for that, so its hint is just **Message…** or **Write…**; typing `/` still opens the menu. The plus menu next to the box offers the most-used commands as rows, and most of them open a form that fills in the command for you: see [The plus menu](sending-and-streaming.md#the-plus-menu). That includes `/hide`, `/unhide`, `/goto`, `/scene` and `/prompt` in both modes, and in Roleplay `/as`, `/dm`, `/html` and the `/impersonate` commands.

In the tables, the format of each command is in its row. Replace bracketed labels such as `[name]` or `[range]` with your own values and do not type the brackets. Inputs marked `(optional)` can be left out. A `|` separates alternatives. Many commands have shorter aliases, such as `/cont` for `/continue`. To see every command in the app, type:

```text
/help
```

Some commands run in your browser and cost nothing. Others ask the model to write text, which uses your connection and may use tokens (the units that services count and bill).

Slash commands work in the Conversation and Roleplay message boxes. In Game, only a bare `/illustrate` (or `/ill`) with no range or prompt works, and only when Game illustrations are set up with an image connection. Anything else that starts with a slash is sent as normal text. In Roleplay and Conversation, the commands `/illustrate`, `/selfie` and `/video` need the Illustrator agent and appear only when it is installed.

Several commands use message numbers. Marinara counts from the first message in the chat as number 1. `/goto`, `/hide` and `/unhide` use these numbers. **Show message numbers** displays them. See [Message Actions](messages.md#message-display-toggles).

## Chat and message commands

These work in Conversation and Roleplay.

| Command | What it does |
| --- | --- |
| `/help` | Lists every slash command. |
| `/send` | Posts a message as your persona without asking for a reply. Macros are filled in, as with **Send**. Format: `/send [message]`. |
| `/continue` | Adds more text to the last AI reply, without a new message. Also `/cont`. **Settings → Chatting → Responses → Add a new line before Continue text** sets whether the text starts after a blank line or at the cutoff. |
| `/swipe` | Makes a new swipe of the latest AI reply, as **Regenerate** does, as SillyTavern's `/swipe` does. Text in the message box is not used as guidance. See [Regenerate, continue and retry](messages.md#regenerate-continue-and-retry). |
| `/del` | Deletes the last message, or the last few, as SillyTavern's `/del` does. It asks first, as **Delete** does: one message opens the **Delete message** dialog, more open the selection bar with them selected, and you press **Delete selected**. Format: `/del [count (optional)]`. See [Delete a message](messages.md#delete-a-message). |
| `/goto` | Scrolls the chat to a message number. Also `/jump`, `/scroll`. Format: `/goto [number]`. |
| `/hide` | Hides messages from the model on future turns. Format: `/hide [range] [name (optional)]`. |
| `/unhide` | Sends hidden messages to the model again. Format: `/unhide [range] [name (optional)]`. |
| `/sys` | Adds a system message. It shows in the chat and guides the model, but no character says it. Also `/system`. Format: `/sys [message]`. |
| `/prompt` | Opens the prompt preview for this chat without sending a message. Typing `{{prompt}}` does the same. See [Peek prompt](peek-prompt.md). |
| `/macros` | Lists prompt macros such as `{{user}}` and `{{char}}`. Also `/macro`. |
| `/photo` | Opens **Generate a picture**, to make a picture and attach it to your next message. The text you type after the command becomes the picture's description. Needs the Illustrator agent. See [Generate a picture](sending-and-streaming.md#generate-a-picture). Format: `/photo [what it shows (optional)]`. |
| `/remind` | Sets a timer, then posts a reminder in the chat. Also `/reminder`, `/timer`. Format: `/remind [time] [message]`. |

Examples:

```text
/goto 27
/hide 3-8
/remind 30m check the oven
```

`/hide` and `/unhide` take one number, a range, or a mix: `/hide 5`, `/hide 3-8`, `/hide 2-5,9,12`. Hidden messages stay in the chat but the model does not read them.

In Roleplay, add a character name after the range to hide the messages only from that character, or to undo that. Other characters keep what they can see now.

```text
/hide 3-8 Maukie
/hide 2-5,9 "Powers That Be"
/unhide 3-8 Maukie
```

Without a name, `/unhide` only brings back messages hidden from everyone. With a name, it skips those messages.

Quote names that contain spaces. The older name-first forms such as `/hide Maukie 3-8` still work. If a name matches several characters, use the full name. Quote numeric names to tell them from message numbers, such as `/hide 1 "123"`. To see who a message is hidden from, open its **Hide from AI** avatar chooser in a group Roleplay chat.

`/remind` takes a time with `h` (hours), `m` (minutes) or `s` (seconds), then a message. The reminder is stored only in your browser session, so keep the tab open until the reminder appears.

## Story and roleplay commands

| Command | What it does |
| --- | --- |
| `/guided` | Guides the next reply. Also `/narrator`, `/narrate`, `/nar`. Format: `/guided [direction]`. |
| `/as` | Posts a message as a character, or asks that character to reply. Files attached in the box are posted with the character's message. Also `/respond`. Format: `/as [name] [message (optional)]`. |
| `/dm` | Roleplay only. Texts a story character: in the linked Conversation, or with `private` in a private chat with them. With `group` the text goes to everyone in the linked Conversation, with no character picked. The character answers there; the Roleplay doesn't reply. Also `/text`. See [Text a character from the story](connected-chats.md#text-a-character-from-the-story). Formats: `/dm [name] [message]`, `/dm private [name] [message]`, `/dm group [message]` (no name). |
| `/emote` | Lists or switches a sprite expression. Also `/emotion`, `/sprite`. Format: `/emote [expression]`. |
| `/roll` | Rolls dice and posts the result. Also `/r`, `/dice`. Format: `/roll [dice (optional)]`. |
| `/random` | Asks the model to add a surprise event. Also `/rand`, `/event`. |
| `/scene` | Starts a Roleplay scene that branches off the chat. Works in Conversation and Roleplay. Also `/rp`. Format: `/scene [description (optional)]`. |
| `/illustrate` | Roleplay only. Generates a gallery image. Needs the Illustrator agent. Also `/ill`. Format: `/illustrate [range=N-M] [characters="Name, Name"] [template=name] [prompt]`. |
| `/html` | Roleplay only. Makes one in-world artifact, such as `a spellbook page`, at the end of the latest reply. Format: `/html [what you want]`. |
| `/video` | Roleplay only. Makes a short clip of the latest reply, or of your description, under that reply. Follows Illustrator's **First frame** setting. Needs Illustrator. Format: `/video [description]`. |
| `/impersonate` | Writes a reply as your persona. It posts it, or writes a draft into your message box if **Result goes to** is **Message draft** in Chat settings. Also `/imp`. Format: `/impersonate [direction (optional)]`. |
| `/impersonate_draft` | Writes your persona's reply into the message box to edit before you send it. Nothing is posted. Also `/impd`, `/imp_draft`. Format: `/impersonate_draft [direction (optional)]`. |
| `/impersonate_post` | Writes and posts your persona's reply right away, whatever **Result goes to** says. Also `/impp`, `/imp_post`. Format: `/impersonate_post [direction (optional)]`. |
| `/impersonate_prompt` | Sets the instruction `/impersonate` uses in this chat. Also `/imp_prompt`. Format: `/impersonate_prompt [prompt or reset]`. |
| `/note` | Roleplay only. Sets this chat's Author's Note, as SillyTavern's `/note` does. With no text, it shows the note. Also `/authors_note`. Format: `/note [text (optional)]`. See [Author's Notes](../roleplay/getting-started.md#authors-notes). |

Most of these work best in Roleplay. The `/impersonate` commands are not available in Conversation.

### Steer a reply

```text
/guided make him confess he is lying
/guided respond as "Powers That Be" describe the approaching storm
```

`reply as` and `respond for` also work in place of `respond as`. See [Guided Generation and Impersonate](guided-and-impersonate.md).

### Post as a character

Leave out the message to have the model write that character's next response. Files attached in the box are posted with the character's message, as if that character sent them. With files and no message, only the files are posted. If you picked a message to reply to, the character's message replies to it.

```text
/as Dottore "The experiment begins."
/as Dottore
```

### Roll dice

`/roll 2d6` rolls two six-sided dice. Add a modifier, as in `/roll 1d20+5`. With nothing after it, `/roll` rolls `1d20`. To keep only some dice, add `kh` (keep highest) or `kl` (keep lowest) and a number: `/roll 4d6kh3` adds the highest three, and `/roll 2d20kl1` keeps the lower of two. `dl` and `dh` drop the lowest or highest instead, as in `/roll 4d6dl1`. Dice that do not count toward the total are still shown, dimmed.

### Switch a sprite

A sprite is a piece of character art that shows an expression. Type `/emote` alone to see the available expressions, or name one:

```text
/emote joy
/emote "Powers That Be" joy
```

With a name and no expression, it lists that character's expressions. It needs a Roleplay chat with sprites uploaded. See [Character sprites](../characters/sprites.md).

### Illustrate and make artifacts

`/illustrate range=12` illustrates message 12. `/illustrate range=12-18` sends messages 12 through 18 to the Illustrator. Use the same message numbers as `/goto`, lowest first, and no more than 200 messages. Hidden messages are not included. The image attaches to the last visible message in the range. Earlier messages stay available with advanced memory on. Without `range=`, the command works on the current scene. Without `template=`, a prompt you type is used as written.

`template=` draws one picture in another style from the Illustrator's **Prompt mode** picker. The chat keeps its own **Prompt mode**. Type the style's name as the picker shows it, in any letter case. Spaces, `-` and `_` count as the same, and a name with spaces goes in quotes. `template=default` is **Illustration**.

```text
/illustrate template=comic-page
/illustrate range=17 template="Comic Page" Aster holds the gate open and looks back
```

With `template=`, the text you type tells the prompt writer what to show, up to 2,000 characters, and the style still comes from the mode. **Attach card appearance** and **Send avatar references** work as they do for the Gallery's **Illustrate** button. Put `range=` and `template=` before your text, in either order. A name that matches no style lists the ones you can use. If two styles share a name, type the ID that the message shows in parentheses.

`characters=` lists who is in the picture, separated by commas. Use each character's name as it appears in the chat, or only the first name. Use `me` for your persona (if a character has your persona's name, `me` is refused: name the character or leave it out). The prompt writer then gets only those people's appearance, reference pictures and, with NovelAI, character captions. Without `characters=`, the scene decides. With text and `characters=`, the text goes to the prompt writer as guidance, up to 2,000 characters, instead of being used as written. At most 12 names.

```text
/illustrate characters="Raven, Beast Boy"
/illustrate range=12-18 characters="Raven, me" The two of them on the rooftop
```

`/html a terminal readout` needs no agent and works whether or not **HTML artifacts** is on. The narrator can ask for the same with `[html: prompt="..."]` when **HTML artifacts** is on under **Chat settings → Agents → Commands**. See [Artifacts on demand](../roleplay/commands.md#artifacts-on-demand).

### Write your reply

`/impersonate ask about the weather` writes a reply in your persona's voice. See [Write your reply with Impersonate](guided-and-impersonate.md#write-your-reply-with-impersonate).

## Conversation mode commands

These work only in a Conversation chat.

| Command | What it does |
| --- | --- |
| `/games` | Opens the installed game picker. `/game` and `/play` do the same. |
| `/selfie` | Sends a selfie with the Illustrator agent: a character's, or yours with `me`, plus what it should show. See [Ask for a selfie by hand](../conversation/selfies.md#ask-for-a-selfie-by-hand). Add `with="Name, Name"` for a group selfie. Format: `/selfie [name or me] [with="Name, Name"] [what it should show]`. |
| `/video` | Has a character send a short video message, using the chat's **Video messages** settings. See [Video messages](../conversation/selfies.md#video-messages). Format: `/video [name (optional)]`. |
| `/lastcard` | Starts Last Card with the characters in the chat. |
| `/chess` | Starts a one-on-one chess game with a character. |
| `/poker` | Starts Texas Hold'em with the characters. |
| `/8ball` | Starts one-on-one 8-ball pool with a character. `/pool` does the same. |
| `/status` | Sets or clears a character's presence status. Format: `/status [online, idle, dnd, offline or clear] [name]`. |

The game commands open that game's setup screen, and each appears only when its game agent is installed. You can play one game at a time in a chat. See [Table Games](../conversation/table-games.md).

`/status` overrides a character's presence. The status can be `online`, `idle`, `dnd` (do not disturb) or `offline`. `clear` removes the override. In a chat with several characters, add the name at the end.

```text
/status idle
/status online Alice
```

## Related guides

- [Guided Generation and Impersonate](guided-and-impersonate.md): `/guided`, `/impersonate` and quick replies.
- [Sending and Streaming Messages](sending-and-streaming.md#the-plus-menu): the plus menu, which runs the common commands for you.
- [Message Actions: Edit, Delete, Swipe, Regenerate](messages.md): `/continue`, `/hide` and `/goto` in context.
- [Prompt Macros](../prompts/macros.md): the double-brace macros you can use in messages.
