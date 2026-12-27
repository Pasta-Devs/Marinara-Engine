# Connecting a Conversation to a Roleplay or Game

Link a Conversation chat to a Roleplay or Game chat so the two share context. With a Roleplay, you choose what the Conversation is: a place to talk about the story out of character (OOC), or your text messages with the characters inside it.

The **Connected Chats** section of **Chat Settings** holds two different features. A **Connected Chats** link is one-to-one and you set it up by hand. **Cross-Chat Awareness** needs no link: it lets a character remember its other Conversation chats. See [Cross-Chat Awareness](#cross-chat-awareness).

## How a link works

A link joins one Conversation to one Roleplay or Game chat. Each chat can have only one link at a time.

- On every turn, the Conversation automatically reads the linked story chat's recent messages, along with its current scene from the World State tracker (location, time, date, weather). For a Roleplay, [Story details](#story-details) also shares details about its characters, and lets you turn off both the scene and the characters.
- Characters pass information the other way with commands. See [Passing information across the link](#passing-information-across-the-link). When the link is part of a Roleplay's story, your new texts also join that story. Otherwise the story chat does not read the Conversation back.

## Linking a Conversation to a Roleplay or Game chat

Before you start: have both chats ready. See [Managing Your Chat List](managing-chats.md).

1. Open the Conversation chat and open **Chat Settings**. See [Chat Settings](chat-settings.md).
2. Open the **Connected Chats** section.
3. Click **Link to Roleplay or Game**.
4. Search for the chat in the picker, then click it.

The section then shows the linked chat's name and mode, with a small unlink button. Click the name to open that chat. For a Roleplay, it also asks [what the Conversation is](#out-of-character-or-part-of-the-story).

If it did not work: only chats that are not already linked appear in the picker. Unlink the other chat first.

To start from the Roleplay or Game chat instead, open its **Chat Settings → Connected Chats**, click **Link to Conversation**, and pick the Conversation.

### Remove a link

Open **Chat Settings → Connected Chats** and click the unlink button (labeled **Disconnect**). This also clears pending influences and saved notes tied to the link. Deleting a chat disconnects it too.

## Out of character or part of the story

Under the linked chat, **Connected Chats** asks what **The Conversation is**. The choice is the same in both chats' settings, so you can change it from either one:

- **Out of character**: you talk about the roleplay from outside it. The story and the Conversation are kept separate: what you write there is not part of the story, and texts between you and a character go to private chats. A new link starts this way.
- **Part of the story**: you and the characters text each other in the Conversation, inside the roleplay. See [When the link is part of the story](#when-the-link-is-part-of-the-story).

You can switch at any time. What was said while the Conversation was out of character stays out of the story after you switch.

Some links start differently or have no choice:

- If you link a private chat to the Roleplay that opened it, the chat stays part of the story, as it was before.
- A link to a Game does not offer this choice, and neither does a running scene.

## Time together

**Time together** is a toggle in the **Connected Chats** section of a Conversation that is linked to a Roleplay or a Game. A private chat that a Roleplay opened shows it too, and then counts that Roleplay. It is off by default.

When it is on, your time with the characters in the linked chat counts as time with them in the Conversation:

- Autonomous messages wait while you play the linked chat. A new turn there ends a running series of follow-up messages, as a reply in the Conversation would. Timing, cooldowns and the daily limit are unchanged.
- Autonomous messages do not tell the characters that you have been quiet or away.
- **Last contact** on the presence card counts the characters' messages in the linked chat.

It works the same whether the Conversation is out of character or part of the story.

## When the link is part of the story

The Conversation is then text messages between you and the story's characters, not a chat about the story from outside it:

- The Roleplay gets what the Conversation passes on as text messages the characters know about, not as out-of-character notes.
- The Roleplay does not offer its characters the `<ooc>` tag.
- A direct message from the Roleplay, the narrator's or your own `/dm`, temporarily ties the two chats together. The tie lasts for up to 8 rounds, where a round is your message and the replies to it. Once the chat passes something on with `[influence]`, or you write in the Roleplay again, the tie ends after 2 more rounds. Each further `[influence]` resets the remaining rounds to 2, but the total never exceeds 8. The next direct message starts a new tie.
- During that time, the characters in the Conversation follow the story's time: the time and date on the Roleplay's World State tracker, or what its recent messages show. The real time and the characters' schedules for today are left out of the prompt. A character whose schedule says busy or offline answers your message without a wait. A status you set yourself still applies. When the tie ends, the prompt uses the real time and schedules again. Message times in the chat, presence and autonomous messages always use real time.
- A clock next to the character's name at the top of the Conversation shows that your next message is on the story's time. Select the name to see what time it is there and for how many more rounds.
- The texts you exchange during that time join the Roleplay's history at your next turn there, as a **Texts with** card. What you talk about afterwards stays in the Conversation. See [Texts join the story](#texts-join-the-story).
- The Conversation's characters are told that their texts are part of the story, and are encouraged to pass on what matters there with `[influence]`.

A private chat that a Roleplay opened (see [Text a character from the story](#text-a-character-from-the-story)) always counts as part of the story.

## What the other chat knows

A linked Conversation, or a private chat opened from a Roleplay, reads the Roleplay's last 20 messages before each reply. Marinara presents them as events: the narrator's text, with any texts the narrator sent embedded in it, and lines such as "Ylli texted Raven privately" for the cards. Every such chat receives the story narration. A chat receives a text, a reply or passed-on information only if one of its characters sent or received it, so a private text to Raven never shows up in a group chat Raven isn't in. **Peek Prompt** shows the same text the reply gets.

### Story details

**Story details** is a toggle in the **Connected Chats** section of both linked chats, and of a private chat that a Roleplay opened. It is on by default. While it is on, the Conversation always knows:

- **The scene**: the place, time, date and weather on the Roleplay's World State tracker.
- **Its characters**, as the Roleplay's [Character Tracker](../agents/built-in-agents.md#character-tracker) last saved them: mood, outfit, and whether they are in the scene now and where that is. For someone who is not, it says where and when the story last showed them.
- **Their thoughts and goals.** In a chat with one character, and in a group where each character replies alone (**Individual**), a character gets only their own. In a **Merged** group one reply is written for everyone, so the prompt includes everyone's thoughts and goals, with their names. When you regenerate one of your own messages, the prompt includes no one's thoughts or goals.

In an out-of-character Conversation all of these details are marked as belonging to the story: the characters know what the person they play wears, feels and thinks in the story.

If you turn it off, the Conversation gets none of these details, even if you link it to another Roleplay later. The Conversation still receives what happens in the Roleplay, and it still follows the story's time while answering a direct message.

The goal comes from a custom field named **Goal** or **Goals** on the character's tracker card. Place and time need the World State tracker.

No tracker runs in the Conversation, and it costs no extra request. A field you hid on a tracker card, or turned off in the Character Tracker's settings, is not included. If the Character Tracker is off in the Roleplay, the Conversation gets only the scene. A link to a Game has no such toggle.

### Cross-Chat Awareness

Without any link, a Conversation can also know about its characters' other chats. **Cross-Chat Awareness** is a toggle in the **Connected Chats** section of a Conversation. Its description reads "Characters know what happens in their other chats". When a character is in more than one Conversation chat, it can remember and mention what happened in the others. Marinara matches those chats by shared character, not by shared user. It is on by default.

In the prompt, each line from another chat names who spoke. A reply in a Merged group chat is split into one line per character, a **From** card from a Roleplay reads as what the story said, and information a reply passed on with `[influence]` is marked as passed on. Messages hidden from a character stay hidden from that character in its other chats too.

## Passing information across the link

Characters write these commands inside their messages, and Marinara removes them from the text you see. You do not need to do anything. The `<influence>` and `<note>` tags work too.

| Command       | What it does                                                                                                                                                                                                                                                                                                                                                               |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[influence]` | A one-time direction from the Conversation into the linked story chat, or from a private chat into the Roleplay that opened it. The next story reply uses it. A Roleplay keeps it in that reply's history, so later turns still know it. When the link is part of the story, the history also records whether it came from private texts or a group chat. Regenerating that reply uses it again, and if the reply fails, the next one gets it. A Game uses it only once, for the next reply. |
| `[note]`      | Saves a lasting fact from the Conversation, or from a private chat, into the story chat. The fact stays in the story chat's prompt on every turn until you clear it.                                                                                                                                                                                                             |
| `<ooc>`       | Lets a Roleplay character step out of the story and reply to the linked Conversation. Marinara posts the text there.                                                                                                                                                                                                                                                       |

### Conversation Notes

Saved `[note]` facts appear in a **Conversation Notes** section in the story chat's **Chat Settings**. Each note has a delete button. **Clear all notes** removes all of them after you confirm, and this cannot be undone. With no notes, the section says notes saved with `[note]` will appear there.

### Texts join the story

When the link is part of the story, and in every private chat a Roleplay opened, the texts that follow a direct message count as events in that story, for [as long as the two chats are tied together](#when-the-link-is-part-of-the-story). Your next turn in the Roleplay adds the new ones to its history first:

- Each chat gets one card, above your message: **Texts with Raven**, **Private texts with Raven** for a private chat, or **Texts in** and the chat's name for a group. Waiting texts from several chats are all added at once. The narrator reads the texts word for word, and summaries and memories include them like the rest of the story. This needs no extra model request.
- A card contains the newest 20 messages since the last turn and says how many earlier ones it left out. Long messages are shortened.
- Other messages are not added to the story. When a character passes something on from it with `[influence]`, your message and the replies to it are also added, and nothing else. This also works when you took a Roleplay turn between your message and that reply.
- The first time, only texts newer than the Roleplay's last reply are added, so an old chat does not flood the story.
- Texts the story already shows are not added again: a direct message the narrator sent, a text you sent with `/dm`, and its **Text from** reply. Messages hidden from the AI, or from one of the Roleplay's characters, are not added.
- The card keeps the original texts. Editing or deleting a message in the chat later does not change it. You can delete the card, and those texts are not added again.
- Regenerating or continuing a reply adds nothing; new texts are added on your next turn. Scenes and hosted rooms get no card.

An out-of-character link adds no texts to the story.

### Seeing what crossed the link

Cards show what was sent from one chat to the other. Each has an **Open chat** button to the other chat, and long text has **Show all**. When the other chat is deleted, the card stays as a record without the button.

- **Text from Raven**, in a Roleplay reply: a direct message the narrator sent, with Raven's picture, shown where it was written in the story. It names the chat when that is a group (**Text from Raven in GalChat**) and reads **Private text from Raven** when it went to a private chat.
- **From** and the Roleplay's name, above a DM in the Conversation: the Roleplay message the DM answers.
- **Passed to** and the Roleplay's name, under a Conversation reply: what that reply passed on with `[influence]`.
- **You texted Raven**, in the Roleplay where you sent it: a text you sent from the story with **Text a character** or `/dm`. It says **privately** for a private chat, or names the chat it went to.
- **Text from Raven**, in the Roleplay after your text: Raven's first reply to it, titled the same way. Regenerating that reply updates the card.
- **Texted from** and the Roleplay's name, above that text in the Conversation: where you sent it from, with **Open chat** to go back.
- **From your texts with Raven**, in the Roleplay right after the narrator's last reply: what the Conversation passed on. A Merged group chat is named instead of the character who replied. The card appears as soon as the Conversation passes the information on. Your next Roleplay reply uses it.
- **Texts with Raven**, in the Roleplay above your message: the new texts from that chat. See [Texts join the story](#texts-join-the-story).

## Text a character from the story

To text a character without leaving the Roleplay, open the plus menu next to the message box and choose **Text a character**, or type `/dm`. Pick who you text and write the text. With a linked Conversation, the list also starts with **Everyone in the linked chat**: the text is posted like a normal message and the group answers as usual. When you pick one character and the linked chat has several, the text starts with `@Name`, so that character answers. **Send to** lets you choose **Linked chat** or **Private chat**. Without a linked Conversation, or when that character isn't in it, the text goes to a private chat with them, which Marinara creates the first time.

When the linked Conversation is [out of character](#out-of-character-or-part-of-the-story), texts to one character always go to the private chat, and there is no **Send to**. A text to **Everyone in the linked chat** is then an ordinary out-of-character message: the group answers there as usual, the Roleplay shows no card and the narrator doesn't read it.

For every other text:

- The text arrives as your message in that chat, under a **From** card with the Roleplay's name and where the story stands.
- The character answers right away, even if their schedule says they are busy or offline. The story has its own time, so the reply leaves out the character's real-time schedule and the status it sets. If you set them **Offline** with `/status`, they answer too, as if they checked their phone. In a group Conversation, the character you picked answers: the `@Name` points the group at them. For a text to **Everyone in the linked chat**, the usual characters reply.
- The Roleplay does not reply. It shows a **You texted** card, and the narrator reads the text on its next turn.
- The character's first reply appears in the Roleplay as a **Text from** card. Until it does, the narrator is told for its next two replies that the character hasn't answered yet, so it doesn't write the reply itself.
- A private chat reads the Roleplay's recent messages and scene the way a linked Conversation does. Its characters can pass information back to that Roleplay with `[influence]` and `[note]`, and only to that Roleplay, with the same cards as a linked chat. Later texts there join the story at your next turn.
- Deleting the **You texted** card deletes the text in the chat, and deleting the text deletes the card. The character's reply and the **From** card stay, but the reply's **Text from** card goes too. Deleting the reply deletes its **Text from** card; deleting that card leaves the reply.

```text
/dm Raven "Running late, save me the window seat."
/dm private Raven Just between us.
/dm group Who wants to come hang out?
```

With `group`, the text goes to everyone in the linked chat, with no character picked. When that chat is out of character, it is an ordinary message there and not part of the story.

## Switching between connected chats

With a link in place, a **Connected chat** button (a double-arrow icon) appears on both chats. On a computer it starts at the top right, and you can drag it. On a phone, open the **Chat tools** three-dot menu, open **Connected chat**, and choose **Switch to** and the other chat's name.

To keep the control inside Chat Settings, choose **Put back in Chat Settings**. It then appears as its own **Connected chat** section. Use that section's pop-out button to make it a separate window again.

## Other controls in this section

- **Discord Mirror**: a box with a placeholder that starts with `https://discord.com/api/webhooks/`. Paste a webhook URL to mirror the chat's messages to a Discord channel. See [Discord Message Mirror](../integrations/discord-mirror.md).
- **Allow Noodle references**: lets the Noodle timeline pull recent messages from this chat. It is off by default and appears only when Noodle is installed.
- **Allow character DMs** (Roleplay): lets a Roleplay character open a new Conversation direct message with you from inside the story. It is off by default and works even with no link. If the Roleplay is linked to a Conversation that is part of the story and the character is in it, the message arrives there instead. Everyone else texts you in a private chat. Above the message, a **From** card with the Roleplay's name shows the Roleplay message it answers. The character reads that card as context from the story, not as something you wrote in the DM. The Roleplay reply shows a **Text from** card where the DM was sent, and the narrator remembers it on later turns. The narrator can also send a DM to a private chat with that character instead of the linked one.

While you answer a character's DM, the Conversation is told that this is texting and that meeting that character in person continues in the Roleplay. The character passes on the outcome of the texts with `[influence]` when that command is on, instead of starting a scene with `[scene]`. Plans with other characters in the same chat can still start a scene.

## Related guides

- [Conversation Mode: Getting Started](../conversation/getting-started.md): Autonomous Messaging and schedules.
- [Roleplay Mode: Getting Started](../roleplay/getting-started.md): the story side of a link.
- [Peek Prompt: See What the AI Received](peek-prompt.md): see what one chat read from the other.
- [Slash Commands Reference](slash-commands.md): `/dm` and the other commands.
