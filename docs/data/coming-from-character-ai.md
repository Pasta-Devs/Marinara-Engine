# Coming from Character.AI or JanitorAI

Marinara Engine (Marinara from here on) does the same job as Character.AI and JanitorAI: you chat with characters. The big difference is who runs it. Character.AI and JanitorAI are websites that run everything for you. Marinara is an app you run yourself, and you choose the AI model that writes the replies.

## What is different

- **You host it.** Marinara runs on your own computer (or a phone, server or home machine you set up). Your characters and chats are stored there, not on a company's website. See [Where Your Data Is Stored](where-data-is-stored.md).
- **You bring the model.** Apart from Sidecar (see below), Marinara has no AI model of its own. You connect it to an AI service, usually with an API key (a secret code from the service that lets Marinara use your account). JanitorAI users may know this as "using a proxy" or "API settings". See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).
- **It can cost money, but does not have to.** Marinara itself is free. Most AI services charge per use, and the price depends on the model. Free ways to start:
  - **OpenRouter** has free models. Make an account at `openrouter.ai`, then add its key in **Connections**.
  - **AI Horde** runs chat models for free, shared by volunteers, so replies can be slow. See [AI Horde](../connections/providers-reference.md#ai-horde).
  - **Sidecar**, the built-in model that runs on the computer Marinara runs on. It needs no account, but it is small and slower than the big services. See [Sidecar Setup](../connections/local-model.md).
- **You set the content rules.** When you start a roleplay you pick **Content**: **NSFW** or **SFW**. What a model is willing to write also depends on the AI service and model you choose.
- **More to set up, more to change.** Prompts, presets, lorebooks and agents are all yours to edit. You can ignore them at first: the defaults work.

New to AI chat in general? [AI Basics](../home/ai-basics.md) explains models, tokens and context in plain words.

## Where characters come from

- **Browse online.** Open **Library**, then **Characters**, and click **Browse online**. It searches public character sites from inside Marinara. **ChubAI** is the first source. **JannyAI** lists characters from JanitorAI, so most JanitorAI bots can be found and imported there. Click a character, then **Import**. You can also paste a Chub or JannyAI character link into its search box to open that card. With no characters yet, **Browse online characters** on the Home screen opens the same page. See [Card Browser](../characters/bot-browser.md).
- **Import a card file.** If you have a character card file (`.png`, `.json` or `.charx`), click **Import** on the **Characters** page. Cards from Chub, JannyAI, SillyTavern and similar apps work. See [Importing and Exporting Character Cards](../characters/import-export.md).
- **Make your own.** Click **New character**, or ask Professor Mari, the built-in assistant, to write one with you. Character.AI does not let you download its characters as card files, so to bring one over, copy its greeting and description into a new character. See [Creating and Editing Characters](../characters/creating-and-editing-characters.md).

## Your persona

A persona is the card that stands for you: your name and a description, like the persona on Character.AI or JanitorAI. Make one in **Library → Personas → New persona**, then pick it when you start a chat. See [Personas](../characters/personas.md).

## Two ways to chat: Conversation and Roleplay

Marinara has two everyday chat modes (and a third, Game, for games run by an AI game master):

- **Conversation** is like texting. Short messages, <kbd>Enter</kbd> sends, and characters can even message you first. It does not use the character's greeting. See [Conversation Mode: Getting Started](../conversation/getting-started.md).
- **Roleplay** is the closest to a Character.AI or JanitorAI chat: longer replies with narration, and the chat opens with the character's greeting. <kbd>Enter</kbd> starts a new line, and <kbd>Ctrl</kbd>+<kbd>Enter</kbd> sends. See [Roleplay Mode: Getting Started](../roleplay/getting-started.md).

Start either one from the Home screen.

## Rerolls, swipes and editing

- **Swipes.** Each AI reply can have several versions, called swipes. Use the arrows under the newest reply to move between them; going past the last one makes a new one. On a phone, swipe the reply sideways. This is the reroll you know.
- **Regenerate** makes a new version of a reply and keeps the old ones.
- **Edit** any message, yours or the AI's. In Roleplay, the pencil is on the message. In Conversation, it is in the message's **⋯** menu. On a phone, press and hold the message. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> saves the edit.
- **Delete** and **Branch from here** (start a new chat from that point) are there too.

See [Message Actions: Edit, Delete, Swipe, Regenerate](../chats/messages.md).

## Memory

Every model can read only so much text at once. In a long chat the oldest messages drop out, and the character "forgets" them. Marinara has a few ways to help:

- **Memory Recall** finds older messages that relate to what you just said and adds them back. Start here.
- **Summaries** (in Roleplay Chat settings) replaces old messages with short recaps.
- **Lorebooks** hold facts the AI should always know about your world, added when their keywords come up.
- **Author's Notes** (Roleplay) is a note the AI reads on every reply.

A model with a bigger context window also remembers more. See [Memory Recall and Chat Summaries](../agents/memory.md) and [Lorebooks Overview](../lorebooks/overview.md).

## Related guides

- [Connecting to an AI Provider](../connections/connecting-to-a-provider.md)
- [Card Browser](../characters/bot-browser.md)
- [Coming from SillyTavern](coming-from-sillytavern.md)
- [AI Basics](../home/ai-basics.md)
