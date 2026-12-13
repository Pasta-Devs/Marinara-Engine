# AI Basics: Models, Tokens and Context

New to AI chat? This page explains the few words the rest of the guides use. You don't need an account to read it. The **AI basics** tour on the Home screen walks through it in 13 short stops, about 7 minutes, and helps you set up a model on the way.

## What an AI model is

An AI model (also called a large language model, or LLM) is a program that has read a huge amount of text and learned to predict what comes next. When you send a message, it writes the reply one small piece at a time, each time picking a likely next piece.

It does not look things up while it writes. Everything it knows comes from what it read before it was finished, plus what Marinara sends it with your message. That is why a character only knows what's in its card, the chat, and the lore Marinara adds.

## Where a model runs

Marinara is the app you chat in. It does not contain a big model itself. It sends your chat to one:

- **A service on the internet**, such as OpenRouter, NanoGPT, OpenAI or Anthropic. You make an account there, get an API key (a secret code that lets Marinara use your account), and the service runs the model. Most services charge per use. Some have free models.
- **A server you run yourself**, such as Ollama, LM Studio, KoboldCpp or llama.cpp, on your computer or another one you own. It costs nothing per message, but a good chat model needs a strong graphics card. See [Connecting a Local or Self-Hosted Model](../connections/local-self-hosted.md).
- **Sidecar**, the built-in model that runs on the computer Marinara runs on. It needs no account and costs nothing, but it is small: it suits helper jobs such as trackers and decisions, not your main chat. See [Sidecar](../connections/local-model.md).

To chat for free, use **AI Horde** (no account needed; volunteers run the models, so a reply can take a while) or a free model on **OpenRouter** (a free account and key; pick a model marked free). Paid services are usually faster and write better.

See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md) to add one. An OpenAI-compatible address (a custom URL, such as a proxy or a service that is not in the list) goes under the **Proxy** tab of **New connection**.

## Tokens

Models read and write in tokens, small pieces of text. A token is about three quarters of an English word, so 100 tokens is about 75 words. Services count tokens to set prices and limits: you usually pay for the tokens you send and the tokens you get back.

## The context window

A model can read only a limited number of tokens at once. That limit is its context window. Every reply, Marinara sends the model the instructions, the character card, your persona, any lore, and as much of the chat as fits. The reply has to fit in the same window, so Marinara keeps room for it.

In a long chat the oldest messages no longer fit, so the model forgets them. Marinara can bring the important parts back with summaries and Memory Recall. See [Memory Recall and Chat Summaries](../agents/memory.md).

## Different models for different jobs

Marinara can use more than one kind of model:

| Kind                       | What it does                                                                                                               | Needed?                                                                                                                                                                                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Chat model**             | Writes the replies.                                                                                                        | Yes, one is enough to start.                                                                                                                                                                                                                                                            |
| **Decision model**         | Answers small questions about the chat: yes or no, which of a few options, or how much. Some can look at pictures too.     | Optional.                                                                                                                                                                                                                                                                               |
| **Embedding model**        | Turns text into numbers that capture its meaning, so Marinara can find lore and memories by meaning. It never writes text. | Optional. Without one, **Marinara's own search** fetches a small one the first time it is needed (not on Lite builds or Android). A better one is a separate download in **Library → Connections → On this device → Embeddings**; it runs on the program the Sidecar download installs. |
| **Image reading**          | A model that can look at a picture and describe it.                                                                        | Optional.                                                                                                                                                                                                                                                                               |
| **Image, video and voice** | Separate services that make pictures, clips and speech. A chat model can't.                                                | Optional.                                                                                                                                                                                                                                                                               |

You can use one chat model for everything to start, and add the others when a feature asks for one. See [Choosing the model for each job](../connections/connecting-to-a-provider.md#choosing-the-model-for-each-job).

## Prompts and presets

The prompt is everything Marinara sends the model for one reply. A preset decides what goes in the prompt and in what order. **Peek prompt** in a chat shows the prompt Marinara builds, and the request it last sent. See [Preset Editor and Prompt Manager](../prompts/presets.md).

## Related guides

- [Connecting to an AI Provider](../connections/connecting-to-a-provider.md)
- [Decision Models](../connections/decision-models.md)
- [Semantic Search for Lorebooks](../lorebooks/semantic-search.md)
- [Professor Mari](professor-mari.md)
