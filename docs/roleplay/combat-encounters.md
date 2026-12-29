# Combat Encounters (Roleplay)

A combat encounter gives a Roleplay scene a turn-based battle screen with health bars, enemy and party lists, and a combat log. It is optional. A chat without it plays as normal Roleplay. Game mode has its own separate combat: see [Which combat is this?](../game/combat.md#which-combat-is-this).

## Turn on combat

An agent is a helper that runs alongside replies. The **Combat** agent adds the battle feature. It is off by default, so you turn it on per chat.

Before you start: install **Combat** from **Agents → Agent organizer**.

1. Open the chat. Open **Chat settings** with the sliders button in the chat.
2. Go to **Agents**.
3. Turn on **Enable agents** if it is off.
4. Add the **Combat** agent from the lists below the switch.

An **Encounter** button (crossed swords) now appears above the message box. Its tooltip reads **Start combat encounter**.

If it did not work: without the button, the **Combat** agent is not active in this chat. For how agents work, see [Agents: AI Helpers for Your Chats](../agents/agents-overview.md).

## Start an encounter

1. Click **Encounter**. The **Configure combat narrative** box opens. In this box you set the writing style the AI uses.
2. Choose the style for **Combat narration** (while the fight happens) and for **Summary narration** (the summary written to the chat when it ends). Both groups have the same four settings, listed below. The defaults work, so you can click **Begin combat** right away.
3. Optional: pick a **Spellbook**. A spellbook is a lorebook (a saved set of world facts) that lists the spells and abilities available in the fight. Leave it on **None** if you do not use one.
4. Click **Begin combat**. Click **Cancel** to close the box without a fight.

You see "Initializing combat encounter..." while the AI builds the enemies, your party, and their attacks and items. This can take a few seconds.

| Style control | Choices |
| --- | --- |
| Tense | **Present tense**, **Past tense** |
| Person | **First person**, **Second person**, **Third person** |
| Narration | **Omniscient**: knows everything. **Limited**: knows what one character knows. |
| Point of view | A text box for the character whose point of view the narration follows. Leave it blank for a neutral narrator. |

## Play your turn

The **Combat encounter** screen has four parts:

- **Enemies**: cards with a health bar and status effects.
- **Party**: your side. Your own character is marked **(you)**.
- **Combat log**: a record of each turn.
- **Your actions**: your buttons.

On your turn, pick an attack under **Attacks**, use an item under **Items**, or type a free action in **Custom action** and send it, for example "I kick sand into the guard's eyes".

When an action needs a target, **Select target** opens. Pick one enemy or ally, or **All enemies** for an area attack. Area-only actions skip this step.

While the AI resolves the turn, you see "Processing action..." and your buttons are locked. They unlock when the turn finishes.

If it did not work: if the AI returns data the app cannot read, a **Combat error** screen appears. Click **Close encounter** to leave the fight safely, then start a new one.

## End an encounter

- **Conclude** in the top bar ends the fight early. A box asks to confirm, then a combat summary is written to the chat.
- The **X** in the top bar closes and discards the fight, after a confirm box titled **End combat**. No summary is written.
- When one side wins, a banner shows **VICTORY**, **DEFEAT**, **FLED** or **INTERRUPTED**. A summary is written to the chat in your **Summary narration** style. When it is ready, click **Close combat window**.

If the summary fails, the button reads **Close anyway**. Click it to return to the scene without a summary.

## Let characters start a fight

Turn on the **Combat** command to let a character start a fight with `[combat]` when the scene turns to combat. See [Let characters start a fight](commands.md#let-characters-start-a-fight).

## How it differs from Game mode combat

- You start a Roleplay encounter with **Encounter**, or a character starts one with the **Combat** command. In Game mode, the Game Master starts combat when the story calls for it.
- Roleplay combat needs the **Combat** agent. Game mode combat does not.
- The two systems use different battle screens.

## Related guides

- [Roleplay Mode: Getting Started](getting-started.md)
- [Roleplay Commands](commands.md)
- [Agents: AI Helpers for Your Chats](../agents/agents-overview.md)
- [Downloadable Agents Reference](../agents/built-in-agents.md)
- [Game mode combat](../game/combat.md)
