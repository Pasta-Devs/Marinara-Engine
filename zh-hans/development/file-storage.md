# 文件原生存储

本指南介绍 Marinara Engine 的本地持久化架构。想了解面向用户的文件夹结构，见[数据保存在哪里](../data/where-data-is-stored.md)。

## 唯一数据源

Marinara 把应用数据行以 JSON 快照的形式保存在 `DATA_DIR/storage` 下：

```text
storage/
├── manifest.json
├── message-index-cache.json
└── tables/
    ├── chats/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── characters/
    │   ├── <encoded-character-id>.json
    │   └── ...
    ├── messages/
    │   ├── <encoded-chat-id>.json
    │   └── ...
    ├── message_swipes/
    │   └── <encoded-chat-id>.json
    └── ...
```

`FILE_STORAGE_DIR` 可以覆盖 `storage` 目录的位置。每个表文件里是一个 JSON 数组。`manifest.json` 记录存储格式版本、保存时间、后端标识，以及每张已注册表的行数。

`message-index-cache.json` 是用来缩短启动时间的缓存。存储需要知道每条消息属于哪个聊天，这一信息来自 `messages` 里的文件。服务器启动几秒后，会把结果保存到这个文件里，下次启动时只读取大小或修改时间有变化的 `messages` 文件。唯一数据源仍然是 `messages` 里的文件。你可以随时删除这份缓存：之后的一次启动会读取全部 `messages` 文件，并重新写入缓存。备份不包含它。

### 分片表

从存储格式 5 开始，Engine 会把**每张文件后端表保存为按所有权键划分的分片文件**，不再重写整张表的单体 JSON 文件。子行会归入拥有其生命周期和访问方式的实体：消息、记忆、Agent 运行和游戏状态按聊天分组；卡片历史和图库按角色或 Persona 分组；世界书条目、文件夹和关联按世界书分组；提示词子项按预设分组；社交数据按账号或帖子分组。独立记录则按主键一条一个文件。`message_swipes` 是唯一的间接情况，它通过父消息确定所有者。`file-table-rows.ts` 中的 `FILE_BACKED_TABLES` 和 `getFileTableShardStrategy()` 是权威定义；为保证安全降级，`scripts/protect-launcher-data.mjs` 中的离线 `unshard` 命令会同步完整表列表，并由一项回归测试检查两份列表是否一致。

脏数据跟踪在分片粒度上运行，因此刷新只会触碰发生变化的所有者。分片的行数降到零时会被删除，而不是写成空数组。文件名根据所有权键进行百分号编码；对于过长或保留名称则使用哈希后备方案。导入的配置可以携带任意 id，因此这种编码是安全边界。文件名只用来给行分组；每一行各自保存自己的键。

首次启动包含新分片表的构建时，现有单体文件会自动迁移：行按所有者分组并写成分片，然后单体文件**及其 `.bak`**会重命名为 `.pre-shard`。这些文件是迁移前的自动备份，Engine 永远不会删除它们。`.migrating` 哨兵告诉崩溃恢复该信任哪一份：哨兵移除之前，单体文件是权威来源。如果旧构建之后在分片旁重新创建单体文件，使用分片，冲突的单体文件会以带时间戳的 `.post-downgrade-` 后缀隔离，绝不会合并。失去父项的子行会进入 `orphaned-rows` 分片，而不会被丢弃。由更新存储格式写入的清单会拒绝加载。

### 卡片库（格式 12）

角色和用户角色共用一组表：`characters`、`character_card_versions`、`character_images` 和 `character_groups`。`library` 列（`"character"` 或 `"persona"`）表示卡片或分组归在哪个库里。列表、搜索和按名称查找都会按它筛选，按 id 读取则不会，所以卡片不管归在哪个库里，都仍能找到。用户角色 API(`/api/characters/personas/...`) 是用户角色库的一个视图：只响应用户角色卡，把已保存版本列为扁平的用户角色快照，用 `personaIds` 列出分组，并报告 `isActive: "false"`（当前启用的用户角色保存在设置中）。

卡片列表路由（`GET /api/characters`、`/catalog`、`/catalog/tags`、`/groups/list`）接受 `?library=character|persona`，默认是 `character`。`POST /api/characters/:id/move` 会把卡片以相同 id 归入另一个库，所以版本、图库和聊天都仍然关联。每个库各自保存两类文件夹，并随卡片一起移动：`avatar-models/<library>/<id>` 和 `gallery/<library>-videos/<id>`（`services/storage/card-library-folders.ts`）。移动时先重命名文件夹，再写入 `library`；每次启动都会把归错库的文件夹放回卡片所属的库（`reconcileCardLibraryFolders`）。恢复已保存的用户角色版本时会恢复整张卡，除非该版本恰好等于从它的扁平字段重建出来的卡片，格式 11 迁移来的每个版本都属于这种情况；这些版本会保留当前卡片上仅角色卡才有的字段。

按 id 访问的卡片路由（`/api/characters/:id/...`）为任一库中的卡片提供服务。用户角色路由（`/api/characters/personas/:id/...`）会保留到智能体包不再使用它们：图库、短片和版本路由使用相同处理器，为用户角色路由注册（`characters.routes.ts` 中的 `registerCardMediaRoutes`），扁平格式的保存则经过用户角色编解码器，使用相同的队列和检查。对同一张卡的保存，无论来自哪个路由，都在同一个队列里等待（`characters.storage.ts` 中的 `withCardUpdateQueue`）；加锁顺序是先队列，再卡片锁或头像文件锁，最后存储事务。卡片 `data` 写入会替换整个设置值，不会合并（`WHOLE_VALUE_CARD_EXTENSIONS`，`null` 清除其中一项），并对两个库检查新写入的颜色、追踪器配色和头像裁剪；写入没有改动的值不会重新检查，所以带有旧存储值的卡片仍然可以整张保存。已保存版本的 JSON 无法读取时，在列表中显示为空白卡片，且无法恢复。卡片在聊天中拥有什么，取决于它在聊天里的角色，不取决于它所在的库：删除会清除它的世界书关联和两类 Noodle 账号；场景短片和 Card field alternatives 会统计它作为出场角色或玩家的聊天。创建（带 `library` 的 `POST /api/characters`）、复制和导出都采用卡片自己的库，所以通过卡片路由导出的用户角色，重新导入后仍是用户角色。

格式 11 和更早版本把用户角色保存在 `personas`、`persona_card_versions`、`persona_images` 和 `persona_groups` 中。这些表仍注册在 `RETIRED_FILE_BACKED_TABLES` 里，让常规的逐文件恢复能够加载它们；`mergeLegacyPersonaTables()` 会在启动时一次性把它们合并进角色表，id 不变（`db/persona-library-migration.ts`）。如果某个 id 已被角色使用，启动会在任何写入之前被存储受阻页面拦下；否则，清单版本升到 12，行刷入角色表，`storage/persona-library-merge.done` 记录合并过的键，每个旧目录保留为 `tables/<name>.pre-v12`。档案备份仍把用户角色放在四张用户角色表里，采用格式 11 的结构，让旧版安装也能导入；导入时再映射回来（`services/backup/profile-card-tables.ts`）。

### 聊天摘要条目（格式 13）

格式 13 改变了聊天摘要条目的存放位置：它们存放在 `chat_summary_entries` 表中，每条一个数据行，按 `chatId` 分片，不再放在聊天行的 `metadata.summaryEntries` 中。`db/summary-entries-migration.ts` 中的 `moveSummaryEntriesOutOfChatRows()` 会把仍在聊天元数据里的条目移到数据行中，按条目 id 合并。它每次启动都会运行，而不是只运行一次，因为降级后，格式 12 的构建会把条目写回元数据。某个聊天迁移失败时，会记录日志，并在下次启动时重试。格式 12 的构建会把汇编后的摘要显示为一个虚构的条目，这也是格式版本提高的原因。

### 分组的包数据表（格式 14）

`STORAGE_VERSION` 为 14。能力包可以用 `registerTables(tables, { groupRows: true })` 注册自己的表。这样注册的表把数据行存放在每张表 32 个文件里，而不是每个数据行一个文件，因为大型的包数据表逐个文件打开会很慢。不带该选项时，表的存储方式和以前一样。格式 13 的构建读不了这些新文件，会把表显示为空，所以提升了格式版本。

这时 `tables/<table>/` 中包含 `group_0000.jsonl` 到 `group_0031.jsonl`（每个都带有内容相同的 `.bak`），以及 `layout.marker` 和它的副本 `layout.marker.bak`。数据行所在的文件由其主键的 FNV-1a 哈希对 32 取模决定（`platform/grouped-table-files.ts`）。键缺失、为空或不是文本的数据行仍留在 `orphaned-rows.json` 中。

文件中的每一行是一条记录：一个 CRC-32、一个制表符，以及一段 JSON，其中有递增的编号 `n`、键 `k` 和数据行 `r`。没有数据行的记录表示删除。重写过的文件以一行开头，写明它完整到哪个 `n`（`upTo`）以及该行之后的字节数（`rest`），这样被截断的文件不会被当作完整文件。当新文件的大小会与 `.bak` 现有的大小相同时，重写时会用一个空格填充这一行，这样未完成的重写总会表现为大小差异。保存时先向文件追加内容并同步，再对 `.bak` 做同样的操作。在以下情况下，文件会从内存重写，两份副本都以原子方式替换：它将超过有效数据大小的两倍（或 64 KB）时、写入或同步失败之后、加载发现损坏之后。加载时每个键取最大的 `n`，跳过损坏的行；当主文件损坏、被截断或大小不一致时读取 `.bak`；如果某个文件有一行损坏且没有其他副本可以顶替，就为它保留一份 `.corrupt` 副本。分组文件永远不会被删除。

布局由文件夹决定：即使包在注册时没有带该选项，已分组的文件夹仍按分组方式读写。该选项只用于启动转换，转换在后台进行，一次处理一张表：

1. 检查可用空间。空间不足时，表保持行文件形式，下次启动时再试。
2. 把 `manifest.json` 和 `manifest.json.bak` 提升到 14，并写入 `layout.converting`。
3. 按磁盘上现有的行文件写出归档 `tables/<table>.json.pre-v14`，然后用已提交的数据行写出全部 32 个分组文件。在此期间，保存仍然写行文件。
4. 在没有未结束事务的某次保存中，把此后发生的改动追加到分组文件，然后写入标记。从这时起，以分组文件为准。
5. 删除行文件。比标记更新的行文件会保留下来，不会被读取，并记录在日志中。

没有任何文件的表从第一次保存起就按分组方式存储。当 ZIP 备份或文件夹备份正在复制存储文件夹时，转换和行文件的删除会等待；ZIP 备份对于正在增长的分组文件，取它被打开那一刻的内容。

要恢复某个归档，请停止服务器并清空 `tables/<table>/`，但保留 `orphaned-rows.json` 和 `orphaned-rows.json.bak`，它们保存着没有文本键的数据行，归档里没有这些行。把归档的一份副本以 `restored_archive.json` 为名放进该文件夹，然后启动。只有当文件夹里既没有布局标记也没有行文件时，Engine 才会读取这份副本。它把数据行直接写入分组文件（没有使用 `groupRows` 的表也一样），之后删除这份副本。在标记写入之前，加载的是这份副本，所以中断的恢复会从头开始。如果旁边已有标记或行文件，副本不会被读取：Engine 会把它改名为 `restored_archive.json.unused-<time>` 并记录一条警告。Engine 把文件作为一个字符串读取，因此超过约 512 MB 的归档无法用这种方式恢复。归档本身永远不会被自动删除。

## 运行时模型

`packages/server/src/db/file-backed-store.ts` 中的 `createFileNativeDB()` 在启动时把各表快照载入内存。`db/file-table-store.ts` 把这些行保存在内存中，并在不导入任何 Node 模块的情况下执行查询和事务；`platform/file-table-disk.ts` 负责读写文件。服务器通过 `db/file-query.ts` 暴露的文件原生操作读取和修改这些行。`db/file-schema.ts` 为 `db/schema/` 里的定义提供互不冲突的表元数据和列元数据。

`select`、`insert`、`update`、`delete` 这套链式 API 让存储服务的代码保持精简，同时不依赖任何外部数据库或 ORM。支持的过滤条件和排序方式都是显式的表达式对象，因此存储层从不解析查询字符串。

表通过 `fileTable(..., { uniqueBy: [...] })` 声明自然键。插入和更新会先拿完整的候选变更去校验主键和已声明的自然键，然后才改动内存中的行，所以约束一旦不满足，表就保持原样。如果唯一性只对部分行成立，规则里可以带一个 `when` 谓词。

下载来的能力包可能自带一套文件表实例。存储层先比对对象标识，再按已注册的表名解析这些实例，让能力包自己的存储代码也能安全地使用 Engine 的表。

## 持久化与恢复

写入会把受影响的表标记为脏数据。短暂的防抖会把相邻的改动合并起来，同时有一个安全定时器定期把待处理的工作刷盘。优雅关闭时会等待进行中的写入完成，再把这期间又发生改动的行一并落盘。

每份快照都先写进临时文件，刷盘，再原子重命名。替换之前，上一份健康的快照会被刷新为一个 `.bak` 文件。启动时如果主文件读不出来，会尽可能从备份恢复。两份都不可用时，Marinara 会给损坏的文件加上时间戳后缀隔离起来，只让这一张表空着启动，界面因此仍然打得开，可以继续做恢复操作。

## 写入租约

同一时间只有一个服务器进程写入某个存储目录。启动时，存储会在目录里创建 `.writer-lease` 目录，其中的 `owner.json` 记录写入者的 PID、主机 ID、启动 ID、PID 命名空间、主机名和一个随机 Token，关闭时再把它删除。第二个进程发现已有租约时，除非能证明前一个写入者已经不在了，否则会以 `StorageWriterLeaseError` 拒绝启动。

要证明这一点，第二个进程首先要确认两者运行在同一台机器上：主机 ID 一致、Termux 的应用私有主目录，或者在某一方没有主机 ID 时，存储只有这台机器能访问到。在 Linux 和 Android 上，这指的是本地文件系统。在 Windows 上，它是一个 `Fixed` 驱动器（不是网络、可移动或 UNC 路径），而且租约必须来自这台电脑名下的原生 Windows 写入者。同一台机器上的租约会在以下情况被回收：它属于更早的一次启动（在 Windows 上，启动时间相差不超过 5 分钟算作同一次启动），它的存活套接字不再响应（Docker 和 Termux），或者它的 PID 已经退出，或（Windows 驱动器证明除外）现在属于一个更新的进程。共享存储或网络存储保持锁定，错误信息会指出在所有进程停止后需要手动删除的租约。

`scripts/regressions/server/storage-writer-lock.regression.ts` 覆盖了这些证明。

## 事务

事务采用写时复制快照，作用域由 `AsyncLocalStorage` 界定。只有当某个事务第一次改动某张表时，这张表才会被克隆。回调抛出异常时，只回滚该事务改过的表，无关的并发写入不受影响。

## 新增一张表

要新增需要持久化的数据时：

1. 在 `packages/server/src/db/schema/` 里用 `fileTable` 和文件原生的列构造器定义这张表。
2. 从 `db/schema/index.ts` 导出它。
3. 用 `uniqueBy` 表选项声明自然键。
4. 把表名注册到 `FILE_BACKED_TABLES`；如果需要按所有者而非主键分组，请将稳定的父列添加到 `SHARD_KEY_COLUMNS`。
5. 需要时在 `file-table-rows.ts` 里定义级联或置空的关联关系。按消息的每条备选回复保存行的表（带 `swipeIndex` 列），应加入 `services/storage/swipe-state.ts` 中的 `SWIPE_KEYED_TABLES`，让删除备选回复时一并删除它的行，并重排后续行的编号；或者加入 `SWIPE_INDEX_EXEMPT_TABLES` 并注明原因。未加入其中之一，备选回复状态回归测试就会失败。显示某条备选回复时会改变其他行的状态，应加入 `chats.storage.ts` 的当前显示备选回复处理器列表；这些处理器在消息事务内运行。两类效果会在事务提交后才写入，因为它们需要聊天的元数据队列：处理器收集的聊天变量和世界书时机改动（消息队列释放后再重放），以及 Game mode 物品栏，后者由 `setActiveSwipe` 和 `removeSwipe` 自行切换。
6. 如果某个文本字段存的是结构化 JSON，在 `services/mari-db/mari-db.service.ts` 里补上 JSON 列的元数据。
7. 确认档案的备份和恢复行为正常。
8. 运行 `pnpm check` 和相关的存储回归测试。

表定义、关联元数据、档案的可移植性、Mari DB 校验这四处要在同一次改动里保持一致。
