# Downloadable Agents Reference

This guide lists the official first-party agents in **Library → Agents**, by the group they appear under in **Chat settings → Agents**. The Library page sorts the same agents into its own sections, such as **Chat games** and **Adventure tools**. Agents do not ship with a fresh install. Their sources and catalog are public in [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents). Each entry says what the agent does, when it runs, where it works and its main settings. To install and turn agents on, read the [Agents overview](agents-overview.md) first.

## How to read this reference

Install an agent from **Library → Agents**, then add it to each chat you want. Agents are set up per chat, not per character card. The [Agents overview](agents-overview.md) covers installing, updating, per-chat setup and cost.

Each entry shows the same quick facts.

- **Phase** or **Integration**: when a pipeline agent runs: **Pre-generation**, **Parallel** or **Post-processing** (see [When agents run](agents-overview.md#when-agents-run)). Feature packages such as World Maps, Calls and Conversation games plug into their chat screen instead. Apps open in their own **Home** tab.
- **Where it works**: the chat modes that accept the agent. Most agents work in Roleplay.
- **Key settings**: the settings you are most likely to change, in the agent's card in **Chat settings**.

A run interval makes an agent run once every few user and assistant messages instead of after every message. You can set it up to 100.

In Roleplay, Illustrator's run interval is set per chat, in its card in **Chat settings**. The value in its setup is the default for chats without their own. Illustrator also accepts **0**: it never runs automatically and stays available for Gallery actions.

### Activation keywords and questions

Most pipeline agents have the same **Activation keywords** section as [custom agents](custom-agents.md#activation-keywords). Fill it in to skip the agent on turns where it has nothing to do. For example, give Prose Guardian the same words as its **Banned words** list, and set **Scan depth** to 1: it then runs only when one of them appears in the new reply. Keywords match anywhere in a word, ignoring case, so `voss` also matches `Vossberg`; that only costs an extra run. An [activation question](custom-agents.md#activation-questions) can gate it on a yes-or-no question to your decision model instead.

Leave the section empty and the agent runs on every turn its schedule allows. A tracker that skips a turn keeps its last state until it runs again. Storyboard, Illustrator, Knowledge Retrieval and Knowledge Router have their own activation rules and don't show the section.

## Apps

Apps have their own tab in **Home**. You use them on their own instead of adding them to a chat. Each asks for a restart after you install it.

### Noodle

Adds the optional local Noodle public timeline in its own **Home** tab. It does not run in the chat-agent pipeline.

- **Integration**: Feature package with local routes, generation and media flows, and background schedulers.
- **Where it works**: Home, with optional context carried in from Conversation, Roleplay and Game chats.
- **Key settings**: install it from **Library → Agents** and restart when prompted. Inside Noodle you set invited accounts, text and image connections, timeline refreshes, random users and chat carryover.
- **Data**: uninstalling removes the tab and stops the schedulers after a restart. Your Noodle data stays for a later reinstall.
- **Full guide**: [Noodle: The In-App Social Timeline](noodle.md).

### Slurp

A private social app for your characters. Turn characters and personas into Creators, post public or locked photos, and watch a simulated audience follow, subscribe, buy, comment and message. By default it is tuned for adult content. Everything is simulated: prices are fictional and no real payments happen.

- **Integration**: App in its own **Slurp** tab in **Home**.
- **Where it works**: Home.
- **Key settings**: install it, restart when prompted, then open **Home → Slurp**. To let a chat's characters remember recent Slurp posts and messages, turn on **Include Slurp activity** in that chat's **Chat settings**, under **Connected chats**. Carryover must also be on for that chat mode in Slurp's settings. **Slurp settings → Autopurge** removes old Slurp media to save space. It is off by default.
- **Full guide**: [Slurp package guide](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/slurp2/README.md).

### Gacha Forge

A gacha game built from a world you describe. It has banners you can pull from, a cast that the model writes and illustrates, story chapters told by a visual-novel narrator, battles, gear and events. Your lorebooks can supply details about the world, but a hand-written scenario is enough.

- **Integration**: App in its own **Gacha Forge** tab in **Home**.
- **Where it works**: Home.
- **Key settings**: install it, restart when prompted, then open **Home → Gacha Forge**. Uninstalling removes the tab after a restart.
- **Full guide**: [Gacha Forge package guide](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/gacha-forge/README.md).

### Modern Life Sim

A life simulation. You live in a small town on a clock, with a job to keep, bills to pay, and energy and hunger to manage. The people around you come from your character cards, and a visual-novel narrator tells the important scenes.

> **Note:** Modern Life Sim is abandonware for now. It won't get updates until its maintainer is back or someone else picks it up.

- **Integration**: App in its own **Life Sim** tab in **Home**.
- **Where it works**: Home.
- **Availability**: everyone can install it, starting with the Engine release after **2.5.4** (Capability API 1.877, below 4.0.0). An older Engine doesn't offer it and keeps the version it has.
- **Key settings**: install it, restart when prompted, then open **Home → Life Sim**. It needs a text connection. An image connection is optional: without one, places show illustrated cards. Optional modules stay off until you switch them on for a life. The **Adult** module asks you to confirm that you are an adult.
- **On another device**: if Life Sim says that the device needs the admin secret, see [Admin access and privileged actions](../REMOTE_ACCESS.md#admin-access-and-privileged-actions).
- **Full guide**: [Modern Life Sim package guide](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/packages/modern-life-sim/README.md).

### Story Writer

A book you write together with the model. Set up the story, cast and lorebooks in a sidebar, leave author's instructions on a sticky note, and the model writes the next chapter when you ask. You can click anywhere in the text to change it, or write the first chapter yourself.

- **Integration**: App in its own **Story Writer** tab in **Home**.
- **Where it works**: Home.
- **Key settings**: install it, restart when prompted, then open **Home → Story Writer** and pick a text connection in its sidebar. Stories are saved on your Marinara server. You can start new ones, return to old ones and download them as Markdown or plain text.
- **Full guide**: [Story Writer package guide](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/packages/story-writer/README.md).

### Otome Hearth

A single-player otome game made from your characters. Love interests remember what you chose, send you messages, go on dates, and unlock side stories and outfits using Starlight you earn by playing, with no real-money payments or stamina timers.

- **Integration**: App in its own **Otome Hearth** tab in **Home**.
- **Where it works**: Home.
- **Availability**: requires Engine **2.5.1+** (below 4.0.0). Requests access to network connections, server routes, local storage, and a **Home** tab interface.
- **Key settings**: install it, restart when prompted, then open **Home → Otome Hearth**. Configure character bibles, **Lines & veils** content limits, and optional **Remind me** tracking inside the app.
- **Full guide**: [Otome Hearth package guide](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/otome-forge/README.md).

### Saucelings

A virtual pet in **Home → Saucelings** and on Home widgets. Choose one of your characters as caretaker to feed, play with and cuddle a pet on the character's own schedule. You look after the pet when the caretaker does not.

- **Integration**: App in its own **Saucelings** tab and Home widgets in **Home**.
- **Where it works**: Home.
- **Availability**: requires Engine **2.5.0+** (below 4.0.0). Requests access to chat prompt context, server routes, local storage, and **Home** tab and widget interfaces.
- **Key settings**: install it, restart when prompted, then open **Home → Saucelings** to manage the pet across **Nook**, **Journal**, **Album**, **Menagerie**, and **Settings**.
- **Full guide**: [Saucelings package guide](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/saucelings/README.md).

## Writer agents

Writer agents shape the story or the prose. They add guidance before the reply or clean up the reply after it.

### Prose Guardian

Rewrites the latest reply to remove banned words and repetition without changing the meaning. Use it to stop a model from repeating phrases or overusing a word.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: **Banned words** (default `ozone`), **Prefer in writing** and **Remove from writing** text boxes. **Hold message until rewrite** (on by default) hides the reply until the cleanup finishes. When it is off, the original reply shows first and is replaced with the cleaned-up version afterward.

### Continuity Checker

Fixes concrete logic errors in the latest reply, such as a character in two places at once or a broken timeline. When it finds problems, it corrects the reply and lists the fixes in **Agent activity**.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: **Hold message until rewrite** toggle.

### Card Evolution Auditor

Watches how a character changes during play and suggests edits to that character's card. It never edits automatically. Every suggestion opens the **Review character card updates** modal for you to approve or reject.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: it runs once every 8 user and assistant messages by default. See [Agent approvals and the Agent suite](approvals-and-agent-suite.md).
- **Run with summaries** (Roleplay, on the chat's Card Evolution Auditor card): with automatic summaries on, it runs on the same reply as each summary instead of on its own count. If you approve its edits before your next message, the card changes on the summary turn. If you approve them later, they wait in the chat for the next summary turn, and the card shows how many are waiting. This way the card changes on the turn the prompt changes anyway, so prompt caching breaks once instead of twice. With automatic summaries off, it runs on its own count and approved edits apply right away.

### Narrative Director

Creates a one-time nudge for the story when you ask for it. When this agent is active in a Roleplay chat, a **Push story** button appears. Click it to apply a push to the next reply, which then advances the plot or adds a surprise.

- **Phase**: Pre-generation.
- **Where it works**: Roleplay only.
- **Key settings**: there is no push setting. Click **Push story** above the message box and choose **Naturally** (advance the current threads) or **Randomly** (add a plausible surprise) for the next reply. It can also keep a hidden long-term arc called the **Secret plot**. See [Narrative Director and Secret Plot](../roleplay/narrative-director.md).

### Knowledge Retrieval

Scans the lorebooks you pick, and any files you upload, before the reply. It summarizes the parts that matter and adds that summary to the prompt. A lorebook is a set of background facts about your world. This is a lightweight search and needs no separate database.

- **Phase**: Pre-generation.
- **Where it works**: Roleplay.
- **Key settings**: **Use chat-active lorebooks**, a **Fixed source lorebooks** picker and file upload. Do not run it together with Knowledge Router, since they overlap. See [Knowledge sources](knowledge-sources.md).

### Knowledge Router

A cheaper alternative to Knowledge Retrieval. It reads short descriptions of your lorebook entries and adds the matching entries word for word. It works best when entries have good descriptions.

- **Phase**: Pre-generation.
- **Where it works**: Roleplay.
- **Key settings**: **Use chat-active lorebooks** and a **Fixed source lorebooks** picker. A coverage badge shows what percentage of source entries have a description. See [Knowledge sources](knowledge-sources.md).

## Tracker agents

Tracker agents keep a running record of the scene, the characters and your stats. **Add as prompt section** adds an agent's latest output to the prompt so the model stays consistent. It is on by default for every tracker except Expression Engine, Background, Quartermaster, Relationship Tracker and Memory Nag. The last three add their own context.

### World State

Tracks the date, time, weather, location, temperature and your own world fields. This keeps the scene grounded so the model does not forget where and when the story happens.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: **Add as prompt section** (on by default).

### Expression Engine

Reads the emotion in the latest reply and picks a matching sprite or expression for the character. A sprite is a character image shown in the scene. Use it for standing character art that changes with the mood.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: **Sprite source** (**Expressions**, **Full-body**, or both), an **Expression avatars** toggle, a **Sprite owners** picker, and size and opacity sliders. See [Character sprites](../characters/sprites.md).

### Quest Tracker

Manages quest objectives, completion, and rewards. Use it for adventure style play where you want a visible task list.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: **Add as prompt section** (on by default).

### Background

Picks the best background for the current scene from your uploaded backgrounds. It does not generate images. Use Illustrator for generated scene backgrounds.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: the standard agent connection and context controls. It picks only from images already in your background library.

### Character Tracker

Tracks the characters present, with their mood, actions, appearance, outfit, thoughts and per-character stats such as HP. It can also create portraits for new characters that have none.

A card that describes several people, such as a scenario card with a cast, can be tracked per person. Mark each person in the card text with a `[CHARACTER: Name]` header or a `Name:` field. Each member keeps their own name, mood, outfit, thoughts and portrait. They do not share the card's portrait. If an older tracker entry is named after the card, it stays until the tracker reports an individual member that replaces it. Manually added characters keep their manual identity.

When a character returns after leaving the scene, the tracker reuses their latest saved stats and custom fields. Characters backed by cards also get their configured RPG pools and attributes. In a Merged Roleplay group, present characters can also set which character cards are active for the next reply. See [Automate active characters](../chats/group-chats.md#automate-active-characters-merged-only).

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: **Add as prompt section** (on by default) and an optional **Auto-generate NPC avatars** setting with its own image connection picker. **Include the outfit in portraits** is on by default. Turn it off to draw portraits from the character's **Look** alone. **Change outfits and forms from the story** (off by default, under **Wardrobe**) lets the tracker switch a chat character to the matching outfit or form from their card's wardrobe when the story changes their clothes or transforms them, or take it off again, so their sprites change to match (see [Let the Character Tracker change outfits](../characters/wardrobe.md#let-the-character-tracker-change-outfits)). Its **Wardrobe instruction** is added after the tracker's prompt and can be edited. A custom agent that returns Character Tracker results and may edit trackers has the same setting. **Character fields** has a switch for **Emoji**, **Mood**, **Look**, **Outfit**, **Thoughts** and **Stats**, all on by default. A field you turn off is left out of the tracker's prompt, the character cards, the Game mode party cards and the tracker state sent to chat, agent and custom tool prompts, in every chat (Storyboard still reads saved values). Values saved before stay and come back when you turn the field on again. New NPC portraits are drawn from the **Look**, so keep it on if you use **Auto-generate NPC avatars**. **Default custom fields** takes one name per line. Characters the tracker adds from then on get these custom fields, and the tracker is asked to fill them in the update that adds them. Characters it already tracks keep the fields they have.

### Beholder

Tracks each character's clothing by body slot, held items, wounds, missing body parts, explicitly bare slots and non-human species. Its latest validated snapshot appears in Beholder's drawer in Roleplay **Chat settings**. Marinara sends that snapshot with Beholder's next tracking call and the next main reply.

- **Phase**: Post-processing.
- **Where it works**: Roleplay only.
- **Key settings**: add it under **Chat settings → Agents → Trackers**, then open **Configure Beholder** to choose its connection, model, prompt, context and output limits. **Add as prompt section** is on by default.
- **Prompt template**: pick the template that matches the model behind Beholder's connection. Marinara cannot detect the model, so this is a manual choice. A wrong choice is not fatal but gives worse results.
  - **SOTA model — one prompt** (default): one call covering every tracked field. Use a strong general model.
  - **Beholder local model — five passes**: five narrow calls, one per tracked category, for the purpose-trained [Beholder](https://huggingface.co/GetBeholder/Beholder-GGUF) extractor served on your computer (for example `Beholder-Q8_0.gguf` behind koboldcpp or llama.cpp). That model answers one category at a time, so the single-prompt template returns partial state. It runs offline at no cost.
- **Origin**: adapted from [GetBeholder/Beholder-ME](https://github.com/GetBeholder/Beholder-ME), licensed AGPL-3.0-only. The official package does not load the old extension's DOM, polling or local-storage runtime.

### Persona Stats

Tracks status bars for your own character, such as Satiety, Energy, and Hygiene, plus any custom bars you add, and a status line. It can also track your persona's RPG pools, an outfit and custom fields. Use it for survival or life-sim style play.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: **Add as prompt section** (on by default). **Change outfits and forms from the story** (off by default, under **Wardrobe**) lets it switch your persona to the matching outfit or form from the persona's wardrobe when the story changes their clothes or transforms them, the way the Character Tracker does for characters (see [Wardrobe: Outfits and Transformations](../characters/wardrobe.md)). **Persona fields** has a switch for **Status**, **Status bars**, **RPG pools**, **Outfit** and **Custom fields**. **Status** and **Status bars** are on by default, the others off. For status bars, the agent also reads each bar's **Minimum**, **Bad end** and **Tracking note** from the persona's card. **RPG pools** tracks HP, MP and the other pools from your persona's Roleplay stats in each chat, starting from the values on the persona; attributes stay as set there. **Outfit** is a short line about what your persona wears, separate from the wardrobe. **Custom fields** takes one name per line under **Custom field names**; a chat without persona fields starts with these and with the **Tracker custom fields** of your persona, and the agent fills them in. A field you turn off is left out of the agent's prompt, the trackers and the tracker state sent to prompts, in every chat. Values saved before stay and come back when you turn the field on again. See [Character colors and stats](../characters/colors-and-stats.md).

### Custom Tracker

Tracks fields you define yourself, such as currencies, counters, or flags. Use it when the built-in trackers do not cover something your story needs.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: **Add as prompt section** (on by default).

### Inventory Tracker

Tracks money, equipped gear and carried items as three structured lists. Duplicate names are merged, and locked rows stay unchanged in later tracker runs.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: **Add as prompt section** (on by default). The HUD and tracker panel let you edit and lock every name and quantity.

### Quartermaster

Manages the active persona's inventory, equipment slots, item quantities, storage locations and saved outfits. It reads the story after replies and applies item changes. A floating dock and the tracker panel let you edit the same inventory by hand. Item and outfit artwork is optional.

- **Phase**: Post-processing, with inventory context supplied to later replies.
- **Where it works**: Roleplay. It tracks the active persona, not party members or NPCs.
- **Availability**: requires Engine **2.5.3+**.
- **Set up**: install it, restart when prompted. In each Roleplay chat, turn on agents in **Chat settings → Agents**, add Quartermaster under **Trackers** and choose its model connection. Open the dock from the launcher above the tracker panel.
- **Key controls**: equip and store items, save outfits, restore inventory or revert recent tracker changes, and export or import a chat's setup. Image generation uses its own image connection. See the [Quartermaster package guide](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/quartermaster/README.md) before turning on the appearance macro or avatar replacement.

### Relationship Tracker

Keeps an editable relationship web for the character cards in a Roleplay group chat, plus each character's view of the active persona. Relationships are positive, neutral, negative or complicated. Manual locks protect your edits from automatic changes.

- **Phase**: Post-processing, with relationship context supplied to later replies.
- **Where it works**: Roleplay group chats.
- **Availability**: requires Engine **2.4.4+** (below 4.0.0).
- **Set up**: install it, restart when prompted. In each Roleplay chat, turn on agents in **Chat settings → Agents**, add it under **Trackers** and choose its model connection. The web appears in the tracker panel. Select **All relationships** or **Scene-only relationships** there once to start the chat.
- **Key controls**: **All relationships** or **Scene-only relationships** for prompt context, **Update from history** for a scan of recent messages, manual editing and locking, and **Resume automatic updates**. **Chat history** (default 5 messages), **Presence lookback** (default 15) and the history scan's message count are separate controls. See the [Relationship Tracker package guide](https://github.com/Pasta-Devs/Marinara-Agents/blob/main/packages/relationship-tracker/README.md).

### Memory Nag

Keeps a short, editable memory vault for each Roleplay chat. It scans the chat in batches, sorts memories by current and past participants, and moves settled memories to a Resolved list, where you can restore them. A memory can keep a short dialogue line word for word when the exact wording matters.

After each reply, Marinara uses word matching to give the tracker only the most relevant active memories. The tracker decides whether the scene calls for a nag (a reminder) and can pick only from those memories. It cannot create a new memory during recall.

- **Phase**: Post-processing.
- **Where it works**: Roleplay only.
- **Key settings**: **Vault sca connection** (default: the Agent connection), **Messages per batch** (20), **Maximum memories created per character** (10), **Maximum memories considered per character** (5) and **Maximum memories injected** (3). Use **Create memories** for the first backfill and **Open vault** to search, add, edit, resolve, restore or delete memories.
- **Prompt placement**: without a preset marker, the chosen nags are added to the next reply's prompt inside `<context><memory_nags>…</memory_nags></context>`. Add a Memory Nag Agent section to place them yourself.
- **Data**: the vault belongs to one chat and is kept if the package is turned off or uninstalled. Deleting a memory is permanent and always asks first.

### World Maps

Adds nested locations and spatial links to a story. You author regions, areas, rooms and connections, move between locations, and your current location is added to the prompt as context. Game mode also gets a world-map view.

- **Integration**: Feature package with map UI and chat context instead of a generation-phase agent.
- **Where it works**: Roleplay and Game.
- **Key settings**: turn it on for a Roleplay chat in **Chat settings → Agents**, or pick it when you create a game and manage it in that game's settings. Installing or removing it needs a restart.
- **Full guide**: [World Maps: Setup, Authoring, and Travel](hierarchical-maps.md).

## Misc agents

Misc agents add extras such as images, music, audience reactions and card updates. This group also holds feature packages such as Calls, Storyboard and 2D and 3D Avatars, and the Conversation chat games (Last Card to Five Letters), which **Library → Agents** lists under **Chat games**.

### Echo Chamber

Simulates a live audience reacting to your scene, in a floating **Echo** widget in the chat area. It reveals one new reaction every 30 seconds by default. You can change this in its settings, from 1 to 300 seconds.

- **Phase**: Parallel.
- **Where it works**: Roleplay.
- **Key settings**: pick a style such as **AO3 / Wattpad**, **Twitter / Reddit**, **4chan**, **Constructive**, **Hype squad** or **Harbingers**. The widget has **Re-run Echo Chamber** and **Clear messages**.

### Long-Term Memory

Extracts lasting memories from chat messages, chat summaries, character records and lorebooks into a package-owned vault, then recalls relevant context before the main reply. It supports vault browsing, source imports, review of pending drafts and preset-marker placement.

- **Integration**: Feature package with pre-generation context and memory management UI.
- **Where it works**: Conversation, Roleplay and Game.
- **Key settings**: recall token budget (128-16,384), score threshold, recent-message context (1-20), recall style, search weights, resolved-memory inclusion, recall preamble, extraction settings, source limits, prompt templates, AI keyword extraction and Game-mode extraction.
- **Data**: use **Back up** and **Restore a backup** in the Memory vault's **⋯** menu to export or replace the vault, drafts and settings. **Delete all data** permanently removes memories, drafts, activity and indexes but keeps settings. Uninstalling keeps the vault for a later reinstall. Installing, updating or removing it needs a restart.
- **Compatibility**: Engine `2.5.3` through before `4.0.0`. Permissions: `agent-runtime`, `chat-read`, `chat-write`, `routes`, `storage`, `ui`.
- **Leave stored messages out of Chat History** (Roleplay, on the chat's Long-Term Memory card): once the package has stored messages, they leave chat history and only the newest few stay (10 by default). They remain in the chat and in the vault. This needs a package version that reports how far it has stored; older versions leave the switch with no effect.

### Illustrator

Makes images and videos. It writes visual prompts for important moments and sends them to your image or video service.

- **Phase**: Post-processing.
- **Where it works**: Roleplay. Game mode uses the **Game Illustrator** switch in **Chat settings** instead, and installing Illustrator also adds Conversation selfies.
- **Key settings**: **Image run interval** and **Video run interval**, set per chat (see [Control how often it draws](../media/illustrator-agent.md#control-how-often-it-draws)). Settings include **Prompt model**, **Image style**, **Attach card appearance**, and **Send avatar references**. For the full setup, see [Illustrator agent](../media/illustrator-agent.md).

### Lorebook Keeper

Creates and updates lorebook entries from important facts in your chat, so your world notes grow as you play.

- **Phase**: Post-processing.
- **Where it works**: Roleplay. In Game mode, a session-end variant called **Game session keeper** does the same job.
- **Key settings**: runs once every 8 user and assistant messages by default. **Target lorebook** chooses where entries go, with an auto-select option. Advanced prompts can return a writable lorebook name or an alias such as `world`, `npc`, `scene` or `player`. Missing alias destinations are created and linked to the chat. If no destination is named, Lorebook Keeper writes to a single lorebook as before.
- **Leave stored messages out of Chat History** (on the chat's Lorebook Keeper card): messages up to the Keeper's last successful run leave chat history, keeping the newest few (10 by default). They stay in the chat, and their facts reach the prompt through the lorebook. With **Drop old messages in steps** on, they leave a whole step at a time.
- **Run with summaries** (on the chat's Lorebook Keeper card): with automatic summaries on, the Keeper runs on the same reply as each summary instead of on its own count. Its new entries, and the messages it leaves out of chat history, then change the prompt on the summary turn, so prompt caching breaks once instead of twice. With automatic summaries off, it runs on its own count.

### Combat

Manages combat: initiative, HP and turn order. When it is active, an **Encounter** button appears above the message box.

- **Phase**: Parallel.
- **Where it works**: Roleplay.
- **Key settings**: it includes a dice-roll tool for turn resolution.

### Immersive HTML

Adds in-world visual elements to the latest reply, such as a styled note or screen, without changing the story.

- **Phase**: Post-processing.
- **Where it works**: Roleplay only.
- **Key settings**: **Hold message until rewrite** toggle.

### Music DJ

Reads the mood of the scene and plays matching music. It can use Spotify, YouTube, or local audio files.

- **Phase**: Post-processing.
- **Where it works**: Roleplay and Game. In Conversation, characters play songs through the **Music** command.
- **Key settings**: a **Music player** setting picks the provider, and each provider needs its own setup. For the full steps for Spotify, YouTube, and local music, see [Music DJ](../media/music.md).

### Haptic Feedback

Reads the narrative and controls connected intimate toys in real time through Intiface Central. Intiface Central must already be running with a toy connected before you enable this agent.

- **Phase**: Post-processing.
- **Where it works**: Conversation, Roleplay, and Game.
- **Key settings**: a **Touch sensitivity** choice (**Subtle**, **Standard**, or **Intense**) and an **Intiface URL** field. Sensitivity guides the Agent's choices without capping the available `0.0-1.0` intensity range. For the full setup, see [Haptic Feedback setup](../integrations/haptic-feedback.md).

### CYOA Choices

Adds clickable "What will you do?" choice buttons after each reply, for a choose-your-own-adventure feel. Each button holds a full action you can send with one click.

- **Phase**: Post-processing.
- **Where it works**: Roleplay.
- **Key settings**: **Edit** to rewrite the choices and **Re-roll** to generate new ones. **Guided** opens a window where you type what the new choices should do, then generates new choices that follow your instructions. Turn on **Add CYOA choices to draft** in **Settings → Chatting → Message box** to have clicked choices go into your message box.

### Storyboard

Plans still or animated storyboards from finished Roleplay exchanges and Game narration. Separate planning steps and formatting suited to each provider keep the story order, character identity and chosen style across keyframes and videos.

- **Integration**: Agent package; Game and Roleplay use its prompt templates and settings through the Engine's Storyboard integration.
- **Where it works**: Roleplay and Game.
- **Key settings**: still or animation planners, image and video connections, keyframe count, duration, display mode, character-reference handling, Roleplay episode and style templates, and Game illustration and video templates.
- **Compatibility**: Engine `2.4.2` through before `4.0.0`. Permissions: `agent-runtime`, `chat-read`, `prompt-context`, `storage`, `ui`. No restart needed.
- **Full guide**: [Storyboard agent: Roleplay and Game mode](../game/storyboard.md).

### 2D Avatars

Shows characters and personas as animated 2D avatars that blink, talk and change faces with each reply. An avatar is either PNGTuber-style sprites (your expression sprites with blink and talk pictures) or a mesh avatar file (`.mavatar`).

- **Integration**: Agent package. The Engine draws the avatars. It sends no extra requests to your AI connections while you chat.
- **Where it works**: Roleplay and Game, for characters and personas.
- **Availability**: in **Library → Agents** for every install. Needs Marinara Engine 2.5.1 or newer.
- **Key settings**: set up each avatar on the agent's page in **Agents**. The agent also carries the prompts that make blink and talk pictures and a mesh avatar from a sprite.
- **Compatibility**: Engine `2.5.1` through before `4.0.0`, Capability API 1.73. Permissions: `agent-runtime`, `chat-read`, `storage`, `ui`. No restart needed.
- **Full guide**: [2D and 3D Avatars](avatars.md).

### 3D Avatars

Shows characters and personas as animated 3D models that blink, talk and change faces with each reply. It supports VRM models (`.vrm`, versions 0.x and 1.0) with an optional idle animation (`.vrma`), MMD PMX models, and rigged GLB and FBX models whose bones are matched by name.

- **Integration**: Agent package. The Engine draws the avatars. It sends no extra requests to your AI connections while you chat.
- **Where it works**: Roleplay and Game, for characters and personas.
- **Availability**: in **Library → Agents** for every install. Needs Marinara Engine 2.5.1 or newer.
- **Key settings**: set up each avatar on the agent's page in **Agents**.
- **Compatibility**: same as 2D Avatars.
- **Full guide**: [2D and 3D Avatars](avatars.md).

### Calls

Adds live audio and video calls with Conversation characters: calls you start, incoming calls, call-only transcripts, text-to-speech, microphone input and character video clips.

- **Integration**: Conversation feature package with toolbar, chat and Chat settings controls.
- **Where it works**: Conversation.
- **Key settings**: open **Chat settings → Agents → Calls** to turn calls on and choose speech, microphone, ringing and video behavior. See [Conversation Audio and Video Calls](../conversation/calls.md). Installing or removing it needs a restart.

### Last Card

Adds a rules-enforced table for Last Card, a card game of matching colors and numbers, for you and Conversation characters, with house rules and two to ten players.

- **Integration**: Conversation game package.
- **Where it works**: Conversation.
- **Key settings**: start it from the games picker or with `/lastcard`, then choose players and house rules. Installing it needs a restart. Removing it does not.

### Chess

Adds a one-on-one Chess board with legal-move checks, check and checkmate detection, captured pieces and in-character opponent turns.

- **Integration**: Conversation game package.
- **Where it works**: Conversation.
- **Key settings**: start it from the games picker or with `/chess`, then choose the opponent and your side. Installing it needs a restart. Removing it does not.

### Poker

Adds a Texas Hold'em table for two to eight players, with blinds, betting rounds, side pots, showdowns and in-character opponents.

- **Integration**: Conversation game package.
- **Where it works**: Conversation.
- **Key settings**: start it from the games picker or with `/poker`, then choose players, starting chips and blinds. Installing it needs a restart. Removing it does not.

### 8-Ball Pool

Adds a one-on-one pool table with solids and stripes, aim and shot strength, fouls, ball-in-hand and in-character opponent shots.

- **Integration**: Conversation game package.
- **Where it works**: Conversation.
- **Key settings**: start it from the games picker or with `/8ball`, then choose the opponent. Installing it needs a restart. Removing it does not.

### Tic-Tac-Toe

Adds a one-on-one Tic-Tac-Toe board with chosen or random marks, turn handling and win and draw detection.

- **Integration**: Conversation game package.
- **Where it works**: Conversation.
- **Key settings**: start it from the games picker or with `/tictactoe` (alias `/ttt`), then choose the opponent and mark. Installing it needs a restart. Removing it does not.

### Rock-Paper-Scissors

Adds a one-on-one match where both choices stay hidden until the reveal.

- **Integration**: Conversation game package.
- **Where it works**: Conversation.
- **Key settings**: start it from the games picker or with `/rps`, then choose the opponent and a best-of-three, five or seven match. Installing it needs a restart. Removing it does not.

### Blackjack

Adds a Blackjack table against the house for Conversation characters.

- **Integration**: Conversation game package.
- **Where it works**: Conversation.
- **Key settings**: start a table with `/blackjack` or from a character prompt, and enable **Blackjack** under **Chat settings → Agents → Commands** so characters can start a game on their own. Installing it needs a restart. Removing it does not.

### Five Letters

Adds a daily five-letter word race with Conversation characters.

- **Integration**: Conversation game package.
- **Where it works**: Conversation.
- **Key settings**: start today's game with `/fiveletters`, and enable **Five Letters** under **Chat settings → Agents → Commands** so characters can start today's game on their own. Installing it needs a restart. Removing it does not.

## Related guides

- [Agents overview](agents-overview.md)
- [Illustrator agent](../media/illustrator-agent.md)
- [Music DJ](../media/music.md)
- [Haptic Feedback setup](../integrations/haptic-feedback.md)
- [Knowledge sources](knowledge-sources.md)
- [Narrative Director and Secret Plot](../roleplay/narrative-director.md)
- [Conversation Audio and Video Calls](../conversation/calls.md)
- [Conversation table games](../conversation/table-games.md)
