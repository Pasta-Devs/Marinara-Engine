# Frequently Asked Questions

Short answers to common questions about Marinara Engine. Each one links to the guide that has the full steps.

## How do I access Marinara Engine from my phone or another device?

Marinara runs as a server on one computer, and you open it in a browser. The start scripts let other devices reach the server, but access control blocks them until you set a login (a username and password) on the host computer. Until then, a remote device only sees an **Access blocked** page.

The desktop app answers only its own computer at first. Before the steps, follow [Let other devices connect](installation/desktop-app.md#let-other-devices-connect). On Android, you can use the [Android app](installation/android-app.md#connect-to-marinara-on-another-device) in place of the browser.

1. Keep Marinara running on the host computer.
2. In Marinara on the host computer, go to **Settings → Advanced → Access**. Under **Open on a phone or tablet**, you see the address and a QR code of it. If there are several addresses, pick the one for the network your other device uses. If it shows no address (in Docker, or when Marinara answers only the host computer), follow [Open Marinara on your phone](REMOTE_ACCESS.md#open-marinara-on-your-phone-same-wi-fi).
3. On the other device, scan the QR code with the camera, or open the address in a browser, for example `http://192.168.1.42:7860`.
4. Set a login. From the other device, open Marinara: the blocked page has a **Setup code** form. Find the one-time code in the server log on the host computer (in Docker, run `docker logs <container> 2>&1 | grep "setup code"`), then type it with a new username and password. Or, in a browser that is already signed in on the host, open **Settings → Advanced → Access**.
5. Sign in. To add more devices without typing the password, use **Add a device** in **Settings → Advanced → Access**.

The same computer (`127.0.0.1`) needs no password on ordinary desktop installs. A reverse proxy on the same computer counts as a remote visitor and needs the login. For all options, setup codes and Docker, see [Remote Access](REMOTE_ACCESS.md#option-1-login-recommended). For devices on different networks, use Tailscale: see [Connect from anywhere with Tailscale](REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale). If you cannot connect, see [Troubleshooting](TROUBLESHOOTING.md).

## Is there a mobile app for Marinara?

Yes, for Android. The [Android app](installation/android-app.md) runs Marinara on the phone by itself, and it can also open a Marinara on another device.

On any phone or tablet, you can also open Marinara from another device in a browser. Most browsers offer **Add to Home Screen** or **Install App**, which saves it as a PWA (a website that opens like an app, with no browser bar). On iPhone and iPad, see the [iOS PWA Guide](installation/ios-pwa.md).

## Is there a desktop app for Marinara?

Yes, for Windows, macOS and Linux. It runs Marinara in its own window and needs no browser, Node.js or Git. See the [Desktop App Installation Guide](installation/desktop-app.md).

## Which Android file do I need?

A release can have two Android files, and they are separate apps.

- `marinara-engine-android-app.apk` is the Android app. It runs Marinara on the phone by itself. Use this one.
- `marinara-engine-android.apk` is the Termux APK, the earlier way. It opens a Marinara that runs in Termux, and it can set up Termux for you. See [Android installation with Termux](installation/android-termux.md).

In the Termux APK, the launcher offers **Open in browser**, **Retry connection** and **Install / Start Marinara**. To change your choice later, use **Settings → Appearance → Layout → Open Android launcher (app or browser)**. Older APKs sign in manually at `/android-login`.

## Can I keep using the Windows installer, the start scripts or Termux?

Yes, they still work in this release. A later release removes them. The desktop app takes the place of the Windows installer and the start scripts, and the Android app takes the place of Termux. To take your chats and characters with you, see [Move an existing install into an app](UPGRADING.md#move-an-existing-install-into-an-app). Docker, Podman and running from source with `pnpm start` stay.

## Can I play with other people?

Yes. Optional multiplayer lets several people share one Conversation, Roleplay or Game. Everyone turns on the setting and then hosts or joins. Guests need no AI key. A password does not make an unknown host safe. Read [multiplayer setup, warnings and limits](CONFIGURATION.md#optional-multiplayer) before you turn it on.

## What are the three chat modes?

- **Conversation**: a messaging-app style chat with a character.
- **Roleplay**: an immersive story scene with narration and character avatars.
- **Game**: a text adventure run by an AI game master.

See [Getting Started with Marinara Engine](home/welcome.md#choose-a-chat-mode) to pick one.

## How do I change the timezone used by Conversation schedules?

Open a Conversation, then choose **Schedule timezone** in Chat settings. **Use device timezone**, at the end of its note, resets it to your device's timezone. It is one global setting for all Conversation chats and syncs to other devices on the same server. See [Conversation Mode: Getting Started](conversation/getting-started.md).

## Does each Conversation chat have its own schedule?

No. A schedule belongs to the character, so every Conversation chat with that character uses it. Edit it in the character's editor, under **Conversation profile → Weekly schedule**.

To get instant replies in one chat, turn **Schedules** off in that chat's **Chat settings → Autonomous messaging**. A manual status override such as `/status dnd` (**Busy**) still applies, and it belongs to the character in every chat. Use `/status clear` to remove it.

## Do I need an API key to use Marinara?

Yes, for online AI services. An **API key** is a secret code from an AI service that lets Marinara use your account there. You need at least one connection before you can start a chat. Open **Library → Connections**, click **New connection**, choose a service, paste your key and click **Connect**. See [Connecting to an AI Provider](connections/connecting-to-a-provider.md).

Some options need no key. **AI Horde** works without an account: Marinara fills in its anonymous key. The subscription options (Claude, ChatGPT and Grok) sign in through a command-line tool. **Sidecar**, the built-in model, runs on the computer Marinara runs on, but it is made for helper jobs, not for your chats. See [Sidecar Setup](connections/local-model.md).

## Which AI providers are supported?

Marinara supports OpenAI, Anthropic, Google Gemini, OpenRouter and many more services for text, image and video generation, plus **OpenAI-compatible** servers such as Ollama, LM Studio and KoboldCpp. The full list is in [Supported AI Providers](connections/providers-reference.md). To add one, see [Connecting to an AI Provider](connections/connecting-to-a-provider.md).

## Do I have to pay to use Marinara?

Marinara is free. The AI service usually is not: you pay what it charges, and many services ask you to add credit before a key works. To start for free:

- **AI Horde** runs chat models for free and needs no sign-up. Volunteers run the models, so replies can wait in a queue. **BeaverNet** is another free volunteer network. See [AI Horde](connections/providers-reference.md#ai-horde).
- **OpenRouter** has free models. You need a free account, and free models have request limits per minute and per day.
- For pictures, **Pollinations** needs no key and **Stable Horde** is free.

**Sidecar**, the built-in model, costs nothing, but it is for helper jobs such as trackers, not for your chats. The subscription options use a paid plan you may already have. See [Connecting to an AI Provider](connections/connecting-to-a-provider.md).

## Are my API keys safe?

Yes. Every API key is encrypted with AES-256 before it is saved. Connection and profile exports leave secret values out, so re-enter your keys after you use **Import profile**, including on a full backup ZIP. A full backup ZIP holds the encrypted records and the key file that unlocks them, so keep it private. See [Backing Up and Restoring](data/backup-and-restore.md).

## What is a character card?

A character card is the saved profile of an AI character: name, avatar, personality, backstory and greeting. You make cards in the **Character Editor** or import them from other apps. See [Creating and Editing Characters](characters/creating-and-editing-characters.md).

## What is a lorebook, and how do I use one with several characters?

A lorebook is a set of world facts. Each entry joins the prompt only when its trigger words appear in the chat. You can:

1. Fill in **Linked Characters** or **Linked Personas** in the lorebook editor. It then works in any chat with them.
2. Open **Chat settings → Lorebooks → Add lorebook** to attach it to one chat.
3. Limit single entries to certain characters.

See [Lorebooks](lorebooks/overview.md).

## What is an agent?

An agent is an optional AI helper that runs during a chat to do a focused job, such as tracking the scene or adding maps. Fresh installs have none. Open **Library → Agents**, pick one and install it. Then turn it on per chat in **Chat settings**. See [Agents](agents/agents-overview.md).

## How do I set up Noodle?

Noodle is a local, fictional social network for your characters. Install **Noodle** from **Library → Agents**, restart Marinara when asked, then open **Home → Noodle**. See [Noodle: The In-App Social Timeline](agents/noodle.md).

## Why does my character not reply?

Usually the chat has no connection or model, the API key is wrong, or the connection is out of credit. See [My character does not reply](TROUBLESHOOTING.md#my-character-does-not-reply).

## Why doesn't my character remember earlier messages?

Models read only so much text at once, so old messages drop out of long chats. Two tools help. **Memory Recall** brings relevant older messages back, and summaries compress old messages into recaps. Both are in **Chat settings**. For long Roleplay chats, set **Memory** to **Advanced** in **Chat settings → Memory Recall**. See [Memory and Summaries](agents/memory.md).

## How do I back up my data?

Open **Settings → Data → Backup & restore** and click **Download backup**. This saves a `.zip` of your data and uploads. To restore, use **Import profile (JSON/ZIP)** in the same section. The same section can run a daily, weekly or monthly backup. See [Backing Up and Restoring](data/backup-and-restore.md).

## How do extensions work, and can I import third-party code?

Only Professor Mari creates Personal Extension drafts by default. A draft starts off, and you approve its exact code before it runs. Third-party imports are hidden until the host sets `ENABLE_EXTERNAL_EXTENSIONS=true` in `.env` and you accept the warning under **Settings → Advanced → Security**. When Marinara runs on your phone in the Android app, extensions from other people do not run. Connect the app to a Marinara on a computer to use them. See [Personal Extensions](extending/personal-extensions.md).

## Where is my data stored?

On the device that runs Marinara. The desktop app and the Android app have a data folder of their own. Other installs use the `data` folder of the install. Nothing is stored in the cloud. See [Where Your Data Is Stored](data/where-data-is-stored.md).

## Will I lose my data when I update?

No. Updating keeps your characters, chats and settings. Make a backup first anyway. Going back to an older version can lose data that only the newer version stores. See [Upgrading](UPGRADING.md) and [Downgrading to an older version](UPGRADING.md#downgrading-to-an-older-version).

## What can Professor Mari do?

Professor Mari is the built-in assistant on the Home screen. She explains the app and creates or edits characters, personas, lorebooks and presets when you ask. Each change shows a card with **Undo**. See [Professor Mari](home/professor-mari.md).

## What is the Storyboard Agent, and how do I use it in Game Mode?

It turns finished story text into images. Install **Storyboard** from **Library → Agents**, then turn it on in the chat. See the [Storyboard Agent Guide](game/storyboard.md).

## Can characters talk out loud in a call?

Yes, in Conversation mode. You need a model on the **Voice** job in **Connections**. See [Calls](conversation/calls.md) for the steps, including speech recognition for your microphone.

## Can Marinara generate images?

Yes. Add an image generation connection, such as **Pollinations** (no key needed) or a paid service. See [Connecting to an AI Provider](connections/connecting-to-a-provider.md).

## How do I read the documentation inside the app?

Click **Docs** in the top bar. On a phone, the Docs are at the bottom of the Library page (the stack button at the top right). In the classic layout, click **Documentation** in Home's bookmarks. In the Home FAQ, you can also click **Open Documentation**.

- **Search all guides**, at the top of the Docs page, searches every guide and shows the matching line of each. In the guide you open, every hit is highlighted: press <kbd>Enter</kbd> or the arrows to step through them.
- **On this page** lists the open guide's sections. Click one to jump there.
- On a very wide screen (about 2560 pixels and up), an open guide shows the guide list, with **Search all guides**, on its left and **On this page** on its right, both open beside the guide; **On this page** marks the section you are reading. **Hide panel** under either list puts both away; **Show panel**, beside the search box, brings them back.
- **All guides** lists every guide by topic. **Previous** and **Next** at the end of a guide go to its neighbours.
- To read the guides in another language, pick it in **Settings → General → Language → Documentation language**.

## Can I go back to the old layout?

Yes. Turn off **New layout** in **Settings → Appearance → Theme**. It is saved per browser, so each device can use the layout it suits best. Your chats, characters and settings stay the same either way.

## Why doesn't my chat list show a chat I started on another device?

The Chats list updates at once for changes made on this device. Changes from another device show up when you come back to the app from another app or browser tab. See [When the list updates](chats/managing-chats.md#when-the-list-updates).

## How do I copy part of a message on a phone or tablet?

Holding a message opens its menu, so it doesn't select text. Use **Copy** in that menu for the whole message, or **Edit** to select and copy part of it, then **Cancel**.

## Where do I get help or report a bug?

Start with [Troubleshooting](TROUBLESHOOTING.md). On Home, **Discord** opens the community chat and **Support** opens the project's support page. Report bugs and feature requests on the project's GitHub page.

## Related guides

- [Troubleshooting](TROUBLESHOOTING.md)
- [Installation](INSTALLATION.md)
- [Remote Access](REMOTE_ACCESS.md)
- [Connecting to an AI Provider](connections/connecting-to-a-provider.md)
