# Backgrounds That Follow the Story

A Roleplay chat shows a full-scene picture behind your messages. It can stay the same, or change as the story moves: the **Background** agent picks from your pictures, places you pin always show their own picture, and pictures in a character's gallery follow that character into every chat. When the picture changes, Marinara fades from the old one to the new one.

Image generation is not required for any of this. Without an image model, you pick from pictures you upload, and with no picture at all the backdrop is a solid colour.

## Backgrounds at a glance

| You want | Use | Guide |
| --- | --- | --- |
| One picture behind this chat | **Chat settings → Background** | [Set a background for one chat](#set-a-background-for-one-chat) |
| The picture to change with the scene | The **Background** agent | [Let the Background agent pick](#let-the-background-agent-pick) |
| A place to always look the same | A pinned place | [Pin a background to a place](#pin-a-background-to-a-place) |
| A character's room in every chat they are in | A gallery background | [Backgrounds that follow a character](#backgrounds-that-follow-a-character) |
| New pictures painted for new places, weather and time of day | The **Illustrator** agent | [Backgrounds Made by Illustrator](../media/scene-backgrounds.md) |
| To upload, tag and sort your pictures, or blur them | The Background Library | [Background Library](../appearance/chat-backgrounds.md) |

When the story arrives somewhere, Marinara decides in this order: a pin for that place in this chat, then a gallery background that names the place, then the Background agent's pick. Pins and gallery places switch the picture on their own only when Marinara knows where the story is: from the **World State** agent's location, or from **World Maps**. Without either, the Background agent still sees gallery backgrounds by their places. Illustrator paints a new picture only when none of these fits. Whichever picture wins, its weather or time of day version is shown when the library has one for the story's weather and time.

## Set a background for one chat

1. Open the chat. Then open **Chat settings → Background**.
2. Click a **Recent** picture, or click **Browse library** and pick a picture.

It changes only that chat. To go back to the default, click the X (**Clear selection**) on the preview. The picker at the end of **Settings → Appearance → Backgrounds** does the same for the chat that is open. No pictures yet? See [Import a background](../appearance/chat-backgrounds.md#import-a-background).

## How weather and time change the picture

The story's weather and time of day can change the scene in three ways. They work together, and you can use any of them alone.

| What changes | What you see | Turn it on |
| --- | --- | --- |
| Moving weather | Rain, snow, fog, petals, stars or a moon drawn over the background | **Dynamic weather effects** in **Settings → Appearance → Effects** (on by default) |
| The picture itself | The same place repainted in the rain, in the snow, at dawn or at night | **Weather versions of backgrounds** and **Time of day versions of backgrounds** on the Illustrator card, or [make one yourself](#make-a-weather-or-time-of-day-version-yourself) |
| The theme | The theme's own colors for the backdrop and the weather | A theme that styles weather. See [Weather in Your Theme](../appearance/theme-weather.md) |

The weather and time come from the **World State** agent, or from **World Maps** in a chat that uses it for the place. A version that is already in your library is shown for free. It needs no agent run of its own and no new picture.

### Set the weather yourself

You don't need an agent to make it rain:

1. Open **Chat settings → Background** in a Roleplay chat.
2. Pick a kind under **Weather effect**, such as **Rain**, **Thunderstorm**, **Snow**, **Fog**, **Falling blossoms** or **Aurora**. The weather starts at once.
3. To stop it, pick **None**.

If the **World State** agent is on, it replaces your choice when the story's weather changes. To keep yours, lock the **Weather** value: see [Lock mode](hud-and-trackers.md#lock-mode).

## Make a weather or time of day version yourself

Your picture shows the bedroom by day, but the story starts there at night in the rain. You don't have to wait for Illustrator:

1. Open the chat. Then open **Chat settings → Background**.
2. Under **Make a version of this background**, pick a **Weather** and a **Time of day**. **As painted** keeps that part as the picture shows it.
3. Click **Make version**.

Illustrator's image connection repaints the picture from the original (a gallery picture too), and the chat shows the new version. It is saved in your background library, so the story uses it later without making it again. If that version already exists, it is shown right away. The image connection has to be able to start from a picture.

### Use your own picture as a version

No image connection, or you already have the night shot? Pick the **Weather** and **Time of day** as above, then click **Upload a version** and choose the file. Marinara saves it under the version's name next to the original, shows it, and the story switches to it whenever that weather or time comes up, exactly like a painted version. Uploading again for the same weather and time replaces the one you had.

**Make version** stays dimmed when no image connection can repaint pictures; **Upload a version** stays dimmed until you pick a weather or a time of day.

## Let the Background agent pick

The **Background** agent runs after each reply. It reads the scene and picks the picture that fits best from all your backgrounds. It only picks pictures you have; to paint new ones, use Illustrator.

1. Open your Roleplay chat and open **Chat settings** (top right).
2. Open **Agents** and turn on **Enable agents**.
3. Add the **Background** agent.

The backdrop now changes on its own as the story moves between places. The agent reads text, not pictures, so it chooses by what each picture is called:

- **Library pictures** by their file name and tags, including ones in folders.
- **Gallery backgrounds** of the chat's characters and persona by the places they are labelled with (such as `dorm kitchen`) and their description.
- **Pinned places** in this chat, as names of the picture they pin.

A library picture whose file name is only random letters and numbers (such as `70c60b32-6b8c-….jpg`) and that has no tags is left out, because nothing says which place it shows. Give it a place tag or a clear name to make it pickable. When your **Embeddings** model reads pictures, such as the built-in Nemotron-3.5-Embed-1B, up to 40 such pictures are listed after all, each with the two kinds of place it looks most like (for example "a castle, a tower"). A picture counts from the turn after Marinara has read it, which takes about 10 to 15 seconds a picture on a processor. When nothing listed shows the scene's place, the agent keeps the current picture instead of guessing.

**Chat settings → Background** shows why the current picture was picked, under its preview. The line goes away when you pick a picture yourself.

If it did not work: with only one or two backgrounds, the agent keeps picking those. Add more to your library. If it is slow, check the agent's connection: it waits for other agents (such as Lorebook Keeper) when that connection runs one request at a time.

## Pin a background to a place

Use this when a place should always look the same: John's bedroom always shows `john-bedroom`, and your own bedroom always shows `my-bedroom`. When the story arrives at a pinned place, Marinara shows that place's picture, even if the Background agent would have picked another.

1. Open **Chat settings** (top right), and open **Background**.
2. Under **Pinned places**, click **Add place**.
3. Click the empty picture and choose the background. Type the place the way the story writes it, such as `John's bedroom`.
4. Optional: under it, add other names the story might use, separated by commas, such as `John's room, the master bedroom`.

A quicker way: while the story is in a place and the right picture is showing, click **Pin this picture to "John's bedroom"**.

Pins need to know where the story is, so they use the **World State** agent's location (or World Maps). The bottom of the list shows **Story is at** and the place, and **Here** marks the pin in use.

### How places are matched

- The most specific name wins. `John's bedroom` and `{{user}}'s bedroom` never mix, and a plain `bedroom` pin applies only to bedrooms that have no pin of their own.
- A name still matches with a word or two in between: "John's guest bedroom" matches `John's bedroom`, unless another pin names that place exactly. It never reaches across a comma or another owner, so "John's house, Mara's bedroom" is not John's.
- `{{user}}` is your persona's name and `{{char}}` any character in the chat, so `{{user}}'s bedroom` matches "Alyssa's bedroom".
- "My" and "our" refer to whoever wrote the message. When John's reply says the story is in "my bedroom", that is John's bedroom; "your bedroom" in his reply means your bedroom. In your own message, "your bedroom" means the character's bedroom when the chat has only one character.
- Case, accents and apostrophes don't matter. Names match whole words: `John` never matches "Johnson".
- With **World Maps**, pick the place from the **World Maps place** list instead. A pinned building also covers its rooms that have no pin of their own.

### What a pin changes

- The picture shows once on arrival. If you pick a different background by hand while you are there, yours stays until the story moves on.
- In a pinned place, the Background agent can't switch the picture, and Illustrator doesn't paint a new background for it. With **Weather versions of backgrounds** or **Time of day versions of backgrounds** on, the pinned picture still gets its rain, snow, fog or night version.

If it did not work: check that **Story is at** under the list shows the place, and that one of the pin's names appears in it word for word.

## Backgrounds that follow a character

A picture in a character's or persona's **Gallery** can be labelled as a background. It then shows up in every chat that character is in, with no pins to set in each chat.

1. Open the character's **Images → Gallery**. Click the tag button on a picture and choose **Use as background**.
2. Type the places it shows, separated by commas, such as `{{char}}'s bedroom, {{char}}'s room`. In a character's gallery `{{char}}` is that character; in a persona's, `{{user}}` is that persona. Leave it empty if the picture isn't one place.

The picture's tag button then reads **Background:** and its places. Click it to **Edit places** or **Remove background tag**.

In a chat with that character, **Chat settings → Background** lists these pictures under **From character and persona galleries**. Click one to use it. The ones that name places also work like pinned places and are listed under **Pinned places** with "In John's gallery, follows them into every chat". A pin set in the chat itself wins over a gallery picture with the same place.

### Move a chat picture into a character's gallery

A background Illustrator painted in one chat can become a character's for good:

1. Open **Chat settings → Gallery** in the chat.
2. On the picture, click the person button (**Add to a character's or persona's gallery**) and pick who it belongs to.

Its background label and places come along. The picture isn't copied, and it stays in their gallery when the chat is deleted. Exporting a character as **Marinara Native** keeps these labels.

Gallery backgrounds get weather versions too. The rain or snow version is saved in your Background Library as `gallery-…--wx-rain.png`.

## Related guides

- [Backgrounds Made by Illustrator](../media/scene-backgrounds.md): painting new places, weather and time of day versions, and window stencils.
- [Background Library](../appearance/chat-backgrounds.md): uploading, tags, folders and blur.
- [Character and Persona Galleries](../characters/galleries.md)
- [Roleplay Mode: Getting Started](getting-started.md)
