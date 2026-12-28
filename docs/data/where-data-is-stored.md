# Where Marinara Stores Your Data

Find the folder where Marinara Engine keeps your data, and know which parts to keep when you move or copy it.

Marinara runs on your own computer and saves your characters, chats and settings there. When you generate a reply, Marinara still sends your chat content to the AI service you connected.

## Find the data folder

Everything you create lives in one folder on the computer that runs the server. This is the data folder. Its setting is `DATA_DIR`, a value you give the server before it starts (an environment variable). It is not in **Settings**.

- In the desktop app it is `%APPDATA%\Marinara Engine\data` on Windows, `~/Library/Application Support/Marinara Engine/data` on macOS and `~/.config/Marinara Engine/data` on Linux, unless you moved it.
- In the Android app it is in the app's private storage, which you cannot open. See [Copy your data from Android](#copy-your-data-from-android).
- In the iPhone and iPad app it is in the app's own storage. The Files app does not show it. The device's own backup, in iCloud or on a computer, includes it. See [Keep a copy of your data](../installation/iphone-app.md#keep-a-copy-of-your-data).
- In other installs it is by default a folder named `data` next to the server files. With `DATA_DIR` set, it is the folder that `DATA_DIR` names.
- In the official Docker container it is `/app/data`.
- To see the exact path, look at the window where you started Marinara (the terminal or console). When it starts, it prints a line that begins with `[storage] DATA_DIR=` followed by the path. If you cannot find that window, look for a folder named `data` inside the Marinara folder.

To move the folder in the desktop app, see [Move the data folder](../installation/desktop-app.md#move-the-data-folder). In other installs, set `DATA_DIR` and restart Marinara. See the [Server Configuration Reference](../CONFIGURATION.md).

The desktop app also keeps two things in its data folder that other installs keep elsewhere: the `.env` file with the server settings, and the log in `logs`.

## What is inside

Your text data is in the `storage` folder: characters, chats, messages, lorebooks, presets and connections. Marinara saves it as many small files. After an upgrade from the older layout, you may see old copies in `storage/tables/` with names ending in `.pre-shard`. Marinara never deletes them. You can delete them yourself to free space once everything works.

Your images, audio and other files are in their own folders next to `storage`. The folder names are:

| Folder                                                                      | What it holds                                                                                   |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `avatars`                                                                   | Character and persona avatars                                                                   |
| `sprites`                                                                   | Character sprite art                                                                            |
| `avatar-models`                                                             | Files for the **2D Avatars** and **3D Avatars** agents, such as PNGTuber pictures and 3D models |
| `backgrounds`                                                               | Chat backgrounds you uploaded                                                                   |
| `gallery`                                                                   | Gallery images                                                                                  |
| `fonts`                                                                     | Custom fonts you added                                                                          |
| `knowledge-sources`                                                         | Files you uploaded for knowledge agents                                                         |
| `game-assets`                                                               | Game Mode assets                                                                                |
| `game-scene-videos`                                                         | Game Mode scene videos                                                                          |
| `conversation-call-character-videos`                                        | Character videos for Conversation calls                                                         |
| `custom-emojis`                                                             | Custom emoji images                                                                             |
| `custom-stickers`                                                           | Custom sticker images                                                                           |
| `notification-sounds`                                                       | Your custom notification sound                                                                  |
| `long-term-memory`                                                          | Data for the long-term memory agent                                                             |
| `lorebooks/images`, `prompts/images`, `agents/images`, `connections/images` | Images attached to lorebooks, presets, agents and accounts                                      |

The data folder also holds `backups/` (your [automatic backups](backup-and-restore.md#automatic-backups)), the encryption key file, and `capability-packages/` with the agents you installed from **Agent Organizer** (see [Agent Repositories and External Extensions](../agents/agent-repositories.md#how-installed-agent-packages-are-kept)). The login and signed-in browsers are in `.remote-login.json` and `.remote-sessions.json`, and the admin secret's fingerprint in `.admin-secret.json`. **Download Backup** includes every folder in the table, the `storage` folder and the key file. Developers can read [File-Native Storage](../development/file-storage.md).

## Keep the encryption key file

Marinara encrypts your saved API keys. The key for this is the file `.encryption-key` in the data folder.

If you copy your data to a new computer without this file, Marinara cannot read your saved API keys. You must enter them again. Copy it together with the rest of the data folder.

Some setups give the key through the `ENCRYPTION_KEY` environment variable instead. Then there is no file to copy. Keep that value safe on its own. See the [Server Configuration Reference](../CONFIGURATION.md).

In the iPhone and iPad app, the key is in the device's keychain, the place where iOS keeps passwords. There is no key file. If you move your data to another iPhone and the key does not come along, a banner names the accounts that need their API key again. Enter each key in **Connections**.

## Copy your data from Android

On Android, the data folder is in app storage that you cannot reach without root access, so you cannot copy it. This is true of the Android app and of Termux. Use **Settings → Data → Backup & Restore → Download Backup**. The `.zip` includes the `.encryption-key` file when one exists. See [Backing Up and Restoring Marinara](backup-and-restore.md).

Automatic backups are saved in the same app storage. Uninstalling or resetting the app can remove them with the live data, so keep a copy somewhere else.

To take your data from Termux into the Android app, see [Move your data over from Termux](../installation/android-app.md#move-your-data-over-from-termux).

## Related guides

- [Backing Up and Restoring Marinara](backup-and-restore.md)
- [Clearing or Resetting Your Data](clearing-data.md)
- [Server Configuration Reference](../CONFIGURATION.md)
- [File-Native Storage](../development/file-storage.md)
