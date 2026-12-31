# Creating Custom Agents

A custom agent is a helper you write yourself: your own instructions, when it runs, and what it may change. Build one when no [downloadable agent](built-in-agents.md) does what you want. If an installed agent is close, hover its card on the **Agents** page and click **Copy agent** to get an editable copy.

Before you start: read [Agents: AI Helpers for Your Chats](agents-overview.md). Building an agent does not run it. You add it to a chat afterward. Custom agents work in every chat mode.

## Creating a custom agent

1. Open **Library → Agents**.
2. Click **New agent** at the top right. The full-page agent editor opens.
3. Type a name in the title field, for example `Weather Reporter`.
4. Fill in **Description** and **Author**.
5. Choose a **Pipeline phase** (see [Pipeline phase](#pipeline-phase)).
6. Turn on the powers it needs under **Custom agent abilities**.
7. Pick a **Result type** that matches what the agent produces. If you are unsure, pick **Context injection**. It needs no ability and no strict output format.
8. Write its instructions under **Prompt template**.
9. Click **Save** at the top of the editor, or press <kbd>Ctrl</kbd>+<kbd>S</kbd>.

The agent now appears under **Your agents** on the **Agents** page. To use it, open a chat, go to **Chat settings**, turn on **Enable agents** and add the agent from **Custom agents**.

## Pipeline phase

**Pipeline phase** sets when the agent runs.

- **Pre-generation**: before the reply. It can add context or change the prompt.
- **Parallel**: at the same time as the reply. It cannot see the finished reply.
- **Post-processing**: after the reply. It can read the reply and, for some result types, edit it.

Some result types force a phase. **Text rewrite** switches to **Post-processing**. **Prompt patch** and **Character activity** switch to **Pre-generation**.

Post-processing agents also get a **Turn data access** section with two toggles, **Pre-generation injections** and **Parallel agent results**. Turn them on to let the agent read what other agents produced in the same turn.

## Custom agent abilities

Abilities are opt-in powers. Each stays blocked until you turn on its toggle.

- **Create lorebooks**: create a new agent-made lorebook when its lore output has no target.
- **Edit lorebooks**: write lorebook entries or return lorebook update results.
- **Edit chat messages**: replace the generated message text, or add continuation choices to it.
- **Edit trackers**: update game, character, persona or custom tracker state.
- **Change frontend styling**: apply a temporary visual style during generation.
- **Change chat backgrounds**: change and save the background for a chat.
- **Change character sprites**: change character and persona expressions shown in chat.
- **Control media playback**: control Spotify, YouTube or local music.
- **Control haptic devices**: send bounded commands to a connected haptic device.
- **Edit about me details**: change chat-specific about me text. Public card changes still need your approval.
- **Trigger image generation**: send an image prompt to the image generator.
- **Access vectors and embeddings**: use vector context. Vectors let Marinara search text by meaning.
- **Edit the main prompt**: edit the prompt sent to the main model.
- **Create character cards**: propose a new character card. It is saved only after you review and accept it.
- **Choose active chat characters**: choose which attached characters are enabled for the current Conversation or Roleplay reply.

If you turn on **Edit lorebooks**, a **Lorebook writer** section appears. Turn on **Allow lorebook entry writes** and pick one lorebook in **Target lorebook**. The agent can write only to that lorebook.

## Result type

**Result type** tells Marinara how to read the agent's answer. Most types expect JSON, a text format written with braces and quotation marks. A type stays greyed out until you turn on the ability it needs.

Types that need no ability:

- **Context injection**: adds text before generation, or records a note after it. The easiest start.

Types that need **Edit chat messages**:

- **Text rewrite**: replaces the message text after the reply.
- **Interactive choices**: adds continuation choices to the message.

Types that need **Edit trackers** (for the exact format, see [What a tracker agent may return](#what-a-tracker-agent-may-return)):

- **Character Tracker**: updates the present characters.
- **Persona Stats**: updates your persona's status bars and status line.
- **Custom Tracker**: updates your custom tracker fields, by their changes or as a whole new list.
- **Inventory Tracker**: updates currencies, equipped gear and carried items.
- **Game state**: updates world-state style game data.

Other types, each with its own ability:

- **Lorebook update** (Edit lorebooks or Create lorebooks): creates or updates lorebook entries.
- **Image prompt** (Trigger image generation): asks the image generator to draw a scene.
- **Prompt patch** (Edit the main prompt): adds, prepends or replaces prompt sections.
- **Frontend style** (Change frontend styling): applies a temporary styling effect.
- **Background change** (Change chat backgrounds): picks and saves an available background.
- **Sprite change** (Change character sprites): changes expressions shown in chat.
- **Spotify control**, **YouTube control**, **Local music control** (Control media playback): control playback.
- **Haptic command** (Control haptic devices): sends a bounded command to a haptic device.
- **About me update** (Edit about me details): updates chat-specific about me text and proposes public edits.
- **Character card creation** (Create character cards): proposes one editable character card for your approval.
- **Character activity** (Choose active chat characters): selects the character cards used for the current reply. It runs before the reply and must select at least one attached character.

### What a tracker agent may return

An agent that edits a tracker can return only what changed, or a whole new list. Returning changes is shorter, and the agent cannot delete a field by leaving it out. The examples are for **Custom Tracker**. They start from three fields: `Coins` is 12, `Torches` is 3 and `Reputation` is neutral.

To return changes, put changed and new fields under `updates` and the names to delete under `removed`. You can use one without the other. This reply changes `Coins`, adds `Rations`, deletes `Torches` and leaves `Reputation` as it is:

```json
{
  "fields": {
    "updates": [
      { "name": "Coins", "value": "10" },
      { "name": "Rations", "value": "4" }
    ],
    "removed": ["Torches"]
  }
}
```

The short form leaves out `fields` and does the same:

```json
{
  "updates": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ],
  "removed": ["Torches"]
}
```

To replace all fields, return a list. After this reply, only `Coins` and `Rations` are left. An empty list deletes every field:

```json
{
  "fields": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ]
}
```

When nothing changed, the agent can return `{}`.

- **Names**: Marinara finds a field by its name. Capital letters and extra spaces do not matter. A field without a name is ignored. A whole list saves each name the way the agent wrote it, except on a field with a lock, so ask for the exact names.
- **Values**: write text in quotation marks. A number works with or without them: Marinara saves `10` as the text `"10"`.
- **Locks**: a [locked](../roleplay/hud-and-trackers.md#lock-mode) value stays as it is. Neither `removed` nor a list without the field deletes it. This is the same for every tracker result type.
- **Phase**: choose **Parallel** or **Post-processing**. Marinara does not save the tracker result of a **Pre-generation** agent, and the editor shows a note when you combine the two.
- **Where it shows**: in Roleplay, what the agent saves shows in the [HUD](../roleplay/hud-and-trackers.md#the-hud-widgets) and goes into the main prompt. You do not need the matching downloadable tracker for that. You can edit and lock the values there. For **Persona Stats**, the agent's own **Persona fields** switches decide what shows while the downloadable **Persona Stats** is off.

The other types work the same way, with these differences:

- **Character Tracker**: the key is `presentCharacters`. Marinara finds a character by `characterId`, or by `name` when the agent gives no ID. Details left out of `updates` stay. A whole list removes the characters it leaves out. For the others, it keeps only the details it names, plus custom fields and stats. An empty list changes nothing.
- **Persona Stats**: the keys are `stats` for the status bars and `status` for the status line. The agent can only change the value of bars your persona has. A list works like `updates`, so bars left out stay. New bars and `removed` are ignored. A value above the bar's maximum is lowered to it, and a value below its minimum (0, unless the persona's card sets another one) is raised to it. `pools`, `outfit` and `customFields` work when their switches are on under **Persona fields**.
- **Inventory Tracker**: the keys are `currencies`, `equipped` and `inventory`. Each takes changes or a whole list, and a key left out keeps its items. An item added to `equipped` leaves `inventory`. The short form works only for items that are already tracked. One item without a name, or with a `qty` below 1, makes Marinara refuse the whole reply.
- **Game state**: the keys are `date`, `time`, `location`, `weather`, `temperature` and `worldCustomFields`. A key that is left out or `null` stays as it is. In `worldCustomFields`, a list keeps the fields it leaves out, so only `removed` deletes one. The short form does nothing here.

### Let a tracker agent read the current values

A new custom agent does not see the trackers. Under **Context sources**, set **Tracker data** to **All**, or to **Pick** and choose sections such as **Custom fields**. The agent then gets the values from before the reply as JSON inside `<current_game_state>`. With **Custom fields** picked, it looks like this:

```json
{
  "playerStats": {
    "customTrackerFields": [
      { "name": "Coins", "value": "12" },
      { "name": "Torches", "value": "3" }
    ]
  },
  "fieldLocks": { "player.custom.name:Torches.value": true }
}
```

`fieldLocks` lists the locked values. You can use these names in your **Prompt template**, for example "Update the fields in `customTrackerFields` that changed. Use their exact names."

### Controls for image agents in a chat

An agent with the **Trigger image generation** ability gets two extra controls in **Chat settings → Agents → Custom agents**.

- **Image model**: overrides the image connection for this agent in this chat only. Leave it on **Agent default** to keep the agent's own setting. The chat's **Image style** also applies to custom-agent images.
- **Camera button**: makes an image now, without waiting for activation keywords. If the agent's template declines to write a prompt, you get an error toast instead of an image.

## Activation keywords

By default an agent runs on its normal cadence (how often it runs). **Activation keywords** skip the agent unless the scene is relevant, which saves tokens.

1. In **Activation keywords**, type keywords or phrases separated by commas, such as `tavern, secret door`. One per line works too.
2. Set **Scan depth** to the number of recent messages to search. The default is 5 and the maximum is 200.

The agent then runs only when a keyword appears in those messages. Leave the box empty to turn the filter off. Cadence and any activation question still apply.

Downloadable agents have the same section. See [Activation keywords and questions](built-in-agents.md#activation-keywords-and-questions).

## Attach tools

An agent can call tools: functions the AI runs to fetch or change something, then reads back. This is also called function calling.

1. In the agent editor, open **Tools / Function calling** and switch on each tool you want. The list has built-in tools and your own. To build one, see [Custom Tools](../extending/custom-tools.md).
2. In **Chat settings**, open **Function calling** and turn on **Let the model use tools**. Without it, agent tools stay off.

Imported agents never get tool access. Review an imported agent, then select its tools yourself.

An agent gets at most 16 rounds of tool calls per run (fewer if the server's `MAX_TOOL_ROUNDS` is lower), then answers with what it has. A model that calls one tool at a time spends a round per call, so an agent that saves many entries should make several calls in one response. A lorebook backfill run gets up to 64 rounds.

## Named prompt options

An agent can have several prompt variants, so each chat can pick one without editing the agent.

1. Under **Prompt template**, find **Named prompt options**.
2. Click **Add option**.
3. Give it a name and a short description, then write its full prompt.

When someone adds the agent to a chat, a **Prompt mode** dropdown lists your options. If you add no options, only the default prompt is available.

## Other settings

- **Model override**: use a different model for this agent, for example a cheaper one. Leave it empty to use the model with the **Agents** job, or the chat's model if there is none. The agent sends the generation parameters saved on that connection. See [Parameters for agents](../prompts/generation-parameters.md#parameters-for-agents).
- **Agent budget**: **Chat history** is how many recent messages the agent reads (default 5). It reads each message in full. If they don't all fit the model's context, the oldest are left out first. **Max output tokens** is the number of tokens reserved for the agent's answer (default 4096, from 128 to 32768).
- **Add as prompt section**: makes the agent's latest output available as a section you can place in a prompt preset.
- **Context sources**: what the agent reads besides its instructions. **Characters** and **Persona** each have three choices: **Off**, **Full card** or **Public summary**. **Public summary** sends only the name and the card's **Public summary** field. If that field is empty, only the name is sent. To write one, see [Card tab](../characters/creating-and-editing-characters.md#card). When several agents share one request, each source uses the widest choice among them: **Full card**, then **Public summary**, then **Off**.
- **Previous output** (under **Context sources**): the agent reads its own last successful output. With **JSON context output**, return `{"text":"main prompt content","agent-context":"private continuation context"}`. Only `text` goes into the main prompt. **Hide output as spoilers** keeps saved outputs collapsed. Regenerations leave out the replaced turn, and deleted messages or inactive swipes cannot supply context.

Macros such as `{{user}}` and `{{char}}` work in the **Prompt template**. See [Macros](../prompts/macros.md).

## Worked example

This agent rewrites every reply into British English.

1. Name it `British English Editor`.
2. Under **Custom agent abilities**, turn on **Edit chat messages**.
3. Under **Result type**, pick **Text rewrite**. The phase switches to **Post-processing**.
4. Paste this into **Prompt template**:

   ```text
   You are a copy editor. Rewrite the latest reply into British English.
   Change spelling and vocabulary only. Do not change the meaning, tone, or events.
   Return JSON with an "editedText" field holding the full rewritten reply,
   and a "changes" array of short notes describing what you changed.
   ```

5. Click **Save**.
6. Open a Roleplay chat, turn on **Enable agents** in **Chat settings** and add the agent from **Custom agents**.

After each reply the agent returns JSON like this:

```json
{"editedText":"The colour of the harbour caught her eye.","changes":[{"description":"color to colour, harbor to harbour"}]}
```

Marinara replaces the reply with `editedText`. The `changes` notes show as a short summary.

## Import and export agents

To export one agent, choose **Export** in the **⋯** menu at the top of its editor, or choose **Export** in its **⋯** menu under **Your agents** on **Library → Agents**. The file holds the agent's prompt and settings, never custom-tool definitions. To export several at once, click **Select** (the check icon next to the **Agents** title), pick agents under **Your agents**, and click **Export** in the bar at the bottom. The same **⋯** menu also has **Duplicate** and **Delete**.

External imports are locked by default.

1. Open **Settings → Advanced → Security** and turn on **Allow custom agent imports**. No `.env` change is needed.
2. Open **Library → Agents**, click **Import / Export**, then **Import**, (the download icon next to **Starter kits**), choose **Choose files** or **Choose folder**, and pick the agent files.
3. Review the permission list Marinara shows. Approve only what the agent needs. Unchecked capabilities stay blocked.

This lock affects only agents from files, folders or custom repositories. Agents you create and official agents from **Library → Agents** work normally. Each imported file gets a new custom identity, so it cannot replace an official agent.

For safety, Marinara ignores bundled functions, clears tool selections, cleans temporary CSS and checks approved capabilities before an imported agent can change messages, trackers, lorebooks, backgrounds, sprites, media, haptics, about me data, prompts or images. Import trusted functions separately, review them, and attach them to the agent yourself. Turning **Allow custom agent imports** off stops imported agents from running.

## Activation questions

An activation question asks whether the recent scene needs your agent. It catches paraphrases that keywords miss. It needs a **Decision model**, a small model that answers yes-or-no questions. Pick one for the **Decision** job on the **Jobs** page (**Jobs ›** on the Connections page). See [Decision Models](../connections/decision-models.md). With **Decision model** set to **None**, the default, the question fields stay disabled, and an agent with a question runs as if it had none.

1. Open the custom agent.
2. Type a **Question** of up to 500 characters. The macros `{{user}}` and `{{char}}` work in it.
3. Set **Run when probability is at least** to the threshold for this agent. The agent runs when the chance of "yes" reaches the threshold, so higher values skip more runs. The editor shows a recommended value for your model: 0.5 for local chat models and decision connections, 0.3 or 0.5 for most built-in decision models, or 0.1 for the built-in Open-Jev models. Check it against your own chats after you switch models. See [Thresholds](../connections/decision-models.md#thresholds).
4. Optional: under **Show the decision model**, pick **Pictures** (the newest 1 to 3) or **Clips** for the question to look at, and **Ask only when a picture or clip is in** the newest few messages. This needs a built-in decision model that reads them (Liquid d1, Valen or Winnow, and Valen's full release for clips); otherwise it is greyed out. With a window set, the agent is skipped on turns without a picture or clip there. Each picture or clip makes the question slower. See [Pictures and clips](../connections/decision-models.md#pictures-and-clips).
5. Optional: set **Bypass the question after this many messages without a successful run**. After that many messages, the question is skipped, so a model that keeps answering "no" cannot stop the agent from ever running. Keywords and cadence still apply.

Write the question as a statement about the latest message, such as `The latest message moves the scene to a new place.` A small model answered this more reliably than `Did the scene change?` See [Writing statements](../prompts/conditional-prompts.md#writing-statements).

How it runs:

- Keywords and cadence are checked first, so a skipped agent costs no decision request. Questions with the same scan depth are batched per phase.
- **Scan depth** sets the messages used by both keywords and the question.
- Pre-generation and parallel agents use the chat before the reply. Post-processing agents also see the finished reply.
- A timeout, an unavailable model or an invalid answer lets the agent run normally. The time limit depends on the model type and on whether the model has to think first. See [Time limits](../connections/decision-models.md#time-limits).
- Imported agents with an activation question or decision statements show a notice linking to the Decision Models guide. Without a decision model, the agent runs whenever keywords and **Trigger cadence** allow, and decision statements in prompts are treated as "no".

Activation questions work the same way for downloadable agents, except the ones listed in [Activation keywords and questions](built-in-agents.md#activation-keywords-and-questions). The built-in Illustrator also has its own fixed checks for new places and weather, see [Decision model checks](../media/scene-backgrounds.md#check-every-reply-with-a-decision-model).

## Decision statements in the agent's prompt

An activation question decides whether the agent runs. A decision statement in the **Prompt template** controls which instructions a running agent receives. The syntax is in [Conditional Prompts](../prompts/conditional-prompts.md#asking-the-decision-model):

```text
{{#if decision:"In the latest message, the characters move to a different location"}}
Update the location field.
{{else}}
Leave the location as it is.
{{/if}}
```

Use them to send a smaller prompt on quiet turns. A tracker can update the location only when it changed. An image agent can describe a new picture only when the scene changed. A music agent can change tracks only when the mood shifted. To pick one of several instruction sets, use `{{#if decision_choice:"The kind of scene in the latest message" == "combat"}}`, then `{{else if decision_choice:"The kind of scene in the latest message" == "dialogue"}}`, and so on. See [Conditional Prompts](../prompts/conditional-prompts.md#asking-the-decision-model).

- Pre-generation and parallel agents read the chat before the reply and share answers with the main prompt. Post-processing agents read the finished reply, and their statements are asked again with it.
- Re-running an agent reuses successful answers still cached for the same turn, model and statements. See [Answer reuse](../prompts/conditional-prompts.md#answer-reuse).
- In an agent prompt, `{{char}}` is replaced with the names of all characters in the chat, so in a group `{{char}} is angry` becomes "Kaelen, Alyssa is angry". Name the character, or write "a character".
- With no answer, a statement is treated as "no". Make the `{{else}}` branch sensible, because many users have no decision model.

Agents installed from Marinara-Agents render prompts the same way.

## Related guides

- [Agents: AI Helpers for Your Chats](agents-overview.md)
- [Agent Repositories and External Extensions](agent-repositories.md)
- [Decision Models](../connections/decision-models.md)
- [Downloadable Agents Reference](built-in-agents.md)
- [Custom Tools](../extending/custom-tools.md)
- [Macros](../prompts/macros.md)
