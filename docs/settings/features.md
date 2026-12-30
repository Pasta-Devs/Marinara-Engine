# Feature Switches

Some server behaviours are optional. You turn them on in **Settings → Advanced → Features**. Every switch starts off.

A change applies immediately. You do not need to restart the server or reload the page.

<a id="overview"></a>

## Switches at a glance

| Switch                            | Setting key                | Default | Environment variable              |
| --------------------------------- | -------------------------- | ------- | --------------------------------- |
| **Reuse lorebook group picks**    | `stableLorebookGroupPicks` | Off     | `LOREBOOK_STABLE_GROUP_WINNERS`   |
| **Retry provider connection errors** | `providerRetry`            | Off     | `PROVIDER_RETRY_TRANSIENT_ERRORS` |
| **Lorebook and tool stats**       | `usageAndActivationStats`  | Off     | none                              |
| **Keep deleted Conversation messages** | `messageTrash`             | Off     | none                              |
| **Vectors on for new lorebooks**  | `newLorebookVectors`       | Off     | `LOREBOOK_NEW_BOOK_VECTORS`       |
| **Weighted shuffle**              | `weightedShuffle`          | Off     | none                              |

Searching settings for `features` takes you to the section.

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

<a id="recover-deleted-chat-messages"></a>

### Keep deleted Conversation messages

Setting key: `messageTrash`. No environment variable.

Despite its name, this switch covers Conversation and Roleplay chats.

On: deleted chat messages go to the **Trash** tab in chat search. Use **Restore** there within 30 days; after that they are removed for good. Game messages and rollback deletes are still permanent.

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
2. **Saved switch.** The value saved in **Settings → Advanced → Features**.
3. **Default.** Off.

| Variable                          | Controls                     | Values                                                               |
| --------------------------------- | ---------------------------- | -------------------------------------------------------------------- |
| `LOREBOOK_STABLE_GROUP_WINNERS`   | Reuse lorebook group picks   | `true`, `1`, `yes` or `on` turn it on. Any other value turns it off. |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | Retry provider connection errors | `true`, `1`, `yes` or `on` turn it on. Any other value turns it off. |
| `LOREBOOK_NEW_BOOK_VECTORS`       | Vectors on for new lorebooks | `true`, `1`, `yes` or `on` turn it on. Any other value turns it off. |

Environment variables are read on every check, so a `.env` change applies without a restart.

## For developers

<a id="where-the-settings-are-stored"></a>

All switches are saved together in the `features` app setting, a JSON object of booleans. Only values that differ from the default are stored. A missing key, an empty object or an unreadable value all mean the default: every switch off. The server keeps a copy in memory, and any write to the `features` row refreshes it at once. The API is `GET` and `PUT /api/app-settings/features`. `PUT` replaces the whole object and rejects unknown keys and values that are not booleans.

The registry is `packages/shared/src/schemas/feature-settings.schema.ts`: the switch names and their defaults. Add a switch there (in `FEATURE_SWITCH_NAMES`, `FEATURE_SWITCH_DEFAULTS` and `featureSettingsSchema`), give it a label and help text under `settings.features.<key>` in the English locale (or under another name listed in `TEXT_KEYS` in `FeatureSwitchesSettings.tsx`), and list it in `SERVER_SWITCHES` in `packages/client/src/components/panels/settings/FeatureSwitchesSettings.tsx` so it appears in Settings. On the server, check it with `isFeatureEnabled("<key>")` from `packages/server/src/services/features/feature-settings.ts`. In the client, use `useFeatureEnabled("<key>")` from `packages/client/src/hooks/use-feature-settings.ts`.

## Related guides

- [Settings Overview](settings-overview.md)
- [Server Configuration Reference](../CONFIGURATION.md#feature-switches)
- [Message Actions](../chats/messages.md)
