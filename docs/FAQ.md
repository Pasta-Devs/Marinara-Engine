# Frequently Asked Questions

Short answers to common questions about Marinara Engine. Each one links to the guide that has the full steps.

## How do I access Marinara Engine from my phone or another device?

Marinara runs as a server on one computer, and you open it in a browser on the other device. Other devices stay blocked until the server can be reached and a login (a username and password) is set. Until then, a remote device sees an **Access blocked** page with a form for the one-time setup code from the server log. A device that connects straight over Tailscale by its IP address needs no login: see [Connect from anywhere with Tailscale](REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale).

Once that is done, open **Settings → Advanced → Access** on the server computer. Under **Open on a phone or tablet**, scan the QR code with the other device, or type the address it shows. The desktop app and Docker need one extra step first. For all the steps, see [Access from a phone or tablet](REMOTE_ACCESS.md#access-from-a-phone-or-tablet). For devices on different networks, use [Tailscale](REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale). If you cannot connect, see [App not loading on mobile / another device](TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device).

## Is there a mobile app for Marinara?

Yes. The [Android app](installation/android-app.md) and the [iPhone and iPad app](installation/iphone-app.md) run Marinara on the phone or tablet by itself, and they can also open a Marinara on another device. The iPhone and iPad app is in testing and will come to the App Store once Apple has approved it.

On any phone or tablet, you can also open Marinara from another device in a browser. Most browsers offer **Add to Home Screen** or **Install App**, which saves it as a PWA (a website that opens like an app, with no browser bar). On iPhone and iPad, see the [iOS PWA Guide](installation/ios-pwa.md).

## Is there a desktop app for Marinara?

Yes, for Windows, macOS and Linux. It runs Marinara in its own window and needs no browser, Node.js or Git. See the [Desktop App Installation Guide](installation/desktop-app.md).

## Which Android file do I need?

A release can have two Android files, and they are separate apps.

- `marinara-engine-android-app.apk` is the Android app. It runs Marinara on the phone by itself. Use this one.
- `marinara-engine-android.apk` is the Termux APK, the earlier way. It opens a Marinara that runs in Termux, and it can set up Termux for you. See [Android installation with Termux](installation/android-termux.md).

In the Termux APK, the launcher offers **Open in browser**, **Retry connection** and **Install / Start Marinara**. To change your choice later, use **Settings → General → App Behavior → Open Android launcher (app or browser)**. Older APKs sign in manually at `/android-login`.

## Can I keep using the Windows installer, the start scripts or Termux?

Yes, for now. A later release removes them. The desktop app takes the place of the Windows installer and the start scripts, and the Android app takes the place of Termux. To take your chats and characters with you, see [Move an existing install into an app](UPGRADING.md#move-an-existing-install-into-an-app). Docker, Podman and running from source with `pnpm start` stay.

## Can I play with other people?

Yes. Optional multiplayer lets several people share one Conversation, Roleplay or Game. Everyone turns on the setting and then hosts or joins. Guests need no AI key. A password does not make an unknown host safe. Read [Multiplayer](settings/multiplayer.md) for the setup, warnings and limits before you turn it on.

## What are the three chat modes?

- **Conversation**: a messaging-app style chat with a character.
- **Roleplay**: an immersive story scene with narration and character avatars.
- **Game**: a text adventure run by an AI game master.

See [Getting Started with Marinara Engine](home/welcome.md#choose-a-chat-mode) to pick one.

## How do I change the timezone used by Conversation schedules?

Open a Conversation, then choose **Schedule timezone** in Chat Settings. **Use device** resets it to your device's timezone. It is one global setting for all Conversation chats and syncs to other devices on the same server. See [Conversation Mode: Getting Started](conversation/getting-started.md).

## Does each Conversation chat have its own schedule?

No. A schedule belongs to the character, so every Conversation chat with that character uses it. Edit it in **Character Editor → Convo → Weekly schedule**.

To get instant replies in one chat, turn **Schedules** off in that chat's Chat Settings. A manual status override such as **dnd** still applies, and it belongs to the character in every chat. Use **clear** to remove it.

## Do I need an API key to use Marinara?

Yes, for most online AI services. An **API key** is a secret code from an AI service that lets Marinara use your account there. You need at least one account before you can start a chat. Open **Connections**, click **Add**, choose a service, paste your key and click **Connect**. See [Connecting to an AI Provider](connections/connecting-to-a-provider.md).

Some options need no key of your own. **AI Horde** is free and works without an account there. The subscription options (Claude, ChatGPT and Grok) sign in through a command-line tool. The **Built-in model** runs on your computer. See [Built-in model setup](connections/local-model.md).

## Which AI providers are supported?

Marinara supports OpenAI, Anthropic, Google Gemini, OpenRouter and many more services for text, image and video generation, plus **OpenAI-compatible** servers such as Ollama, LM Studio and KoboldCpp. The full list is in [Supported AI Providers](connections/providers-reference.md). To add one, see [Connecting to an AI Provider](connections/connecting-to-a-provider.md).

## Do I have to pay to use Marinara?

Marinara is free. You pay what your AI service charges. Some options cost nothing to try: **Pollinations** images need no key, **Stable Horde** images are free, **AI Horde** and **BeaverNet** run chat models for free (see [AI Horde](connections/providers-reference.md#ai-horde)), and the **Built-in model** runs on your computer. The subscription options use a paid plan you may already have.

## Are my API keys safe?

Yes. Every API key is encrypted with AES-256 before it is saved. Account and profile exports leave secret values out, so re-enter your keys after you use **Import Profile**, including on a full backup ZIP. A full backup ZIP holds the encrypted records and the key file that unlocks them, so keep it private. See [Backing Up and Restoring](data/backup-and-restore.md).

## What is a character card?

A character card is the saved profile of an AI character: name, avatar, personality, backstory and greeting. You make cards in the **Character Editor** or import them from other apps. See [Creating and Editing Characters](characters/creating-and-editing-characters.md).

## What is a lorebook, and how do I use one with several characters?

A lorebook is a set of world facts. Each entry is added to the prompt only when its trigger words appear in the chat. You can:

1. Fill in **Linked Characters** or **Linked Personas** in the lorebook editor. It then works in any chat with them.
2. Open **Chat Settings → Lorebooks → Add Lorebook** to attach it to one chat.
3. Limit single entries to certain characters.

See [Lorebooks](lorebooks/overview.md).

## What is an agent?

An agent is an optional AI helper that runs during a chat to do a focused job, such as tracking the scene or adding maps. Fresh installs have none. Open **Agents → Agent Organizer**, pick one and install it. Then turn it on per chat in **Chat Settings**. See [Agents](agents/agents-overview.md).

## How do I set up Noodle?

Noodle is a local, fictional social network for your characters. Install **Noodle** from **Agents → Agent Organizer**, restart Marinara when asked, then open **Home → Noodle**. See [Noodle: The In-App Social Timeline](agents/noodle.md).

## Why does my character not reply?

Usually the chat has no account or model, the API key is wrong, or the account is out of credit. See [My character does not reply](TROUBLESHOOTING.md#my-character-does-not-reply).

## Why doesn't my character remember earlier messages?

Models can read only a limited amount of text at once, so old messages drop out of long chats. Two tools help. **Memory Recall** brings relevant older messages back, and summaries compress old messages into recaps. Both are in **Chat Settings**. For long Roleplay chats, use **Advanced Memory Recall** in **Chat Settings → Memory Recall**. See [Memory and Summaries](agents/memory.md).

## How do I back up my data?

Open **Settings → Data → Backup & Restore** and click **Download Backup**. This saves a `.zip` of your data and uploads. To restore, click **Import Profile (JSON/ZIP)** in the same topic. The same section can run a daily, weekly or monthly backup. See [Backing Up and Restoring](data/backup-and-restore.md).

## How do extensions work, and can I import third-party code?

Only Professor Mari creates Personal Extension drafts by default. A draft starts off, and you approve its exact code before it runs. Third-party imports are hidden until the host sets `ENABLE_EXTERNAL_EXTENSIONS=true` in `.env` and you accept the warning under **Settings → Advanced → Danger Zone**. When Marinara runs on your phone or tablet in the Android app or the iPhone and iPad app, extensions from other people do not run. Connect the app to a Marinara on a computer to use them. See [Personal Extensions](extending/personal-extensions.md).

## Where is my data stored?

On the device that runs Marinara. The desktop app and the phone apps have a data folder of their own. Other installs use the `data` folder of the install. Marinara stores nothing in the cloud. The backup that an iPhone or iPad makes of itself, also in iCloud, includes the app's data. See [Where Your Data Is Stored](data/where-data-is-stored.md).

## Will I lose my data when I update?

No. Updating keeps your characters, chats and settings. Make a backup first anyway. Going back to an older version can lose data that only the newer version stores. See [Upgrading](UPGRADING.md) and [Downgrading to an older version](UPGRADING.md#downgrading-to-an-older-version).

## What can Professor Mari do?

Professor Mari is the built-in assistant on the Home screen. She explains the app and creates or edits characters, personas, lorebooks and presets when you ask. Each change shows a card with **Undo**. See [Professor Mari](home/professor-mari.md).

## What is the Storyboard Agent, and how do I use it in Game Mode?

It turns finished story text into images. Install **Storyboard** from **Agents → Agent Organizer**, then turn it on in the chat. See the [Storyboard Agent Guide](game/storyboard.md).

## Can characters talk out loud in a call?

Yes, in Conversation mode. Install **Calls** from **Agents → Agent Organizer**. You also need a model on the **Voice** job in **Connections**. See [Calls](conversation/calls.md) for the steps, including speech recognition for your microphone.

## Can Marinara generate images?

Yes. Add an image generation account, such as **Pollinations** (no key needed) or a paid service. See [Connecting to an AI Provider](connections/connecting-to-a-provider.md).

## How do I read the documentation inside the app?

On the Home screen, click **Documentation** in the bookmarks. On a phone, open the bookmarks menu first. In the Home FAQ, you can also click **Open Documentation**.

## Where do I get help or report a bug?

Start with [Troubleshooting](TROUBLESHOOTING.md). On Home, **Discord** opens the community chat and **Support** opens the project's support page. Report bugs and feature requests on the project's GitHub page. In the [Android app](installation/android-app.md#report-a-problem) and the [iPhone and iPad app](installation/iphone-app.md#report-a-problem), you can also report a problem without a GitHub account.

## Related guides

- [Troubleshooting](TROUBLESHOOTING.md)
- [Installation](INSTALLATION.md)
- [Remote Access](REMOTE_ACCESS.md)
- [Connecting to an AI Provider](connections/connecting-to-a-provider.md)
