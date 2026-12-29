# Personal Extensions

A personal extension is a small piece of code that adds a button, panel or helper to Marinara. Professor Mari can write one for you, and you decide whether it ever runs. This guide covers reviewing, enabling, exporting and recovering extensions. To write your own, see [Writing Personal Extensions](writing-personal-extensions.md).

## Which kind is which

| Name | What it is |
| --- | --- |
| Personal extension | An extension Professor Mari wrote for you. It appears as a draft under **Library → Extensions**. |
| External extension | An extension from someone else, or one you wrote. It needs the extra steps in [Allow third-party imports](#allow-third-party-imports). |
| Browser extension | Runs inside your browser in a sandbox. Safe by default. |
| Server extension | Runs on the computer that runs Marinara, in an operating-system sandbox. Needs a supported platform. |
| Full page access | A permission that removes the sandbox. Only for code you fully trust. |

## Install an extension someone shared

Before you start, do the two steps in [Allow third-party imports](#allow-third-party-imports). Until both are done, **Import** on the Extensions page explains them instead of opening a file picker.

1. Open **Library → Extensions**. Click **Import** for a `.zip`, `.json`, `.css` or `.js` file, or **Import folder** for a folder. In the classic layout these are **Import extension file** and **Import extension folder** under **External extensions**.
2. Open the new draft. It is disabled and shows its code and a hash, a short fingerprint of that exact code (Marinara uses SHA-256).
3. Read the code and the **Requested access** list.
4. Choose **Review and run** only if you accept that exact version. The extension then shows as enabled.

If it did not work: if **Import** opens **Third-party imports are off** instead of a file picker, one of the two steps is not done. Its **Open Security settings** button takes you to the second step. After you change `.env`, reload the page. See [Feature Switches](../settings/features.md#server-switches-in-env) for when a restart is needed.

## Review an extension from Professor Mari

Before you start, ask [Professor Mari](../home/professor-mari.md) to create an extension. She can save the code, but she cannot approve or enable it. This section has no New Draft button and no import control.

1. Open **Library → extensions**. With no extensions it reads: "Ask Professor Mari to write one for you. Nothing runs until you turn it on and approve its exact code."
2. Open the draft and read the code. Check the hash and the **Access** list (**Requested access** in the classic layout).
3. Turn on **On** at the top of the extension only if you accept that exact version. You approve it in the review that opens. In the classic layout the button is **Review and run**.

Every draft starts disabled. Any code edit, permission change or restored revision disables the extension and needs a fresh approval.

> **Warning:** A sandbox limits what code can do, but it does not make code trustworthy. A harmful extension can still waste processor time until a watchdog (a timer that stops runaway code) ends it, fill its own storage up to the limit, or mislead you through logs. Full page extensions run without the sandbox on purpose. Read the code before you enable it, and inspect every line of third-party code.

If it did not work: Professor Mari's edits and any restored revision return the draft to disabled. Review it again and check that the hash in the dialog is the one you read.

## What an extension can do

A browser extension runs in a sandbox (a walled-off area) inside your browser. It cannot reach Marinara's page, cookies, browser storage or the network. It can:

- keep private storage and write logs
- add buttons, menu items and panels that Marinara draws in your theme
- read the IDs of the open chat
- read selected fields of the active characters or persona, only when you approve those permissions

The full list is in [Writing Personal Extensions](writing-personal-extensions.md#what-a-browser-extension-can-do).

A server extension runs in a separate Node process (a program on the server computer) inside an operating-system sandbox. It cannot reach Marinara files, your files, server secrets, the network, child processes, workers or native addons.

### Platform support

Browser extensions are sandboxed by the browser, so they work everywhere. Server extensions need a supported operating-system sandbox. Where none exists they stay disabled, and Marinara never runs them without one.

| Platform | Server extensions |
| --- | --- |
| macOS | Sandboxed with Seatbelt, the macOS sandbox |
| Linux with Bubblewrap | Sandboxed with Bubblewrap, a Linux sandbox tool |
| Linux without `bwrap` | Disabled: install `bwrap` |
| Docker (default) | Disabled: container privileges |
| Windows | Disabled: use a browser extension |
| Android | Disabled: use a browser extension |

Browser extensions are sandboxed on every platform. Full page external extensions are not sandboxed anywhere and always need your explicit trust.

The official Docker image contains Bubblewrap, but its default container cannot create the nested namespaces and mounts Bubblewrap needs. Marinara tests the sandbox at runtime and leaves server extensions disabled when the container denies it. See [Troubleshooting](../TROUBLESHOOTING.md#a-server-extension-says-no-supported-sandbox-is-available) for the Docker permission override and its security tradeoff.

On Windows and Android there is no supported process sandbox, so server extensions are unavailable. Use a browser extension, or run the Marinara server on macOS or Linux with `bwrap`.

## Allow third-party imports

Third-party imports are locked and hidden by default, because they run code written by other people. Two steps unlock them. The first is the host operator's permission, the second is your acceptance:

1. On the computer that runs Marinara, set `ENABLE_EXTERNAL_EXTENSIONS=true` in the `.env` file. Marinara picks the change up by itself; reload the page. See [Feature Switches](../settings/features.md#server-switches-in-env).
2. Open **Settings → Advanced → Security**, read the warning and turn on **Allow third-party extension imports**.

> **Note:** These steps do not work when Marinara runs on your phone or tablet in the [Android app](../installation/android-app.md) or the [iPhone and iPad app](../installation/iphone-app.md). The switch is not there. To use extensions from other people, connect the app to a Marinara on a computer: go to **Settings → Advanced → Engine in this app** and tap **Connect to another device**. Browser extensions that Professor Mari writes for you on the phone do run.

**Import** and **Import folder** on **Library → extensions** then open a file or folder picker. Supported formats:

- `.personal-extension.zip` and compatible `.zip` packages
- `.json` manifests
- `.css`
- `.js`, `.mjs` and `.cjs`
- `.server.js`, `.server.mjs` and `.server.cjs`

An imported extension is never already approved and cannot enable itself. Most browser extensions should stay in the safe sandbox. A package marked **Full page access** is different:

- Its code runs in Marinara's page, with no sandbox.
- It can read chats and cards, use browser storage, make network requests and call Marinara's own APIs.
- It needs both steps done and a separate warning acknowledgement.
- Enable it only after you have inspected and trust that exact version.
- Professor Mari's drafts cannot request it.

The details for authors are in [Legacy and full page extensions](writing-personal-extensions.md#legacy-and-full-page-extensions).

Legacy, profile-imported, manually stored and unknown-source records are also treated as external. They stay hidden, cannot be approved, and do not run until both steps are done.

Turning either step off disables all imported extensions. Turning it back on does not run them again. Reload the page if a full page extension left changes behind.

If it did not work: if **Import** still opens **Third-party imports are off**, check that both steps are done and that you are on the server computer or have saved the admin secret under **Settings → Advanced → Security**.

## Export, revisions and recovery

Choose **Export** on an extension to download a portable package. Approval is never exported. Exported and restored packages stay disabled. Restoring a revision, importing a profile or restoring a backup also returns the extension to a disabled draft until you review it again.

Each extension's page lists its saved versions under **Revisions**, each with **Restore**. In the classic layout, **Settings → Addons → Extension revision history** sets how many previous code versions are kept for every Personal and external extension; the new layout has no control for this limit, and the one set there (10 by default) still applies. The default is **10**. Choose **0** to **10**, where **0** turns history off. Reducing the limit asks for confirmation before it permanently removes older revisions. Current code, approvals, enabled state and saved extension data are kept. Edits made through Professor Mari follow the same limit.

If an extension misbehaves, turn off its **On** switch (**Disable** in the classic layout). If the interface is unavailable, stop Marinara and set the `enabled` value of the matching `installed_extensions` record to `"false"`. Never set `approvedHash` by hand.

## Related guides

- [Writing Personal Extensions](writing-personal-extensions.md)
- [Professor Mari](../home/professor-mari.md)
- [Server Configuration](../CONFIGURATION.md)
- [Backup and Restore](../data/backup-and-restore.md)
- [Remote Access](../REMOTE_ACCESS.md)
