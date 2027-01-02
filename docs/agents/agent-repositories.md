# Agent Repositories and External Extensions

Marinara installs its official agents from a catalog it trusts. This guide covers the other sources: agent files from other people, GitHub repositories of agents and Game mode rulesets, and third-party extensions. All of them are turned off until you allow them, because they run prompts or code that nobody has checked.

## How installed agent packages are kept

Install optional first-party agents in the app: **Agents → Agent organizer**. Marinara picks the [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) catalog that matches its major version.

- **Updates:** Marinara asks before it downloads a new version of an installed package. **Not now** keeps the current version, and you can still click **Update** later in Agent organizer. A fresh install has no packages.
- **Where packages live:** `DATA_DIR/capability-packages`. Docker volumes, custom data folders, backups and normal upgrades keep them. This applies to desktop, Docker and Termux. A browser on another device, such as Safari on an iPhone, uses the packages of the Marinara it opens. When the [iPhone and iPad app](../installation/iphone-app.md) runs Marinara itself, it runs only packages that it downloaded from the official catalog on that device.
- **Disk use:** Marinara keeps each package's current and previous version, and deletes older versions and the temporary copies in `DATA_DIR/capability-runtime-snapshots`. Package data is never deleted.
- **Offline:** Installed packages keep working at their version when GitHub is unreachable, an update is declined or verification fails.

Before you install an agent, check the required packs under **Content packs** and the total download size under **Size**. To add an optional pack later, click **Download pack** on the agent's page. If a download stops, try again. Marinara reuses files it already checked. **Remove pack** removes the optional pack for everyone using this Engine and keeps your saves.

## Allow custom agent imports

External agent files, folders and repositories are locked. To allow them, turn on **Allow custom agent imports** in **Settings → Advanced → Danger zone**. This needs no environment variable. The import controls stay grey until you do.

Each import shows the agent's requested capabilities first, and each permission needs your approval. Turning the switch off stops imported agents. Agents made in Marinara and official packages are not affected. For the import steps and what Marinara removes from an imported agent, see [Import and export agents](custom-agents.md#import-and-export-agents).

## Add a custom agent repository

Repositories are off by default because their prompts and tools are unvetted.

1. On the computer that runs Marinara, set `ENABLE_CUSTOM_AGENT_REPOS=true` in `.env`. See [Edit the .env file](../CONFIGURATION.md#edit-the-env-file).
2. Turn on **Allow custom agent imports** in **Settings → Advanced → Danger zone**.
3. Open **Agents → Agent organizer → Custom sources** and enter the address of a public GitHub repository. Only repository-root GitHub URLs are accepted.
4. Check the preview and confirm to add the source.

Sync is manual. Marinara never clones or polls repositories in the background. Applying later changes from a source also needs your confirmation.

### What a repository can hold

A repository can contain agents, Game mode rulesets or both. At the root:

- `agents.json` is an array in the downloadable agent format:

  ```json
  [
    {
      "id": "continuity-helper",
      "name": "Continuity Helper",
      "description": "Checks recent turns for contradictions.",
      "phase": "post_processing",
      "enabledByDefault": false,
      "category": "writer",
      "defaultPromptTemplate": "Check {{messages}} for continuity errors."
    }
  ]
  ```

- `rulesets` holds one ruleset per `.json` file, up to 32 files of 512 KB. Only files directly inside it are read. The preview lists each ruleset's name, version and coverage. A ruleset's Game Master text goes to the model in every game that uses it, so install only from people you trust.

Imported rulesets are named after the repository owner, such as `alice/my-5e`, so they never take an official name. Every version is kept, and a game keeps using the exact version it started with. If the same version arrives with different contents, Marinara keeps the installed one and tells you to ask the author to raise the version number. A file Marinara cannot read is listed with the reason and skipped.

### What a sync changes

On sync, remote prompt, settings and tool values replace the repository-managed values shown in the preview. Your account and artwork choices stay local. If an agent is removed from the repository, your copy stays as a normal local agent and loses only its link to the repository. Removing a source does the same to its agents, and its rulesets stay installed.

## Let an agent read its own last output

Custom agents can turn on **Previous output** under **Context sources** to read their own last successful output, including a private JSON context field. See [Other settings](custom-agents.md#other-settings).

## Allow external extensions

Third-party extension imports need two opt-ins: `ENABLE_EXTERNAL_EXTENSIONS=true` in `.env` (the host operator's permission) and **Allow third-party extension imports** under **Settings → Advanced → Danger zone** (your acceptance). Then the **External extensions** section appears under **Settings → Addons**. For the steps, the file formats and the risks of **Full page access**, see [Allow third-party imports](../extending/personal-extensions.md#allow-third-party-imports).

## Related guides

- [Agents: AI Helpers for Your Chats](agents-overview.md)
- [Creating Custom Agents](custom-agents.md)
- [Personal Extensions](../extending/personal-extensions.md)
- [Server Configuration Reference](../CONFIGURATION.md#privileged-apis-admin_secret)
