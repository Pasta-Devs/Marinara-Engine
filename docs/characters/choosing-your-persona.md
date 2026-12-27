# Choosing Your Persona in a Chat

Each chat has its own persona, the character card that stands for you. You can pick it in Chat Settings, when you create the chat, or with a quick switcher near the message box.

Before you start: create a persona. See [Personas](personas.md).

The choice applies to that chat only, so different chats can use different personas. Choose **None** to use no persona. The AI then calls you "User" and receives no persona details. This applies in Conversation, Roleplay and Game Mode.

## Switch quickly in an open chat

This is the fastest way. On a computer, the **Quick Persona Switcher** is the small round avatar button near the message box. Its tooltip shows the persona's name, or **Quick Persona Switcher** when none is set. In the open menu, the **None** row reads **No persona selected**.

1. Click the avatar button. A menu titled **Personas** opens.
2. Click a persona to switch at once, or click **None** to use no persona.

Personas are grouped by folder. Those without a folder appear under **Ungrouped**.

On a phone, persona switching shares a menu with connection switching. Tap the **Quick Switcher** chevron near the message box, then open the **Personas** tab. The **Connections** tab is in the same menu.

Switching in the middle of a chat does not rewrite earlier messages. Each message you already sent keeps the persona you used when you sent it.

## From Chat Settings

1. Open **Chat Settings**, from the button at the top right of the chat unless you moved it.
2. Find the **Persona** section. Its help text starts with "Your persona defines who you are in this chat."
3. Click **Choose Persona**. The button reads **Change Persona** once a persona is set. Before that, the section says "No persona selected."
4. Search in the picker (placeholder **Search personas**) and click a persona.

To clear the persona, click the X next to it, or pick **None** in the picker.

If it did not work: you can only pick personas you have already created. Create one first, or use **Create your persona** from the picker (see [Player Setup](interactive-onboarding.md)).

In Game Mode, this section describes your in-game party but is still labeled **Persona**.

### Color your name in messages

In a Roleplay chat, the **Persona** section has **Color Persona Name in Text**. It colors your persona's name, conversation display name and **Other names** in the persona's name color inside messages. Until you change it, it follows **Color Character Names in Text** in the **Characters** section. A character in the chat with the same name keeps its own color. The persona needs a name color (in the **Colors** section of the Persona Editor) for this to show.

### Send only your Public Face

In a Roleplay chat, the **Persona** section also has **Send Public Face**. Turn it on to keep your persona's secrets from the characters: each reply then gets your persona's name and **Public Face** in place of its **Description**, **Personality**, **Backstory**, **Appearance**, **Scenario** and **Example Dialogue**. Your RPG attributes are still sent. It is off by default and set for each chat.

- A persona with an empty **Public Face** is sent in full.
- Impersonate still reads your full persona, because the model writes as you there.
- Agents follow their own **Persona** source. See [Other settings](../agents/custom-agents.md#other-settings).
- Macros such as `{{persona}}` or `{{personaBackstory}}` in a preset still send what they name. The switch changes the preset's **Persona** marker. See [Presets](../prompts/presets.md).

See [Personality & story](personas.md#personality--story) for what to write in **Public Face**.

## When you create a chat

The New Chat setup wizard has a **Your Persona** field. It uses the same searchable picker and a **None** option. In the New Game Setup wizard, the field is called **Player's Persona**, and the chat keeps that choice.

In a Roleplay or Conversation chat, the picker can also offer **Create your persona**, which asks the character card's questions and builds a persona. See [Player Setup](interactive-onboarding.md).

## Play as a character

To use a character card as your identity, turn on **Show characters in Persona pickers** under **Settings → Advanced → Message Tools**. The pickers then show a **Play as a character** group that lists your characters.

## Related guides

- [Personas](personas.md)
- [Player Setup](interactive-onboarding.md)
- [Chat Settings Overview](../chats/chat-settings.md)
