# Wardrobe: Outfits and Transformations

The wardrobe holds looks a chat can put on a character or persona without copying the whole **Appearance**: everyday clothes, a swimsuit, a werewolf form or a disguise. Nothing changes until a chat picks an item, so normal play stays the same. The one exception is a [default outfit](#set-a-default-outfit).

There are two kinds of item:

- An **outfit** adds to Appearance. In chats that wear it, the AI reads Appearance followed by `Outfit (name): …`.
- A **transformation** replaces Appearance, such as a werewolf form, a power-up or a disguise. The AI reads `Form (name): …` instead of Appearance, and the default outfit comes off with it. An outfit picked in the chat can still be worn on top.

An item without prose still counts. The AI reads its description instead, or its ticked image tags without one, such as `Outfit (Pyjamas): striped flannel pyjamas`, or `Current outfit: name` when it has none of them. A transformation without prose doesn't replace Appearance: the card's Appearance and default outfit stay, with the transformation's line after them. A look that is only a name and a sprite folder isn't lost.

## Add an outfit or transformation

The **Wardrobe** sits under the **Appearance** field, in the **Appearance** section of the Character Editor or Persona Editor. See [Creating and Editing Characters](creating-and-editing-characters.md).

1. Click **Add outfit** or **Add transformation**.
2. Optional: click its title, such as **Outfit 1**, and type a name such as `Pyjamas`. Names are up to 60 characters.
3. Optional: type a one-line **Description**, such as `white terry bathrobe`, up to 120 characters. It shows under the item's menu in **Chat Settings → Wardrobe**, and the Character Tracker reads it to pick the item. The story sees it in the short `<current_wardrobe>` reminder while the item is worn, or when a [keyword tag](#bring-up-an-item-with-keyword-tags) brings it up.
4. Write what it looks like on the **Prose** tab, or sketch a few words and let the wand finish it. See [Finish an item with the wand](#finish-an-item-with-the-wand). Switch between **Outfit** and **Transformation** at any time; the **?** next to the switch explains both.
5. Optional: open **Image tags** and add tags and **Negative tags** for image prompts, as on Appearance.
6. Optional: pick a sprite folder under **Sprites**, such as a `Pyjamas` folder. The menu lists expressions and full-body folders; a faces folder and a full-body folder with the same name are one choice, and a folder with only one kind says so, such as `Beach (full-body only)`. Make folders in the **Images** section, under **Sprites**. See [Character Sprites](sprites.md#folders-and-selection).
7. Optional: open **Images** and click **Add image** to add up to four pictures of the look, with a caption each, or **Generate with AI** to draw one. See [Generate a picture of an item](#generate-a-picture-of-an-item).
8. Optional: under **Tags**, type labels such as `date, sportswear` and press <kbd>Enter</kbd> or click **Add**. The list under the field suggests tags from the card's other items. Click a tag to make it a keyword: it glows and shows a key. See [Bring up an item with keyword tags](#bring-up-an-item-with-keyword-tags).
9. Optional, outfits only: click the star next to the delete button to make it the card's default outfit. Only one outfit can be the default; starring another moves it.
10. Click **Save**.

A wardrobe holds up to 100 items.

To remove an item, click its trash button, confirm **Delete**, then **Save**. Chats that picked it stop wearing it; their other pick stays.

## Wear an item in a chat

1. Open **Chat Settings** and expand **Wardrobe**.
2. Find the character or persona. Each one with wardrobe items gets an **Outfit** menu, and a **Form** menu when the card has a transformation.
3. Pick an item. Pick **None** to take the outfit off, or **Original** to drop the transformation.

When the card has a default outfit, the menu also has **Default (name)**, which is what a chat wears until you pick something else, and lists the same outfit by its name as a full pick. While a transformation with prose is picked, the menu starts at **None** instead, since the transformation takes the quiet default off. Each menu clears only its own pick, so the card is back as written once both are cleared. The choice is saved to the chat, not the card, and applies from the next reply.

### Let the Character Tracker change outfits

The Character Tracker can change the outfit and form for you. Turn on **Change outfits and forms from the story** in its **Wardrobe** settings. When a reply has a character change clothes or transform, the tracker picks the matching outfit or form from that character's wardrobe, and a short note tells you what changed.

- It can also take an outfit off, for clothing no outfit describes (a bathrobe after a shower): the character then wears what the tracker writes in their **Outfit** field, without the default outfit too.
- Naming the default outfit puts it back on quietly, or over a transformation with prose, puts it on as a pick. Ending a transformation brings back their original form.
- It never changes the persona. For that, turn on the same setting in **Persona Stats**, which then changes the persona's outfit and form the same way. A persona that is also one of the chat's characters is left to the Character Tracker.
- A name that matches no item keeps the pick as it is.
- Lock a character's **Outfit** field in the tracker to keep their outfit, or their **Appearance** field to keep their form.

The narrator sees the new outfit from the next reply on. A swipe or a regenerated reply does not undo the change; pick the outfit again in **Wardrobe** if you want it back. See [Downloadable Agents Reference](../agents/built-in-agents.md).

## Set a default outfit

The default outfit is what the character wears in a chat that picks no outfit, such as their usual clothes. To set it, click the star on an outfit.

It works like a picked outfit: the AI reads it after Appearance, and its image tags, sprite folder and reference images apply. It is quiet, though: a picked outfit is also repeated to the AI after the chat history so the narrator doesn't lose it, and the default is not, so the story can change clothes freely.

- Picking another outfit in a chat replaces it; picking **Default (name)** again brings it back.
- **None** takes the outfit off completely, default included, so the chat reads the card's Appearance as written.
- A worn transformation with prose takes the default off too, since it brings its own look, clothes or none.
- The menu also lists the default outfit under its own name: picking it there wears it as a full outfit, reminder included, and it stays on under any transformation.

## Finish an item with the wand

The wand at the end of an open item's **Prose** and **Image tags** row rewrites that item; it never makes a new one. Make an item, sketch a few things, such as the name `outfit a for beach` and a line of prose, then click the wand.

- On **Prose** it writes the name, **Description** and prose from what the item has so far, with the card's **Description** and **Appearance** as reference. An outfit gets only what is worn and carried; a transformation gets the whole changed look. A name that already reads as final, such as `Beach bikini set`, stays; a draft one is replaced.
- On **Image tags** it writes the item's tags: clothing tags for an outfit, since the card's own tags already cover the body, and the whole look for a transformation, whose tags replace the card's. Tags already there that the item's text doesn't explain, such as a LoRA trigger, stay first, and **Negative tags** are left alone.

It uses the same connection as the card's wand (see [Write a card field with the wand](creating-and-editing-characters.md#write-a-card-field-with-the-wand)) and changes only your unsaved draft. If you edit those fields while it runs, or switch cards, the late result does not overwrite your work.

## Generate a picture of an item

In an item's **Images**, click **Generate with AI**. The avatar's generator opens, framed head to feet so the whole outfit shows. Its prompt is filled in the way a chat wearing only that item would send it: **Appearance** with the outfit after it, or only the transformation, as image tags when the card uses them, with their negative tags. The card's avatar is offered as the likeness reference. Click **Add to Pictures** to add the result to the item's pictures, where you can caption it or tick **Avatar while worn**.

## Use a picture as the avatar while worn

1. Open an outfit's or transformation's **Images**. You can also click the round picture on the item's row, which opens them for you.
2. Under one picture, tick **Avatar while worn**.
3. Optional: click **Adjust crop** to frame it like an avatar.

In a chat that wears the item, that picture replaces the character's or persona's avatar. It shows next to messages (older ones too), in the chat header and in the tracker's portraits. The card keeps its own avatar: the library shows the plain one, and each other chat follows its own wardrobe picks.

- A worn transformation decides. It shows its own marked picture, or the plain avatar if it has none, even when the outfit under it has one.
- Expression sprites still come first, where they replace avatars (**Expression Avatars**, **Use expression sprites for tracker portraits**). So does a scene portrait set in the tracker.
- The chat list and notifications keep the plain avatar.

Each picture also has **Reference for image generation**, on by default. Untick it for a picture that should only be the avatar: it then never goes to image generation. The two are separate, so a clean portrait can be the avatar while a character sheet with several views is the reference. For a transformation, its first picture that is a reference is the one that replaces the avatar or Character Sheet in image generation.

## Bring up an item with keyword tags

Keyword tags bring up outfits and transformations the character has but isn't wearing, when the story heads their way. When one of the last two messages names a keyword (as a whole word, upper or lower case alike), the `<current_wardrobe>` note lists that item with its description, such as `Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change` or `Forms Miyu can take that fit the scene, to use only if the story calls for one`.

It lists at most three items per character each turn; when more match, such as several `casual` outfits, they take turns. Items already worn are never listed, and the tags themselves never reach the AI.

Other tags only label items for you and for agents. They don't change the order, and are never sent to the AI or to image prompts. A folded item shows its tags under the name. An item takes up to 20 tags of up to 40 characters; a tag that only differs in case from one already there is dropped. Agent packages can list items with their tags and pick one by tag, such as an outfit tagged `date`, and can change an item's tags without touching the rest of the card. **Professor Mari** can read and write them too.

## Import or export a wardrobe

Click **Import / Export** in the **Wardrobe** to open **Import / Export wardrobe**.

- **Export JSON** downloads the card's outfits and transformations as one JSON file. Tick **Include N pictures** (N is the number of pictures) to put the reference and avatar pictures inside the file, which makes it larger.
- **Import JSON** loads items from a Marinara wardrobe export, a Slurp wardrobe, a character card JSON or a list of outfits. Drop files on the box, or paste JSON, then click **Preview items**. Tick the items you want and click **Import N items**. Turn on **Replace current wardrobe** to replace your items instead of adding after them.

Items over the 100-item limit are left out. Click **Save** to keep the imported items.

## How the wardrobe is used

This section is reference for what each part of Marinara does with a worn item.

### The narrator

In a chat where something is worn, the prompt ends with a short `<current_wardrobe>` note after the chat history. It gives each worn transformation and outfit in one short line, its description or else the start of its prose (such as `Raven has taken the "Possessed" form: white hair, red glowing eyes, horns, dark aura.`), for the characters and the persona, and says a form changes the character's appearance and an outfit replaces the clothing in it. The full look stays in Appearance. Items brought up by keyword tags follow. Chats that wear nothing and match no keyword don't get it.

To put the note somewhere else in Roleplay, add a **Current Wardrobe** marker to your [preset](../prompts/presets.md) and drag it there; hide the marker to leave the note out. Presets can also place the outfit on its own with `{{outfit}}` and `{{personaOutfit}}`. They are empty when nothing is worn. Appearance already includes the outfit, so most presets need neither.

### Image prompts

- When the card uses **Image tags**, an outfit's ticked tags go after them. Without ticked tags, its prose is added instead. Its **Negative tags** are added to the card's.
- A transformation's ticked tags and negative tags replace the card's. Without them, image prompts use the transformation's prose, never the card's tags. A transformation with neither prose nor ticked tags keeps the card's tags.
- What the scene describes, including the Character Tracker's outfit line, still wins over the wardrobe.

### Sprites

While a chat wears an item with a sprite folder, the chat shows that folder's sprites, and the folder of the other kind (expressions or full-body) with the same name, as soon as the item is worn. The **Expression Engine** picks from them too.

- For an outfit, an expression the folder lacks comes from your unfiled sprites, or else from another folder.
- A transformation shows only its own folder's sprites; only when it has no faces, or no full-body sprites, do those come from the rest.
- With a transformation and an outfit both worn, the transformation's folder wins. A folder that was deleted counts as none.
- A 2D avatar built from sprites follows the same folder, and a saved PNGTuber setup shows the folder's version of each face when it has one.

While an item isn't worn, its folder stays out of the Expression Engine's plain picks: a plain `neutral` shows your unfiled `neutral`, not the outfit's `neutral_white`. The engine still sees those sprites and can pick one by its full name, and an expression only that folder has is still used. Folders no item links work as before.

In **Images → Sprites**, a linked folder shows a badge such as **Outfit · White Raven**; click it to open that item in the Wardrobe. Back in the item, **Show White Raven in Sprites** under the folder picker opens the folder.

### Reference pictures

With **Send Avatar References** on, the Illustrator, selfies and clips (except a clip that starts from the avatar) send a worn outfit's reference pictures after the avatar or Character Sheet, and a worn transformation's first reference picture instead of them. A picture with **Reference for image generation** off is never sent.

- For the Illustrator they follow **Reference pictures go to**, so its prompt writer can see them too. See [Illustrator](../media/illustrator-agent.md). Selfies always send them to the image model, like the avatar.
- Every character's own picture comes first; outfit pictures fill the places left.
- An image service that starts the picture from its first reference, such as Stability AI, gets only a transformation's first reference picture.
- A clip whose first frame is the avatar sends no wardrobe pictures: it starts from the avatar, or a sprite without one.
- Regenerating an image sends the same pictures again, as far as the connection you regenerate with takes them: one that starts from its first reference gets only the transformation pictures.
- Exported cards carry the pictures.
- On NovelAI V5, tick **Only the outfit** under an outfit picture when someone else wears the clothes in it: NovelAI then takes the clothes, not that person's face. See [Image providers](../media/image-providers.md).

## Related guides

- [Creating and Editing Characters](creating-and-editing-characters.md)
- [Personas](personas.md)
- [Character Sprites](sprites.md)
- [Chat Settings](../chats/chat-settings.md)
- [Illustrator](../media/illustrator-agent.md)
