# Roleplay Backgrounds

A Roleplay chat shows a full-scene image behind your messages. You can let the **Background** agent pick it after each reply, make a new one by hand, or choose one image for a single chat. When the image changes, Marinara fades from the old one to the new one.

Image generation is not required. Without an image generation account, the backdrop is a solid color and the chat works as text.

Pinned places and labelled gallery backgrounds switch the picture automatically only when Marinara knows where the story is: from the **World State** agent's location, or from **World Maps**. Without either, the Background agent still sees gallery backgrounds by their places.

## Set a background for one chat

Use this to keep the same image behind the chat you have open, instead of letting the agent choose. It changes only that chat.

1. Open the chat, then open **Chat settings** with the sliders button in the chat, and expand **Background**.
2. Click **Choose from library** and pick an uploaded image or one of the game asset backgrounds.

You see the image behind your messages. To go back to the default, click **Reset to default** on the preview. **Settings → Appearance → Backgrounds** has the same picker. For uploading, folders, tags and the default backdrop for new Roleplay chats, see [Chat Backgrounds](../appearance/chat-backgrounds.md).

## Let the Background agent pick the backdrop

The **Background** agent is a helper that runs alongside replies. After each reply, it reads the current scene and picks the image that fits best from all your backgrounds. It picks existing images only. The **Illustrator** agent makes new ones automatically.

Before you start: install **Background** from **Agents → Agent organizer**.

1. Open your Roleplay chat.
2. Open **Chat settings** with the sliders button in the chat.
3. Open **Agents** and turn on **Enable agents**.
4. Add the **Background** agent.

The backdrop now changes automatically as the story moves between places.

The agent reads text, not pictures, so it chooses a picture by these names and labels:

- **Library pictures** by their file name and tags, including ones in folders.
- **Gallery backgrounds** of the chat's characters and persona by the places they are labelled with (such as `dorm kitchen`) and their description.
- **Pinned places** in this chat. The agent treats the place names as names for the pinned picture.

A library picture whose file name is only random letters and numbers (such as `70c60b32-6b8c-….jpg`) and that has no tags is left out, because nothing says which place it shows. Give it a place tag or a clear name to make it pickable. When none of your pictures shows the place in the scene, the agent keeps the current picture instead of guessing.

**Chat settings → Background** shows why the current picture was picked, under its preview. The line goes away when you pick a picture yourself.

If it did not work: with only one or two backgrounds, the agent keeps picking those. Add more to your library. If it is slow, check the agent's connection: if that connection runs one request at a time, the Background agent waits for other agents (such as Lorebook Keeper) to finish.

## Reuse pictures you already have

When Illustrator makes backgrounds on its own and the story moves to a new place, it first checks for a background you pinned to the place (see [Pin a background to a place](#pin-a-background-to-a-place)). In a pinned place, Illustrator does not paint a new background. It paints only weather and time of day versions of the pinned picture, when those settings are on. Otherwise it looks in your background library. A picture matches a place when its file name, or one of its tags of two or more words, appears in the World State location. For example, `john-bedroom.png` serves "Smith House, John's bedroom". Case, accents and "'s" don't matter, and the most specific name wins over a plain `bedroom.png`.

Without a World State location, the place name Illustrator writes for the new background is matched the same way. If a picture matches, Marinara shows it and does not paint a new one. Only a place with no match gets a new picture.

To make sure a place always gets the same picture, name the file after the place (`kitchen.png` for "Kitchen"). A tag works too when it has two or more words, such as `smith house kitchen`; one-word tags like `kitchen` or `night` are ignored, because they usually describe how a picture looks.

## Weather versions of backgrounds

With this on, the background follows the story's weather. When it starts raining at the inn, Illustrator repaints the inn's background with rain on the windows. Indoors, the moving rain falls only behind the window glass, never across the room.

1. Open **Chat settings → Agents → Illustrator**.
2. Turn on **Weather versions of backgrounds**.

It needs an image model that can start from a picture. Most can, including OpenAI, Gemini, NovelAI and ComfyUI with an image input. With a model that can't, the picture does not change.

What happens:

- Each picture and weather is painted **once**. When the same weather returns at the same place, for example when the story goes back to the inn in the rain, Marinara shows the saved version again at no cost.
- The version is saved next to the original as `name--wx-rain.png`. The other weather names are `storm`, `snow`, `blizzard`, `hail`, `fog`, `sand`, `ash`, `embers`, `blossom` and `aurora`, plus `clear` for a dry copy of a picture first made in bad weather. Unusual weather gets a version in the story's own words: a meteor shower is `name--wx-meteor-shower.png`.
- Clear, sunny, cloudy, windy and other mild weather use the plain picture.
- Illustrator reads the weather from the **World State** agent, or from a decision model check (below).
- Weather versions work for every background in your library, whether you picked it, the Background agent picked it or Illustrator painted it. They also work for pinned places and gallery backgrounds that follow a character. The **Background** agent picks among your plain pictures, and the matching weather version is shown when one exists.

### Windows: where the moving weather falls

The first time an indoor picture gets a weather version, Illustrator also asks the image model where the picture's windows are. Marinara saves the answer as a small black and white stencil (a mask that marks the glass), and every weather version of that room uses it. The moving weather (rain lines, snowflakes, petals) is then drawn only on the glass.

- A room with no windows gets no moving weather, only the weather's colour and lightning flashes.
- An aurora, a meteor shower and other weather with nothing falling have no moving weather. The painted picture shows them.
- Stencils are kept in `backgrounds/weather-masks` in your data folder.

### Remake a weather picture or its windows

While the chat shows a weather version, **Chat settings → Agents → Illustrator** has a row under **Weather versions of backgrounds** named after the weather, such as **This rain picture**:

- **Remake picture** paints this weather version again from the plain picture.
- **Remake windows** asks the image model for the window stencil again. Use it when rain falls on the cushions or misses a window.
- **No moving weather** turns the stencil off for this room. The room's weather versions then show only the weather's colour and lightning. **Remake windows** turns the moving weather on again.

If it did not work: check that the chat's World State shows a **Weather** (or that the weather check below is on), and that **Illustrator** is added to the chat with an image model.

## Time of day versions of backgrounds

With this on, the background follows the story's clock. When night falls at the inn, Illustrator repaints the inn's background at night: the sky outside is dark, and the lamps and candles are lit. The place, the layout and the camera angle stay the same. Only the light changes.

1. Open **Chat settings → Agents → Illustrator**.
2. Turn on **Time of day versions of backgrounds**.

Like weather versions, it needs an image model that can start from a picture.

What happens:

- There are four times: **dawn**, **day**, **sunset** and **night**. The World State time decides which one is used. Marinara reads a clock time (`7:40 PM`, `21:15`) first. Without one, it reads words such as "dusk", "midnight" or "early morning". Before 5 AM and from 8 PM is night, 5 to 7 AM dawn, 7 AM to 5 PM day, 5 to 8 PM sunset.
- Marinara assumes a picture shows the time of day it was painted for. Illustrator records that time for the pictures it paints. For other pictures, Marinara uses a time word in the file name or a tag (`tavern-night.png`, `#sunset`). A picture without one counts as day. So a daytime picture gets a night version, and a picture painted at night gets a day version but never a second night version.
- Each picture and time is painted **once** and shown again at no cost. Versions are saved next to the original as `name--tod-night.png` (also `--tod-dawn`, `--tod-day` and `--tod-sunset`).
- With weather versions also on, one picture covers both: rain at night is `name--wx-rain--tod-night.png`, painted once from the plain picture. When only the weather changes, the time of day stays the same, and the other way round.
- The time is checked after every reply, not only on Illustrator's run interval, so the night picture shows as soon as the World State clock reaches night. Only a change of time works this way. A new place still waits for Illustrator's next run (or for the new-place check below).
- Marinara does not draw its sky tint, sun, moon or stars over a time of day version, because the picture already has its own sky.
- Without a World State time, a decision model check can detect the time of day (below).

While the chat shows a time of day version, the same row as for weather versions appears, named for example **This night picture**, with **Remake picture**.

In the **Backgrounds** picker, versions are grouped under their plain picture, and the picture's card shows how many versions there are. Press **Versions** next to the background count to show every version as a card of its own.

## Check every reply with a decision model

Illustrator normally looks at the scene only on its run interval, so a new place can wait a few replies for its background. A [Decision model](../connections/decision-models.md), a small yes-or-no model, can check every reply instead.

Before you start: choose a decision model in **Connections**, and turn on **Generate scene backgrounds**, **Weather versions of backgrounds**, **Time of day versions of backgrounds**, or any mix.

1. Open **Chat settings → Agents → Illustrator**.
2. Under **Decision model checks**, pick one check, such as **The scene moved to a new place**, **The weather changed** or **The time of day changed**, or all of the ones that are on, such as **New place, weather and time of day changes**. Only checks for settings that are on are listed. It is **Off** by default.

After each reply:

- The new-place check asks whether the latest message moves the scene to a new place. On a yes, Marinara sets a background for the new place and reuses one you have when it can. The prompt model writes a prompt for a new background only after a yes.
- The weather check asks whether the weather changes in the latest message. A yes shows or paints the weather version of the current background. Without a World State weather, the decision model also picks the kind of weather.
- The time of day check asks whether the time of day changes in the latest message. A yes shows or paints the time of day version of the current background. Without a World State time, the decision model also picks dawn, day, sunset or night.
- The checks only add extra moments when Marinara acts. Illustrator's scheduled run and World State location changes still work as before.
- With no answer (no model, a timeout or an error), the check is skipped.

If it did not work: with no decision model chosen, the list is greyed out and says where to pick one.

## Generate a background by hand

Click **Background** in the **Gallery** section of **Chat settings** to make a new backdrop from the current scene. It needs the **Illustrator** agent installed (not added to the chat) and an image account. The new image is added to your background library and applied to the scene. For the steps and what to do if it fails, see [Generating and applying a background from the Gallery](../media/scene-backgrounds.md#generating-and-applying-a-background-from-the-gallery).

## Make a weather or time of day version yourself

Your picture shows the bedroom by day, but the story starts there at night in the rain. You don't have to wait for Illustrator:

1. Open **Chat settings** with the sliders button in the chat, and expand **Background**. The chat needs a background picked.
2. Under **Make a version of this background**, pick a **Weather** and a **Time of day**. **As painted** keeps that part as the picture shows it.
3. Click **Make version**.

Illustrator's image account repaints the picture from the original (this also works for a gallery picture), and the chat shows the new version. The version is saved in your background library, so the story can use it later without making it again. If that version already exists, Marinara shows it right away. The image account has to be able to start from a picture.

## Pin a background to a place

Use this when a place in your story should always look the same: John's bedroom always shows `john-bedroom`, and your own bedroom always shows `my-bedroom`. When the story arrives at a pinned place, Marinara shows that place's picture, even if the Background agent would have picked another.

1. Open **Chat settings** with the sliders button in the chat, and open **Background**.
2. Under **Pinned places**, click **Add place**.
3. Click the empty picture and choose the background. Type the place the way the story writes it, such as `John's bedroom`.
4. Optional: under it, add other names the story might use, separated by commas, such as `John's room, the master bedroom`.

A quicker way: while the story is in a place and the right picture is showing, click **Pin this picture to "John's bedroom"**.

How places are told apart:

- The most specific name wins. `John's bedroom` and `{{user}}'s bedroom` never mix, and a plain `bedroom` pin applies only to bedrooms that have no pin of their own.
- A name still matches with a word or two in between: "John's guest bedroom" matches `John's bedroom`, unless another pin names that place exactly.
- `{{user}}` is your persona's name and `{{char}}` any character in the chat, so `{{user}}'s bedroom` matches "Alyssa's bedroom".
- "My" and "our" refer to whoever wrote the message. When John's reply says the story is in "my bedroom", that is John's bedroom; "your bedroom" in his reply means your bedroom. In your own message, "your bedroom" means the character's bedroom when the chat has only one character.
- Case, accents and apostrophes don't matter. Names match whole words: `John` never matches "Johnson".
- With **World Maps**, pick the place from the **World Maps place** list instead. A pinned building also covers its rooms that have no pin of their own.

What happens:

- Marinara switches to the pinned picture once, when the story arrives. If you then pick a different background by hand, your choice stays until the story moves to another place.
- In a pinned place, the Background agent can't switch the picture, and Illustrator doesn't paint a new background for it.
- It needs the **World State** agent's location (or World Maps). The bottom of the list shows where the story is now, and **Here** marks the pin that is in use. Pins work in Roleplay chats.

If it did not work: check that **Story is at** under the list shows the place, and that one of the pin's names appears in it.

### Backgrounds that follow a character

A picture in a character's (or persona's) **Gallery** labeled as a background shows up in every chat that character is in, with no pins needed in each chat.

1. Open the character's **Gallery**, click the tag button on a picture and choose **Use as background**.
2. Type the places it shows, separated by commas, such as `{{char}}'s bedroom, {{char}}'s room`. In a character's gallery `{{char}}` is that character; in a persona's, `{{user}}` is that persona. Leave it empty if the picture isn't one place.

Gallery backgrounds that name places work like pinned places in every chat with that character, and are listed under **Pinned places** in **Chat settings → Background**. If a pin set in the chat and a gallery picture use the same place name, the chat's pin wins.

## Your library and blur

The Background agent picks from your background library. To import, tag, rename or delete pictures, set the **Background blur** slider or choose the default backdrop for new Roleplay chats, see [Chat Backgrounds](../appearance/chat-backgrounds.md).

## Related guides

- [Chat Backgrounds](../appearance/chat-backgrounds.md): the upload library and appearance controls.
- [Scene Backgrounds](../media/scene-backgrounds.md): AI scene art made from your Gallery.
- [Roleplay Mode: Getting Started](getting-started.md): the Roleplay stage, sprites and HUD.
