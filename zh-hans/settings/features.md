# 功能开关

部分服务器行为是可选的，可在 **Settings → Advanced → Features**(设置 → 高级 → 功能) 中开启。所有开关初始都关闭。

更改立即生效，无需重启服务器或刷新页面。

<a id="overview"></a>

## 开关一览

| 开关 | 设置键 | 默认值 | 环境变量 |
| --------------------------------- | -------------------------- | ------- | --------------------------------- |
| **Reuse lorebook group picks**(稳定的世界书抽选) | `stableLorebookGroupPicks` | 关闭 | `LOREBOOK_STABLE_GROUP_WINNERS` |
| **Retry provider connection errors**(重试失败的服务商调用) | `providerRetry` | 关闭 | `PROVIDER_RETRY_TRANSIENT_ERRORS` |
| **Lorebook and tool stats**(世界书与工具统计) | `usageAndActivationStats` | 关闭 | 无 |
| **Keep deleted Conversation messages**(恢复已删除的聊天消息) | `messageTrash` | 关闭 | 无 |
| **Vectors on for new lorebooks**(新世界书默认开启向量) | `newLorebookVectors` | 关闭 | `LOREBOOK_NEW_BOOK_VECTORS` |
| **Weighted shuffle**(加权随机轮换) | `weightedShuffle` | 关闭 | 无 |

在设置中搜索 `features` 可找到此部分。

## 开关

<a id="stable-lorebook-picks"></a>

### 复用世界书组的抽选结果

设置键：`stableLorebookGroupPicks`。环境变量：`LOREBOOK_STABLE_GROUP_WINNERS`。

开启：只要匹配候选不变，世界书包含组在该聊天中就保留同一个胜出条目。其他聊天和候选集合仍可选择不同条目。

关闭：每次生成都重新抽选胜出条目。

<a id="retry-failed-provider-calls"></a>

### 重试服务商连接错误

设置键：`providerRetry`。环境变量：`PROVIDER_RETRY_TRANSIENT_ERRORS`。

开启：连接被拒绝或不可达、网关 502/503 时，经过短暂的随机延迟后最多重试两次，且只在任何文本到达前进行。504 或已中断连接绝不重试。如果连接有 fallback，Marinara 就不会重试，而是立即使用 fallback。

关闭：只重试限流错误。

### 世界书与工具统计

设置键：`usageAndActivationStats`。没有环境变量。

开启：每条回复成功保存后，Marinara 会记录哪些世界书条目被激活了，这样你就能在世界书编辑器里按使用情况排序和筛选条目。通过 **Continue**(继续) 添加的文字不会增加激活记录。

Marinara 还会统计每个自定义工具被调用的次数，以及调用失败的次数。工具编辑器会显示这些次数和最近五次错误。见[查看工具在聊天中的表现](../extending/custom-tools.md#see-how-a-tool-does-in-your-chats)。

关闭：不记录任何内容，世界书编辑器和工具编辑器也会隐藏各自的统计。

<a id="recover-deleted-chat-messages"></a>

### 保留已删除的 Conversation 消息

设置键：`messageTrash`。没有环境变量。

虽然名称只提到 Conversation(对话模式)，这个开关同时适用于 Conversation 和 Roleplay(角色扮演) 聊天。

开启：删除的聊天消息会进入聊天搜索里的 **Trash**(回收站) 选项卡。30 天内可以在那里用 **Restore**(恢复) 找回；超过 30 天就会被永久删除。Game 消息和回滚造成的删除仍然是永久的。

关闭：删除的消息会立即移除。

### 新世界书默认开启向量

设置键：`newLorebookVectors`。环境变量：`LOREBOOK_NEW_BOOK_VECTORS`。

开启：新世界书默认开启 **Vectors**(向量)，让条目可以立即向量化并按含义查找。

关闭：新世界书默认关闭 **Vectors**。关键词仍然有效，以后也可以在世界书里开启 **Vectors**。

这个开关只决定创建时没有自带 **Vectors** 值的世界书的初始值：通过 **Create lorebook**(创建世界书) 创建的世界书（这里会显示开关，可以为这本书单独修改）、导入文件没有自带设置的世界书，以及 Game mode 或 Lorebook Keeper 创建的世界书。已有世界书保留各自的设置。Professor Mari 创建的世界书本来就默认开启 **Vectors**。

### 加权随机轮换

设置键：`weightedShuffle`。没有环境变量。

开启：Shuffle 池里的每个模型都有一个权重，权重越高的模型越常被选中。权重输入框显示在聊天模型选择器的 Shuffle 列表里，就在各个模型旁边。见[让部分模型更常被选中](../connections/organizing-connections.md#pick-some-models-more-often)。

关闭：池里每个模型的机会都相同。已保存的权重会保留。

## 优先级

1. **环境变量。**只要设置了开关对应变量，无论开启还是关闭都优先于已保存开关。Settings 显示锁定状态及变量名。空值视为未设置。
2. **已保存开关。** **Settings → Advanced → Features** 中保存的值。
3. **默认值。**关闭。

| 变量 | 控制项 | 值 |
| --------------------------------- | ---------------------------- | -------------------------------------------------------------------- |
| `LOREBOOK_STABLE_GROUP_WINNERS` | 复用世界书组的抽选结果 | `true`、`1`、`yes` 或 `on` 开启，其他值关闭。 |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | 重试服务商连接错误 | `true`、`1`、`yes` 或 `on` 开启，其他值关闭。 |
| `LOREBOOK_NEW_BOOK_VECTORS` | 新世界书默认开启向量 | `true`、`1`、`yes` 或 `on` 开启，其他值关闭。 |

每次检查都会读取环境变量，因此 `.env` 更改无需重启即可生效。

## 开发者说明

<a id="where-the-settings-are-stored"></a>

所有开关一起保存在应用设置 `features` 中，内容是布尔值组成的 JSON 对象。只保存不同于默认值的项。缺失键、空对象或无法读取的值都表示默认状态：全部关闭。服务器在内存中保留副本，任何写入 `features` 行的操作都会立即刷新副本。API 是 `GET` 和 `PUT /api/app-settings/features`。`PUT` 替换整个对象，拒绝未知键和非布尔值。

注册表是 `packages/shared/src/schemas/feature-settings.schema.ts`，包含开关名称及默认值。将新开关加入 `FEATURE_SWITCH_NAMES`、`FEATURE_SWITCH_DEFAULTS` 和 `featureSettingsSchema`，在英文语言目录的 `settings.features.<key>` 下（或者用 `FeatureSwitchesSettings.tsx` 的 `TEXT_KEYS` 中列出的其他名称）提供标签和帮助文本，并加入 `packages/client/src/components/panels/settings/FeatureSwitchesSettings.tsx` 的 `SERVER_SWITCHES`，使其显示在 Settings。服务器使用 `packages/server/src/services/features/feature-settings.ts` 中的 `isFeatureEnabled("<key>")` 检查；客户端使用 `packages/client/src/hooks/use-feature-settings.ts` 中的 `useFeatureEnabled("<key>")`。

## 相关指南

- [设置总览](settings-overview.md)
- [服务器配置参考](../CONFIGURATION.md#feature-switches)
- [消息操作](../chats/messages.md)
