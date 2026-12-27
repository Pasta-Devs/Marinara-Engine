# Character Schedules and Autonomous Messaging

Autonomous messages are messages a character sends you first, after you have been quiet for a while. A schedule is a character's weekly plan that makes it seem awake, busy or asleep at different times. Both work only in Conversation Mode.

Schedules are optional. With schedules off, characters still reach out based on their talkativeness (how often a character starts a conversation) and your presence.

How long "a while" is:

- **With a schedule:** the character's own wait in its schedule, 2 hours unless the schedule says otherwise (three times as long while the character is busy).
- **Without a schedule:** from about 30 minutes for a very chatty character up to 6 hours for a quiet one (talkativeness 50 waits about 3 hours). While your presence is **Idle** the wait is shorter: 10 minutes to 3 hours.

Jump to: [Turn on schedules](#turn-on-schedules) if you only want a schedule.

## Turn on autonomous messages

Before you start: open a Conversation chat. New chats start with this on (see [Conversation Mode: Getting Started](getting-started.md)).

1. Open **Chat settings** in the chat.
2. Find the **Autonomous messaging** section.
3. Turn on **Autonomous messages**.

If it did not work: characters stay silent while your presence is **Do Not Disturb** (see [Your presence status](getting-started.md#your-presence-status)).

### Set the check-in limit

In **Chat settings → Autonomous messaging**, **Chat check-in cap** limits how many check-ins characters may send per day in this chat.

- **Default chat ceiling (talkativeness-based)** sets the limit from each character's talkativeness (table below).
- **Numeric value** shows a number field. Enter any whole number of 1 or more. High numbers can mean many model requests and notifications.

A character can also have its own **Daily safety limit** (set in its schedule). The limit for a character works like this:

- Chat cap set to **Numeric value** and a **Daily safety limit** set: the lower number wins.
- Only one of them set: that number applies, even if it is higher than the talkativeness number below.
- Neither set: the number comes from the character's talkativeness.

| Character talkativeness | Check-ins per day |
| --- | --- |
| 80 or higher | 8 |
| 60 to 79 | 6 |
| 40 to 59 | 5 |
| 20 to 39 | 3 |
| below 20 | 2 |

## Turn on schedules

Before you start: turn on **Autonomous messages**.

1. In **Chat settings → Autonomous messaging**, turn on **Schedules**. Schedules that already exist appear at once.
2. Pick your time zone in the field below it.
3. Click **Generate** to make schedules for characters that have none. The button reads **Regenerate** once schedules exist.
4. Wait for it to finish. An **Edit schedules** list then appears with one row per character. A row says how many days are filled (for example **3 days scheduled**) or **Create schedule**. The list shows only once schedules exist.
5. Click a character's row to open its schedule editor (next section).

A schedule belongs to the character and is used in every Conversation chat. Turning **Schedules** off in a chat keeps it off there and keeps the schedule.

Every schedule request uses the model of the **Schedules** job in **Connections → Jobs**. While that job has no model, it uses the chat's model, or Main when no chat is open. The job's **If it fails** model answers once when the first one returns an error. The **Character Schedule Manager** and the schedule editor each have a **Generation model** list that overrides the job for that window only; it is not saved. Renewals and the other places that generate schedules use the job.

Automatic weekly renewal is off unless you turn on **Renew weekly** for that character in the **Character Schedule Manager**. Open it with the calendar button at the bottom of the chat list, next to the status box.

Marinara tries a renewal once for each chat each time the app page loads. If it fails, it does not try again until you reload the page. Click **Generate** to try again.

**Schedule generation preferences**, below the time zone in **Chat settings → Autonomous messaging**, holds free-text guidance for how schedules are written. It applies to every Conversation chat the next time schedules are generated. Example:

```text
Make everyone go to sleep before midnight. I work 9-5 on weekdays.
```

## The Schedules editor

The editor's title reads **Edit** plus the character name and **Schedule**.

At the top, **Routine profile** shows a plain-language summary of the week. Click **Generate summary** to make it, or **Refresh summary** to update it. After you change the schedule, **Summary may be stale** appears. **Generation model** picks the model that writes schedules. It starts on **Schedules job (→ model)**, the model of the **Schedules** job in **Connections → Jobs**; pick another model there to use it for this editor only.

### Tuning

Open **Tuning** for the main controls.

- **Chat talkativeness**: a slider with **Rare**, **Quiet**, **Balanced**, **Social** and **Very frequent**. The default is **Balanced**. It sets how often the character starts messages and joins group conversations, and the default daily limit.
- **Wait before checking in**: quiet minutes before the character may check in. The default is 120. You can use 15 to 360.
- **Check-in moments**: chips for **Morning**, **Goodnight**, **Meal breaks**, **After busy** and **Long absence**. All are on. Click one to turn it off.

Open **Advanced timing** inside **Tuning** for three more controls.

- **Daily safety limit**: the most check-ins per day for this character. Leave it on **Default**, or enter a whole number of 1 or more. If the chat also has a numeric cap, the lower number wins; otherwise this number replaces the talkativeness number.
- **Delay while you're away**: extra minutes before the character replies while its status is **Away**. Leave it blank for a random 1 to 3 minutes. You can use 0 to 120.
- **Delay while you're busy**: the same while its status is **Busy**. Leave it blank for a random 2 to 5 minutes. You can use 0 to 120.

A reply to an `@mention` waits for these delays too, so set the field to 0 to make the character answer immediately. With a field left blank, an `@mention` reply comes sooner: 5 to 15 seconds while **Away**, 30 to 90 seconds while **Busy**.

### Shared time: link characters' schedules

Link characters who share their days, such as roommates, a squad or a couple. **Schedule AI** then plans this character's week around the linked characters' weeks. A link never changes the other character's schedule.

1. Open **Shared time** in the schedule editor.
2. Click **Link characters** and pick one or more characters. Each one gets a row. The characters of the open chat are listed first, under **In this chat**.
3. Pick a **Link type** for each row (table below).
4. Optional: describe what they share in **What they share**, for example `roommates; breakfast together at 7`.
5. Click **Save schedule**. The links are saved with the schedule.

| Link type | Result |
| --- | --- |
| **Together** | Both characters plan around each other. |
| **Follows** | This character's schedule is planned around the other character's. |
| **Leads** | The other character's schedule is planned around this character's. |

Each pair of characters has one link. Both characters' editors show it, each from that character's point of view (**Follows** on one side is **Leads** on the other), and you can change or remove it from either one. If **Follows** links form a loop through three or more characters (A follows B, B follows C and C follows A), each directly linked pair plans around each other, as with **Together**.

When you generate schedules for several characters at once, with **Generate** in **Chat settings** or in the **Character Schedule Manager**, linked characters are planned as a group:

1. **Schedule AI** first decides what each linked group does together, such as team training or dinner, with one time for everyone in it. The **Character Schedule Manager** shows **Planning shared time** on the rows meanwhile.
2. Each character's week is then drafted around those plans. Characters that others follow are drafted first, and their followers are planned around the new schedules.

The group plans in a schedule are listed in its editor under **Shared time**, after **Planned with the group**. They are read-only; generate the group again to change them.

The **Weekly schedule** card in the **Character Editor** (**Conversation** section) names the linked characters under the summary, after **Shared time with**. The rows under **Edit schedules** in **Chat settings** and in the **Character Schedule Manager** name them too.

#### Out of date schedules

A schedule remembers the linked schedules it was planned around. When one of those changes later, the schedule is marked **Out of date**, with the name of the character whose schedule changed:

- a badge on its row in the **Character Schedule Manager**, which can also **Select out of date** to regenerate them together,
- a line on that character's row under **Shared time** in the editor,
- a line on the **Weekly schedule** card in the **Character Editor**.

Adding a link after the schedule was drafted, or linking a character with no schedule, doesn't mark anything as out of date.

#### Redraft linked schedules

When you save a changed schedule that other characters plan around, the editor offers **Redraft N linked schedules** before it closes. It redrafts those characters' weeks around the saved one and saves them directly, as **Generate** does, with each character's progress. Click **Done** to skip it. A linked character whose schedule is out of date because of this one can also be redrafted on its own, with **Redraft** on its row under **Shared time**.

> **Note:** Each **Together** or **Follows** link adds the other character's schedule to the Schedule AI request, so more links use more tokens. A **Leads** link adds nothing to this character's request, unless the links form a loop, which counts as **Together**. A linked character with no schedule yet is described by **What they share** and by its card's summary (or the start of its description). Generating several linked characters at once adds one more Schedule AI request per group, for the plans they share.

### Schedule AI: redraft the week

Open **Schedule AI** to have the model rewrite the schedule. Pick one **Week action**:

| Action | Result |
| --- | --- |
| **Rewrite** | A fresh full-week draft. |
| **Adjust** | Keeps most of the schedule and applies your guidance. |
| **Vary** | A clearly different week that is still believable. |
| **Repair** | Fixes gaps and obvious problems with small changes. |

1. Pick a **Week action**.
2. Under **Weekly generation**, choose **Entire week in one request** or **One request per day**. One request per day makes seven smaller requests and may use more tokens (the small pieces of text models count).
3. Type optional hints in **Week guidance**, for example `make weekdays more nocturnal, keep weekends social`.
4. Click the button that names your action, such as **Rewrite week**.
5. Click **Save schedule** to keep the result. Until then it is a draft only (**Unsaved draft**).

If it did not work: your draft is kept. When the call still fails after the **If it fails** model, click the button again. A reply in the wrong format is not sent to the **If it fails** model. Click **Stop** or close the editor to cancel a running request. If the editor shows **Edit generated schedule JSON**, the model returned text that Marinara could not read. Correct the text there and click **Apply to draft**.

### Daily activities

Each day from Monday to Sunday has its own row. An empty day shows **No activities planned for this day**. Each activity has a status, a time range such as `09:00-11:30` and a short activity such as `at work`.

1. Pick the day (on a phone, tap its chip above the day view), then click **Add activity** at the top of that day's activities. The schedules page opens on today, so today's activities are ready to edit without picking a day first. The new activity is added at the end of the day's list and highlighted. It starts as `09:00-10:00`, **Online**, `free`. On a phone, **Add activity** also sits beside the day's name above the day view, and you can tap an empty hour in the day view: a one-hour `free` activity starting at that hour is added the same way. The row with **Save schedule** stays at the top of the screen while you scroll.
2. Pick a status: **Online**, **Away**, **Busy** or **Offline**.
3. Type the time range and the activity.
4. Click **Save schedule**. **Cancel** closes the editor without saving.

Use the trash icon to remove an activity. To redraft one day, type a hint in **Guide Monday** (or the day you want) and click **Regenerate Monday**.

During an **Offline** activity the character never messages first and leaves your messages unanswered. During a **Busy** activity it waits three times longer than usual.

When no activity covers the current time, the character is **Online** with the activity `free`, and the **Character Schedule Manager** shows **Free**.

### Move a schedule between characters

Click **Export schedule** to download the draft as a JSON file (weekly activities, summary, talkativeness, check-in moments and timing). In another character's editor, click **Import schedule** to load it. Marinara checks the file and moves the schedule to the current week. Nothing is saved until you click **Save schedule**.

## Get a reply when a character is offline

When a character is **Offline**, your message stays unanswered. A card under it says who is offline, what they are doing and when their schedule says they will be back, for example "Mira is offline" with "sleeping · back around 7:00 AM" below. The card stays until a reply arrives, also after you reload the chat.

Click **Get reply now** to have the character answer anyway. They answer as if they checked their phone.

With autonomous messages on, the card adds "they'll reply when they're back": the character then answers automatically when their schedule says they are back. With autonomous messages off, nobody answers until you click **Get reply now** or send another message once they are back.

When a character is **Busy** or **Away**, the same card says they'll respond when they're back, and **Get reply now** ends the wait. Choosing a character in the **Trigger Response** picker works the same way: they answer at once, even when they are **Offline**.

A character who is inside a running scene can't answer, even with **Get reply now**.

## Set a status with /status

`/status` sets or clears a temporary status for a character without changing its saved schedule. It works only in Conversation Mode. The status belongs to the character, so it applies in every chat that character is in.

Type one of these in the message box:

```text
/status dnd Mira
/status clear Mira
```

The first makes Mira busy. The second returns her to her schedule. With one character in the chat you can leave the name out. `/status` alone lists the characters and usage.

The full form is below. `idle` means **Away** and `dnd` means **Busy**. Square brackets mean the name is optional.

```text
/status online|idle|dnd|offline|clear [character name]
```

A status you set stays until you clear it, and a character cannot replace it.

## Let characters change their own status

With **Schedule Updates** on in **Chat settings → Agents → Commands**, a character can set its own temporary status and activity. For example, if you ask it to focus for an hour, it can switch to **Busy** with the activity "Studying".

- The change lasts as long as the character says, or one hour if it does not say. The longest is seven days.
- When time is up, the character returns to its schedule, or **Online** if it has none.
- It never edits the saved schedule.

## How check-ins are paced

| Rule | Detail |
| --- | --- |
| First check-in | The character waits until you have been silent for its **Wait before checking in** time (120 minutes by default). |
| Reaction | If you react without sending a new message, the wait before a check-in is shorter. |
| **Offline** status | No check-in. |
| **Busy** status | The wait is three times longer. |
| Follow-ups | Up to two more while you stay silent, three in total. The first follow-up comes after twice the wait, the second after four times the wait. |
| Your reply | The count resets. |
| Several characters ready | The one with the highest talkativeness and best timing goes first. A character that is **Online** ranks higher. |

In a group chat where each character answers in its own reply (see [Group Chats](../chats/group-chats.md)), the characters share one daily limit and one check-in timing. After any character checks in, the next check-in from anyone waits like a follow-up. Any character whose own wait has passed can send it, and the one with the fewest check-ins that day goes first. After a long absence, only one character checks in.

## Let group characters talk to each other

Turn on **Character exchanges** in **Chat settings → Autonomous messaging** to let the characters talk to each other, not only to you. It is off by default and appears only in a group chat. It works with or without character schedules.

- **After your message.** In an **Individual** chat, once the characters have answered you, another character answers the last one after a short pause. The more talkative a character is, the more likely they are to answer. Up to two more replies may follow, each depending on the talkativeness of the character who answers. Sending a new message or pressing **Stop** ends it. This works with **Autonomous messages** on or off, runs only in the chat you have open, and doesn't count toward the daily message limit. In a **Grouped** chat, the characters already talk to each other inside the one reply.
- **On their own.** Only while **Autonomous messages** is on too. Once the chat has been quiet for a character's check-in wait, that character may start a conversation with the others. More talkative characters start more often. A character who is offline, busy, paused in the group or in a scene doesn't take part. The characters start talking only after you have written in the chat at least once.
- **How replies are written.** In a **Grouped** chat, the opening character and the others talk in one reply. In an **Individual** chat, the others answer one at a time, up to three replies per exchange. After a check-in, the others can still answer it the same way.
- **When it pauses.** After two exchanges you haven't seen, the characters wait until you open the chat. After six exchanges since your last message, they wait until you write something, whether you read them or not. Each exchange without a reply from you also makes the next one wait a little longer.
- **Limits.** Exchanges that start on their own, and replies to a check-in, share the daily message limit of autonomous messages. In an **Individual** group, exchanges and `@mention` replies never use the group's last check-in of the day.
- **Where it runs.** Exchanges that start on their own run while Marinara is open, in this chat or in the background, and on the server while no browser has Marinara open.
- **With a linked Roleplay.** When the chat follows its Roleplay's time, the characters don't start an exchange while you are playing that Roleplay.

## Related guides

- [Conversation Mode: Getting Started](getting-started.md)
- [Conversation Mode Profiles](profiles.md)
- [Chat Settings Overview](../chats/chat-settings.md)
- [Group Chats and Group Conversations](../chats/group-chats.md)
