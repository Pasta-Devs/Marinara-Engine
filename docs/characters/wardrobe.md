# Wardrobe: Outfits and Transformations

The wardrobe stores looks that you can apply to a character or persona in a chat without copying the whole **Appearance**: everyday clothes, a swimsuit, a werewolf form or a disguise. Nothing changes until you pick an item in a chat. The one exception is a [default outfit](#set-a-default-outfit).

There are two kinds of item:

- An **outfit** adds to Appearance. In chats that wear it, the AI reads Appearance followed by `Outfit (name): …`.
- A **transformation** replaces Appearance, such as a werewolf form, a power-up or a disguise. The AI reads `Form (name): …` instead of Appearance, and the default outfit is removed too. An outfit you pick in the chat can still be worn with the transformation.

You can use an item that has no prose. The AI reads its description instead, or its ticked image tags if there is no description, such as `Outfit (Pyjamas): striped flannel pyjamas`, or `Current outfit: name` when it has none of them. A transformation without prose doesn't replace Appearance: the card's Appearance and default outfit stay, with the transformation's line after them. An item that has only a name and a sprite folder still works.

## Add an outfit or transformation

The **Wardrobe** sits under the **Appearance** field, in the **Appearance** section of the character editor or persona editor. See [Creating and Editing Characters](creating-and-editing-characters.md).

1. Click **Add outfit** or **Add transformation**.
2. Optional: click its title, such as **Outfit 1**, and type a name such as `Pyjamas`. Names are up to 60 characters.
3. Optional: type a one-line **Description**, such as `white terry bathrobe`, up to 120 characters. It shows under the item's menu in **Chat settings → Wardrobe**, and the Character Tracker reads it to pick the item. The narrator sees it in the short `<current_wardrobe>` reminder while the item is worn, or when a [keyword tag](#bring-up-an-item-with-keyword-tags) brings it up.
4. Write what it looks like on the **Prose** tab, or type a few words and let the wand finish it. See [Finish an item with the wand](#finish-an-item-with-the-wand). Switch between **Outfit** and **Transformation** at any time; the **?** next to the switch explains both.
5. Optional: open **Image tags** and add tags and **Negative tags** for image prompts, as on Appearance.
6. Optional: pick a sprite folder under **Sprites**, such as a `Pyjamas` folder. The menu lists expressions and full-body folders; a faces folder and a full-body folder with the same name are one choice, and a folder with only one kind says so, such as `Beach (full-body only)`. Make folders in the **Images** section, under **Sprites**. See [Character sprites](sprites.md#folders-and-selection).
7. Optional: open **Images** and click **Add image** to add up to four pictures of the look, with a caption each, or **Generate with AI** to draw one. See [Generate a picture of an item](#generate-a-picture-of-an-item).
8. Optional: under **Tags**, type labels such as `date, sportswear` and press <kbd>Enter</kbd> or click **Add**. The list under the field suggests tags from the card's other items. Click a tag to make it a keyword: it glows and shows a key. See [Bring up an item with keyword tags](#bring-up-an-item-with-keyword-tags).
9. Optional, outfits only: click the star next to the delete button to make it the card's default outfit. Only one outfit can be the default. If you star another outfit, that one becomes the default.
10. Click **Save**.

A wardrobe holds up to 100 items.

To remove an item, click its trash button, confirm **Delete**, then **Save**. Chats that picked the item stop wearing it. Their other wardrobe pick stays.

## Wear an item in a chat

1. Open **Chat settings** and expand **Wardrobe**.
2. Find the character or persona. Each one with wardrobe items gets an **Outfit** menu, and a **Form** menu when the card has a transformation.
3. Pick an item. Pick **None** to take the outfit off, or **Original** to drop the transformation.

When the card has a default outfit, the menu has **Default (name)**, which is what a chat wears until you pick something else. The menu also lists the same outfit under its own name, which [wears it as a full outfit](#set-a-default-outfit). While a transformation with prose is picked, the menu shows **None** instead of the default, because the transformation removes the default outfit. Each menu clears only its own pick, so clear both to get the card's original look back. The choice is saved to the chat, not the card, and applies from the next reply.

### Let the Character Tracker change outfits

The Character Tracker can change the outfit and form for you. Turn on **Change outfits and forms from the story** in its **Wardrobe** settings. When a character changes clothes or transforms in a reply, the tracker picks the matching outfit or form from that character's wardrobe, and a short note tells you what changed.

- The tracker can also remove an outfit, for example when the character wears something that no outfit describes, such as a bathrobe after a shower. The character then wears what the tracker writes in their **Outfit** field, and the default outfit is removed too.
- If the tracker picks the default outfit, it goes back to being the [default](#set-a-default-outfit). If a transformation with prose is active, the outfit is instead worn as a full pick. When a transformation ends, the character returns to their original form.
- The Character Tracker never changes the persona. For that, turn on the same setting in **Persona Stats**, which then changes the persona's outfit and form the same way. A persona that is also one of the chat's characters is left to the Character Tracker.
- If the tracker names an item that does not exist, the current pick stays.
- Lock a character's **Outfit** field in the tracker to keep their outfit, or their **Appearance** field to keep their form.

The narrator sees the new outfit from the next reply on. A swipe or a regenerated reply does not undo the change; pick the outfit again in **Wardrobe** if you want it back. See [Downloadable Agents Reference](../agents/built-in-agents.md).

## Set a default outfit

The default outfit is what the character wears in a chat that picks no outfit, such as their usual clothes. To set it, click the star on an outfit.

A default outfit works like a picked outfit: the AI reads it after Appearance, and its image tags, sprite folder and reference images apply. There is one difference. A picked outfit is also repeated to the AI after the chat history, so the narrator doesn't forget it. The default outfit is not repeated, so characters can change clothes freely in the story.

- Picking another outfit in a chat replaces it; picking **Default (name)** again brings it back.
- **None** takes the outfit off completely, default included, so the chat reads the card's Appearance as written.
- A worn transformation with prose also removes the default outfit, because the transformation describes the whole look, with or without clothes.
- The menu also lists the default outfit under its own name: picking it there wears it as a full outfit, reminder included, and it stays on under any transformation.

## Finish an item with the wand

The wand at the end of an open item's **Prose** and **Image tags** row rewrites that item. It never makes a new one. Make an item, type a few notes, such as the name `outfit a for beach` and a line of prose, then click the wand.

- On **Prose** it writes the name, **Description** and prose from what the item has so far, with the card as reference. It also reads the names and descriptions of your other items, so it does not repeat one. For an outfit, the wand describes only what is worn and carried. For a transformation, it describes the whole changed look. It keeps a name that looks finished, such as `Beach bikini set`, and replaces a draft name.
- On **Image tags** it writes the item's tags: clothing tags for an outfit, since the card's own tags already cover the body, and the whole look for a transformation, whose tags replace the card's. Existing tags that don't come from the item's text, such as a LoRA trigger, are kept at the start, and **Negative tags** are left alone.

It uses the same connection as the card's wand (see [Write a card field with the wand](creating-and-editing-characters.md#write-a-card-field-with-the-wand)) and changes only your unsaved draft. To get the earlier item back, click **Undo** in the message that appears when it is done. If you edit those fields while it runs, or switch cards, the late result does not overwrite your work.

## Generate a picture of an item

In an item's **Images**, click **Generate with AI**. The avatar generator opens and is set to draw the character from head to toe, so the whole outfit is visible. Its prompt is filled in the way a chat wearing only that item would send it: **Appearance** with the outfit after it, or only the transformation, as image tags when the card uses them, with their negative tags. The card's avatar and [Character sheet](sprites.md#character-sheet) are offered as the likeness reference. Click **Add to pictures** to add the result to the item's pictures, where you can caption it or tick **Avatar while worn**.

## Use a picture as the avatar while worn

1. Open an outfit's or transformation's **Images**. You can also click the round picture on the item's row, which opens them for you.
2. Under one picture, tick **Avatar while worn**.
3. Optional: click **Adjust crop** to frame it like an avatar.

In a chat where the item is worn, that picture replaces the character's or persona's avatar. It shows next to messages (older ones too), in the chat header and in the tracker's portraits. The card keeps its own avatar: the library shows the plain one, and every other chat uses its own wardrobe picks.

- A worn transformation takes priority over the outfit. The chat shows the transformation's marked picture, or the plain avatar if it has none, even when the outfit has a marked picture.
- Expression sprites still come first, where they replace avatars (**Expression avatars**, **Use expression sprites for tracker portraits**). So does a scene portrait set in the tracker.
- The chat list and notifications keep the plain avatar.

Each picture also has **Reference for image generation**, on by default. Untick it for a picture that should only be the avatar: it then never goes to image generation. The two are separate, so a clean portrait can be the avatar while a character sheet with several views is the reference. For a transformation, its first picture that is a reference is the one that replaces the avatar or character sheet in image generation.

## Bring up an item with keyword tags

Keyword tags bring up outfits and transformations the character has but isn't wearing, when the story makes them relevant. When one of the last two messages names a keyword (as a whole word, upper or lower case alike), the `<current_wardrobe>` note lists that item with its description, such as `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` or `Forms Miyu can take that fit the scene, to use only if the story calls for one`.

It lists at most three items per character each turn. When more match, such as several `casual` outfits, Marinara rotates through them. Items already worn are never listed, and the tags themselves never reach the AI.

Tags that are not keywords only label items for you and for agents. They don't change the order of items, and are never sent to the AI or to image prompts. A folded item shows its tags under the name. An item takes up to 20 tags of up to 40 characters; a tag that differs only in upper or lower case from an existing tag is not added. Agent packages can list items with their tags and pick one by tag, such as an outfit tagged `date`, and can change an item's tags without touching the rest of the card. **Professor Mari** can read and write them too.

## Import or export a wardrobe

Click **Import / Export** in the **Wardrobe** to open **Import / Export wardrobe**.

- **Export JSON** downloads the card's outfits and transformations as one JSON file. Tick **Include N pictures** (N is the number of pictures) to put the reference and avatar pictures inside the file, which makes it larger.
- **Import JSON** loads items from a Marinara wardrobe export, a Slurp wardrobe, a character card JSON or a list of outfits. Drop files on the box, or paste JSON, then click **Preview items**. Tick the items you want and click **Import N items**. Turn on **Replace current wardrobe** to replace your items instead of adding after them.

Items over the 100-item limit are left out. Click **Save** to keep the imported items.

## How the wardrobe is used

This section is reference for what each part of Marinara does with a worn item.

### The narrator

In a chat where something is worn, the prompt ends with a short `<current_wardrobe>` note after the chat history. It gives each worn transformation and outfit one short line with its description, or the start of its prose if it has no description (such as `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`), for the characters and the persona, and says a form changes the character's appearance and an outfit replaces the clothing in it. The full description stays in Appearance. Items brought up by keyword tags are listed next. A chat where nothing is worn and no keyword matches does not get the note.

To put the note somewhere else in Roleplay, add a **Current wardrobe** marker to your [preset](../prompts/presets.md) and drag it there. Hide the marker to leave the note out. Presets can also place the outfit on its own with `{{outfit}}` and `{{personaOutfit}}`. They are empty when nothing is worn. Appearance already includes the outfit, so most presets need neither.

### Image prompts

- When the card uses **Image tags**, an outfit's ticked tags go after them. Without ticked tags, its prose is added instead. Its **Negative tags** are added to the card's.
- A transformation's ticked tags and negative tags replace the card's. Without them, image prompts use the transformation's prose, never the card's tags. A transformation with neither prose nor ticked tags keeps the card's tags.
- The scene description, including the Character Tracker's outfit line, still takes priority over the wardrobe.

### Sprites

While an item with a sprite folder is worn, the chat shows that folder's sprites. It also uses the folder with the same name of the other kind (expressions or full-body). The **Expression Engine** picks from them too.

- For an outfit, an expression the folder lacks comes from your unfiled sprites, or else from another folder.
- A transformation shows only the sprites in its own folder. Only if the folder has no expression sprites, or no full-body sprites, does Marinara use your other sprites of that kind.
- With a transformation and an outfit both worn, the transformation's folder wins. A deleted folder counts as no folder.
- A 2D avatar built from sprites follows the same folder, and a saved PNGTuber setup shows the folder's version of each face when it has one.

While an item isn't worn, the Expression Engine does not use its folder for a plain expression name: a plain `neutral` shows your unfiled `neutral`, not the outfit's `neutral_white`. The engine still sees those sprites and can pick one by its full name, and an expression only that folder has is still used. Folders no item links work as before.

In **Images → Sprites**, a linked folder shows a badge such as **Outfit · White Raven**; click it to open that item in the Wardrobe. Back in the item, **Show White Raven in Sprites** under the folder picker opens the folder.

### Reference pictures

With **Send avatar references** on, the Illustrator, selfies and clips (except a clip that starts from the avatar) send a worn outfit's reference pictures after the avatar or character sheet. For a worn transformation, they send its first reference picture instead of the avatar or character sheet. A picture with **Reference for image generation** off is never sent.

- For the Illustrator they follow **Reference pictures go to**, so its prompt writer can see them too. See [Illustrator](../media/illustrator-agent.md). Selfies always send them to the image model, like the avatar.
- Each character's own picture is sent first. Outfit pictures use any remaining reference slots.
- An image service that starts the picture from its first reference, such as Arli AI, gets only a transformation's first reference picture.
- A clip whose first frame is the avatar sends no wardrobe pictures: it starts from the avatar, or a sprite without one.
- Regenerating an image sends the same pictures again, if the connection you regenerate with accepts them. A connection that starts from its first reference gets only the transformation pictures.
- Exported cards carry the pictures.
- On NovelAI V5, tick **Only the outfit** under an outfit picture when someone else wears the clothes in it: NovelAI then takes the clothes, not that person's face. See [Image providers](../media/image-providers.md).

With **Send avatar references** off, no wardrobe pictures are sent. A character sheet with **Use as reference for illustrations** on still goes to illustrations and selfies, except while a transformation with a reference picture is worn, because the sheet would show the wrong look.

## Related guides

- [Creating and Editing Characters](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Character sprites](sprites.md)
- [Chat settings](../chats/chat-settings.md)
- [Illustrator](../media/illustrator-agent.md)
