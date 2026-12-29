# Conversation Mode: Getting Started

Conversation mode is the messenger-style chat mode: one or more characters, an input bar and a scrolling history, like texting a friend. It has no game master and no scene art. Characters can also message you first, follow weekly schedules, send selfies and play table games, and these features exist only in this mode.

## Start a Conversation chat

Before you start: add an account in **Connections** (see [Connecting to an AI Provider](../connections/connecting-to-a-provider.md)) and have at least one character. A persona, the character card that stands for you, is optional (see [User Personas](../characters/personas.md)).

1. Click **Chats** in the top bar, open the **CONVO** tab and click **New conversation**. A setup wizard with four pages opens.
2. On the first page, **Name & connection**, name the chat and pick the account that writes the replies.
3. On the second page, **Prompt preset**, pick the preset for the Conversation prompt, or keep the default.
4. On the third page, **Persona & characters**, pick your persona and one or more characters. A card with questions for you can offer **Create your persona** here, and **Next** opens its questions. See [Player Setup](../characters/interactive-onboarding.md).
5. On the last page, **Automation**, choose how much the characters do on their own (see the table below).
6. Click **Start chatting**.

One character makes a private chat. Two or more make a group chat; no extra mode is needed. See [Group chats](../chats/group-chats.md) for turn-taking.

If it did not work: **Start chatting** needs an account and at least one character. You can close the wizard and set everything later in **Chat settings**.

## Choose Automation options

| Option | Default | What it does |
| --- | --- | --- |
| **Autonomous messages** | On | Characters message you first when you have been quiet for a while. |
| **Generate schedules** | Off | Builds a weekly routine for each character. Shown only when **Autonomous messages** is on. |
| **Commands** | Off | Master switch for actions a character takes on its own. |

Turn **Generate schedules** on, then pick your time zone in the field that appears. In **Chat settings** the same switch is called **Schedules**. Schedules and check-in limits are in [Character Schedules and Autonomous Messaging](schedules.md).

Change **Autonomous messages** and **Schedules** later in **Chat settings → Autonomous messaging**, and **Commands** in **Chat settings → Agents**. If characters write too often, turn **Autonomous messages** off, or set your presence to **Do not disturb**.

## Choose which Commands a character can use

Commands are actions the character decides to do by itself. You do not type them. After setup, open **Chat settings → Agents → Commands**. The master **Commands** switch controls all command families: when it is off, none of them work.

Each family has its own switch. All start on except **Videos** and **Gallery pictures**, which you must turn on yourself. Families that belong to an optional agent show only when you install that agent from **Agents → Agent organizer**.

| Family | What a character can do | Needs an agent |
| --- | --- | --- |
| **Schedule updates** | Change its current status. | No |
| **Cross-post** | Send a message into another chat. | No |
| **Memories** | Create memories for other characters. | No |
| **Scenes** | Start an immersive scene. See [Scenes](../roleplay/scenes.md). | No |
| **Influence** | Influence a connected chat. | No |
| **Notes** | Save durable notes for a connected chat. | No |
| **Reactions** | React to messages with emoji badges. | No |
| **Gallery pictures** | Send a picture from its own Gallery. | No |
| **Selfies** | Request a generated selfie. | Illustrator |
| **Videos** | Send short video messages. | Illustrator |
| **Music** | Play songs through the active music player. | Music DJ |
| **Haptics** | Control connected haptic devices. | Haptic Feedback |
| **Calls** | Ring you for a call. | Calls |
| **Last Card** | Start or accept a game of Last Card. | Last Card |
| **Chess** | Accept a chess challenge. | Chess |
| **Poker** | Sit down for Texas Hold'em. | Poker |
| **8-Ball Pool** | Rack up a game of pool. | 8-Ball Pool |
| **Tic-tac-toe** | Accept a tic-tac-toe challenge. | Tic-Tac-Toe |
| **Rock-paper-scissors** | Accept a match. | Rock-Paper-Scissors |
| Other games, named after the game | Start or accept that game. | That game, such as Blackjack or Five Letters |

For **Influence** and **Notes**, see [Connected chats](../chats/connected-chats.md). The last column names the agent to install from **Agent organizer**.

**Gallery pictures** shows each character up to 20 of the newest pictures in its own Gallery, by their descriptions, and the character picks one when it fits. Pictures without a description, and pictures tagged as emojis or stickers, are not offered. To add descriptions, see [Describe pictures](../characters/galleries.md#describe-pictures).

## Your presence status

Your presence is a colored pill at the bottom of **Chats**. It is the same in every chat. Click it to choose:

| Status | Meaning |
| --- | --- |
| **Active** | You are online. |
| **Idle** | You are away. |
| **Do not disturb** | Stops autonomous messages. |
| **Invisible** | Hides your status from the models. |

If you stay **Active** and do nothing for 10 minutes, Marinara sets **Idle** and sets **Active** again when you return. If you pick a status yourself, this automatic change stops until you pick **Active** again. **Idle** does not stop check-ins.

Next to the pill is the status box, which shows "What's up?" when it is empty. Type your current activity there (up to 120 characters) so characters know. Recent entries appear under **Recent status** so you can reuse them.

## React and get notified

Use **Add reaction** on a message to react with an emoji. Later replies can see your reaction. With the **Reactions** command on, characters can react to your messages and to each other's.

When a character writes in a chat you are not viewing, an avatar bubble appears at the edge of the screen. Click it to open that chat, or click its X to dismiss it. On a phone, several bubbles collapse into one group you can tap.

## Good to know

A Conversation chat does not use the character card's **First message** or its **Dialogue highlight color** and **Message box color**. The **Name display color** still colors the name above each message. See [Where your colors show](../characters/colors-and-stats.md#where-your-colors-show).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Characters message too often | Turn off **Autonomous messages**, set **Do not disturb**, or mark more hours as away in [schedules](schedules.md). |
| One character answers everything in a group | Set who speaks in [Group chats](../chats/group-chats.md). |
| A character forgets earlier chat | Use a model with a larger context window (how much text it reads at once), or add key facts to a lorebook entry. |
| A selfie does not look like the character | See [Selfies](selfies.md). |

More help: [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

<a id="related-features"></a>

## Related guides

- [Selfies](selfies.md): characters send generated photos of themselves.
- [Conversation Audio and Video Calls](calls.md)
- [Table Games](table-games.md): start a game with `/lastcard`, `/chess`, `/poker`, `/8ball`, `/tictactoe` or `/rps`.
- [Character Schedules and Autonomous Messaging](schedules.md)
- [Conversation Mode Profiles](profiles.md)
- [Custom Emojis, Stickers, and GIFs](emoji-stickers-gifs.md)
- [Scenes: Branching a Roleplay](../roleplay/scenes.md): start a short Roleplay scene from a chat.
- [Connected chats](../chats/connected-chats.md)
