# Game Mode: Getting Started

Game mode turns Marinara Engine into a single-player role-playing game run by an AI Game Master. Use this guide to start a game, play the first turn and find the controls.

Game mode is one of the three chat modes (Conversation, Roleplay and Game mode). The Game Master (GM) is the AI that narrates the world, plays every character you meet and decides what happens next, like the Dungeon Master in a tabletop game. Marinara keeps track of the map, your party, non-player characters (NPCs), items, quests, in-world time and weather. You can split a long game into several **Sessions**, like game nights in one campaign.

You do not have to use every mechanic. You can skip combat and dice and play for the story.

## Where each topic lives

- [Game Mode: Combat](combat.md): encounters, the action menu, damage math and quick-time events.
- [Game Mode: MRPG Classes](mrpg-classes.md): choosing classes, stats, levels and promotions, the class sheet, shared games, and moving a Legacy game over.
- [Game Mode: Story Settings](story-settings.md): content rating, story style, violence and content boundaries.
- [Game Mode: Running a Game as the DM](running-as-dm.md): write the scenes yourself while the AI handles the rules, as DM or Co-DM.
- [Game Mode: Party and NPCs](party-and-npcs.md): Character profiles, sheets and the Adventure journal.
- [Game Mode: Sessions and Saves](sessions-and-saves.md): ending and starting sessions, history and checkpoints.
- [Game Mode: Map, Time, and Weather](map-time-weather.md): map views, the clock, weather and morale.
- [Game Mode: Dice and Skill Checks](dice-and-skill-checks.md): the dice menu and skill-check rules.
- [Playing with a Ruleset](rulesets.md): getting, choosing and building a ruleset, its checks and its sheet.
- [Game Mode: Fights on a Ruleset](fighting-on-a-ruleset.md): battles that a ruleset resolves by its own rules.
- [Game Mode: HUD Widgets](hud-widgets.md): the on-screen status widgets.
- [Game assets](game-assets.md): the music, sound, sprite and background library.
- [Storyboard Agent Guide](storyboard.md): Storyboards for Game mode and Roleplay.
- [Roleplay Mode: Getting Started](../roleplay/getting-started.md): Author's notes work the same way here.

## Before you start

You need one thing: an AI connection for the Game Master. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md) if you have not added one.

Everything else is optional and off by default. You can add it later:

- **Images.** The **Illustrator** agent draws NPC portraits, location backgrounds and scene images. Download it from **Library → Agents**. It needs an image connection. Without it, you still get the story, state tracking and combat, but the visual areas stay empty.
- **Scene effects from Sidecar.** Sidecar, the built-in model, runs on the computer Marinara runs on to pick backgrounds and music at no cost. It becomes the default **Scene effects model** once you download it. Until then the default is **Skip - use inline tags from GM**. See [Sidecar Setup](../connections/local-model.md).
- **Storyboards.** Download the Storyboard agent, then turn it on for the game. See [Storyboard Agent Guide](storyboard.md).
- **Video.** A video connection is only needed for scene videos or animated storyboards.
- **Music.** The **Music DJ** agent plays music from Spotify, YouTube or a local music folder.

## Start a game

1. Click **Game** on the Home screen. Or open your chats (**Library** at the top right, then **Chats** at the top of the sidebar), pick the **Game** tab and click **New**. The **New game** page opens in its own tab. See [Managing Chats](../chats/managing-chats.md).
2. Under **Who's playing**, pick **Party members**, check **Your persona** (it starts on the persona you used last, as in a new Conversation or Roleplay), and type **Your goals**.
3. Check the **Model**, the model that runs the Game Master, at the end of the same part. Choose a connection you added before. If the list is empty, add one first. For world generation, pick a strong paid model (see [Choosing a model](#choosing-a-model)).
4. Everything else is under **More options** and has a default, so you can leave it as it is. Click the title at the top to name your adventure.
5. Click **Start** at the bottom (**Create world** in the classic layout). The button shows **Generating world…** while Marinara builds your world. This is one large request to your model, so wait until it finishes.
6. When the world is ready, the game starts by itself with the model you picked: the world's overview types out while the GM writes the first message. Click **Continue** to play.

A game whose world is ready but that has not started yet (for example after a reload, or one set up on another device) shows **Start game** instead. Click it to start. It asks for the **Game Master model** only when the game has no model yet. If custom HUD widgets are on (the default), a **Review starting widgets** button sits under **Start game**. You can skip it, or use it to change the starting widgets first. See [Game Mode: HUD Widgets](hud-widgets.md).

If you close the page before you click **Start**, the game stays in your chats as **Setup not finished**. Open it to finish the setup.

> **Tip:** If you are new to Game mode, leave **Game Master** on **Standalone GM**. Marinara builds a snarky narrator for you.

If it did not work, see [World generation fails with a JSON or 422 error](#world-generation-fails-with-a-json-or-422-error).

### The setup page

The page starts with one short part, **Who's playing**. Everything else sits folded under **More options** on the same page. More options opens by itself when a field in it must be fixed before you can start.

| Part | What you set |
| --- | --- |
| **Who's playing** | **Party members**, **Your persona** (the character you play), **Your goals** for the adventure and the **Model** that runs the Game Master. Each member's starting MRPG tree comes from the **Game mode** section of their card (see [Choose a character's trees](mrpg-classes.md#choose-a-characters-trees)). |
| **More options: Game** | An optional **Scene effects model**, **Custom parameters** and the **Game mode** (**Visual novel** only for now, shown as plain text rather than a choice). **Experiences** plays the game through a downloaded experience. |
| **More options: World** | **Genre**, **Setting**, **Tone**, **Difficulty**, **Combat** (**Turn-based**, **Tactical**, **Choose Your Action** or **Narrated**, see [Combat](combat.md)), the boss and companion options, **Content rating**, **Story style**, **Violence**, **Content boundaries** and **Language**. Every new game plays on **MRPG** (Marinara RPG) classes (see [MRPG classes](mrpg-classes.md)). When a ruleset is installed, a **Rules** choice appears (see [Choose rules](#choose-rules)). |
| **More options: Game Master** | **Game Master** (**Standalone GM** or a character card), **GM intro message** (see [The GM intro message](#the-gm-intro-message)) and optional **Preferences**. |
| **More options: the rest** | **Lorebooks** the GM treats as canon (a lorebook is a set of background world facts, see [Lorebooks](../lorebooks/overview.md)). **Features**: **Quick time events**, **Enable agents** with a card for each downloaded agent (**Illustrator**, **Music DJ**, **Lorebook Keeper**), **Game audio**, **Custom HUD widgets**, **Start Muted** and **Adjust game assets for this game**. **GM instructions**: **Game presentation** and the **GM prompt**. |

With no agents downloaded, **Features** shows **No agents downloaded yet.** in place of **Enable agents**, with a **Browse agents** button that opens the **Agents** page, where you download them.

The bar at the bottom works like the one on the Conversation and Roleplay setup pages:

| Button | What it does |
| --- | --- |
| **Import setup** | Loads a saved setup file. On a narrow screen it shows only its icon. |
| **Export setup** | Saves this setup as a file. On a narrow screen it shows only its icon. |
| **Save as default** | Every new game on this browser starts with these choices. The game's name is not saved. Once saved, the button reads **Reset defaults**: click it to forget the defaults and start this page over from the built-in choices. |
| **Start** | Builds the world and starts the game. |

The **Ideas** buttons beside **Setting** and **Your goals** offer suggestions that change each time the page opens. In a Tactical game, the GM writes a short brief for each fight and Marinara builds a board from it. See [Combat](combat.md#tactical-battles-and-terrain).

The **World** part also has combat options for bosses. **GM directs bosses** is on by default. It lets the GM decide boss turns using your GM connection, which may take a moment. Ordinary enemies decide on their own, unless **GM directs bosses** is on and the game's ruleset gives the opposition to the Game Master (see [Game Master text](../extending/ruleset-sheets.md#game-master-text)). While **GM directs bosses** is on, **Game Master also plays named and brilliant opponents** (on by default) lets the GM play named characters and very clever foes too. Two more options are always shown: **Companions fight on their own** (on by default; turn it off to play the whole party yourself) and **Let cruel opponents strike the fallen** (off by default). A new game also offers **Permadeath** (off by default): a party member who falls in a fight and is not saved before it ends is gone for good. See [Combat](combat.md).

With the **Hierarchical Maps** agent downloaded (now called World Maps, see [World Maps](../agents/hierarchical-maps.md)) and **Enable agents** on, **Features** can also draft a **Hierarchical world map**, use a saved map template or link a shared world.

### Defaults worth knowing

| Setting | Default | Notes |
| --- | --- | --- |
| Genre | Fantasy | Several allowed, plus your own. |
| Tone | Heroic | Several allowed. |
| Difficulty | Normal | **Casual**, **Normal**, **Hard** or **Brutal**. Higher settings make fights harder: more and tougher foes in an MRPG game (see [Battles in an MRPG game](combat.md#battles-in-an-mrpg-game)), harder-hitting enemies in a Legacy game (see [Difficulty scaling](combat.md#difficulty-scaling)). |
| Content rating (sexual content only) | SFW | **SFW** or **NSFW**. Covers sexual content only. NSFW permits sexual content but does not force it. |
| Story style | Standard | **Gentle** is a lower-stress GM. See [Game Mode: Story Settings](story-settings.md). |
| Violence | Serious (SFW) or Graphic (NSFW) | **Mild**, **Serious** or **Graphic**. Set separately from the content rating. |
| Content boundaries | None | Subjects the GM keeps out of the story. |
| Language | English | All in-game text is written in this language. |
| Game Master | Standalone GM | **Character GM** uses one of your character cards as the GM. |
| Scene effects model | Built-in model | Only once you download it. Until then the default is **Skip - use inline tags from GM**. |
| Enable agents | Off | Shown once you download an agent. Turn on to see the agent cards. |
| Illustrator | Off | Needs the Illustrator agent and an image connection. |
| Music DJ | Off | Needs Spotify, a YouTube API key or a local music folder. |
| Custom HUD widgets | On | The model designs status widgets for the new world. |
| Quick time events | On | Turn off for screen-reader or untimed play. |
| Start muted | Off | Begins the game with all audio muted. |
| Game presentation | Standard | See below. |

<a id="the-gentle-story-style"></a><a id="change-them-during-a-game"></a>
<a id="content-boundaries"></a>
<a id="edit-the-rating-guidelines"></a>

### Story style, violence and content boundaries

The **World** step has four settings that decide what the story may contain and how harsh it can be: **Content rating (sexual content)**, **Story style** (**Standard** or the lower-stress **Gentle**), **Violence** and **Content boundaries** (subjects the GM keeps out of the story). You can change all of them except the content rating after the game starts, under **Chat settings → Prompt preset**. See [Game Mode: Story Settings](story-settings.md), including [Content boundaries](story-settings.md#content-boundaries) and [Edit the rating guidelines](story-settings.md#edit-the-rating-guidelines).

### Choose rules

**Rules** appears only for a new game and only when at least one ruleset is installed. **Marinara's own rules** is the default: the built-in d20 checks and the six-attribute sheet. A ruleset such as **5e (SRD 5.1)** replaces them with a tabletop system's own checks and character sheet, and may also resolve battles by its own rules. The setup page shows what each ruleset covers. The choice is fixed once the game is created. See [Playing with a Ruleset](rulesets.md).

### The GM intro message

**GM intro message** (under **Party**) decides how the game opens:

- **None** (default): the GM opens the game as it sees fit.
- **Defined**: type the first message exactly as it should read. The game opens with this text, and regenerating gives the same text.
- **Guided**: describe how the opening should go, such as where it starts and who is there. The GM writes the opening from it.

The text can be up to 8,000 characters. It cannot contain double curly braces, and **Guided** text cannot contain square brackets either. The field tells you when the text cannot be used. Some games come with an intro set by their creator. The field then shows it as locked and you cannot change it.

### Storyboard optimized

Under **More options → GM instructions**, **Game presentation** can be **Standard** or **Storyboard optimized**. **Storyboard optimized** uses the Storyboard Game prompt, which shapes GM turns into filmable visual beats. It does not download or turn on the Storyboard agent, turn on image or video generation, or change your accounts. After the game is created, set those up under **Chat settings → Agents → Storyboards**.

The **GM prompt** editor previews the prompt for the selected presentation. If you leave the text unchanged, the built-in preset stays selected. If you edit it, your text overrides the preset.

An alternative single-shot anime setup stays available after setup: choose **Anime episode director** for the **Animation planner** and **Anime Game video** for the Storyboard video prompt.

## Play your first turn

Type what your character does or says and send it. The GM replies, updates the world and may call for a dice roll or start a fight.

The speech-bubble button next to the attach-files button (tooltip **Choose who to address**) sets who gets your message:

| Mode | What it does |
| --- | --- |
| Default | Your message goes into the scene as an action or line of dialogue. The GM and your party respond in the story. |
| **Talk to party** | Adds a `[To the party]` marker and speaks to your companions. Only shown when your party is not empty. |
| **Talk to GM** | Adds a `[To the GM]` marker and asks the GM out of character, for example "Does my character know about the temple?". |

The active mode shows **On** in the menu. Click the same entry again to turn it off.

### Interrupt the GM

While the GM is writing, you can cut in with the **Interrupt** button. Nothing you type is sent until you send it.

1. Click **Interrupt**. A window titled **Attempt to interrupt?** opens.
2. Choose one:
   - **Cancel** lets the GM keep writing.
   - **Force interrupt** stops the narration immediately. The GM is not told you interrupted. Your input box gets a green outline.
   - **Try to interrupt** attempts an in-story interruption that the GM may resist. Your input box turns red and the app hints "using dice recommended" while the dice button pulses. Rolling dice can help.
3. Type your message and send it.

To change your mind, press **Resume**. The pending interrupt is cancelled and the narration continues.

## The tools under the narration

Under the narration box sit **Logs** (everything the GM has narrated), **Inventory** (with how many items you carry), **Combat** (start a fight with who is here) and a button that folds the narration box away so you can see the scene. On a computer, or a tablet held sideways, they are a row of labelled buttons.

On a phone, or a tablet held upright, they are one **Actions** button. It opens a sheet from the bottom of the screen that lists **Logs**, **Inventory**, **Combat**, **Map**, **Party**, **Journal**, **Roll dice** and **Collapse narration**, each with a line on what it does. **Map**, **Party** and **Journal** open the game pane on that tab, and **Roll dice** opens the same dice picker as the dice button in the message box (it is ready when it is your turn to write). On a note or book the GM shows you, **Inventory** and **Combat** are not offered. Tap outside the sheet, tap **Close** or swipe back to close it.

The buttons that fix a line (**Edit**, **Copy**, **Translate** and **Branch before this decision**) sit at the corner of the narration box on a computer. On a phone, hold the narration box instead: a sheet opens with **Edit**, **Copy**, **Branch** and **Translate**, as when you hold a chat message.

## The Game's controls

A game keeps its controls in two places.

**The game pane** sits on the right of the game. Its tabs are **Party**, **Inventory**, **Journal**, **Map** and **Sessions**. The game controller button in the top bar shows or hides it (**Show game pane**, **Hide game pane**). When the window is too narrow for the pane beside the scene, it opens over the scene. **Party** shows each member's card, with **Open sheet ›** for their full sheet. **Sessions** holds the session history and the current session's buttons (see [Game Mode: Sessions and Saves](sessions-and-saves.md)).

**Chat settings** holds the tools you need less often, in three sections at the top. On a phone, or a tablet held upright, open Chat settings, then **All settings**.

| Section | What it holds |
| --- | --- |
| **Session** | The session number and status. **Checkpoints** returns to an earlier moment (see [How your game saves](sessions-and-saves.md#how-your-game-saves)). **End session**, or **New session** once the session is over. For a storyboard background, also replay, play/pause and mute. With a map open, **Show the map** or **Show the overworld** switches the view. |
| **Volume** | **Master**, **Music**, **Sound effects**, **TTS** and **Ambient** volume. |
| **Game tools** | **Game assets** (scene media and the Asset browser, see [Game assets](game-assets.md)), **Edit game data** (see [Editing game data by hand](sessions-and-saves.md#editing-game-data-by-hand)) and **Narration & playback settings**, which opens **Settings → Game**. Then **Retry turn**, **Retry scene analysis**, **Retry Music DJ** (when Music DJ plays the music) and **Retry asset images**. |

When the game is linked to a Conversation, a **Connected chat** control switches between them. See [Connected chats](../chats/connected-chats.md#switching-between-connected-chats).

### In the classic layout

On a computer, the controls open from buttons near the top right of the chat. On a phone, find them in the movable **Chat tools** three-dot menu. A tablet follows how you hold it: turned sideways it uses the computer layout and its buttons, and held upright it uses the phone layout and the **Chat tools** menu.

| Control | What it holds |
| --- | --- |
| **Game controls** (game controller) | **Retry turn**, **Retry scene analysis**, **Retry Music DJ** (when Music DJ plays the music) and **Retry asset images**. For a storyboard background, also replay, play/pause and mute. **Edit game data** fixes saved data by hand (see [Editing game data by hand](sessions-and-saves.md#editing-game-data-by-hand)). **Checkpoints** returns to an earlier moment (see [How your game saves](sessions-and-saves.md#how-your-game-saves)). |
| **Session** (feather) | Session history, the journal and session controls. See [Game Mode: Sessions and Saves](sessions-and-saves.md). |
| **Volume** (speaker) | **Master**, **Music**, **Sound effects**, **TTS** and **Ambient** volume. |
| **Game assets** (folder) | Scene media and the Asset browser. See [Game assets](game-assets.md). |
| **Connected chat** | Shown when the game is linked to a Conversation. See [Connected chats](../chats/connected-chats.md#switching-between-connected-chats). |

Choose a tool to open it in a movable window on a computer, or a full-width panel on a phone. On a computer, drag a tool's button to move it. On a phone, move the three-dot menu, or unlock it to reorder the tools inside. See [Control windows and their buttons](../chats/windows-and-layouts.md#control-windows-and-their-buttons).

You can also keep a control inside **Chat settings**. Open the control's window and choose **Put back in Chat settings**. It then appears there as an expandable section, and its pop-out button makes it a window again. Each game saves your choice. **Reset view** restores the starting arrangement.

**Character profiles** stays outside Chat tools on computers and phones. Drag its portrait button where you want it, then open it to choose a party member and view or edit their sheet. On phones, **Map** also has its own movable button. Both follow your chat widget style, save their positions for this game and can be locked from their open window.

## Choosing a model

World generation is the hardest part of Game mode. It asks the model for one long, strict JSON document (a text format that must be exact or the game cannot read it) with no missing fields. A model that chats well can still fail this step.

- For world generation, use a capable, current top-tier model on a paid account. As of 2026, players report good results from the flagship tiers of the major providers, such as Anthropic Claude, OpenAI GPT and Google Gemini. Model names change often, so treat these as examples, not a fixed list.
- The cheapest models we recommend, both tested in play as of October 31, 2026, are DeepSeek V4 Flash and Claude Haiku 5.5.
- For later turns you can sometimes use a cheaper model, because turns need narration, not strict JSON. If the GM forgets NPCs or contradicts earlier details, move back to a stronger model.
- Avoid free or auto-routing models for world generation. They can route to a small model that cannot produce valid JSON. Small open-weight models usually fail too.

For the full parameter reference, see [Generation Parameters](../prompts/generation-parameters.md).

## What a turn costs

Game mode makes three kinds of AI request:

1. **World generation.** Once, when you click **Start**. One large request that returns the world overview, starting map, NPCs, party sheets and widgets.
2. **Gameplay turns.** Each message builds a fresh prompt with the current state. The GM narrates and updates the world. The engine, not the model, calculates combat round math, so results stay fair.
3. **Session summaries.** When you end a session, the GM writes a recap and continuity notes. When you start the next one, it writes a short bridging message. Older sessions are compressed into summaries so long campaigns fit the model.

## Optional tool planning and lore searches

Open **Chat settings → Function calling** during play.

- **Let the GM search lore** lets the GM look up lorebook facts by meaning. Turn on vectorization for the lorebooks and vectorize their entries first. Searches respect enabled books, folders and chat-specific entry switches. They use your embedding connection and can add a model request. Game chats need this switch for lorebook lookups, even when **Let the model use tools** is on. While it is off, `search_lorebook` is unavailable in the tool picker.
- **Game tool provider** defaults to **Same as narrator**, which keeps the normal tool loop (up to four tool rounds a turn). Choosing another connection runs one separate planning request before narration. That model picks the tools and the narrator receives their results as text. This costs one extra request per turn on that connection. A cheaper model can lower the cost but may choose different tools. One planning pass cannot chain a second lookup.
- **Finish rolled turns in one request** is on by default and saves a request on turns that roll dice. See [Game Mode: Dice and Skill Checks](dice-and-skill-checks.md#finishing-a-rolled-turn-in-one-request).

Claude and Grok subscription connections do not support native tool calls. The controls explain this and stay disabled unless a supported **Game tool provider** is selected. Text commands and dice tags still work. If a separate connection is missing or its request fails, the turn reports the failure instead of narrating without the tool work.

If local models share limited GPU memory, open **Chat settings → Agents** and turn on **Run Game tasks one at a time**. Narration, agents and scene media then wait for one another within that game chat. It is off by default and does not reserve the GPU against other chats or applications.

## Turning on agents

Agents are optional AI helpers that run alongside the GM. They make extra requests, so they add cost. To use them, open **Chat settings → Agents** during play and turn on **Enable agents**. Two are useful in Game mode:

- **Game session keeper** helps keep continuity across sessions.
- **Music DJ** picks background music.

**Review agent outputs** lets you check what an agent produced. See [Agents: AI Helpers for Your Chats](../agents/agents-overview.md).

## Troubleshooting

### World generation fails with a JSON or 422 error

The model most likely could not produce the full JSON. Try these in order.

1. Check which model the GM uses. If it is a free or auto-routing model, switch to a capable paid one.
2. Try again. Some failures happen once.
3. Shorten a long setting or preferences field. Long input leaves less room for the JSON.

If a call almost worked, Marinara offers a **Repair game setup JSON** window. For world setup and ending a session it first offers **Try again**; **Fix the reply by hand** opens the model's raw output in a line-numbered editor. A status line says whether the JSON is valid or shows the parse error. For world setup it also lists any fields the game still needs (such as `storyArc` or `worldOverview`) before you apply. Click **Format** to tidy JSON that reads, then **Apply repaired JSON** to use your fix without paying for a retry. A similar window, such as **Repair session 2 summary JSON**, appears for session summaries and other structured calls. For more fixes, see [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

### The GM narrates cheerfully although you chose a dark tone

Check that the game's **Story style** is **Standard**: **Gentle** keeps setbacks light on purpose (see [The Gentle story style](story-settings.md#the-gentle-story-style)). Some models stay upbeat. Add a clear instruction in the setup's **Preferences** field, such as "keep narration grim, do not soften failures". Or switch to a model whose default voice fits the tone.

### The model declines a turn

A toast says **The model declined this request** when the model refused to write the turn. Some models refuse because of certain wording in a game's rating guidelines, a preset or a character card. Try these in order:

1. Retry the turn. Some refusals happen once.
2. If you edited the rating guidelines, open **Chat settings → Prompt preset** and reset **Rating guidelines** to the built-in text.
3. Try another model for this game.
