# Roleplay Mode: Getting Started

Roleplay is the chat mode for stories. It adds a stage behind your messages (a background and character sprites) and a heads-up display (HUD) of story details. An agent is a helper that runs alongside replies, for example one that tracks the weather or picks a sprite.

Pick Roleplay for a story scene. Pick [Conversation](../conversation/getting-started.md) for plain messaging, or [Game Mode](../game/getting-started.md) for a structured game with a party, combat and dice. Roleplay works as text-only chat without image generation: sprite slots stay empty, the background is a solid color, and the HUD still tracks the story.

## Start a roleplay

Before you start: add a connection in **Connections**. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Click **Roleplay** on the Home screen. Or open your chats (**Library** at the top right, then **Chats** at the top of the sidebar), pick the **Roleplay** tab and click **New**.
2. The **New Roleplay** page opens in its own tab. Click the title at the top to name the roleplay (optional).
3. Under **Who**, pick your **Characters** and **Your persona**. **Add a random character** adds one picked by a dice roll from the characters not in the roleplay yet. Characters are optional: with none picked, the page says `No characters: the AI narrates.` and you can still start.
4. Under **How it's told**, check the **Model** and the **Preset**. The default preset works for most chats.
5. Answer the preset's story choices below **Preset**. The first time, **Content rating** has no default, so you must pick **NSFW** or **SFW** before you can start. After that, a new roleplay on this device starts on the rating you picked last time with that preset; you can still change it.
6. Click **Start** at the bottom.

The bottom bar says what is still missing: **Pick a model to start**, or **1 story choice to make** (click it to jump to the choice). Everything on the page stays editable later in **Chat settings**.

### The story choices

These come from the preset. With the default preset, **Marinara's Universal Preset**, they are:

| Choice | What it sets |
| --- | --- |
| **The AI plays** | Who the AI is in the story. See below. |
| **Content rating** | **NSFW**: explicit content, adults only. **SFW**: romance is fine, sex fades to black, and violence is not gory. Required. |
| **Narration** | **Third Person**, **Second Person** or **First Person**. |
| **Whose view** | **Yours**: only what you see and know. **Character's**: only what the character knows. **Omniscient**: any character's thoughts. |
| **Tense** | **Past**, **Present** or **Future**. |
| **Reply length** | From **One Sentence** to **Chapter**. **Flexible** lets the AI choose. |
| **Reply language** | The language the AI writes in. |

**The AI plays** has three choices:

A new roleplay starts on **Roleplayer**, or on **Game Master** once you add a second character, unless you saved another role as the preset's default.

- **Game Master**: runs the world and every other character. Good for adventures with many people and places.
- **Roleplayer**: plays the character, like a co-writer. Good for a one-on-one scene with one character.
- **Writer**: writes the story as its author, like a novelist. Good when you want prose more than back-and-forth.

Tick **Remember these choices for this preset** to start with the same answers next time. **Save as default** keeps the whole page as the starting point for new roleplays. **Use a chat setup** opens a page where you pick a saved chat setup and click **Apply and start** (see [Chat Setups](../chats/settings-profiles.md)).

**Background** sets the chat's background picture. Click **More options** for the rest: **Lorebooks** (sets of world facts the AI reads when their keywords come up), **Agents**, **Parameters** and **Display style** (**Classic** or **Visual Novel**). Agents show here only after you download them from **Library → Agents**.

When the roleplay starts, **Chat settings → ⋯ → What's on this screen?** opens a short help overlay that numbers the parts of the chat (on a phone or tablet, it is at the end of **Chat settings → All settings**); click anywhere to close it. Type your first message in the message box and press <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>Cmd</kbd>+<kbd>Enter</kbd> on a Mac) or the send button. In Roleplay, <kbd>Enter</kbd> starts a new line.

## The stage: background, sprites and HUD

- **Background**: a full-scene image behind your messages that fades when it changes. The **Background** agent can pick one each turn, or you can fix one per chat. See [Backgrounds That Follow the Story](backgrounds.md).
- **Sprites**: character pictures on the stage. Every sprite-enabled character can appear. A character needs a sprite library on its card, or its slot stays empty. See [Character Sprites](../characters/sprites.md).
- **HUD**: your trackers (date, time, weather, location, who is present, inventory, quests, stats). Turn them on in **Chat settings → Agents**. See [Roleplay HUD and Trackers](hud-and-trackers.md).

### Sprite display controls

Open **Chat settings** (top right), go to **Agents**, and find the **Expression Engine** card. This is the agent that picks sprite expressions. These controls appear once at least one character has sprites enabled.

| Control | What it does |
| --- | --- |
| **Sprite source** | Choose **Expressions**, **Full-body**, or both. One must stay on. |
| **Expression size**, **Full-body size** | Set how big each kind of sprite is. |
| **Expression opacity**, **Full-body opacity** | Set how see-through each kind is. |
| **Default side** | **Left** or **Right**: the side new sprites start on. |
| **Expression avatars** | When on, message avatars use the character's current expression sprite. |

The four size and opacity sliders are saved in this browser only. They do not sync to other devices.

To move sprites by hand:

1. Click **Arrange**, the button on the scene. It becomes **Done**.
2. Drag a sprite, then click the small check above it to confirm.
3. Click **Done** to finish. **Reset** clears all custom placements.

To set an expression by typing, send `/emote happy` for the scene, or `/emote "Aria" angry` for one character. Send `/emote` alone to list each character's expressions.

If it did not work: sprites need an uploaded sprite library on the character. Without one, the expression agent runs but has nothing to show.

## The chat tools

The chat's tools (search, branches, summary, active context, Agent activity, Author's Notes, Gallery) are sections of **Chat settings**. Open it with the **Chat settings** button at the top right (on a phone, the sliders icon). See [Chat settings](../chats/chat-settings.md) for what each one does, and [Popping a section out into its own window](../chats/chat-settings.md#popping-a-section-out-into-its-own-window).

### Author's Notes

**Author's Notes** is a note the AI reads on every reply, or every few replies. Use it for a standing reminder, such as a tone rule or a hidden fact.

1. Open **Chat settings** and open **Author's Notes**. On a phone, or a tablet held upright, it is under **Writing** in **All settings**. On a computer, it comes after **Gallery**.
2. Type your note, for example: "Keep the tone dark and suspenseful."
3. Leave **Injection depth** as it is if you are unsure. It sets where the note sits in the chat: 0 is after the newest message, and 4 is four messages before the end.

Two more settings sit next to **Injection depth**:

| Setting | What it does |
| --- | --- |
| **Every N messages** | How often the note is sent. 1 (the default) sends it with every reply, and 0 turns it off. With 3, it is sent when the number of your messages in the chat is a multiple of 3, as in SillyTavern. |
| **Role** | Who the note speaks as. **System** (the default) sends it as an instruction at its depth. With **Post-processing messages** set to **Merge same-role messages** (the default in the Model's and preset's generation settings), that instruction goes inside the message it lands after, yours or the character's, so Peek prompt shows it inside a **You** or character message. This is intended; **Don't apply** sends it as its own message instead. **User** or **Assistant** adds it to the end of your message or the character's message at that depth, instead of sending a separate message, because most models expect one system message at the top and your turns and the AI's to alternate. If the message at that depth has the other role, the nearest older message with the chosen role takes it. |

**Peek prompt** shows which message the note went into. See [Peek prompt](../chats/peek-prompt.md).

You can also set the note from the message box: type `/note` and the text. See [Slash commands](../chats/slash-commands.md).

For a longer note, drag the bottom corner of the box on a computer. Author's Notes works the same way in Game Mode and Conversation Mode.

## Agent activity

**Agent activity** shows what the chat's agents did. It appears once the chat uses agents or Advanced Memory. You find it as its own section directly below **Agents** in **Chat settings**, at the bottom of the Tracker panel, and on a computer at the bottom of the Trackers window.

- **Activity** tab: the outputs agents saved, called thought bubbles. Dismiss one, or use **Clear all**. Custom agent outputs show here too.
- While agents work, its icon turns into a spinner. If an agent fails, a dot shows on the icon until you open it.
- Failed agents are listed with a retry button. You can also stop running agents, re-run the trackers, and use **Clear Trackers**.
- **Injections** tab: shown only when **Debug mode** is on (**Settings → Advanced → Troubleshooting**). It lists the prompt snippets that writer-style agents saved before the last reply. These agents include **Prose Guardian**, which rewrites replies to match your style rules, and the **Narrative Director**, which steers the plot. You can view, edit and re-run a snippet. An edit changes only what is used when you regenerate that same reply, so regeneration stays repeatable. It does not change the reply on screen.

For all agents, see [Agents: AI Helpers for Your Chats](../agents/agents-overview.md). For the story-steering agent, see [Narrative Director and Secret Plot](narrative-director.md).

## Combat and scenes

- Roleplay has a light combat layer. Add the Combat agent, then click **Encounter** above the chat box. See [Combat Encounters (Roleplay)](combat-encounters.md).
- A scene is a side branch for a flashback or side location. See [Scenes: Branching a Roleplay](scenes.md).
- To steer the plot, see [Narrative Director and Secret Plot](narrative-director.md).
- To play by tabletop rules, with dice checks and character sheets, see [Roleplay: Playing by a Ruleset](rulesets.md).

## Choosing models

Your chat connection writes the character prose. A stronger model keeps a character's voice steady in long scenes. Your agent connections run small structured tasks, such as reading state or picking an expression, and small models can get these wrong. Many people run chat on a strong model and agents on a fast, cheap one. If HUD values or sprites keep going wrong, move the agents to a stronger model. For sampler settings, see [Generation Parameters](../prompts/generation-parameters.md).

## Commands

These are optional features. Commands are actions a character can take on its own, written inside its reply as short bracketed text such as `[illustrate: ...]`. Marinara reads the bracket, does the action and hides the bracket from the message.

### Turn on a command

1. Open **Chat settings → Agents** and expand **Commands**.
2. Turn on the **Commands** switch at the top. Every command inside starts off.
3. Turn on the commands you want. A command that is greyed out shows what it still needs.

- **Illustrations**, **Video clips**: add the Illustrator agent to this chat.
- **Combat**: add the Combat agent to this chat.
- **Soundtrack**: add the Music DJ agent, and turn agents on.
- **Whisper**: use a solo chat, or a group chat with **Individual** generation.
- **Sound Cues**: nothing extra to play sounds from Game Assets. To generate new sounds, choose a Music & Sound Effects connection with sound effects on.
- **Gallery Pictures**: pictures with a description in each character's Gallery. Up to 20 of the newest are offered, leaving out emojis and stickers. See [Describe pictures](../characters/galleries.md#describe-pictures).
- **Documents**, **HTML Artifacts**, **Personal Notes**, **Reminders**, **Rolls**, **Direct Messages**, **Interruptions**: nothing extra.

**Rolls**, **Combat**, **Documents** and **Whisper** also ask who may use them: **All** characters, or only the **Narrator**. The narrator is the character you choose under **Narrator character**. It can use narrator-only commands and read everyone's notes, reminders and whispers.

If it did not work: a greyed-out command is missing its agent or chat type. Read the line under its switch.

### Illustrations

Before you start: add the Illustrator agent to the chat and turn on **Illustrations**.

A character can now ask for an image with `[illustrate: subject="..." characters="..."]`. The image uses the chat's Illustrator settings and appears below the message.

Turn on **Render in-line** to show each image inside the message, where the character wrote the command. Select an image to see its prompt, or use **X** to remove it. The setting applies to new images only. Images the Illustrator agent makes on its own, and the Visual Novel layout, do not change.

You can also make an illustration yourself with `/illustrate`. In Roleplay it needs the Illustrator agent.

### Sound cues

Turn on **Sound Cues** to let a character play a short sound with `[sound: description="..."]`. Marinara first looks for a matching sound effect in [Game Assets](../game/game-assets.md): the starter sounds, your uploads and sounds generated before. It finds one as Game Mode does, by the words in folder and file names, and by meaning when [Match assets by meaning](../game/game-assets.md#match-assets-by-meaning) is on.

**Sound source** sets what happens when nothing matches:

| Option | When no sound effect matches |
| --- | --- |
| **Library, then generate** (default) | Marinara generates a new sound with the **Sound effects connection** and saves it in Game Assets, where later cues can find it. |
| **Library only** | No sound plays. Marinara generates nothing, so you need no connection. |

If it did not work: with **Library only**, upload a sound whose file name says what it is, or turn on **Match assets by meaning**.

### Artifacts on demand

Turn on **HTML Artifacts** to let the narrator make one in-world object, such as a spellbook page, a sign, a sketch on a letter or a terminal readout. The command is `[html: prompt="..."]`. It needs no agent. You can also ask for one yourself with `/html <what you want>`.

The artifact appears where the narrator placed the command, after the reply finishes. In the Visual Novel layout you see only a marker. A reply can make at most 3 artifacts, and each is a separate model request. The request uses the **Immersive HTML** agent's connection if it has one, then your default agent connection, then the chat's connection. That connection's **Parallel requests** setting (in the connection editor) sets how many run at once. For a plain styled page, the built-in **Documents** kinds are free and instant.

The narrator does not see the artifact's HTML. In later turns it sees a short plain-text version: the artifact's readable text and one line on how it looks. Open the "used html command" marker under the message to read or edit that text, or to delete the artifact, which also removes it from the narrator's memory. If a run fails, the marker says why.

### Whispers and secrets

Turn on **Whisper** for private asides, secrets and visions inside a reply. The command is `[whisper: character="name" text="the secret"]`. Name exactly one character in the chat, or your persona. Only that character, the narrator and the sender get the text in their prompts. The sender is the character who whispered, or your persona when you use Impersonate. An unknown or ambiguous name is ignored, so the secret does not leak.

- **Reveal a secret** shows a whisper on your screen. It changes only what you see, not what characters know. Whispers to your persona are visible at once.
- **Edit whisper** lets you change the text, then **Save**. To remove a whisper, clear its text and **Save**. **Cancel** leaves it as it was.
- You can write a whisper in your own message to whisper to one character. The same bracket works when you edit a character's or narrator's message. The text can span lines, such as `text="I love you."`.
- A message that holds only a whisper is hidden from the characters it does not reach.
- If you use **Hide from AI** on a message for some characters, the whisper's recipient still gets the whisper but none of the rest of the message.

Agents can read whispers too:

- These agents read them: Echo Chamber, trackers, Lorebook Keeper and Long-Term Memory. In group chats, **Smart** response order reads them too, so a whisper can make that character reply next.
- Each whisper is marked private and names its recipient. What an agent writes from it, such as a lorebook entry or a tracker note, can still reach other characters.
- In a hosted multiplayer room, agents and **Smart** response order get no whispers.
- Relationship Tracker and Memory Nag read the chat themselves and do not see whispers yet.

### Notes in a Merged group

With **Merged (Narrator)** generation, one reply voices every character, so the narrator keeps all the notes and reminders:

- A note that names no character is the narrator's own, for story threads it wants to keep in mind. If you picked a **Narrator character**, it is that character's note.
- The narrator can also keep a note for one character, such as their secrets or plans. The model sees it marked as known only to that character.
- Switch the group to **Individual** generation and each note stays with its owner. A character gets only their own notes again, and the narrator character still reads all of them.

### Your private notes

Turn on **Personal Notes**, then write `[notes: content="your private note"]` in your own message. Only the narrator gets these notes, not other characters or shared agents. Use the message's command details to edit or delete one. If a character is disabled or removed from the group, the narrator stops receiving that character's notes. Turning the character back on restores them.

You can also keep a note on one message:

1. Click **⋯** (**More actions**) on the message and choose **Bookmark, pin or note**. On a phone or tablet, long-press the message instead.
2. Write a **Private note**. By default it stays private and is not sent to the model.
3. To share it with the model, turn on **Narrator sees the note**. In a group, pick the character in the list under it. Only that character gets the note, next to that message. Sharing needs a solo chat or **Individual** group generation.

**Remove note** also stops sharing it.

### Video clips

Before you start: add the Illustrator agent to the chat and choose a video connection under Illustrator's **Scene videos**.

Turn on **Video clips** to let characters ask for a short clip of a key moment with `[video: subject="the moment" motion="what moves and how the camera moves" characters="names"]`. The model is told to prefer it over `[illustrate]` when the moment is about motion. The clip starts from the picture set by Illustrator's **First frame** (a new Illustrator picture, the character's avatar or sprite, or none). It plays in the reply when ready. A clip is offered only while the **Video Run Interval** allows it, and it counts toward **Videos per reply**.

### Character interruptions

Turn on **Interruptions** to let a character cut off the latest message when an interruption fits. The command is `[interrupt: part="a verbatim phrase of at least three words"]`. Marinara finds that phrase in the message just before the reply, keeps the text up to it, and ends it with a dash. Dialogue keeps its closing quote. If the phrase is missing or matches twice, the message stays as it is.

To get the original back, open the reply's command information and choose **Restore original message**. Rerolling first restores the full original, so the new reply can choose again. Picking an existing swipe applies that swipe's interruption unless you restored it. Your later manual edits are kept.

## Echo Chamber

**Echo Chamber** is an optional agent that adds a live audience reacting to your scene, like a streaming chat that posts a new reaction on a timer. Turn it on in **Chat settings → Agents**, on the **Echo Chamber** card.

- On a computer, drag its title bar to move it and an edge to resize it. Pin it to keep it open. **X** closes it to a movable button.
- On a phone, it starts as a compact window above the messages. Drag its title bar to move it, or an edge or corner to resize it. Pin keeps it open when you tap elsewhere, and lock stops accidental moves.
- It follows your **Chat widget style** in **Settings → Appearance → Chat buttons & windows**. Each chat remembers its layout.

## CYOA choices

CYOA means Choose Your Own Adventure. The CYOA Choices agent is off by default, and works only in Roleplay. When on, it adds clickable choice buttons after a reply, and clicking one sends it as your next message. Click **Re-roll** for a new set of choices, or **Guided** to type what the new set should do. To combine choices or edit one first, turn on **Add CYOA choices to the message box instead of sending them** in **Settings → Chatting → Message box**. Clicking a choice then adds its text to your message box.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| A HUD value is wrong. | Edit it by hand and lock it so the next run leaves it alone. See [Roleplay HUD and Trackers](hud-and-trackers.md). If values keep drifting, use a stronger agent model. |
| Sprites do not change. | Check that the character has a sprite library. You can also use `/emote`. |
| The background never changes. | The **Background** agent picks from your library, so add more backgrounds. See [Backgrounds That Follow the Story](backgrounds.md). |
| A regenerated reply keeps the wrong direction. | Turn on **Debug mode**, open **Agent activity → Injections**, then edit or re-run the saved snippet before you regenerate. |

For more help, see [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

## Related guides

- [Backgrounds That Follow the Story](backgrounds.md)
- [Roleplay HUD and Trackers](hud-and-trackers.md)
- [Combat Encounters (Roleplay)](combat-encounters.md)
- [Narrative Director and Secret Plot](narrative-director.md)
- [Roleplay: Playing by a Ruleset](rulesets.md)
- [Scenes: Branching a Roleplay](scenes.md)
- [Character Sprites](../characters/sprites.md)
- [Connecting a Conversation to a Roleplay or Game](../chats/connected-chats.md)
- [Macros](../prompts/macros.md)
