# Troubleshooting Marinara Engine

Find your symptom, then follow the fix. Most problems go away after you restart Marinara.

- **Desktop app:** choose **Quit Marinara Engine** in the menu of the tray icon, then start the app again. On a Linux desktop without tray icons, press <kbd>Ctrl</kbd>+<kbd>Q</kbd> in the window.
- **Android app, iPhone and iPad app:** swipe it away from the list of recent apps, then open it again. If the app is connected to another device, restart Marinara on that device.
- **Other installs:** use the launcher (`start.bat`, `start.sh` or `start-termux.sh`).

## First things to try

1. Hard refresh the page: <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> on Windows or Linux, <kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd> on a Mac.
2. Look at the server console (the terminal window that runs Marinara) for red error lines. They usually name the real problem. If the server runs somewhere else (a NAS, a VPS, Docker), open **Settings → Advanced → Troubleshooting → Open console** to read the same lines in the app. The desktop app has no console window. It writes the lines to `logs/server.log` in its [data folder](installation/desktop-app.md#find-your-data-and-settings).
3. To ask for help, turn on **Debug mode** first. See [Get more help](#get-more-help).

## My character does not reply

Check these in order.

1. Look for a toast (a short message at the top of the screen). It usually names the problem. See [Connection and generation errors](#connection-and-generation-errors).
2. Check the chat has a connection and a model: open **Chat settings** and look at the connection. With none, add a connection in **Connections**. See [Connecting to an AI Provider](connections/connecting-to-a-provider.md).
3. Check the API key is correct and the connection has credit. A wrong key or an empty balance is a common cause.
4. Check the model name and, for a local server such as Ollama or LM Studio, that the server is running.
5. Send your message again, or pick a different model.

If nothing helps, turn on **Debug mode** and read the server console. See [Get more help](#get-more-help).

## App not loading on mobile / another device

A phone, tablet or another computer cannot open Marinara. For the setup steps, see [Access from a phone or tablet](REMOTE_ACCESS.md#access-from-a-phone-or-tablet).

Most often it is one of these three:

- **Address.** The page times out. The server listens on `127.0.0.1` (this computer only) unless `HOST=0.0.0.0` is set. The launchers set it. With `pnpm start` or the desktop app, set it yourself. For the desktop app, see [Let other devices connect](installation/desktop-app.md#let-other-devices-connect). For Docker, publish the port: see [Open Marinara from another device](installation/containers.md#open-marinara-from-another-device). A Marinara that runs in the Android app or the iPhone and iPad app answers only that app.
- **Network.** Both devices must be on the same Wi-Fi network, and no firewall may block the port. The default port is `7860`, or your `PORT`.
- **Login.** The page says **Access blocked** or returns **403**. Set a login with the one-time setup code from the server log, or in **Settings → Advanced → Access**. See [Option 1: Login](REMOTE_ACCESS.md#option-1-login-recommended). If `IP_ALLOWLIST` is set, add the device's address to it or remove it: a device that is not on the list gets a **403** even with a login.

More causes:

- **Proxy or tunnel on the same machine.** A reverse proxy or tunnel on the same machine needs the login, and it must add a forwarding header such as `X-Forwarded-For`. nginx and HAProxy do not add one by default; see [Add a forwarding header](REMOTE_ACCESS.md#add-a-forwarding-header). Direct Tailscale traffic is trusted by default. Tailscale Serve or Funnel visitors count as forwarded by a proxy and need the login. Same-host Docker bridge traffic is trusted only while no login, `IP_ALLOWLIST` or `TRUSTED_AUTH_PROXY` is set.
- **Custom name for this computer.** A visit through a name mapped to `127.0.0.1` in `/etc/hosts` counts as forwarded by a proxy. Use `localhost`, `127.0.0.1`, the machine's hostname or a `*.localhost` name instead.
- **Too many wrong passwords.** Wait 15 minutes, then sign in. Forgot the password? Run `node scripts/reset-login.mjs` in the Marinara folder on the computer that runs Marinara. In Docker, run `docker exec <container> node scripts/reset-login.mjs`. Restarting the server also lets it try again.
- **Untrusted request host.** For a public or reverse-proxy domain, add its exact hostname to `TRUSTED_HOSTS` in `.env`. Direct IP addresses stay accepted.
- **Asked to sign in on a local name.** A device in `IP_ALLOWLIST` or on Tailscale skips the password only when it opens Marinara by an IP address, this computer's own name or a name in `TRUSTED_HOSTS`. Other `.local`, `.home.arpa` and single-label names need the login. Open Marinara by its IP address, or add the name to `TRUSTED_HOSTS` in `.env`. In Docker, add the LAN name you use. The server log names the device and the name.
- **Too many wrong admin secrets.** After 10 different wrong admin secrets in 15 minutes, risky actions from that device fail with **429 Too Many Requests**. Wait 15 minutes, or restart the server, then enter the right secret in **Admin access**.
- **Risky actions blocked** (backups, clearing data, updates) from that device. On the server's own computer, open **Settings → Advanced → Security** and click **Make admin secret**, or set `ADMIN_SECRET` in the server `.env`. Type the secret into **Admin access** on the other device and click **Save**.

See [Remote Access](REMOTE_ACCESS.md) and the [FAQ](FAQ.md). If you were locked out after an update, see [Locked out after updating](REMOTE_ACCESS.md#locked-out-after-updating).

## The app feels slow on a phone or tablet

The first time you open a page it can take a moment, because the pictures and the page itself load. After that, taps should answer quickly. If one keeps feeling slow:

1. Open **Settings → Advanced → Troubleshooting** and turn on **Show tap timings**. It is for this device only.
2. Use the app as usual. A small dark box near the bottom left lists your last taps.
3. Each line reads: what you tapped, then `shown · smooth · longest frame · loads`, all in milliseconds (ms, thousandths of a second).

| Reading | What it means |
| --- | --- |
| **shown** | Until the screen first changed after the tap. |
| **smooth** | Until the screen was done changing. Green means fine; over 400 it turns red, and you notice the wait. |
| **longest frame** | The longest single stutter on the way. |
| **loads** | How many requests the tap made, and when the last one finished. A dash means none. |

What to try:

- If **loads** is most of **smooth**, the wait is the server or the network, not the screen. A server on the same Wi-Fi is faster than one reached over the internet.
- If **smooth** is high and **loads** is a dash, the screen is the slow part. Turn the theme off for a moment (<kbd>Esc</kbd> three times, or `?safe` at the end of the address) and tap the same thing again. If it is much faster, the theme is the cause. Tell its author, or see [Keeping a theme fast](appearance/theme-author-guide.md#keeping-a-theme-fast).
- **Settings → Appearance → Effects** has **Reduce ambient effects** and **Reduced paint effects**. Both make slower devices smoother.

When you report a slow spot, include the tap timings line for it. Turn **Show tap timings** off again when you are done.

## Save blocked, or settings that do not persist

A save seems to work but reverts when you reload. Cross-site protection (CSRF) is blocking it because it does not trust this browser address. You see a red banner saying saves will silently fail, or a toast titled **Save blocked: missing CSRF header**, **Save blocked: cross-site request rejected** or **Save blocked: origin not trusted**.

Loopback, private network addresses, Tailscale and the Docker bridge are trusted automatically. This mostly happens on a public IP or a domain name. Add the address to `CSRF_TRUSTED_ORIGINS` in `.env`, comma separated. The banner has a **Copy** button that fills in the line. No restart is needed.

```bash
CSRF_TRUSTED_ORIGINS=http://203.0.113.10:7831,https://chat.example.com
```

## Connection and generation errors

Generation errors show as a toast at the top of the screen. It names the reason and stays up long enough to copy.

| Message or symptom                                                                                    | Fix                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **No API connection configured for this chat**                                                        | The chat has no connection. Add one in **Connections**, then pick it for the chat. See [Connecting to an AI Provider](connections/connecting-to-a-provider.md).                                                                                                                                                                  |
| The model does not accept a parameter                                                                 | Open **Chat settings → Advanced parameters** and turn off the switch next to the parameter the toast names.                                                                                                                                                                                                                   |
| The model says a parameter is required                                                                | Turn that parameter's switch on.                                                                                                                                                                                                                                                                                              |
| **This model's chat template needs user and assistant messages to take turns**                        | Some local models, such as Mistral-based models on llama.cpp, need alternating messages. Marinara merges back-to-back messages and retries once. If it persists, set **Post-processing messages** to **Send history as one message** in **Chat settings → Advanced parameters**, or serve the model with a less strict chat template. |
| **The AI returned an empty response. Try sending your message again.**                                | Send again. If it repeats, try another model or connection.                                                                                                                                                                                                                                                                      |
| **The model declined this request**                                                                   | The model refused to write this reply. In Game mode, see [The model declines a turn](game/getting-started.md#the-model-declines-a-turn). Elsewhere, retry, then try another model, preset or character card.                                                                                                                  |
| **A generation is already in progress for this chat**                                                 | A reply is still streaming. Wait, or click **Stop**, then try again.                                                                                                                                                                                                                                                          |
| **No connections are marked for the random pool**                                                     | Random routing is on but no connection is in the pool. Add one, or turn random routing off.                                                                                                                                                                                                                                      |
| **The server refused the connection. It may be off, or the port may be wrong.**, **... refused the connection. Is that server running?**, **The server refused the connection. It may be off.** | Nothing is listening at that address. Start the server (Ollama, LM Studio, KoboldCpp and so on) and check the port in the connection's address. See [Connecting a Local or Self-Hosted Model](connections/local-self-hosted.md#test-the-connection). |
| **Marinara couldn't reach the server. Check the address, and that the server is running.**, **Couldn't reach ...**, **Marinara could not reach ...**, **No answer at this address. Is the server running?**, **Couldn't get a reply: your AI connection couldn't be reached.** | Marinara got no answer. Check the address for typos and your internet connection. For a server on another computer on your network, see [Reach a server on another computer](connections/local-self-hosted.md#reach-a-server-on-another-computer). If the address is a tunnel, it may have expired: paste its new address. |
| **Couldn't reach the server. Check your connection, then use Retry on the reply.**, **Server unreachable** | Your browser lost Marinara itself, not the AI service. Check that Marinara is still running, then use **Retry** on the reply. On Android, see [Marinara stops responding until Termux is in the foreground](#marinara-stops-responding-until-termux-is-in-the-foreground). |
| **The service turned the key down (401). Check the key, or sign in again.**, **Key not accepted (401). Check that you copied all of it.**, **Couldn't get a reply: your AI connection turned the request down. Check its key or account.** | The service did not accept the key (401 or 403). Paste the key again in the connection, with no spaces, and check that the account is active and has credit. |
| **Nothing was found at this address or model ID (404). Check both.**, **The server answered 404. Check the address.**, **Address not found.** | The address is reachable but wrong. An OpenAI-compatible address usually ends in `/v1` (for example `http://localhost:1234/v1`). Also check the model name. See [Addresses of common local servers](connections/local-self-hosted.md#addresses-of-common-local-servers). |
| **This model or its server doesn't accept tool calls. Pick a model that does.**, **One of Professor Mari's tools could not run.** | Professor Mari's connection may not accept tool calls, as some local servers and proxies do not. Pick another connection for her, or a model that supports tool calls. See [Pick a connection for her](home/professor-mari.md#pick-a-connection-for-her). |
| **The server took too long to answer. It may be busy; try again in a moment.** | The server did not answer in time. A local server may still be loading the model, or an online service may be busy. Wait a moment and send again. A test message gives up after 120 seconds; **Cancel** stops it sooner. |
| Every message fails with a network error, and your computer reaches the internet only through a proxy | Tell Marinara about the proxy. See [Outbound HTTP proxy](CONFIGURATION.md#outbound-http-proxy).                                                                                                                                                                                                                               |

## After an update

Problems right after an update, in plain words first:

- The screen is blank or looks old: see [Blank, stale or old-looking screen](#blank-stale-or-old-looking-screen) and [Blank page or JavaScript served as HTML after an update](#blank-page-or-javascript-served-as-html-after-an-update).
- Chats or presets look missing: see [Data seems missing after an update](#data-seems-missing-after-an-update). Your data is almost always still on disk.
- Chats look empty after you went back to an older version: see [Chats show no messages after switching to an older version](#chats-show-no-messages-after-switching-to-an-older-version).

### Blank, stale or old-looking screen

The server runs but the browser shows a blank page, or the app looks old after an update. The browser holds a cached copy of the web app.

1. Hard refresh.
2. If that does not help, open **Settings → Advanced → Updates** and click **Refresh app**.

**Refresh app** reloads the current version of the page and keeps your data. See [Refresh the app in your browser](UPGRADING.md#refresh-the-app-in-your-browser).

### Blank page or JavaScript served as HTML after an update

An error such as "Failed to load module script" with a `text/html` type means the browser asked for a JavaScript file that is missing from the build. Deleting your data does not fix it.

1. Stop the server.
2. Run `start.bat`, `start.sh` or `start-termux.sh` again. The launcher rebuilds incomplete client assets before it starts. For a manual install, run `pnpm build` from the repository root first.
3. If the page is still blank, hard refresh or try a private window.

If it still fails, report the failing asset's full URL, HTTP status, Content-Type and first response line, with the launcher output.

### Data seems missing after an update

Do not delete any data folders. Marinara keeps live data in a `storage` folder inside its data folder. Look for `storage` in `packages/server/data/` and in `data/`. The desktop app has its data folder [in another place](data/where-data-is-stored.md#find-the-data-folder). The server prints the folders it resolved at startup.

### Chats show no messages after switching to an older version

Newer versions of Marinara store each chat's records (messages, swipes, memories, images) in their own files, which makes saving long chats faster. Older versions cannot read that layout, so chats look empty. The data is still on disk.

Marinara blocks obvious downgrades. The launcher skips an auto-update that would install an incompatible version, and the in-app updater shows an error that points here.

If you updated and then went back to an older version, restore the backup you made before the update. See [Downgrading to an older version](UPGRADING.md#downgrading-to-an-older-version), which also explains storage formats.

The command below works only for data below storage format 8. It converts the chat-file layout:

1. Stop the Marinara server.
2. From the Marinara folder, run:

   ```bash
   node scripts/protect-launcher-data.mjs unshard
   ```

3. Switch to the older version and start it.

The command rebuilds the single-file layout from the per-chat files. Nothing is deleted. The per-chat files stay in folders named `<table>.post-unshard-<timestamp>`, and any `.pre-shard` originals stay. When you upgrade again, Marinara converts your data back.

In Docker or Podman, data lives in the `marinara-data` volume. Stop the container, run the command below, then start the older image:

```bash
docker compose run --rm marinara node scripts/protect-launcher-data.mjs unshard
```

## Install and launch problems

### Desktop: JavaScript heap out of memory while type-checking the client

The build stops and says `The client type-check needs about 2.5 GiB of Node.js heap`. The limit in your `NODE_OPTIONS` is too small, and the build keeps a limit you set. Raise `--max-old-space-size` to 2560 or more. If `NODE_OPTIONS` has `--max-old-space-size-percentage`, raise that instead, because it overrides the other. Or remove both options. Then run the launcher again. Your data is not touched.

### Restart server does not return

Start Marinara with `start.bat`, `start-local.bat`, `start.sh`, `start-termux.sh` or `pnpm start`. These keep the server attached to its launcher and start a replacement after the old process exits. In-app restart closes lingering connections after four seconds and forces exit after eight. A forced exit can interrupt pending writes. Direct `node` runs and development watchers are not replaced: stop and restart them yourself. In Docker, the official image starts the new server in the same container. On Windows, press <kbd>Ctrl</kbd>+<kbd>C</kbd> in the launcher console and wait for **Shutdown complete** before you close it.

Do not start a second server on the same data folder while the first still runs. Stop a leftover process first.

### Browser opens before startup finishes

Update and restart through the launcher. It opens the browser only after the server reports it is ready. If startup fails, no tab opens, so keep the terminal error. To open the app yourself, set `AUTO_OPEN_BROWSER=false`.

### Windows: EPERM or corepack signature error when installing pnpm

pnpm is the package manager Marinara uses to install its code. `EPERM: operation not permitted` or a corepack signature error means corepack could not write into the Node install folder. Try one fix, then run the launcher again:

1. Right-click your terminal, choose **Run as administrator**, and run the launcher.
2. Install pnpm yourself: `npm install -g pnpm@12.15.0`
3. In an administrator terminal, update corepack: `npm install -g corepack`

### pnpm version error, or `'pnpm' is not recognized`

Marinara uses pnpm 12.15.0. The launcher fetches the right version for you, and an older global pnpm does not need to be replaced first. Update Marinara (`git pull` in its folder if the launcher cannot), then run the launcher again. If it still fails, install the exact version and rerun the launcher:

```bash
npm install -g pnpm@12.15.0
```

### Linux: ERR_PNPM_ENAMETOOLONG during install

An older install left long folder paths behind. From the Marinara folder, run:

```bash
rm -rf node_modules .pnpm .pnpm-store
```

Then run `./start.sh` again. For a manual install, run `pnpm install`.

## Sidecar problems

**Sidecar** is the built-in model. It runs on the computer that runs Marinara, with no API key. For setup, see [Sidecar Setup](connections/local-model.md).

- **Sidecar runtime install is disabled.** On your own computer, set `SIDECAR_RUNTIME_INSTALL_ENABLED=true` in `.env`. From another device, save your admin secret in **Settings → Advanced → Security** first.
- **Model download or setup fails from another device** (a network address or Docker). It may need the admin secret too. On your own computer it does not.
- **Size or SHA-256 mismatch** from a bundled llama.cpp, MLX or uv file. Marinara rejected the file before using it. Update or reinstall Marinara and retry. Do not unpack, edit or bypass the file.

## Memory and summaries

### Memory recall does not recall anything

**Memory recall** searches earlier messages that no longer fit in the prompt and adds the most relevant ones back. While the whole chat fits in the context window, it adds nothing. See [What memory recall adds](agents/memory.md#what-memory-recall-adds).

1. Open **Chat settings → Memory recall** and confirm **memory** is set to **Simple**.
2. Open **Access memories for this chat**. In **Memories for this chat**, look at each chunk's status.
3. **Waiting for vector** means the memory is still being processed. Wait, then chat again.
4. **Embedding unavailable** means no embedding source works. Set up an embedding connection, or let the built-in embedding model load. To use one source for every chat, pick it for the **Embeddings** job on the **Jobs** tab in **Connections** (**Jobs ›** under **Main model**).

A memory needs at least 5 new messages before it is created. Recall shows only memories that closely match your new message, so it can return nothing even when memories exist.

### Advanced memory says scenes need attention

A steady dot on the **Chat settings** button, or a notice that advanced memory found problems, means some scene memories are unclear, out of date or missing.

1. Open **Chat settings → Memory recall**, or click **Fix** in the notice.
2. Click **Fix**. It repairs every scene it can with the helper model and never changes summaries you edited.
3. Select each scene number under **need your review**, check its text and characters in **Access memories for this chat**, and click **Save correction**.

If **Fix** stops with an error, check the helper model's connection, then click **Resume processing** or **Fix** again. See [Fixing memory problems](agents/advanced-memory.md#fixing-memory-problems).

### Summaries are not generating

Summaries need a working text connection.

- Roleplay: open **Chat settings → Summaries**, confirm a connection is set, and use **Summarize older messages** to catch up an older chat.
- Conversation: open **Chat settings → Summaries** and use **Backfill** to retry failed days.
- If your chat requires agent write approval, an AI summary waits for your review.
- A summary that keeps failing, for example from a bad API key, is retried later. Fix the connection, then use **Backfill**.

## Downloadable agent problems

- **The agent catalog does not load in Library → Agents.** The computer that runs the server, not only your browser, must reach the [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) catalog over HTTPS. Installed agents keep working offline. Restore the connection, then click **Refresh** or **Try again**.
- **An installed map or call does not appear.** Close Marinara completely and start it again. These packages stay in **Restart required** until the next start. Conversation games activate at once. If installation failed, refresh the catalog and check that the game shows as ready. Adding a game under a chat's **Commands** settings is only needed so characters can start it themselves, not for its manual slash command.
- **First package migration cannot finish.** Do not delete `data/capability-packages` or your chat data. Marinara retries on the next start, and your chat selections stay stored.
- **Large `data/capability-runtime-snapshots` or `data/capability-packages/versions`.** No cleanup needed. Marinara removes old copies at start and keeps the current and previous version of each agent.
- **A package download is rejected.** The checksum, file list, Marinara version range or archive paths do not match the official catalog. Update Marinara, refresh the catalog and retry. Do not extract an artifact into the data folder by hand.
- **Updates.** Agent updates never apply at startup. Marinara asks first. **Not now** keeps the installed version, and **Update** stays in **Library → Agents**. A failed update leaves the installed version in place. A server runtime that fails its startup check rolls back.

## Card browser problems

The **Card browser** searches public character sites. Open it with **Browse online** at the top of **Library → Characters** or **Library → Personas**. (In the classic layout, it is the **Download** button at the top of the **Characters** or **Personas** panel.)

- **JannyAI shows a Cloudflare block.** Visit the JannyAI site once in the same browser to clear the challenge, then retry.
- **Pygmalion login stops after a restart.** Expected. That login lives only in server memory. Open the login window and paste your token again.
- **CharacterTavern shows a notice instead of results.** Expected. Its new website no longer offers the connection Marinara used. Download the card from character-tavern.com and import the file.

## Media generation problems

### Sprite background cleanup struggles with a complex scene

Generated sprites normally use native transparency or a flat background that Marinara removes. A photographed room, detailed scenery, heavy shadows or colors that match the background may need the optional AI fallback:

```bash
pnpm backgroundremover:install
```

Then restart Marinara and click **Reapply cleanup** in the sprite generation window. Marinara tries the built-in cleanup first and uses the AI model only when the border does not look uniform. If the install fails:

- Confirm Python 3.9 to 3.11 is installed. Newer versions can force slow native builds.
- Run `pnpm backgroundremover:reinstall`.
- To skip the AI fallback while you troubleshoot, set `SPRITE_BACKGROUND_REMOVAL_ENGINE=builtin` in `.env`.

### Game mode or Roleplay storyboards do not appear

Storyboards turn finished narration into keyframe images and optional clips. See the [Storyboard Agent Guide](game/storyboard.md) and [Game Mode: Getting Started](game/getting-started.md).

- Install **Storyboard** from **Library → Agents**, then turn on **Enable agents** and **Enable storyboards** for the chat.
- Keyframes need an image connection. Clips also need a video connection.
- Game, automatic: open **Chat settings → Agents → Storyboards** and confirm **Automatic storyboard illustrations** is on. Turn on **Automatic storyboard animations** for clips.
- Manual scene video: open **Chat settings → Gallery**, generate or upload an image, then use **Video** or **Animate illustration**. Check the **Videos** tab.
- Roleplay: add the **Storyboard** agent to the chat. Choose **Still images** or **Animations**, set **Messages per episode** and pick the image connection. **Manual only** runs from **Create storyboard** in the **Gallery** section of **Chat settings**.
- If a custom prompt works better with all characters combined, turn off **Use NovelAI character prompts**.
- Slow services can time out. Raise `IMAGE_GEN_TIMEOUT_MS` or `VIDEO_GEN_TIMEOUT_MS` in `.env`, then restart Marinara.
- If you see `Outbound response exceeded 31457280 bytes`, the image service response exceeded the default 30 MiB limit for responses Marinara reads into memory. ComfyUI can reach this limit when it embeds the workflow or reference images in the file. Turn off metadata in ComfyUI, or raise `IMAGE_GEN_MAX_RESPONSE_BYTES` in `.env` and restart Marinara. See [Timeouts and image response limits](CONFIGURATION.md#timeouts) for the separate limits on 4K images streamed from the native Gemini API.

### Game mode world generation shows a JSON error

If the model returns broken JSON (structured text), Marinara opens a window such as **Repair game setup JSON** instead of discarding the turn.

For world setup and ending a session, the window first offers **Try again**, which asks the model again. Some models answer in plain text instead of game data; if it keeps happening, pick another model for the Game Master. To fix the reply yourself, click **Fix the reply by hand**:

1. Fix the brackets, commas or fields in the editor. The banner reads **JSON is valid.** when the text parses.
2. Click **Format** to tidy the layout.
3. Click **Apply repaired JSON** to use it without regenerating the response.

## Voice, calls and TTS

- **Characters do not speak in a call.** Text to Speech is not set up. Open **Connections → Text to speech**, turn it on, choose a source, enter your key, pick a voice and save. A character with no voice shows as text only.
- **Speech stops with "No audio after N s".** Your voice server is slower than Marinara waits, which is common for a local server on a laptop. `N` is your current timeout. Raise **Request timeout (seconds)** in **Connections → Text to speech**, or in the audio connection the message names. See [Request timeout](media/tts-setup.md#request-timeout).
- **The microphone does not work.** Install **Calls** from **Library → Agents**. Then open **Connections → Speech to text**, find **Local speech model** under **On this device**, choose a Whisper model and click **Download Whisper**. Firefox needs this because it has no browser speech recognition. Uninstalling Calls deletes its Whisper models. You can also use your own server: see [Use your own speech-to-text server](conversation/calls.md#use-your-own-speech-to-text-server).
- **"This device can't run the local model for this."** Android and Macs with an Intel processor cannot run Marinara's small models: its own search, the built-in voices, the local speech model and the avatar mood reader. The message says what to use instead, such as [your own speech-to-text server](conversation/calls.md#use-your-own-speech-to-text-server). A Lite build leaves these models out, so there the message says that they need a full install.

### Music DJ Spotify login fails on a remote or network install

The Music DJ agent's Spotify mode uses OAuth, a login handoff where Spotify sends you back to a callback address (the redirect URI). Spotify accepts only `https://` addresses or `http://127.0.0.1`, and rejects plain network IP addresses.

- At localhost, the editor shows a `127.0.0.1` callback. Register it with Spotify.
- Over HTTPS, the editor shows your HTTPS callback. Register that.
- If HTTPS ends upstream and the host does not match, set `SPOTIFY_REDIRECT_URI` in `.env` to your public callback address.
- On a plain-HTTP network install, the popup cannot load, but its address bar holds a valid code. Copy the full URL, expand **Browser couldn't reach the callback?** under the Connect button and paste it. The URL is valid for 10 minutes.

The cleanest fix is to serve Marinara over HTTPS.

## Schedules and time

### Conversation schedules or Noodle use the wrong timezone, or show `Etc/Unknown`

For Conversation schedules, choose **Schedule timezone** in Conversation chat settings or a character's schedule editor. **Use device timezone** resets it.

For Noodle or other server jobs, remove any blank `TZ=` line from `.env` and restart Marinara so it uses the host timezone. To set one, use an IANA name such as `TZ=Europe/Warsaw`.

## Storage and data

### Startup says another process may be using the data directory

Only one server may write to a local data folder. If startup reports **Another Marinara Engine process ... may be using** the folder, close the other Marinara process and start again.

After a crash or a moved Docker volume, startup can report **The storage writer lease ... is incomplete or invalid**, or name a process that no longer exists.

1. Confirm every Marinara process and container using that data folder is stopped.
2. Remove only the `.writer-lease` folder named in the error.
3. Restart Marinara. Do not remove the `storage` folder or any table files.

Marinara clears a lease left by a crashed process on its own on Linux, Android, containers and Windows when the data folder is on a local drive. The manual step is the fallback for network or shared storage, removable drives, and (on Windows) a computer renamed after the crash.

### Cannot access a network or external folder

Marinara keeps your data only in its data folder, and a SillyTavern folder import reads only from folders the server allows. A network share or another drive works when you set it up in one of these ways:

- **Your data lives on a network share.** Point `DATA_DIR` in `.env` at a folder on the share, then restart Marinara. See [Storage](CONFIGURATION.md#storage). The desktop app ignores `DATA_DIR` in `.env` and has [its own way to move the folder](installation/desktop-app.md#move-the-data-folder). Move the whole data folder: if you link one folder inside it, such as `avatars` or `backgrounds`, to another drive, its images don't load and Marinara answers **Not found** for them.
- **You import a SillyTavern folder from a share.** A typed path must be inside the home folder of the user that runs the server, or you see **Marinara can only read folders inside your home folder**. On the server's own computer, click **Browse** and pick the folder instead. Or add the folder to `IMPORT_ALLOWED_ROOTS` in `.env`, separated by commas, and restart Marinara. Once that setting is set, only its folders are allowed, even for a picked folder, so add your home folder too if you still import from it.
- **The in-app folder browser opens your home folder.** It lists only folders inside the home folder, whatever `IMPORT_ALLOWED_ROOTS` says. For a share outside it, add the share's folder to `IMPORT_ALLOWED_ROOTS` and restart Marinara, then type its path in **SillyTavern folder path**.
- **The share is disconnected.** Reconnect it before you start Marinara, then retry.

### Backup or Export returns 403

Same-computer sessions can back up without an admin secret. Requests from another device, a network address, Docker, or a proxy or tunnel on the same computer need one. Make it in **Settings → Advanced → Security** on the server's own computer, or set `ADMIN_SECRET` on the server, then save the same value in **Admin access** on the other device. To make loopback require it too, set `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`. If `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false`, forwarded visitors get the local bypass. Keep it on for a public proxy or tunnel.

### Import says the file is not a readable ZIP archive

Marinara reads `.charx` cards, `.marinara` packages, agent packages and custom agent repositories as ZIP archives. It rejects a damaged archive, or one whose contents do not match its file list, with **The file is not a readable ZIP archive** (or **Could not read .marinara package**). A partial download is the usual cause: download the file again. If you made the archive yourself, create it again with your system's compress option, `zip` or 7-Zip.

**Package contains too many files** means an agent package or repository holds more than 8,192 files. **.marinara package has too many entries** means a `.marinara` package holds more than 8. Remove the extra files and try again.

## Desktop app problems

These are about the [desktop app](installation/desktop-app.md). Its error messages name the log file, `logs/server.log` in the data folder. Remove private text from it before you share it.

| Message or symptom                                                  | Fix                                                                                                                                     |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Marinara Engine could not start**, and the port is already in use | Another Marinara is running. Close it. Or set `PORT` to another number in the `.env` file that the message names.                       |
| **Marinara Engine cannot copy this data**                           | The message names the reason. Most often the earlier Marinara still runs. Close it, then try again.                                     |
| **Marinara Engine cannot find its data folder**                     | Connect the drive that holds the folder, then click **Try again**. If you moved the folder, click **Choose its current location**.           |
| **Marinara Engine was not updated**                                 | The message names the reason. You still have the version from before, and nothing in it changed.                                        |
| **The newest release has no update file for this app**              | The release has no file for your system yet. Try again later.                                                                           |
| Your phone cannot open Marinara                                     | The app answers only its own computer at first. See [Let other devices connect](installation/desktop-app.md#let-other-devices-connect). |
| The window is closed and there is no tray icon                      | Start the app again. It brings the window back.                                                                                         |
| The microphone button ends with an error                            | Speech-to-text does not work in the app's window. Choose **Open in browser** in the menu of the tray icon and dictate there.            |

> **Warning:** **Use the default folder** in the message about the data folder opens Marinara with whatever is in the default folder, which may be nothing. The app then stops using the other folder.

## Android app problems

These are about the [Android app](installation/android-app.md), `marinara-engine-android-app.apk`. For Marinara in Termux, see [Termux problems](#termux-problems).

| Message or symptom                                                                                               | Fix                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| There is no **Start Marinara Engine** button, and the screen asks you to update Android System WebView or Chrome | Update the app it names in Google Play, then open Marinara Engine again. Until then, you can connect to a Marinara on another device. |
| **This phone's storage is full.**                                                                                | Free some space, then tap **Try again**.                                                                                              |
| **Marinara Engine stopped three times in a row**                                                                 | The phone runs short of memory. Close other apps, then tap **Try again**.                                                             |
| **Nothing answered there.**                                                                                      | Check that Marinara runs on the other device, that it lets other devices in and that the phone is on the same network.                |
| **Android keeps the app off your network.**                                                                      | Tap **Open the app's settings**. Under Permissions, allow **Nearby devices**. Then tap **Try again**.                                 |
| **This phone does not trust the Engine's certificate.**                                                          | Use a certificate from a trusted authority, or an `http://` address on your home network.                                             |
| A reply breaks off when you leave the app                                                                        | See [Leave the app during a reply](installation/android-app.md#leave-the-app-during-a-reply).                                         |
| Google's sign-in page refuses to open when you sign in through a login proxy                                     | Google shows that page only in a browser. Choose another way to sign in, or use Marinara's own login.                                 |
| A JSON file is too large to import                                                                               | In the Marinara it came from, use **Download backup**, then import that ZIP file.                                                     |
| `Import failed: ENOSPC: no space left on device`                                                                 | The import needs about twice the file's size in free space. Free some space, then import again.                                       |

## iPhone and iPad app problems

These are about the [iPhone and iPad app](installation/iphone-app.md). If you open Marinara in Safari or from an icon on your Home Screen, see the [iOS / iPadOS PWA Guide](installation/ios-pwa.md).

| Message or symptom | Fix |
| --- | --- |
| There is no **Start Marinara Engine** button, and the screen asks you to update iOS or iPadOS | Update it in the device's settings under **General → Software Update**, then open Marinara Engine again. Until then, you can connect to a Marinara on another device. |
| **This phone's storage is full.** | Free some space, then tap **Try again**. |
| **Marinara Engine stopped three times in a row** | The device runs short of memory. Close other apps, then tap **Try again**. |
| **Nothing answered there.** | Check that Marinara runs on the other device, that it lets other devices in and that the iPhone or iPad is on the same network. |
| **This phone does not let the app reach your network.** | In the device's settings, open **Privacy & Security → Local Network** and turn on Marinara Engine. Then tap **Try again** in the app. |
| **This phone opens http:// only on your own network** | Use an IP address, a name without dots or a name that ends in `.local`. For any other address, use `https://`. |
| **This phone does not trust the Engine's certificate.** | Use a certificate from a trusted authority, or an `http://` address on your home network. |
| **This phone keeps the app off the camera.** | Tap **Open the app's settings** and turn on Camera, or type the address. |
| A reply breaks off when you leave the app | See [Leave the app during a reply](installation/iphone-app.md#leave-the-app-during-a-reply). |
| Google's sign-in page refuses to open when you sign in through a login proxy | Google shows that page only in a browser. Choose another way to sign in, or use Marinara's own login. |
| **Some API keys are needed again** | The data came from another device without the key that unlocks your API keys. Enter each key again in **Connections**. |
| An agent shows "Not downloaded on this device. Get it again to use it." | Download the agent again in **Library → Agents**. Its data is still there. |
| A JSON file is too large to import | In the Marinara it came from, use **Download backup**, then import that ZIP file. |
| `Import failed: ENOSPC: no space left on device` | The import needs more free space than the size of the file. Free some space, then import again. |

<a id="android-problems"></a>

## Termux problems

These are about Marinara in Termux, with or without the Termux APK, `marinara-engine-android.apk`. "The app" means the Termux APK here. For the Android app that needs no Termux, see [Android app problems](#android-app-problems).

<a id="android-app-stuck-on-connecting-or-waiting-for-server"></a>

### Termux APK stuck on Connecting or Waiting for Server

The Termux APK is a small shell around Termux, a Linux terminal app for Android that runs the real Marinara server.

1. Tap **Install / Start Marinara**.
2. If Android asks to install Termux, approve the prompts.
3. If Android asks to run commands in Termux, grant it.
4. Wait for the launcher to start the server, then return to the app.

The app creates its private localhost credential and signs in automatically. You never paste a secret. Do not add `null`, `http://null` or the APK's secret to `CSRF_TRUSTED_ORIGINS`.

Also confirm the app and Termux use the same port. The default is `7860`. If you built the app with another port, set the matching `PORT` in the Termux `.env`.

### Android localhost opens the login page or returns 401/503

APK-managed Termux installs protect localhost with a private per-install secret, and the app signs in automatically. If the login page appears inside the app, install the [latest Termux APK](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk), tap **Install / Start Marinara** again and return when Termux finishes.

An error naming origin `null` means an older APK and server pair. Editing `.env` cannot fix it. Update the APK and Marinara.

To open a browser on the same phone, tap **Open in browser** on the Android launcher, then **Retry connection**. Reopen it this way after a server restart or an expired session. To return to the launcher, use **Settings → Appearance → Layout → Open Android launcher (app or browser)**.

Older APKs sign in at `/android-login` with the value from `cat ~/.marinara-engine/android-secret`. A browser link works once and expires after one minute, so open a new one from the launcher.

- **401:** the pasted secret or challenge was rejected. Reload `/android-login` and paste the current value.
- **503:** the server received a malformed secret. Restart with `./start-termux.sh`. If the launcher says its secret file is invalid or empty, tap **Install / Start Marinara** in the app to provision it again.

The local `mari` command reads the same file automatically. Keep the secret out of screenshots and issue reports.

### Termux: CANNOT LINK EXECUTABLE "node"

Termux prints `CANNOT LINK EXECUTABLE "node"` with `cannot locate symbol` or `library ... not found`. Node.js was upgraded without the rest of Termux. The Termux APK, `marinara-engine-android.apk`, may then stop with **Could not verify that this Marinara Android build can safely read your stored data**. Your data is not the cause, and installing the APK again does not fix it.

1. In Termux, run:

   ```bash
   pkg upgrade -y
   ```

2. Tap **Install / Start Marinara** in the Termux APK. For a manual install, run `cd "$HOME/Marinara-Engine" && ./start-termux.sh`.

If the upgrade asks whether to keep a configuration file, press Enter to keep yours. Current launchers and Termux APKs run this upgrade by themselves.

### Termux: JavaScript heap out of memory while building the client

Vite stops with `Reached heap limit` or `JavaScript heap out of memory`. Update, then rerun `./start-termux.sh`. Client builds use their own 1536 MiB heap, capped at half of the device RAM but never below 1280 MiB. A `NODE_OPTIONS` heap limit you set takes precedence, so remove an old 1024 MiB override. Close other apps before you retry. Phones with under about 3 GB of RAM can still run out of memory. Do not delete your chats or profile to fix a build failure.

### Termux: missing multiplayer guest asset

Startup reports a missing `packages/client/dist/multiplayer/guest.js`. Update Marinara and rerun `./start-termux.sh`, which runs the full client build. You do not need to turn on multiplayer.

### Termux: server stops when you open Marinara, or Sharp cannot load

Sharp is the image library Marinara uses for thumbnails and sprites. On Android it runs through a WebAssembly fallback. Update Marinara and let the launcher reinstall dependencies. If the server stops before you can update, repair the install by hand in Termux:

```bash
cd ~/Marinara-Engine
rm -f node_modules/.modules.yaml
SHARP_IGNORE_GLOBAL_LIBVIPS=1 pnpm --config.trustPolicy=off --config.confirmModulesPurge=false install --frozen-lockfile --prefer-offline
./start-termux.sh
```

Your chats and settings are not touched. If Sharp still cannot load, Marinara keeps running with image processing off. Existing thumbnails still show, new ones use the full-size image, and sprite generation and built-in background removal are unavailable. Do not replace Sharp with another version. Keep the full error output for a report.

### Android update stops with exit status 134

Android ran out of memory during a build step. Run the launcher again:

```bash
./start-termux.sh
```

If it stops again, close other apps, reopen Termux and retry.

### Termux closes or restarts while Marinara runs

The launcher requests a wake lock while the server runs and saves each session under `~/.marinara-engine/logs/`. After an unexpected restart, include the newest `server-*.log` in your report. If it ends without a Marinara or Node error, Android or the phone vendor most likely ended Termux.

In Android settings, allow Termux to run in the background and remove its battery optimization. `termux-wake-lock` and `termux-wake-unlock` come with standard Termux. These settings cannot stop every vendor-specific kill.

### Marinara stops responding until Termux is in the foreground

Chats hang at "Opening chat...", the app reports **Server unreachable**, the **Copy support diagnostics** report shows **Unreachable (request timed out)** for the server fields, and everything recovers the moment you open Termux. Android's cached-app freezer suspended the Termux process. The phone accepts the connection, but the frozen server never answers. A wake lock does not prevent this. The session log shows a gap in timestamps over the frozen time, not an error.

Exempt Termux from battery optimization, allow background activity, lock Termux in the recents screen if your phone supports it, and keep its notification visible. If freezes continue, keep Termux in the foreground or the screen on while you use Marinara.

### Android update runs out of storage while installing dependencies

A large temporary footprint during an update usually comes from pnpm's dependency store after several releases or an interrupted reinstall. The launcher prunes old packages, and in-app updates install only Android packages. If the device is still full, free the space and retry:

```bash
cd Marinara-Engine
git pull --ff-only
pnpm store prune
./start-termux.sh
```

Do not delete the `data` or `storage` folders, because they hold your chats and settings. If it still stops, capture the lines from `Installing dependencies` onward and include the phone's free space and memory in your report.

### In-app update fails when switching between Stable and Staging on Android

Switching channels forces a near-full dependency reinstall, which is slow on Termux storage. The in-app updater allows extra time for each step. If an update still fails, the error names the failed step and shows the end of its output. A real dependency or lockfile error appears there. You can also update by hand from Termux with the command in the error's hint, or free space first:

```bash
cd Marinara-Engine
pnpm store prune
./start-termux.sh
```

## Docker problems

If a server extension says no supported sandbox is available in a container, see [A server extension says no supported sandbox is available](#a-server-extension-says-no-supported-sandbox-is-available).

### Container permission denied on a volume mount

- Named volume after an update: run `docker compose pull && docker compose up -d`. The official image repairs ownership on start.
- Bind mount: make the host folder writable by user and group ID `1000`, or use a named volume.
- SELinux systems such as Fedora or RHEL: add the `:Z` suffix to the volume mount.

### Lite container crashes on a Raspberry Pi 4

If the lite image restarts whenever it sends an AI request on a Raspberry Pi 4 or similar ARM device, check the exit code. Exit 132 or SIGILL (the CPU hit an instruction it cannot run) points to a known upstream problem in the lite image's Node build on some ARM chips. Use the regular image on that device.

## Extension problems

### External extensions is missing from extensions

The section stays hidden until you turn on both settings below.

1. Set `ENABLE_EXTERNAL_EXTENSIONS=true` in the host's `.env`.
2. Wait a moment, then open **Settings → Advanced → Security** and turn on **Allow third-party extension imports**.

If the switch is disabled, the host flag is still false or the app has not seen the change. Confirm you edited the active `.env` described in [Server Configuration](CONFIGURATION.md). On Docker it is normally `/app/data/.env`.

When Marinara runs on your phone or tablet in the [Android app](installation/android-app.md) or the [iPhone and iPad app](installation/iphone-app.md), that switch is not there: a message in its place says why. To use extensions from other people, open **Settings → Advanced → Engine in this app**, tap **Connect to another device** and connect to a Marinara on a computer.

While either setting is off, external extension records do not appear and cannot run. Turning the settings on again does not turn the extensions back on.

### An imported browser extension appears but does not work

Open it in **Library → Extensions → External extensions** and read **Requested access**. Older `marinara.extension` v1 packages with no capabilities declaration show **Full page access**. Approve only the exact hash you inspected and trust.

A package exported again with an empty capabilities list is treated as a safe sandbox extension, and code that needs the page's DOM will not work. Add `full_page_access` to its manifest only if you accept that the code gets the whole page, browser storage, network APIs and your session.

After you disable a full page extension, reload Marinara if a toolbar item, overlay or listener remains. Cleanup is best effort, because page code can cause side effects Marinara does not track.

### A server extension says no supported sandbox is available

Server extensions and Professor Mari's raw shell commands run only with macOS Seatbelt or Linux Bubblewrap. On a native Linux host, install `bwrap` and restart Marinara. The official Docker image includes Bubblewrap, but the default container cannot create its nested namespaces, so Marinara keeps these features off.

If you accept broader container privileges, save this as `docker-compose.override.yml` next to `docker-compose.yml`, then recreate the container:

```yaml
services:
  marinara:
    environment:
      MARINARA_DOCKER_USER: root
    cap_add:
      - SYS_ADMIN
    security_opt:
      - apparmor=unconfined
```

> **Warning:** Running the server as root with `SYS_ADMIN` and no AppArmor profile is a broad privilege escalation. Do not enable it only to hide this message.

Docker's default seccomp profile adapts to added capabilities, so you should not need `seccomp=unconfined` on current Docker.

Windows, Android and other unsupported hosts refuse server extension execution. Browser extensions still run in their sandbox.

## Multiplayer connection or turn problems

| Symptom                             | Fix                                                                                                                                                                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Controls unavailable                | Set `MULTIPLAYER_ENABLED=true` in each player's `.env`, restart Marinara and select **Enable multiplayer**. The Termux APK cannot join as a guest, and Marinara on the phone itself has no multiplayer.                                                             |
| Cannot start hosting                | Check both certificate paths in the host's `.env`. Use a free room port, such as `7861`. See [Prepare the host's HTTPS address](settings/multiplayer.md#prepare-the-hosts-https-address).                                                                                  |
| Invitation fails                    | Check that the guest's Engine can reach the room port and trusts the certificate for that exact hostname. On Tailscale, connect both Engines to the same network and use the full `.ts.net` name. Keep certificate checks on and the regular Marinara port private. |
| Certificate changed                 | Ask for a new code. Compare **Host fingerprint** with the host before entering a password.                                                                                                                                                                          |
| Awaiting approval                   | Ask the host to open **Players** and select **Approve**. You see the transcript only after approval.                                                                                                                                                                |
| Disconnected                        | Keep your own Marinara running while it reconnects. After a restart, join again. To reuse your persona name, ask the host to remove your old seat first.                                                                                                            |
| Game waiting                        | Check **Players**. If someone is offline, the host can choose **Record pass**, **Remove player** or **Pause session**.                                                                                                                                              |
| Game Master unavailable             | Check the host's AI connection and generation limit. If setup failed, select **Start game** again. If you see **Try the round again**, use it to keep everyone's actions.                                                                                           |
| Interrupted round                   | Check the saved narration and game state first. If the GM replied but character changes failed to save, **Try the round again** finishes saving them. **Resume session** saves pending changes and moves on.                                                        |
| Restricted command or missing media | Ask the host to allow guests to [share a scene](settings/multiplayer.md#share-a-scene). Check [What works in a shared room](settings/multiplayer.md#what-works-in-a-shared-room) for commands. Never install a file or extension from a peer.                       |

If your sheet changed while you were editing, copy the changes you want to keep. Choose **Discard edits** to load the latest sheet, then reapply your changes. If **Character** is missing, check that both players have updated Marinara and the host has started the game.

When you report a connection error, include the mode, platform, visible error and whether approval worked. Do not post invitations, room passwords, session tokens, private transcripts or API keys.

## Get more help

### Report a problem in the app

You do not need a GitHub or Discord account for this form, but nobody can answer the report.

1. Open **Settings** and click **Report a problem** at the bottom. On Home, it is also in the bookmarks, next to **FAQ**.
2. Choose the kind of problem and write what happened. Do not include passwords, keys or personal details.
3. Click **Check before sending**. You see everything the report contains. To change something, click **Go back**.
4. Click **Send**.

If it did not work, the form says why and keeps what you wrote. Click **Try again**.

The report goes to Marinara's team on Discord and is deleted after 90 days. As with any website you open, the request also shows your internet address and the address you open Marinara at.

### Ask the community

On GitHub and Discord, people can answer you. Prepare your question first:

1. Open **Settings → Advanced → Troubleshooting** and turn on **Debug mode**. It logs the prompt and response to the server console.
2. Note your operating system, Node.js version and the full error text from the console.
3. Remove API keys, access tokens, admin secrets and private chat content before you share anything.

Then choose where to ask:

- Read the [open issues](https://github.com/Pasta-Devs/Marinara-Engine/issues).
- Join the [Discord](https://discord.com/invite/KdAkTg94ME).
- File a bug report in the same GitHub issues, with the details above.

## Related guides

- [Frequently Asked Questions](FAQ.md)
- [Server Configuration Reference](CONFIGURATION.md)
- [Remote Access](REMOTE_ACCESS.md)
- [Upgrading Marinara Engine](UPGRADING.md)
- [Connecting to an AI Provider](connections/connecting-to-a-provider.md)
- [Sidecar Setup](connections/local-model.md)
- [Game Mode: Getting Started](game/getting-started.md)
- [Settings Overview](settings/settings-overview.md)
- [Multiplayer](settings/multiplayer.md)

<details>
<summary>Maintainers: updating pinned local runtimes</summary>

GitHub-generated source archives are not guaranteed to remain byte-for-byte stable, even when their commit contents do not change. Never “fix” a user mismatch by accepting the bytes seen on their machine or weakening verification. Re-pin runtime inputs only in a reviewed Engine change:

1. Select an immutable upstream revision or release asset and review the upstream changes.
2. Download the artifact into a temporary directory, record its exact byte count, and calculate its SHA-256 digest independently.
3. Update `runtime-integrity-manifest.ts` with the revision, URL, size, and digest. For MLX, regenerate `packages/server/src/assets/mlx-runtime-requirements.lock` from its `.in` file with the pinned uv version on Apple Silicon/Python 3.12, review every dependency change, and update `requirementsLockSha256`.
4. Run `pnpm regression:runtime-integrity`, `pnpm check`, and a real clean runtime installation on the affected platform.
5. Ship the reviewed Engine update before asking users to retry. Do not provide a manual checksum override.

</details>
