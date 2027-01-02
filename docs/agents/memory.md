# Memory Recall and Chat Summaries

Every AI model can read only a limited amount of text at once, called the context window. In a long chat the oldest messages fall out of it and the AI forgets them. Marinara Engine (Marinara from here on) has several ways to bring that history back. This guide shows how to turn each one on and fix it when it does not work.

## Which memory feature do I want?

Start with **Memory recall**. It works with no extra setup, because **Marinara's own search** runs on your computer (except on Lite builds and Android). Add summaries when chats get very long.

| Feature | What it does | Works in |
| --- | --- | --- |
| **Memory recall** | Searches older messages that no longer fit in the prompt for the parts related to what you just said, and adds them. | Every mode |
| **Summaries** (Roleplay) | Replaces old messages with short recaps. | Roleplay |
| **Summaries** (Conversation) | Summarizes each day, then each week. Always on. | Conversation |
| [**Advanced memory recall**](advanced-memory.md) | Manages the live history, scene summaries and recalled excerpts together. Optional, and used instead of memory recall. | Roleplay and Game mode |

Memory recall and summaries do different jobs and can run together. Memory Recall and Advanced memory recall cannot, so they are one choice in **Chat settings → Memory recall**: **Memory** is **Off**, **Simple** or **Advanced**.

- **Simple** is memory recall: it recalls related older messages and adds them to the prompt.
- **Advanced** is Advanced memory recall: it builds and refreshes memories for long roleplay. It shows only in Roleplay and Game mode. Conversation chats offer **Off** and **Simple**.
- **Off** recalls nothing.

Switching keeps the memories either one prepared. Game mode has memory recall and, optionally, advanced memory recall (see [In Game mode](advanced-memory.md#in-game-mode)). It has no summary feature of its own.

The downloadable [Long-Term Memory](built-in-agents.md#long-term-memory) and [Memory Nag](built-in-agents.md#memory-nag) agents are separate packages with their own memory vaults.

## Memory recall

Memory recall uses embeddings. An embedding is a numeric fingerprint of what a message means. Marinara stores past messages in small groups called chunks. It compares the fingerprint of your new message with the stored fingerprints and adds the closest chunks to the prompt.

### Turning memory recall on

1. Open a chat and click **Chat settings**.
2. Find the **Memory recall** section.
3. Set **Memory** to **Simple**.

The setting is per chat. It starts on **Simple** in Conversation chats, and in Roleplay or Game chats that have an active scene. It starts on **Off** in other chats.

While **Memory** is not on **Simple**, Marinara makes no new chunks for the chat, unless one of its custom agents reads them. The chunks it already has are kept. When you pick **Simple**, Marinara catches up in the background and makes chunks from the messages written in between. You can keep chatting. On a long chat this takes a moment. With a connection for embeddings, the catch-up sends those older messages to that service.

If it did not work: Memory recall needs an embedding source (next section). If you set none, Marinara uses **Marinara's own search**, so most people can skip that section. Check that **Memory recall** appears at all. Some container builds, known as Marinara Lite, turn it off completely.

### Set the embedding source (optional)

Memory recall needs a model that makes fingerprints. If you set nothing, Marinara uses **Marinara's own search** (see below), which is the simple answer for most people. To use a service instead, set it on an account, not in chat settings.

Before you start: you need a connection that offers embeddings. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Open **Connections** and click the model to open **Edit model**.
2. Click **More** and find **Semantic search (embeddings)**.
3. Enter an embedding model name, for example `text-embedding-3-small`.
4. Optional: set **Embedding endpoint URL** to change the address.
5. Optional: use **Embedding provider** to borrow another connection's key and address. **Same as this provider** keeps this connection's own.

Some services offer no embeddings. Marinara then asks you to pick a dedicated embedding connection, such as an OpenAI-compatible one, Google, or the built-in model.

To use one source everywhere, choose it for the **Embeddings** job on the **Jobs** tab in **Connections** (**Jobs ›** under **Main model**). Connections with no embedding model of their own use it. A connection's own setting still wins.

With no embedding connection and no **Embeddings** default, Marinara falls back to **Marinara's own search**: a small model it downloads once, the first time it is needed, and runs on your computer with no API key. It does not run on Lite builds or Android. For better results, especially outside English, download the built-in embedding model under **Library → Connections → On this device → Embeddings**. It runs on the program the [Sidecar](../connections/local-model.md) download installs.

The same setting powers lorebook semantic search, so you set it up once for both.

### See and manage stored memories

1. Open **Chat settings → Memory recall**.
2. Click **Access memories for this chat**. The **Memories for this chat** window opens. With advanced memory on, the viewer stays inside the **Chat settings** drawer.

The window shows the number of stored chunks and a rough token count. Each chunk card shows its date range, message count, creation time and a status.

| Status | Meaning |
| --- | --- |
| **Vectorized** | The fingerprint is built and ready to search. |
| **Waiting for vector** | The fingerprint is still being made. |
| **Embedding unavailable** | No embedding source could build it. |

The toolbar has buttons to export, import, re-vectorize and clear memories.

- A chunk's trash icon opens **Forget memory**. Confirm with **Forget**.
- The clear-all icon opens **Clear memories**. Confirm with **Clear**. This removes recall memories, not your chat messages.
- **Re-vectorize all** rebuilds every chunk from the current messages. Use it after you change the embedding model.
- Export saves a `.marinara.json` file. Import accepts `.json` or `.marinara` files and merges them in.

### What memory recall adds

Memory recall brings back only messages the prompt no longer holds. While the whole chat fits in the context window, it adds nothing, because the AI already reads every message. Once older messages are left out to make the prompt fit, recall searches those.

- A chunk is recalled only when none of its messages are in the prompt.
- Recalled memories also take up space. When they are added, the oldest messages that would still fit can be left out to make that room. Recall can bring those back as well.
- Messages left out by **Context message limit** count as outside the prompt.
- Memories imported from another chat can be recalled at any time.

To let recall pick any earlier message, turn on **Recall from the whole chat**, which shows below **Memory** while it is set to **Simple**. Memories then often repeat messages the prompt already holds. The repeats cost tokens, and because the memories sit before the chat history and change every turn, the service's prompt cache cannot reuse the history.

Recalled memories go right before the chat history. To place them yourself, add a **Memory recall** marker to the chat's preset. See [Order sections for prompt caching](../prompts/presets.md#order-sections-for-prompt-caching). In a Conversation prompt, the `{{memories}}` macro places them.

The live preview in [Peek prompt](../chats/peek-prompt.md) does not run memory recall. With recall on, it can list more history than a reply gets.

### How memory recall behaves

- Marinara makes chunks in the background after each reply while **memory** is on **Simple**. Otherwise it makes them only when the chat uses a [custom agent](custom-agents.md) that has **Access vectors and embeddings** and the **Recalled memories** source.
- A chunk needs at least 5 new messages before it is created.
- Weak matches are skipped, so recall can return nothing even when memories exist. Recalled memories use at most 15% of the context window.
- After you change the embedding model, old chunks no longer match. Rebuild them.
- Deleting a chat's messages also deletes its chunks.

## Summaries in Roleplay

In Roleplay, the **Summaries** section compresses older messages into short recaps called summary entries. Each entry can be written by AI or by you, and each can be turned on or off.

Open **Chat settings** and expand **Summaries**, under **Lorebooks**. On a computer you can pop it out into its own window. See [Pop a section out into its own window](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window).

### Create a summary entry

1. Under **Summary scope**, choose **Last** for the most recent messages, or **Range** for a message range.
2. Click **Generate** to have the AI write an entry, or click **Write** to type one yourself.

Each entry shows a title, its source range or message count, its timeframe if it has one, and a token estimate. The timeframe says when in the story the entry happens, such as "Day 3, evening". The AI fills it in when its summary prompt asks for one, and the built-in prompt does. You can also set it in **Edit**. You can turn it on or off, expand it, **Edit** it or **Delete** it. **Show inactive** and **Hide inactive** change what the list shows. **Activate all** and **Deactivate all** switch every entry at once.

To change several entries, tick them (on a computer, Shift-click to select a range), then use **Enable selected** or **Disable selected**.

If **Review agent outputs** is on, AI summaries wait for your approval. See [Agent Approvals and the Agent Suite](approvals-and-agent-suite.md).

### Automatic summaries

The **Automatic summaries** panel keeps summaries current as you chat.

1. Turn on **Enabled**.
2. Set **Every** to how many messages, yours and the AI's, pass between summaries. The default is 5. The range is 1 to 200.
3. Set **Read behind** to how many of the newest AI replies a summary waits for. The default is 1: the newest reply is summarized once the next one arrives, so swiping it never changes a reply a summary already covers. 0 includes the newest reply. The range is 0 to 20.
4. Optional: click **Summarize older messages** to summarize an older chat that never had summaries. A progress bar shows. Click **Stop** to end it early.

Each automatic summary covers only messages no summary covers yet. The count starts after the newest message any summary covers, so after **Summarize older messages** or a summary you made yourself, the next automatic one waits for **Every** new messages. In a chat with no summaries, the first automatic one covers only the newest messages. Use **Summarize older messages** for the rest.

**Combine older summaries automatically** is off by default. Turn it on and set **When there are more than** (it starts at 10, from 2 to 100). Once a new automatic summary takes the chat past that many turned-on summaries outside chapters, all of them except the newest become one **Chapter**, using your **Combine prompt**. The chapter keeps the messages the old entries covered, in order, and shows a **Chapter** tag in the list. Chapters are kept as written: later combines leave them alone, so early events are not summarised over and over and lose detail. Only when the chapters themselves pass the same number are all but the newest chapter combined, which takes a long chat. It runs right after the new summary is saved, the moment the summary block changes anyway, so it does not break prompt caching an extra time. If combining fails, the entries stay as they are.

### Summary prompt, provider and output size

- **Summary prompt**: pick a saved prompt in the list. **Edit** opens the prompts so you can change the instructions the AI uses, add one with **New template**, or duplicate, edit and delete saved ones. Templates are global: picking one in a Roleplay chat changes the prompt for every Roleplay chat.
- **Summary provider**: the connection that writes summaries. It uses your default agent connection first and the chat's own second.
- **Maximum output size**: how long a summary can be. The default is 4096 tokens. The range is 1 to 32768.

### Context sources

What the summary model gets besides the prompt and the messages it summarizes, chosen like an agent's context sources. Every summary request also lists all of the chat's characters by name, including characters who aren't in the current scene, so the summary uses the right names. This applies to **Generate**, **Range**, **Backfill** and automatic summaries; **Combine** gets none of it.

- **Characters**: the cards of every character in the chat. **Public face** sends only each name and public face. On by default, set to **Public face**.
- **Persona**: your persona's card, at **Public face** or **Full card**. On by default, set to **Public face**.
- **Tracker data**: the tracker as of the last message being summarized, or only the sections you pick, plus the date, time and location wherever they changed inside those messages. Off by default.
- **Lorebook entries**: always-on entries, and the entries whose keywords appear anywhere in the messages being summarized, whatever the lorebook's scan depth. Off by default.
- **Author notes**: the chat's current author notes. Off by default.

Like the display options below, these apply to every Roleplay chat until you change them in one chat. Then **Save as default** makes that chat's choice the default, and **Reset** goes back to it.

### Display options

- **Summary headers & present range**: labels each entry in the reply prompt with its messages, timeframe and title, for example `Messages #40–#55 · Day 3 — The harbor`, and says which messages the prompt sends in full, for example `#20–#29, #143–#198`. That line goes in the `<context>` block right before the newest message, with the tracker data, because it changes with every message. Where messages between two sent ones are hidden or summarized away, the chat history gets a line such as `[Messages #30–#142 are left out here · Day 1 → Day 3]`, so the model doesn't read both sides as one scene. The times come from the summaries that cover the first and last missing message. A message hidden only from certain characters gets no line. With Advanced Memory on, there are no such lines. Off by default. It applies to every Roleplay chat unless you change it in one chat. Then **Save as default** makes that chat's choice the default, and **Reset** goes back to it.
- **Private notes**: lets summaries keep facts only some characters know. Off by default, with **Save as default** and **Reset** as above. See [Private notes](#private-notes).
- **Hide summarised messages**: hides raw messages once a summary covers them. Off by default.
- **Recent message tail**: keeps this many of the newest messages visible even when hiding is on. The default is 10. Any whole number from 0 up works. 0 hides the whole summarized batch. Higher values make prompts larger and costlier.
- **Collapse hidden messages**: changes how hidden messages look in the transcript.

The tail limits summarized messages. A summarized message older than the tail is left out of the prompt right away, even before the next summary hides it. An older message that no summary covers yet is still sent, because leaving it out would lose it. When there are such messages, Summaries shows how many under **Recent message tail**. Click **Summarize older messages** to summarize them.

With **Drop old messages in steps** on (Chat settings → Advanced parameters), the tail counts back from the newest message a summary covers instead of the newest message. Summarized messages then leave the prompt only on the turn a new summary is saved, so the start of the chat history stays the same between summaries and prompt caching keeps reusing it. See [Drop old messages in steps](../prompts/generation-parameters.md#drop-old-messages-in-steps).

### Private notes

Some facts belong to only some characters: a secret, a lie only the liar knows, a scene another character missed. With **Private notes** on, the summary model may add such facts to an entry as private notes, each naming the characters who know it. A note names characters by name; a name that matches no character in the chat is dropped, and a note with no known name is dropped with it.

In the reply prompt, each character sees only the notes that name them, after the shared summary text, as one block per group of characters, for example `[Known only to Kaito: Kaito took the key from the desk.]`. In a merged group chat, the characters answering together share one prompt: each block appears once, marked with the characters it names, and the model is told who knows it rather than shown it only to them. Notes are matched by character name, so two characters with the same name share them. Agents that are sent the chat summary, advanced memory and the summary's embeddings never see private notes. An agent that edits the reply prompt reads that prompt as it is, notes included.

While **Private notes** is on, the **Summary prompt** card gets a **Private notes** tab. Its prompt tells the summary model what counts as private and how to write each note. The built-in prompt asks for facts in the third person, with a short line the character actually said when it shows how they speak, so their voice can be matched later. Select **Edit** to change the prompt in place, for example to have each character keep a first-person recollection; this also works in a chat with one character. **Reset to default** brings back the built-in prompt. The app adds the reply format after your prompt, so editing it can't break how notes are read. The prompt applies to every chat, and the Long-term memory import prompt never gets it.

Expand an entry to read its notes. In **Edit**, change a note's text, pick who knows it, add a note with **Add private note** or delete one. An entry can have notes and no summary text.

When entries are combined, only the summary text is shortened. Their notes carry over unchanged, each labelled with the entry it came from, such as `Messages #12–#20 — The harbor`. Entries with more than 50 notes in total can't be combined. Delete some notes first.

Turning **Private notes** off stops new notes. Notes already saved stay in their entries and still reach their characters; delete them in **Edit** to remove them. With advanced memory on, replies get the summaries through advanced memory, which uses only their shared text, so no character receives the private notes.

### Semantic retrieval

Long chats collect many summaries. With **Semantic retrieval** on, a reply keeps the newest summaries and recalls only the older ones that match what is happening now, instead of sending them all. It needs an embedding source, the same one memory recall uses (see [Set the embedding source](#set-the-embedding-source-optional)). With advanced memory on, advanced memory handles summary recall and this setting is not used.

- **Recent summaries** are always kept.
- **Older summaries** sets how many of the older ones a reply may recall.
- **Relevance threshold** drops recalled summaries that match too weakly.

A reply gets both kinds in the preset's **Chat summary** section, the recalled ones first. To send the recalled ones elsewhere, for example after the chat history, add an **Older summaries** marker to the preset. See [Move recalled summaries with Older summaries](../prompts/presets.md#move-recalled-summaries-with-older-summaries).

To compare summaries with the conversation, Marinara turns each one into a vector (an embedding) and saves it with the chat. While Semantic retrieval is on, every summary gets its vector shortly after it is saved or edited, whether you wrote it, automatic summary made it, or a backfill or combine did. Under the sliders, Chat summary shows how many summaries have one, for example `12/15 summaries vectorized`, and which embedding model makes them:

- **Vectorize N missing** makes the missing vectors now. Use it after turning Semantic retrieval on in a chat that already has summaries.
- **Re-vectorize all** makes every vector again. Use it after the embedding model changes.

### See which summaries a reply used

Under **Chat summary**, **Active context** in **Chat settings** lists the summaries that went into the latest reply, the way it lists lorebook entries. The count line says how many there are and about how many tokens they take. **Chat summary** in the list at the top opens the Chat summary panel.

- **RECALLED**: an older summary that Semantic retrieval brought back, with its match score, for example `Vector 0.312`.
- **RECENT**: one of the newest summaries, which Semantic retrieval always keeps.
- **ALWAYS**: sent because Semantic retrieval is off, or it is on but couldn't choose (for example, with no embedding source).

Recalled summaries come first, then the recent ones. Each row shows the messages it covers, such as `#12–#40`, and a `Known only to …` line for each group of characters its private notes name. Select a row to read its text and notes. **Open** goes to that entry in the Chat summary panel.

A reply written by an older version of Marinara has no such record. Until the next reply, Active context shows the summaries every reply gets and marks the list as an estimate; recalled summaries show up after that reply. With advanced memory on, Active context shows one line instead of rows, because advanced memory decides what each reply gets.

### When messages change

Each summary entry remembers the text of the messages it covers. When you edit one of those messages, swipe to another version of it or delete it, the entry shows **Messages changed**. Hiding or showing a message doesn't count. Entries written before this was added start being tracked the first time Chat summary checks them, so edits made before then don't show.

A marked entry offers two buttons, and nothing changes until you pick one:

- **Re-summarize** writes the entry again from its messages, including the ones it hid, with the current **Summary prompt** and context sources. A message you hid from the AI yourself stays out, and the entry stops covering it. The entry keeps its place in the list, stays on or off, and keeps the messages it hid. If you edited the entry by hand, Chat summary asks first, because your edits are replaced. It also asks for entries written before tracking started, since it can't tell whether they were edited. With **Private notes** on, the new notes replace the old ones; with it off, the entry keeps its notes. An entry that covers more than 500 messages can't be re-summarized.
- **Keep as is** leaves the text as it is and clears the mark until the messages change again.

Combining a marked entry gives a combined entry that is marked too. With advanced memory on, entries are never marked: Advanced memory keeps its own summaries current.

### Deleting messages

Deleting messages updates the summary entries too, whether or not the messages go to the **Trash** tab:

- An entry whose messages are all deleted is deleted with them.
- Deleting the last messages of the chat also deletes each entry that covers one of them, as **Branch from here** leaves such entries out. An entry you typed with **Write** under **Last** covers no messages, so it stays.
- An entry that loses some of its messages while others remain stays as it is and shows **Messages changed**. See [When messages change](#when-messages-change).

Remaining messages that a deleted entry hid are shown again, as when you delete the entry yourself. Restoring messages from the **Trash** tab does not bring their entries back.

### Merged group chats

In a merged group chat, one reply speaks for every character. A part of an entry written for certain characters, such as `{{#if char == "Kaito"}}…{{/if}}`, is kept for every character it applies to and marked with who knows it, for example "known only to Kaito". Parts only the advanced memory **Narrator** gets stay out. In one-by-one group chats and one-character chats, each character reads the entries as before, and the narrator reads every part.

## Summaries in Conversation

Conversation chats summarize each calendar day, then combine finished weeks into a week summary. The prompt then includes only the week summaries, the current week's day summaries and today's messages. This runs on its own and cannot be turned off.

### Edit summaries

1. Open a Conversation chat and click **Chat settings**.
2. Find **Summaries**.
3. Click **Edit summaries**.

The window lists weeks first, then days not yet combined into a week. Expand an entry to edit its **Summary** text and its **Key details** rows.

### Set when a day ends

- **Day rollover hour**: the hour a new day begins for summaries. The default is 4 AM. You can choose any hour from 12 AM through 11 AM. Messages before this hour count as the previous day. Pick a time when you are not chatting. If you change it after summaries exist, Marinara warns you that older summaries used the previous hour.
- **Recent message tail**: how many of today's newest messages stay word for word after being summarized. The default is 10. Higher values make prompts larger and costlier.

### Fill in missing days

A day can be missing its summary, for example after you import an old chat. In the window, the **Missing summaries** panel has a **Backfill** button. It retries up to 14 recent days at a time. Changing the summary model does not rewrite existing day or week entries.

## Advanced memory recall (Roleplay and Game mode)

<a id="fixing-memory-problems"></a>
<a id="optional-decision-model"></a>
<a id="deciding-who-sees-new-messages"></a>
<a id="turn-it-on"></a>
<a id="settings"></a>
<a id="prepare-existing-history"></a>
<a id="re-scan-scenes"></a>
<a id="character-recollections"></a>
<a id="in-game-mode"></a>
<a id="advanced-memory-reference"></a>
<a id="how-scenes-are-detected-and-summarized"></a>
<a id="the-live-window-and-the-budget"></a>
<a id="what-recall-returns"></a>
<a id="access-memories-for-this-chat"></a>
<a id="who-can-read-a-scene"></a>
<a id="how-decision-recall-works"></a>
<a id="preset-placement"></a>
<a id="limits"></a>

Advanced memory recall is an optional mode that manages the live history window, continuity summaries and old excerpts together. It splits the chat into scenes, summarizes each finished scene, and recalls the scenes and exact messages that matter for each reply. It runs without the Agents switch and needs no downloadable agent. Its setup, settings and reference have their own guide: see [Advanced Memory Recall](advanced-memory.md). Jump straight to [Fixing memory problems](advanced-memory.md#fixing-memory-problems), [Optional decision model](advanced-memory.md#optional-decision-model) or [Deciding who sees new messages](advanced-memory.md#deciding-who-sees-new-messages). For how it works, see the [Advanced memory reference](advanced-memory.md#advanced-memory-reference).

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Memory recall recalls nothing | Check that an embedding source is set up. If chunks show **Embedding unavailable**, set a **Semantic search (embeddings)** model or use the built-in model. See [Sidecar Setup](../connections/local-model.md). |
| Chunks show **Waiting for vector** | Give them time. Fingerprints are built after replies while **memory** is on **Simple**. |
| Nothing seems related | Recall adds only closely related memories. Adding nothing is normal. |
| Memory recall adds nothing while the chat is short | Expected. Recall adds only messages that no longer fit in the context window. See [What memory recall adds](#what-memory-recall-adds). |
| Recall got worse after switching embedding models | Click **Re-vectorize all** in **Memories for this chat**. |
| Summaries are not generating | The chat needs a working text connection. Roleplay **Summaries** use **Summary provider**. If none works, generation is skipped. |
| AI summaries never appear | **Review agent outputs** may be waiting for your approval. |
| A summary is stuck | Failed summaries retry after a delay. Run **Summarize older messages** (Roleplay) or **Backfill** (Conversation). |

For other problems see [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

## Related guides

- [Sidecar Setup](../connections/local-model.md)
- [Connecting to an AI Provider](../connections/connecting-to-a-provider.md)
- [Conversation Mode: Getting Started](../conversation/getting-started.md)
- [Roleplay Mode: Getting Started](../roleplay/getting-started.md)
- [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md)
