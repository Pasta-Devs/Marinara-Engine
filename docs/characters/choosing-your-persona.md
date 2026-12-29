# Choosing Your Persona in a Chat

Each chat has its own persona, the character card that stands for you. You can pick it in Chat settings, when you create the chat, or with a quick switcher near the message box.

Before you start: create a persona. See [Personas](personas.md).

The choice applies to that chat only, so different chats can use different personas. Choose **None** to use no persona. The AI then calls you "User" and receives no persona details. This applies in Conversation, Roleplay and Game Mode.

## Switch quickly in an open chat

This is the fastest way. On a computer, the persona button is the small round avatar button near the message box. Its tooltip shows the persona's name, or **Choose persona** when none is set (the button then shows a person icon). In the open menu, the **None** row reads **No persona selected**.

1. Click the avatar button. A menu titled **Personas** opens.
2. Click a persona to switch at once, or click **None** to use no persona.

Personas are grouped by folder. Those without a folder appear under **Ungrouped**. **New persona** at the end of the list makes one without leaving the chat: type a name and select **Create persona**. The new persona becomes this chat's persona and you stay in the chat. Select **Edit details** on the message that appears to open its page and fill it in.

On a phone, persona switching shares a menu with model switching. Tap the **Model and persona** button near the message box (it shows your persona's initial, or a person icon when none is set), then open the **Personas** tab. The **Models** tab is in the same menu.

Switching in the middle of a chat does not rewrite earlier messages. Each message you already sent keeps the persona you used when you sent it.

## From Chat settings

1. Open **Chat settings**, from the button at the top right of the chat unless you moved it.
2. Find the **Persona** section. Its help text starts with "Your persona defines who you are in this chat."
3. Click **Choose persona**. The button reads **Change persona** once a persona is set. Before that, the section says "No persona selected."
4. Search in the picker (placeholder **Search personas**) and click a persona.

To clear the persona, click the X next to it, or pick **None** in the picker.

If it did not work: you can only pick personas you have already created. Create one first, or use **Create your persona** from the picker (see [Player Setup](interactive-onboarding.md)).

In Game Mode, you pick your persona in the **Party** section, together with your party's characters.

### Color your name in messages

In a Roleplay chat, the **Persona** section has **Color persona name in text**. It colors your persona's name, conversation display name and **Other names** in the persona's name color inside messages. Until you change it, it follows **Color character names in text** in the **Characters** section. A character in the chat with the same name keeps its own color. The persona needs a name color (in the **Colors** section of the Persona Editor) for this to show.

### Send only your Public summary

In a Roleplay chat, the **Persona** section also has **Send Public summary**. Turn it on to keep your persona's secrets from the characters: each reply then gets your persona's name and **Public summary** in place of its **Description**, **Personality**, **Backstory**, **Appearance**, **Scenario** and **Example Dialogue**. Your RPG attributes are still sent. It is off by default and set for each chat.

- A persona with an empty **Public summary** is sent in full.
- Impersonate still reads your full persona, because the model writes as you there.
- Agents follow their own **Persona** source. See [Other settings](../agents/custom-agents.md#other-settings).
- Macros such as `{{persona}}` or `{{personaBackstory}}` in a preset still send what they name. The switch changes the preset's **Persona** marker. See [Presets](../prompts/presets.md).

See [Card](personas.md#card) for what to write in **Public summary**.

## When you create a chat

A new chat's setup page has a **Your persona** field. It uses the same searchable picker and a **None** option. On the **New game** page it is under **Party**, and the chat keeps that choice.

In a Roleplay or Conversation chat, the picker can also offer **Create your persona**, which asks the character card's questions and builds a persona. See [Player Setup](interactive-onboarding.md).

## Play as a character

To use a character card as your identity, turn on **Show characters in Persona pickers** under **Settings → Chatting → Message box**. The pickers then show a **Play as a character** group that lists your characters.

## Related guides

- [Personas](personas.md)
- [Player Setup](interactive-onboarding.md)
- [Chat Settings Overview](../chats/chat-settings.md)
