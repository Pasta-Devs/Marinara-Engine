# Group Chats and Group Conversations

A group chat is any Conversation or Roleplay chat with two or more characters. This guide shows how to create one, manage its members and choose who speaks. Game Mode has its own party system and is not covered here.

There is no separate "group chat" button. A chat becomes a group chat when you add a second character. A group chat is not a **Folder** (a saved list of characters you can reuse) and not a **Chat Branch** (an alternate version of one chat).

## Create a group chat

1. Start a new chat in the mode you want: **Conversation** or **Roleplay** on the Home screen, or **New** in the **Chats** list.
2. The setup page opens. Under **Who**, open the character field (**Messaging** in Conversation, **Characters** in Roleplay), search, and click a character to add it.
3. Add a second character the same way, then click **Done**.
4. Click **Start** to open the chat.

The label above the picker changes. In Conversation it reads **Group Chat** and the member count. In Roleplay it reads **Characters** and the count. If you do not rename the chat, Marinara names it after the characters, such as "Alice, Bob, Carol".

There is no fixed limit on characters. More characters mean a longer prompt and a higher cost per reply, so add only the characters the scene needs.

To add a whole Folder at once, open **Add from Folder** in the same step, pick a Folder, and click **Add**. Characters already in the chat are skipped. The control appears only if you have at least one Folder. See [Organizing Your Character Library](../characters/library-organization.md). The **Add a random character** row adds one random character who is not already in the chat.

## Manage members

Open **Chat settings** and find the **Characters** section. It is not in Game Mode. Each member row has an avatar, a name, a drag handle, an eye icon and a trash icon.

| To do this | Do this |
| --- | --- |
| Add a character | Click **Add character** and search. |
| Add a Folder | Click **Add character**, then **Add all** on the folder row. |
| Change several at once | Click **Add character**. Members already in the chat are checked. Click a name to add or remove it. |
| Open a member's full card | Click the member's name (**Open character card**). **Chat settings** closes and the card opens. |
| Remove a character | Click the trash icon (**Remove from chat**). |
| Reorder | Drag the handle (**Drag to reorder**). In **Sequential** order, characters reply in this order. |
| Turn off for a while | Click the eye (**Disable in chat**). Click again to turn on (**Enable in chat**). |

A disabled character stays in the list but is left out of every reply. Their card is not sent to the model and they cannot be picked to speak. If you disable every character, Marinara treats all of them as active so a reply is never empty. This is saved per chat and changes nothing elsewhere. In a Merged Roleplay group, [Automate active characters](#automate-active-characters-merged-only) can set it for you.

## Choose who speaks

Open **Chat settings → Group chat**. The section appears only when the chat has two or more characters. Both modes use the same **Mode** toggle.

- One reply voices every character. It is **Merged (Narrator)** in Roleplay and **Grouped** in Conversation. This is the default. In Roleplay, the narrator is a voice that describes the scene, and it is part of the same reply.
- **Individual** gives each character their own reply.

Switching the mode changes only the replies written after it. A reply written as the **Narrator** keeps that label and its avatars, and a reply written by one character keeps that character's name. Adding a character to a one-on-one chat works the same way: the replies from before keep their character's name, and a greeting you add with **Choose a greeting** is shown as that character's.

In Conversation, switching to **Individual** shows a warning, **Individual replies can use many tokens**. Each responding character uses a separate model request, and large groups with Autonomous messaging use tokens quickly.

### Automate active characters (Roleplay, Merged only)

This setting turns characters on and off for you in a large cast. See [Automate active characters](#automate-active-characters-merged-only) at the end of this guide.

### Color dialogue (Roleplay, Merged only)

**Color dialogue** is off by default. When on, each character's lines use that character's own colors from the **Colors** tab of the Character Editor. In a Conversation group, lines are colored by speaker automatically and there is no toggle.

### Response order (Individual only)

When **Mode** is **Individual**, **Response order** appears. **Sequential** is the default.

| Order | What happens |
| --- | --- |
| **Sequential** | Characters reply in turn, in the **Characters** list order. In Conversation, characters who are offline are skipped. |
| **Smart** | A short hidden model call picks who replies next, usually one character. An `@Alice` mention in your message overrides it. In Conversation it uses the conversation, schedule status and talkativeness. |
| **Manual** | Nobody replies on their own. In Roleplay, use the **Trigger Response** picker. In Conversation, `@mention` one or more characters or use the picker. |

With **Smart** order, the model can line up several characters. Only the first replies right away. Use the **Trigger Response** picker, or send an empty message, to generate the next queued character.

If you chose a [Decision model](../connections/decision-models.md), you can turn on **Also use it to pick who speaks in Smart response order** under it. Smart order then asks for a yes-or-no score for each candidate.

- The questions share the last five messages and a roster with each candidate's name, status, activity, talkativeness and a short personality excerpt. A hosted service receives that roster too. See [What the model sees](../connections/decision-models.md#what-the-model-sees).
- Speed and cost depend on the model and the candidate count.
- In Roleplay, Marinara picks the most likely speaker. In Conversation, everyone with a reason replies, most likely first. The character who just spoke waits if someone else has a reason to answer.
- If the Decision model gives no answer, Smart order makes its usual model call.

In Roleplay **Individual** mode with **Smart** or **Manual** order, the picker's first option is **Smart**, marked with a people icon. It asks the model to choose the next speaker for that one reply. Your saved order stays unchanged.

### Trigger a reply by hand

Use the **Trigger Response** picker to choose a speaker. It is a button beside **Send**, labeled **Trigger character response**, on a computer and on a phone. To name a speaker in text, type `@` and the character name. An autocomplete list appears.

### More Individual settings

- **Add turn to prompt** is on by default. It adds a short instruction naming which character should reply.
- **Name prefix history** (Roleplay only) is off by default. It changes how past messages are labeled with speaker names. Leave it off unless a character keeps mixing up who said what.
- **Others' Public summaries** (Roleplay only) is off by default. Each character gets only its own character card, so it knows the others only from the chat. Turn this on to add the other active characters' **Public summary** text to each character's turn: what anyone in the scene could know about them, without their secrets. Characters with an empty Public summary, and inactive characters, are left out. They go right after the first system message unless your preset has an **Others' Public summaries** marker, which puts them wherever it sits. To write one, see [Card tab](../characters/creating-and-editing-characters.md#card). For the marker, see [Prompt Presets](../prompts/presets.md).

In Roleplay Individual mode, each character's turn sends only its own character card, with its Example Dialogue, Depth Prompt, and Post-History Instructions. The lorebook entries that apply to that character, the Author's Note, and preset sections stay whole, even when they describe another character, so use them for what every character should know. To give the characters another member's card, put that member's card ID macro in a preset section. This needs a chat with a prompt preset. See [Reference another card by its ID](../prompts/macros.md#reference-another-card-by-its-id).

In Conversation Individual mode, each turn also leaves out text marked as another character's, such as a lorebook entry wrapped in `<Bob>` tags, and copies of another character's card text.

### Scenario override (Roleplay)

**Scenario override** gives the whole group one shared scenario. Text in the box replaces each character's own scenario in the prompt. An empty box leaves each scenario as it is. There is no switch. To edit in a larger window, click the expand icon (**Expand editor**, titled **Group scenario override**). This text stays with one chat and is left out of chat setups.

### Character exchanges (Conversation)

Turn on **Character exchanges** in **Chat settings → Autonomous messaging** to let the characters talk to each other, not only to you. It is off by default and appears only in a group chat. It works with or without character schedules.

- **After your message.** In an **Individual** chat, once the characters have answered you, another character answers the last one after a short pause. The more talkative a character, the more likely it is the one who answers. Up to two more replies may follow, each depending on the talkativeness of the character who answers. Sending a new message or pressing **Stop** ends it. This works with **Autonomous Messages** on or off, runs only in the chat you have open, and doesn't count toward the daily message limit. In a **Grouped** chat, the characters already talk to each other inside the one reply.
- **On their own.** Only while **Autonomous Messages** is on too. Once the chat has been quiet for a character's check-in wait, that character may start a conversation with the others. More talkative characters start more often. A character who is offline, busy, paused in the group or in a scene doesn't take part. The characters only start after you have written in the chat once.
- **How it sounds.** In a **Grouped** chat, the opening character and the others talk in one reply. In an **Individual** chat, the others answer one at a time, up to three replies per exchange. After a check-in, the others can still answer it the same way.
- **When it pauses.** After two exchanges you haven't seen, the characters wait until you open the chat. After six exchanges since your last message, they wait until you write something, whether you read them or not. Each exchange without a reply from you also makes the next one wait a little longer.
- **Limits.** Exchanges that start on their own, and replies to a check-in, share the daily message limit of autonomous messages. In an **Individual** group, exchanges and `@mention` replies never use the group's last check-in of the day.
- **Where it runs.** Exchanges that start on their own run while Marinara is open, in this chat or in the background, and on the server while no browser has Marinara open.
- **With a linked Roleplay.** When the chat follows its Roleplay's time, the characters don't start an exchange while you are playing that Roleplay.

## Settings and defaults

| Setting | Where | Default |
| --- | --- | --- |
| **Mode** | Group chat section | **Merged (Narrator)** in Roleplay, **Grouped** in Conversation |
| **Color dialogue** | Roleplay, Merged | Off |
| **Automate active characters** | Roleplay, Merged | Off |
| **Response order** | Individual | Sequential |
| **Add turn to prompt** | Individual | On |
| **Name prefix history** | Roleplay, Individual | Off |
| **Others' Public summaries** | Roleplay, Individual | Off |
| **Scenario override** | Roleplay | Empty |
| **Character exchanges** | Conversation, Autonomous messaging | Off |

Chat setups save these, except **Scenario override** and automation pins. See [Chat Setups](settings-profiles.md).

## Reference

### Automate active characters (Merged only)

In Merged mode every active character's card is in the prompt on every reply. In Roleplay, **Automate active characters** can turn cards on and off for you, so a big cast does not fill the context. It has three options and is **Off** by default.

| Option | What it does |
| --- | --- |
| **Off** | You choose who is active with the eye toggles. |
| **Decision model** | Before each reply, your [Decision model](../connections/decision-models.md) answers one yes-or-no question per character: is this character in the scene the reply continues, or entering it? A character who is only mentioned or remembered stays off. |
| **Character Tracker** | The [Character Tracker](../agents/built-in-agents.md#character-tracker)'s present characters from the last reply set who is active. It needs no extra model call but runs one turn behind: a character who walks in now is turned on for the next reply. |

A hint under the setting tells you when something is missing: no Decision model chosen, the Character Tracker off in this chat, or a tracker that runs manually, which changes the list only after you run it.

- **Pins.** While automation is on, each character row shows a pin left of its eye. Click it to pin the character as they are now, on or off, so automation leaves them alone. Toggling an eye by hand pins that character too. Click a pin again to unpin. Turning automation **Off** clears every pin.
- **The narrator stays active.** The appointed Narrator is never turned off.
- **No answer keeps the list.** In **Decision model** mode, if the model gives no answer, the Character Tracker's last scene is used when there is one. This also covers a model that thinks first, unless **Also gate agents that run before the reply** is on, and a cast too big for the Decision model's input. With no answer from either, the list stays as it is.
- **Nobody active is ignored.** A result that would turn everyone off is not applied.
- **A Character Activity agent wins.** A chat with a custom agent using the **Character activity** result type keeps that agent in charge.

The Character Tracker writes its own name for each character. Marinara matches it to a card by card id, then name, then the **Other names** in the card's **Details** section. A tracker list that names none of the chat's characters keeps the current list. Automation runs before every reply, swipe and regenerate, and skips **Continue** and impersonation. The setting is saved in chat setups. Pins stay with the one chat.
