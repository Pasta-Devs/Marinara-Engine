# Sending and Streaming Messages

Type a message, send it, and watch the reply appear. Attach files, stop a reply, retry it, or read an error when one appears.

## Send a message

Before you start: your chat needs a model. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Type in the input bar at the bottom of the chat.
2. Click **Send**. In Roleplay, press <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>⌘</kbd>+<kbd>Enter</kbd> on a Mac). In Conversation and Game, press <kbd>Enter</kbd>. The message box's placeholder and a one-time tip say this too.

Your message appears, then the reply appears as it is written, at the pace set in **Streaming speed**. Only one reply can generate per chat at a time. While a reply streams, **Send** turns into a stop button.

If it did not work: with no model set for the chat, the reply fails at once with a message that no connection is configured. Pick one in [Chat settings](chat-settings.md).

### Send on Enter

Find it in **Settings → Chatting → Message box**. There is one toggle per chat mode, saved on the device you set it on, so a phone and a computer can differ.

| Chat mode     | Default | When off                                                                                                                             |
| ------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Roleplay      | Off     | <kbd>Enter</kbd> adds a new line; <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> on Mac) sends, as does **Send**. |
| Conversations | On      | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> on Mac) sends.                                                     |
| Game          | On      | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> on Mac) sends.                                                     |

Roleplay is off by default because roleplay messages are often long and need line breaks. Professor Mari has her own toggle, **Enter sends to Professor Mari**, in **Settings → General → Professor Mari**.

## Attach images and files

1. Tap the plus button in the input bar. Its menu opens: above the button on a computer, as a sheet from the bottom of the screen on a phone. On a phone, while you type, the plus button and the **Model and persona** button fold into one arrow button to leave room for your text; tap the arrow to bring them back.
2. Choose **Attach files or photos** and pick a file. It shows as a small chip above the input.
3. Send as usual.

You can also paste a picture or a file into the message box, or drop one on it, without opening the menu.

Marinara accepts images, PDF files, and plain text files (`.txt`, `.md`, `.markdown`, `.json`, `.jsonl`, `.csv`, `.log`, `.xml`, `.yaml`, `.yml`). Each file must be 20 MB or smaller. Marinara rejects a larger file or an unsupported type and shows a message.

To generate a picture to send, see [Generate a picture](#generate-a-picture).

A model can see an image only if it supports vision. For a text-only model, turn on **Image captioning** in **Chat settings → Advanced parameters**. It is off by default. Marinara then describes each image in text, with a model you pick, and sends that description in place of the image.

## Generate a picture

**Generate a picture**, in the plus menu's **Attach** section, generates a picture with your image connection and attaches it to your next message. Typing `/photo` opens it too, with anything after the command as the description.

1. Under **What it shows**, describe the picture. Marinara sends your description to the image model as written, with the chat's style profile and art style.
2. Optional: under **Who's in the picture**, tick the characters in the picture, and **Me** for your persona. Their looks are added to the description.
3. Optional: turn on **Write the prompt for me**. The chat's prompt model then turns your description and the looks of the people you picked into the image prompt, instead of sending your words as written. It reads only those, not the chat. Marinara remembers this switch for every chat. If the chat has no prompt model, or the model fails, the form shows why and no picture is generated.
4. Choose a **Shape**: **Square**, **Wide** or **Tall**. The three shapes take their sizes from **Portraits**, **Backgrounds** and **Illustrations** in **Library → Chat setups → Image settings → Canvases**, adjusted to keep the shape.
5. Choose **Generate**. A picture can take a minute. With **Review prompts before sending** on in Settings, you first see the prompt and can edit it.
6. Under **How it's sent**, choose how the model reads the picture: **Sent in the chat** (the model reads that you sent it) or **Reference for the narrator** (the model reads it as a reference picture from you, not part of the story). Conversation starts on **Sent in the chat**, Roleplay on **Reference for the narrator**, every time the form opens. The model reads your description to know what the picture shows.
7. Choose **Attach**. The picture shows as a chip above the input, like an attached file, and is sent with your next message.

Before attaching, **Edit** opens the picture in the full image viewer, where you can regenerate it with a changed prompt or, if your connection supports it, edit it by painting over an area. **Attach** uses the picture that is showing when you close the viewer. **Change description** goes back to the first step.

Every picture you don't attach is deleted when the form closes, also when you switch chats or reload the page, so discarded attempts don't fill up the chat's gallery. The attached picture stays in the gallery.

With a NovelAI image model, each person you pick who has image tags gets their own caption in the picture. With **Write the prompt for me** on, the prompt model writes those captions too. The prompt review shows these captions, and Marinara sends them with the prompt you confirm.

Whether the people's avatars are sent to the image model as reference pictures follows the chat's own setting: in Conversation the selfie setting, in Roleplay the Illustrator's, and in Game mode the game's own setting. A [Character sheet](../characters/sprites.md#character-sheet) with **Use as reference for illustrations** on is sent even when that setting is off. When avatars or sheets were sent as references, a line under the picture says so.

An attached picture keeps its link to the gallery. Click it in the sent message to open it in the image viewer, where **Regenerate** is offered and the prompt is shown. A new version replaces the picture in the message, and deleting it from the gallery removes it from the message.

Conversation uses the chat's image connection, as selfies do. Roleplay uses the Illustrator agent's image connection. Without one, Marinara uses the default image connection.

## The plus menu

Besides **Attach files or photos** and **Generate a picture**, the plus menu offers the most-used [slash commands](slash-commands.md) as rows, so you don't have to remember them.

| Section | Conversation | Roleplay |
| --- | --- | --- |
| **Attach** | **Attach files or photos**, **Generate a picture** | **Attach files or photos**, **Generate a picture** |
| **Fun** | **Selfie**, **Video message**, **Games**, **Roll dice** | **Illustrate**, **Video clip**, **Roll dice**, **Random event**, **HTML panel** |
| **Reference** | **Link with @** | none |
| **Chat** | **Status**, **Remind me**, **New scene**, **Messages**, **Peek prompt**, **Help** | **Guide the reply**, **Impersonate**, **Speak as**, **Text a character**, **New scene**, **Messages**, **Peek prompt**, **Help** |

- **Games**, **Random event**, **Peek prompt** and **Help** run at once, as if you had typed `/games`, `/random`, `/prompt` or `/help`. Text you already typed stays in the box. **Peek prompt** opens the [prompt preview](peek-prompt.md).
- The other command rows open a form: a window on a computer, a sheet from the bottom of the screen on a phone. The form asks for the details and shows, under **Same as typing**, the command it will run. Its main button runs that command as if you had typed it, and text you already typed stays in the box.
  - **Video message** asks who. **Selfie** asks who is in the picture: pick any number of the chat's characters and **Me**, your persona. The first one you pick sends the selfie, and the others appear in it. It also asks what the picture should show.
  - **Guide the reply** asks who replies (or **Anyone**) and what direction the story should take.
  - **Status** asks for the status, and for the character when the chat has more than one.
  - **Roll dice** starts at `1d20`, with buttons from d4 to d100. You can type any dice, such as `2d6+3`.
  - **Remind me** asks how long to wait, in hours and minutes or with a button such as **15 min**, and what to remind you about.
  - **Impersonate** (Roleplay) is a submenu, see [Submenus](#submenus-and-more). **Write it as a draft** puts the reply in your message box to edit first. **Post** writes the reply and sends it at once. Both take an optional direction. **Impersonate prompt** shows the instruction that Impersonate uses in this chat. You can change it, or restore it with **Reset to default**. See [Guided Generation and Impersonate](guided-and-impersonate.md).
  - **Speak as** (Roleplay) asks who speaks, and a message. Files attached in the box are posted with that character's message, as with `/as`. Leave the message empty, with nothing attached, to have that character write their own reply.
  - **Text a character** (Roleplay) asks who you are texting, what the text says, and, with a linked Conversation, whether it goes to the linked chat or a private chat. See [Text a character from the story](connected-chats.md#text-a-character-from-the-story).
  - **New scene** asks what happens in the scene. Leave it empty to continue from the conversation so far. It branches a Roleplay scene off the chat, as `/scene` does.
  - **HTML panel** (Roleplay) asks what the panel should show, with four starters: **Map**, **Letter**, **Notice board** and **Character sheet**. The panel is rendered as a static picture without scripts, so it isn't interactive.
  - **Messages** is a submenu with **Hide messages**, **Unhide messages** and **Go to message**. The first two ask for one message number, or a first and last number, counted from the first message in the chat. In Roleplay, both can apply to one character only. **Go to message** asks for one number and scrolls to it.
  - **Illustrate** asks for an optional range of messages to draw from, such as 4 to 9, who is in the picture, and what to show. Pick any number of the chat's characters and **Me**, or pick nobody to let the scene decide. Leave the range empty for the latest messages.
  - If something is missing, such as a reminder message, the form says so next to that field and does not run the command.
  - If you close a form, it keeps what you entered for that chat until you run the command.
  - While a reply is still being generated, you can't use the form's button until the reply finishes.
  - Two characters with the same name can't be picked, because the command can't tell them apart. You also can't pick a character whose name the command would read as someone else, such as a character called Me in **Selfie**. **Illustrate** writes the people as a list, so there you also can't pick a name with a comma or a quote mark in it, or pick **Me** when a character has your persona's name. **Selfie** can send a selfie as a character whose name has a comma or a quote mark, but can't add that character to the list of others: the form says so and asks you to pick that character first. **Illustrate** also refuses a name longer than 100 characters.
- **Link with @** types `@` and opens the list of characters in the chat, as typing `@` does.

### Submenus and More

A row with an arrow, such as **Impersonate** or **Messages**, shows its choices inside the menu. The menu stays open, and a back row at the top names the current submenu. Press <kbd>Right arrow</kbd> to open a submenu, and <kbd>Left arrow</kbd> or <kbd>Escape</kbd> to go back. <kbd>Escape</kbd> closes the menu from the top level.

The last row, **More**, opens a list of every command row, with a pin on each. Every row starts pinned, which means it appears in the top level of the menu. Press a row's pin (**Move … to More**) to take it off the top level. It stays in **More**, and **Keep … in the menu** pins it again. To reorder the pinned rows, drag a row by its grip, or focus the grip and press <kbd>Alt</kbd> + <kbd>Up</kbd> or <kbd>Down</kbd>.

Roleplay and Conversation each keep their own pins. They are saved with your settings, so every device you use shows the same menu.

A row shows only when the chat can use its command: **Generate a picture**, **Selfie**, **Video message**, **Illustrate** and **Video clip** need the Illustrator agent.

Use the arrow keys to move through the menu and <kbd>Enter</kbd> to choose. <kbd>Escape</kbd> closes it. On a phone, pull the sheet down or tap outside it to close it.

## Show a gallery image inside a message

Attachments are for the model to see. A gallery link shows an image to you inside the message text. Messages accept Markdown image syntax, and Marinara resolves `card://` links to gallery files:

```text
![a caption](card://characters/<character-id>/gallery/<filename>.png)
```

In Conversation and Roleplay, the chat's **Gallery** can insert a link for you: type in its search box and click a picture in the results. You can also paste one into messages, greetings and example dialogue.

For a character's own gallery, use the portable form `card://self/gallery/<filename>`. It keeps working after the character is exported and imported. The gallery's **Copy image reference** button makes it. See [Character galleries](../characters/galleries.md#reuse-a-gallery-image-in-messages-and-greetings).

## Streaming the reply

Streaming shows the reply word by word instead of all at once. These settings are in **Settings → Chatting → Responses**.

| Setting                                         | Default | What it does                                                                                                                |
| ----------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Enable streaming**                            | On      | Shows the reply as it is written. When off, the whole reply appears when the model finishes.                                |
| **Streaming speed**                             | 50      | Slider from 1 to 100. Lower is a slower typewriter effect. It does not change how fast the model writes.                    |
| **Trim incomplete sentences from the response** | Off     | Removes an unfinished last sentence before the reply is saved. Complete replies and command-style endings stay as they are. |

## Typing and progress indicators

Before the first word arrives, you see the character's name with three animated dots. In a group chat, every replying character's name is shown. While the server prepares the prompt, a progress line cycles through these labels. Some steps run only when the chat uses that feature, so you may not see all of them.

- **Preparing context…**
- **Building prompt…**
- **Scanning lorebooks…**
- **Recalling memories…**
- **Running agents…**
- **Retrieving knowledge…**
- **Generating…**

If a character's status is busy or away, a waiting indicator shows instead of the dots. The reply starts when the character is available.

A service can refuse a request because you sent too many in a short time. Marinara then waits and tries again, up to 6 times. While it waits, a line beside the dots counts down the seconds and names the next try, for example **Rate limited. Retrying in 12s (3/6)…**. If your account has a **Requests per minute** limit, the line can also say **Pacing requests. Continuing in 4s…**. You can stop the reply while it waits.

## See the model's thinking

Some models return a hidden reasoning trace, called "thinking". When a reply has one, a brain icon (**View model thoughts**) appears on the message. Click it to read the reasoning.

For this to work, the model must return its reasoning. Some models wrap it in plain text tags. For those, set **Thinking tags** in the generation settings so Marinara can split reasoning from the reply. See [Generation Parameters](../prompts/generation-parameters.md).

## Stop a reply

Click the stop button, which is the **Send** button while a reply streams. Text that has already appeared is usually kept. Stopping on purpose never shows an error.

## Retry without retyping

If the last message is yours and the AI never replied, leave the input box empty and click **Send** (or press <kbd>Enter</kbd>). Marinara starts a new reply and adds no duplicate message. In Conversation, the button shows a circular arrow in this state. If the box holds a draft, **Send** sends the draft instead.

In Roleplay, an empty **Send** also starts a brand new reply after the AI already answered. It does not add to the previous reply. To extend the previous reply, use **Continue** in its **⋯** menu, or `/continue`. See [Message Actions](messages.md).

## When a generation error appears

A failed reply shows a toast (a short pop-up message) at the top of the screen for a few seconds, and your message gets a **Failed · Retry** line. Click **Failed** to see the reason again, or **Retry** to ask for the reply again. You can copy the toast's text.

When the chat's connection is the problem (its server can't be reached, it turned the key down, or the connection is out of credit), the toast says so in one sentence and has an **Open connection** button that opens that connection's page.

Marinara rewrites some other errors into a next step:

| Cause                                             | What the toast tells you                                                               |
| ------------------------------------------------- | -------------------------------------------------------------------------------------- |
| The model rejects a parameter it does not support | Open **Chat settings → Advanced parameters** and turn off **Send** for that parameter. |
| The model requires a parameter that is off        | Turn **Send** back on in the same place.                                               |
| The reply came back empty                         | Send your message again.                                                               |
| A reply is already generating                     | Wait, or stop it with the stop button.                                                 |
| No connection is configured                       | Set one up for the chat.                                                               |

If an error keeps happening, see [Troubleshooting](../TROUBLESHOOTING.md).

## Slow connections and mobile tabs

A long reply can take a while. You can stop it at any time. On a phone, the browser may pause a chat tab when you switch away. If a reply was streaming, Marinara shows **Finishing in background…** and then checks whether the reply finished on the server. If it has not appeared, refresh the chat in a moment. If the reply failed while you were away, the error tells you why.

## Related guides

- [Message Actions: Edit, Delete, Swipe, Regenerate](messages.md): what you can do with a message once it is sent.
- [Slash Commands Reference](slash-commands.md): every command the plus menu runs, and more.
- [Character and Persona Galleries](../characters/galleries.md): images you can show inside messages.
- [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md): fixes for errors that keep coming back.
