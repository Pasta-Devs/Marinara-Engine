# Scenes: Branching a Roleplay

A scene is a short roleplay that branches off another chat, usually a Conversation chat. Use one for a flashback, a date or a fight, without losing the main thread.

Each scene is its own Roleplay chat with its own background, characters and opening message. While it is open, the original Conversation chat shows a card that reads **A scene is in progress**, with a **Go to Scene** button.

While a scene runs, its characters do not reply in the Conversation chat, and a notice says they are in an active scene. To let them answer you there anyway, turn on **Allow replies here** on the card. The setting is off by default. With it on, scene characters reply when you message them, but they still do not send messages on their own.

## Start a scene

Before you start: open a Conversation chat that already has some messages. See [Conversation Mode: Getting Started](../conversation/getting-started.md).

1. In the message box, type `/scene` and a short description. `/rp` does the same. For example: `/scene we sneak into the old library at midnight`
2. Press <kbd>Enter</kbd>. **Scene prompt setup** opens.
3. If you see **Scene persona**, choose who plays you. **Use the Conversation persona** keeps the persona of the Conversation.
4. If you see **Scene characters**, leave **Let the scene planner choose characters** on to let Marinara pick. Or turn it off and choose at least one character.
5. Choose a **Prompt preset**. Leave it on **None** to use the preset of your default Roleplay [chat setup](../chats/settings-profiles.md#choosing-the-default-chat-setup). Marinara remembers your choice for the next scene.
6. Under **POV**, pick **First Person**, **Second Person** or **Third Person**.
7. Under **Tense**, pick **Past**, **Present** or **Future**.
8. Optional: type notes in **Extra instructions** to steer the scene.
9. Click **Plan scene**.

The scene opens as a new Roleplay chat in your chat list, with an opening message that sets the situation. Click **Cancel** in the setup window to stop without creating a scene.

`/scene` alone also works when the conversation has enough history. If the conversation has no messages yet, Marinara asks you to add a description or chat first.

A character can also ask to start a scene. A **Set up scene** invitation appears beside their reply. Click it to open **Scene prompt setup**, then continue from step 3. **Cancel** closes setup, and the invitation stays available, even after a reload.

How the scene opens:

- It starts from your default Roleplay chat setup, like any new Roleplay chat. A [chat setup](../chats/settings-profiles.md) is a saved set of chat settings.
- Marinara first posts up to two narrator messages: a short note on how to play the scene, then the scene's description. If the scene plan has no note or no description, that message is skipped.
- With one character, the opening is in that character's voice, with spoken words in double quotes unless your writing instructions set another style.
- In a group scene, the opening follows the chat setup's group mode. **Merged (Narrator)** is the default: one reply voices every character. In **Individual** mode, the character who opens the scene writes it. See [Group Chats](../chats/group-chats.md#choose-who-speaks).

## Use the scene bar

Inside a scene, the buttons in a bar above the message box control what happens to the scene. Which buttons appear depends on whether the scene started from a Conversation chat.

| Button | What it does |
| --- | --- |
| **Back to conversation** | Returns to the Conversation chat that started the scene. The scene stays open. Shown only when the scene started from a Conversation chat. |
| **End Scene** | Saves a summary and finishes the scene. Click **Yes** at **End and save summary?**. |
| **Discard** | Deletes the scene and saves nothing. Click **Yes** at **Discard scene?**. |
| **Convert** | Turns the scene into its own standalone Roleplay. See below. |

To end the scene, click **End Scene**, then **Yes** at **End and save summary?**. The button shows **Saving...** while Marinara writes a short summary into the conversation as a memory, then returns you there. **No** keeps the scene open. **Discard** keeps nothing. Ending and discarding both remove the scene from your conversation.

## Change how the scene summary is written

The summary follows the **Scene Summary Prompt**: the instructions sent to the model after the scene's messages. By default it asks for a vivid but concise summary of at most 200 words. These settings apply to every scene and are separate from the Roleplay **Chat Summary** prompts. See [Memory](../agents/memory.md#summaries-in-roleplay).

1. Open **Chat settings** in the scene and go to the **Scene Summary Prompt** section. The gear next to **Yes** and **No** at **End and save summary?** opens it too.
2. Click **Save as template**, type a name, then click **Save as template** in the box that opens. The built-in default cannot be changed, so you edit your own copy.
3. Edit the text under **Scene Summary Prompt**. Changes save when you click outside the field.
4. Type a number in **Maximum words**. `{{maxWords}}` in the instructions becomes this number.

To switch prompts, pick a saved template or **Built-in default** from the list next to **Scene Summary Prompt**. **Delete template** removes the selected template. **Restore defaults** goes back to the built-in default and 200 words, and keeps your templates.

## Clone a scene from a message

To copy a scene up to one message and continue it separately, while the original stays open:

1. Hover over the message you want to branch from.
2. Click its **Clone from here** action.

Marinara makes a new standalone Roleplay with the messages up to and including that one, shows a confirmation, and opens it.

## Convert a scene into a Roleplay

Use **Convert** when a scene has grown into a story you want to keep as a normal Roleplay.

1. Click **Convert** in the scene bar.
2. Read **Convert this scene into a standalone roleplay?** It makes a new Roleplay chat from the scene and detaches the original scene from its conversation. No scene summary or character memory is written back.
3. Click **Convert**, or **Cancel** to change nothing.

Clone keeps the original scene open. Convert does not.

## A scene's content rating

When Marinara plans a scene, it rates it **SFW** or **NSFW** from what the scene is about, and the scene's content rules follow that rating. A scene started from a Game Mode chat follows that game instead: its content rating, rating guidelines, violence level, story style and content boundaries. See [Story style, violence and content boundaries](../game/story-settings.md#story-style-violence-and-content-boundaries).

## Scenes and connected chats

A scene is self-contained. It does not pull in context from a connected Conversation, even when the parent chat does, and it ignores the short steering notes a connected conversation can send to a linked Roleplay. For an ongoing two-way link between a conversation and a roleplay, use a connected chat. See [Connecting a Conversation to a Roleplay or Game](../chats/connected-chats.md).

## Related guides

- [Roleplay Mode: Getting Started](getting-started.md)
- [Chat Branches](../chats/branches.md)
- [Connecting a Conversation to a Roleplay or Game](../chats/connected-chats.md)
