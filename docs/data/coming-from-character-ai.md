# Coming from Character.AI or JanitorAI

Marinara Engine (Marinara from here on) runs on your own computer. Your characters and chats are stored there, not on a website, and replies come from an AI service you connect yourself. This page covers the differences you will notice first.

## Connect a model first

Character.AI and JanitorAI come with their own model. Marinara does not: it uses the AI service you connect, such as OpenRouter, NanoGPT or a model on your own computer.

1. Open **Library → Connections** and click **New connection**.
2. Pick a service, paste its API key and click **Connect**.

Marinara is free. You pay only what your AI service charges, and some ways cost nothing: OpenRouter has free models, and AI Horde runs chat models for free. See [Do I have to pay to use Marinara?](../FAQ.md#do-i-have-to-pay-to-use-marinara) and [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

## Find characters

Characters come as **character cards**: a file, usually a PNG picture, with the character's name, personality and greeting inside.

- **Card browser.** Open **Library → Characters → Browse online** to search public cards on ChubAI, JannyAI (public JanitorAI characters), Pygmalion and other sites, and import one with a click. See [Card Browser](../characters/bot-browser.md).
- **A card file.** Downloaded a card somewhere else? Open **Library → Characters → Import** and choose the file. See [Importing and Exporting Character Cards](../characters/import-export.md).
- **Make your own.** Open **Library → Characters → New character**, or ask Professor Mari to write one for you. See [Creating and Editing Characters](../characters/creating-and-editing-characters.md).

Character.AI has no way to download its characters as cards, so a Character.AI character can't be imported. Look for the same character in the Card browser, or make it yourself. Some JanitorAI creators keep a character's definition private; those can't be downloaded either.

Chats from Character.AI and JanitorAI can't be imported.

## Pick a chat mode

Each new chat asks how you want to play:

- **Conversation** is like texting: short messages, and characters can message you first.
- **Roleplay** is closest to Character.AI and JanitorAI: longer replies with narration and actions.
- **Game** has a game master run a world with rules and dice.

See [Choose a chat mode](../home/welcome.md#choose-a-chat-mode).

## What is the same, and what has another name

| On Character.AI or JanitorAI | In Marinara |
| --- | --- |
| Swiping for another reply | **Swipes**: the arrows under a reply, or swipe on a touch screen. See [Message Actions](../chats/messages.md#swipes-alternate-replies). |
| Editing a reply | **Edit** on the message. See [Edit a message](../chats/messages.md#edit-a-message). |
| Your persona | **Personas** in the Library. See [User Personas](../characters/personas.md). |
| Chat memory | Long chats can bring old messages back with **Memory recall**. See [Memory recall and summaries](../agents/memory.md). |
| Group chats | Add two or more characters to one chat. See [Group Chats](../chats/group-chats.md). |
| Advanced prompt or generation settings | **Presets** hold the prompt; temperature and other settings are in [Generation Parameters](../prompts/generation-parameters.md). |

Stuck? Press **Ctrl+K** (on a phone, tap the title) and type what you are looking for, or ask Professor Mari.

## Related guides

- [Getting Started with Marinara Engine](../home/welcome.md)
- [Card Browser](../characters/bot-browser.md)
- [Coming from SillyTavern](coming-from-sillytavern.md)
