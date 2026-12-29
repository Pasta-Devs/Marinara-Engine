# Group Chats and Group Conversations

A group chat is any Conversation or Roleplay chat with two or more characters. Game mode has its own party system instead.

There is no separate "group chat" button. A chat becomes a group chat when you add a second character. A group chat is not a **Folder** (a saved list of characters you can reuse) and not a **Chat branch** (an alternate version of one chat).

## Create a group chat

1. Start a new chat in the mode you want: **Conversation** or **Roleplay** on the Home screen, or **New** in the **Chats** list.
2. The setup page opens. Under **Who**, open the character field (**Messaging** in Conversation, **Characters** in Roleplay), search, and click a character to add it.
3. Add a second character the same way, then click **Done**.
4. Click **Start** to open the chat.

In Conversation, the label above the field reads **Who do you want to message?**, and **Group chat · N members** once you pick a second character. If you do not rename the chat, Marinara names it after the characters, such as "Alice, Bob, Carol".

There is no fixed limit on characters. More characters mean a longer prompt and a higher cost per reply, so add only the characters the scene needs.

To add a whole Folder at once, click **Add all** on the folder's row in the picker. Characters already in the chat are skipped. See [Organizing Your Character Library](../characters/library-organization.md). The **Add a random character** row adds one random character who is not already in the chat.

## Manage members

Open **Chat settings** and find the **Characters** section. It is not in Game mode. Each member row has an avatar, a name, a drag handle, an eye icon and a trash icon.

| To do this | Do this |
| --- | --- |
| Add a character | Click **Add character** and search. |
| Add a Folder | Click **Add character**, then **Add all** on the folder row. |
| Change several at once | Click **Add character**. Members already in the chat are checked. Click a name to add or remove it. |
| Open a member's full card | Click the member's name (**Open character card**). **Chat settings** closes and the card opens. |
| Remove a character | Click the trash icon (**Remove from chat**). |
| Reorder | Drag the handle (**Drag to reorder**). In **Sequential** order, characters reply in this order. |
| Turn off for a while | Click the eye (**Disable in chat**). Click again to turn on (**Enable in chat**). |

A disabled character stays in the list but is left out of every reply. Their card is not sent to the model and they cannot be picked to speak. If you disable every character, Marinara treats all of them as active so a reply is never empty. This setting is saved per chat and does not affect other chats. In a Merged Roleplay group, [Automate active characters](#automate-active-characters-merged-only) can set it for you.

## Choose who speaks

Open **Chat settings → Group chat**. The section appears only when the chat has two or more characters. Both modes use the same **Mode** toggle.

- One reply voices every character. It is **Merged (narrator)** in Roleplay and **Grouped** in Conversation. This is the default. In Roleplay, the narrator is a voice that describes the scene, and it is part of the same reply.
- **Individual** gives each character their own reply.

Switching the mode changes only the replies written after it. A reply written as the **narrator** keeps that label and its avatars, and a reply written by one character keeps that character's name. Adding a character to a one-on-one chat works the same way: the replies from before keep their character's name, and a greeting you add with **Choose a greeting** is shown as that character's. Merged replies made before version 2.5.2 do not record that the narrator spoke, so **Individual** shows them under the first character's name. To correct a single reply, use [Change speaker](messages.md#change-who-said-a-message).

In Conversation, switching to **Individual** shows a warning, **Individual replies can use many tokens**. Each responding character uses a separate model request, and large groups with autonomous messaging use tokens quickly.

### Color dialogue (Roleplay, Merged only)

**Color dialogue** is off by default. When on, each character's lines use that character's own colors from the **Colors** section of the character editor. In a Conversation group, lines are colored by speaker automatically and there is no toggle.

### Response order (Individual only)

When **Mode** is **Individual**, **Response order** appears. **Sequential** is the default.

| Order | What happens |
| --- | --- |
| **Sequential** | Characters reply in turn, in the **Characters** list order. In Conversation, characters who are offline are skipped. |
| **Smart** | A short hidden model call picks who replies next, usually one character. An `@Alice` mention in your message overrides it. In Conversation it uses the conversation, schedule status and talkativeness. |
| **Manual** | Nobody replies on their own. In Roleplay, use the **Trigger response** picker. In Conversation, `@mention` one or more characters or use the picker. |

With **Smart** order, the model can queue several characters. Only the first replies right away. Use the **Trigger response** picker, or send an empty message, to generate the next queued character.

If you chose a [Decision model](../connections/decision-models.md), you can turn on **Also use it to pick who speaks when Response order is Smart** under it. Smart order then asks for a yes-or-no score for each candidate.

- The questions share the last five messages and a roster with each candidate's name, status, activity, talkativeness and a short personality excerpt. A hosted service receives that roster too. See [What the model sees](../connections/decision-models.md#what-the-model-sees).
- Speed and cost depend on the model and the candidate count.
- In Roleplay, Marinara picks the most likely speaker. In Conversation, everyone with a reason replies, most likely first. The character who just spoke waits if someone else has a reason to answer.
- If the decision model gives no answer, Smart order makes its usual model call.

In Roleplay **Individual** mode with **Smart** or **Manual** order, the picker's first option is **Smart**, marked with a people icon. It asks the model to choose the next speaker for that one reply. Your saved order stays unchanged.

### Trigger a reply by hand

Use the **Trigger response** picker to choose a speaker. It is a button beside **Send**, labeled **Trigger character response**, on a computer and on a phone. To name a speaker in your message, type `@` and the character name. An autocomplete list appears.

### More Individual settings

- **Add turn to prompt** is on by default. It adds a short instruction naming which character should reply.
- **Name prefix history** (Roleplay only) is off by default. It changes how past messages are labeled with speaker names. Leave it off unless a character keeps mixing up who said what.
- **Others' Public summaries** (Roleplay only) is off by default. Each character gets only their own character card, so they know the others only from what happens in the chat. Turn this on to add the other active characters' **Public summary** text to each character's turn: what anyone in the scene could know about them, without their secrets. Characters with an empty public summary, and inactive characters, are left out. Marinara adds these texts right after the first system message. If your preset has an **Others' Public summaries** marker, they are added where the marker is. To write one, see [Card tab](../characters/creating-and-editing-characters.md#card). For the marker, see [Prompt presets](../prompts/presets.md).

In Roleplay Individual mode, each character's turn sends only its own character card, with its example dialogue, depth prompt, and post-history instructions. The lorebook entries that apply to that character, the Author's Note, and preset sections stay whole, even when they describe another character, so use them for what every character should know. To give the characters another member's card, put that member's card ID macro in a preset section. This needs a chat with a prompt preset. See [Reference another card by its ID](../prompts/macros.md#reference-another-card-by-its-id).

In Conversation Individual mode, each turn also leaves out text marked as another character's, such as a lorebook entry wrapped in `<Bob>` tags, and copies of another character's card text.

### Chat scenario override (Roleplay)

**Chat scenario override** gives the whole group one shared scenario. Text in the box replaces each character's own scenario in the prompt. An empty box leaves each scenario as it is. There is no switch. To edit in a larger window, click the expand icon (**Expand editor**, titled **Chat scenario override**). This text applies only to this chat and is not saved in chat setups.

A Roleplay chat with one character has the same box in **Chat settings → Chat scenario override**. Use it when you want the same character in a different situation without changing the card.

### Character exchanges (Conversation)

In a Conversation group chat, **Character exchanges** (**Chat settings → Autonomous messaging**) lets the characters talk to each other, not only to you. It is off by default. See [Let group characters talk to each other](../conversation/schedules.md#let-group-characters-talk-to-each-other).

## Settings and defaults

| Setting | Where | Default |
| --- | --- | --- |
| **Mode** | Group chat section | **Merged (narrator)** in Roleplay, **Grouped** in Conversation |
| **Color dialogue** | Roleplay, Merged | Off |
| **Automate active characters** | Roleplay, Merged | Off |
| **Response order** | Individual | Sequential |
| **Add turn to prompt** | Individual | On |
| **Name prefix history** | Roleplay, Individual | Off |
| **Others' Public summaries** | Roleplay, Individual | Off |
| **Chat scenario override** | Roleplay | Empty |
| **Character exchanges** | Conversation, Autonomous messaging | Off |

Chat setups save these, except **Chat scenario override** and automation pins. See [Chat Setups](settings-profiles.md).

## Reference

<a id="automate-active-characters-roleplay-merged-only"></a>

### Automate active characters (Merged only)

In Merged mode every active character's card is in the prompt on every reply. In Roleplay, **Automate active characters** can turn cards on and off for you, so a big cast does not fill the context. It has three options and is **Off** by default.

| Option | What it does |
| --- | --- |
| **Off** | You choose who is active with the eye toggles. |
| **Decision model** | Before each reply, your [Decision model](../connections/decision-models.md) answers one yes-or-no question per character: is this character in the scene the reply continues, or entering it? A character who is only mentioned or remembered stays off. |
| **Character Tracker** | The [Character Tracker](../agents/built-in-agents.md#character-tracker)'s present characters from the last reply determine who is active. It needs no extra model call but is one turn behind: a character who enters the scene now is turned on for the next reply. |

A hint under the setting tells you when something is missing: no decision model chosen, the Character Tracker off in this chat, or a tracker that runs manually, which changes the list only after you run it.

- **Pins.** While automation is on, each character row shows a pin left of its eye. Click it to pin the character in their current state, on or off, so automation doesn't change it. Toggling an eye by hand pins that character too. Click a pin again to unpin. Turning automation **Off** clears every pin.
- **The narrator stays active.** The appointed narrator is never turned off.
- **The list stays if there is no answer.** In **Decision model** mode, if the model gives no answer, the Character Tracker's last scene is used when there is one. This also covers a model that thinks first, unless **Also gate agents that run before the reply** is on, and a cast too big for the decision model's input. With no answer from either, the list stays as it is.
- **At least one character stays active.** A result that would turn everyone off is ignored.
- **A Character activity agent takes priority.** If the chat has a custom agent with the **Character activity** result type, that agent controls who is active.

The Character Tracker writes its own name for each character. Marinara matches it to a card by card id, then name, then the **Other names** in the card's **Details** section. If the tracker names none of the chat's characters, the current list is kept. Automation runs before every reply, swipe and regenerate, and skips **Continue** and impersonation. The setting is saved in chat setups. Pins apply only to the current chat.

## Related guides

- [Conversation Mode: Getting Started](../conversation/getting-started.md): Autonomous messaging and schedules.
- [Organizing Your Character Library](../characters/library-organization.md): make the Folders you add from.
- [Chat Settings Overview](chat-settings.md): the **Characters** and **Group chat** sections.
- [Decision Models](../connections/decision-models.md): the model behind **Automate active characters**.
