# Feature Switches

Some server behaviours are optional. Every switch starts off except **Recover deleted chat messages**, which starts on so a deleted message can be brought back with **Undo**. They sit in different places in **Settings**:

- **Stable lorebook picks**, **Lorebook and tool stats** and **Vectors on for new lorebooks**: **Settings → Advanced → Lorebooks**.
- **Retry failed provider calls** and **Weighted shuffle**: **Settings → Advanced → Timeouts & retries**.
- **Recover deleted chat messages**: **Settings → Data → Recently deleted**.

Or search Settings for the switch's name: each switch has its own result.

A change applies immediately. You do not need to restart the server or reload the page.

<a id="overview"></a>

## Switches at a glance

This is the one list of switches. Other guides link here.

| Switch                            | Default | Where in Settings                            | Environment variable              | Restart needed |
| --------------------------------- | ------- | -------------------------------------------- | --------------------------------- | -------------- |
| **Stable lorebook picks**         | Off     | **Settings → Advanced → Lorebooks**          | `LOREBOOK_STABLE_GROUP_WINNERS`   | No             |
| **Retry failed provider calls**   | Off     | **Settings → Advanced → Timeouts & retries** | `PROVIDER_RETRY_TRANSIENT_ERRORS` | No             |
| **Lorebook and tool stats**       | Off     | **Settings → Advanced → Lorebooks**          | none                              | No             |
| **Recover deleted chat messages** | On      | **Settings → Data → Recently deleted**       | none                              | No             |
| **Vectors on for new lorebooks**  | Off     | **Settings → Advanced → Lorebooks**          | `LOREBOOK_NEW_BOOK_VECTORS`       | No             |
| **Weighted shuffle**              | Off     | **Settings → Advanced → Timeouts & retries** | none                              | No             |

"Restart needed" covers both the switch and its variable: a change in Settings applies at once, and a change to the variable in `.env` applies as soon as Marinara reads the file (see [Restart or hot reload](../CONFIGURATION.md#restart-or-hot-reload)). The setting keys are listed under [Switches](#switches).

## Server switches in .env

These are not feature switches, but they turn on code from other people or a server feature, so they are often asked about with them. Each is off by default and is set only in `.env`.

| Variable                     | What it unlocks                                                                                                                                                                     | Restart needed |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `CUSTOM_TOOL_SCRIPT_ENABLED` | The **Script** type in the Custom tools editor. See [Custom Tools](../extending/custom-tools.md#script).                                                                            | No             |
| `ENABLE_EXTERNAL_EXTENSIONS` | The **Allow third-party extension imports** switch in **Settings → Advanced → Security**. See [Personal Extensions](../extending/personal-extensions.md#allow-third-party-imports). | No             |
| `ENABLE_CUSTOM_AGENT_REPOS`  | GitHub agent repositories under **Library → Agents → Custom sources**, with **Allow custom agent imports** on.                                                                      | No             |
| `MULTIPLAYER_ENABLED`        | Multiplayer rooms. See [Optional multiplayer](../CONFIGURATION.md#optional-multiplayer).                                                                                            | Yes            |

"No" means Marinara picks up the `.env` change by itself. Reload the page afterwards so the app sees it. If the `.env` watcher is off (`MARINARA_ENV_WATCH=0`), restart instead.

## Switches

<a id="stable-lorebook-picks"></a>

### Reuse lorebook group picks

Setting key: `stableLorebookGroupPicks`. Environment variable: `LOREBOOK_STABLE_GROUP_WINNERS`.

On: a lorebook inclusion group keeps the same winner in a chat while its matching candidates stay the same. Other chats and other candidate sets can still pick differently.

Off: the winner is re-rolled on every generation.

<a id="retry-failed-provider-calls"></a>

### Retry provider connection errors

Setting key: `providerRetry`. Environment variable: `PROVIDER_RETRY_TRANSIENT_ERRORS`.

On: a refused or unreachable connection, or a gateway 502 or 503, is retried up to twice after a short random delay, and only before any text reached you. A 504 or a dropped connection is never retried. If the connection has a fallback, Marinara does not retry and uses the fallback immediately.

Off: only rate limits are retried.

### Lorebook and tool stats

Setting key: `usageAndActivationStats`. No environment variable.

On: after a reply is successfully saved, Marinara records which lorebook entries were activated, so you can sort and filter entries by use in the lorebook editor. Text added with **Continue** does not add activation records.

Marinara also counts how often each custom tool is called and how often a call fails. The tool editor shows the counts and the last five errors. See [See how a tool does in your chats](../extending/custom-tools.md#see-how-a-tool-does-in-your-chats).

Off: nothing is recorded, and the lorebook editor and the tool editor hide their stats.

<a id="keep-deleted-conversation-messages"></a>

### Recover deleted chat messages

Setting key: `messageTrash`. No environment variable.

On (the default): deleted chat messages go to the **Trash** tab in chat search, and the **Moved to trash** notice offers **Undo**. Use **Restore** in the Trash tab within 30 days; after that they are removed for good. Game messages and rollback deletes are still permanent.

Off: deleted messages are removed right away.

### Vectors on for new lorebooks

Setting key: `newLorebookVectors`. Environment variable: `LOREBOOK_NEW_BOOK_VECTORS`.

On: a new lorebook starts with **Vectors** on, so its entries can be vectorized and found by meaning immediately.

Off: a new lorebook starts with **Vectors** off. Keywords still work, and you can turn on **Vectors** in the lorebook later.

This switch only sets the starting value for lorebooks created without their own **Vectors** value: **Create lorebook** (which shows the switch, so you can change it for that book), imports whose file has no setting of its own, and books made by Game mode or the Lorebook Keeper. Existing lorebooks keep their own setting. Lorebooks Professor Mari creates already start with **Vectors** on.

### Weighted shuffle

Setting key: `weightedShuffle`. No environment variable.

On: each model in the Shuffle pool has a weight, and a model with a higher weight is picked more often. The weight boxes show next to the models in the Shuffle list of a chat's model picker. See [Pick some models more often](../connections/organizing-connections.md#pick-some-models-more-often).

Off: every model in the pool has the same chance. Saved weights are kept.

## Precedence

1. **Environment variable.** When the switch's variable is set, it overrides the saved switch, whether it turns the feature on or off, and Settings shows the switch locked with the variable's name. A blank variable counts as unset.
2. **Saved switch.** The value saved in Settings, in the place the [Overview](#overview) table lists.
3. **Default.** Off, except **Recover deleted chat messages**, which is on.

| Variable                          | Controls                     | Values                                                               |
| --------------------------------- | ---------------------------- | -------------------------------------------------------------------- |
| `LOREBOOK_STABLE_GROUP_WINNERS`   | Reuse lorebook group picks   | `true`, `1`, `yes` or `on` turn it on. Any other value turns it off. |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | Retry provider connection errors | `true`, `1`, `yes` or `on` turn it on. Any other value turns it off. |
| `LOREBOOK_NEW_BOOK_VECTORS`       | Vectors on for new lorebooks | `true`, `1`, `yes` or `on` turn it on. Any other value turns it off. |

Environment variables are read on every check, so a `.env` change applies without a restart.

## For developers

<a id="where-the-settings-are-stored"></a>

All switches are saved together in the `features` app setting, a JSON object of booleans. Only values that differ from the default are stored. A missing key, an empty object or an unreadable value all mean the default: every switch off except **Recover deleted chat messages**. The server keeps a copy in memory, and any write to the `features` row refreshes it at once. The API is `GET` and `PUT /api/app-settings/features`. `PUT` replaces the whole object and rejects unknown keys and values that are not booleans.

The registry is `packages/shared/src/schemas/feature-settings.schema.ts`: the switch names and their defaults. Add a switch there (in `FEATURE_SWITCH_NAMES`, `FEATURE_SWITCH_DEFAULTS` and `featureSettingsSchema`), give it a label and help text under `settings.features.<key>` in the English locale (or under another name listed in `TEXT_KEYS` in `FeatureSwitchesSettings.tsx`), and list it in `SERVER_SWITCHES` in `packages/client/src/components/panels/settings/FeatureSwitchesSettings.tsx` so it appears in Settings. On the server, check it with `isFeatureEnabled("<key>")` from `packages/server/src/services/features/feature-settings.ts`. In the client, use `useFeatureEnabled("<key>")` from `packages/client/src/hooks/use-feature-settings.ts`.

## Related guides

- [Settings Overview](settings-overview.md)
- [Server Configuration Reference](../CONFIGURATION.md#feature-switches)
- [Message Actions](../chats/messages.md)
