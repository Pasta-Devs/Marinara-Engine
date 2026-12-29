# Roleplay Mode: Getting Started

Roleplay is the chat mode for stories. It adds a stage behind your messages (a background and character sprites) and a heads-up display (HUD) of story details. An agent is a helper that runs alongside replies, for example one that tracks the weather or picks a sprite.

Pick Roleplay for a story scene. Pick [Conversation](../conversation/getting-started.md) for plain messaging, or [Game Mode](../game/getting-started.md) for a structured game with a party, combat and dice. Roleplay works as text-only chat without image generation: sprite slots stay empty, the background is a solid color, and the HUD still tracks the story.

## Start a roleplay

Before you start: add an account in the **Connections** panel. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Click **Chats** in the top bar, then click the **RP** tab.
2. Click **Add** (the **+** button) near the top of the chat list. Its tooltip reads **New Roleplay**.

The chat opens with **Chat Settings** and a setup wizard of five steps. Only the account is required. You can change everything later.

1. **Name & Connection**. Name the roleplay (optional) and choose which connection answers.
2. **Pick a Preset**. A preset sets the prompt structure and generation values. The default works for most chats.
3. **Persona & Characters**. Choose your persona and the characters in the scene. In this step, a button named **Create your persona** can build a persona for you from a few questions. See [Player Setup](../characters/interactive-onboarding.md).
4. **Attach Lorebooks**. A lorebook is a set of world facts the AI reads when their keywords come up. Optional.
5. **Enable Agents**. Pick which agents run in this chat. You can change this later in **Chat Settings → Agents**.
   Agents do not come with a fresh install. Install the ones you want, such as **Background**, **Expression Engine**, **World State** or **Combat**, from **Agents → Agent Organizer** first. See [Agents: AI Helpers for Your Chats](../agents/agents-overview.md).

When you finish, you see the chat with a message box. Type your first message and send it.

## The stage: background, sprites and HUD

- **Background**: a full-scene image behind your messages that fades when it changes. The **Background** agent can pick one each turn, or you can fix one per chat. See [Roleplay Backgrounds](backgrounds.md).
- **Sprites**: character pictures on the stage. Every sprite-enabled character can appear. A character needs sprites uploaded to its card. Without them, its slot stays empty. See [Character Sprites](../characters/sprites.md).
- **HUD**: your trackers (date, time, weather, location, who is present, inventory, quests, stats). Turn them on in **Chat Settings → Agents**. See [Roleplay HUD and Trackers](hud-and-trackers.md).

### Sprite display controls

Open **Chat Settings** (the sliders button in the chat), go to **Agents**, and find the **Expression Engine** card. This is the agent that picks sprite expressions. These controls appear once at least one character has sprites enabled.

| Control                                       | What it does                                                            |
| --------------------------------------------- | ----------------------------------------------------------------------- |
| **Sprite Source**                             | Choose **Expressions**, **Full-body**, or both. One must stay on.       |
| **Expression Size**, **Full-body Size**       | Set how big each kind of sprite is.                                     |
| **Expression Opacity**, **Full-body Opacity** | Set how see-through each kind is.                                       |
| **Default Side**                              | **Left** or **Right**: the side new sprites start on.                   |
| **Expression Avatars**                        | When on, message avatars use the character's current expression sprite. |

The size, opacity, side and position of sprites are saved in this browser only. They do not sync to other devices.

To move sprites by hand:

1. Click **Arrange** in the **Expression Engine** card. It becomes **Done**.
2. Drag the sprites where you want them. Each one saves when you let go.
3. Click **Done**, or the small check above a sprite, to finish. **Reset** clears all custom placements.

To set an expression by typing, send `/emote happy` for the scene, or `/emote "Aria" angry` for one character. Send `/emote` alone to list each character's expressions.

If it did not work: sprites need an uploaded sprite library on the character. Without one, the expression agent runs but has nothing to show.

## The chat tools

The chat's tools (search, branches, summary, active context, Agent activity, Author's Notes, Gallery) are sections of **Chat Settings**. Open it with the sliders button in the chat. See [Chat Settings](../chats/chat-settings.md) for what each one does, and [Pop a section out into its own window](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Author's Notes

**Author's Notes** is a note the AI reads on every reply. Use it for a standing reminder, such as a tone rule or a hidden fact.

1. Open **Chat Settings** and expand **Author's Notes**, under **Agents**.
2. Type your note, for example: "Keep the tone dark and suspenseful."
3. Leave **Injection Depth** as it is if you are unsure. It sets where the note sits in the chat: 0 is after the newest message, and 4 is four messages before the end.

For a longer note, drag the bottom corner of the box on a computer. Author's Notes works the same way in Game Mode and Conversation Mode.

## Agent activity

**Agent activity** shows what the chat's agents did. It appears once the chat uses agents or Advanced Memory. You find it as its own section directly below **Agents** in **Chat Settings**, at the bottom of the Tracker Panel, and on a computer at the bottom of the Trackers window.

- **Activity** tab: the outputs agents saved, called thought bubbles. Dismiss one, or use **Clear all**. Custom agent outputs show here too.
- While agents work, its icon turns into a spinner. If an agent fails, a dot shows on the icon until you open it.
- Failed agents are listed with a retry button. You can also stop running agents, re-run the trackers, and use **Clear Trackers**.
- **Injections** tab: shown only when **Debug mode** is on (**Settings → Advanced**). It lists the text that agents added to the prompt of the last reply, such as **Knowledge Retrieval**, **Knowledge Router** or a custom agent. You can view and edit a snippet, and re-run it unless it comes from one of these two Knowledge agents. An edit changes only what is used when you regenerate that same reply, so regeneration stays repeatable. It does not change the reply on screen.

For all agents, see [Agents: AI Helpers for Your Chats](../agents/agents-overview.md). For the story-steering agent, see [Narrative Director and Secret Plot](narrative-director.md).

## Combat and scenes

- Roleplay has a light combat layer. Install and add the Combat agent, then click **Encounter** above the chat box. See [Combat Encounters (Roleplay)](combat-encounters.md).
- A scene is a side branch for a flashback or side location. See [Scenes: Branching a Roleplay](scenes.md).
- To steer the plot, see [Narrative Director and Secret Plot](narrative-director.md).
- To play by tabletop rules, with dice checks and character sheets, see [Roleplay: Playing by a Ruleset](rulesets.md).

## Choosing models

Your chat connection writes the character prose. A stronger model keeps a character's voice more consistent in long scenes. Your agent connections run small structured tasks, such as reading state or picking an expression, and small models can get these wrong. Many people run chat on a strong model and agents on a fast, cheap one. If HUD values or sprites are often wrong, move the agents to a stronger model. For sampler settings, see [Generation Parameters](../prompts/generation-parameters.md).

## Commands

<a id="turn-on-a-command"></a>
<a id="illustrations"></a>
<a id="sound-cues"></a>
<a id="artifacts-on-demand"></a>
<a id="whispers-and-secrets"></a>
<a id="notes-in-a-merged-group"></a>
<a id="your-private-notes"></a>
<a id="video-clips"></a>
<a id="character-interruptions"></a>

Commands are optional actions a character can take on its own, written inside its reply as short bracketed text such as `[illustrate: ...]`. Characters can show [illustrations](commands.md#illustrations) and [video clips](commands.md#video-clips), play [sound cues](commands.md#sound-cues), make [in-world artifacts](commands.md#artifacts-on-demand), [whisper secrets](commands.md#whispers-and-secrets), keep [private notes](commands.md#your-private-notes), roll dice, start a fight and [interrupt you](commands.md#character-interruptions). [Turn them on](commands.md#turn-on-a-command) in **Chat Settings → Agents → Commands**. See [Roleplay Commands](commands.md) for each command and what it needs.

## Echo Chamber

**Echo Chamber** is an optional agent that adds a simulated live audience that reacts to your scene. It works like a livestream chat and posts a new reaction on a timer. Turn it on in **Chat Settings → Agents**, on the **Echo Chamber** card.

- On a computer, drag its title bar to move it and an edge to resize it. Pin it to keep it open. **X** closes the window into a movable button.
- On a phone, it starts as a compact window above the messages. Drag its title bar to move it, or an edge or corner to resize it. **Pin** keeps the window open when you tap elsewhere, and **Lock** stops you from moving it by accident.
- It follows your **Chat widget style** in **Settings → Appearance → App Style**. Each chat remembers its layout.

## CYOA choices

CYOA means Choose Your Own Adventure. The CYOA Choices agent is off by default, and works only in Roleplay. When on, it adds clickable choice buttons after a reply, and clicking one sends it as your next message. Click **Re-roll** for a new set of choices, or **Guided** to type what the new set should do. To combine choices or edit one first, turn on **Add CYOA choices to draft** in **Settings → General → Input & Editing**. Clicking a choice then adds its text to your message box.

## Troubleshooting

| Symptom                                        | Fix                                                                                                                                                                     |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A HUD value is wrong.                          | Edit it by hand and lock it so the next run does not change it. See [Roleplay HUD and Trackers](hud-and-trackers.md). If values are often wrong, use a stronger agent model. |
| Sprites do not change.                         | Check that the character has a sprite library. You can also use `/emote`.                                                                                               |
| The background never changes.                  | The **Background** agent picks from your library, so add more backgrounds. See [Roleplay Backgrounds](backgrounds.md).                                                  |
| A regenerated reply keeps the wrong direction. | Turn on **Debug mode**, open **Agent activity → Injections**, then edit or re-run the saved snippet before you regenerate.                                              |

For more help, see [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

## Related guides

- [Roleplay Commands](commands.md)
- [Roleplay Backgrounds](backgrounds.md)
- [Roleplay HUD and Trackers](hud-and-trackers.md)
- [Combat Encounters (Roleplay)](combat-encounters.md)
- [Narrative Director and Secret Plot](narrative-director.md)
- [Roleplay: Playing by a Ruleset](rulesets.md)
- [Scenes: Branching a Roleplay](scenes.md)
- [Character Sprites](../characters/sprites.md)
- [Connecting a Conversation to a Roleplay or Game](../chats/connected-chats.md)
- [Macros](../prompts/macros.md)
