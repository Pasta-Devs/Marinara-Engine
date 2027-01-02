# Guided Generation and Impersonate

You can guide a chat in two ways. With guided generation, you give the next reply a direction without posting a visible message. Impersonate has the model write your own reply. The Quick replies menu puts both next to **Send**.

## Steer a reply with /guided

Your direction is out of character. It shapes the reply but does not appear as a chat message.

1. Type `/guided` and your direction in the message box.
2. Press <kbd>Enter</kbd> or click **Send**.

The model writes its next reply aimed at your direction. For example:

```text
/guided make him admit he is lying
```

You can type `/narrator`, `/narrate` or `/nar` instead of `/guided`. In a group chat, aim the direction at one character with `respond as`, `reply as` or `respond for`:

```text
/guided respond as Alice make her admit she is lying
```

## Guide a regenerate

When you regenerate, Marinara can use the text in your message box as the direction for the new reply.

1. Open **Settings → General → Input & editing** and turn on **Use drafts to guide replies**. It is off by default.
2. In a chat, type a direction in the message box but do not send it.
3. Click **Regenerate** on the AI message. With text in the box, the button is labeled **Regenerate (guided)**.

Your direction stays in the box afterward, so you can adjust it and regenerate again. To clear it instead, turn off **Keep guidance after regenerating** in **Settings → General → Input & editing**.

If it did not work: the button must be labeled **Regenerate (guided)**. If it says only **Regenerate**, the setting is off or the box is empty.

The message remembers the direction. A later **Regenerate** with an empty box uses it again, so every new swipe follows the same direction. To go back to unguided swipes, remove it as described in [Remove stored guidance](#remove-stored-guidance). Emptying the message box does not remove it.

## Read Stored guidance

Marinara saves the direction that shaped a reply.

1. Click the **Stored guidance** icon (a scroll) on the AI message.
2. A window titled **Stored guidance** shows the direction.

The window shows where the direction came from: **/guided**, **Guided regenerate**, or **Game start** (Game mode setup). For `/guided` and guided-regenerate directions, **Copy /guided** copies a ready-to-use `/guided` command you can paste into another chat. In a group chat, it names the character who replied.

## Remove stored guidance

1. Click the **Stored guidance** icon (a scroll) on the AI message.
2. Click **Remove guidance**.

The window closes. On a guided regenerate or `/guided` reply the scroll icon goes away too. The reply you are looking at keeps its text. The next **Regenerate** writes a new swipe without the direction. Other swipes of the message keep their own guidance. A **Game start** direction cannot be removed, because it comes from Game mode setup.

## Write your reply with Impersonate

Impersonate has the model write your next message in your persona's voice. A persona is the character you play, written as `{{user}}`. See [User Personas](../characters/personas.md).

Before you start: Impersonate works only in Roleplay chats. In Conversation you see "Impersonate is not available in Conversation mode." It is not available in Game either.

1. Type `/impersonate` in the message box. Add a direction after it if you want one.
2. Press <kbd>Enter</kbd> or click **Send**.

The model posts a user message as your persona. For example, this writes a message that asks about the weather:

```text
/impersonate ask about the weather
```

The short alias is `/imp`. **Regenerate** works on a message that Impersonate wrote, so you can get another version.

A posted message counts as your turn, so agents and trackers run on it as they do on a message you type (unless **Skip agents** is on). Choosing a CYOA option with **Use CYOA as direction** on also asks for the character's reply right after. To read and edit the message before any of that happens, have Impersonate write a draft instead.

### Write a draft first

A draft goes into your message box instead of the chat. It is not saved and nothing runs until you send it: no character reply, no agents, no trackers, and no world-state changes.

1. Open **Chat settings** in a Roleplay chat and find the **Impersonate** section.
2. Set **Result goes to** to **Message draft**. The default is **Post**.
3. Type `/impersonate` and a direction if you want one, then press <kbd>Enter</kbd>.

The draft streams into your message box. A line above the box says **Writing your next message…** while it writes; click **Stop** there, or the Stop button in the box, to keep what is written so far. When it is done, edit the text and click **Send**. Until you send it, the line above the box offers:

| Button | What it does |
| --- | --- |
| **Redo** | Writes the draft again with the same direction and replaces the one in the box. |
| **Undo** | Discards the draft and restores what was in the box before. |

Marinara keeps writing the draft if you switch to another chat or tab, and the draft is in that chat's message box when you come back. Each chat has its own draft.

To choose for one time only, without changing the setting:

| Command | What it does |
| --- | --- |
| `/impersonate_draft` | Writes a draft. Also `/impd` and `/imp_draft`. |
| `/impersonate_post` | Posts the message. Also `/impp` and `/imp_post`. |

With **Quick replies** on, the menu next to **Send** has both as well: **Impersonate** follows the setting and the second action does the other one. A draft can start from an empty box, and the model then picks what you say.

With **Use CYOA as direction** on and **Result goes to** set to **Message draft**, clicking a CYOA option writes a draft that uses the option as its direction. The options stay on screen until you send.

### The Impersonate settings

These settings apply to every `/impersonate` in all your chats, on every window and device. Open **Chat settings** in a Roleplay chat and find the **Impersonate** section. See [Chat settings](chat-settings.md) for how to open the panel.

| Control | What it does |
| --- | --- |
| **Result goes to** | **Post** adds the message to the chat right away. **Message draft** writes it into your message box to edit and send yourself. See [Write a draft first](#write-a-draft-first). Default: **Post**. |
| **Prompt template** | An optional instruction sent every time you impersonate. If left empty, the chat's own prompt or the built-in default is used. It supports `{{user}}`, `{{persona_description}}` and `{{impersonate_direction}}`, placeholders Marinara replaces with real text. Pick **Built-in default** to read the default, **Copy built-in default to edit** to start a copy, **Save as** to keep a named template, and **Delete template** to remove one. |
| **Preset** | A prompt preset for impersonate replies only. Default: **Use chat default**. See [Presets](../prompts/presets.md). |
| **Connection** | The model for impersonate replies, such as a cheaper or faster one. Default: **Use chat default**. You can also pick **Random**. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md). |
| **Skip agents** | Skips agents (trackers, lorebook routers and similar helpers) during impersonate. This makes Impersonate faster and prevents it from changing world state. Off by default. A draft always skips them. See [Agents](../agents/agents-overview.md). |
| **Send public faces** | In Roleplay chats, a character with a **Public face** appears in the impersonate prompt with only their name and public face, so the reply is based only on what your persona could know. The public face replaces everything else the card sends: Description, Personality, Backstory, Appearance, Scenario, System prompt, example dialogue, RPG attributes, Post-history instructions and Depth prompt. A character with an empty public face is sent with the full card. Macros you put in an impersonate preset or prompt template, such as `{{description}}`, still insert that content. The chat's **Send public face** switch does not apply here, so your own persona is sent in full. **Regenerate** keeps the setting the message was written with. Off by default. See [Personality & story](../characters/creating-and-editing-characters.md#personality--story). |
| **Use CYOA as direction** | Clicking a CYOA (choose your own adventure) option uses it as the impersonate direction instead of posting it. Off by default. If **Add CYOA choices to draft** is on in **Settings → General → Input & editing**, a click only adds the text to your message box and this setting has no effect. |

### Set a prompt for one chat

1. Type `/impersonate_prompt` and your prompt in quotes.
2. Press <kbd>Enter</kbd>.

```text
/impersonate_prompt "You will now play as my OC:"
```

To go back to the default, type `/impersonate_prompt reset`. The alias is `/imp_prompt`.

## Add Quick replies next to Send

Quick replies add one-click **Send** alternatives, so you do not need to type a slash command.

1. Open **Settings → General → Input & editing**.
2. Turn on **Quick replies**. It is off by default.
3. Expand it to pick which actions appear. Once it is on, all three actions are on by default.

| Action | What it does |
| --- | --- |
| **Post only** | Adds your typed message to the chat without a reply. The command `/send <message>` does the same. |
| **Guide reply** | Sends your typed text as a `/guided` direction. |
| **Impersonate** | Generates a persona-side reply, using your typed text as the direction. It follows **Result goes to**, and in Roleplay a second action next to it does the other one (**Impersonate as draft** or **Impersonate and post**). It is hidden in Conversation chats. |

With one action on, its button sits next to **Send**. With more than one, they collapse into a three-dots button (**Quick replies**) that opens a menu.

### Custom quick replies

A custom quick reply is your own button that sends a fixed text: a message, a macro such as `{{random}}`, or a slash command such as `/continue`.

1. Open **Settings → General → Input & editing** and turn on **Quick replies**.
2. Under **Custom quick replies**, click **Add**.
3. Type the button's name in **Button label**.
4. Type what it sends in the box below (**Message, macro, or /slash command to send**).
5. Optional: click the icon button (**Choose quick reply icon**) and pick an emoji.

The button appears in the quick replies menu next to **Send** in Conversation and Roleplay chats. Clicking it puts its text in the message box and sends it, in place of anything you typed. An entry with an empty text box does not show in the menu. Without a label, the button uses the start of its text. To remove one, click **Remove quick reply** (the trash button).

## Related guides

- [Slash Commands](slash-commands.md): every command, including `/guided`, `/impersonate` and `/send`.
- [Sending and Streaming](sending-and-streaming.md): the message box, the plus menu and how replies arrive.
- [Message Actions](messages.md): regenerate, swipes and continue.
- [User Personas](../characters/personas.md): the persona Impersonate writes as.
