# Upgrading Marinara Engine

Update Marinara Engine to a newer version, check for updates in the app, and go back if something breaks. Your chats and settings are kept when you upgrade.

## Which update method is mine?

| How you installed                | How to update                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| Desktop app                      | Click **Install and restart** when the app asks. See [Desktop app](#desktop-app).              |
| Android app                      | Update it from the place where you got it. See [Android app](#android-app).                    |
| Docker or Podman                 | Pull the new image and restart. See [Docker or Podman](#docker-or-podman).                     |
| Windows installer or `start.bat` | Close Marinara and open it again. See [Windows](#windows).                                     |
| `start.sh` on macOS or Linux     | Run `./start.sh` again. See [macOS and Linux](#macos-and-linux).                               |
| Termux on Android                | Run the launcher or use the Termux APK. See [Android (Termux)](#android-termux).               |
| iPhone or iPad app               | Once it is in the App Store, updates come from there. See [iPhone and iPad](#iphone-and-ipad). |
| iPhone or iPad in Safari         | Update the device that runs Marinara. See [iPhone and iPad](#iphone-and-ipad).                 |

The Windows, `start.sh` and Termux rows are earlier ways to run Marinara, and version 3.0 is the last version for them. To switch to an app, see [Move an existing install into an app](#move-an-existing-install-into-an-app).

## Back up first

Make a backup before any large jump, and always before you might go back to an older version.

1. Open **Settings**.
2. Go to the **Data** tab.
3. Find the **Backup & restore** section.
4. Click **Download backup**.
5. Save the `.zip` file somewhere safe.

On a phone or tablet: **Library → Settings → Data → Backup & restore**, then **Download backup**.

The button shows **Creating backup…** while it works. When it finishes, your browser saves a `.zip` of your data. For restoring, see [Backing Up and Restoring Marinara](data/backup-and-restore.md).

## Upgrade by platform

Pick the section that matches how you installed Marinara. A git copy is a copy installed with the Git tool, which includes the Windows installer and any `git clone`.

### Desktop app

The app looks for a new version when it starts.

1. When the app says that a new version is available, click **Install and restart**.
2. Wait while it downloads the new version, stops Marinara and starts again.

The `.deb` install on Linux cannot replace itself. It offers **Open the download page**. For that, for looking at once and for turning the check off, see [Update the app](installation/desktop-app.md#update-the-app).

### Android app

The app does not look for new versions by itself. Get new versions from the place where you got the app.

- If you installed the app from Google Play, Google Play updates it.
- If you installed the file from GitHub, [download the newest Android app](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk) on your phone. Open the downloaded file and let Android install it over the app you have.

> **Warning:** Do not remove the app first. Android deletes your chats and characters with it.

### Windows

The launcher updates Marinara when you start it.

> **Note:** Version 3.0 is the last version for the Windows installer and `start.bat`. To get later versions, see [Move an existing install into an app](#move-an-existing-install-into-an-app).

1. Close Marinara Engine.
2. Open it again from the desktop or Start Menu shortcut, or run `start.bat`.

The launcher fetches the latest code, reinstalls what changed, rebuilds and starts the new version. If you changed the code yourself, it sets your changes aside and puts them back after the update. If it cannot, it keeps your current version and prints a note. It copies your data before it updates, and it skips an update that would install a version too old to read your data (see [Downgrading to an older version](#downgrading-to-an-older-version)). The copy leaves out your automatic backups (the `marinara-automatic-backup` zip files in the `backups/` folder inside the data folder). Other backups in that folder are still copied.

To skip the update once, run `start.bat --skip-update`. To keep your installed version across launches, set `AUTO_UPDATE_ENABLED=false` in the project `.env`. This turns off only automatic updates. Manual commands and **Settings → Advanced → Updates → Check for updates** still work.

If the launcher says Node.js is too old, install Node.js 24 LTS (Long Term Support, the recommended stable release), then start Marinara again. You can also download the newest installer from the GitHub Releases page and run it.

### macOS and Linux

> **Note:** Version 3.0 is the last version for `start.sh`. To get later versions, see [Move an existing install into an app](#move-an-existing-install-into-an-app).

1. Close Marinara Engine.
2. Run the launcher from your Marinara folder.

```bash
./start.sh
```

The launcher fetches the latest code, reinstalls changed dependencies, rebuilds and starts the new version. Use `./start.sh --skip-update` to skip it once, or `AUTO_UPDATE_ENABLED=false` in `.env` to turn off automatic updates. If Node.js is too old, install Node.js 24 LTS and run the launcher again.

### Docker or Podman

Containers update by pulling a new image, not through the launcher. Make a backup, then run this from the folder that holds your Compose file.

```bash
docker compose pull && docker compose up -d
```

With Podman, use `podman compose` instead. Release images are `ghcr.io/pasta-devs/marinara-engine:X.Y.Z` and `:latest`, plus matching `-lite` tags. A pull does not touch your data in the `marinara-data` volume. See [Container installation](installation/containers.md).

### Android (Termux)

Termux is the Android app that runs a small Linux system for Marinara. Its launcher updates Marinara each time you run it.

> **Note:** Version 3.0 is the last version for Termux and the Termux APK. To get later versions, see [Move an existing install into an app](#move-an-existing-install-into-an-app).

1. Open Termux.
2. Run the launcher.

```bash
cd Marinara-Engine
./start-termux.sh
```

The launcher updates the code, upgrades Node.js if needed, rebuilds and starts the server. If an update breaks something and you want to stay on your current copy, add `--skip-update`. To turn off automatic updates, set `AUTO_UPDATE_ENABLED=false` in the project `.env`.

If you use the Termux APK, [download the latest one](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk), `marinara-engine-android.apk`, and open it so Android updates the app. Then open Marinara Engine and tap **Install / Start Marinara** to update and start the Termux copy. An update never asks you for signing credentials or a secret.

### iPhone and iPad

**With the iPhone and iPad app:** the app runs Marinara on the device itself. It is in testing and will come to the App Store once Apple has approved it. Updates then come from the App Store. See [Update the app](installation/iphone-app.md#update-the-app). If the app opens a Marinara on another device, update Marinara there too.

> **Warning:** Do not remove the app to update it. iOS deletes your chats and characters with it.

**With Safari or an icon on the Home Screen:** Marinara runs on another device. The icon is a PWA, a website saved to the Home Screen that opens like an app.

1. Update the computer, container host or Android device that runs your Marinara server. Use its section above.
2. Reload the Home Screen app or the Safari tab.

If Safari keeps showing an older build, reinstall the PWA. See [Clearing and reinstalling the PWA](installation/ios-pwa.md#clearing-and-reinstalling-the-pwa).

### Manual update (git copy, no launcher)

Use this if you run a git copy with `pnpm start` instead of the launcher. Run these from the Marinara folder.

1. Fetch the latest stable code.

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
```

2. Move to it.

```bash
git merge --ff-only origin/main || git checkout --detach origin/main
```

3. Reinstall dependencies, rebuild and start.

```bash
pnpm install --force --frozen-lockfile
pnpm build
pnpm start
```

For the staging (tester) version, run these two commands in place of steps 1 and 2:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

> **Warning:** Staging builds are pre-release tester builds. Back up your data before you use them.

## Move an existing install into an app

Version 3.0 is the last version for the Windows installer, the `start.bat` and `start.sh` launchers and Termux. Later versions come as the desktop app, the Android app and the iPhone app, and in Docker. Running Marinara headless (without a window), for example on a server or a NAS, stays supported with Docker or Podman. The [manual setup from source](installation/macos-linux.md#manual-setup-without-the-launcher) stays.

The apps copy your data. Your existing install stays as it is, so you can go back to it until you delete it.

### If you stay on version 3.0

An install on version 3.0 keeps working, but it gets no later versions.

- The launcher prints a notice in the terminal at each start. It says where to get the app and links to this section.
- In Marinara, the owner sees the **Marinara Engine is an app now** banner and can dismiss it. **Settings → Advanced → Updates** keeps links to the app and to this section.
- When a newer version no longer has your launcher, the launcher does not update. It starts the version you have. **Check for updates** still shows the newer version, but it says "No further updates for this way of installing" in place of **Apply update**.

### From the Windows installer or a launcher to the desktop app

1. Close Marinara.
2. Install the desktop app. See [Desktop App Installation Guide](installation/desktop-app.md).
3. Start it. When it asks **Do you already use Marinara Engine on this computer?**, click **Bring my data** and choose the folder of your existing install.

For what the app copies and what to check, see [Bring your data from an earlier install](installation/desktop-app.md#bring-your-data-from-an-earlier-install). If your phone opens Marinara on this computer, also follow [Let other devices connect](installation/desktop-app.md#let-other-devices-connect).

### From a launcher to Docker or Podman

Use this if you run Marinara headless, for example on a server. Use it too if there is no desktop app for your computer, for example on Linux with an ARM processor, or if you prefer a container.

1. In your existing install, make a backup. See [Back up first](#back-up-first).
2. Close Marinara.
3. Install the container. See [Container installation](installation/containers.md).
4. Import the backup in the new Marinara. See [Move to a new computer](data/backup-and-restore.md#move-to-a-new-computer).

### From Termux to the Android app

You make a backup in Termux and import it in the Android app. See [Move your data over from Termux](installation/android-app.md#move-your-data-over-from-termux).

### To the iPhone and iPad app

Your chats are on the computer or server that runs Marinara, also if you open it in Safari or from an icon on your Home Screen. You have two choices:

- **Keep them there.** Connect the app to that Marinara. Nothing has to be moved. See [Connect to Marinara on another device](installation/iphone-app.md#connect-to-marinara-on-another-device).
- **Move them to your iPhone or iPad.** The app then needs no other device. You make a backup where Marinara runs and import it in the app. See [Move your data over from another Marinara](installation/iphone-app.md#move-your-data-over-from-another-marinara).

## Update from inside the app

Marinara can check GitHub for a newer version. Some installs can also apply the update from the browser. The desktop app updates itself instead, and the phone apps have no update check, so this section is not for them.

1. Open **Settings**.
2. Go to the **Advanced** tab.
3. Find the **updates** section.

### Pick a release channel

**Release channel** sets which builds you follow.

- **Latest stable:** tagged `vX.Y.Z` releases. This is the normal choice.
- **Staging/UAT:** pre-release tester builds, which may be unfinished. Choosing it shows the warning "Staging builds are pre-release tester builds. Back up your app data before applying them."
- **ui/kolacheee:** kolacheee's alternative UI/UX branch, with the layout these guides describe. It receives daily staging updates and may contain some differences of its own. Back up your app data first: once it upgrades your data, **Latest stable** may not be able to read it until the next release. Git installs (Windows, macOS, Linux and Termux) can switch to it here.
- Other pre-release branches show up here too when the Marinara team lists them, each with its own warning. The list is `release-channels.json` in the repository. Container installs show only Latest stable and Staging/UAT, because only those two have images.

The desktop app has its own **Release channel** picker. See [Switch to a pre-release channel](installation/desktop-app.md#switch-to-a-pre-release-channel). For every kind of install, including the phone apps and Git commands, see [Release channels](installation/release-channels.md).

When you pick a different channel in a browser on the server's own computer, the update button reads **Switch to** followed by the channel name. It works even when ordinary in-app updates are off, and shows **Switching…** while it runs. Remote devices cannot do this unless they meet the **Apply update** conditions below.

### Check for updates

Click **Check for updates**. The button shows **Checking…** while it works. Below it you see your **Release** version, your **Build** commit code and, when known, your **Branch**.

- If you are current, a green row says "You're up to date on" with your release channel and version.
- If a newer release exists, a card shows "vX.Y.Z available" with a **Release notes** link.
- If a git copy is behind, the card shows "N commits behind". A commit is one saved change in the code, so the count can include unreleased work.

The release check is cached for about 15 minutes and the commit count for about 5 minutes, so a second click right away may show the same numbers.

If the check fails, you see "Could not check for updates. Try again later." This usually means a network or GitHub problem.

### Apply update

**Apply update** updates a git copy from the browser. It appears only when all of these are true:

- The install is a git copy. Containers and other installs cannot apply this way.
- The branch is `main`, `master`, `staging` or a branch of a listed release channel, or a detached checkout. A copy on any other branch counts as a development checkout and Marinara refuses.
- The server owner set `UPDATES_APPLY_ENABLED=true` in the server `.env` file.
- `UPDATES_APPLY_DISABLED` is not set. It blocks every apply, including the channel switch, and developer launchers set it.

You do not need the admin secret to apply from the computer that runs the server. Open Marinara at `http://127.0.0.1:7860` or `http://localhost:7860`.

Two settings change this:

- An address served by a reverse proxy or tunnel counts as another device. `REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false` makes those visitors count as local, including for the local admin-secret bypass. Keep it on for a public proxy or tunnel.
- `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true` makes even local requests need the secret.

Applying from another device is off by default. It needs all three of these:

- `UPDATES_ALLOW_REMOTE_APPLY=true` in the server `.env`.
- `ADMIN_SECRET` set in the server `.env`. This is a second password for risky actions.
- The same secret saved on your device in **Settings → Advanced → Security**.

Click **Apply update**. The button shows **Updating…** while the server fetches the code, reinstalls, rebuilds and shuts down. Then you see "Update applied successfully. Please relaunch the app to use the new version." Start Marinara again to finish.

If it did not work: when **Apply update** is missing, Marinara shows why.

- Container installs show the image tag and the command `docker compose pull && docker compose up -d` to run on the host.
- Git copies with apply turned off show a manual command you can copy.
- Installs whose launcher the new version no longer has show "No further updates for this way of installing". See [Move an existing install into an app](#move-an-existing-install-into-an-app).
- Other installs show a **Download** link to the GitHub release.

## Refresh the app in your browser

**Refresh app** is in the same **updates** section. It does not update the server. It removes the service worker (a small script your browser uses to show notifications) and anything an older version of Marinara stored for the app, then loads the current version of the page. Your chats and settings stay.

Use it when the app looks old or blank after the server already updated. The button shows **Refreshing…** while it works.

## Your data and optional downloads

Upgrading replaces the app code, not your data folder or the `marinara-data` volume. Your chats, characters, personas, lorebooks, presets, connections and settings stay in place. To see where the data lives, read [Backing Up and Restoring Marinara](data/backup-and-restore.md).

- **Age and terms of use.** An install that has not asked yet asks once after the update whether you are 18 or older, and shows the terms of use. See [Confirm your age and accept the terms](home/welcome.md#confirm-your-age-and-accept-the-terms). Until you answer, only the app's page waits. The server keeps running, with its automatic updates and the connections of multiplayer guests.
- **Optional packages.** When you upgrade from a version that bundled first-party agents, maps, calls or Conversation games, the first start downloads their matching optional packages. Your selections, settings and history stay. Keep the server online for that first start. If the download source cannot be reached, Marinara tries again on the next start and does not delete anything.
- **Guide language.** If you use a downloaded documentation language (**Settings → General → Language → Documentation language**), the first start after an update refreshes it. If it cannot be reached, Marinara keeps your installed pack, shows missing guides in English and tries again on the next start.
- **Music & sound effects accounts.** When you upgrade from a version without this account type, each audio account with generation turned on gains a separate music & sound effects account. Older standalone ElevenLabs Game settings can create their own, so you may see more than one. Speech accounts and voice assignments stay unchanged, and saved Game account IDs do not change. Generation works only when the matching migrated account is available and has the music or sound-effect option on. Otherwise pick another suitable account. Removing a migrated account does not recreate it on restart. Endpoints restored from a profile stay unavailable until you review and save them locally.
- **Connected chats.** Links made before the **Out of character** / **Part of the story** choice keep working. They count as part of the story if **Time together** or **Allow character DMs** was on, and as out of character if not. See [Connected chats](chats/connected-chats.md).
- **Interface language.** UI language packs are a separate, manual download. On the first upgrade from bundled translations, the interface returns to English. Choose your language again in **Settings → General → Language**. Later updates keep downloaded packs. Use **Refresh language pack** for new translations. Missing translations show English.

<a id="updating-from-250"></a>

## Shared servers after an update

The update steps are the same for a server that other devices or people use. After updating from 2.5.0 or older, check these points:

- **A reverse proxy or tunnel on the same computer.** Visitors that nginx, Caddy, Cloudflare Tunnel, Tailscale Serve or ngrok forward to Marinara count as remote. Without a login they see the setup page, and backups and other protected actions need the admin secret. See [Reverse proxies and tunnels on the same computer](REMOTE_ACCESS.md#reverse-proxies-and-tunnels-on-the-same-computer).
- **Tailscale login bypass.** Direct connections to this computer's Tailscale address still skip the login. Other connections from `100.64.0.0/10` no longer skip it, and Tailscale Serve and Funnel visitors need a login. See [Tailscale and Docker bypass](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Docker with a password or an allowlist.** With a login set (an app login or Basic Auth), the browser on the host computer is asked for it too. The same happens with `TRUSTED_AUTH_PROXY`, unless the proxy is the one that connects. With only `IP_ALLOWLIST` set, the host browser is refused unless you list the container's gateway, so use a login. See [Tailscale and Docker bypass](REMOTE_ACCESS.md#tailscale-and-docker-bypass).
- **Chats and profiles moved to another install.** A chat log, chat setup or full profile no longer carries its **Discord mirror**, **DeepLX URL**, **DeepL API key** or **Intiface URL** to a different install. Enter them again there. Your own chat setups, and a full profile restored on the same install, keep them.
- **Locked out after updating?** See [Locked out after updating](REMOTE_ACCESS.md#locked-out-after-updating).

## Downgrading to an older version

An older build cannot open data saved in a newer storage format. The storage format is a number for the way Marinara lays out your data on disk. It is separate from the version number and changes only when that layout changes. Version 2.5.4 uses storage format 13, and 2.5.3 cannot open it.

The launcher skips an auto-update that would install an incompatible version, and the in-app updater refuses to apply one. To go back to an older build:

1. Stop Marinara.
2. Restore a full backup made before you upgraded. See [Backing Up and Restoring Marinara](data/backup-and-restore.md).
3. Start the older build.

Do not change the format number by hand. When your data reached format 12, Marinara kept the old persona files, including any earlier `.pre-v11` copies, in `storage/tables/personas.pre-v12/`.

If your data is older than storage format 8, a one-command conversion can put chat files back in the old layout. See [Chats show no messages after switching to an older version](TROUBLESHOOTING.md#chats-show-no-messages-after-switching-to-an-older-version).

### Going back to 2.5.0

Version 2.5.0 cannot open data upgraded to storage format 8 or newer. Use a backup made before the upgrade.

With older data that 2.5.0 can open, it does not know what newer features added: some connection settings, the details used to regenerate chat images, and parts of game checkpoints, ruleset clocks and scene videos. When 2.5.0 saves a chat or a connection, for example when you send a message, play a game turn, make an image or change a connection, it drops that newer data from the whole chat or connection. Updating again does not bring it back.

To return to exactly where you were, make a backup before you update. See [Back up first](#back-up-first).

## If an upgrade fails

Most failures come from an old Node.js, a partial download or a stale browser cache.

- If the launcher says Node.js is too old, install Node.js 24 LTS and start again.
- If the app looks broken after the server updated, click **Refresh app**.
- If a git copy cannot update cleanly, use the [manual update](#manual-update-git-copy-no-launcher) commands.

For error messages and fixes, see [Troubleshooting Marinara Engine](TROUBLESHOOTING.md).

## Related guides

- [Backing Up and Restoring Marinara](data/backup-and-restore.md)
- [Troubleshooting Marinara Engine](TROUBLESHOOTING.md)
- [Desktop App Installation Guide](installation/desktop-app.md)
- [Android App Installation Guide](installation/android-app.md)
- [iPhone and iPad App Installation Guide](installation/iphone-app.md)
- [Windows Installation Guide](installation/windows.md)
- [macOS / Linux Installation Guide](installation/macos-linux.md)
- [Run via Container (Docker / Podman)](installation/containers.md)
- [Android (Termux) Installation Guide](installation/android-termux.md)
- [iOS / iPadOS PWA Guide](installation/ios-pwa.md)
