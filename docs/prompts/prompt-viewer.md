# AIO: All-in-one prompt viewer

AIO puts a preset, lorebooks, characters and a persona side by side and shows the prompt they build, in the order Marinara sends it. Click any piece to edit it in place. Your edits save to the real preset, lorebook, card or persona, so the other editors show them straight away.

It began as kolache's AIO Prompt Viewer and Editor extension and is now part of the new layout. It used to be called the Prompt viewer.

## Opening it

- **Computer:** the AIO button (🥞) in the top bar, right after Search.
- **Phone or tablet:** tap the tab count in the top bar to open All Tabs, then the AIO button (🥞) beside **+**.
- **Anywhere:** open Search and type `aio` (`prompt viewer` and `inspect` find it too).

It opens in its own tab. Opened while a chat is open, it starts from that chat: its preset, the lorebooks it reads (added in its settings, its characters' and persona's, and global ones), its characters and its persona, with constant lorebook entries ticked. The title bar names the chat. Your picks stay until you open AIO from another chat. To look at a different chat without opening it, pick it under **Sources › Chat**: its sources fill in and **Inspect** shows what it sends. **No chat** gives a free preview (several characters make a group there), and **Open chat** follows the chat open in the app again. Switching to another tab keeps your picks and any unsaved edit; closing the tab asks first if an edit is unsaved.

## The three columns

| Column      | What it is for                                                                                                                                                                                                                                                                   |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sources** | Pick the chat to follow, then a preset, one or more lorebooks, a character (or several for a group) and a persona. Tick lorebook entries or folders to pull them into the prompt. **+** makes a new one; the pencil opens its settings.                                          |
| **Prompt**  | Everything you picked, in the order the engine assembles it: preset sections, lorebook entries at their positions and depths, the character and persona in their markers. **Validate** looks for unclosed XML tags and broken `{{macros}}`. Drag sections to reorder the preset. |
| **Editor**  | The fields of the piece you clicked. **Save** writes it back; **Revert** drops the edit.                                                                                                                                                                                         |

On a phone, or a tablet held upright, the columns sit behind a **Sources / Prompt / Editor** switch, and clicking a block takes you to the Editor.

## Inspect, Summaries and Settings

The buttons at the top of the page open these inside the page; **Back** returns to the columns.

- **Inspect** shows the prompt as it would be sent to the model. With a chat open, **Include history** asks the engine for the exact prompt (macros resolved, history trimmed to fit); **Omit history** shows the structure with a placeholder for the chat. Copy it as text or as the JSON messages list. Each message is labelled with its role, and a line above them splits the estimated tokens by role. The estimate is the same one the Prompt column and **Peek prompt** use; a reply's "tokens sent" is the provider's own count, so it can differ. With **Include history**, a **Settings sent** line lists the generation settings the request would carry (temperature, top P, max output tokens, reasoning and so on); a setting whose Send switch is off in **Advanced parameters** is left out, as it is from the real request. For the split by part (character, lorebook entries, history), open a reply's ⋯ menu > **Peek prompt**.
- **Summaries** exports every chat summary in your library as Markdown or JSON, including disabled entries. No chat needs to be open.
- **Settings** sets what Inspect does with history, how many turns a chat without a connection shows, which badges the Prompt column shows, and the Inspect colours.

## What it does not show

- Agents are left out of the Prompt column; Inspect includes them, because it asks the engine.
- Chat history, summaries, dialogue examples and agent data are placeholders in the Prompt column: their content only exists when a chat runs.
- A group's per-turn behaviour (who replies, "Respond only as…") is described, not built, until a chat is open.
