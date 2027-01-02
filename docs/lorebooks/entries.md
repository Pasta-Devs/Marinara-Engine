# Lorebook Entries: Keys, Position, and Timing

An entry is one fact in a lorebook, plus the rules that decide when Marinara adds it to the prompt. This guide covers adding entries, choosing keys and entry types, deciding where an entry goes in the prompt, and timing.

Before you start: create a lorebook and open it. See [Lorebooks Overview](overview.md).

## The entry list

Open a lorebook from **Library → Lorebooks**. The lorebook opens as a page: the entries are listed on the left under **Entries**, and the entry you pick opens on the right (on a phone, or a tablet held upright, as its own page). There are no tabs.

Above the list:

- **Search entries…** filters by name, keys or content.
- **Prompt order** opens the sort menu: **Prompt order**, **Entries**, **Name A→Z**, **Name Z→A**, **Tokens ↓**, **Keys ↓**, **Fired ↓**, **Newest** and **Oldest**. The ↓ options sort from highest to lowest.
- **New folder** (the folder icon) makes a folder (see [Entry folders](#entry-folders)).
- **Select** (the check icon) turns on multi-select, so you can copy, move or delete several entries.
- **New entry** adds a blank entry and opens it. If you open another entry or leave the lorebook without typing anything in it, the blank entry is removed again.

The top of the page shows the entry count and the estimated token total of all entry content.

## Adding and editing an entry

1. Click **New entry**. A new entry named **New entry** opens in the entry editor.
2. Type a name in **Name**. Every entry needs one. The name is for you and for search, not for the AI.
3. Type a key in **Primary keys**, right under **Name**, and press <kbd>Enter</kbd>. Then write the text for the AI in **Content**, under the keys. See [Content and keys](#content-and-keys).
4. Click **Save** at the top. Until you do, the top reads **Unsaved changes**. If you leave with unsaved changes, Marinara asks first: **Save**, **Don't save** or **Keep editing**.

To copy an entry, click **Duplicate entry** at the bottom of the entry editor. To remove it, click **Delete** there and confirm.

In the classic layout, entries are rows in the **Entries** tab. Click **Add entry**, type a name in the row, then click the row to open its fields. Those edits save by themselves: the row shows **Autosaving…**, then **Saving…**, then **Saved automatically**. If a save fails, your text stays and Marinara retries on your next edit.

### Content and keys

| Field | What it is |
| --- | --- |
| **Primary keys** | Words that trigger the entry. Type a key and press <kbd>Enter</kbd> to add it. Any one match activates a **Normal** entry. |
| **Content** | The text sent to the AI. Write a plain fact. It can use [macros](../prompts/macros.md), and a token estimate shows below the box. |
| **Secondary keys** | Extra keys, used only by **Selective** entries. |
| **Description** | A short summary that only the **Knowledge Router** agent reads. It is never sent to the main model. See [Knowledge sources](../agents/knowledge-sources.md). |

A list of more than 10 keys shows the first 10. Click **Show N more** to see the rest and **Collapse** to hide them. Hidden keys still match.

For example, an entry named `Silverhaven` with the keys `Silverhaven` and `the capital` and the content `Silverhaven is the mountain capital. Its people mine blue crystal and distrust outsiders.` reaches the AI whenever either key appears in the recent chat.

### Write the content with the wand

The wand button above **Content** writes the text for you. Give the entry a name first, and add any notes the AI should use, such as a few words in **Content** or **Description**. Marinara asks for 50–200 words, or about as many as **Content** has now if that is more. If the entry has no primary keys and is not **Constant** (see [Choose an entry type](#choose-an-entry-type)), the wand suggests keys too.

The AI also reads the lorebook's name and description and its other entries. Entries that your draft's text would activate and **Constant** entries are sent with their content, as far as they fit and their own filters allow it. The rest are sent by name only, and entries that are switched off are not sent.

The result saves by itself, like your own typing. If you edit **Content** while the wand works, your text stays. The wand uses the same model as the card's wand. See [Write a card field with the wand](../characters/creating-and-editing-characters.md#write-a-card-field-with-the-wand).

### Matching rules

By default a key matches when it appears anywhere in the recent chat, ignoring upper and lower case. Three switches below the keys in the entry panel change that. All three are off by default. On a phone, or a tablet held upright, they are folded away: tap **Match options** under **Matching** to see them.

- **Regex keys**: treats each key as a regular expression, a text-matching pattern.
- **Whole words**: the key must be a full word. `Ash` matches "Ash" but not "cash".
- **Case sensitive**: capitalization must match. `IT` matches "IT" but not "it".

In the classic layout, **Whole words** and **Case sensitive** are in the expanded entry, and regex is an icon on the row (tooltip **Enable regex key matching**) that turns orange when it is on.

Use **Regex keys** only if you know regular expressions. Each pattern runs with a short time limit, and a pattern that runs too long does not match, so keep patterns simple. For example, `\bVlad(?:'s)?\b` matches "Vlad" and "Vlad's".

## Choose an entry type

Open the entry and pick **Normal**, **Constant** or **Selective** under **Entry type**, next to **Name**. In the entry list, the dot before each name shows its type. In the classic layout, click that dot on the row to open the type menu.

- **Normal** (green dot, the default): activates when a primary key matches. Use it for most entries: people, places, items. Give each three to eight specific keys.
- **Constant** (yellow dot): activates whenever the lorebook is active and needs no key. Use it for the few facts that must always be present, such as the year or the tone. Timing, probability and filters still apply.
- **Selective** (red dot): activates when a primary key matches and the secondary-key logic passes. Use it when a common key would fire in the wrong scene.

Each **Constant** entry costs tokens on every message, so keep them few.

For a **Selective** entry, add **Secondary keys** and pick the **Secondary logic** below the keys (on a phone, under **Match options**; in the classic layout, a **Logic** button).

| Logic | The entry fires when |
| --- | --- |
| **AND any** | At least one secondary key also appears. |
| **AND all** | Every secondary key also appears. |
| **NOT any** | No secondary key appears. |
| **NOT all** | Not all of the secondary keys appear together. |

For example, primary key `king` with secondary key `Silverhaven` and **AND any** fires only when the chat mentions both.

If it did not work: a **Normal** entry with no keys has nothing to match. Add keys, or make it **Constant**. A keyless entry can still be found by meaning, but only when [semantic search](semantic-search.md) is fully set up.

## Position, Depth, and Order

These controls decide where an activated entry goes in the prompt. They are near the top of the entry panel, in its side column when the window is wide enough (on a phone, or a tablet held upright, under **Placement**). In the entry list, each row shows where its entry lands, such as **Before**, **After** or **Depth 4**, followed by its **Order**. Sorted by **Prompt order**, a list that mixes spots puts a heading over each one, such as **Before character definitions** or **In the chat, deepest first**. In the classic layout, the controls are on the compact row (on a narrow screen, behind **Entry quick controls**), labelled **↑Char**, **↓Char** and **@Depth**.

| Control | What it does |
| --- | --- |
| **Position** | Where the entry goes. The default is **Before character definitions**. |
| **Before character definitions** | Before the character card in the prompt. Row label **Before**. |
| **After character definitions** | After the character card. Row label **After**. |
| **@ Depth** | Inside the chat history. Row label **Depth** and the depth, such as **Depth 4**. |
| **Outlet** | Nowhere automatically (see below). |
| **Depth** | Shown only for **@ Depth**. How many messages back from the latest the entry sits. Default 4. |
| **Order** | The sequence when several entries activate. A lower number comes first and is kept when the budget is too small for all entries. Default 100. |

**Before character definitions** and **After character definitions** go where the preset puts its lorebook markers. A **Lorebook marker (all)** adds the positions that no earlier marker has added. If it is the only marker, it adds both together. The built-in **Marinara's Universal Preset** has one before the chat history. See [Sections and markers](../prompts/presets.md#sections-and-markers).

**Role** sits under **Position**. It labels the injected text **System**, **User** or **Assistant**, matters only for **@ Depth**, and defaults to **System**.

Leave these at their defaults unless an entry needs more. Use **@ Depth** sparingly. The text is inserted between recent messages and interrupts the conversation, so use it only for a rule the model keeps forgetting or a fact that has just changed. For example, "The tavern is now on fire." at **@ Depth** 1.

### Where new entries go

To place every new entry the same way, open the lorebook, click **Book settings** (the **Overview** tab in the classic layout) and set **Position** under **New entries**. **Outlet** also asks for an **Outlet name**, and **@ Depth** for a **Depth**. **Add entry**, agents that write to the lorebook and Professor Mari follow it unless they name a position themselves. Entries you already have, imported lorebooks and copies keep their own position. So do the entries Game mode writes after a session, which always go before the character definitions. **Order** is separate: an agent's **New entry order** still sets it.

### Outlet

An **Outlet** entry appears only where you place a macro.

1. Set **Position** to **Outlet**. An **Outlet name** field appears.
2. Type an exact, case-sensitive name such as `character_rules`.
3. Put `{{outlet::character_rules}}` in a prompt section of your [preset](../prompts/presets.md), or in the prompt of a [Conversation chat](../prompts/presets.md#conversation-and-game-chats).

Entries that share a name are joined in **Order**, separated by new lines. Outlet macros work in prompt sections in Conversation, Roleplay and Game chats, and in the Conversation prompt. In a Conversation chat, an Outlet entry whose name the prompt never uses is added to the lore block with the other entries, so it is still sent to the model. Only entries that activated for this reply appear. They still follow keys, probability, filters, timing, **Entry limit** and **Token budget**. With no active entries the macro adds nothing. An Outlet entry cannot call another Outlet macro. See [macros](../prompts/macros.md) for the macro.

## Probability and timing

**Probability** is the chance an entry fires when its keys match. The default is 100%. Set 25% for a one-in-four chance each time. When an entry matched on the last reply but lost its roll, **Active context** in **Chat settings** lists it under "lost their chance roll on the last reply", with its chance and the keys that matched. The **Keyword test** and the scanner don't roll, so they show it as firing.

The **Timing** fields control behavior over several messages. All four start unset, which means off.

| Field | What it does | Example |
| --- | --- | --- |
| **Sticky** | After the entry triggers, it stays active for this many more messages, even without a key match. | A revealed secret at 3 stays in for three messages. |
| **Cooldown** | After it triggers, it waits this many messages before it can fire again. | An omen at 5 fires at most once every five messages. |
| **Delay** | It cannot fire until this many messages into the chat. | A twist at 20 stays hidden at first. |
| **Ephemeral** | It turns itself off after this many activations. 0 means no limit. | An intro note at 1 fires once. |

**Sticky**, **Cooldown** and **Delay** count messages. **Ephemeral** counts activations. Regenerating a reply (a new swipe) counts toward none of them. Regenerating the latest reply starts its new swipe from the timing before that reply, as long as that reply recorded its timing, and the chat keeps the timing of the swipe you are looking at. Any other reroll keeps the chat's current timing: an earlier reply, or a reply that recorded none (one saved before this was recorded, or a reply after the first in a turn that saved several, such as a group chat's later responders). Deleting a reply undoes its timing changes.

## Decision activation

The **Decision** field lets your decision model, a small model that answers yes-or-no questions, decide whether an entry applies. Write a statement about the recent chat, such as `In the latest message, a dragon is physically present`, and pick a mode.

| Mode | Effect |
| --- | --- |
| **Off** | The entry activates as usual. This is the default. |
| **Require** | The entry activates as usual, and only when the statement is also true. It filters out passing mentions. |
| **Trigger** | The statement is another way to activate the entry, even with no key present. It can activate the entry for paraphrases and for situations that keys miss. |

You can use macros such as `{{user}}` and `{{char}}` in the statement.

Before you start: click **Decision** on the **Jobs** tab of the **Connections** panel and pick a model. With no decision model, or no answer, the statement counts as no. The editor warns you when none is set.

- A **Require** entry then does not newly activate, although an entry that is still **Sticky** stays active.
- A **Trigger** statement then does not activate the entry, but its keys still can.

Give important entries keys or another normal way to activate, and use **Require** only to filter optional lore.

**Require** checks only an entry that already qualifies through keys, semantic match, **Constant** or a map location, and then only if the statement is also true. On a **Constant** entry, it limits the entry to certain situations, for example combat rules with `A fight is happening in the latest message`. It does not check entries that have not already qualified.

Decision statements add model requests and share the **Decision statements per turn** limit. For wording tips, limits, cost and answer reuse, see [Writing statements](../prompts/conditional-prompts.md#writing-statements), [Limits and cost](../prompts/conditional-prompts.md#limits-and-cost) and [Answer reuse](../prompts/conditional-prompts.md#answer-reuse). For the model setup, see [Decision Models](../connections/decision-models.md).

More details:

- The statement is not asked again while an entry is **Sticky**, and it is not asked while an entry is on cooldown.
- The active-lorebook list shows **decision** for an entry that a **Trigger** statement activated.
- **Peek prompt** never asks. It shows the answers the turn already has.
- Decision activation applies to chat turns only. During game setup, and when agents scan lorebooks on their own, every decision statement counts as no.
- A `{{#if decision:"..."}}` inside the entry's content is different. It controls which parts of the text are included in an entry that has already activated.

### Let the decision model see pictures

With a built-in decision model that reads pictures (Liquid d1, Valen or Winnow), the statement can be about the chat's pictures, such as `The newest picture shows a dragon`. Under the **Decision** field, **Show the decision model** has two lists:

- **Pictures**: **No pictures** (the default), or the newest 1 to 3 pictures in the chat. Each picture makes the statement slower.
- **Ask only when a picture is in**: **Any message (ask every time)**, or the newest 1 to 20 messages. Without a picture there, the statement reads as no and is not asked.

Without a model that reads pictures, these are greyed out, with an ⓘ that says why, and the statement gets the text alone. When several entries share one statement, it is asked once with the most pictures any of them wants. See [What a decision model can answer](../connections/decision-models.md#pictures-and-clips).

## Groups, filters and other options

The entry panel holds more fields. **Group**, **Weight** and **Tag** are under **Group & tag**. The switches are under **Behavior**.

| Field | What it does |
| --- | --- |
| **Group** | Entries in the same group are mutually exclusive. Only one activates per reply. Use it for alternatives, such as three "weather today" entries. Pair it with a low **Probability** to keep rumors occasional. By default the winner is drawn again on every reply; to keep the same winner in a chat while the same entries match, turn on **Stable lorebook picks** in **Settings → Advanced → Lorebooks** (see [Stable lorebook picks](../settings/features.md#stable-lorebook-picks)). |
| **Weight** | How often this entry wins its group compared with the others. Empty means 100. An entry with weight 200 wins about twice as often as one with 100. |
| **Tag** | A free-text label for your own sorting. It does not affect activation. |
| **Locked** | Stops the **Lorebook Keeper** agent from changing this entry. See [Downloadable Agents Reference](../agents/built-in-agents.md). |
| **Prevent recursion** | This entry's content can't trigger other entries. On for a new entry. |
| **Exclude recursion** | Other entries' content can't activate this entry; only the chat can. Off by default. |
| **Delay until recursion** | This entry activates only from other entries' content, never from the chat alone. Off by default. |
| **No vector** | Leaves the entry out of semantic search. See [Semantic Search for Lorebooks](semantic-search.md). |

The three recursion switches matter only when the lorebook's **Recursive** setting is on. See [Recursive scanning](token-budgets.md#recursive-scanning). In the classic layout there is one **Recursion** switch instead, off by default, which is the opposite of **Prevent recursion**.

The **Context filters & matching sources** section limits an entry to certain characters, character tags or generation types. It also lets you scan extra card fields, such as the character description, for the entry's keys. In a group chat in **Individual** mode, each reply counts only the character who writes it, so a character filter keeps the entry out of other characters' replies. In a **Merged (narrator)** reply, every character in the chat counts, so the entry stays in if any filtered character is in the chat. Use this filter for secrets that only one character knows.

## Choose settings for a fact

Ask when the AI should see the fact, then use this table.

| The fact | Setup |
| --- | --- |
| Always true | **Constant**. Keep these few. |
| Matters only when named | **Normal** with specific keys, such as `Castle Dracul`, `the castle`, `the fortress`. |
| Its key is a common word, such as `king` or `home` | **Whole words**, or **Selective** with secondary keys. |
| Important but rarely named | **Normal** with [semantic search](semantic-search.md), or broader keys. |
| Several versions that must not appear together | The same **Group**. |
| A rule the model forgets in the middle of a scene | **@ Depth** near 1 to 4. |

Habits that keep a lorebook small:

- Use specific keys. A key like `he` or `the city` matches almost every message and wastes budget.
- Fill in **Description** on any entry you expect the **Knowledge Router** to route. It reads the description, not the content.
- Build big settings as a tree. Add a hub entry for a group, such as one for The Empire that lists its members, next to an entry for each member.
- Keep **Prevent recursion** on for hubs. Otherwise naming the group pulls every member's full entry into the prompt at once.

For example, take the rule for how a villain can be killed, which the AI tends to forget. Make it **Selective** with **AND any**, **Whole words** on and **Order** 10. Use the primary keys `weakness`, `kill`, `destroy`, `stake` and the secondary keys `Vlad`, `the count`. The secondary keys keep it silent when the party kills a wolf. **Whole words** stops `stake` from matching "mistake". The low **Order** number keeps it from being dropped when many entries activate.

How a lorebook is set up (global, linked or embedded) decides which chats use it. See [Lorebooks Overview](overview.md) and [Linking Lorebooks to Characters and Personas](linking-to-characters.md) for details.

## Macros in entry content

**Content** is expanded like any other prompt text before it is sent. Useful macros:

- `{{char}}` and `{{user}}` give the names, so a shared entry reads well in any chat.
- `{{roll:1d6}}` rolls a die. `{{setvar::mood::angry}}` stores a value for this chat, and `{{getvar::mood}}` reads it back.
- `{{random::a::b::c}}` picks one option. Add weights, as in `{{random::common@3::rare@1}}`. Combine it with a low **Probability** to put a whole random encounter table in one entry.
- `{{include::Entry name}}` inserts the text of another entry from the same lorebook, even a turned-off one. See [Lorebook include macro](../prompts/macros.md#lorebook-include-macro).
- `{{// note}}` is a comment. It is removed before the AI sees it and before recursion scans, so it can never trigger anything.

For the full list, see [Prompt Macros](../prompts/macros.md).

With **Recursive** on in **Book settings**, Marinara re-scans the expanded content of activated entries that have **Prevent recursion** off. Text that a macro produces can trigger more entries.

## Edit many entries at once

1. On the **Entries** tab, click **Select**. A note says you are in batch editing mode.
2. Tick the entries you want, or click **Select all** to pick every entry that matches the current search. <kbd>Shift</kbd>+click an entry to select a range.
3. Make a change. A change you make to one selected entry applies to all the selected ones. Entry names, descriptions, keys and content stay unique to each entry.
4. Or use the **Bulk edit N entries** panel:
   - **Status**: **Enable**, **Disable**, **Constant on** or **Constant off**.
   - **Folder**: pick a folder, or **No folder (top level)**, then click **Move**.
   - **Keys**: pick **Primary keys** or **Secondary keys**, type keys separated by commas, then click **Add** or **Remove**.
   - **Order, depth**: **Set order** and **Set depth**.
   - **Probability**: a new value, or blank for always.
5. To copy or move the selected entries to another lorebook, click **Copy** or **Move** and pick the **Destination lorebook**. **Delete** removes them after you confirm.
6. Click **Done** to leave batch editing.

## Add reference images to an entry

An entry can carry up to four **Reference images**, such as a map or a portrait. When the entry activates, Marinara may send them with the prompt, if the model accepts images and the request has room. Leaving the pictures out never drops the entry text.

1. Open the entry's panel.
2. Under **Reference images**, click **Add image** and pick a PNG, JPEG or WebP file of up to 5 MB.

If the model does not accept images, or the request already has too many, Marinara skips the pictures and shows a notice. The entry text and captions are still sent.

## Check a lorebook for problems

The **Check lorebook** panel at the top of the **Entries** tab lists entries that may not work as you expect, such as:

- an entry with no keys that is not **Constant**, or with empty content
- a key that is very short or a common word, so it may fire too often
- a key that another entry also uses, or content that another entry repeats
- an invalid or very slow **Regex** key, which is matched as plain text
- an entry above the token limit, or one that is turned off

Filter the list by **Errors**, **Warnings** or **Notes**, and click **Go to entry** to open an entry. When there are no problems, the panel says so.

## The Keyword test tool

The **Keyword test** panel checks your keys without a chat. On a computer, click **Keyword test** under **Lorebook** at the top of the left column; the panel opens on the right. On a phone, or a tablet held upright, open **⋯** at the top of the lorebook and choose **Keyword test**; it opens as its own page. In the classic layout, it is at the top of the **Entries** tab.

1. Expand **Keyword test**.
2. Paste a sample paragraph or a few messages into the box.
3. To test the way a real reply would, pick **Pasted text** or **Current chat** and click **Run scanner**. It lists the entries that would fire and why, and the ones that matched but were held back.

Entries that would match get a green accent and a **Would activate** chip. **Constant** entries get an **Always active** chip. A count line shows how many enabled entries would activate. The **Include other lorebooks** switch also checks enabled entries in your other lorebooks.

The test ignores timing, chance, character and persona filters, and matching by meaning, so a live chat can still differ.

## Entry folders

Folders group entries inside one lorebook. They are separate from the library folders in the **Lorebooks** panel.

- Click **New folder** (the folder icon) above the entry list, then rename the folder in place.
- Drag an entry onto a folder, or use the entry's **Folder** picker (works by tap).
- Drag a folder onto another to nest it, or onto the top strip to un-nest it.
- Each folder has an enabled switch (tooltip "Folder enabled"). When it is off, every entry inside stops activating.
- **Clone folder** copies the folder with all its entries and sub-folders.
- **Delete folder** removes only the folder. Its contents move to the top level.

Folders show as groups only when the list is sorted by **Prompt order** (the default) with no search. Otherwise you see a flat list and the note **Folder view paused (clear search and sort by Prompt order)**.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| An entry never fires. | Give it keys or make it **Constant**. Check that the lorebook is enabled and active in the chat. |
| A key worked, then stopped. | Marinara scans only the last few messages (**Scan depth**, default 2). Raise **Scan depth**, add **Sticky**, or make the entry **Constant**. |
| An entry fires in the wrong scenes. | Use **Whole words**, **Selective** secondary keys, or a character filter. |
| Important lore gets dropped. | Give it a lower **Order** or raise the **Token budget**. **Active context** in **Chat settings** shows what was skipped and why. See [Lorebook Token Budgets and Recursion](token-budgets.md). |
| The AI ignores an entry. | Check **Active context** to confirm it activated. A fact placed far from the latest message has less influence than one placed close to it with **@ Depth**. |

## Related guides

- [Lorebooks Overview](overview.md)
- [Decision Models](../connections/decision-models.md)
- [Lorebook Token Budgets and Recursion](token-budgets.md)
- [Semantic Search for Lorebooks](semantic-search.md)
- [Knowledge Sources: Retrieval and Router Agents](../agents/knowledge-sources.md)
