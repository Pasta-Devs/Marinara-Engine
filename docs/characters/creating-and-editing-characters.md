# Creating and Editing Characters

A character card is the file that defines an AI character: who they are, how they talk, what they look like and how a chat with them starts. You write it in the character editor. The AI reads the card fields every time it replies, so clear, specific writing gives you a more consistent character.

## Create a character

1. Click **Characters** in the top navigation bar. If you do not see it, open **More** first.
2. Click **Add**. The **Create character** window opens.
3. Type a name in **Name \***. A name is required.
4. Click the round avatar circle to add a picture. This step is optional.
5. Click **Create character**.

The card is saved with empty fields, and the character editor opens.

6. Open the **Personality & story** section and write the **Description**: who the character is. Then open **Greetings & dialogue** and add a **First message**, which is how a Roleplay chat opens.
7. Click **Save** in the header.

If you already have a card file, click **Import / Export** instead. See [Importing and Exporting Character Cards](import-export.md).

### Start a chat with your character

Pick the character when you start a chat. See [Roleplay Mode: Getting Started](../roleplay/getting-started.md) or [Conversation Mode: Getting Started](../conversation/getting-started.md).

## The character editor at a glance

The character editor replaces the chat area with a full-page workspace. A side panel lists its sections in five groups. All sections are on one page that you scroll, and a click on a section in the list takes you to it. Each section in the list shows a short status, such as **Needs a name** or **3 of 4**. Type in **Find a setting** at the top of the list to find the section that holds a field. On a narrow screen the list folds into a drawer that you open from the section name above the form.

| Group | Sections |
| --- | --- |
| **Who they are** | **Basics**, **Personality & story** |
| **How they look** | **Appearance**, **Colors**, **Images** |
| **How they talk** | **Greetings & dialogue**, **Player setup**, **Conversation**, **Voice** |
| **Their world** | **Lorebook**, **Game stats** |
| **Behind the scenes** | **Prompts & scripts**, **Card details** |

The header contains the controls you use most:

- The **Back** arrow, the avatar tile, a name field, and a title or comment field for a short label such as `Modern AU version`. A line below shows the creator and version.
- **Save**. It is off until you change something. While it works, it reads **Uploading…** (an avatar is uploading), **Embedding…** (a lorebook is being added to the card) or **Saving…**.
- The **Favorite** star.
- The **…** (**More actions**) menu, which contains:
  - **Ask Professor Mari**, which asks Professor Mari about this card.
  - **Export character**. See [Importing and Exporting Character Cards](import-export.md).
  - **Update from card file…** and, for a card from the card browser, **Check for update**. See [Update a character you already have](import-export.md#update-a-character-you-already-have).
  - **Move to Personas**, which moves this card to your personas. See [Move a card between Characters and Personas](personas.md#move-a-card-between-characters-and-personas).
  - **Import character as persona**, which copies this card into a new persona. See [Personas](personas.md).
  - **Duplicate character**.
  - **Delete character**.

Leaving the editor saves your changes first. If saving fails, the editor stays open with your draft so you can try again.

Sections that have their own guide:

| Section | Guide |
| --- | --- |
| **Appearance** (the **Wardrobe** part) | [Wardrobe: Outfits and Transformations](wardrobe.md) |
| **Colors** and **Game stats** | [Character Colors and Roleplay Stats](colors-and-stats.md) |
| **Images** | [Character sprites](sprites.md) and [Character and Persona Galleries](galleries.md). See [Images](#images) below. |
| **Player setup** | [Player Setup](interactive-onboarding.md) |
| **Conversation** | [Conversation Mode Profiles](../conversation/profiles.md) |
| **Lorebook** | [Linking Lorebooks to Characters](../lorebooks/linking-to-characters.md) |

The parts below cover the other sections, plus avatars and version history.

<a id="metadata-tab"></a>

## Basics

The **Basics** section contains the avatar and the details that name and sort a card. Most are not sent to the AI.

- The avatar, with its crop tool. See [Add an avatar](#add-an-avatar).
- **Name**. The display name. It is `{{char}}` in prompts, a placeholder that Marinara replaces with the character's name.
- **Creator**. Who made the card, for credit when you share it.
- **Title / comment**. A short label such as `Modern AU version`, shown under the name.
- **Other names**. Nicknames, full names or titles the character also goes by, such as `Clark Kent, Kal-El, Mr. Kent`. Type several separated by commas and press <kbd>Enter</kbd> or click **Add**. Roleplay chats can show them in the name color, and the Character Tracker links a character it tracks under one of these names to the card. See [Character Colors](colors-and-stats.md#the-three-colors).
- **Tags**. Type tags in the add-tag field and press <kbd>Enter</kbd> or click **Add**. Separate several tags with commas. The field suggests tags your library already uses, most used first. Remove one tag with its X, or all of them with **Remove all**.
- **Talkativeness**. A slider from 0 to 100 percent. It sets how often this character speaks in group chats. The default is 50 percent.

<a id="card-tab"></a>

## Personality & story

The **Personality & story** section contains the fields that define how the model sees and plays the character. Each field shows its estimated size in tokens (small pieces of text the model reads).

| Field | What to write | Sent to the AI |
| --- | --- | --- |
| **Description** | The character's general identity and role. | Every prompt |
| **Personality** | Temperament, speech habits, behavior patterns. | Yes |
| **Backstory** | History, origin, important relationships. | Yes |
| **Scenario** | The default setting for new chats with this character. | Yes |
| **Public face** | The card minus its private parts. | Only where a macro or setting asks for it |

**Public face** is what the rest of the cast could see or know about the character: looks, manner, role, reputation, and relationships that are no secret. Leave out secrets, inner thoughts, private history and instructions on how to play the character. It is never sent as part of this character's card. A prompt reads it only where you place the `{{publicFace}}` macro, or `{{personaPublicFace}}` for your persona. See [Prompt Macros](../prompts/macros.md#identity-character-and-persona-macros). In an Individual Roleplay group chat, **Others' public faces** sends it to the other characters' turns. See [More Individual settings](../chats/group-chats.md#more-individual-settings). An agent whose **Characters** or **Persona** source is set to **Public face** reads it instead of the card. See [Other settings](../agents/custom-agents.md#other-settings). With **Send public faces** on, Impersonate in Roleplay reads it instead of the card. See [The Impersonate settings](../chats/guided-and-impersonate.md#the-impersonate-settings). For your persona, a Roleplay chat's **Send public face** sends it in place of the rest of the persona's card. See [Send only your public face](choosing-your-persona.md#send-only-your-public-face).

## Appearance

The **Appearance** section contains the **Appearance** field (looks, clothing, visual details) and the [Wardrobe](#dress-a-character-with-the-wardrobe). The field is sent to the AI and is also used to fill in the AI avatar prompt.

**Appearance** has two tabs, **Prose** and **Image tags**. **Prose** is the appearance text itself. **Image tags** contains short tags for image prompts, such as a LoRA trigger word (a keyword that switches on a custom image style). Typing tags ticks **Use for image prompts**, and a dot on the tab shows they are in use. While it is ticked and the box has tags, image prompts use those tags exactly as written, and the prose is included only as background information. Untick it to keep the tags without using them: image prompts then fall back to **Prose**. The AI avatar prompt is also filled in from the tags. The narrator always sees the **Prose** text. The **Images** section links here with **Go to Appearance**. The **Image tags** tab has its own wand. See [Image tags from the wand](#image-tags-from-the-wand).

Under the tags, **Negative tags** lists what the character must never be drawn with, such as `bangs` for a character whose long hair keeps getting a fringe. They share **Use for image prompts**: typing them ticks it too. With the tags above left empty, image prompts still use **Prose**, plus the negative tags. Where they go depends on the picture:

- **NovelAI with its per-character prompts**: into this character's own negative, so the other characters keep their bangs.
- **Only this character in the picture** (an illustration, a selfie, an avatar, a tracker portrait): into the picture's negative prompt.
- **Several characters on another image model**: left out of the shared negative prompt, which would hit everyone. The Illustrator still keeps those traits out of the picture.

For the Illustrator they follow **Attach card appearance**. See [Illustrator](../media/illustrator-agent.md).

<a id="images-tab"></a>

## Images

The **Images** section gathers how a character looks in pictures. Its buttons at the top jump to each part:

- **Character sheet**: a reference image of the character. Click **Manage** to create, upload or pick one. Turn on **Use as reference for illustrations** under it to send it in place of the avatar in illustrations, selfies and clips. See [Character sheet](sprites.md#character-sheet).
- **Selfie instructions**: optional directions for this character's Conversation selfies, such as camera style or expressions. Noodle and Slurp can use them too when you turn that on in their settings. See [Selfies](../conversation/selfies.md).
- **Sprites**: expressions, full-body sprites and call clips. See [Character sprites](sprites.md).
- **Gallery**: images and videos kept with the character. See [Character and Persona Galleries](galleries.md).

A persona's **Images** section has the same parts except **Selfie instructions**.

## Greetings & dialogue

The **Greetings & dialogue** section sets how a chat opens and how the character sounds:

- **First message**. The opening message of a new Roleplay chat. Conversation and Game chats do not start with a greeting.
- **Alternate greetings**. Extra opening messages. When you start a Roleplay chat you can pick which one to use. Use the up and down controls to reorder them and the X to remove one.
- **Example dialogue**. Sample exchanges that teach the character's voice. Use `<START>` to separate exchanges and `{{user}}` and `{{char}}` as placeholders.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

Greetings and example messages can show images from the character's Gallery. See [Reuse a gallery image in messages and greetings](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). When greetings show images from other websites, **Save images locally** keeps a copy in the Gallery. See [Save web images from greetings](galleries.md#save-web-images-from-greetings).

## Write a card field with the wand

**Summary**, **Description**, **Personality**, **Backstory**, **Appearance** (both its tabs), **Scenario**, **Public face**, **Example dialogue**, **First message** and each **Alternate greeting** have an icon-only wand button above the field. Its tooltip names the field it writes.

Before you start: set up a working text connection. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Write any ideas you want to keep in the field, such as `smart, scientist, handsome`, or leave it empty.
2. Fill in any other card fields you want the AI to use as reference. You do not need to save first.
3. Click the field's wand. Marinara writes that field, using your text as the starting details. The length follows how much your text and the card say. If the field has a format, such as bullet points or labeled lines, or its text asks for one, the wand keeps to it.
4. Edit the result, then click **Save**. To get the earlier text back, click **Undo** in the message that appears when the wand is done.

Some wands write something else:

| Field | What the wand writes |
| --- | --- |
| **Summary** | One or two sentences from the card's name, **Description**, **Personality**, **Backstory** and **Scenario**. They replace the text in the field. |
| **Example dialogue** | Two or three short sample exchanges. |
| **First message** and **Alternate greeting** | One opening message of one to three paragraphs that leaves your reply open. In an empty **Alternate greeting**, it opens on a different situation from your other greetings. |
| **Public face** | The rest of the card without the private parts. |
| **Image tags** in **Appearance** | One line of image tags. See [Image tags from the wand](#image-tags-from-the-wand). |

The wand uses the model with the **Agents** job in **Connections**, or the **Main** model if there is none. If that model fails, the one you set under **If it fails** takes over.

The wand replaces only the chosen field in your unsaved draft. If generation fails, your text stays. If you edit that field while waiting, or switch to another card, a late result does not overwrite your work. **Undo** also leaves a field alone if you changed it after the wand. You do not need Professor Mari to use the wand.

### Image tags from the wand

The wand on the **Image tags** tab of **Appearance** writes the tags from your card's appearance text, mainly **Appearance** itself. It ticks **Use for image prompts**.

- Tags already in the box that your appearance text doesn't explain, such as a LoRA trigger word, stay exactly as you wrote them, at the start of the line.
- After them come the new tags: `1girl`, `1boy` or `1other`, then lasting traits: body, hair, eyes, skin, face and markings. With no tags kept, the line starts with `1girl`, `1boy` or `1other`.
- The new tags are in English, lowercase, in the style image models know from Danbooru (an anime image site whose tags many models learned), separated by commas.
- The new tags use only traits your card states. Clothing, expressions, poses and places are left out, because they change from scene to scene.

The tags come from the model, not from a list of real Danbooru tags, so a tag can be worded in a way your image model doesn't know. Check the line and edit it before you save.

## Add an avatar

An avatar is the picture shown for the character in chat and in your library.

### Upload a picture

1. Click the avatar tile in the editor header.
2. Pick an image file. The new picture appears right away.

You can also upload, generate, edit or remove the avatar in the **Basics** section. To crop it, click the picture there, drag the square or its corners, then click **Done**.

### Generate an avatar with AI

Before you start: add an image-generation connection. The AI avatar button appears only when you have one. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Hover the avatar tile and click the wand button. The **Generate character avatar** window opens.
2. Pick an **Image generation connection**.
3. Check or edit the **Avatar prompt**. It starts from the **Image tags** of **Appearance** when **Use for image prompts** is ticked and they are filled. Otherwise it uses **Appearance**, then **Description**, then **Personality**, whichever has text first.
4. If the card already has an avatar, you can tick **Use current avatar as a reference**. If it has a [Character sheet](sprites.md#character-sheet), you can tick **Use the character sheet as a reference** and leave the prompt empty.
5. Click **Generate**. To try again, click **Regenerate**.
6. Click **Use avatar** when you like the result.

The picture size comes from the **Portraits** image size in the image-generation settings. It defaults to 1024 by 1024. If **Review image and video prompts** is on, a prompt review step appears before each request.

<a id="voice-tab"></a>

## Voice

The **Voice** section sets how the character sounds when text to speech reads the character's messages aloud.

- **Voice**. The voice for this character. A change saves right away, without **Save**. It is the same setting as this character's row in the **Voice** job settings in **Connections**. Leave it empty to use the default voice. If another card with a matching name has a voice (for example, this card is an alternate-universe (AU) copy of it), the empty field shows that voice's name, because this card uses it too.
- **Preview**. Plays a short line in that voice. The line says the character's name, or the **Phonetic name** when one is set.
- **Phonetic name**. An optional spelling used only to fix pronunciation. It is part of the card, so click **Save** to keep it.

If text to speech is off, or every character shares one voice, a short note replaces the **Voice** field. With one shared voice, the note offers **Use a voice per character**. **Open Text to speech settings** opens the **Voice** job settings in **Connections**. See [Text to Speech (TTS) Setup](../media/tts-setup.md).

<a id="advanced-tab"></a>

## Prompts & scripts

The **Prompts & scripts** section contains prompt controls. Leave them empty for a normal character. They apply in Conversation, Roleplay and Game modes. A Conversation or Game preset changes the surrounding prompt but does not turn off the character's post-history instructions or depth prompt.

- **System prompt**. Character-specific instructions added through the active preset's character block, Conversation character context, or Game character card. It does not replace the chat's main system prompt.
- **Post-history instructions**. Text placed after the chat history, right before the AI writes, such as "Stay in character".
- **Depth prompt**. Text injected into the chat history. **Depth** is how many messages back: 0 is right after the latest message. The default is 4. **Role** is **System**, **User** or **Assistant**. The default is System.

The **Regex scripts** section contains find-and-replace scripts for this one character. See [Regex Scripts](../extending/regex-scripts.md).

## Use an alternative field in selected chats

An alternative field gives the same character a different description, appearance, backstory or other detail in chosen chats, while everyone else keeps the original. **Description**, **Personality**, **Backstory**, **Scenario**, **Public face**, **Appearance** and **Example dialogue** each have **Add alternative field** below them.

1. Click **Add alternative field** under the field you want to vary. Marinara copies the field's text into a new alternative.
2. Optional: click its title, such as **Backstory alternative 1**, and type a name such as `Young`. Names are up to 60 characters. Leave the name empty to keep the numbered title.
3. Edit the alternative. It has its own wand, which uses the alternative's text and name as the starting details and does not change the original field. With no text and no name, it writes a version that differs from the original and your other alternatives.
4. Open **Active in 0 chats** and tick the chats that should use it. Only chats that include this character are listed.
5. Click **Save**.

You can also choose from inside a chat. Open **Chat settings** and expand **Card field alternatives**. It lists the chat's persona and each character in the chat that has alternatives, with one menu per field. Pick **Original** or an alternative by name. The card is saved right away, and the choice applies from the next reply. The section is hidden when nothing in the chat has alternatives.

Rules:

- A chat can use only one alternative per field. Ticking a chat in another alternative, or picking another one in Chat settings, moves it there.
- With no chats ticked, the alternative stays inactive for later.
- An empty alternative clears that field in its chats.
- An **Appearance** alternative has its own **Prose** and **Image tags** tabs, with its own **Negative tags**. In its chats, its tags and negative tags replace the card's. With its tags empty or unticked, image prompts use the alternative's prose, never the card's tags. A new alternative copies the card's tags too. Its **Image tags** tab has its own wand, which reads the alternative's prose and tags.
- Chat-specific scenario and image appearance overrides still win.
- **Summary** has no alternatives. Ones you made in an earlier version stay in the card and its exports, but nothing uses them.
- If the character leaves a chat, its assignment pauses and resumes when you add the character again.
- Card export, import, duplication and conversion between characters and personas keep the alternative text but clear the chat ticks. Whole-profile backups keep the ticks.

To remove an alternative, click its trash button, confirm **Delete**, then **Save**. Its chats go back to the original field. The original field is never deleted with an alternative.

## Dress a character with the wardrobe

The **Wardrobe** sits under the **Appearance** field, in the **Appearance** section. It contains outfits, which add to Appearance, and transformations, which replace it, so a chat can change a character's look without copying the whole card. Pick what a character wears in **Chat settings → Wardrobe**. See [Wardrobe: Outfits and Transformations](wardrobe.md).

## Card details

The **Card details** section contains the information you use to keep track of a card and share it. None of it is sent to the AI in chats.

- **Character ID**. Read-only. It appears after the card is saved. Click **Copy** to copy it.
- **Version**. A version number you set, such as `1.0`. The **Automatic versioning** switch next to it keeps earlier versions and raises this number when the card changes. Ordinary saves add a snapshot to version history only while this switch is on.
- **Split description into fields**. A button that moves labelled text (personality, appearance, backstory, scenario, rules, example dialogue) out of **Description** into their own fields. You see a short summary first, and applying it saves the card as a new version. The button is off while **Description** is empty.
- **Summary**. A sentence or two about the character, for you. It is shown on Home, in the card's preview and in search results. Its wand writes it from the card. See [Write a card field with the wand](#write-a-card-field-with-the-wand).
- **Creator notes**. Notes about the card, such as tips for use. They are never sent to the AI.
- The **Version history** panel. See [Version history](#version-history).

## Version history

While **Automatic versioning** is on, each save can add a snapshot to **Version history** in the **Card details** section. Until then it reads `Previous card states will appear here after the next edit.` A counter shows how many snapshots are saved. Updating the character from a newer card always saves a snapshot first, even with the switch off. See [Update a character you already have](import-export.md#update-a-character-you-already-have).

To compare a saved version with your current card:

1. Open the **Card details** section.
2. In **Version history**, click a saved version. A comparison window lists the card fields side by side and marks each one that changed.

To go back to an older version:

1. Open the comparison window for that version, or click its restore icon in the list.
2. Click **Restore this version**, then confirm.

Marinara saves your current card to version history first (unless it already matches that version), so you can switch back later.

Other controls in the panel:

- The pencil icon changes a snapshot's card version number without restoring it.
- The trash icon deletes a snapshot. Your current card does not change.
- **Reset** deletes every saved snapshot and sets the card version to 1.0. Marinara asks you to confirm, and you cannot undo it. **Reset** is off while you have unsaved edits.

## Review card updates from an agent

In a Roleplay chat, an optional agent can suggest small edits to card fields based on the scene. A **Review character card updates** window opens so you decide what to keep. For each proposed edit:

- **Approve** applies it, raises the version number and adds a version-history entry.
- **Regenerate** asks the agent to try again.
- **Reject** dismisses it.

If the text changed since the proposal was made, the app warns you before it lets you force the edit. To turn these agents on or off, see [Agents: AI Helpers for Your Chats](../agents/agents-overview.md).

## If it did not work

- **The wand does nothing or fails.** Check that you have a working text connection. Your draft is never overwritten on failure.
- **No AI avatar button.** Add an image-generation connection first.
- **Professor Mari cannot be deleted.** She is a built-in character that Marinara resets on every start. See [Professor Mari, Your In-App Assistant](../home/professor-mari.md).

## Related guides

- [Personas](personas.md)
- [Wardrobe: Outfits and Transformations](wardrobe.md)
- [Importing and Exporting Character Cards](import-export.md)
- [Organizing Your Character Library](library-organization.md)
