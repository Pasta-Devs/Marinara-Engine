# Roleplay: Playing by a Ruleset

A Roleplay chat can play by a tabletop ruleset, the same kind Game mode uses. The narrator asks for a check when something uncertain happens, Marinara rolls the dice from the character's sheet, and the reply describes the result of the roll. Use this when you want real dice and a character sheet in a roleplay without starting a Game mode game.

Any ruleset you have installed for Game mode works, such as 5e (SRD 5.1), and so do the sheets you already made for it in the character and persona editors.

## Turn on a ruleset for a chat

Before you start: install a ruleset. See [Get a ruleset](../game/rulesets.md#get-a-ruleset).

1. Open the Roleplay chat.
2. Open **Chat settings** and find the **Ruleset** section.
3. Pick a ruleset from the list. It shows the rulesets you have installed.
4. Marinara gives each member of the chat a sheet and says how many it added. Each member is listed under the ruleset.

Each member gets a copy of their sheet for that ruleset from the character or persona editor (see [Ruleset sheets](../characters/colors-and-stats.md#ruleset-sheets)). A member without one gets a blank sheet, marked **blank sheet** in the list, to build in the chat. Your persona comes first. Changes you make in the chat apply only to that chat. They are never copied back to the character or persona.

If it did not work: an imported ruleset needs **Allow custom agent imports** turned on. See [Get a ruleset](../game/rulesets.md#get-a-ruleset).

### Build a blank sheet

1. In the **Ruleset** section, click **Build sheet** beside the member.
2. The character sheet opens in the sheet editor. Where the ruleset has a guided builder, it opens on that first, the same as in Game mode and the character editor.
3. Make your choices and click **Save sheet**.

### Add a sheet for a new member

When a character joins the chat later, click **Add missing sheets**. Members who already have a sheet keep it.

### Remove a sheet

You can remove the sheet of a member who shouldn't have one, such as a narrator card.

1. In the **Ruleset** section, click the bin icon beside the member.
2. Click **Remove sheet**.

The chat remembers that you removed the sheet, so **Add missing sheets** and a newer version of the ruleset do not give that member a new one. To give them a sheet again, click their button after **No sheet:**, such as **Give Mira a sheet**.

### Change or turn off the ruleset

- Pick **None** to stop playing by the ruleset. The sheets are kept, so if you pick the same ruleset again, you continue where you left off.
- Picking a different ruleset resets every sheet, because a sheet made for one ruleset does not work with another.

## Checks in play

You write your turn as usual. When your character tries something that might fail and the outcome matters, the narrator asks for a check instead of deciding the result. Marinara rolls the dice using the sheet, and the narrator then describes the result.

The finished message shows a dice card where the check happened, with the skill, the difficulty, the dice and **Success** or **Failure**. Ordinary actions that cannot fail get no check.

> **Tip:** Some models ignore the instruction to ask for checks and decide outcomes themselves. If no checks appear, try a stronger model for the chat's **Connection**.

Checks are not rolled for **Impersonate** turns. A multiplayer room cannot play by a ruleset.

## Use the character sheets

Click **Open sheet** beside a member in the **Ruleset** section. The scroll button at the top of the tracker panel opens your persona's sheet. The sheet is the same one Game mode shows, with the same **−** and **+** buttons and **Edit ruleset sheet**. See [The ruleset sheet](../game/rulesets.md#the-ruleset-sheet) and [Edit the ruleset sheet](../game/rulesets.md#edit-the-ruleset-sheet). A change is saved with the current message, so each swipe and branch keeps its own values.

The narrator reads the sheets on every turn and changes them with sheet commands in its reply, which Marinara applies and hides from the message. To rest, say so in your turn, such as "we take a long rest". The narrator records the rest, and the sheets recover whatever the ruleset says a rest restores. You can also click one of the rest buttons on a sheet.

## Make your own ruleset

The ruleset builder makes a small ruleset from a form, for a system Marinara does not have. It opens from this chat's **Chat settings → Ruleset** section: click **New ruleset…**. A ruleset you make works in Roleplay and in Game mode. In a chat with no ruleset, the new one is turned on.

<a id="lay-out-the-sheet"></a>
<a id="tell-the-narrator-about-your-rules"></a>

For the steps, the dice choices, [the sheet layout](../game/rulesets.md#lay-out-the-sheet) and [the narrator prompts](../game/rulesets.md#tell-the-narrator-about-your-rules), see [Make your own ruleset](../game/rulesets.md#make-your-own-ruleset).

<a id="change-a-ruleset-you-made"></a>

To change a ruleset you made, turn it on for a chat and click **Edit ruleset** in **Chat settings → Ruleset**. The chat moves to the new version and keeps every sheet. See [Change a ruleset you made](../game/rulesets.md#change-a-ruleset-you-made).

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| **This chat's ruleset is not installed here, so its checks and sheets are paused.** | Install the ruleset again, or pick another one. |
| The narrator never asks for checks. | Use a stronger model for the chat. Some models skip the check instruction. |
| A new character has no sheet. | Click **Add missing sheets**. |

## Related guides

- [Game Mode: Playing with a Ruleset](../game/rulesets.md)
- [Dice and Skill Checks](../game/dice-and-skill-checks.md)
- [Roleplay Mode: Getting Started](getting-started.md)
