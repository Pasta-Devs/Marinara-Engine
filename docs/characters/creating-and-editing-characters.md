# Creating and Editing Characters

A character card is the file that defines an AI character: who they are, how they talk, what they look like and how a chat with them starts. You write it in the character editor. The AI reads the card fields every time it replies, so clear, specific writing gives you a more consistent character.

## Create a character

1. Open **Library**, then **Characters**.
2. Click **New character** at the top. A new, unsaved character opens as a page, with **New · not saved yet** under its name. (The **New character** tile in the grid also offers a template.)
3. Type a **Name**. A name is required.
4. Click **Choose avatar** to add a picture. This step is optional.
5. Write a **Description** (who the character is) and a **First message** (how a Roleplay chat opens). Both are optional here.
6. Click **Save** at the top. Nothing is saved before this.

The character is saved, and the full character editor opens in its place for everything else: greetings, the lorebook, pictures and the rest. Click **Save** again after you change anything there.

If you leave the new character before **Save**, the app asks whether to save it. In the classic layout, **New character** opens the **Create character** window instead.

If you already have a card file, click **Import / Export** instead. See [Importing and Exporting Character Cards](import-export.md). To find characters other people made, click **Browse online**. See [Card Browser](bot-browser.md).

### Start a chat with your character

Click **Chat** at the top of the editor. With no chats yet, it asks which chat mode to start: **Conversation**, **Roleplay** or **Game**. Once the character has chats, **Chat** lists the recent ones, with a new chat below them.

If the top says **Unsaved changes**, **Chat** saves the card first, so the chat uses your edits. If saving fails, you stay on the card with the error, and no chat opens.

You can also pick the character when you start a chat. See [Roleplay Mode: Getting Started](../roleplay/getting-started.md) or [Conversation Mode: Getting Started](../conversation/getting-started.md).

## The character editor at a glance

The character editor opens as a page in its own tab. The path at the top reads **Library › Characters ›** and the character's name; click **Characters** to go back to your library.

The top of the page contains the controls you use most:

- **Chat**. See [Start a chat with your character](#start-a-chat-with-your-character).
- **Save**. It reads **Saved** when there is nothing to save, and **Unsaved changes** with a **Save** button after you change something. While it works, it reads **Uploading…** (an avatar is uploading), **Embedding…** (a lorebook is being added to the card) or **Saving…**. <kbd>Ctrl</kbd>+<kbd>S</kbd> (<kbd>Cmd</kbd>+<kbd>S</kbd> on a Mac) saves too. **Save** keeps the card's version number.
- **Save version**. The arrow beside **Save** opens a short menu with **Save** and **Save version**. **Save version** shows the next number, such as `Save version (v1.0 → v1.1)`. It saves your edits and raises the version number one step, even when nothing else changed. <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> (<kbd>Shift</kbd>+<kbd>Cmd</kbd>+<kbd>S</kbd> on a Mac) does the same. The arrow is there while the **Version history** switch is on.
- The **⋯** (**More actions**) menu, which contains:
  - **Add to favorites** (or **Remove from favorites**). It works like the star on a Library card: it is saved at once, does not count as an unsaved change and does not change the card's version.
  - **Ask Professor Mari**, which asks Professor Mari about this card.
  - **Export character**. See [Importing and Exporting Character Cards](import-export.md).
  - **Update from card file…**. See [Update a character you already have](import-export.md#update-a-character-you-already-have).
  - **Move to Personas**, which moves this card to your personas. See [Move a card between Characters and Personas](personas.md#move-a-card-between-characters-and-personas).
  - **Import character as persona**, which copies this card into a new persona. See [Personas](personas.md).
  - **Duplicate character**, which makes a copy with the character's sprites and opens it.
  - **Delete character**.

On the left are the avatar (**Add a picture** and **Upload**), a title or comment field for a short label such as `Modern AU version`, a line with the creator and version, tags and **Ask Professor Mari**. Beside it sits a suggestion for the field you're working on, which changes with the field: for example **Help me fill this** when it is empty, or **Tighten this** when it is long.

Below them, **On this card** lists the parts the card uses: always **Card** (with **Description** and **Dialogue & greetings**), **Character lorebook** and **Details**, plus any other part that holds something, such as **Images**. Click one to jump to it. The parts the card leaves empty have a **+**, in this order: **Player setup**, **Images**, **Colors**, **Voice**, **Conversation profile**, **Roleplay stats**, **Game mode** and **Advanced**. Click one to add it to the page.

While you type a tag in **+ tag**, tags your library already uses and that match show under it: click one (or press <kbd>↓</kbd> and <kbd>Enter</kbd>) to add it as it is spelled. A tag typed in other letter case than an existing one takes the existing spelling.

On a tablet or a narrow window, the picture is small and sits beside the comment, creator line and tags, with **Crop**, **Generate** and **Replace** under it. On a phone, **Crop**, **Generate** and **Replace** are small icon buttons under the picture (point at or long-press one for its name); they are also in the **⋯** menu at the top right as **Crop picture**, **Generate picture** and **Replace picture**. The parts of the card are one row of buttons you can scroll sideways, and the **+** parts another, so the first field is near the top of the screen.

### The inspector on a very wide window

On a very wide window (about 2560 pixels and up, with the right sidebar open), the card fields keep a comfortable reading width and an **Inspector** sits beside them. It has four tabs:

- **Preview** shows how the card reads: the first message as a chat message, with `{{char}}` and `{{user}}` filled in for your active persona (the arrows step through the alternate greetings), then **Description**, **Personality**, **Scenario** and **Appearance**. **Chats with this character** lists your latest chats with them; **Open beside** opens one in [split view](../home/tabs-and-drafts.md#split-view-two-pages-at-once) next to the editor.
- **Tokens** lists each prompt field with its estimated tokens, the same estimate as under each field, and a total. A chat starts with one greeting, so the total counts only the longest one.
- **Versions** is the card's version history, the same list as in **Details**.
- **Lorebooks** lists the lorebooks linked to the card, with **Open** and **Open beside**, and how many entries the embedded lorebook has. **Manage lorebooks** jumps to the card's **Lorebook** part.

The Inspector shows what you have typed, saved or not. **Hide panel** closes it and the editor is centred at the width the other editors use; **Show panel** brings it back. Marinara remembers the choice for both the character and the persona editor. On smaller windows, and on each side of a split view, there is no Inspector and the editor looks as it always did.

Nothing saves on its own. If you leave the editor with unsaved changes, Marinara asks first: **Save**, **Don't save** or **Keep editing**. If the page reloads before you save, the editor offers your unsaved changes back with **Restore** or **Discard**.

Parts that have their own guide:

| Part                              | Guide                                                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Player setup**                  | [Player Setup](interactive-onboarding.md)                                                                         |
| **Conversation profile**          | [Conversation Mode Profiles](../conversation/profiles.md)                                                         |
| **Character lorebook**            | [Linking Lorebooks to Characters](../lorebooks/linking-to-characters.md)                                          |
| **Images**                        | [Character sprites](sprites.md) and [Character and Persona Galleries](galleries.md). See [Images](#images) below. |
| **Colors** and **Roleplay stats** | [Character Colors and Roleplay Stats](colors-and-stats.md)                                                        |

The sections below cover **Details**, **Card**, **Images**, **Voice** and **Advanced**, plus avatars and version history.

## Images

**Images** gathers how a character looks in pictures. Its buttons at the top jump to each part:

- **Character sheet**: a reference image of the character. Click **Manage** to create, upload or pick one, and turn on **Use character sheet** to prefer it over the avatar when generating images. See [Character sheet](sprites.md#character-sheet).
- **Selfie instructions**: optional directions for this character's Conversation selfies, such as camera style or expressions. Noodle and Slurp can use them too when you turn that on in their settings. See [Selfies](../conversation/selfies.md).
- **Sprites**: expressions, full-body sprites and call clips. See [Character sprites](sprites.md).
- **Gallery**: images and videos kept with the character. See [Character and Persona Galleries](galleries.md).

A persona's **Images** has the same parts except **Selfie instructions**.

<a id="metadata-tab"></a>
<a id="basics"></a>

## Details

**Details** holds identity and organization details. They help you sort, share and track a card. Most are not sent to the AI.

- **Character ID**. Read-only. It appears after the card is saved. Click **Copy** to copy it.
- **Name**. The display name. It is `{{char}}` in prompts, a placeholder that Marinara replaces with the character's name.
- **Other names**. Nicknames, full names or titles the character also goes by, such as `Clark Kent, Kal-El, Mr. Kent`. Type several separated by commas and press <kbd>Enter</kbd> or click **Add**. Roleplay chats can show them in the name color, and the Character Tracker links a character it tracks under one of these names to the card. See [Character Colors](colors-and-stats.md#the-three-colors).
- **Creator**. Who made the card, for credit when you share it.
- **Version**. The card's version number, such as `1.0`, which goes out with exported cards (Chub shows it). A new card starts at `1.0`. You can type a number yourself at any time. With the **Version history** switch on, the number goes up one step (1.0 → 1.1) only when you use **Save version** at the top of the editor. **Save** keeps the number. Nothing else changes it: not creating the card or setting its first picture, not edits saved from a chat's card editor, not agents, Professor Mari, imports or exports. Version history keeps earlier versions only while this switch is on. With the switch off, the number stays as it is and **Save version** is hidden.
- **Talkativeness**. A slider from 0 to 100 percent. It sets how often this character speaks in group chats. The default is 50 percent.
- **Tags**. Type tags in the add-tag field and press <kbd>Enter</kbd> or click **Add**. Separate several tags with commas. The field suggests tags your library already uses, most used first. Remove one tag with its X, or all of them with **Remove all**.
- **Creator notes**. Private notes that are never sent to the AI.

**Split description into fields** is a button under **Version**. It moves labelled text (personality, appearance, backstory, scenario, rules, example dialogue) out of **Description** into their own fields. You see a short summary first, and applying it saves the card, with the unsplit card kept in version history. The button is off while **Description** is empty.

The **Version history** panel is also here. See [Version history](#version-history).

<a id="card-tab"></a>
<a id="personality--story"></a>
<a id="appearance"></a>

## Card

**Card** is the main writing workspace. **Description** and **Dialogue & greetings** are always shown. The other fields start as **+** buttons in one row at the end of the **Card** section, below the last field: **+ Summary**, **+ Personality**, **+ Backstory**, **+ Appearance**, **+ Wardrobe**, **+ Scenario**, **+ Public summary** and **+ Example dialogue**. A field that already holds text shows as a field instead. Click one to add the field. Each field shows an estimated token count.

| Field              | What to write                                                    | Sent to the AI                            |
| ------------------ | ---------------------------------------------------------------- | ----------------------------------------- |
| **Summary**        | A short overview for your library and card preview.              | No                                        |
| **Description**    | The character's general identity and role.                       | Every prompt                              |
| **Personality**    | Temperament, speech habits, behavior patterns.                   | Yes                                       |
| **Backstory**      | History, origin, important relationships.                        | Yes                                       |
| **Appearance**     | Looks, clothing, visual details. Also seeds an AI avatar prompt. | Yes                                       |
| **Scenario**       | The default setting for new chats with this character.           | Yes                                       |
| **Public summary** | The card minus its private parts.                                | Only where a macro or setting asks for it |

**Public summary** is what the rest of the cast could see or know about the character: looks, manner, role, reputation, and relationships that are no secret. Leave out secrets, inner thoughts, private history and instructions on how to play the character. It is never sent as part of this character's card. A prompt reads it only where you place the `{{publicFace}}` macro, or `{{personaPublicFace}}` for your persona. See [Prompt Macros](../prompts/macros.md#identity-character-and-persona-macros). In an Individual Roleplay group chat, **Others' Public summaries** sends it to the other characters' turns. See [More Individual settings](../chats/group-chats.md#more-individual-settings). An agent whose **Characters** or **Persona** source is set to **Public summary** reads it instead of the card. See [Other settings](../agents/custom-agents.md#other-settings). With **Send Public summaries** on, Impersonate in Roleplay reads it instead of the card. See [The Impersonate settings](../chats/guided-and-impersonate.md#the-impersonate-settings).

**Appearance** has two tabs, **Prose** and **Image tags**. **Prose** is the appearance text itself. **Image tags** contains short tags for image prompts, such as a LoRA trigger word (a keyword that switches on a custom image style). Typing tags ticks **Use for image prompts**, and a dot on the tab shows they are in use. While it is ticked and the box has tags, image prompts use those tags exactly as written, and the prose is included only as background information. Untick it to keep the tags without using them: image prompts then fall back to **Prose**. The AI avatar prompt is also filled in from the tags. The narrator always sees the **Prose** text. **Images** links here with **Go to Appearance**. The tab has its own wand. See [Image tags from the wand](#image-tags-from-the-wand).

Under the tags, **Negative tags** lists what the character must never be drawn with, such as `bangs` for a character whose long hair keeps getting a fringe. They share **Use for image prompts**: typing them ticks it too. With the tags above left empty, image prompts still use **Prose**, plus the negative tags. Where they go depends on the picture:

- **NovelAI with its per-character prompts**: into this character's own negative, so the other characters keep their bangs.
- **Only this character in the picture** (an illustration, a selfie, an avatar, a tracker portrait): into the picture's negative prompt.
- **Several characters on another image model**: left out of the shared negative prompt, which would hit everyone. The Illustrator still keeps those traits out of the picture.

For the Illustrator they follow **Attach card appearance**. See [Illustrator](../media/illustrator-agent.md).

The **Dialogue & greetings** section sets how a chat opens and how the character sounds:

- **First message**. The opening message of a new Roleplay chat. Conversation and Game chats do not start with a greeting.
- **Alternate greetings**. Extra opening messages. In a new Roleplay chat they become other versions (swipes) of the first message, so you can swipe to the one you want. Use the up and down controls to reorder them and the X to remove one. The first message is greeting #1, so the first alternate is greeting #2. An alternate greeting left empty is dropped when you save.
- **Group-only greetings**. Shown only when a card has them (V3 cards can). The card's author wrote them for group chats. You can edit or remove them, and they stay on the card and in its exports, but new chats in Marinara open with the first message or an alternate greeting.
- **Example dialogue**. Sample exchanges that teach the character's voice. Use `<START>` to separate exchanges and `{{user}}` and `{{char}}` as placeholders.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

Greetings and example messages can show images from the character's Gallery. See [Reuse a gallery image in messages and greetings](galleries.md#reuse-a-gallery-image-in-messages-and-greetings). When greetings show images from other websites, **Save images locally** keeps a copy in the Gallery. See [Save web images from greetings](galleries.md#save-web-images-from-greetings).

### Write a card field with the wand

**Summary**, **Description**, **Personality**, **Backstory**, **Appearance** (both its tabs), **Scenario**, **Public summary**, **Example dialogue**, **First message** and each **Alternate greeting** have an icon-only wand button above the field. Its tooltip names the field it writes.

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
| **Public summary** | The rest of the card without the private parts. |
| **Image tags** in **Appearance** | One line of image tags. See [Image tags from the wand](#image-tags-from-the-wand). |

The wand uses the model with the **Agents** job in **Connections**, or the **Main** model if there is none. If that model fails, the one you set under **If it fails** takes over.

The wand replaces only the chosen field in your unsaved draft. If generation fails, your text stays. If you edit that field while waiting, or switch to another card, a late result does not overwrite your work. **Undo** also leaves a field alone if you changed it after the wand. You do not need Professor Mari to use the wand.

#### Image tags from the wand

The wand on the **Image tags** tab of **Appearance** writes the tags from your card's appearance text, mainly **Appearance** itself. It ticks **Use for image prompts**.

- Tags already in the box that your appearance text doesn't explain, such as a LoRA trigger word, stay exactly as you wrote them, at the start of the line.
- After them come the new tags: `1girl`, `1boy` or `1other`, then lasting traits: body, hair, eyes, skin, face and markings. With no tags kept, the line starts with `1girl`, `1boy` or `1other`.
- The new tags are in English, lowercase, in the style image models know from Danbooru (an anime image site whose tags many models learned), separated by commas.
- The new tags use only traits your card states. Clothing, expressions, poses and places are left out, because they change from scene to scene.

The tags come from the model, not from a list of real Danbooru tags, so a tag can be worded in a way your image model doesn't know. Check the line and edit it before you save.

## Add an avatar

An avatar is the picture shown for the character in chat and in your library.

### Upload a picture

1. Click **Upload** on the picture tile at the top left of the editor.
2. Pick an image file. The new picture appears right away.

Once a character has an avatar, an avatar crop tool appears under **Details**. Use it to move or zoom the picture inside its circle, or to remove the avatar.

### Generate an avatar with AI

Before you start: add an image-generation connection. The AI avatar button appears only when you have one. See [Connecting to an AI Provider](../connections/connecting-to-a-provider.md).

1. Hover the avatar tile and click the wand button. The **Generate character avatar** window opens.
2. Pick an **Image generation connection**.
3. Check or edit the **Avatar prompt**. It starts from the **Image tags** of **Appearance** when **Use for image prompts** is ticked and they are filled. Otherwise it uses **Appearance**, then **Description**, then **Personality**, whichever has text first.
4. If the card already has an avatar, you can tick **Use current avatar as a reference**. If it has a [Character sheet](sprites.md#character-sheet), you can tick **Use the character sheet as a reference** and leave the prompt empty.
5. Click **Generate**. To try again, click **Regenerate**.
6. Click **Use avatar** when you like the result.

The picture size comes from the **Portraits** canvas in **Library → Chat setups → Image settings → Canvases**. It defaults to 1024 by 1024. If **Review prompts before sending** is on, a prompt review step appears before each request.

## Voice

**Voice** sets how the character sounds when text to speech reads the character's messages aloud.

- **Voice**. The voice for this character. A change saves right away, without **Save**. It is the same setting as this character's row in the **Voice** job settings in **Connections**. Leave it empty to use the default voice. If another card with a matching name has a voice (for example, this card is an alternate-universe (AU) copy of it), the empty field shows that voice's name, because this card uses it too.
- **Preview**. Plays a short line in that voice. The line says the character's name, or the **Phonetic name** when one is set.
- **Phonetic name**. An optional spelling used only to fix pronunciation. It is part of the card, so click **Save** to keep it.

If text to speech is off, or every character shares one voice, a short note replaces the **Voice** field. With one shared voice, the note offers **Use a voice per character**. **Open Text to speech settings** opens the **Voice** job settings in **Connections**. See [Text to Speech (TTS) Setup](../media/tts-setup.md).

## Advanced

**Advanced** holds prompt controls. Leave them empty for a normal character. They apply in Conversation, Roleplay and Game modes. In Conversation and Game, the preset supplies only the mode prompt (its Conversation or Game prompt). It does not turn off the character's Post-History Instructions or Depth prompt.

- **System prompt**. Character-specific instructions added through the active preset's character block, Conversation character context, or Game character card. It does not replace the chat's main system prompt, except as in SillyTavern: in a one-character Roleplay chat, a system prompt that holds `{{original}}` replaces the preset's **Main Prompt**, with `{{original}}` standing for the main prompt's text.
- **Post-history instructions**. Text placed after the chat history, right before the AI writes, such as "Stay in character".
- **Depth prompt**. Text injected into the chat history. **Depth** is how many messages back: 0 is right after the latest message. The default is 4. **Role** is **System**, **User** or **Assistant**. The default is System. With **Post-processing messages** on **Merge same-role messages** (the default), a System depth prompt is sent inside the message it lands after, yours or the AI's; see [Peek prompt](../chats/peek-prompt.md).

The **Regex scripts** section contains find-and-replace scripts for this one character. See [Regex Scripts](../extending/regex-scripts.md).

## Use an alternate field in selected chats

An alternate field gives the same character a different description, appearance, backstory or other detail in chosen chats, while everyone else keeps the original. **Description**, **Personality**, **Backstory**, **Scenario**, **Public face**, **Appearance** and **Example dialogue** each have **Add alternate field** below them. A field you have not added yet has none: click its **+** button at the end of the **Card** section first (for example **+ Backstory**).

1. Click **Add alternate field** under the field you want to vary. Marinara copies the field's text into a new alternate.
2. Optional: click its title, such as **Backstory alternate 1**, and type a name such as `Young`. Names are up to 60 characters. Leave the name empty to keep the numbered title.
3. Edit the alternate. It has its own wand, which uses the alternate's text and name as the starting details and does not change the original field. With no text and no name, it writes a version that differs from the original and your other alternates.
4. Open **Active in 0 chats** and tick the chats that should use it. Only chats that include this character are listed.
5. Click **Save**.

You can also choose from inside a chat. Open **Chat settings** and expand **Card field alternates**. It lists the chat's persona and each character in the chat that has alternates, with one menu per field. Pick **Original** or an alternate by name. The card is saved right away, and the choice applies from the next reply. The section is hidden when nothing in the chat has alternates.

Rules:

- A chat can use only one alternate per field. Ticking a chat in another alternate, or picking another one in Chat settings, moves it there.
- With no chats ticked, the alternate stays inactive for later.
- An empty alternate clears that field in its chats.
- An **Appearance** alternate has its own **Prose** and **Image tags** tabs, with its own **Negative tags**. In its chats, its tags and negative tags replace the card's. With its tags empty or unticked, image prompts use the alternate's prose, never the card's tags. A new alternate copies the card's tags too. Its **Image tags** tab has its own wand, which reads the alternate's prose and tags.
- Chat-specific scenario and image appearance overrides still win.
- **Summary** has no alternates. Ones you made in an earlier version stay in the card and its exports, but nothing uses them.
- If the character leaves a chat, its assignment pauses and resumes when you add the character again.
- Card export, import, duplication and conversion between characters and personas keep the alternate text but clear the chat ticks. Whole-profile backups keep the ticks.

To remove an alternate, click its trash button, confirm **Delete**, then **Save**. Its chats go back to the original field. The original field is never deleted with an alternate.

## Dress a character with the wardrobe

The **Wardrobe** sits right under **Appearance** in the **Card** part. It holds outfits, which add to Appearance, and transformations, which replace it, so a chat can change a character's look without copying the whole card. Pick what a character wears in **Chat settings → Wardrobe**. See [Wardrobe: Outfits and Transformations](wardrobe.md).

## Version history

While the **Version history** switch is on, each save that changes the card adds a snapshot to **Version history** under **Details**, with **Save** and **Save version** alike. Until then it reads `Previous card states will appear here after the next edit.` A counter shows how many snapshots are saved. Updating the character from a newer card always saves a snapshot first, even with the switch off. See [Update a character you already have](import-export.md#update-a-character-you-already-have).

To compare a saved version with your current card:

1. Open **Details**.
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

- **Approve** applies it and adds a version-history entry. The version number stays as it is.
- **Regenerate** asks the agent to try again.
- **Reject** dismisses it.

If the text changed since the proposal was made, the app warns you before it lets you force the edit. To turn these agents on or off, see [Agents: AI Helpers for Your Chats](../agents/agents-overview.md).

## If it did not work

- **The wand does nothing or fails.** Check that you have a working text connection. Your draft is never overwritten on failure.
- **No AI avatar button.** Add an image-generation connection first.
- **Professor Mari cannot be deleted.** She is a built-in character that Marinara resets on every start. See [Professor Mari, Your In-App Assistant](../home/professor-mari.md).

## Related guides

- [Wardrobe: Outfits and Transformations](wardrobe.md)
- [Personas](personas.md)
- [Importing and Exporting Character Cards](import-export.md)
- [Organizing Your Character Library](library-organization.md)
