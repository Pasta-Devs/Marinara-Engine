# 记忆功能与聊天摘要

每个 AI 模型一次能读的文字量都有上限，这个上限叫上下文窗口。聊天一长，最早的消息就会掉出窗口，AI 也就忘了它们。Marinara Engine(下文简称 Marinara) 有好几种办法把这段历史找回来。本指南介绍如何开启每一种功能，以及它不起作用时怎么处理。

## 我该用哪种记忆功能？

先从 **Memory recall**(记忆功能) 开始。它不需要额外设置，因为 Marinara 可以使用你电脑上的内置嵌入模型。聊天变得很长时，再加上摘要。

| 功能 | 作用 | 适用模式 |
| --- | --- | --- |
| **Memory recall** | 从提示词里已放不下的较早消息中，搜索与你刚说的话相关的部分，并加回提示词。 | 所有模式 |
| **Chat summary**(聊天摘要) | 用简短的回顾取代旧消息。 | Roleplay(角色扮演) |
| **Automatic summarization**(自动摘要) | 每天做一份摘要，再按周汇总。始终开启。 | Conversation(对话模式) |
| [**Advanced memory recall**](advanced-memory.md)(高级记忆功能) | 统一管理当前历史、场景摘要和召回的片段。可选。 | Roleplay 和 Game mode(游戏模式) |

Memory recall 和摘要各管各的，可以同时运行。Game mode 有 Memory recall，也可以选择开启 Advanced memory recall，见[在 Game mode 中](advanced-memory.md#in-game-mode)。它没有自己的摘要功能。

可下载的 [Long-Term Memory](built-in-agents.md#long-term-memory) 和 [Memory Nag](built-in-agents.md#memory-nag) 智能体是独立的包，各有自己的记忆库。

## Memory recall

Memory recall 依靠嵌入。嵌入就是把一条消息的含义变成一串数字指纹。Marinara 把过去的消息分成一小组一小组存起来，每组叫一个记忆块。它拿你新消息的指纹去和已存的指纹比对，再把最接近的几个记忆块补进提示词。

### 开启 Memory recall

1. 打开一个聊天，点击 **Chat settings**(聊天设置)。
2. 找到 **Memory recall** 一节。
3. 开启 **Enable memory recall**。

这个设置按聊天分别保存。在 Conversation 聊天里，以及已经有活动场景的 Roleplay 或 Game 聊天里，它默认开启；其他聊天默认关闭。

Memory recall 关闭期间，Marinara 不会为这个聊天生成新的记忆块，除非聊天里有自定义智能体要读取它们。已有的记忆块会保留。开启后，Marinara 会在后台用关闭期间写下的消息补上记忆块。你可以继续聊天。聊天很长时，这需要一点时间。如果你用某个账号来做嵌入，这些旧消息会发送给对应的服务。

如果没有成功：Memory recall 需要一个嵌入来源（见下一节）。如果你什么都没设，Marinara 会使用它的内置模型，所以多数人可以跳过那一节。另外确认 **Memory recall** 一节确实出现了。有些容器构建版本叫 Marinara Lite，它们把这个功能完全关闭了。

<a id="set-the-embedding-source-optional"></a>

### 设置嵌入来源（可选）

Memory recall 需要一个生成指纹的模型。如果你什么都不设，Marinara 会使用内置嵌入模型（见下文），对多数人来说这是最简单的办法。想改用某个服务，就在账号上设置，而不是在聊天设置里。

开始之前：你需要一个提供嵌入的账号。见[连接 AI 服务商](../connections/connecting-to-a-provider.md)。

1. 打开 **Connections**(连接)，点击模型，打开 **Edit model**(编辑模型)。
2. 点击 **More**(更多)，找到 **Semantic search (embeddings)**(语义搜索与嵌入)。
3. 填入嵌入模型名称，例如 `text-embedding-3-small`。
4. 可选：设置 **Embedding endpoint URL**(嵌入端点 URL)，更改地址。
5. 可选：用 **Embedding provider**(嵌入服务商) 借用另一个账号的密钥和地址。**Same as this provider**(与此服务商相同) 则使用这个账号自己的密钥和地址。

有些服务不提供嵌入。这时 Marinara 会请你另选一个专门的嵌入账号，比如 OpenAI 兼容账号、Google 或内置模型。

想在所有地方都用同一个来源，就在 **Connections** 的 **Jobs**(分工) 标签页上为 **Embeddings**(嵌入) 工作选它。没有自己的嵌入模型的账号会使用它。账号自己的设置仍然优先。

既没有嵌入账号、也没有 **Embeddings** 默认值时，Marinara 会退回内置嵌入模型。它只下载一次，在你的电脑上运行，不需要 API 密钥。见[内置模型设置](../connections/local-model.md)。

同一处设置也驱动世界书的语义搜索，所以设置一次就两边都能用。

### 查看和管理已存的记忆

1. 打开 **Chat settings → Memory recall**。
2. 点击 **Access memories for this chat**。**Memories for this chat** 窗口会打开。开启 Advanced memory 时，查看器会留在 **Chat settings** 抽屉里。

窗口里显示已存记忆块的数量和大致的 Token(模型切分文本的最小单位) 数。每张记忆块卡片显示它的日期范围、消息条数、创建时间和状态。

| 状态 | 含义 |
| --- | --- |
| **Vectorized** | 指纹已经生成，可以参与搜索。 |
| **Waiting for vector** | 指纹还在生成中。 |
| **Embedding unavailable** | 没有可用的嵌入来源，指纹生成不了。 |

工具栏上有导出、导入、重新向量化和清空记忆的按钮。

- 记忆块的垃圾桶图标会打开 **Forget memory**，点击 **Forget** 确认。
- 清空全部的图标会打开 **Clear memories**，点击 **Clear** 确认。这只会清掉回忆用的记忆，不会删除聊天消息。
- **Re-vectorize all**(全部重新向量化) 会用当前的消息重建全部记忆块。换过嵌入模型之后就用它。
- 导出会保存一个 `.marinara.json` 文件。导入接受 `.json` 或 `.marinara` 文件，并把内容合并进来。

<a id="what-memory-recall-adds"></a>

### Memory recall 会添加什么

Memory recall 只会找回提示词里已放不下的消息。整个聊天都能装进上下文窗口时，它不会添加任何内容，因为 AI 已经能读到每条消息。等到为了让提示词装得下而省略了较早的消息，记忆功能才会搜索这些消息。

- 只有一个记忆块里的所有消息都不在提示词中时，才会回忆这个块。
- 召回的记忆也占空间。加入记忆时，原本还能装下的最早几条消息可能会被省略，以腾出空间。记忆功能也能找回这些消息。
- 被 **Context message limit**(上下文消息上限) 排除的消息也算作不在提示词中。
- 从其他聊天导入的记忆随时都可以被回忆。

要让记忆功能选择任意较早消息，开启 **Enable memory recall** 下方的 **Recall from the whole chat**(从整个聊天中回忆)。这样，记忆往往会重复提示词里已有的消息。这些重复内容会消耗 Token；而且记忆放在聊天历史前面，每回合都会变化，所以服务商的提示词缓存无法复用聊天历史。

回忆到的记忆放在聊天历史的正前方。想自己决定位置，就在聊天的预设里添加一个 **Memory recall** 标记。见[为提示词缓存调整分区顺序](../prompts/presets.md#order-sections-for-prompt-caching)。在 Conversation 提示词中，由 `{{memories}}` 宏决定它们的位置。

[查看提示词](../chats/peek-prompt.md)里的实时预览不会运行 Memory recall。开启记忆功能时，预览列出的历史消息可能比实际回复收到的更多。

### Memory recall 的行为细节

- **Enable memory recall** 开启时，Marinara 会在每次回复之后在后台生成记忆块。关闭时，只有聊天用到了同时具备 **Access vectors and embeddings**(访问向量和嵌入) 和 **Recalled memories**(召回的记忆) 来源的[自定义智能体](custom-agents.md)，才会生成。
- 至少要有 5 条新消息，才会生成一个记忆块。
- 关系不够近的匹配会被跳过，所以哪怕已经存了记忆，回忆也可能什么都找不到。回忆到的记忆最多占上下文窗口的 15%。
- 换过嵌入模型之后，旧记忆块就对不上了，重建它们。
- 删掉一个聊天的消息，它的记忆块也会一起删除。

## Chat summary (Roleplay)

Chat summary 把较早的消息压缩成简短的回顾，也就是摘要条目。每个条目既可以让 AI 写，也可以自己写，还能单独开关。它只用于 Roleplay 聊天。

打开 **Chat settings**，展开 **Lorebooks**(世界书) 下方的 **Chat summary**。在电脑上可以把它弹出为独立窗口，见[把区域弹出为独立窗口](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)。

### 新建摘要条目

1. 在 **Summary scope** 下选 **Last** 摘要最近的消息，或者选 **Range** 指定一段消息范围。
2. 点击 **Generate** 让 AI 写一条条目，或者点击 **Write** 自己写。

每个条目显示标题、来源范围或消息条数、时间范围（如果有），以及预估的 Token 数。时间范围说明条目发生在故事中的什么时候，例如“第 3 天，傍晚”。摘要提示词要求提供时间范围时，AI 就会填写；内置提示词包含这项要求。也可以在 **Edit** 中设置。条目可以启用或禁用、展开，也可以点 **Edit** 修改或点 **Delete** 删除。**Show inactive** 和 **Hide inactive** 决定列表显示哪些条目。**Activate all** 和 **Deactivate all** 一次切换所有条目。

要一次更改多个条目，就勾选它们（在电脑上，按住 Shift 点击可以选中一段范围），然后用 **Enable selected**(启用所选) 或 **Disable selected**(禁用所选)。

如果开启了 **Review agent outputs**(审核智能体输出)，AI 写的摘要要等你批准。见[智能体审批与 Agent suite](approvals-and-agent-suite.md)。

### Automatic summaries

**Automatic summaries** 面板会在你聊天时让摘要保持最新。

1. 开启 **Enabled**。
2. 用 **Every** 设置两次摘要之间间隔多少条消息，包括你的消息和 AI 的消息。默认 5，范围 1 到 200。
3. 将 **Read behind** 设为摘要需要等待多少条最新 AI 回复。默认 1：等下一条回复到来后，才为最新回复生成摘要，这样切换备选回复就不会改动摘要已覆盖的回复。0 表示包含最新回复。范围为 0 到 20。
4. 可选：点击 **Backfill summary**，给从来没做过摘要的旧聊天补上摘要。运行时会显示进度条。想提前停下就点 **Stop**。

每次自动摘要只覆盖尚未被任何摘要覆盖的消息。计数从所有摘要覆盖的最新一条消息之后开始，因此在执行 **Backfill** 或手动生成摘要后，下一次自动摘要会等到新增消息达到 **Every** 所设数量才生成。聊天还没有摘要时，第一次自动摘要只覆盖最新的消息。其余消息用 **Backfill summary** 补齐。

### 摘要提示词、服务商与输出长度

- **Summary prompt**：在列表里选一个已保存的提示词。**Edit** 会打开提示词，你可以在那里修改 AI 使用的指示，用 **New template** 添加一个，或者复制、编辑和删除已保存的提示词。模板是全局的：在某个 Roleplay 聊天里选用一个模板，所有 Roleplay 聊天的提示词都会跟着变。
- **Summary provider**(摘要服务商)：写摘要的账号。它优先使用你的默认智能体账号，其次是聊天自己的账号。
- **Maximum output size**：一条摘要最长多少。默认 4096 个 Token，范围 1 到 32768。

### 上下文来源

摘要模型除了提示词和要摘要的消息之外还会拿到什么，在这里选择，选法和智能体的上下文来源一样。每次摘要请求还会按名字列出聊天中的所有角色，包括不在当前场景里的角色，这样摘要就能使用正确的名字。这适用于 **Generate**、**Range**、**Backfill** 和 Automatic summaries；**Combine** 不会拿到这些内容。

- **Characters**(角色)：聊天中每个角色的角色卡。**Public face**(公开形象) 只发送每个角色的名字和 Public face。默认开启，设为 **Public face**。
- **Persona**(用户角色)：你的用户角色的角色卡，可选 **Public face** 或 **Full card**(完整角色卡)。默认开启，设为 **Public face**。
- **Tracker data**：截至最后一条被摘要消息时的追踪器，或只包含你选的分区，再加上这些消息中日期、时间和地点每次变化时的内容。默认关闭。
- **Lorebook entries**：常开的条目，以及关键词出现在被摘要消息任何位置的条目，不受世界书扫描深度影响。默认关闭。
- **Author notes**(作者注释)：聊天当前的作者注释。默认关闭。

和下面的显示选项一样，这些设置适用于所有 Roleplay 聊天，直到你在某个聊天里单独修改。之后，**Save as default**(保存为默认) 会把该聊天的选择设为默认值，**Reset**(重置) 则恢复默认值。

### 显示选项

- **Summary headers & present range**：在回复提示词中为每条摘要标明消息范围、时间范围和标题，例如 `Messages #40–#55 · Day 3 — The harbor`，并说明提示词完整发送了哪些消息。这一行会连同追踪器数据一起放进紧挨在最新一条消息前面的 `<context>` 块，因为它每条消息都会变化。默认关闭。它适用于所有 Roleplay 聊天，直到你在某个聊天里单独修改。之后，**Save as default** 会把该聊天的选择设为默认值，**Reset** 则恢复默认值。
- **Private notes**：让摘要保留只有部分角色知道的事实。默认关闭，**Save as default** 和 **Reset** 同上。见 [Private notes](#private-notes)。
- **Hide summarised messages**：一旦有摘要覆盖了原始消息，就把它们隐藏。默认关闭。
- **Recent message tail**：即使开启了隐藏，也保留这么多条最新消息可见。默认 10。从 0 起的任何整数都可以。设成 0 会隐藏整批被摘要的消息。数值越大，提示词越长，费用也越高。
- **Collapse hidden messages**：改变被隐藏的消息在聊天记录里的样子。

最新消息尾部会限制已被摘要的消息。已被摘要、且比尾部更早的消息会立刻从提示词中去掉，哪怕下一次摘要还没有把它隐藏。还没有任何摘要覆盖的较早消息仍会发送，因为去掉它就会丢失这部分内容。出现这类消息时，Chat summary 会在 **Recent message tail** 下显示有多少条。点击 **Backfill summary**，为它们生成摘要。

开启 **分批移除旧消息** 后（聊天设置 → 高级参数），尾部会从摘要覆盖的最新一条消息往前计数，而不是从聊天的最新消息往前计数。这样，已摘要消息只会在保存新摘要的回合移出提示词，两次摘要之间聊天历史的开头保持不变，提示词缓存就能持续复用。见[分批移除旧消息](../prompts/generation-parameters.md#drop-old-messages-in-steps)。

<a id="private-notes"></a>

### Private notes

有些事实只有部分角色知道：一个秘密、只有说谎者自己清楚的谎言、另一个角色没在场的一幕。开启 **Private notes** 后，摘要模型可以把这类事实作为私密备注加进条目，每条备注都会指明知道它的角色。备注按名字指定角色；与聊天中任何角色都对不上的名字会被丢弃，一条备注如果没有任何已知名字，也会连同被丢弃。

在回复提示词中，每个角色只能看到指明了自己的备注。备注排在共享摘要文本之后，每组角色一个区块，例如 `[Known only to Kaito: Kaito took the key from the desk.]`。在合并回复的群聊里，一起回复的角色共用一个提示词：每个区块只出现一次，并标明它涉及的角色，同时告诉模型谁知道这件事，而不是只展示给这些角色看。备注按角色名字生效，所以同名的两个角色共享备注。收到聊天摘要的智能体、Advanced memory 和摘要的嵌入都看不到私密备注。会修改回复提示词的智能体，读到的就是该提示词的原样，备注也包含在内。

开启 **Private notes** 期间，**Summary prompt** 卡片会多出一个 **Private notes** 选项卡。它的提示词告诉摘要模型什么算私密，以及每条备注怎么写。内置提示词要求用第三人称写事实，并附上角色确实说过的一句短话（如果这句话能体现角色的说话方式），方便以后还原其语气。要就地修改提示词，选择 **Edit**，例如让每个角色保留第一人称的回想；这在单角色聊天中同样可用。**Reset to default**(恢复默认) 会恢复内置提示词。应用会在你的提示词之后附加回复格式，所以怎么改都不会破坏备注的读取。这个提示词对所有聊天生效，Long-term memory import 提示词不会用到它。

展开条目就能读到它的备注。在 **Edit** 中可以修改备注文本、选择谁知道它、用 **Add private note** 添加备注，或者删除备注。条目可以只有备注、没有摘要文本。

合并条目时，只有摘要文本会被压缩。备注会原样保留，每条都标上来源条目，例如 `Messages #12–#20 — The harbor`。合计超过 50 条备注的条目不能合并；请先删掉一些备注。

关闭 **Private notes** 只会停止生成新备注。已保存的备注仍留在条目里，并继续送到对应角色那里；要移除它们，请在 **Edit** 中删除。开启 Advanced memory 后，回复通过 Advanced memory 获得摘要，而它只使用摘要的共享文本，所以任何角色都不会收到私密备注。

### Semantic retrieval

聊天一长，摘要就会越积越多。开启 **Semantic retrieval** 后，回复会保留最新的摘要，只回忆与当前情况相符的较早摘要，而不是全部发送。它需要嵌入来源，和 Memory recall 用的是同一个（见[设置嵌入来源](#set-the-embedding-source-optional)）。开启 Advanced memory 时，摘要的回忆由 Advanced memory 负责，这项设置不起作用。

- **Recent summaries** 始终保留。
- **Older summaries** 设定一条回复最多可以回忆多少条较早的摘要。
- **Relevance threshold** 会丢弃匹配度太低的回忆摘要。

回复会在预设的 **Chat summary** 小节里同时拿到这两类摘要，回忆出的排在前面。想把回忆出的摘要放到别处，比如聊天历史之后，就在预设里添加 **Older summaries**(较早摘要) 标记。见[用 Older summaries 移动回忆出的摘要](../prompts/presets.md#move-recalled-summaries-with-older-summaries)。

为了拿摘要和对话作比较，Marinara 会把每条摘要转换成向量（嵌入），并随聊天一起保存。开启 Semantic retrieval 期间，每条摘要在保存或编辑后不久就会生成向量，不论它是你写的、Automatic summary 生成的，还是由补生成或合并产生的。滑块下方，Chat summary 会显示有多少条摘要已有向量，例如 `12/15 summaries vectorized`，以及由哪个嵌入模型生成：

- **Vectorize N missing**(向量化缺失的 N 个条目) 会立即补上缺失的向量。在已有摘要的聊天里开启 Semantic retrieval 后用它。
- **Re-vectorize all**(全部重新向量化) 会重新生成所有向量。更换嵌入模型后用它。

<a id="see-which-summaries-a-reply-used"></a>

### 查看回复用了哪些摘要

**Chat settings** 中的 **Active context**(活动上下文) 会在 **Chat summary** 下列出发送给最新回复的摘要，列法和列出世界书条目一样。计数行会说明共有多少条，以及大约占用多少 Token。顶部列表里的 **Chat summary** 会打开 Chat summary 面板。

- **RECALLED**(已回忆)：Semantic retrieval 回忆起的较早摘要，附带匹配分数，例如 `Vector 0.312`。
- **RECENT**(最新)：最新的几条摘要之一，Semantic retrieval 始终会保留。
- **ALWAYS**(始终)：之所以发送，是因为 Semantic retrieval 已关闭，或已开启却无法做出选择（例如没有嵌入来源）。

回忆出的摘要排在前面，然后是最新的摘要。每一行会显示它覆盖的消息，例如 `#12–#40`，并且对它的私密备注指明的每组角色，各显示一行 `Known only to …`。选择某一行即可阅读它的文本和备注。**Open**(打开) 会跳转到 Chat summary 面板中的对应条目。

由旧版 Marinara 写出的回复没有这类记录。在下一条回复之前，Active context 会显示每条回复都会带上的摘要，并把列表标为估计值；回忆出的摘要要等那条回复之后才会出现。开启 Advanced memory 时，Active context 只显示一行，而不是多行，因为每条回复该带上什么由 Advanced memory 决定。

<a id="when-messages-change"></a>

### 消息变更时

每个摘要条目都会记住它所覆盖消息的文本。当你编辑其中某条消息、切换到它的另一条备选回复或删除它时，该条目会显示 **Messages changed**(消息已变更)。隐藏或显示消息不算变更。在这项功能加入之前写成的条目，从 Chat summary 第一次检查它们时才开始被追踪，所以在那之前所做的编辑不会显示。

被标记的条目会提供两个按钮，在你选择其中一个之前不会有任何改动：

- **Re-summarize**(重新摘要) 会根据条目覆盖的消息重新写一遍，包括它隐藏过的消息，使用当前的 **Summary prompt** 和上下文来源。你自己对 AI 隐藏的消息不会纳入，条目也不再覆盖它。条目在列表中的位置、启用或禁用状态，以及它隐藏的消息都保持不变。如果你手动编辑过条目，Chat summary 会先询问，因为你的编辑会被替换。对于在开始追踪之前写成的条目，它也会先询问，因为无法判断它们是否被编辑过。开启 **Private notes** 时，新备注会替换旧备注；关闭时，条目保留原有备注。覆盖超过 500 条消息的条目无法重新摘要。
- **Keep as is**(保持原样) 保留文本不变，并清除标记，直到消息再次变更。

合并一个被标记的条目，得到的合并条目同样会被标记。开启 Advanced memory 时，条目永远不会被标记：Advanced memory 会自行保持它的摘要最新。

<a id="deleting-messages"></a>

### 删除消息

删除消息也会更新摘要条目，不管这些消息有没有进入 **Trash**(回收站) 选项卡：

- 所覆盖的消息全部被删掉的条目，会随之一起删除。
- 删除聊天末尾的消息时，覆盖了其中任意一条消息的条目也会一并删除，就像 **Branch from here**(从这里分支) 会把这类条目排除在外一样。用 **Last** 下的 **Write** 手动输入的条目不覆盖任何消息，所以会保留下来。
- 只丢掉一部分消息、其余消息仍在的条目，会保持原样，并显示 **Messages changed**。见[消息变更时](#when-messages-change)。

被已删除条目隐藏的剩余消息会重新显示，和你自己删除该条目时一样。从 **Trash** 选项卡恢复消息不会把对应的摘要条目带回来。

### 合并回复的群聊

在合并回复的群聊里，一条回复替所有角色发言。条目中为特定角色撰写的部分，例如 `{{#if char == "Kaito"}}…{{/if}}`，会为它适用的每个角色保留，并标明哪些角色知道，例如“known only to Kaito”。只有 Advanced memory 的 **Narrator**(旁白) 才能看到的部分仍会排除在外。在角色逐个回复的群聊和单角色聊天里，每个角色照常读取这些条目，旁白则读取每个部分。

## Automatic summarization (Conversation)

Conversation 聊天会给每个自然日做一份摘要，再把已经结束的整周合并成一份周摘要。之后提示词里只有各周的周摘要、本周的日摘要和今天的消息。这个功能自动运行，无法关闭。

### 编辑摘要

1. 打开一个 Conversation 聊天，点击 **Chat settings**。
2. 找到 **Automatic summarization**。
3. 点击 **Edit summaries**。

窗口里先列出各周，再列出还没并入某一周的日期。展开一个条目，就能编辑它的 **Summary** 文本和 **Key details** 各行。

### 设置一天何时结束

- **Day rollover hour**：对摘要来说新的一天从几点开始。默认 4 AM，可以选 12 AM 到 11 AM 之间的任意整点。在这个时刻之前的消息算作前一天。挑一个你不在聊天的时间。如果已经有摘要之后再改它，Marinara 会提醒你较早的摘要用的是之前的时刻。
- **Recent message tail**：今天最新的多少条消息在被摘要后仍逐字保留。默认 10。数值越大，提示词越长，费用也越高。

### 补上缺失的日期

有时某一天会缺少摘要，比如导入一个旧聊天之后。窗口里的 **Missing summaries** 面板有一个 **Backfill** 按钮，一次最多重试最近 14 天。换掉摘要模型不会重写已有的日条目或周条目。

<a id="advanced-memory-recall-roleplay-and-game-mode"></a>

## Advanced memory recall(Roleplay 和 Game mode)

<a id="fixing-memory-problems"></a>
<a id="optional-decision-model"></a>
<a id="deciding-who-sees-new-messages"></a>
<a id="turn-it-on"></a>
<a id="settings"></a>
<a id="prepare-existing-history"></a>
<a id="re-scan-scenes"></a>
<a id="character-recollections"></a>
<a id="in-game-mode"></a>
<a id="advanced-memory-reference"></a>
<a id="how-scenes-are-detected-and-summarized"></a>
<a id="the-live-window-and-the-budget"></a>
<a id="what-recall-returns"></a>
<a id="access-memories-for-this-chat"></a>
<a id="who-can-read-a-scene"></a>
<a id="how-decision-recall-works"></a>
<a id="preset-placement"></a>
<a id="limits"></a>

Advanced memory recall 是一个可选模式，会一起管理当前历史窗口、连续性摘要和旧片段。它把聊天分成一个个场景，为每个结束的场景写摘要，并在每次回复时召回相关的场景和原文消息。它不依赖 Agents 总开关，也不需要下载任何智能体。设置步骤、各项设置和参考说明已移到独立指南，见 [Advanced memory recall](advanced-memory.md)。也可以直接跳到[修复记忆问题](advanced-memory.md#fixing-memory-problems)、[可选的 Decision 模型](advanced-memory.md#optional-decision-model)或[决定谁能看到新消息](advanced-memory.md#deciding-who-sees-new-messages)。工作原理见 [Advanced memory 参考](advanced-memory.md#advanced-memory-reference)。

<a id="troubleshooting"></a>

## 故障排查

| 问题 | 解决办法 |
| --- | --- |
| Memory recall 什么都回忆不出来 | 确认嵌入来源已经配好。如果记忆块显示 **Embedding unavailable**，就设置一个 **Semantic search (embeddings)** 模型，或者使用内置模型。见[内置模型设置](../connections/local-model.md)。 |
| 记忆块显示 **Waiting for vector** | 稍等一会儿。**Enable memory recall** 开启时，指纹是在回复之后生成的。 |
| 好像没有相关内容 | 回忆只会补进密切相关的记忆。什么都不加是正常的。 |
| 聊天较短时 Memory recall 不添加任何内容 | 这是正常的。记忆功能只会添加上下文窗口里已放不下的消息。见 [Memory recall 会添加什么](#what-memory-recall-adds)。 |
| 换了嵌入模型后回忆变差了 | 在 **Memories for this chat** 中点击 **Re-vectorize all**。 |
| 摘要生成不出来 | 聊天需要一个可用的文本账号。Chat summary 使用 **Summary provider**。一个都不可用时，生成会被跳过。 |
| AI 摘要一直不出现 | **Review agent outputs** 可能在等你批准。 |
| 某条摘要卡住了 | 失败的摘要会在延迟后重试。运行 **Backfill summary**(Roleplay) 或 **Backfill**(Conversation)。 |

其他问题见 [Marinara Engine 故障排查](../TROUBLESHOOTING.md)。

## 相关指南

- [Advanced memory recall](advanced-memory.md)
- [内置模型设置](../connections/local-model.md)
- [连接 AI 服务商](../connections/connecting-to-a-provider.md)
- [Conversation 模式：入门](../conversation/getting-started.md)
- [Roleplay 模式：入门](../roleplay/getting-started.md)
- [Marinara Engine 故障排查](../TROUBLESHOOTING.md)
