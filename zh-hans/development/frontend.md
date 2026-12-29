# 前端架构（开发者向）

这是面向开发者的材料，不是终端使用指南，讲的是 Marinara Engine 客户端怎么搭起来的：React 应用结构、Zustand store、React Query hook、主要组件，以及服务器 API 全景图。只想上手用这个应用的话，直接看用户指南。

## 概览

Marinara Engine 是一个 AI 聊天应用，提供 Conversation(对话模式)、Roleplay(角色扮演) 和 Game(游戏) 三种模式。客户端是 React 19 单页应用，由 Vite 提供服务，用 Tailwind CSS v4 做样式，并打包成渐进式 Web 应用（PWA）。

客户端代码在 `packages/client`。它通过 REST 和 Server-Sent Events(SSE) 与 Fastify API 服务器（`packages/server`）通信。共享的数据契约（类型、Zod schema、常量）放在 `packages/shared`，两端都会导入。

## 应用架构

### 外壳布局

`components/layout/AppShell.tsx` 负责顶栏、中间区域和一个侧边栏的布局。侧边栏显示聊天或某个面板，两者不会同时出现。默认停靠在右侧，`sidebarSide` 为 `"left"` 时则停靠在左侧：

```
+-----------------------------------+----------------+
|  Center                           |  Sidebar       |
|                                   |                |
|  Chat area or Editor              |  Chats         |
|  (lazy-loaded)                    |  (chat list,   |
|                                   |  folders,      |
|  ChatConversationSurface          |  mode tabs)    |
|  ChatRoleplaySurface              |                |
|  GameSurface                      |  or a panel:   |
|  CardEditorScreen                 |  Characters    |
|  LorebookEditor                   |  Personas      |
|  PresetEditor                     |  Lorebooks     |
|  ...other editors                 |  Presets, ...  |
+-----------------------------------+----------------+
```

- 侧边栏（`AppShell.tsx` 中的 `[data-component="SidebarSlot"]`）：桌面端只有一个插槽。它的滑动容器（`SidebarSlotPanel`）内有两个叠放的层。`ChatSidebarPanel` 渲染 `components/layout/ChatSidebar.tsx`，即带文件夹和模式选项卡（Conversation、Roleplay、Game）的聊天列表。桌面端始终挂载它，因为未读计数和通知气泡由它加载。`RightPanelDesktop` 渲染 `components/layout/RightPanel.tsx`，首次打开面板时才挂载。隐藏的层带有 `invisible`、`inert` 和 `aria-hidden`。聊天和面板之间的切换即时完成，侧边栏的打开和关闭则有滑动动画。
- 宽度：侧边栏内侧边缘的分隔条（aria-label 为“Resize sidebar”）设置共用宽度，范围从 `SHARED_SIDEBAR_WIDTH_MIN`(280) 到 `SHARED_SIDEBAR_WIDTH_MAX`(480)。用 `selectSharedSidebarWidth` 读取；store 会保持 `sidebarWidth` 和 `rightPanelWidth` 相等。
- 停靠侧：设为 `sidebarSide: "left"` 时，插槽会获得 CSS `order: -1`。它在 React 树中的位置不变，因此切换左右侧不会重新挂载面板。`--mari-chat-ui-inset-left` / `--mari-chat-ui-inset-right`、停靠的追踪器面板偏移量，以及非模态 `Modal` 的内缩边距，都会随停靠侧调整。
- 手机和平板：当 `isMobileShellViewport()` 为 true 时（满足 `MOBILE_SHELL_MEDIA_QUERY`，或窗口窄到无法容纳停靠布局），侧边栏是从右侧滑入的全屏浮层，以 `ChatSidebarPanel` 或 `RightPanelMobile` 渲染。这里 `sidebarSide` 只会让顶栏镜像排列。
- 中间区域：要么是当前聊天界面，要么是某个完整编辑器（角色、世界书、预设等）。编辑器会顶掉聊天区域。在电脑上，分区编辑器也可以在聊天上方以独立窗口浮动（`components/layout/EditorFloatHost.tsx`）。
- 面板（`components/layout/RightPanel.tsx`）：将 `rightPanel` 路由到面板组件，并保持访问过的面板处于挂载状态。见[面板系统](#panel-system-componentspanels)。
- 顶栏（`components/layout/TopBar.tsx`）：主页和聊天信息在一侧。在侧边栏所在的另一侧，`[data-tour="panel-buttons"]` 先放聊天按钮（`[data-tour="sidebar-toggle"]`），再放各个面板的按钮。设为 `sidebarSide: "left"` 时，顶栏在所有设备上都镜像排列（`flex-row-reverse`）：面板按钮（或**更多**及其菜单）在左侧，主页在最右侧。在所有设备上，聊天按钮都和面板按钮放在一起；在竖屏手机上，聊天和面板按钮会移入**更多**菜单。主页浏览器的标签栏里没有主页自己的标签页：无论在哪个标签页，顶栏的主页按钮都能回到主页的主页面，标签栏里的意面标志也挪到了这个按钮正下方居中的位置。

### 导航

导航由状态驱动，没有 URL 路由。渲染什么由 `stores/ui.store.ts` 这个 Zustand store 决定：

| 导航目标 | Store 字段 | 触发函数 |
| ---------------------- | -------------------- | ------------------------------------------------- |
| 打开角色编辑器 | `characterDetailId` | `openCharacterDetail(id)` |
| 打开世界书编辑器 | `lorebookDetailId` | `openLorebookDetail(id)` |
| 打开预设编辑器 | `presetDetailId` | `openPresetDetail(id)` |
| 打开连接编辑器 | `connectionDetailId` | `openConnectionDetail(id)` |
| 打开智能体编辑器 | `agentDetailId` | `openAgentDetail(agentType)` |
| 打开用户角色编辑器 | `personaDetailId` | `openPersonaDetail(id)` |
| 显示面板 | `rightPanel` | `openRightPanel(name)` / `toggleRightPanel(name)` |
| 显示 Chats | `sidebarOpen` | `toggleSidebar()` / `setSidebarOpen(open)` |
| 打开窗口 | `modal` | `openModal(type, props?)` |

聊天和面板共用侧边栏，因此在所有屏幕尺寸下都互斥。`openRightPanel` 和 `toggleRightPanel` 会关闭聊天列表，`toggleSidebar` 和 `setSidebarOpen(true)` 会关闭面板。`setSidebarOpen(false)` 不影响已打开的面板。在电脑上，聊天列表或用户设为浮动的面板会改为打开和关闭自己的窗口（`panelFloats`、`panelFloatOpen`），侧边栏显示的内容保持不变。面板打开时，`selectSidebarShown` 为 false，因此即使残留状态中两个标志都为 true，也只渲染面板；持久化状态还会将这样保存的标志组合修正为只打开面板。

### 代码分割

主要编辑器和重量级组件在 `AppShell.tsx` 里用 `React.lazy()`（代码可以提前加载时用 `lib/preloaded-lazy.tsx` 的 `preloadedLazy`）配合 `Suspense` 懒加载，这样初始包体积能保持很小（见下文的打包体积预算）。

## 状态管理

### Zustand store(客户端状态)

客户端在 `packages/client/src/stores/` 下放了一组 Zustand store，用来管理界面和运行时状态。持久化的是 `ui.store.ts`；`modal-sizes.store.ts` 只保存可调整大小的窗口尺寸，而且用的是自己的存储键，所以调整大小永远不会重写界面快照。其余保存的是聊天、智能体、游戏、本地模型运行时、翻译、窗口和回填的运行时状态。其中有几个也会把自己的某个值存到 localStorage，比如消息草稿（`chat.store.ts`）和钉住的图片（`gallery.store.ts`）。

现有的 store 文件有：`agent.store.ts`、`backfill.store.ts`、`chat-tools-menu.store.ts`、`chat.store.ts`、`combat-screen.store.ts`、`conversation-games.store.ts`、`dialog.store.ts`、`encounter.store.ts`、`floating-window.store.ts`、`gallery.store.ts`、`game-asset.store.ts`、`game-mode.store.ts`、`game-state.store.ts`、`greeting-filter.store.ts`、`impersonate-draft.store.ts`、`modal-sizes.store.ts`、`provider-permission.store.ts`、`roleplay-sheet.store.ts`、`sidecar.store.ts`、`translation.store.ts` 和 `ui.store.ts`。桌面游戏的 store 已经移进各自的可下载包里；`conversation-games.store.ts` 只记录 Conversation 游戏选择器和设置。`combat-screen.store.ts` 追踪当前显示的战斗界面和回合，顶栏只在战斗界面显示时提供战斗控件。`roleplay-sheet.store.ts` 追踪 Roleplay 聊天当前打开的是哪位成员的规则集人物卡。`impersonate-draft.store.ts` 保存每个聊天中 Impersonate 在用户发送前写入消息框的草稿。`greeting-filter.store.ts` 保存正在挑选的开场白的标签筛选。`provider-permission.store.ts` 保存手机应用的权限弹窗正在询问的 AI 服务商。

#### `ui.store.ts`：设置与界面外壳

持久化的 store(通过 Zustand 的 `persist` 中间件写入 localStorage)。除了窗口尺寸（`modal-sizes.store.ts`），所有需要持久化的设置都放在这里。它保存：

- 主题：`visualTheme`(“default”或“sillytavern”)、`data-theme` 的值（dark 或 light），以及自定义配色覆盖。
- 外观：`fontSize`、`chatFontSize`、`fontFamily`、自定义字体和光标样式。
- 聊天显示：`boldDialogue`、`showTimestamps`、`showModelName` 和 `messagesPerPage`。
- 文字样式：聊天文字颜色、Roleplay 消息背景不透明度和文字描边。
- 流式输出：`enableStreaming` 和 `streamingSpeed`。
- Conversation 主题：消息气泡的渐变色。
- 声音：`convoNotificationSound` 和 `rpNotificationSound`。
- 行为：`confirmBeforeDelete`、`enterToSendRP`、`enterToSendConvo`、`weatherEffects` 和 `guideGenerations`。
- 导航：`rightPanel`、`rightPanelOpen`、`sidebarOpen`、`settingsTab`、全部 `*DetailId` 字段和 `modal`。
- 侧边栏布局：`sidebarSide`（`"right"` 或 `"left"`，默认为 `"right"`，跨设备同步，`resetAppearanceSettings` 会将它重置为 `"right"`），以及 `sidebarWidth` / `rightPanelWidth`（保持相等；用 `selectSharedSidebarWidth` 读取）。

同步的自定义主题不存在 `ui.store.ts` 里，而是通过 React Query 从服务器拉取，并在连到同一个 Marinara 实例的各台设备之间镜像。

#### `chat.store.ts`：聊天运行时

跟踪当前聊天会话。只有当前聊天、草稿和在地图上选定的移动会保留在 localStorage 中：

- `activeChatId`：当前显示的是哪个聊天。
- `isStreaming`、`streamingChatId`、`streamBuffer` / `streamBuffers`：正在进行的生成。
- `inputDrafts`：每个聊天各自的草稿消息。
- `perChatTyping`：正在输入指示器的状态。
- `unreadCounts`、`chatNotifications`：通知角标。
- `abortControllers`：取消进行中的生成。

消息不在这个 store 里，而是保存在 React Query 缓存（`useChatMessages`）中。当前输入值是 `chat.store.ts` 中的模块级快照，有自己的访问函数，不是 store 字段，所以输入时不会让订阅 store 的组件重新渲染。

#### `agent.store.ts`：智能体执行

跟踪生成过程中和生成之后的智能体流水线状态：

- `activeAgents`：正在运行的智能体。
- `thoughtBubbles`：实时显示的智能体思考过程。
- `echoMessages`：echo chamber(模拟观众聊天)。
- `cyoaChoices`：分支选项界面。
- `lastResults`、`taskProgress`：每个智能体的最新结果和实时进度条目。
- `failedAgentTypes`、`failedAgentFailures`：出错的智能体（用于重试界面）。

#### `game-state.store.ts`：RPG 伴生数据

保存 Roleplay 模式的场景和世界上下文：

- `current`(GameState)：日期、时间、地点、天气、在场角色、事件、玩家属性、任务和物品栏。
- `isVisible`、`expandedSections`：HUD(聊天上方的信息条) 的显示状态。

#### `encounter.store.ts`：战斗系统

回合制战斗状态：

- `active`：是否正在进行遭遇战。
- `party`、`enemies`：参战方，含 HP、攻击和状态。
- `environment`：场地细节。
- `playerActions`、`encounterLog`：行动队列和历史。
- `combatResult`：胜利、失败、逃跑或中断。

#### `gallery.store.ts`：图片浮层

- `pinnedImages`：以浮层形式钉在聊天区域上的图片和视频，保存在 localStorage 中。

### React Query(服务器数据)

所有服务器数据都通过 TanStack React Query 获取和缓存，配置写在 `lib/query-client.ts`：

- Stale time：30 秒（全局默认）。
- 重试：1 次。
- 窗口聚焦时重新获取：关闭。
- 缓存：仅存在内存里，不做持久化。

每类实体都有专门的 hook 文件，导出查询 hook 和变更 hook。

## Hook 参考

所有 hook 都放在 `src/hooks/`，命名遵循 `use-{entity}.ts`。下表只列主要 hook，完整列表见 `packages/client/src/hooks/`。

### 聊天 hook(`use-chats.ts`)

| Hook | 类型 | 说明 |
| ---------------------------------- | -------------- | -------------------------------------------- |
| `useChats()` | Query | 全部聊天 |
| `useChat(id)` | Query | 按 ID 取单个聊天 |
| `useChatMessages(chatId, pageSize)` | Infinite Query | 某个聊天的分页消息 |
| `useChatGroup(groupId)` | Query | 聊天分组 |
| `useCreateChat()` | Mutation | 新建聊天 |
| `useDeleteChat()` | Mutation | 删除聊天 |
| `useUpdateChatMetadata()` | Mutation | 更新聊天元数据（智能体、立绘等） |
| `useBranchChat()` | Mutation | 从指定消息处分支出新聊天 |
| `useUpdateMessage()` | Mutation | 编辑消息内容（乐观更新） |
| `useDeleteMessage()` | Mutation | 删除单条消息 |
| `useDeleteMessages()` | Mutation | 删除多条消息 |
| `useSetActiveSwipe()` | Mutation | 切换到另一条备选回复 |
| `usePeekPrompt()` | Mutation | 预览拼装好的提示词 |
| `useClearAllData()` | Mutation | 删除全部数据（破坏性操作） |

### 角色 hook(`use-characters.ts`)

| Hook | 类型 | 说明 |
| ---------------------- | -------- | -------------------------------------- |
| `useCharacters()` | Query | 全部角色 |
| `useCharacter(id)` | Query | 单个角色，附解析后的角色卡数据 |
| `useCreateCharacter()` | Mutation | 创建角色 |
| `useUpdateCharacter()` | Mutation | 更新角色卡数据 |
| `useDeleteCharacter()` | Mutation | 删除角色 |
| `useUploadAvatar()` | Mutation | 上传头像图片 |
| `usePersonas()` | Query | 全部用户角色 |
| `usePersona(id)` | Query | 单个用户角色 |
| `useCreatePersona()` | Mutation | 创建用户角色 |
| `useUpdatePersona()` | Mutation | 更新用户角色 |
| `useDeletePersona()` | Mutation | 删除用户角色 |
| `useCharacterGroups()` | Query | 角色分组 |
| `usePersonaGroups()` | Query | 用户角色分组 |

### 预设 hook(`use-presets.ts`)

| Hook | 类型 | 说明 |
| ------------------------------ | -------- | ---------------------------------------------------------- |
| `usePresets()` | Query | 全部预设 |
| `usePresetFull(id)` | Query | 一个预设及其段落、分组和变量 |
| `useDefaultPreset()` | Query | 默认预设 |
| `useUpdatePreset()` | Mutation | 更新预设 |
| `useDeletePreset()` | Mutation | 删除预设 |
| `useDuplicatePreset()` | Mutation | 复制预设 |
| `useSetDefaultPreset()` | Mutation | 将预设设为默认 |
| `useCreateSection()` | Mutation | 创建提示词段落（更新、删除和排序 hook 位于同一文件） |
| `useCreateGroup()` | Mutation | 创建段落分组（更新和删除 hook 位于同一文件） |
| `useCreateVariable()` | Mutation | 创建预设变量，原称 choice block（更新、删除和排序 hook 位于同一文件） |

### 智能体 hook(`use-agents.ts`)

| Hook | 类型 | 说明 |
| -------------------- | -------- | ------------------------------- |
| `useAgentConfigs()` | Query | 全部智能体配置 |
| `useCreateAgent()` | Mutation | 创建自定义智能体 |
| `useUpdateAgent()` | Mutation | 更新智能体配置 |
| `useDeleteAgent()` | Mutation | 删除智能体 |

### 生成 hook(`use-generate.ts`)

最复杂的一个 hook，返回 `{ generate, retryAgents }`。

`generate(params)` 接收一个选项对象，字段包括 `chatId`、`connectionId`、`userMessage`、`regenerateMessageId`、`continueMessageId`、`impersonate` 和 `attachments`。如果该聊天已有生成在进行中，它返回 `false`。流程如下：

1. 在 `chat.store.ts` 里设置流式输出状态。
2. 把生成请求发到 `/api/generate`。
3. 解析 SSE 事件，例如 `token`、`agent_start`、`agent_result`、`agent_error`、`thinking`、`tool_call`、`game_state`、`game_state_patch`、`text_rewrite`、`scene_created`、`done` 和 `error`。
4. 用新消息更新 React Query 缓存。
5. 把思考气泡和调试信息写进智能体 store。
6. 用 toast 通知处理错误。

### 其他 hook

`src/hooks/` 文件夹里还有很多针对具体功能的 hook。举一些有代表性的：

| 文件 | 用途 |
| ------------------------------ | ----------------------------------------- |
| `use-connections.ts` | API 连接的增删改查和测试 |
| `use-lorebooks.ts` | 世界书和条目的增删改查 |
| `use-scene.ts` | 场景的规划、创建和收尾 |
| `use-encounter.ts` | 遭遇战的初始化、行动和摘要 |
| `use-autonomous-messaging.ts` | 自主消息的轮询和排期 |
| `use-idle-detection.ts` | 10 分钟无操作检测 |
| `use-background-autonomous.ts` | 对非活跃聊天的后台轮询 |
| `use-translate.ts` | 文本翻译 |
| `use-apply-regex.ts` | 对消息执行正则脚本 |
| `use-custom-tools.ts` | 自定义工具的增删改查、排序和批量启停 |
| `use-knowledge-sources.ts` | 知识源管理 |
| `use-gallery.ts` | 聊天图库图片 |
| `use-chat-folders.ts` | 聊天文件夹的增删改查和排序 |
| `use-regex-scripts.ts` | 正则脚本的增删改查、重新排序和批量启停 |
| `use-haptic.ts` | 触觉设备的连接和指令 |

## 组件指南

### 聊天系统（`components/chat/`）

聊天系统是最大的功能区。`ChatArea.tsx` 懒加载三个渲染界面：Conversation、Roleplay 和 Game Mode。

#### Conversation 模式（`ChatConversationSurface.tsx`）

即时通讯风格的聊天。默认的经典消息样式把所有消息连同头像都排在左侧；气泡样式则是用户消息在右，assistant 在左。功能包括：

- 无限滚动分页（往上滚就加载更早的消息）。
- 单条消息的操作：编辑、复制、重新生成、删除、分支、查看提示词。
- 支持附件（图片和文件）。
- 表情和 GIF 选择器。
- 斜杠命令。
- 新消息的提示音。
- 每个聊天各自保留草稿。

#### Roleplay 模式（`ChatRoleplaySurface.tsx`）

暗色、沉浸式的 RPG 风格界面。Conversation 的功能它全都有，另外还有：

- 角色立绘，表情由表情智能体驱动切换。
- Roleplay HUD，显示世界状态（时间、地点、天气、在场角色）。
- 天气特效（与场景天气匹配的粒子浮层）。
- echo chamber 面板（模拟观众反应）。
- 带回合制行动系统的遭遇战。
- 显示已激活世界书条目的世界书信息面板。
- 用于分支迷你角色扮演的场景系统。
- 带交叉淡入淡出过渡的背景图。

#### Game Mode(`GameSurface.tsx`)

AI 游戏主持人（GM）界面。它不在 chat 文件夹里，而是位于 `components/game/GameSurface.tsx`。当聊天模式为 `game` 时，`ChatArea.tsx` 会渲染它。它读取专用的游戏 store(`game-mode.store.ts`、`game-asset.store.ts`、`game-state.store.ts`)，并通过 `use-game.ts` 和 `use-game-storyboards.ts` 里的 hook 驱动会话、掷骰、技能检定、地图和回合分镜。

#### 关键组件

- `ChatArea.tsx`：中枢调度者。它获取全部数据（消息、角色、用户角色），构建角色映射表，判定聊天模式，然后渲染对应界面。
- `ChatMessage.tsx`：渲染单条消息，含 Markdown、备选回复导航、编辑和操作菜单。它使用非受控的 `EditTextarea` 子组件，避免编辑过程中反复重渲染。
- `ChatInput.tsx`：用户输入，含自动调整高度、草稿保留、斜杠命令补全、附件处理，以及表情或 GIF 插入。

### 编辑器组件

每类资源都有一个整页编辑器，会顶掉聊天区域：

| 编辑器 | 文件 | 管理内容 |
| ----------------- | --------------------------------------------- | ------------------------------------------------------------------------------- |
| 卡片编辑器 | `components/cards/CardEditorScreen.tsx` | 角色和用户角色卡：字段、头像、图片、属性、版本、元数据 |
| 世界书编辑器 | `components/lorebooks/LorebookEditor.tsx` | 世界书元数据，以及带关键词、激活规则和注入设置的条目 |
| 预设编辑器 | `components/presets/PresetEditor.tsx` | 提示词段落、分组、标记、生成参数、choice block |
| 连接编辑器 | `components/connections/ConnectionEditor.tsx` | API 服务商、基础 URL、模型、上下文窗口、各种开关 |
| 智能体编辑器 | `components/agents/AgentEditor.tsx` | 智能体提示词模板、阶段、连接、工具、设置 |

**角色和用户角色共用一个卡片编辑器。** `AppShell` 挂载 `CardEditorScreen`，传入 `library`（`character` 或 `persona`）和卡片 id，以 `${library}:${id}` 为 key，所以打开另一张卡会挂载新的界面。界面承载两个库共用的部分：统一的卡片读取（`useCharacter`）、草稿会话（`useCardEditorSession`）、写锁（`useCardWriteLock`）、未保存改动状态和卸载警告、离开时保存、保存状态，以及 Prof. Mari 的字段审查。库各自不同的行为（保存规则、头像、删除、菜单、窗口和显示哪些区域）由各自的卡片操作 hook 提供，即 `characters/use-character-card-actions.tsx` 或 `personas/use-persona-card-actions.tsx`，遵循 `cards/card-editor-actions.ts` 中的契约。界面每次渲染都调用这两个 hook，当前未打开的库对应的 hook 收到 `id: null` 并保持空闲。区域本身是共用的 `components/cards/Card*Section.tsx` 组件，以 `library` 和 `cardId` 为 props。两个库都应遵守的规则要放在界面或共享区域里，不要放在其中一个 hook 里。

### 窗口系统（`components/modals/`）

窗口由 `components/layout/ModalRenderer.tsx` 渲染。它读取 `ui.store.modal`，在 `Suspense` 内渲染对应组件。窗口组件都放在 `components/modals/` 下。

现有的窗口类型包括（下表只是举例，并非全部）：

| 类型 | 组件 | 用途 |
| -------------------------- | ----------------------------- | ------------------------------------------ |
| `create-character` | `CreateCharacterModal` | 快速创建角色（名称和头像） |
| `create-connection` | `CreateConnectionModal` | 快速创建连接 |
| `create-persona` | `CreatePersonaModal` | 快速创建用户角色 |
| `create-lorebook` | `CreateLorebookModal` | 快速创建世界书 |
| `create-preset` | `CreatePresetModal` | 快速创建预设 |
| `import-character` | `ImportCharacterModal` | 导入 JSON、PNG、CharX、Marinara 或 ZIP |
| `import-connection` | `ImportConnectionModal` | 导入连接包 |
| `import-lorebook` | `ImportLorebookModal` | 从文件导入 |
| `import-preset` | `ImportPresetModal` | 从文件导入 |
| `import-persona` | `ImportPersonaModal` | 从文件导入 |
| `character-card-update` | `CharacterCardUpdateModal` | 审阅智能体提议的角色卡演进 |
| `agent-write-approval` | `AgentWriteApprovalModal` | 智能体写入的授权与审阅 |
| `docs-viewer` | `DocsViewerModal` | 应用内文档浏览器 |
| `st-bulk-import` | `STBulkImportModal` | 批量导入 SillyTavern 数据 |
| `about-me-viewer` | `AboutMeViewerModal` | 查看 Conversation 模式的 About Me |
| `scene-prompt-preferences` | `ScenePromptPreferencesModal` | 场景提示词偏好设置 |

窗口的通用写法：所有窗口都接收 `{ open, onClose }`，把内容包在 `Modal` 基础组件里，用 mutation 调 API，并根据 `mutation.isPending` 显示加载状态。

<a id="panel-system-componentspanels"></a>

### 面板系统（`components/panels/`）

面板在侧边栏中取代聊天列表，展示资源列表，支持搜索、排序和筛选。点击某个资源，会在中间区域打开它的完整编辑器。

面板要在两个地方注册：

1. `PANEL_CONFIG`（在 `panel-config.tsx` 中）：标题、图标、渐变色和帮助文字。
2. `RIGHT_PANELS`（`right-panel-panels.ts` 内）：组件映射表。

面板通过 `RightPanel` 内部一个 `useState` 中保存的 `mountedPanels` Set 保留状态。它记录访问过哪些面板。面板挂载后会留在 DOM 里，用 `display: none` 或 `aria-hidden` 隐藏，以保留状态。这个 Set 只属于某一次 `RightPanel` 挂载，因此重新挂载时（例如再次打开手机上的浮层），最初只包含当前面板。可以浮动的面板（`ui.store.ts` 中的 `FLOAT_PANEL_IDS`）在这种情况下也会保留状态：`PanelHome.tsx` 只渲染它一次，在侧边栏和它的窗口之间移动的只是 DOM 节点。

### UI 基础组件（`components/ui/`）

| 组件 | 说明 |
| ------------------ | --------------------------------------------------------------------- |
| `Modal` | 基础窗口，支持点击遮罩关闭、Esc 关闭、进出场动画。传入 `resizeKey` 后，它在电脑上可以通过边缘和角落调整大小（始终居中），并为每个键单独记住尺寸，存在专用的 store `modal-sizes.store.ts` 里 |
| `ColorPicker` | 纯色或渐变选择器，带预设色板 |
| `ExpandedTextarea` | 全屏 portal 浮层，用于编辑大段文本 |
| `EmojiPicker` | 可搜索的表情弹出框（portal 渲染） |
| `GifPicker` | 通过 Giphy API 搜索 GIF |
| `HelpTooltip` | 悬停图标，显示由 portal 定位的提示气泡 |
| `LibraryToolbar` | 所有资料库面板共用的工具栏 |
| `EditorHeader` | 整页编辑器共用的标题栏（见下文） |

所有 UI 组件都使用受控属性（value 加 onChange），浮层一律用 portal 渲染。

**资料库面板使用 `LibraryToolbar`。** 角色、用户角色、世界书、智能体、连接面板和 Presets 面板的各个选项卡都通过它显示顶部控件。顺序为：可选的资料库行（一个通栏按钮，或 Download 和 Open Library 两个按钮）、**Add**(添加)和旁边的 **Import**(导入)或 **Import / Export**(导入 / 导出)、带共用排序菜单和 `⋯` 菜单（选择和 `moreActions`）的搜索框、New Folder，以及通过 `children` 传入的面板筛选项。各行通过有类型的 props 传入，因此新增资料库面板也会使用相同的标记结构。需要新的控件时，请在这个组件上添加 prop，以便复用工具栏。

`LibraryToolbar.tsx` 还导出 `SegmentedButtons`，这是一个用 `|` 分隔的长条 `.mari-chrome-segmented` 按钮。它渲染下载 / 打开资料库两个按钮，以及 Presets 面板的**提示词** / **正则脚本** / **工具** / **方案**选项卡，让每个面板的顶行高度一致。它也渲染连接面板的选项卡。传入 `groupLabel` 会让该行带上 `role="group"`，`pressed` 则设置各个按钮的 `aria-pressed`。使用 `mode="tabs"` 时，该行是可用方向键操作的 `role="tablist"`，`pressed` 设置的是 `aria-selected`。`.mari-chrome-segmented` 设有 `flex-shrink: 0`，因此面板自身固定高度的 flex 滚动容器（如 Characters 中的容器）不会压缩这一行。

**整页编辑器使用 `EditorHeader`。** 它采用两种布局之一，显示返回按钮、图标块、名称、操作按钮和关闭按钮。带分区的编辑器使用 `EditorShell`（`EditorShell.tsx`），它把 `shell` 传给标题栏，并在侧边的面板里列出各分区，编辑器较窄时则放进抽屉。不在 shell 里时，手机上的操作按钮会独占一行。在手机上，Save 只显示图标。名称、图标块的内容和按钮都是插槽，因此每个编辑器都能保留自己的名称字段和控件。使用 `EditorSaveButton` 和 `EditorHeaderAction` 构建标题栏按钮：它们的标签始终同时用作提示文字和无障碍名称。需要扩展时在这里添加插槽或部件，不要在编辑器里单独手写标题栏。

### 该用哪个共享元素

自己写控件或辅助工具之前，先用这些共享实现：自己另写一份会错过共享版本上的修复。路径都在 `packages/client/src/` 下。

| 用途 | 使用 | 来自 |
| --- | --- | --- |
| 窗口，或手机上的底部面板 | `Modal`，按钮用 `footer` 传入 | `components/ui/Modal.tsx` |
| 确认、输入、警告或简短选择 | `showConfirmDialog`、`showPromptDialog`、`showAlertDialog`、`showChoiceDialog` | `lib/app-dialogs.ts` |
| 按钮或字段旁边的小菜单或小面板 | `Popover`，菜单行用 `MenuItems` | `components/ui/Popover.tsx` |
| 某一层的 Escape、外部点击和返回键 | `useDismiss` | `hooks/use-dismiss.ts` |
| 从固定列表中选一个值 | `Select`(见[选择器和下拉菜单](#pickers-and-dropdowns)) | `components/ui/Select.tsx` |
| 搜索框 | `SearchInput` | `components/ui/SearchInput.tsx` |
| 编辑器里带标题的字段区域 | `FieldGroup` | `components/ui/FieldGroup.tsx` |
| 从几个选项里选一个，显示成一排按钮 | `AgentSettingsSegmentedControl`(`variant="joined"` 时合并为一行带边框) | `components/chat/AgentSettingsControls.tsx` |
| 侧边栏的空列表 | `EmptyState` | `components/ui/EmptyState.tsx` |
| 资料库文件夹的标题行 | `LibraryFolderHeader` | `components/ui/LibraryFolderHeader.tsx` |
| 数字字段 | `DraftNumberInput`：保留输入的文字，在失去焦点或按 Enter 时提交 | `components/ui/DraftNumberInput.tsx` |
| 加载指示器 | `Spinner` | `components/ui/Spinner.tsx` |
| 侧边栏、面板或工具栏按钮 | `Button`，只有图标时用 `IconButton`，配合 `variant`（`primary`、`danger`、`card`、`chip`）和 `size`（`compact`、`small`、`icon`） | `components/ui/Button.tsx` |
| 同一套界面外壳里的文本字段 | `Input`（`compact` 用于较小的高度）和 `Textarea` | `components/ui/Input.tsx` |
| `Modal` 页脚或手机面板里的按钮 | `SHEET_BUTTON_PRIMARY`、`SHEET_BUTTON_SECONDARY`、`SHEET_BUTTON_DESTRUCTIVE`、`SHEET_BUTTON_QUIET` | `components/ui/neutral-surface-styles.ts` |
| 操作失败时的 toast | `toastError(error, fallback)` | `lib/error-text.ts` |
| 组件里的媒体查询 | `useMatchMedia`，配合 `PHONE_LAYOUT_QUERY` 这样的具名查询 | `hooks/use-match-media.ts` |
| 读取选中或拖入的文件 | `readBlobAsDataUrl` | `lib/read-file.ts` |

删除之前，用 `showConfirmDialog({ ..., tone: "destructive" })` 请求确认，绝不使用浏览器的 `confirm()`。

## API 客户端（`lib/api-client.ts`）

所有与服务器的通信都走 `api` 对象：

```typescript
import { api, ApiError } from "@/lib/api-client";
```

| 方法 | 签名 | 说明 |
| ------------------------------ | ------------------- | ------------------------------------- |
| `api.get<T>(path)` | `GET /api{path}` | 获取 JSON |
| `api.post<T>(path, body)` | `POST /api{path}` | 发送 JSON，接收 JSON |
| `api.put<T>(path, body)` | `PUT /api{path}` | 全量更新 |
| `api.patch<T>(path, body)` | `PATCH /api{path}` | 部分更新 |
| `api.delete(path)` | `DELETE /api{path}` | 删除资源 |
| `api.upload(path, FormData)` | `POST /api{path}` | Multipart 文件上传 |
| `api.download(path, filename)` | `GET /api{path}` | 下载并弹出另存为窗口 |
| `api.streamEvents(path, body)` | `POST /api{path}` | SSE 异步生成器（全部事件类型） |

出错时抛出 `ApiError`，它带有 `status` 和 `message` 属性。

<a id="pickers-and-dropdowns"></a>

## 选择器和下拉菜单

所有用于选择值的控件都会打开同一个共享选择窗口。要调整选择器的界面、行样式或宽度，只需修改下面的共享组件。不要使用原生 `<select>`，也不要自行绘制浮层列表。

| 层级 | 文件 | 职责 |
| --- | --- | --- |
| 窗口 | `components/ui/PickerWindow.tsx` | 在电脑上是字段旁边的浮层，宽度随行内容变化，至少与字段一样宽，最多 352 px；字段更宽时以字段宽度为上限。手机上会打开底部面板（`Modal`）。在另一个 `Modal` 内仍使用浮层，避免叠放两个面板。按 Escape 或返回键、点击外部、将字段滚出视野时会关闭。 |
| 行 | `components/ui/PickerParts.tsx` | `PickRow`（图片、标题、可折成两行的副文本、徽章和勾选标记或复选框）、`PickerSearch`、文件夹标题和 `usePickerKeyboard`（方向键和 Enter）。 |
| 列表 | `components/ui/PickerFolderList.tsx` | 主体内容，包括搜索框、按库文件夹或 `group` 分组的行、单选或多选，以及每个文件夹的“Add all”。 |
| 字段 | `components/ui/Select.tsx` | `Select` 从固定列表中选一个值，替代原生 `<select>`。它用组合框按钮打开，从 `SELECT_SEARCH_MIN` 个选项起提供搜索，字段关闭时支持方向键和键入前缀查找。 |
|  | `components/ui/PickerField.tsx` | `PickerField`（单项选择，包含 None 行和文件夹）、`PickerListField`／`PickerListWindow`（选择多项，所选项列在字段下方并带移除按钮）以及 `useFieldWindow`（维护打开状态，关闭时把焦点还给字段）。 |
|  | `components/ui/LibraryPickers.tsx`, `components/characters/CharacterSelect.tsx` | 基于上述组件构建的预设、世界书、角色和用户角色字段。 |

添加选择器的方法：

- **从列表中选一个值：**使用 `Select`。传入 `label`，为字段命名并设置窗口标题。
- **选择一个库项目**（带文件夹、图片和 None 行）：使用 `PickerField`，或 `LibraryPickers.tsx` 里对应的字段。
- **选择多个项目：**使用 `PickerListField`。按 Escape 或点击窗口外部可关闭窗口，选中项目时窗口保持打开。
- **非字段控件**（例如打开简短列表的“Link to Conversation”按钮）：用 `useFieldWindow` 管理打开状态和焦点，将 `PickerWindow` 锚定到按钮，窗口内使用 `PickerFolderList` 或多行 `PickRow`。

共用选择器暂未覆盖：连接和模型选择器（`ConnectionSelect`／`ModelPicker`，使用自己的窗口）和世界书条目的状态菜单（`LorebookEntryRow.tsx`，由它自己放置的菜单）。其他自带界面的控件不属于选择器：图标库（`StatIconPicker`）、标签自动补全、上下文菜单和操作菜单。

**测试。** `Select` 的触发按钮带有 `role="combobox"`，所选值保存在 `data-value` 中，窗口是由字段标签命名的 `dialog`。列表行带有 `data-pick-row`。单选时，所选行带有 `aria-current="true"`；多选行带有 `aria-pressed`。`e2e/select-field.ts` 提供 `chooseOption` 和 `pickerLabels`，取代 Playwright 在旧原生下拉框上使用的 `selectOption`。

## 样式系统

### Tailwind CSS v4

项目使用 Tailwind CSS v4 和 `@tailwindcss/vite` 插件（不需要 PostCSS 配置）。主题 token 从 `globals.css` 里的 CSS 自定义属性映射而来：

```css
@theme {
  --color-primary: var(--primary);
  --color-background: var(--background);
  --color-border: var(--border);
  /* ... */
}
```

### 主题架构

`globals.css` 按带标签的段落组织，其中包括 Tailwind 的 `@theme` 映射、暗色主题变量、亮色主题覆盖、基础重置、自定义光标、滚动条、玻璃面板、发光工具类、UI 组件和关键帧动画。其余段落涵盖 Professor Mari、浮动窗口和抽屉、菜单、面板与编辑器的共用部件、聊天动画、分模式的聊天样式、响应式规则、导入的 SillyTavern 主题、无障碍规则、性能提示、显示大小和 Game Mode。

### 自定义主题

自定义主题可以自己做。主题定义存在 Marinara 服务器上，并在已连接的各台设备之间同步，当前启用的自定义主题也一并共享。CSS 由 `CustomThemeInjector.tsx` 以 `style` 标签的形式注入。

同步的主题 CSS 可以用 `--marinara-theme-accent-pulse: enabled` 调用内置的 Accent Pulse 引擎。如果希望脉冲效果使用某个指定的主题强调色，而不是当前 Appearance 里的强调色，再加上 `--marinara-theme-accent-pulse-source: #a78bfa`(也可以是渐变)。

### Personal Extensions

Personal Extensions(个人扩展) 是存在服务器上、按精确哈希审批的沙箱代码。Addons 界面使用 `use-personal-extensions.ts`；`PersonalExtensionInjector.tsx` 把已审批的 Browser 代码托管在一个专用 Worker 中，该 Worker 位于不透明来源的沙箱 iframe 内，并由它中转不可变的当前聊天上下文快照。上下文字段始终存在；不在活动聊天中时，`chatId` 和 `characterId` 为 `null`，`characterIds` 为空。要访问当前角色卡和所选用户角色的受限字段，需要单独声明、且与哈希绑定的权限。服务器端扩展在独立的 Node 进程里运行，外面套 macOS Seatbelt 或 Linux Bubblewrap；两种后端都不可用时直接拒绝运行。使用外部来源需要开启 `.env` 门禁，并在列出、审批和运行三个边界上都完成 Danger Zone 的确认。

改动这个功能之前请先看[个人扩展架构](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/personal-extensions.md)。

## 共享包（`packages/shared`）

前端从 `@marinara-engine/shared` 导入类型、schema 和常量。

### 常量

`packages/shared/src/constants/` 里的关键文件：

- `defaults.ts`：导出 `APP_VERSION`、`PROFESSOR_MARI_ID`、`DEFAULT_CONNECTION_ID`、`DEFAULT_GENERATION_PARAMS`、`MAX_FILE_SIZES` 和 `LIMITS` 等。版本号以这里为准，默认生成设置也在这里。
- `providers.ts`：导出 `PROVIDERS`，即各 API 服务商的配置（OpenAI、Anthropic、Google 等），含 URL 和鉴权方式。
- `model-lists.ts`：各服务商的静态模型目录，另有用于图像生成服务商的 `IMAGE_GENERATION_SOURCES`。
- `agent-prompts.ts`：仅基础版的摘要提示词和 secret plot 提示词，以及对已安装智能体包所提供提示词的运行时查找。

### Schema(Zod)

所有输入校验都使用 `packages/shared/src/schemas/` 下的 Zod schema。代表性文件：

| Schema 文件 | 涵盖实体 |
| ----------------------- | ------------------------------------------------------------------ |
| `agent.schema.ts` | AgentConfig 的创建与更新、智能体阶段、结果类型 |
| `character.schema.ts` | 角色卡、兼容性元数据、character book、分组 |
| `chat.schema.ts` | 聊天创建、消息创建、生成请求 |
| `connection.schema.ts` | API 连接的创建与更新 |
| `custom-tool.schema.ts` | 自定义工具定义 |
| `lorebook.schema.ts` | 世界书与条目的创建/更新、激活条件、日程 |
| `prompt.schema.ts` | 预设、段落、分组、choice block、生成参数 |
| `regex.schema.ts` | 正则脚本的创建与更新 |
| `personal-extension.schema.ts` | Personal Extension 的草稿、精确哈希审批、回滚和私有存储 |

这个文件夹里还有应用设置、聊天设置方案、Conversation 通话、自定义表情和贴纸、Noodle 以及主题的 schema。

### 类型

实体类型定义放在 `packages/shared/src/types/`。挑几个关键文件：

| 类型文件 | 主要接口 |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `agent.ts` | `AgentConfig`、`AgentResult`、`AgentContext`、`BUILT_IN_AGENTS`（工具类型在 `features/function-calls/tool-definitions.ts` 中） |
| `character.ts` | `Character`、`CharacterCardV2`、`CharacterData`、`RPGStatsConfig` |
| `chat.ts` | `Chat`、`ChatMetadata`、`Message`、`MessageExtra`、`GenerationInfo`、`StreamEvent` |
| `connection.ts` | `APIConnection`、`ModelInfo`、`ModelCapabilities`、`ConnectionTestResult` |
| `combat-encounter.ts` | `CombatPartyMember`、`CombatEnemy`、`CombatActionResult`、`EncounterSettings` |
| `game-state.ts` | `GameState`、`PresentCharacter`、`PlayerStats`、`QuestProgress`、`InventoryItem` |
| `lorebook.ts` | `Lorebook`、`LorebookEntry`、`ActivationCondition`、`LorebookSchedule`、`QuestData` |
| `persona.ts` | `Persona`、`PersonaStatsConfig` |
| `personal-extension.ts` | `PersonalExtension`、运行时元数据、修订版本、来源和服务器运行时状态 |
| `prompt.ts` | `PromptPreset`、`PromptSection`、`PromptGroup`、`ChoiceBlock`、`GenerationParameters` |
| `scene.ts` | `SceneMeta`、`SceneFullPlan` |
| `haptic.ts` | `HapticDevice`、`HapticStatus`、`HapticDeviceCommand` |

### 工具函数

| 文件 | 用途 |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `macro-engine.ts` | `resolveMacros(template, context)`：替换 `{{date}}`、`{{char}}`、`{{random}}`、`{{roll:2d6}}`、`{{getvar::name}}` 等宏 |
| `xml-wrapper.ts` | `nameToXmlTag()`：把显示名转成 XML 标签 slug(“World Info (Before)”变成“world_info_before”) |

## API 端点

服务器（`packages/server`）在 `/api` 下暴露 REST API。下面是高层次的全景图，不是完整清单。以 `packages/server/src/routes/index.ts` 和各个路由文件为准。那里还注册了以下前缀，但下文没有介绍：`/api/access`、`/api/admin`、`/api/android-auth`、`/api/audio`、`/api/builtin-embedding`、`/api/builtin-tts`、`/api/chat-insights`、`/api/connection-accounts`、`/api/csrf`、`/api/custom-agent-repositories`、`/api/decision`、`/api/desktop-channel`、`/api/docs`、`/api/gallery-descriptions`、`/api/library-folders`、`/api/local-models`、`/api/multiplayer`、`/api/notices`、`/api/notification-sound`、`/api/source-mode`、`/api/ui-languages` 和 `/api/utility-sidecar`。

### 核心资源

| 前缀 | 方法 | 说明 |
| -------------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| `/api/characters` | GET, POST, PATCH, DELETE | 角色的增删改查、分组、导出（JSON 或 PNG） |
| `/api/chats` | GET, POST, PATCH, DELETE | 聊天的增删改查、消息、元数据、连接与断开 |
| `/api/prompts` | GET, POST, PATCH, DELETE | 预设的增删改查、段落、分组、变量、导出 |
| `/api/connections` | GET, POST, PATCH, DELETE | API 连接的增删改查、复制、测试 |
| `/api/agents` | GET, POST, PATCH, DELETE | 智能体的增删改查、echo 消息、运行记录；内置智能体的开关走 `PUT /api/agents/toggle/:agentType` |
| `/api/lorebooks` | GET, POST, PATCH, DELETE | 世界书的增删改查、条目、导出 |
| `/api/custom-tools` | GET, POST, PUT, PATCH, DELETE | 自定义工具的增删改查、`PUT /reorder` 和 `PUT /enabled` |
| `/api/regex-scripts` | GET, POST, PUT, PATCH, DELETE | 正则脚本的增删改查、`PUT /reorder` 和 `PUT /enabled` |
| `/api/library-folders/regex` | GET, POST, PATCH, DELETE | 正则脚本文件夹的增删改查、暂停状态和 `POST /move` |
| `/api/library-folders/functions` | GET, POST, PATCH, DELETE | 自定义工具文件夹的增删改查、暂停状态和 `POST /move` |

`PUT /api/regex-scripts/enabled` 接收 `scriptIds` 和 `enabled`。如果任一 ID 不存在，它会返回 404，且不会更新任何脚本。正则脚本列表除了保存的 `enabled` 状态，还包含 `pausedByFolder`。`PUT /api/custom-tools/enabled` 以同样的方式处理 `toolIds`，自定义工具列表也包含 `pausedByFolder`。暂停文件夹中的工具不会提供给模型。

智能体的记忆工具走 `/api/agents/memory/:agentType/:chatId`，其中 `agentType` 是智能体类型字符串，`chatId` 是目标聊天的 id。

### 生成

| 端点 | 方法 | 说明 |
| ---------------------------- | ------ | ---------------------------------------------------- |
| `/api/generate` | POST | 主生成入口，SSE，带智能体流水线 |
| `/api/generate/retry-agents` | POST | 按调用方传入的智能体类型重试，SSE |

### 聊天功能

| 前缀 | 端点 | 说明 |
| ------------------------- | -------------------------------- | ---------------------------- |
| `/api/chat-folders` | 增删改查加重新排序 | 聊天文件夹管理 |
| `/api/conversation` | schedule, status, activity, autonomous | 自主消息系统 |
| `/api/scene` | create, plan, conclude | 场景分支 |
| `/api/encounter` | init, action, summary | 遭遇战 |
| `/api/translate` | POST | 文本翻译 |
| `/api/game` | 增删改查和各类动作 | Game Mode 的会话与状态 |
| `/api/game-assets` | 增删改查和上传 | 游戏素材 |
| `/api/game-rulesets` | 导入、schema、源文件、移除 | 导入的 Game Mode 规则集 |
| `/api/game-worlds` | 世界库增删改查和世界编辑 | 新游戏和地图包所用的世界库 |
| `/api/game-tile-packs` | 地块包，以及 `/creatures` 和 `/boards` | 地图、生物和战斗棋盘美术包 |
| `/api/turn-games` | catalog, state, start, move, resign | Conversation 桌面游戏（由软件包提供游戏） |
| `/api/conversation-calls` | 通话和会话路由（由 Conversation 通话包注册） | Conversation 语音通话 |

### 媒体与素材

| 前缀 | 说明 |
| ----------------------------- | ---------------------------- |
| `/api/avatars/file/:filename` | 头像图片服务 |
| `/api/backgrounds` | 背景的增删改查和上传 |
| `/api/sprites/:characterId` | 立绘表情管理 |
| `/api/fonts` | 自定义字体管理 |
| `/api/gallery/:chatId` | 单个聊天的图库图片 |
| `/api/global-gallery` | 全局图库图片 |
| `/api/tts` | 语音合成路由 |
| `/api/speech-to-text` | Speech to Text 服务器设置与测试 |
| `/api/avatar-models` | 虚拟形象智能体使用的 2D 和 3D 虚拟形象模型 |
| `/api/avatar-generation` | 根据立绘生成虚拟形象草稿 |
| `/api/avatar-classify` | 虚拟形象情绪分类器及其本地模型 |
| `/api/youtube` | YouTube DJ 路由 |
| `/api/custom-emojis` | 自定义表情素材 |
| `/api/custom-stickers` | 自定义贴纸素材 |
| `/api/gifs/search` | GIF 搜索（Giphy 代理） |

### 外部集成

| 前缀 | 说明 |
| ------------------------------- | ---------------------------- |
| `/api/bot-browser/chub/*` | Chub 角色搜索 |
| `/api/bot-browser/janny/*` | JannyAI 搜索 |
| `/api/bot-browser/pygmalion/*` | Pygmalion 搜索 |
| `/api/bot-browser/wyvern/*` | Wyvern 搜索 |
| `/api/bot-browser/datacat/*` | DataCat 搜索 |
| `/api/haptic/*` | 触觉设备控制 |
| `/api/spotify/*` | Spotify 鉴权和播放 |
| `/api/knowledge-sources` | 用于检索的知识库 |

### 系统

| 端点 | 说明 |
| ------------------------------- | --------------------------------------- |
| `/api/updates/check` | 对照 GitHub 发布版本检查；如果通过 Git 安装，也检查检出版本落后于更新频道多少 |
| `/api/updates/channel` | 更新频道、当前分支和频道列表 |
| `/api/updates/apply` | 应用更新 |
| `/api/backup` | 完整备份、导出、导入 |
| `/api/import/*` | SillyTavern 和 Marinara 档案导入 |
| `/api/admin/clear-all` | 清空全部数据 |
| `/api/themes` | 同步的自定义主题 |
| `/api/personal-extensions` | 沙箱扩展的策略、草稿、审批、运行时和私有存储 |
| `/api/app-settings` | 服务器端应用设置 |
| `/api/sidecar` | 本地模型运行时 |
| `/api/chat-presets` | 聊天设置方案（端点名沿用历史叫法） |
| `/api/connection-folders` | 连接文件夹 |
| `/api/prompt-overrides` | 内置提示词覆盖 |
| `/api/achievements` | 成就解锁 |
| `/api/capability-packages` | 智能体目录、安装、更新、更新日志和包素材 |
| `/api/noodle` | Noodle 社交时间线（由 Noodle 包注册） |
| `/api/professor-mari/workspace` | Professor Mari 工作区操作 |
| `/api/professor-mari/quick` | Professor Mari 快速回答，以及应用它们提出的修改 |

## PWA 支持

这个应用是渐进式 Web 应用：

- Manifest：`public/manifest.json`，应用名为“Marinara Engine”，显示模式为 standalone，暗色主题。
- 图标：64px 的 favicon、192px 和 512px 的 maskable 图标，以及一张启动画面 logo。
- Service worker：手写的 `public/sw.js`，在 `main.tsx` 中注册。在页面不能自己弹出通知的地方（Android 版 Chrome、iPhone 上已安装的应用），由它显示消息通知，并在点击通知时打开应用。它不缓存任何文件，也没有 `fetch` 处理函数。新版本不经询问直接接管，并删除 2.5.4 及更早版本在同一地址上的 Workbox worker 留下的缓存。
- 缓存：使用浏览器自己的缓存，遵循服务器 `platform/client-static-config.ts` 设置的响应头。`assets/` 下的文件名带有指纹，Professor Mari 的立绘包地址带有版本号，因此两者都保留一年。其他图片保留一天：替换后的图片会在更新后一天内显示。`index.html` 每次都会向服务器请求。
- 没有 worker 的地方：手机应用不包含这个文件，客户端在 Vite 开发服务器上不注册它，桌面应用的窗口没有 service worker(`desktop/preload.cjs`)。
- 保活：`lib/keep-alive.ts` 用 Web Locks API 加 BroadcastChannel 心跳，防止选项卡休眠。

### 版本错位检测

`App.tsx` 每 5 分钟轮询一次 `/api/health`。如果服务器版本与客户端缓存的版本不同，客户端会通过 `lib/browser-runtime.ts` 中的 `forceRefreshSpa` 刷新页面。该函数会注销 service worker 并清空缓存。

更新期间一直开着的选项卡，可能会用到新构建里已经没有的脚本；连不上服务器时，任何脚本都无法加载。这两种情况下，Vite 都会触发 `vite:preloadError`。同一文件中的 `registerPreloadErrorRecovery` 随后会请求 `/api/health`：

- 只要有响应，哪怕是错误，就说明脚本已经不存在。页面会重新加载一次，切换到新构建。
- 请求失败，或 5 秒内没有响应，就说明连不上服务器。这时页面不会重新加载，否则浏览器自己的错误页面会取代 Marinara。`App.tsx` 中的 `AppRecoveryBoundary` 会提示连不上服务器。页面每隔几秒再请求一次，服务器一有响应就重新加载。

## 智能体系统

智能体系统通过可配置的流水线加工 AI 回复。智能体分三个阶段运行：

1. 生成前：主 LLM 调用之前（比如注入上下文或检索知识）。
2. 并行：与主生成同时进行（比如echo chamber 或战斗）。
3. 后处理：主回复完成之后（比如润色文风或更新世界书）。

重试请求走 `/api/generate/retry-agents`，并显式带上 `agentTypes` 列表。像 **Re-run Trackers**(重跑追踪器) 这类范围较大的界面操作会传入全部活跃的追踪器类型，而单个小组件上的控件只传它自己对应的那个追踪器。

智能体的记忆工具，例如 Narrative Director 的 Secret Plot 面板，走 `/api/agents/memory/:agentType/:chatId`。这个路由适用于配置了按聊天存储记忆的智能体。在当前配置中，Secret Plot 的记忆存在 `director` 下，旧聊天用的 `secret-plot-driver` 仍然被接受。

### 官方可下载智能体

轻量版 Engine 出厂时运行时智能体注册表是空的。从公开的 [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) 目录安装的包，会在运行时提供经过校验的智能体清单、客户端/服务器功能入口和界面插槽。为了兼容，可用的定义依然通过 `BUILT_IN_AGENTS` 暴露，但它们来自安装的包，而不是内置实现。官方目录包含这些包：

| 智能体 | 阶段 | 作用 |
| ------------------------ | --------------- | ----------------------------------------------------------------- |
| `prose-guardian` | post_processing | 把关文字质量（防重复、少说多演） |
| `continuity` | post_processing | 发现前后矛盾，并可给出改写指引 |
| `director` | pre_generation | 注入叙事方向和可选的 Secret Plot 状态 |
| `echo-chamber` | parallel | 模拟观众反应 |
| `world-state` | post_processing | 从叙述里提取日期、时间、地点和天气 |
| `expression` | post_processing | 挑选角色立绘表情 |
| `quest` | post_processing | 追踪任务的创建、更新和完成 |
| `background` | post_processing | 挑选合适的背景图 |
| `character-tracker` | post_processing | 追踪角色的状态变化 |
| `persona-stats` | post_processing | 追踪玩家用户角色的属性变化 |
| `custom-tracker` | post_processing | 追踪自定义的结构化状态 |
| `inventory-tracker` | post_processing | 追踪货币、已装备物品和随身库存 |
| `quartermaster` | post_processing | 维护 Roleplay 人物卡、已装备的装备和服装 |
| `beholder` | post_processing | 追踪每个角色穿着和拿着什么，以及他们的伤势 |
| `relationship-tracker` | post_processing | 追踪角色和用户角色彼此之间的感情 |
| `memory-nag` | post_processing | 记住承诺之类的未了之事，并提醒模型 |
| `illustrator` | post_processing | 生成场景图像提示词和媒体请求 |
| `lorebook-keeper` | post_processing | 自动创建和更新世界书条目 |
| `card-evolution-auditor` | post_processing | 审查角色卡，给出演进建议 |
| `combat` | parallel | 追踪战斗回合、HP、先攻和结果 |
| `html` | post_processing | 改写完成的 Roleplay 回复，加入融入叙事的 HTML 视觉效果 |
| `spotify` | post_processing | 控制 Music DJ 播放（Spotify、YouTube 或本地音乐） |
| `knowledge-retrieval` | pre_generation | 从知识源检索上下文 |
| `knowledge-router` | pre_generation | 路由相关的世界书条目和知识条目 |
| `long-term-memory` | feature | 存储长期记忆并召回相关上下文 |
| `haptic` | post_processing | 发送触觉设备指令 |
| `cyoa` | post_processing | 生成选项提示 |
| `storyboard` | post_processing | 规划 Game 和 Roleplay 的静态或动画分镜 |
| `2d-avatars` | feature | 渲染带动画的 2D 立绘或网格角色虚拟形象 |
| `3d-avatars` | feature | 渲染带动画的 VRM、MMD PMX、GLB 和 FBX 3D 虚拟形象 |
| `conversation-calls` | feature | 添加 Conversation 语音/视频通话及相关设置 |
| `hierarchical-maps` | feature | 添加 Roleplay/Game 地图、空间上下文和移动 |
| `noodle` | feature | 在 Home 中添加本地 Noodle 社交动态 |
| `otome-forge` | feature | 在 Home 中添加 Otome Hearth，一款用角色打造的乙女游戏 |
| `saucelings` | feature | 在 Home 中添加 Saucelings，一只由角色照看的虚拟宠物 |
| `slurp2` | feature | 在 Home 中添加 Slurp，一个面向角色的私人创作者应用 |
| `story-writer` | feature | 在 Home 中添加 Story Writer，一个共同写书的工作区 |
| `gacha-forge` | feature | 在 Home 中添加扭蛋游戏模式 |
| `blackjack` | feature | 添加 Conversation 的二十一点牌桌 |
| `uno` | feature | 添加 Conversation 的 Last Card 牌桌 |
| `chess` | feature | 添加 Conversation 的国际象棋棋盘 |
| `poker` | feature | 添加 Conversation 的德州扑克牌桌 |
| `eightball` | feature | 添加 Conversation 的八球台球桌 |
| `tic-tac-toe` | feature | 添加 Conversation 的井字棋棋盘 |
| `rock-paper-scissors` | feature | 添加 Conversation 的石头剪刀布对局 |
| `wordle` | feature | 添加 Conversation 的每日 Five Letters 竞赛 |

目录中还有 `procedural-music`（post_processing），它自己创作配乐，氛围由 Music DJ 和 Game Mode 决定。

### 智能体结果类型

智能体产出带类型的结果，由前端负责处理。`packages/shared/src/types/agent.ts` 里的 `AgentResultType` 联合类型包括：

`game_state_update`、`text_rewrite`、`sprite_change`、`echo_message`、`quest_update`、`image_prompt`、`context_injection`、`continuity_check`、`director_event`、`lorebook_update`、`character_card_update`、`character_card_create`、`background_change`、`character_tracker_update`、`persona_stats_update`、`custom_tracker_update`、`inventory_tracker_update`、`spotify_control`、`youtube_control`、`local_music_control`、`haptic_command`、`cyoa_choices`、`secret_plot`、`game_master_narration`、`party_action`、`game_map_update`、`game_state_transition`、`prompt_patch`、`character_activity_update`、`frontend_theme_update`、`about_me_update` 和 `memory_nag`。

## 聊天模式

### Conversation 模式

与一个或多个 AI 角色的纯对话。角色可以有不同的在线状态（online、idle、do not disturb、offline），会影响回复的时机和风格。内置智能体是按聊天单独添加的，不是全局启用。

### Roleplay 模式

带世界状态追踪的沉浸式叙事体验：场景上下文（地点、时间、天气）、角色在场情况和心情、玩家属性、物品栏和任务、遭遇战、来自世界书的设定内容，以及立绘表情。

### Game Mode

由 AI 担任 GM 的会话，包含队伍成员、骰子、世界状态、素材、分镜、日志和结构化的会话生命周期。Game Mode 使用专门的 store 和路由来处理世界状态、素材、场景视频和分镜。面向使用者的流程见 [Game Mode：入门](../game/getting-started.md)。

## 开发

### 命令

安装依赖：

```bash
pnpm install
```

启动服务器和客户端，带热重载：

```bash
pnpm dev
```

只跑客户端开发服务器：

```bash
pnpm dev:client
```

只跑 API 服务器：

```bash
pnpm dev:server
```

运行基线校验（Prettier、ESLint、类型检查和生产构建；内存较少的机器设置 `MARINARA_CHECK_JOBS=1`）：

```bash
pnpm check
```

构建生产版本：

```bash
pnpm build
```

### 打包体积预算

- 主入口：最大 1 MB。
- 单个 chunk：最大 500 KiB。超过任一限制都会让构建失败（`vite.config.ts` 中的 `bundleBudget`）。
- Vendor 分包：react、tanstack、motion、zustand、icons、zod、3D 虚拟形象库、ui 和 misc。

### 路径别名

在 TypeScript 和 Vite 的配置里，`@/*` 都解析到 `./src/*`。

## 相关指南

- [架构地图（开发者）](architecture-map.md)
- [文件原生存储](file-storage.md)
