# Advanced Memory Recall

Advanced Memory Recall is an optional mode that manages the live history window, continuity summaries and old excerpts together. It is the **Advanced** choice of **Memory**, in place of **Simple** (Memory Recall). It splits the chat into scenes, summarizes each finished scene, and recalls the scenes and exact messages that matter for each reply. It runs without the Agents switch and needs no downloadable agent. It works in Roleplay and Game Mode. For the simpler memory features, see [Memory Recall and Chat Summaries](memory.md).

## Turn on Advanced Memory Recall

1. Open **Chat settings → Memory Recall**.
2. Set **Memory** to **Advanced**. Its settings show below it. You can also set **Memory** on the Roleplay setup page, below Agents.
3. Set **Maximum allowed context before compression (tokens)** within your model's context window.
4. Set **Summary and recall budget (tokens)** within that cap.
5. Optional: choose a **Helper model**.

For a chat that already has history, click **Prepare existing history** first (see below). Settings and progress show in both the wizard and the **Chat settings** drawer, on desktop and mobile. The archive viewer stays in the drawer.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| **Maximum allowed context before compression (tokens)** | 65,000 | When the outgoing prompt reaches this size, older context is cut off and summarized for recall. |
| **Summary and recall budget (tokens)** | 6,500 | How much of the context goes to memories. At least 10% of the maximum is recommended. |
| **Helper model** | Agent connection, then chat connection | Makes scene decisions, summaries and continuity. |
| **Maximum recalled scenes** | 3 | Upper limit of scenes recalled per reply. 0 turns off optional scene recall. |
| **Moving context** | 3 to 5 messages | Messages in each recalled excerpt. 0 for both gives summaries without excerpts. |
| **Standalone scene check interval (messages)** | 5 | How many new messages pass between scene checks. |
| **Use Decision model** | Off | Lets a decision model find scene ends and choose memories. |
| **Decide who sees new messages** | Off | One-by-one group chats only. |
| **Character recollections** | Off | Gives each character their own memory of a scene. |

The default budget is 10% of the default maximum. Changing the maximum later does not change it. The ceiling covers the whole estimated outgoing prompt: instructions, messages, recalled context, tools and attachments. Reply tokens and safety headroom are separate. It is an estimate, not an exact tokenizer or billing limit.

All memory summary calls use **Summaries → Maximum output size** (Roleplay), with at least 8,196 output tokens to leave room for reasoning.

## Prepare existing history

1. Click **Prepare existing history**. The resolved models show before it starts.
2. Wait. It works through older history in batches and shows its current stage.
3. Use **Pause processing** to stop. Completed work is kept. Use **Resume processing** to continue, even after you close the drawer, restart the server or update the app.

A failed model call keeps earlier valid memory and shows an error to retry. Do not reset memory after a failure: **Resume processing** reuses completed summaries. The last ongoing scene stays open and is summarized when it closes.

If recovered history changes a scene covered by a manual correction, turn that memory off to keep its text for reference, or delete it, then prepare again. **Fix** skips that scene and lists it instead of stopping.

A branch made from a prepared chat, for example with **Branch from here**, keeps its Advanced Memory. If you branch from inside a scene, the branch reopens that scene. The old summary is removed, and a new one is written when the scene closes. A Roleplay chat imported from a whole-chat Marinara **JSONL** file keeps its Advanced Memory too. Other imported chats are prepared as usual. See [Exporting and Importing Chats](../chats/export-import.md).

Deleting messages in a Roleplay chat updates its Advanced Memory the same way, without a model call, whether or not the messages go to the **Trash** tab:

- A scene whose messages are all deleted loses its summary and every other memory of it.
- Deleting the last messages of the chat inside a finished scene reopens that scene, even one that lost messages to an earlier delete. Its old summary is dropped, and a new one is written when it closes. Earlier scenes keep their summaries.
- A scene that loses some messages while later messages remain keeps its summary and shows up as a memory problem. See [Fixing memory problems](#fixing-memory-problems).

Restoring messages from the **Trash** tab does not bring back the memories the delete removed. Messages restored at the end of the chat join the ongoing scene and are processed like new messages. A message restored earlier in the chat is not checked again for a scene change. If a scene kept memories while some of its messages were deleted, those memories can be used again once all of those messages are restored.

## Fixing memory problems

When something in a chat's memory is broken, a steady dot in your accent color appears on the **Chat settings** button, and a notice says how many scenes have problems. Each set of problems is announced once, and the dot stays until they are resolved. In **Chat settings → Memory Recall** the problems are listed above the settings. **Access memories for this chat** shows the same dot.

Press **Fix**, in the notice or the list, to repair every flagged scene in one run. It uses the **Helper model**. **Pause processing** stops it and **Resume processing** continues. Fix:

- asks the helper again who was in scenes marked **Check who was there**. If it still cannot tell, no character gets access, and Fix lists the scene for you;
- checks who was in older scenes saved before participant checks;
- writes new summaries for scenes whose messages, hidden messages, character names or supporting summaries changed, and for finished scenes with no summary. Summaries you deleted stay deleted;
- resumes memory work that stopped with an error.

Fix never rewrites a summary you edited by hand. It lists those under **need your review** and continues. It cannot change settings for you, such as a character's knowledge range or a working Decision connection.

When Fix finishes it shows "Advanced Memory fixed N scenes" and the scene numbers that need review. Select a number to open that scene in **Access memories for this chat**. If Chat settings was closed, a notice with **Show** takes you there. A scene Fix could not decide is not asked about again on the next Fix, so save its character access yourself.

## Re-scan scenes

If scene changes were missed, for example when a scene never ended, use **Re-scan scenes** in **Chat settings → Memory Recall**.

1. Enter the first and last message number to check. The fields start with the ongoing scene's messages.
2. Press **Re-scan**.

Advanced Memory finds scene changes in those messages again and summarizes the scenes that changed. It uses the Decision model when **Use Decision model** is on, and the Helper model otherwise. Scenes outside the range keep their boundaries and summaries. If a summary you edited would change, the re-scan stops and names that scene.

## Optional Decision model

A decision model is a small model that answers yes-or-no questions. It is off by default and saved per chat.

1. Turn on **Use Decision model** in Advanced Memory.
2. Pick a model in **Memory Decision connection**. Under **Built-in model** it lists the same models as the global **Decision model**. One that cannot answer yet is greyed out with the reason, and a stopped model starts when it is needed. Under **Connections** it lists your saved Decision connections. See [Decision Models](../connections/decision-models.md).

This choice is separate from the global Decision default.

The model finds scene boundaries while preparing history and checking ongoing scenes. Before a new reply it picks memories in two passes. See [How decision recall works](#how-decision-recall-works) for the details.

Hosted connections receive recent conversation text and the shortlisted recaps or messages being scored, and may charge for several requests per reply. Recall filters character access before sending candidates.

## Deciding who sees new messages

In a one-by-one Roleplay group chat, Advanced Memory can decide which characters see each new message. You then do not hide every line from a character who left the scene. Merged group chats and one-character chats do not offer it.

1. Turn on **Decide who sees new messages** in Advanced Memory.

Each new message, yours or a character's, is hidden from characters who are not in the scene. It uses the same per-character **Hide from AI** as a message's own button, so the crossed-eye marker shows who cannot see it. Your message is decided as soon as you post it. Earlier messages are decided before the next character replies.

- The **Narrator** chosen here, and the **Narrator character** chosen in the Roleplay commands settings, see every message. A message's author always sees their own. A whisper's recipient who is not in the scene still gets the whisper.
- With **Use Decision model** on, that model is asked, for each character, whether they clearly cannot see or hear the message. A character who never appears in the scene is treated as being somewhere else. Otherwise the **Helper model** decides. A message is hidden only when the model is sure.
- The model reads the messages so far in the current scene, and at least the last few before it. It also gets a list of characters who have spoken since the scene began. The list is only a hint: a quiet listener still counts as present.
- If you change a message's **Hide from AI** yourself, or use `/hide` or `/unhide`, your choice stays and Advanced Memory never changes that message again.
- Each message is decided once. If the model fails or times out, nothing is hidden and the error goes to the server log.

With Advanced Memory on, a new character reply can switch scene or point of view with a break line such as `***`, `---` or `* * *`. The reply is then saved as separate messages from the same character, one per part.

- Each part has its own audience. **Decide who sees new messages**, **Hide from AI** and whispers apply to each part.
- The author still sees every part. If the author should not see a part, hide it from them yourself.
- The break line stays at the top of the part after it. A break inside a code block or an HTML block such as `<details>` does not count.
- The reply's thinking shows on the first part. It is not sent back to the model, even with **Exclude past reasoning** off.
- Message info, trackers and agent results are attached to the last part.
- Rewrite agents such as Prose Guardian rewrite each part on its own. With **Hold message until rewrite** on, each part waits for its own rewrite. If one rewrite fails, that part stays as written.
- Speech autoplay reads every part in order.
- Swiping or regenerating a part makes a new version of that message only. For an earlier part, the new version keeps the text before the first break.
- Continue and Impersonate never split.

## Character recollections

Turn on **Character recollections** to give each character their own memory of a scene. It is off by default.

- Each character who was in a finished scene gets one short memory, about 50 to 100 words, in the first person and their own voice. Each character's card determines what that character notices. The **Narrator**, your persona and characters who were elsewhere get none.
- The model may use only what each character could know. A recollection that copies four words in a row from something its character could not know is left out. If the model rephrases such a fact, only the prompt instructions protect against it.

How they stay correct:

- A recollection counts only while its character can read exactly what they could when it was written. If a scene message is later hidden from them or shown to them, a generated recollection is rewritten. One you edited is left out of prompts until you check and save it again.
- A new scene's recollections come from the same request as its summary. If a character card is too large for that, the recollections are requested separately afterward. If a character card takes up more than half of the space the Helper model has for the scene, that character gets no recollection.
- Turning it on in a chat with summarized scenes adds recollections one scene at a time, shown as **Writing character recollections**. Scene summaries never change. **Resume processing** retries failed scenes.
- If the model writes nothing usable, the scene keeps an empty recollection until its summary or readable text changes. You can write one in **Access memories for this chat**.

Where they appear and what they cost:

- Recollections appear only with recalled scenes, under the scene's summary and before its excerpt, one line per character. In a one-by-one group chat a character sees only their own. In a merged reply every present character who remembers the scene is shown by name.
- They count toward **Summary and recall budget**. Summaries come first, then recollections, then excerpts. When space runs out, excerpts are shortened first, then whole recollections are left out. A recollection is never cut short.
- Recollections never go into **Chat Summaries** and never decide which scenes are recalled.
- After a scene's summary changes, its generated recollections are rewritten for up to three scenes after each reply, newest first. **Prepare existing history**, **Re-scan scenes** and **Resume processing** do all of them.

Editing and turning off:

- In **Access memories for this chat**, open a scene to read and edit each recollection. An edited one is marked **Manually edited** and never replaced. **Delete** removes it from prompts for good, but you can type a new one.
- Turning the setting off keeps saved recollections and leaves them out of prompts. Export, import and branches include them.

## In Game Mode

Game Mode chats turn on Advanced Memory Recall the same way: set **Memory** to **Advanced** in **Chat settings → Memory Recall**. Without it, a Game session sends its whole history every turn until the context limit, so a long session costs far more input tokens per turn. With it, the prompt stays under **Maximum allowed context before compression**. The current scene is sent as live messages, and earlier scenes are sent as recaps plus the moments that recall picks.

- **The Game Master reads every memory.** There is no Narrator choice, no knowledge ranges, no automatic message visibility and no character recollections.
- **Placement.** Recaps and recalled scenes go after the history, just before the GM's turn instructions. The instructions and history in front stay the same from turn to turn, so a connection with prompt caching can reuse them. When a scene ends, one request misses the cache.
- **Source.** Recaps are based on the story as you see it: your segment edits apply and the GM's command tags are left out.
- **Sessions.** A new session keeps your settings but starts its own archive. The GM still gets recaps of earlier sessions.
- **Decision model.** Optional and off by default. See [Optional Decision model](#optional-decision-model). It adds small requests to each turn.
- **Cost.** The Helper model writes one recap per scene and checks for a scene change every few turns. These requests are small compared with resending a long session.
- Prompt preview for a Game chat does not show Advanced Memory yet. Use the final prompt inspector.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| A scene is marked **Check who was there** | Press **Fix**, or open it in **Access memories for this chat** and use **Edit character access**. |

For Memory Recall and summary problems, see [Memory Recall and Chat Summaries](memory.md#troubleshooting).

## Advanced Memory reference

Details that most readers do not need. Settings above work without reading this.

### How scenes are detected and summarized

- Scene detection runs after the main Roleplay reply is saved. Once the interval's worth of new messages has arrived, the checker gets every message since the last check (up to twice the interval), the message the last check ended on, scene instructions and the output format. It returns the exact message ending each scene, or none when the scene continues. Persona and character messages both count.
- With Decision mode off, when a scene check is due, it is included in an eligible post-processing tracker call if visibility and context budget allow. Otherwise the helper makes its own call. Uncertain transitions leave the scene open.
- Only a detected ending triggers background preparation of that scene's summary and message index. **Chat settings → Agent activity** shows progress as **Advanced Recall**, even when ordinary agents are off.
- Each scene summary request holds the summary instructions, the scene's eligible messages, applicable range corrections and the JSON output format. Scenes too large for one request are processed in saved batches and then combined. Recaps use the prompt selected in **Summaries**, the default one included. Every recap request also asks for a historical recap with no current-situation section.
- Initial history detection can use the main or helper model. Summaries always use the helper.
- Each summary also records who took part. A participant name that differs from the card, such as "Kaito" for **Kaito Nakamura**, is accepted when it fits exactly one character and is not your persona's name. Shared names, descriptions such as "Kaito's sister" and names with notes such as "(mentioned)" give no access. When the helper does not say who took part, the scene goes to every character, and in a group chat it is marked **Check who was there**. A scene listing only you stays narrator-only. Scenes saved before participant checks stay narrator-only until **Fix** or **Prepare existing history** checks them. Each reply that finishes a scene also checks up to three.
- For an older one-by-one group chat, confirm missing knowledge ranges once. A character's first line is not evidence that they knew everything before it. Choose an actual character as **Narrator** only if they should bypass participation limits. Global **Hide from AI** only removes a turn from the live transcript. Advanced Memory still scans, summarizes and indexes it. Start markers also shorten the live transcript.

### The live window and the budget

- Prompt priority is constants (always-on summaries), then selected scene summaries, then character recollections, then message excerpts. Constants aim for at most 70% of the budget. Total memory may use up to 2,000 extra tokens when needed, within the context cap. Live messages do not count toward the constant share.
- When the outgoing prompt reaches the cap, the live window resets to the start of the latest scene for all characters, then grows again. Function-call and roll follow-ups do not count. The cutoff shows in **Mark as new start** with **All** selected. Uncheck All to undo it. Personal start flags still apply. If an unfinished scene or oversized constant cannot fit, the request uses marked source excerpts and keeps the latest messages. Saved summaries and messages are never overwritten.
- Main generation reads saved memory immediately. It never waits for a continuity job.
- After the main reply, Advanced Memory adds **Chat Summaries** for archived messages no summary covers yet. In a one-by-one group chat, everyone who read a scene shares one summary of it.
- When the active summaries one character reads pass 70% of the budget, **Updating continuity** combines them into one summary about half their size after the reply, using the helper. The reply never waits. A summary that still covers live messages waits until they leave the live window. If the combined summary is still over the share, the next update halves it again.
- Each request holds only your **Combine prompt**, one line asking for about half the length, and the summary text. When the text has macros such as `{{user}}`, that line also asks to keep them as written. A text too long for one request is sent in parts, and each part is halved. The helper's reply may be as long as the text plus 1,024 tokens, up to 8,196 tokens or **Chat Summary → Maximum output size** if that is larger.
- Summaries that different characters read are combined into one, including ones you wrote. Private parts stay in their `{{#if char == "Name"}}…{{/if}}` sections for exactly the characters who knew them. The text each group of characters reads is shortened in a request of its own, without its condition, and goes back inside that same condition. The groups follow the order in which each first appears. A part under 64 tokens stays as it is, with no request. Summaries using other macros stay as they are. If those alone fill a character's share, shorten them by hand or raise the budget. Replaced entries become inactive, so you can turn them back on.
- If the helper's reply for one part or group of readers is cut off at its limit, empty, not shorter or adds a macro, that part keeps its text, and the parts it did shorten are still saved. If no part got shorter, or the result would change who can read a part, the summaries stay as they are and the update still finishes. The same summaries are not sent again until one of them changes, or you change the helper model or the **Combine prompt**. **Resume processing** retries an update that stopped with an error.
- A character's prompt shows a summary's message range and dates only from messages that character can see. The Narrator, replying alone, reads every part once.

### What recall returns

- One **Recalled scenes** section holds each summary followed by its excerpt, if any, under one range heading. The block names the present live-history range and the last user-message number, so past events are not mistaken for the current turn.
- A scene is recalled only when all its source messages are outside the live history being sent. Ranged **Chat Summaries** are omitted while any covered message is live. They stay saved and enabled. Eligible constants take priority over optional recall. All selected summaries reserve space before any excerpt.
- Illustration attachments and image captions are omitted from recalled text and new summary inputs. Readable text attachments stay.
- With Decision mode off, recall reads prepared memories. A query embedding has a short time limit and falls back to text matching. Text matching weights distinctive terms in your messages since the replying character last spoke. A name they mention counts most. The replying characters' and your persona's names do not, nor does a name found in most memories. It adds no model call.
- Recall runs only for the main Roleplay generation. Agent calls, manual agent reruns and dry runs neither trigger it nor receive it.
- Swipes reuse the earliest compatible saved memory from that reply. A swipe recalls again when an earlier scene its character could recall was saved, edited, turned on or off since. Continuing a reply recalls again, from the same messages the reply answered. Changes to history, access settings, summaries or memories invalidate saved snapshots.
- Editing, swiping, hiding or deleting source messages causes affected memory to be checked again before use. Historical regeneration uses only sources before the target.
- The memory receipt shows the estimated context size, selected boundary and recalled sources. When nothing was recalled, it says whether no earlier scenes existed, no room was left, or nothing was relevant. Prompt preview uses prepared memory and starts no model calls. The final prompt inspector shows what went to the model.
- When a recalled scene has no excerpt, the receipt says why: no room after the summaries, or none of its messages can be quoted.

### Access memories for this chat

Open it to search numbered scene summaries, see their timeframes and audiences, edit **Summary text**, or read the originals with **Inspect source messages**. You can turn off records, **Reindex**, export and import, or **Delete all memories** to restart preparation while keeping the chat and settings. Corrections to manual summaries are kept and invalidate dependent continuity. **Delete summary** at the bottom of a summary removes it after you confirm the summary and audience. It also works for old **Continuity** and **Ongoing scene** entries. Deleted recaps are not regenerated by routine preparation.

To keep a scene out of recall, turn off its memory record. Character-specific hiding still controls who can access it. Global hiding does not remove it from the archive.

### Who can read a scene

- A character present for part of a scene shares its memory access, even when some messages are hidden from them. A scene with no accessible source messages is unavailable. Mentioning an absent character does not make them a participant.
- New recaps mark message visibility, keep shared events in plain prose and use `{{#if character == "Name"}}…{{/if}}` for private sections. If visibility or a recap's target character changes, the old recap is withheld from partial readers until you prepare that scene again (**Fix** does this for every such scene) or review and save its private conditions. A character who joins later does not count, unless only part of the scene is visible to them. Older recaps need one **Fix** after a character joins. Readers with access to every source message can still recall it. Manually corrected text is never silently rewritten.
- Scene dates are shared by all assigned participants. Raw excerpts never include character-hidden messages or whispers. A summary with parts only for some characters still gets an excerpt that quotes only what that character saw. To keep a message out of a character's memory, hide it from them.
- In a merged group chat, recall includes what at least one character remembers. A scene or private part that not every character knows is marked, for example "known only to Kaito". An excerpt quotes only messages every remembering character saw. Memories no character remembers, such as narrator-only scenes, stay out. In one-by-one group chats each character recalls only their own.

### How decision recall works

- Ordinary recall first shortlists up to 24 scene recaps, or **Maximum recalled scenes** if that is higher. The shortlist combines text matching and embeddings. Embeddings compare each scene with up to six of your messages since the replying character last spoke. A first reply uses your latest message. Until almost every scene has embeddings, the shortlist uses ordinary recall's ranking. The scene right after each of the best three is also added to the shortlist.
- Each recap the model judges starts with one line: message range, story date and who spoke. The model picks relevant scenes, then judges up to 12 of each chosen scene's best-matching original messages to choose its excerpt. The excerpt is centred on the best match, and other matches extend it up to **Maximum messages per excerpt**.
- For each new message, the model also checks whether the story moves to another place or time, switches to characters who are elsewhere, or follows a scene-break line. It sees the three messages before and who wrote them. Uncertain boundaries leave the scene open. A valid decision can select nothing.
- Time limits: each pass gets about what the model needs per question times the number of questions plus half again, at least 10 and at most 25 seconds. Both passes together get at most 40 seconds per reply. If a model cannot answer every question within the limit, it judges fewer scenes, starting with the best matches. Each request is short, so answers that arrive before the time limit are still used. The reply shows its usual **Thinking…** placeholder meanwhile.
- When one request fails, times out or is too large, only those memories fall back to ordinary recall, after the scenes the model chose, and the receipt says so. A missing connection or a pass with no answer falls back completely to the shortlist ranking and text matching. Unavailable scene decisions fall back to the standard scene checker.
- Embeddings are made in this mode too. A new summarized scene gets them right away. Older scenes and ones made with another embedding model get them after replies, a few at a time. **Reindex** does all at once.
- **Peek prompt → Decision diagnostics → Advanced Memory activity** shows saved results from the latest recall and scene check: model, time, scores, selected memories or scene starts, fallback status and why a scene has no excerpt. It keeps up to 128 results. These are past activity, not predictions. Opening it does not rerun decisions. Compatible swipes reuse saved selections. A continuation chooses its memories again.
- Hosted Decision connections get bounded batches within their context budget. Managed Open-Jev models use their measured time per question, and a Decision connection answers all the questions in one request together, so the time is counted once per request.

### Preset placement

Preset authors can place these content markers with the usual section order, name, role and group controls:

| Marker | Content |
| --- | --- |
| `chat_summary` | Eligible constant entries from Chat Summaries. |
| `current_scene_summary` | Source excerpts from the older part of an ongoing scene. |
| `recalled_scenes` | All selected scene summaries, each followed by its excerpt. |

Each follows the preset's **XML**, **Markdown** or **None** format. Empty components emit nothing. The first enabled marker owns placement. Components without an enabled marker fall back once before history, so older presets work. The preset picker offers only **Recalled scenes**. An old `recalled_messages` marker is an alias, and an enabled `recalled_scenes` marker wins. These markers are empty when Advanced Memory is off.

### Limits

Recall is selective, and summaries can miss nuance. Keep important corrections in the source transcript or the summary editor. If embeddings fail, bounded text recall and valid continuity remain. The archive is never inserted whole. If instructions or an attachment cannot fit the cap, reduce them or raise the cap. If the reply reserve cannot fit the model's total context, lower the output size or pick a model with a larger context. Advanced Memory stops instead of silently deleting instructions.

While Advanced mode is on, it handles all retrieval, so Standard Recall does not insert a second copy. It also replaces the usual automatic Roleplay summary schedule for that chat. Turning it off restores the normal settings. Existing lorebooks and downloadable agents keep their own scope rules.

## Related guides

- [Memory Recall and Chat Summaries](memory.md)
- [Decision Models](../connections/decision-models.md)
- [Preset Editor and Prompt Manager](../prompts/presets.md)
- [Roleplay Mode: Getting Started](../roleplay/getting-started.md)
- [Game Mode: Getting Started](../game/getting-started.md)
- [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md)
