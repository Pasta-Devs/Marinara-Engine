# Game Assets: Music, Sound, Sprites, and Backgrounds

Game assets are the media files Game Mode plays and shows: music, sound, character art and scene backgrounds. This guide shows how to use the starter set, upload your own files in the **Asset browser**, limit which assets a game may use and generate sound effects and music.

Game Mode uses the library automatically. It picks music, ambient sound and backgrounds from the scene, so you do not assign assets by hand during play.

| Category | What it is |
| --- | --- |
| **Music** | Background tracks that change with the scene. |
| **Ambient** | Looping environment sound, such as nature, urban or interior audio. |
| **Sound Effects** (SFX) | Short sounds for menus, combat and exploration. |
| **Sprites** | Character and object art shown on screen. |
| **Backgrounds** | Scene images shown behind the story. |

## The starter set

Marinara installs a free starter library the first time the server starts, and refreshes it on later starts if the bundled set changes. It holds:

- Five **Music** tracks, for different scene moods.
- **Ambient** loops under `nature`, `urban` and `interior` folders.
- **Sound Effects** for menus, combat and exploration.

The **Backgrounds** and **Sprites** folders in the Asset Browser start empty. No character sprites are bundled, so add art that fits your own games. For backgrounds, Game Mode can also use the app's own background library. On a new install that library contains 13 starter images plus a plain `Black.jpg`, and games can use those without any upload. If that folder already held images, only `Black.jpg` is restored. Generated scene art and your uploads add to them.

All bundled audio is licensed CC0 (public domain, free to use). Credit for each file is in a `CREDITS.md` file that ships with the assets on disk. It is not shown in the app.

Bundled files and folders are protected. You cannot delete or move them in the **Asset browser**, but you can rename or copy them.

## Open the Asset Browser

The **Asset browser** is a file manager for game assets. Open it from **Settings**:

1. Open **Settings**.
2. Go to the **Game** tab.
3. Find **Game assets** and click **Asset browser**.

Or open it from a game:

1. Open a Game Mode chat.
2. Click or tap the **Game Assets** button (the folder icon) near the top right of the chat. You can drag it elsewhere on a computer or phone.

The button appears only in Game Mode chats. It opens **Game Assets** with the **Asset browser** inside, as a movable window on a computer or a full-width panel on a phone. If you used **Put back in Chat settings** to move it, open the **Game Assets** section in Chat settings instead.

The toolbar shows a breadcrumb starting at **Game Assets**, a **Grid view** and **List view** toggle, **Upload**, **New**, **Rescan**, **Open in system folder** and a **Search in folder** box. A folder tree on the left helps you jump between categories on wider screens.

## Upload your own assets

Marinara checks every upload against the rules in [File types and sizes](#file-types-and-sizes). Use either path.

### Upload from the Asset Browser

1. Open the **Asset browser**.
2. Open one of the five category folders, or a subfolder in it.
3. Click **Upload** and pick files, or drag files onto the file area.

You must be inside a category folder. If you drop files at the top level, the app asks you to open one first.

### Upload from Settings

1. Open **Settings** and go to the **Game** tab.
2. In **Game Assets**, pick a category from **Type**: **Music**, **Ambient**, **Sound Effects**, **Sprites** or **Backgrounds**.
3. Set the destination in **Folder**, or keep the default.
4. Click **Choose files** and select your files.
5. Click **Upload to server**.

If it did not work, the error message lists the accepted file types for that category. For music, check the folder path (see [The music folder rule](#the-music-folder-rule)).

Default **Folder** values:

| Type | Default folder |
| --- | --- |
| **Music** | `exploration/fantasy/calm` |
| **Ambient** | `nature` |
| **Sound Effects** | `exploration` |
| **Sprites** | `generic-fantasy` |
| **Backgrounds** | `custom` |

### File types and sizes

| Category | Accepted file types |
| --- | --- |
| Music, Ambient, Sound Effects | MP3, OGG, WAV, FLAC, M4A, AAC, WebM |
| Sprites | PNG, JPG, JPEG, GIF, WebP, AVIF, SVG |
| Backgrounds | PNG, JPG, JPEG, GIF, WebP, AVIF |

Audio and image files can be up to 50 MB each. Text files can be up to 10 MB.

### The music folder rule

Every music track must be in a three-level path `state/genre/intensity`, for example `exploration/fantasy/calm`. If the path does not match, the upload fails. This layout is how Game Mode knows when to play each track.

- State: `exploration`, `dialogue`, `combat`, `travel_rest`.
- Genre: `fantasy`, `horror`, `romance`, `mystery`, `scifi`, `modern`, `slice_of_life`, `adventure`, `drama`, or `custom`.
- Intensity: `calm`, `tense`, `intense`.

Ambient, sound effect, sprite and background folders have no such rule. Name their subfolders freely.

### A setting's family

A game's setting belongs to a family: `fantasy`, `scifi`, `modern`, `wuxia`, `jazz_age` or `wasteland`. The family comes from the setting kit the game was made with. A game made without one takes the family its **Genre** or **Setting** names, such as "High fantasy" or "Cyberpunk city". A folder named for a family, and the bundled backgrounds that belong to one (the city skyline is `modern`), is used only by games of that family, so a fantasy game is never shown a modern skyline. Everything else is shared. A genre that names two families, such as "Urban fantasy", or none uses every folder.

## Organize your assets

Right-click a file or folder on a computer, or use its "..." menu, to see its actions.

| File action | What it does |
| --- | --- |
| **Rename** | Fails if the name is already taken in that folder. |
| **Move**, **Copy** | Sends the file to another folder with a folder picker. |
| **Delete**, **Download** | Removes the file, or saves it to your device. |

| Folder action | What it does |
| --- | --- |
| **Create subfolder** | Makes a new folder inside it. |
| **Open in system folder** | Shows it in your computer's file manager. |
| **Delete folder** | If files are inside, check **Delete everything inside** first. |

**New** in the toolbar creates **New folder**, **New text file** or **New markdown file** in the current folder. To act on many files, tick their checkboxes. A bar shows how many are selected, with **Select all**, **Move**, **Copy** and **Delete**. Large folders load in parts. Click **Load more** to see the next part.

Each folder can hold a short note. Click the description text, or the **Add description...** hint, to write one. The five category folders have fixed descriptions.

### Rescan after outside changes

Marinara keeps an internal list of assets so Game Mode finds them fast. Uploads through the app update it automatically. If you copy files into the game asset folder on your computer outside the app, click **Rescan** to read the folder again. **Rescan** is in the **Asset browser** toolbar and in **Game assets** under **Settings**.

### Open the folder on your computer

**Open in system folder** works only when you use the app on the same computer that runs the server. On a phone, tablet or another computer, the app tells you system folders can only be opened from the device hosting Marinara.

## Choose which assets a game can use

A Game Mode chat can use only some of your asset folders, for example to keep your cheerful music out of a horror game.

1. During setup, expand **Adjust Game Assets for this Game** on the **Features** step. For an existing game, open the game's **Game Assets** window.
2. Click **Game assets**. It changes to **Selecting**.
3. Use the small status control on each folder to include or exclude it.

A bar shows "All folders included" or how many are excluded. **Reset to all** includes everything again. The choice is saved for that chat only. It changes which folders Game Mode may pick from, and does not delete or hide any file.

## Match assets by meaning

Game Mode and Roleplay **Sound Cues** pick an asset by the words in its folder and file names, so a request for "crackling fire" does not find a file named `hearth.ogg`. **Match assets by meaning** also compares meanings. It uses embeddings: numbers a model makes from text, so that texts about the same thing get close numbers. It works for music, ambient sound, sound effects and backgrounds.

**Before you start:** pick a model in the **Embeddings** job in **Connections**, or keep **Marinara's own search**. See [Embeddings](../connections/providers-reference.md#embeddings).

1. Open **Settings** and go to the **Data** tab.
2. In **Game assets**, turn on **Match assets by meaning**.

The setting starts off. When you turn it on, Marinara vectorizes every music, ambient, sound effect and background file: which means it creates these numbers once for each file. A large library takes a while, and until it finishes, a scene may match assets by words only. After that, only new or changed files are vectorized, for example after an upload or **Rescan**. If you change the **Embeddings** model, Marinara vectorizes the library again.

Marinara compares a request with each asset's category, folder names, file name, folder notes and, for a generated sound, its description. With an embedding model that reads pictures, such as the built-in Nemotron-3.5-Embed-1B, a background is also compared by what its picture shows, so a vague file name matters less. A file must be close enough in meaning to be picked. If no file is close enough, Marinara matches by words, as it does when the setting is off.

If it did not work: test your embedding model with **Test embedding** in its connection. **Marinara's own search** does not run on Lite builds or on Android, so there pick an embedding model, or matching uses words only.

## Generated sound effects and music

Game Mode can generate sound effects and music through a **Music & Sound Effects** connection. Choose ElevenLabs, SunoAPI or a custom compatible server. Each new sound or track uses that service account. Bundled audio stays available without generation.

**Before you start:** you need a **Music & Sound Effects** connection. In **Library → Connections → New connection**, click **Music**, then your service. See [Adding a Music & Sound Effects connection](../connections/connecting-to-a-provider.md#adding-a-music--sound-effects-connection). With no such connection, the **Game Audio** card in the setup wizard has an **New connection** button that opens the same window.

To change the connection later:

1. In **Connections**, open the connection's model with **Edit model**.
2. Choose the service, enter its key and select the music and sound-effect models. SunoAPI music also needs a public HTTPS callback URL. A custom server needs its endpoint paths.
3. Turn on **Sound-effect generation**, **Music generation**, or both.
4. Save the connection. See [provider setup and limits](../connections/providers-reference.md#music--sound-effects).

Then turn it on when you create a game:

1. On the **New game** setup page, click **More options** and find **Game Audio** under **Features**.
2. Under the connection choice, pick your connection or keep **Use the default Music & Sound Effects connection**.
3. Leave **Sound effects** and **Music** on, or switch off the one you do not want.

Each toggle needs the matching capability turned on in the selected connection. A speech-only Audio connection is not used for generation.

During play:

- **Sound effects.** After GM turns, Marinara asks the service for short sounds that fit the scene.
- **Music.** Marinara composes one instrumental track, about two minutes long, for each place the party visits and each kind of fight, such as a boss fight. Each track is made once and reused. A new place's track starts at a later scene change, so the music does not change in the middle of a scene. A fight's track fades in as soon as it is ready.

Generated sounds and tracks are saved with your game assets, so the same sound is not made twice. A generated sound also keeps the description it was made from. Game Mode and Roleplay **Sound Cues** can then pick it for a later request worded differently. If **Music DJ** plays music for the game, Game Mode does not generate music.

## Custom music folder for Music DJ

**Music DJ** is a helper agent that can play music during a game. In its Custom mode it plays tracks from a folder you choose. When you enable **Music DJ** for a chat, its settings show **Apply to**. It sets whether the folder is saved for this chat, for the chat's only character or for all chats. **In use:** shows the folder the chat plays. With **All chats (default)**, the **Game Assets** source takes a path inside your game assets, such as `music` or `music/combat`. To give a chat or character its own folder, see [Use a different folder for a chat or character](../media/music.md#use-a-different-folder-for-a-chat-or-character).

The full **Music DJ** editor has a **Custom Music Library** section. **Use Game Assets music folder** switches between two modes:

- On: the **Game Assets music folder** field reads a folder inside your game assets. **Open Folder** opens it on the server computer.
- Off: **Default music folder on this device** plays music from any folder on the computer that runs the server. Click **Select Folder**, or paste the path.

Picking a folder outside the app needs privileged access. On the same computer as the server it works with no extra setup. From another device or over remote access, set up admin access first. See [Remote Access](../REMOTE_ACCESS.md). For the rest of the music player, see [Music DJ](../media/music.md).

## Related guides

- [Music DJ: Spotify, YouTube, and Local Music](../media/music.md)
- [Supported AI Providers](../connections/providers-reference.md)
- [Game Mode: Getting Started](getting-started.md)
- [Remote Access: Login and IP Allowlist](../REMOTE_ACCESS.md)
