# Game Mode: Getting Started

Game Mode turns Marinara Engine into a single-player role-playing game run by an AI Game Master. Use this guide to start a game, play the first turn and find the controls.

Game Mode is one of the three chat modes (Conversation, Roleplay and Game Mode). The Game Master (GM) is the AI that narrates the world, plays every character you meet and decides what happens next, like the Dungeon Master in a tabletop game. Marinara keeps track of the map, your party, non-player characters (NPCs), items, quests, in-world time and weather. You can split a long game into several **sessions**, like game nights in one campaign.

You do not have to use every mechanic. You can skip combat and dice and play for the story.

## Before you start

You need one thing: an AI connection for the Game Master. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md) if you have not added one.

Everything else is optional and off by default. You can add it later:

- **Images.** The **Illustrator** agent draws NPC portraits, location backgrounds and scene images. Download it from **Library → Agents**. It needs an image connection. Without it, you still get the story, state tracking and combat, but the visual areas stay empty.
- **Scene effects from Sidecar.** Sidecar, the built-in model, runs on the computer Marinara runs on to pick backgrounds and music at no cost. It becomes the default **Scene effects model** once you download it. Until then the default is **Skip - use inline tags from GM**. See [Sidecar Setup](../connections/local-model.md).
- **Storyboards.** Download the Storyboard agent, then turn it on for the game. See [Storyboard Agent Guide](storyboard.md).
- **Video.** A video connection is only needed for scene videos or animated Storyboards.
- **Music.** The **Music DJ** agent plays music from Spotify or a local music folder.

## Start a game

1. Click **Game** on the Home screen. Or open your chats (**Library** at the top right, then **Chats** at the top of the sidebar), pick the **Game** tab and click **New**. The **New Game** page opens in its own tab. See [Managing Chats](../chats/managing-chats.md).
2. Under **Who's playing**, pick **Party members**, check **Your persona** (it starts on the persona you used last, as in a new Conversation or Roleplay), and type **Your goals**.
3. Check the **Model**, the model that runs the Game Master, at the end of the same part. Choose a connection you added before. If the list is empty, add one first. For world generation, pick a strong paid model (see [Choosing a model](#choosing-a-model)).
4. Everything else is under **More options** and has a default, so you can leave it as it is. Click the title at the top to name your adventure.
5. Click **Start** at the bottom (**Create world** in the classic layout). The button shows **Generating World…** while Marinara builds your world. This is one large request to your model, so wait until it finishes.
6. When the world is ready, the game starts by itself with the model you picked: the world's overview types out while the GM writes the first message. Click **Continue** to play.

A game whose world is ready but that has not started yet (for example after a reload, or one set up on another device) shows **Start Game** instead. Click it to start. It asks for the **Game Master model** only when the game has no model yet. If custom HUD widgets are on (the default), a **Review Starting Widgets** button sits under **Start Game**. You can skip it, or use it to change the starting widgets first. See [Game Mode: HUD Widgets](hud-widgets.md).

If you close the page before you click **Start**, the game stays in your chats as **Setup not finished**. Open it to finish the setup.

> **Tip:** If you are new to Game Mode, leave **Game Master** on **Standalone GM**. Marinara builds a snarky narrator for you.

If it did not work, see [World generation fails with a JSON or 422 error](#world-generation-fails-with-a-json-or-422-error).

### The setup page

The page starts with one short part, **Who's playing**. Everything else sits folded under **More options** on the same page. More options opens by itself when a field in it must be fixed before you can start.

| Part | What you set |
| --- | --- |
| **Who's playing** | **Party members**, **Your persona** (the character you play), **Your goals** for the adventure and the **Model** that runs the Game Master. Each member's starting MRPG tree comes from the **Game Mode** section of their card (see [Choose a character's trees](mrpg-classes.md#choose-a-characters-trees)). |
| **More options: Game** | An optional **Scene effects model**, **Custom parameters** and the **Game Mode** (**Visual novel** only for now, shown as plain text rather than a choice). **Experiences** plays the game through a downloaded experience. |
| **More options: World** | **Genre**, **Setting**, **Tone**, **Difficulty**, **Combat** (**Turn-Based**, **Tactical** or **Narrated**, see [Combat](combat.md)), the boss and companion options, **Content rating**, **Story style**, **Violence**, **Content boundaries** and **Language**. Every new game plays on **MRPG** (Marinara RPG) classes (see [MRPG classes](mrpg-classes.md)). When a ruleset is installed, a **Rules** choice appears (see [Choose rules](#choose-rules)). |
| **More options: Game Master** | **Game Master** (**Standalone GM** or a character card), **GM intro message** (see [The GM intro message](#the-gm-intro-message)) and optional **Preferences**. |
| **More options: the rest** | **Lorebooks** the GM treats as canon (a lorebook is a set of background world facts, see [Lorebooks](../lorebooks/overview.md)). **Features**: **Quick Time Events**, **Enable agents** with a card for each downloaded agent (**Illustrator**, **Music DJ**, **Lorebook Keeper**), **Game Audio**, **Custom HUD Widgets**, **Start Muted** and **Adjust Game Assets for this Game**. **GM instructions**: **Game presentation** and the **GM Prompt**. |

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
| Content rating (sexual content only) | SFW | **SFW** or **NSFW**. Covers sexual content only. NSFW permits it, it does not force it. |
| Story style | Standard | **Gentle** is a lower-stress GM. See [Story style, violence and content boundaries](#story-style-violence-and-content-boundaries). |
| Violence | Serious (SFW) or Graphic (NSFW) | **Mild**, **Serious** or **Graphic**. Set apart from the content rating. |
| Content boundaries | None | Subjects the GM keeps out of the story. |
| Language | English | All in-game text is written in this language. |
| Game Master | Standalone GM | **Character GM** uses one of your character cards as the GM. |
| Scene effects model | Built-in model | Only once you download it. Until then the default is **Skip - use inline tags from GM**. |
| Enable agents | Off | Shown once you download an agent. Turn on to see the agent cards. |
| Illustrator | Off | Needs the Illustrator agent and an image connection. |
| Music DJ | Off | Needs Spotify or a local music folder. |
| Custom HUD Widgets | On | The model designs status widgets for the new world. |
| Quick Time Events | On | Turn off for screen-reader or untimed play. |
| Start Muted | Off | Begins the game with all audio muted. |
| Game presentation | Standard | See below. |

### Story style, violence and content boundaries

The **World** part has four settings that decide what the story may contain and how hard it hits. They sit together under **Content rating**. You can change all of them except the content rating after the game starts. See [Change them during a game](#change-them-during-a-game).

| Setting | What it decides |
| --- | --- |
| **Content rating** | **SFW**: a story for a general audience. Romance and affection stay at hand-holding, hugs and kisses, and sex scenes fade to black. **NSFW**: sex scenes can be written explicitly. It decides nothing else. |
| **Story style** | **Standard**: mistakes and bad luck land with real consequences. **Gentle**: real challenges, but setbacks do not escalate to punishment or trauma. |
| **Violence** | **Mild**, **Serious** or **Graphic**: how violence is shown. It starts at **Serious** for SFW and **Graphic** for NSFW, which is what each rating always meant. |
| **Content boundaries** | Subjects you never want in the story, one per line, such as `harm to animals`. |

#### The Gentle story style

Choose **Gentle** if you want to enjoy the story and its characters without the GM punishing every slip. With **Gentle**:

- Setbacks cost time, face, resources or a detour. The GM does not answer them with injury, humiliation, the loss of someone you care about, or trauma you did not steer toward.
- The GM calls for a skill check only when your character's own skill or choice matters. It never rolls against something your character cannot control, such as a disability, a condition, their body or their background. See [Skill checks in a Gentle game](dice-and-skill-checks.md#skill-checks-in-a-gentle-game).
- The world is planned with warmth: arcs grow from hopes and relationships as much as from wounds, and twists surprise you instead of betraying you.

**Gentle** replaces the built-in GM instructions only. If you wrote your own **GM Prompt**, the GM keeps your text. Combat, damage and the difficulty setting work the same in both styles.

#### Content boundaries

Write one subject per line, up to 40 subjects and 2,000 characters in all. Anything past either limit is left out. The GM treats each one as a hard limit, above the rating, the tone, any character's personality and the plot. It does not bring them up, use them as a threat, twist or backstory, or hint at them. If you bring one up yourself, the GM keeps it brief and moves on. Boundaries work in both story styles and at both ratings, and your own rating guidelines cannot remove them.

> **Note:** The story is written by an AI model, so Marinara cannot guarantee that a listed subject never appears. If one slips in, swipe or edit the reply.

#### Edit the rating guidelines

Under the rating buttons, expand **Edit rating guidelines** to see the text the GM receives for the chosen rating, violence and story style. Edit it to set your own content rules for this game, or click **Reset to default** to go back to the built-in text. While you leave it unchanged, it follows the rating, violence and style you pick.

#### Change them during a game

Open **Chat settings → Prompt preset**. For a game, this section also has **Story style**, **Violence**, **Content boundaries** and **Rating guidelines**. Changes apply from the next turn. The content rating itself is fixed once the game is created.

A prompt preset can also carry a story style, violence level and boundaries, so you can reuse them in every game. See [Game story settings](../prompts/presets.md#game-story-settings).

### Choose rules

**Rules** appears only for a new game and only when at least one ruleset is installed. **Marinara's own rules** is the default: the built-in d20 checks and the six-attribute sheet. A ruleset such as **5e (SRD 5.1)** replaces them with a tabletop system's own checks and character sheet, and may fight battles by its own rules too. The setup page shows what each ruleset covers. The choice is fixed once the game is created. See [Playing with a Ruleset](rulesets.md).

### The GM intro message

**GM intro message** (under **Party**) decides how the game opens:

- **None** (default): the GM opens the game as it sees fit.
- **Defined**: type the first message exactly as it should read. The game opens with this text, and regenerating gives the same text.
- **Guided**: describe how the opening should go, such as where it starts and who is there. The GM writes the opening from it.

The text can be up to 8,000 characters. It cannot contain double curly braces, and **Guided** text cannot contain square brackets either. The field tells you when the text cannot be used. A world's story can set its own intro. The field then shows it as locked and you cannot change it.

### Storyboard Optimized

Under **More options → GM instructions**, **Game presentation** can be **Standard** or **Storyboard Optimized**. **Storyboard Optimized** uses the Storyboard Game Prompt, which shapes GM turns into filmable visual beats. It does not download or turn on the Storyboard agent, turn on image or video generation, or change your accounts. After the game is created, set those up under **Chat settings → Agents → Storyboards**.

The **GM Prompt** editor previews the prompt for the selected presentation. If you leave the text unchanged, the built-in preset stays selected. If you edit it, your text overrides the preset.

An alternative single-shot anime setup stays available after setup: choose **Anime Episode Director** for the Animation Planner and **Anime Game Video** for the Storyboard video prompt.

## Play your first turn

Type what your character does or says and send it. The GM replies, updates the world and may call for a dice roll or start a fight.

The speech-bubble button next to the attach-files button (tooltip **Choose who to address**) sets who gets your message:

| Mode | What it does |
| --- | --- |
| Default | Your message goes into the scene as an action or line of dialogue. The GM and your party respond in the story. |
| **Talk to Party** | Adds a `[To the party]` marker and speaks to your companions. Only shown when your party is not empty. |
| **Talk to GM** | Adds a `[To the GM]` marker and asks the GM out of character, for example "Does my character know about the temple?". |

The active mode shows **On** in the menu. Click the same entry again to turn it off.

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
| **Session** | The session number and status. **Checkpoints** returns to an earlier moment (see [How your game saves](sessions-and-saves.md#how-your-game-saves)). **End Session**, or **New Session** once the session is over. For a storyboard background, also replay, play/pause and mute. With a map open, **Show the map** or **Show the overworld** switches the view. |
| **Volume** | **Master**, **Music**, **Sound Effects**, **TTS** and **Ambient** volume. |
| **Game tools** | **Game Assets** (scene media and the Asset Browser, see [Game Assets](game-assets.md)), **Edit game data** (see [Editing game data by hand](sessions-and-saves.md#editing-game-data-by-hand)) and **Narration & playback settings**, which opens **Settings → Game**. Then **Retry turn**, **Retry scene analysis**, **Retry Music DJ** (when Music DJ plays the music) and **Retry asset images**. |

When the game is linked to a Conversation, a **Connected chat** control switches between them. See [Connected Chats](../chats/connected-chats.md#switching-between-connected-chats).

### In the classic layout

On a computer, the controls open from buttons near the top right of the chat. On a phone, find them in the movable **Chat tools** three-dot menu. A tablet follows how you hold it: turned sideways it uses the computer layout and its buttons, and held upright it uses the phone layout and the **Chat tools** menu.

| Control | What it holds |
| --- | --- |
| **Game controls** (game controller) | **Retry turn**, **Retry scene analysis**, **Retry Music DJ** (when Music DJ plays the music) and **Retry asset images**. For a storyboard background, also replay, play/pause and mute. **Edit game data** fixes saved data by hand (see [Editing game data by hand](sessions-and-saves.md#editing-game-data-by-hand)). **Checkpoints** returns to an earlier moment (see [How your game saves](sessions-and-saves.md#how-your-game-saves)). |
| **Session** (feather) | Session history, the journal and session controls. See [Game Mode: Sessions and Saves](sessions-and-saves.md). |
| **Volume** (speaker) | **Master**, **Music**, **Sound Effects**, **TTS** and **Ambient** volume. |
| **Game Assets** (folder) | Scene media and the Asset Browser. See [Game Assets](game-assets.md). |
| **Connected chat** | Shown when the game is linked to a Conversation. See [Connected Chats](../chats/connected-chats.md#switching-between-connected-chats). |

Choose a tool to open it in a movable window on a computer, or a full-width panel on a phone. On a computer, drag a tool's button to move it. On a phone, move the three-dot menu, or unlock it to reorder the tools inside. See [Control windows and their buttons](../chats/chat-settings.md#control-windows-and-their-buttons).

You can also keep a control inside **Chat settings**. Open the control's window and choose **Put back in Chat settings**. It then appears there as an expandable section, and its pop-out button makes it a window again. Each game saves your choice. **Reset view** restores the starting arrangement.

**Character Profiles** stays outside Chat tools on computers and phones. Drag its portrait button where you want it, then open it to choose a party member and view or edit their sheet. On phones, **Map** also has its own movable button. Both follow your chat widget style, save their positions for this game and can be locked from their open window.

## Choosing a model

World generation is the hardest part of Game Mode. It asks the model for one long, strict JSON document (a text format that must be exact or the game cannot read it) with no missing fields. A model that chats well can still fail this step.

- For world generation, use a capable, current top-tier model on a paid account. As of 2026, players report good results from the flagship tiers of the major providers, such as Anthropic Claude, OpenAI GPT and Google Gemini. Model names change often, so treat these as examples, not a fixed list.
- The cheapest models we recommend, both tested in play as of October 31, 2026, are DeepSeek V4 Flash and Claude Haiku 5.5.
- For later turns you can sometimes use a cheaper model, because turns need narration, not strict JSON. If the GM forgets NPCs or contradicts earlier details, move back to a stronger model.
- Avoid free or auto-routing models for world generation. They can route to a small model that cannot produce valid JSON. Small open-weight models usually fail too.

For the full parameter reference, see [Generation Parameters](../prompts/generation-parameters.md).

## What a turn costs

Game Mode makes three kinds of AI request:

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

Agents are optional AI helpers that run alongside the GM. They make extra requests, so they add cost. To use them, open **Chat settings → Agents** during play and turn on **Enable agents**. Two are useful in Game Mode:

- **Game Session Keeper** helps keep continuity across sessions.
- **Music DJ** picks background music.

**Review agent outputs** lets you check what an agent produced. See [Agents: AI Helpers for Your Chats](../agents/agents-overview.md).

## Troubleshooting

### World generation fails with a JSON or 422 error

The model most likely could not produce the full JSON. Try these in order.

1. Check which model the GM uses. If it is a free or auto-routing model, switch to a capable paid one.
2. Try again. Some failures happen once.
3. Shorten a long setting or preferences field. Long input leaves less room for the JSON.

If a call almost worked, Marinara offers a **Repair JSON** window. For world setup and ending a session it first offers **Try again**; **Fix the reply by hand** opens the model's raw output in a line-numbered editor. A status line says whether the JSON is valid or shows the parse error. For world setup it also lists any fields the game still needs (such as `storyArc` or `worldOverview`) before you apply. Click **Format** to tidy JSON that reads, then **Apply Repaired JSON** to use your fix without paying for a retry. **Repair JSON** also appears for session summaries and other structured calls. For more fixes, see [Troubleshooting Marinara Engine](../TROUBLESHOOTING.md).

### The GM narrates cheerfully although you chose a dark tone

Check that the game's **Story style** is **Standard**: **Gentle** keeps setbacks light on purpose (see [The Gentle story style](#the-gentle-story-style)). Some models stay upbeat. Add a clear instruction in the setup's **Preferences** field, such as "keep narration grim, do not soften failures". Or switch to a model whose default voice fits the tone.

### The model declines a turn

A toast says **The model declined this request** when the model refused to write the turn. Some models refuse on certain wording in a game's rating guidelines, a preset or a character card. Try these in order:

1. Retry the turn. Some refusals happen once.
2. If you edited the rating guidelines, open **Chat settings → Prompt preset** and reset **Rating guidelines** to the built-in text.
3. Try another model for this game.

## Where each topic lives

- [Game Mode: Combat](combat.md): encounters, the action menu, damage math and quick-time events.
- [Game Mode: MRPG Classes](mrpg-classes.md): choosing classes, stats, levels and promotions, the class sheet, shared games, and moving a Legacy game over.
- [Game Mode: Party and NPCs](party-and-npcs.md): Character Profiles, sheets and the Adventure Journal.
- [Game Mode: Sessions and Saves](sessions-and-saves.md): ending and starting sessions, history and checkpoints.
- [Game Mode: Map, Time, and Weather](map-time-weather.md): map views, the clock, weather and morale.
- [Game Mode: Dice and Skill Checks](dice-and-skill-checks.md): the dice menu and skill-check rules.
- [Game Mode: HUD Widgets](hud-widgets.md): the on-screen status widgets.
- [Game Assets](game-assets.md): the music, sound, sprite and background library.
- [Storyboard Agent Guide](storyboard.md): Storyboards for Game Mode and Roleplay.
- [Roleplay Mode: Getting Started](../roleplay/getting-started.md): Author's Notes work the same way here.
