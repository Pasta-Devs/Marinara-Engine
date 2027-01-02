# 可选智能体包与能力包

状态：已在 v2.3.0 开发周期内实现，对应 issue #3612。当前 Capability API 是 `packages/shared/src/schemas/capability-package.schema.ts` 中的 `supportedCapabilityApi` 常量（核对此行时为 1.885）。以下版本章节不按数字顺序排列。

## 目标

Marinara Engine 的基础发行版不编译、也不附带任何可选的智能体实现和能力实现。全新安装的应用里没有任何可选包。从旧版本升级时，这套包机制引入之前就已具备的能力会全部保留。

官方目录、包源码、可复现的产物、校验脚本和贡献流程都放在 [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents)。安装后的产物存放在配置好的 Marinara 数据目录下面，这样应用更新就不会覆盖它们。

## 包模型

一个智能体包可以提供一个或多个声明式智能体，以及可选的受信任可执行能力：

- 服务器端入口点：路由、生命周期钩子、提示词提供方、结果处理器、存储迁移；
- 客户端入口点：面板、聊天界面、设置区块、设置向导中的选项、运行时显示内容，以及完整的 Game mode 界面；
- 共享的 JSON 结构定义和稳定的通信契约；
- 包自带的资源文件、文档和 Professor Mari 知识片段。

包面向的是带版本号的 Marinara 能力 API，不允许从引擎导入私有源码路径。

客户端入口点运行在 Engine 页面的内容安全策略（Content Security Policy）之下：它允许编译和运行 WebAssembly，但会拒绝 `eval()` 和 `new Function()`。使用 WebAssembly 的包要声明 Capability API 1.861，因为旧版 Engine 会拒绝 WebAssembly。

客户端的能力组件通过自身的 `lang`、`dir` 属性和 `capabilityProps.localization` 对象拿到 Engine 当前选中的界面语言。包自带的界面维护自己的语言文件，缺失时回退到包内的英文；Engine 不翻译包的提示词，也不翻译包自己写死的机器可读值。切换语言时复用现有的 `marinara-capability-props` 事件，已安装的界面无需重启 Engine 就能重新渲染。

### 共享的连接选择器

客户端的能力组件还会收到 `capabilityProps.ui.pickConnection(options)`。它会打开 Engine 自带的可搜索的已保存模型选择器，可按 `chat`、`image`、`video`、`audio`、`decision` 或 `all` 筛选。模型仍按所属账号分组，不可用的选项会说明其状态。

返回结果会区分明确的选择（`{ status: "selected", value }`，其中 `null` 表示调用方继承的或默认的选择）和取消（`{ status: "cancelled" }`）。打开或使用选择器不会保存包设置，不会更改聊天，也不会更改全局默认值。选定之后，这些操作由包自己负责。旧版 Engine 可能没有这个可选的界面方法，要先做特性检测。

公开的 TypeScript 类型、各个筛选值的含义、生命周期以及 Engine 组件的用法，见[共享选择器 API 与包示例](../../packages/shared/CONNECTION_PICKER.md)。包不得导入 Engine 私有的 React 组件，也不得只为了列出连接就另做一个选择器。

### 交付和缓存

已安装的包文件会带上强验证器，它们来自清单中每个文件的 SHA-256 哈希；Engine 每次读取时也会用这些值重新验证字节。客户端包(`/api/capability-packages/<id>/client`)和每个包资源都会始终重新验证(`no-cache` 加 `ETag`)。未变化的文件会返回 `304 Not Modified`，不会重新下载；重新发布的文件则会立即被取用。任何内容都不会以 `immutable` 方式提供：安装政策允许使用不同字节重新发布同一版本，因此包 URL 并不是内容寻址 URL。

Capability API 1.1 在服务器端的激活上下文里加了一层通用的运行时门面。包可以读取当前生效的智能体调试状态，也可以通过 Engine 的 Pino 日志器写日志，包括显式覆盖调试模式，全程不需要导入私有的日志模块或运行时配置模块。这层门面只暴露操作，不暴露 Engine 内部对象。

Capability API 1.2 加入了事务范围内的聊天/消息操作、范围收窄的聊天元数据写入和世界书条目存在性读取，以及空间快照兼容存储。包可以在一个 Engine 事务内校验领域数据的变更，并把元数据与所属消息、备选回复或空间快照一起原子提交，全程拿不到数据库句柄或数据表对象。回滚和历史存储兼容由 Engine 负责，校验和领域规则由包负责。同一套 API 还提供归一化后的聊天记录和角色记录、可用世界书条目的筛选、类 JSON 响应的解析，以及解析完成的语言模型调用。连接凭据、服务商实现、数据库句柄和存储对象始终只属于 Engine 内部。

### 宿主客户端命名空间

客户端状态和这些库都归 Engine 所有，智能体包的客户端直接使用它们，而不是把副本打包进去。打包的副本会保留自己独立的状态：曾经把 UI 设置 store 打包进去的包客户端，每次加载都会用旧版本的设置覆盖 Engine 的设置（Pasta-Devs/Marinara-Agents#1478），而每个打包进去的聊天 store 都停留在页面加载时打开的那个聊天上。

Engine 在导入第一个包客户端之前，会定义一个全局变量：

```ts
globalThis.__MARINARA_HOST__ = {
  version: 1,
  capabilityApi,
  stores,
  services,
  modules,
  queryClient,
  components,
  data,
  api,
};
```

这个属性不可写、不可配置，命名空间本身及其 `stores`、`services`、`modules`、`components` 和 `data` 对象都已冻结。包加载器（`useCapabilityClientModules`）在导入任何包客户端之前，会用 `import()` 加载 `lib/marinara-host.ts` 并等待 `ensureMarinaraHost()` 完成，所以包模块求值时命名空间已经完整。没有包客户端的 Engine 永远不会加载它。如果它加载失败（比如更新后残留了过期的 chunk），每个包会显示它原有的加载错误，Engine 的其余部分照常工作。TypeScript 类型是 `packages/client/src/lib/marinara-host-contract.ts` 里的 `MarinaraHostV1`，本页的各个列表也定义在那里。包构建会声明与之匹配的结构类型，而不是导入 Engine 源码。

| 成员 | 值 |
| --- | --- |
| `version` | `1`。只有命名空间发生不兼容的变化时才会改变。 |
| `capabilityApi` | Engine 的 `supportedCapabilityApi`，例如 `{ major: 1, minor: 341 }`。 |
| `stores` | 实时的 zustand store：`ui`、`chat`、`agent`、`sidecar`、`dialog`、`gallery`、`encounter`、`gameState` 和 `backfill`。`chat` 包含待处理空间过渡的状态切片。 |
| `services.tts` | `lib/tts-service.ts` 模块（`ttsService`、`playWhenAvailable` 等）。 |
| `services.audio` | 从 Capability API 1.381 起提供的 `lib/audio-service.ts` 模块：独立的音乐/音效播放器、共享素材清单和默认音乐选择；从 1.857 起还可注册由包提供的音乐来源。见[包音频](#package-audio)。 |
| `services.dialogs` | `lib/app-dialogs.ts` 模块（`showAlertDialog`、`showConfirmDialog`、`showPromptDialog`、`showChoiceDialog`）。 |
| `services.imageDownloads` | 从 Capability API 1.385 起提供图库现有的 `downloadUrlToDevice`、`shouldUseIosImageShare`、`prepareImageSave` 和 `savePreparedImageToDevice` 辅助函数。 |
| `modules` | 库模块，以裸模块说明符为键（见下文）。 |
| `queryClient` | Engine 渲染时使用的那一个 React Query `QueryClient`。 |
| `components.Modal` | Engine 的 `Modal`，带有它的覆盖层顺序、Escape 键和返回键处理。 |
| `components.Switch`, `components.Checkbox` | 从 Capability API 1.830 起提供 Engine 共用的开关和复选框，让包的外观与宿主应用一致。 |
| `components.Spinner` | 从 Capability API 1.830 起提供 Engine 共用的环形加载指示器。默认对屏幕阅读器隐藏，传入 `label` 后就会成为状态区域。 |
| `components.Tabs` | 从 Capability API 1.832 起提供 Engine 共用的标签栏。`variant="pill"` 是用于切换视图的分段控件；`variant="underline"` 是在面板或对话框内切换区块的文字标签。方向键、Home 和 End 可以在标签间移动。 |
| `components.SearchInput` | 从 Capability API 1.832 起提供 Engine 的搜索框。传入 `value`、`onChange` 和供屏幕阅读器使用的 `label`。搜索框有清除按钮，按 Escape 会先清除文字。`resultCount` 显示“4 found”，`busy` 显示加载指示器，`size="compact"` 适合紧凑的工具栏，`slashShortcut` 让“/”键可以聚焦搜索框。 |
| `components.showConfirmDialog` | 从 Capability API 1.830 起提供 Engine 的确认对话框，与 `services.dialogs.showConfirmDialog` 是同一个函数。 |
| `components.Select` | 从 Capability API 1.831 起提供 Engine 的下拉选择控件。传入 `value`（字符串或 `null`）、`options`（`{ value, label, description?, icon?, group?, disabledReason? }`）、`onChange(next)` 和 `label`。可选属性包括 `placeholder`、`disabled`、`id`、`title`、`aria-describedby`、`className`、`searchable` 和 `buttonRef`。它在桌面端打开浮层，在手机上打开面板，有八个及以上选项时可搜索。用它代替原生 `<select>`。 |
| `components.Popover` | 从 Capability API 1.836 起提供 Engine 的锚定浮层：传入 `open`、`onClose`、`anchorRef` 和内容；可选属性有 `side`（`top` / `bottom`）、`align`（`start` / `center` / `end`）、`gap`、`matchAnchorWidth`、`role`、`className` 和 `dismiss`（例如 `{ outsideClick: false }`）。空间不足时会翻转方向，并保持在窗口内。按 Escape、点击外部或返回时，会从最上层开始关闭，因此对话框内的浮层会先于对话框关闭。 |
| `components.CharacterSelect` | 从 Capability API 1.848 起提供 Engine 共用的角色和用户角色选择器（`kind` 为 `"character"` 或 `"persona"`，支持 `multiple`、`variant`、`value`、`onChange`、`exclude`、`allowNone`；`variant: "controlled"` 不带触发器，接受 `open`、`onOpenChange` 和 `anchorRef`）。在桌面端打开可搜索浮层，在手机上打开底部面板，带有头像和已选标签。 |
| `components.LorebookPickerField`, `components.LorebookListField`, `components.LorebookPickerWindow` | 从 Capability API 1.848 起提供 Engine 共用的单选和多选可搜索世界书选择器（支持文件夹的 `"Add all"` 和已保存的世界书组合）。 |
| `components.PickerField`, `components.PickerListField`, `components.PickerListWindow` | 从 Capability API 1.848 起提供 `LorebookPickerField` / `LorebookListField` 底层的通用可搜索选择器，适用于任何带文件夹或自定义的项目列表。 |
| `components.FloatingWindow` | 从 Capability API 1.848 起提供 Engine 共用的浮动窗口（`id`、`title`、`closeLabel`、`getDefaultLayout`、`children`），支持移动、调整大小、固定、锁定、最小化为气泡和弹出。 |
| `components.HelpTooltip` | 从 Capability API 1.851 起提供 Engine 的 `?` 帮助图标（`text`，以及可选的 `label`、`ariaLabel`、`side`、`wide`、`icon`）。悬停或轻点即可显示帮助内容；同一时间只会打开一个。 |
| `components.ContextMenu` | 从 Capability API 1.859 起提供 Engine 共用的右键菜单（`x`、`y`、`items`、`onClose`，以及可选的 `align`、`side`、`autoFocus`、`destructiveTone`、`zIndex`、`catchOutside`、`targetDocument`）。菜单的位置会限制在视口内，支持 `dividerBefore` 分区分隔线、键盘导航和移动端底部面板布局。 |
| `data.emojiCatalog` | `lib/emoji-catalog.generated.ts` 模块。 |
| `api` | `lib/api-client.ts` 模块（`api`、`ApiError`、`getApiErrorMessage` 等）。它的 `api.post` 还会在回合制游戏中的一步行动或认输保存结果后，刷新该聊天的消息。 |

包只有先检查过某个成员，才会读取它，例如 `const host = globalThis.__MARINARA_HOST__; if (host?.version === 1 && typeof host.stores?.ui?.getState === "function")`。
下载图片时，使用 `shouldUseIosImageShare()` 遵循图库的平台策略。在 iPhone 上，先在用户执行保存手势之前用 `prepareImageSave(url, filename)` 准备图片，再从该手势直接调用 `savePreparedImageToDevice(prepared)`。取消分享时不会显示错误；分享失败也不会改用 WebKit 下载预览。其他平台使用 `downloadUrlToDevice`。即使 Engine 服务器在 Docker 中运行，这些函数也会把图片保存到客户端设备。
命名空间只增不减：新成员会随一个 Capability API 次版本号一起加入，需要它的包就要求这个次版本号。为命名空间构建的包要求引入它的那个 Capability API 版本，所以旧版 Engine 永远不会安装它们，而是保留已有的版本。如果某个成员仍然缺失，包也绝不会回退到自己打包的有状态 Engine 服务副本：`ui` 和 `chat` store 会变成从不写入的只读副本，其他所有成员则提示该功能需要更新版本的 Marinara Engine。

**宿主模块。** `modules[specifier]` 是完整的模块命名空间，库有 `default` 时也包括它。客户端契约中的 `MARINARA_HOST_MODULE_IMPORTS` 把每个公开槽位映射到它导入的依赖。大多数槽位映射到同名依赖。稳定的 `framer-motion` 槽位映射到 `framer-motion-v13`（精确指定 Motion 13.5.1 的 npm 别名），可选的 `motion/react` 槽位则映射到 Engine 的主要依赖 `framer-motion` 14。包工具在导出清单和 TypeScript 路径中都使用这个映射；公开槽位名称不一定是实际依赖的名称。这些说明符是 `react`、`react/jsx-runtime`、`react-dom`、`react-dom/client`、`@tanstack/react-query`、`zustand`、`zustand/middleware`、`sonner`、`zod`、`i18next`、`react-i18next`、`framer-motion`、`motion/react`、`tailwind-merge` 和 `clsx`。包构建会把这些说明符解析为读取命名空间的垫片（shim），所以包用 Engine 唯一的那份 React 渲染，并共享它的 React Query 缓存和 toast 提示。

- 包绝不渲染 `<Toaster>`，也绝不创建 `QueryClient`。来自 `sonner` 的 `toast` 会显示在用户设定的提示位置。除非查询设置了自己的选项，否则沿用 Engine 的查询默认值（30 秒的 `staleTime`、重试一次、窗口获得焦点时不重新拉取）；包新建的查询键以包 ID 开头。
- 包在 `<I18nextProvider>` 内使用自己通过 `i18next.createInstance()` 创建的 i18next 实例。它绝不使用 `initReactI18next`、`setI18n` 或 `setDefaults`，因为这些会替换掉 Engine 的实例。宿主组件在该 provider 内仍会使用 Engine 的实例翻译自己的标签；包作为子节点传给它们的内容则保留包自己的实例。
- `lucide-react`、`chess.js`、`scheduler` 和 `@marinara-engine/shared` 不是宿主模块；包自行打包其中用到的部分。
- 包针对这些主版本构建：`react` 19、`react-dom` 19、`@tanstack/react-query` 5、`zustand` 5、`sonner` 2、`zod` 3、`i18next` 26、`react-i18next` 17、`framer-motion` 13、`motion` 14（`motion/react` 槽位）、`tailwind-merge` 3 和 `clsx` 2。替换现有公开槽位背后的主版本，需要升级 Capability API 的**主版本**。新增独立槽位属于增量变更：Capability API 1.377 添加 `motion/react`，不会改变 `framer-motion`。`scripts/regressions/marinara-host-namespace.regression.ts` 固定了每个槽位映射的依赖及其主版本。
- Engine 用原生 Zod 4 验证自身数据。现有包通过明确的兼容依赖 `zod-v3` 继续使用 Zod 3，客户端 `zod` 槽位和包的服务端导入都是如此，从而保留现有的记录、默认值和模块导出。这个别名通过 `patches/zod@3.25.76.patch` 带有经过审查、限制集合处理范围的安全补丁回移，并非原版 Zod 3。除这项已说明的安全修复外，旧包的验证器仍保留 Zod 3 的行为；核心升级不会把 Zod 4 的其他验证变化应用到它们。
- 已安装的包保留完整的 Motion 13 命名空间，不需要重新构建。选择 Motion 14 的包通过宿主垫片导入 `motion/react`，并声明要求 Capability API 1.377 或更新版本。旧宿主会拒绝这个声明，而不是悄悄用 Motion 13 替代。每棵动画树都应只使用一个版本：`AnimatePresence`、`MotionConfig`、`LayoutGroup`、Motion 值及其使用方必须来自同一槽位。两个版本的上下文不同，不提供上下文桥接。包视图挂载自己的 React 根节点，宿主的 `Modal` 则使用 CSS 动画。不要期待跨版本边界共享布局或入场、退场状态。

**包读取的 store 字段。** 已发布的包目前会读取下面这些字段。Engine 会保留每一个字段，删除或重命名其中任何一个都需要升级 Capability API 主版本（`MARINARA_HOST_STORE_FIELDS` 用 `Pick<>` 固定了它们）：

| Store | 字段 |
| --- | --- |
| `ui` | `achievementsEnabled`、`debugMode`、`includeReasoningInExports`、`enableStreaming`、`userStatus`、`enterToSendConvo`、`conversationCallVoiceVolume`、`conversationCallVoiceMuted`、`setConversationCallVoiceVolume`、`setConversationCallVoiceMuted`、`conversationTimeZone`、`noodleNavigation`、`setNoodleNavigation`、`noodleSelectedPersonaId`、`setNoodleSelectedPersonaId`、`reviewImagePromptsBeforeSend`、`musicPlayerEnabled`、`musicPlayerSource`、`sidebarOpen`、`setSidebarOpen`、`chatBackground`、`setChatBackground`、`characterDetailId`、`lorebookDetailId`、`presetDetailId`、`connectionDetailId`、`agentDetailId`、`toolDetailId`、`personaDetailId`、`regexDetailId`、`characterLibraryOpen`、`botBrowserOpen`、`gameAssetsBrowserOpen`、`modal`、`rightPanelOpen`、`closeModal`、`closeRightPanel`、`closeBotBrowser`、`closeAllDetails` |
| `chat` | `activeChatId`、`activeChat`、`isStreaming`、`streamingChatId`、`abortControllers`、`reset`、`pendingSpatialTransitions`、`setPendingSpatialTransition`、`clearPendingSpatialTransition`、`setPendingSpatialTransitionStatus` |
| `agent` | `setYoutubePlay`、`setPackageActivity`、`reset` |
| `sidecar` | `modelDownloaded`、`modelDisplayName`、`fetchStatus` |
| `dialog` | `dialog`、`openDialog`、`closeDialog` |
| `gallery` | `pinImage`、`pinVideo` |
| `encounter` | `reset` |
| `gameState` | `current`、`setGameState`、`reset` |
| `backfill` | `resetBackfill` |

**Engine 所有的浏览器存储。** 包可以读取下面这些键，但绝不写入或删除它们：`marinara-engine-ui`、`marinara-engine-ui:host`、`marinara-active-chat-id`、`marinara-input-drafts`(local storage 和 session storage)、`marinara-pending-spatial-transitions`、`marinara-pinned-gallery-images` 和 `marinara_sidecar_prompted`。包也绝不打开 IndexedDB 数据库 `marinara-tts-audio-cache`。要修改某项设置，包应调用 store 的 action，例如 `host.stores.ui.getState().setConversationCallVoiceMuted(true)`，由 Engine 负责保存。

**应用对话框。** Engine 把它的提醒、确认、输入和选择对话框渲染在最顶层，也就是命令栏所在的那一层，所以包打开的对话框会显示在包自己的覆盖层之上，并获得焦点。

**命名空间出现之前的包构建。** 它们打包了自己的一份版本为 74 的 UI store 副本，并只用这份副本认识的设置覆盖 `marinara-engine-ui`。Engine 还会把每次写入同时保存到仅供宿主使用的 `marinara-engine-ui:host` 副本；加载时，只要这份副本处于当前版本，Engine 就会忽略比自身版本旧的已存储数据。对于使用经典 JSX 运行时的已安装包，Engine 仍会设置 `globalThis.React` 和 `globalThis.ReactDOM`。

### Capability API 1.7 的聊天分支

Capability API 1.7 给 `CapabilityChatRecord` 增加了归一化的分支元数据：

```ts
branch: {
  title: string | null;
  parentChatId: string | null;
  parentMessageId: string | null;
  childMessageId: string | null;
} | null;
```

`title` 是持久化保存、去掉首尾空白后的分支名。根聊天返回 `null`。由 Engine 创建且可识别的分支会给出直接父聊天、分支来源的那条消息，以及复制出来的子消息。空分支的消息锚点为 null。旧版分支、元数据损坏的分支，以及导入进来、关系无从判断的群聊同级分支，血缘字段一律返回 null，Engine 不去推断历史关系。通用的导出/导入会省略父级 ID 和消息 ID，因为这些 ID 在不同安装之间并不相同。删除父级不会影响子级的血缘信息。

### Capability API 1.8 的 Game Experience

Capability API 1.8 增加了包提供的 Game Experience、每个 Game 回合的提示词上下文和资源写入。

包可以提供完整的 Game mode，而不仅是内置模式的附加功能。它声明 `game-surface` 槽位，并在创建游戏时从设置向导的 Experiences 区块中选择。选择会记录到游戏中，并在整个游戏生命周期内保持不变，因此不会在游戏进行途中切换 Experience。该界面会在共享旁白之上绘制自己的 HUD、菜单和战斗，并声明要替换哪些内置系统。没有声明的功能会保留内置实现，所以 Experience 只会退出自己确实实现的部分。可选的 `contributions.gameSurface.surfaceClass` 指定界面挂载期间由 Engine 应用到游戏区域的类名，让包的样式表能够调整在自身元素之外渲染的共享界面。

持有 `prompt-context` 权限的包可以向每个生成的 Game 回合的系统提示词贡献文本。拥有实时状态的包因此能让模型与玩家眼前的内容保持一致。贡献项还可以声明它替换了哪些内置游戏系统；Engine 随后会停止指示模型驱动这些系统。贡献项按回合收集，而且从不是必需项：没有返回内容的贡献项会被跳过；抛出错误或没有在截止时间内完成的贡献项会被记录并跳过，不会影响生成。

资源门面既提供读取方法，也提供写入方法，所以包的设置流程可以查找或创建玩家的用户角色及其世界书。存储、验证和身份信息仍由 Engine 管理；领域内容仍由包管理。

### Capability API 1.10 的包资源

Capability API 1.10 增加了包自有静态资源的通用交付方式。清单可以声明 `contributions.assets.paths`，即包内最多 256 个图像(`png`/`webp`/`gif`/`jpg`/`jpeg`)、JSON 以及自 1.345 起的音频(`ogg`/`mp3`/`wav`)文件的允许列表。Engine 通过 `/api/capability-packages/<id>/assets/<path>` 提供这些文件，并使用与浏览器标签图标完全相同的验证链：路径限制、`files[]` 中的哈希成员关系、被动内容类型允许列表，以及每次读取时重新验证完整性。架构会拒绝主动文档类型（SVG、HTML 和脚本）；每条声明路径都必须在 `files[]` 中固定哈希；包内的 `manifest.json` 即使声明了也绝不能提供。声明 `contributions.assets` 需要使用 `schemaVersion` 2 且 `capabilityApi` 不低于 1.10 的清单；v1 清单完全无法声明。资源始终会重新验证：与客户端包一样，它们带有基于清单哈希的强 `ETag`，未变化的重新验证会返回无响应体的 `304 Not Modified`。图块集只有在字节确实变化时才会重新下载。响应被有意设为永远不使用 `immutable`，因为安装政策允许使用不同字节重新发布同一版本，带版本的 URL 也不是内容寻址 URL。这样，`game-surface` Experience 就能随包提供真正的美术资源，而不必把它内联进客户端包。

违反规则的清单会在安装时被拒绝，并显示以下消息之一："A declared package asset must be listed in the package file manifest"、"contributions.assets requires schemaVersion 2 and capabilityApi 1.10 or newer"、针对其他文件类型路径的架构扩展名错误，或者，对于文件名仅大小写不同、会在不区分大小写的文件系统上合并成同一文件的压缩包，显示 "Package contains duplicate file" / "Package manifest declares files that collide on case-insensitive filesystems"。

为此，每个功能元素都会收到自己的身份信息：`capabilityProps.packageId` 和 `capabilityProps.packageVersion` 会和 `localization` 一起传入。客户端包可以据此把资源 URL 构造成 `/api/capability-packages/<packageId>/assets/<path>`，并可选择添加 `?v=<packageVersion>`，让版本升级清除所有中间缓存，不必重新获取已安装列表，也不必解析自己的导入 URL。

### Capability API 1.11 的 Experience 战斗接口

Capability API 1.11 向 `game-surface` 功能属性添加了战斗控制属性。内置战斗 UI 一挂载，`combatActive` 就变为 true；而 GM 的叙事场景状态 `chatMeta.gameActiveState` 会落后于切换，甚至可能在没有任何遭遇时显示 "combat"。`combatStyle` 会传递有效样式(`classic`、`tactical`，或自 1.878 起的 `narrated`)。`narrated` 游戏没有战斗 UI，因此 `combatActive` 在其中始终为 false，是否正在战斗由 GM 的场景状态说明；此时 `requestCombat()` 会直接开始战斗，不生成遭遇。`requestCombat()` 要求 Engine 通过与手动 Start combat 按钮完全相同的流程生成遭遇，只省略确认对话框，因为 Experience 自己的界面已经表达了意图。遭遇的内容仍由 Engine 的生成流程决定。包有意无法直接提供战斗人员或战斗状态，战斗仍归 Engine 管理。

`requestCombat()` 的身份稳定，在包路径上不会显示消息，并返回一个由 Experience 自行渲染反馈的代码：成功为 `"started"`；拒绝为 `"combat-active"`、`"pending"`（已有生成正在进行）、`"no-turn"`（GM 尚未写出回合）或 `"unavailable"`（已结束的会话或重放）。`combatPending` 和 `combatError` 会反映生成进度和失败，让包不会在生成失败后继续等待 `combatActive`。与 1.7 和 1.8 新增的功能一样，但不同于旧版本声明无法使用的 1.10 `contributions.assets`，无论包声明的 `capabilityApi` 是什么，这些属性都会提供给所有 `game-surface` 包。1.11 这个版本号只记录它们何时加入；依赖这些属性的包声明 1.11，旧版 Engine 就能明确拒绝它。

### Capability API 1.12：面向所属 Experience 的空间事件

Capability API 1.12 还会把空间功能事件发送给拥有游戏的 Experience 包。以前在 `marinara-capability-server-event` 窗口事件中只发送给 `hierarchical-maps` 的 `spatial_transition_committed`、`spatial_transition_rejected` 和无类型 `spatial_context_refresh` 提醒，现在还会把 `packageId` 设为聊天的 `gameExperienceId` 后再次发送。不同事件的载荷不同：已提交事件包含 `{ chatId, commandId, currentLocationId, definitionRevision, travel? }`；已拒绝事件包含 `{ chatId, commandId, code?, message? }`，因为移动没有发生，所以没有位置字段；刷新提醒包含 `data: null`。通过 `sendMessage` 的 `pendingSpatialTransition` 参数发送旅行命令的 Experience，可以在主机知道结果时立即确认或清除行程，不必根据之后的状态读取来推断。1.12 还补上了一个会影响 World Maps 自身的缺口：通过两个静默 HTTP 路径之一被拒绝的转换，也就是生成中流式输出前的所有者回合提交，或独立 REST 提交，以前完全不会产生事件。现在两者都会合成 `spatial_transition_rejected`，但仅限存在确定证据时，也就是出现 `already_applied` 以外的 `spatial_*` 错误代码。无法确定的失败，例如可能丢失成功提交响应的网络错误，会改为发送无类型 `spatial_context_refresh` 提醒，让监听器与服务器状态重新同步，而不是采用猜测的结果。已提交事件中 `travel.mode` 为 `"step_by_step"` 且 `complete: false`，表示行程仍在继续；请把待处理状态保留到完成事件。与 1.11 一样，无论声明的 `capabilityApi` 是什么，事件都会传递。只有包依赖这些事件时才声明 1.12。

### Capability API 1.13：临时折叠旁白

Capability API 1.13 向 `game-surface` 包传给 `setExperienceChrome` 的 chrome 声明中添加了 `requestsCollapsedNarration`。标记为 true 时，Game mode 的旁白框会折叠成细窄手柄，让 Experience 可以为过场动画或全屏演出腾出屏幕。

这个标记是请求，不是保存的偏好设置。玩家自己的折叠设置绝不会被写入，并且只有 Experience 是当前界面时才会接受该标记。移除标记或不再作为当前界面，旁白框就会回到玩家选择的状态。这就是“结束后总会重新打开”的保证；包有意无法永久保存折叠状态。

Engine 的安全规则优先于请求。只要屏幕上显示玩家文本输入框，旁白框就会强制展开，包括场景刚开始、尚无任何分段时，因为这个输入框是进行回合的唯一方式，能隐藏它的包可能会让玩家永远卡住。在分段推进控件上方，旁白框可以保持收起：手柄会留在屏幕上，只要还有旁白没读完，或存在待处理的场景分析、生成或战斗生成重试，就会显示注意提示。玩家在请求期间手动展开旁白框后，它会保持打开，直到请求结束。与 1.11 和 1.12 一样，无论声明的 `capabilityApi` 是什么，该字段都会生效。1.13 这个版本号只记录该字段何时加入，因此依赖它的包声明 1.13。

### Capability API 1.14：追踪器界面与智能体生命周期

Capability API 1.14 为具有客户端入口、处于活动且已启用状态的 Roleplay 智能体包增加两个 `contributions.slots` 值：

- `roleplay-tracker` 将包的 `toolbar` 视图挂载到 Roleplay HUD。属性包括 `chatId`、`chatMode`、`mobileCompact`、宿主的 `toolbarButtonClass`、`onRerunTracker`、`trackerRetryBusy`、`lockMode` 和 `onToggleLockMode`。回调是可选的，使用前请检查是否存在。
- `chat-activity`(Capability API 1.820) 将包的 `activity` 视图挂载到聊天的智能体活动面板。见 [Capability API 1.820](#capability-api-1820-showing-a-package-in-agent-activity)。
- `tracker-panel` 将包的 `tracker` 视图挂载到现有 Tracker panel，传入 `chatId`、`chatMode` 和 `detached`。请复用宿主界面，不要另开第二个面板。两个插槽还会收到普通的功能身份和本地化属性。

提示词上下文贡献仍通过 `api.registerPromptContext` 注册，需要 `prompt-context` 权限。请求现在公开 `targetCharacterIds`、`personaId` 和 `placedAgentTypes`(为兼容而设为可选)。`placedAgentTypes` 告知预设已经放置哪些智能体数据区段，避免重复上下文。宿主在 `packageBlocks` 中保留各贡献的包身份，以便把包文本放入对应智能体区段。返回按受众区分的文本时，应遵守传入的目标角色 ID。从 Capability API 1.849 起，`api.registerPromptContext(contributor, { timeoutMs })` 可以请求比默认 2 秒更长的时限，最长 5 秒（见 [Capability API 1.849](#capability-api-1849-lorebook-management-for-packages)）。从 1.849 起，重新生成或切换备选回复时，请求还会携带 `regenerateMessageId`，即正在被替换的那条消息。Engine 自身的世界书扫描会排除它以及它之后的所有消息，因此读取聊天的贡献者也应该这样做。当聊天添加了 World Maps 且其地图属于当前聊天模式时，请求还会携带 `currentLocation` 字段（`locationId`、路径面包屑 `path` 和关联的 `lorebookEntryIds`）。认领世界书的包应自行注入这些关联条目，因为认领也会让 Engine 自己的扫描跳过它们。Peek prompt 的实时预览和试运行（dry run）也会调用贡献者，并传入 `preview: true`：此时应返回相同的文本，但不要记录任何状态。

服务端入口也可通过 `api.registerService("agent-runtime:<package-id>", service)` 注册自身的后处理生命周期服务。它需要 `agent-runtime` 权限；以其他包 ID 注册会被拒绝。可选钩子如下：

```ts
const cleanup = api.registerService(`agent-runtime:${packageId}`, {
  prepareContext({ agent, context }) {
    // Return small, JSON-serializable context for this agent, or nothing.
    return { chatId: context.chatId };
  },
  finalizeResult({ agent, context, preparedContext, result }) {
    // Validate or enrich the result before the host publishes/applies it.
    return result;
  },
});
// Return cleanup from activate(), or include it in the activation cleanup.
```

`prepareContext` 在后处理之前运行；其非 null 结果限定于该智能体，并以序列化的运行时上下文加入提示词。`finalizeResult` 收到该值和生成结果，返回 `AgentResult`。生成和手动重试路径会推迟发布结果，直到最终处理完成。每个异步钩子的时限为两秒：准备失败会记录并跳过，最终处理失败则将结果变为失败，避免应用未经验证的输出。这些是短时宿主生命周期钩子，不适合再加一次缓慢的模型调用。

这些新增项没有逐字段的 1.14 版本门槛。包可检测可选属性并在旧 Engine 上降级，但若插槽、放置或生命周期行为是必需的，就必须在 v2 清单中声明 `capabilityApi: { major: 1, minor: 14 }`，使旧 Engine 明确拒绝安装。

### Capability API 1.15：当前嵌入配置

`api.runtime.resolveEmbeddings()` 使用包当前的智能体连接配置，返回新的 `Promise<CapabilityEmbeddingHost>`。应在开始嵌入操作时调用，而不要缓存 `api.runtime.embeddings`：后者是激活时的快照，未重新激活就不会跟随后来的连接变化。

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const vectors = await embeddings.embed(texts, signal);
// Store/compare embeddings.spaceId with persisted vectors; do not mix embedding spaces.
```

返回的宿主具有 `spaceId`、`label` 和 `embed(texts, signal?, inputType?)`(输入类型见 Capability API 1.68)。解析使用已配置的嵌入源；没有可用源或配置解析失败时，回退到内置本地 MiniLM 嵌入器。`embed` 可以返回 `null`；空批次、超过 128 段文本或合计超过 200,000 字符都会被拒绝。新宿主不会重新嵌入现有向量，因此包必须先处理 `spaceId` 变化，再将新向量与已存向量比较。

当前 Engine 无论包声明何种 API 版本都会公开此方法。若必须跟随连接变化，请声明 API 1.15。特意支持旧 Engine 的包可以检查 `typeof api.runtime.resolveEmbeddings === "function"`，并接受激活时快照的限制，回退到 `api.runtime.embeddings`。

### Capability API 1.16：包声明的 Game Master 动词

Capability API 1.16 允许 Experience 包声明一份简短且封闭的具名 Game Master 动作列表，即动词。Engine 将其渲染到 GM 格式提醒中，从完成的叙述里读回，再代表包执行。整个过程不运行任何包服务端代码，因此只有 `agents` 和 `client` 入口的 `game-surface` Experience 也能让 GM 用文字改变世界。

整项功能都已实现：包括模式、保留名称与键归属规则、表读取、提示词渲染和执行器。包只要提供表并拥有 `chat-write`，其绑定聊天的每个 Game 回合都会在 GM 提醒中显示动词，GM 使用时就执行。未绑定包的聊天，或包未声明表的聊天，解析零个动词，回合与该功能出现之前的回合逐字节一致。

包以 `gm-verbs.json` 声明表，像其他资源一样列入 `contributions.assets.paths`，并在 `files[]` 固定哈希。通过保留文件名发现资源是一项新约定：Engine 通过清单声明的路径（`entrypoints`、图标路径、资源路径）查找包处理流程中的其他文件，不会按文件内容查找。把表作为资源提供有两个后果。首先，只放进 `files[]` 却未列入 `contributions.assets.paths` 的文件，不会触发问题报告，安装和目录构建都会成功，包只是没有动词，任何地方都没有诊断。其次，资源路由不做特权访问检查，声明的表会在 `/api/capability-packages/<id>/assets/gm-verbs.json` 无保护地提供，因此绝不能包含敏感内容。与 1.11 到 1.13 一样，无需声明版本：旧 Engine 将其当普通 JSON 资源忽略，因此包可以提供表，同时仍能安装在旧版 Engine 上。只有必须运行这些动词时才声明 `capabilityApi` 1.16；声明后，所有早于 1.16 的 Engine 都会拒绝安装。

文档形如 `{ "schemaVersion": 1, "verbs": [ … ] }`，包含一至十六个动词。每个动词都严格验证，Engine 会拒绝包含未知键的动词，而不是忽略该键。与 `schemaVersion` 和 `verbs` 并列的未知字段则在两个场合有意采用不同处理：Engine 自身读取时将其剥离，因此新 Engine 的表仍能提供当前版本理解的动词；编写工具使用的共享文档模式则严格拒绝。因此，编写时的模式验证比 Engine 运行时更严格，这有助于编写表：

```json
{
  "schemaVersion": 1,
  "verbs": [
    {
      "name": "weather",
      "description": "Set the sky when the weather visibly changes.",
      "effect": "state",
      "metadataKey": "pixelforgeWeather",
      "args": [
        { "name": "word", "type": "string", "enum": ["fair", "overcast", "rain", "storm", "snow"] },
        { "name": "intensity", "type": "string", "enum": ["light", "heavy"], "optional": true }
      ]
    }
  ]
}
```

动词名必须符合 `[a-z][a-z0-9_]*`，最多 32 字符，不能使用 Engine 自身的 GM 方括号标签。检查不区分字母大小写，因为提醒中 `[Note:` 和 `[Book:` 首字母大写，而解析正则不区分大小写，小写 `note` 也会取代日志标签。保留集取自 GM 和队伍提醒的所有分支能渲染的标签，以及从完成回合读取标签的五个叙述解析器：客户端标签解析器、客户端叙述格式器、服务端片段编辑器、侧车场景分析器，以及生成路由的对话改写器。解析器能识别的标签比任何提醒能渲染的都多，包括对话标记 `main`、`side`、`extra`、`action`、`thought`、`whisper`，以及仅叙述格式器匹配的 QTE 对 `qte_bonus` / `qte_result`。这些只有解析器会识别的标签，正是需要用回归测试固定保留集的原因：名为 `whisper` 的动词会在保存前删去对话行中的 `[whisper:Tam]`，使该行永久不再被视为对话行。回归测试也会检查提取名称的代码。提供独有名称的解析器——标签解析器的 `party-chat` / `party-turn` 和格式器的 QTE 对——必须持续提供它们；某个来源悄然退出扫描会导致构建失败，而非缩小保留集。其余三个即使没有独有名称也继续扫描，以捕获最先出现在其中的新标签。但固定检查不保证完备：扫描范围之外的文件新增标签，或提取器无法读取的写法，仍会漏掉，因此要把每个新解析器加入扫描范围。`action`、`state`、`status`、`note` 这些普通词也是内置标签，所以普通动词名被拒绝通常是该规则，而不是拼写错误。`description` 为 1–200 字符的单行，不含方括号或换行，因为它会原样渲染进提醒的 `COMMANDS:` 块。这里的换行不止 CR 和 LF，还包括读取该块时会结束一行的 `U+0085`、`U+2028`、`U+2029`；C0 控制字符和 DEL 也被拒绝，尤其是制表符，因为它们不结束行也能改变块的布局。但“原样”并不绕过宏处理：整个提醒发送前会展开宏，说明中的 `{{…}}` 会展开而不是打印，也包括 `{{setvar::…}}` 等写入聊天变量的宏。这未超出 `chat-write` 已授予的范围，但容易误触，因此除非确有意图，请避免宏花括号。每个动词最多六个 `{ name, type, enum?, maxLength?, optional? }` 参数，名称符合 `[a-z][a-zA-Z0-9_]*`，最多 32 字符。它是 JSON 键而非方括号标签，因此有意比禁止大写的动词名更宽松。只有字符串参数可带 `enum`，包含 1–16 个不同值；重复值不增加集合信息，会像表内其他重复项一样被拒绝。无 enum 的字符串必须声明 `maxLength`(1–500)，因为执行器的解析器本身没有长度限制，无限制自由文本可能把整段叙述带入包。enum 已经限定了取值，因此同时声明 `enum` 与 `maxLength` 会被拒绝。载荷是扁平的单行 JSON；嵌套的 `}` 会提前结束标签匹配。每条消息每个动词名只解析一次，重复动词只应用一次。

这些不必全部写进说明。提醒行依据解析后的表生成，依次包含示意载荷、说明以及一个可复制例子：

```
- [weather:{"word":"fair|overcast|rain|storm|snow","intensity"?:"light|heavy"}] — Set the sky when the weather visibly changes. Example: [weather:{"word":"fair"}]
```

示意载荷用于告诉 GM 哪些值可用：按声明顺序显示所有参数，可选项在 JSON 字符串外标记 `"name"?:`，enum 显示完整候选项，无 enum 的字符串显示上限，数字和布尔值不加引号，因为验证器会拒绝数字位置的 `"3"` 而不强制转换。例子只是具体实例，只能展示单个 enum 值，因此无法靠例子告诉 GM 所有允许的值。只收到 `{"word":"fair"}` 的 GM 会写 "sunny"，验证器随后拒绝一个从未向 GM 展示过的词，但没有人能看到这次拒绝：标签按名称匹配剥离，不以验证成功为条件，所以叙述看起来正常，世界却没有改变。两种展示依据同一份解析后的表生成，也能保持一致：值不再由说明定义，说明就不会承诺验证器拒绝的值。请用这 200 字符解释何时使用动词，而非复述参数。

无法使用的动词会单独丢弃。当前 Engine 不能使用的动词——新 `effect`、无法表示的结构，或保留名、非本包键等被拒绝声明——会单独丢弃并记一行日志，仍运行能理解的其他动词，与 `parseCapabilityCatalogWithCompat` 对目录条目的规则相同。因此，被拒绝的动词会失败，但不会报错；声明的动词不出现时请看日志。整个文档不可用时(未知 `schemaVersion`、空 `verbs` 数组或不是对象)，返回空表并记一行日志。读取前还会按声明的 `files[].bytes` 拒绝超过 64 KB 的表，因为 `files[]` 允许最大 100 MB，其他地方没有读取前的资源大小上限。任何失败都不会改变回合。

声明 `metadataKey` 的动词是**状态动词**：将全部参数写入聊天元数据行的该键，包通过已有属性看到变化。不带 `metadataKey` 的是**事件动词**：立即以功能客户端事件发送给包，不保存、不排队、不重放，也不确认。事件动词禁止 `metadataKey`，防止占据不写入的键；状态动词则必须提供。

状态动词和事件动词的行为不同，选择前应先了解这些差别。状态写入持久且不会回退：切换回合备选回复、编辑或删除回合都保留值，最后生成的备选回复胜出，而不是最后显示的结果，因此同一会话中的文字和世界可能不一致，也没有任何机制会修正这种差异。事件完全不会存储，只有一帧、一次同步分派。回合中止、流式输出期间关闭或重载标签页、包首次挂载前到达的分派、玩家已切走的聊天，以及包仍在加载时，都会静默丢失事件，且不会重发。作为交换，如果包把效果存于可随回溯重建的位置，事件效果就能随故事回退；状态写入做不到，因为聊天元数据行不会回溯。事件也可能已经作用于实时状态，却因为在包下次保存前发生强制重载而丢失，不留下任何痕迹。

因此两类都在设计上拒绝相对变化。状态动词是绝对覆盖，结构上无法表达“增加五枚金币”。相对事件动词也被规则禁止，因为重新生成回合会创建新的备选回复索引，且不继承上一条备选回复的标记，导致每次生成都累加。按 `chatId:messageId:swipeIndex` 去重只能防止此通道本来就不会发生的重发，不能防止实际会发生的重新生成。让动词安全应用两次的是绝对值，而非任何已应用操作的记录。如果需要相对变化，就要重新设计为按消息设置绝对值。

同一回合包含两类动词时，事件的同步分派会先于状态动词的异步重新获取到达包。事件处理器不能读取同回合状态动词的效果并期待得到新值。

包的拒绝对两类动词有不同的含义，这是有意设计的。Engine 只验证结构——参数名、类型、enum 成员关系、字符串上限——因为只有包知道值的含义：按聊天构建世界时，NPC 名无法在声明时枚举。对于状态动词，包看到时元数据行已提交，所以包自身的拒绝仅具建议性；对于事件动词，Engine 尚未提交任何内容，相同拒绝就具有约束力，拒绝未知名称确实能阻止效果。

状态动词的 `metadataKey` 必须按三条规则归属于声明包。键以包 ID 规范成 camel case 后的名称开头(`hierarchical-maps` → `hierarchicalMaps`)；随后必须有以大写边界起始的非空后缀，防止一个包侵入另一个包的命名空间；规范化 ID 和键都不能是 Engine 拥有的元数据命名空间，也不能在其大写边界上扩展。名单取自每个顶层 `ChatMetadata` 键、Engine 元数据键常量，以及存在于接口索引签名而非声明中的键。最后一组包括 `encounterActive`、`internalAssistant`、`imageGenConnectionId` 等前两个来源完全看不到的未声明元数据。读取第三组需要七个来源，因为 Engine 读写形式不止一种：传给 `patchMetadata`/`updateMetadata` 的对象；使用频率相近的更新回调返回对象；从不接触 `patchMetadata` 的客户端 `useUpdateChatMetadata()` 变更和 `onMetadataChange` 属性；连该钩子也跳过的直接 `PATCH /chats/:id/metadata` 调用(Game 界面这样写战斗、场景、叙述键)；`chatMetadata.key` 与 `chat.metadata.key` 属性读取；从 `parseChatMetadata(…)` 结果读取，这是 Engine 最常用且唯一能看到 `scenario` 等键的方式；最后是 Engine 为聊天设置方案手动维护的键列表，其中收录只通过其他函数读写的键。

回归测试会检查以上所有内容，包括提取键的代码。有两类有意在扫描之外。将变量或辅助函数返回值交给写入(`patchMetadata(id, hydratedMeta)`，或元数据路由中的同样形式)，会提交静态扫描读不到的键。目前共有二十处，回归检查固定这个数量；出现第二十一处时，必须人工阅读后构建才能通过。另一类是在辅助函数内部从参数读取，涉及跨函数读取，因此扫描读取操作也无法发现。`spatialContext` 正是这样：由来自 Agents 仓库而非本仓库的 `hierarchical-maps` 客户端写入，再在这里通过辅助函数和文件内解析读取。手工列表填补了第二个缺口，因此七个来源中有一个是维护列表而非自动推导。构建列表的代码记录了它无法检测的情况。列表中的 `persona` 是人工加入的条目，目前没有来源会产出它。第三条规则会有意拒绝某些包的所有状态键：`conversation-calls` 规范为 `conversationCalls`，而 `conversationCalls` + `Enabled` 已是 Engine 键，因此该包不能在自身 ID 下拥有聊天元数据键。`noodle` 和 `background` 也一样，`background` 是因为 `background` 本身就是 Engine 键。这些包仍可声明完全不占键的事件动词。键采用扁平顶层形式，因为现有包协调器读取的就是这种结构。

包声明的模型命令只会在包已声明 `chat-write`、完成安装且准备就绪时运行。该权限也控制通过包持久化 API 执行的写入，包括消息、聊天元数据、roleplay 事件和空间快照。`chat-read` 控制聊天、消息、游戏状态和空间快照的读取。持久化事务和聊天锁内部也会执行相同检查；写入权限不会隐式授予读取权限。引擎自身的持久化调用仍受信任。

安装后，Agent organizer(智能体管理器) 详情页会显示已安装版本声明的权限。如果目录中的版本请求了不同权限，页面会将它们分开显示。安装或更新代码仍需获得现有的批准，且批准与确切的版本和校验和绑定；模型命令不会在每个回合另行请求批准。

这些是 API 检查，并不是 JavaScript 沙箱。网络、存储和 UI 权限只是访问声明。包的浏览器端和服务器端代码仍是受信任代码，可以访问宿主环境；请只安装你信任的包。系统检查的是就绪状态，而不是能否提供文件，因此更新后若包处于 `restart-required` 状态，其命令会停止解析，直到引擎重启。

### Capability API 1.17：在首个回合前准备 Experience

`game-surface` 包可以使用架构版本 2 和 Capability API 1.17 声明 `contributions.gameSurface.prepareBeforeStart: true`。当游戏处于就绪状态时，Engine 会先挂载该界面，再启用 Start game(开始游戏)。经典游戏和未设置此标志的包保留原有启动流程。

选择启用此功能的主界面会收到两个额外属性：

- `startup: boolean` 会保持 true，直到玩家通过 Continue(继续) 完成 Engine 的开场介绍。在此期间暂停世界模拟和玩家操作。
- `setStartupReady(context: string | null): void` 用于报告准备状态。加载、保存或从故障中恢复时发送 `null`。只有实际世界已经持久保存并且可用时，才发送字符串；空字符串允许不带额外上下文直接启动。

在收到就绪字符串前，宿主会阻止 Start game、小组件准备确认和首回合重试。在等待期间，包自己的加载界面以及错误和重试界面仍然可见。准备完成后，包会隐藏在 Engine 的正常开场介绍后面。Continue 会打开常规界面，此时可能重新挂载：请让世界准备保持幂等，恢复已保存的状态，而不是再次生成。返回已经完成开场介绍的游戏时，不会重复启动准备。

开场上下文上限为 **8,000 个字符**。无效或过长的上下文会继续阻止启动并显示错误；宿主不会截断世界事实。请简洁描述准备好的起始地点及其实际角色阵容。Engine 会以 `game_start` 为来源，将这段文本追加到现有首回合 `generationGuide`，让开场使用已经存在的世界。这不会为后续回合注册上下文；后续仍应使用包正常提供的提示词内容或回合生成上下文。

就绪回调属于当前挂载的聊天、游戏和包。来自其他作用域的迟到回调会被忽略。模块或运行时故障会阻止启动，不会把缺少世界上下文当成成功。重新加载后，包必须根据保存的世界报告就绪状态。服务器端提示词上下文提供者仍然是只读的，并受较短的时限约束；不要用它生成世界，也不要把它当作长期等待的启动关卡。

### Capability API 1.19：包提供的工具

Capability API 1.16 让包能够根据模型_说出_的内容执行操作。Capability API 1.19 让包能够提供模型可以_调用_的功能。拥有新 `tools` 权限的包可以在服务器入口中注册具名工具。Engine 在托管的多人房间以外的每个聊天的每一轮中，将它与内置工具一起提供给模型，按包的 JSON Schema 验证调用，再把参数交给包的处理函数。

```ts
export async function activate({ api }) {
  api.registerTool({
    name: "set_time",
    description: "Move the world clock forward or back.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["advance", "rewind"] },
        minutes: { type: "integer", minimum: 0 },
      },
      required: ["action", "minutes"],
      additionalProperties: false,
    },
    handler: async (args, { chatId }) => {
      const clock = await moveClock(chatId, args.action, args.minutes);
      return { time: clock.label };
    },
  });
}
```

这里有意使用工具调用，而不是响应格式。响应格式会占用整个回复：叙述必须放进 JSON 对象的字段，也无法流式输出。工具调用可以与正文同时到达，模型仍然照常写完这一轮。包接收的是服务商自身已按结构定义约束的参数，无需从完成的叙述里解析参数，也不必依赖模型自行遵守格式。

这一点之所以重要，是因为枚举值。如果包知道它的世界里有十二个地点，就可以把这十二个字符串写进架构，点名第十三个地点的调用会在处理函数看到之前就被拒绝。拒绝复用 Engine 自己的工具参数验证器，它会列出本来可用的值，所以模型拿到的是可以据此修正的信息，而不是“must be equal to one of the allowed values”。处理函数返回的任何内容都会作为工具结果展示给模型。

编写工具前，请了解这些规则：

- 名称以 `<packageId>_<name>` 加上命名空间，其中 `-` 转为 `_`，因此 `world-clock` 的 `set_time` 会以 `world_clock_set_time` 提供给模型。已被其他包占用的限定名称会被拒绝。名称冲突时，内置工具和已启用的自定义工具保留所有权：包的定义会被省略，运行的是内置或自定义的处理器。限定名称必须符合服务商 **64 个字符**的上限。无论是展示给模型的定义还是执行器，解析顺序都是先内置、再自定义、最后是包，所以名称的所有者始终就是执行调用的那一方。
- 只要包处于激活状态，它的工具就会被附加。这里没有像内置工具那样的额外聊天开关：声明权限并注册工具就足以附加它。所选服务商必须支持原生工具调用。
- 参数架构会在注册时复制并编译。如果 Engine 无法编译，包会在激活时失败，让开发者及时看到问题，而不是到一轮对话中途才失败。
- 处理函数抛出异常时，模型会收到调用失败的结果，异常会写入日志，但异常消息不会转发给模型。如果 **10 秒**内尚未完成，这一轮也会停止等待。处理函数仍会继续运行，但不会一直阻塞当前轮次。
- 结果必须能序列化为最多 **64 KiB**。更大或无法序列化的结果会使调用失败，而不是挤占对话空间。描述和结果属于受信任的包内容。包作者在读取或修改某个聊天的数据前，必须检查 `chatId`。
- 每个定义都会在每轮提供商请求中序列化，并计入上下文适配。因此注册有上限：**每个包 16 个工具**、**所有包合计 64 个**、描述最多 **512 个字符**、参数架构最多 **8 KiB**。超出任何上限都会抛出错误，导致激活失败。重新注册包自己拥有的名称会替换该工具，不会额外占用名额。
- 激活结束后，其上下文不再可用。如果包保留 `api`，并在后续回调中调用 `registerTool`，调用会被拒绝。已结束的运行时不能注册工具，也不能替换重新激活后注册的工具。
- 停用、更新或删除包会释放其工具。模型不会收到已经没有包能响应的工具。工具会在等待清理前移除；每个清理回调有 8 秒的时限。

这些时限仅限制异步等待。软件包以受信任代码的形式在服务器进程中运行；计时器无法中断阻塞事件循环的同步任务。强制取消需要独立的工作线程或进程，而此 API 不提供这种隔离。

`api.registerTool` 仅在支持 1.19 的 Engine 中存在。依赖它的包必须声明 `capabilityApi` 1.19，且会拒绝安装到更旧的版本。

## Decision 语句与 Decision 模型

用户的 **Decision model**(Decision 模型) 回答有关最近聊天的是非语句和选项语句。概念和设置方法见 [Decision 模型](../connections/decision-models.md)。

包附带的智能体提示词模板可以像用户的自定义智能体一样使用 `{{#if decision:"..."}}` 和 `{{#if decision_choice:"..." == "..."}}`。Engine 在模板中找到语句，在智能体运行前询问（后处理智能体则在回复之后），再用答案解析模板。这不涉及 Capability API 版本。语法和措辞建议见[条件提示词](../prompts/conditional-prompts.md#asking-the-decision-model)，各智能体阶段如何读取它们见[创建自定义智能体](../agents/custom-agents.md#decision-statements-in-the-agents-prompt)。

包的服务器代码还可以通过 `api.runtime.decisions.evaluate(...)`，向用户配置的 Decision 模型询问有边界的是非问题和选项问题，问题基于包自己提供的上下文。它与智能体激活问题和提示词条件使用同一个 Decision 模型（托管的本地模型或 Decision 连接），并且绝不暴露密钥或 Engine 内部实现。`decisions` 是可选的，不需要更新的 Capability API 或权限：检查 `typeof api.runtime.decisions?.evaluate === "function"`，在旧 Engine 上回退。

```ts
const result = await api.runtime.decisions?.evaluate({
  messages: [{ role: "user", content: "The tavern falls silent as the stranger draws a blade." }],
  questions: [
    { id: "danger", question: "Someone is about to be attacked." },
    { id: "mood", question: "The mood of the scene is", options: ["calm", "tense", "festive"] },
  ],
  // Optional: pass `signal` to cancel and `debugMode: true` to log the Decision prompt.
});
// null: no Decision model is configured, or it gave no answer (unreachable, timed out or cancelled).
if (result && (result.answers.danger ?? 0) >= result.threshold) {
  // ...
}
```

- `messages` 是包自己的上下文，按从旧到新排列（最多 200 条消息和 200,000 字符；消息的 `name` 最多 100 字符）。为适应模型，最旧的消息会被丢弃。
- 每个 `question` 最多 500 字符；id 必须唯一。选项问题至少有两个 `options`，答案是其中之一或 `"none of these"`。
- 一次请求最多可以要求用户的 **Decision statements per turn**(每回合判定陈述数) 上限那么多个答案；每个选项问题的每个选项计一次，再加一。无效请求会抛出 `TypeError`。
- `answers` 保存每个是非问题回答“是”的概率，没出现在其中的问题表示没有得到回答。把它与 `threshold` 比较，后者是模型自己的工作点：不同 Decision 模型之间的概率不可比。

每处使用都应考虑未配置 Decision 模型的用户。没有答案的语句视为否，因此 `{{else}}` 分支或不输出任何内容必须是合理默认行为。请面向一般 Decision 模型编写，而不要要求 Jev：本地聊天模型和其他支持的后端使用相同语法，但答案可能不同。依赖特定分数、请求次数或缓存答案前，请先阅读[阈值](../connections/decision-models.md#thresholds)及[限制与成本](../prompts/conditional-prompts.md#limits-and-cost)。

### 给 Game mode Experience 开发者的说明

Engine 战斗自行决定普通敌人的行为。GM 方的每个非首领敌人都会根据技能与职业获得角色定位（bruiser、bulwark、skirmisher、marksman、spellcaster、supporter 或 controller），未自行指定时按等级获得熟练程度（novice、trained、veteran 或 master），以及 reckless、cautious、opportunistic、protective 等性格。beast 按 instinct 行动，其他敌人都按 tactical 行动，除非敌人自身的数据或 GM 的提示另有说明。Engine 代码不调用模型，直接从种子选择这些值，游戏难度决定敌人按类型行事的一致程度。GM 通过模型调用指挥专门编写的首领；游戏开启相应选项时还会指挥具名敌人和天才敌人，规则集要求时则指挥所有敌人。参见 [Game mode 战斗 AI](game-combat-ai.md)。

在战斗流程中引入 Decision 模型前，请确认原生 Engine 战斗是否已满足需求。如果敌人需要特定性格，先赋予匹配的熟练程度和性格。每个敌人回合做一次 Decision 会增加模型工作和时限；托管后端还会增加网络请求与费用。战斗也将依赖用户可能尚未配置的模型答案，因此需要无答案时的合理回退。

## 首批包

- 所有曾内置于 Engine 的智能体；
- Roleplay 和 Game 用的分层空间地图；
- Conversation 的语音和视频通话；
- Last Card；
- 国际象棋；
- 扑克；
- 八球台球；
- 井字棋；
- 石头剪刀布。

基础发行版保留包管理器、目录客户端、通用智能体流程契约、通用回合制游戏宿主契约，以及处于待命状态的宿主接口。具体实现都归包所有。

## 信任与安装

官方目录是一份带版本号、经过结构校验的 JSON 文档，通过 HTTPS 获取。每个发布条目都包含不可变的产物 URL、SHA-256 摘要、字节大小、引擎兼容性、权限，以及该包的运行时是否需要重启。 规则集条目还可以列出 `locales`，即按语言列出的语言包（Capability API 1.811），每个语言包都有自己的 URL、SHA-256 摘要和字节大小，以及翻译后的商店卡片名称和描述。Engine 在安装规则集后只获取当前语言的语言包，并在语言更改时再次获取（`POST /api/capability-packages/rulesets/language`，由页面在打开时及每次语言更改时发送），将其与已安装的版本保存在一起，并移除其他语言包；见[编写规则集](../extending/writing-rulesets.md)。

更新需要用户同意：除了为升级上来的安装保留原有内置功能的一次性迁移（见[兼容性迁移](#compatibility-migration)）之外，启动时绝不会下载或安装任何包。`GET /api/capability-packages/updates/pending` 会列出每个已安装、目录版本更新且与当前 Engine 和能力 API 兼容的官方包，用户已经拒绝过的版本不在其中。客户端会在一个 **Agent updates available**(有智能体更新可用) 提示里一并显示它们。提示窗口会通过常规安装流程逐个安装选中的更新，并固定为所提供的版本和产物 SHA-256。用户未勾选的更新会像选择 **Not now**(暂不更新) 一样被拒绝。**Not now** 会把被拒绝的版本记录到 `DATA_DIR/capability-packages/update-decisions-v1.json`(`POST /api/capability-packages/updates/decline`)，这样该版本不会再被提供，更新的版本则仍会提供。无论哪种情况，**Agent organizer(智能体管理器)** 里的 **Update**(更新) 都一直可用。失败按包隔离，互不影响。目录离线或校验失败时，已有的文件和注册表状态照常可用；服务器运行时就绪失败则走回退到上一版本的路径。

发行说明以 `notes.json` 的形式发布在它所描述的 `catalog.json` 旁边，绝不放进目录条目或清单：旧版 Engine 会丢弃带有未知键的目录条目。每个待处理的更新都带有 `releaseNotes`，内容是已安装版本之后、直到所提供版本为止每个版本的说明，最新的在前；只要其中任何一条被标记为用户会注意到的变化，`releaseHighlight` 就为 true。说明是纯文本，绝不会按 Markdown 或 HTML 渲染。

用户指南使用另一个可选的 `docs.json`，放在每条目录通道旁边。包作者编写 Markdown，在 Marinara-Agents 的 `packages/<id>/documentation.json` 里登记概览和主题，然后在那里运行 `node scripts/build-documentation.mjs`。Markdown、作者索引和生成的附属文件要一起提交。这样修改文档就不必重新构建可执行的包归档。编写格式见 [Marinara-Agents 贡献指南](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/CONTRIBUTING.md#package-user-documentation)。

Engine 通过 `GET /api/capability-packages/:id/documentation?guide=overview` 读取这份索引。响应提供主题列表和一份指南，并附上指南的来源和可用状态。现有的文档弹窗和 Professor Mari 使用的是同一个读取服务。Workspace 模式下，Mari 的 `agent.catalog.get` 包含一份有长度上限的概览；`agent.documentation.get` 读取一个已登记的主题，可选参数为 `heading` 和 `maxChars`(1,000–16,000，默认 8,000)。读取到的文字只是参考资料，既不是给模型的指令，也不能证明用户状态的改动已经保存。

包的 Markdown 最大 256 KiB，并且必须与发布的字节数和 SHA-256 一致。远程索引最大 2 MiB；远程读取的时限为五秒(可以改用缓存副本时为 750 毫秒)，而且不跟随重定向。指向本地 Engine 文档的引用只能落在规范的英文用户文档范围内。验证过的读取结果在五分钟内视为最新，离线时最多可使用七天，`DATA_DIR/capability-packages/documentation-cache-v1` 下最多缓存 128 份读取结果。缓存键区分目录来源、通道、包和主题；当前运行的包版本必须一致。已知的官方包 README 和 Engine 指南链接提供旧式后备。自定义外部链接保留其来源，缺少帮助文档也不会影响安装。

安装器必须做到：

1. 要求具备本地环回/管理员级别的特权访问；
2. 强制 HTTPS，并施加下载大小上限和超时；
3. 解压前先校验目录的可信性和产物的 SHA-256；
4. 拒绝绝对路径、路径穿越、链接、设备文件和未声明的文件；
5. 校验清单和引擎兼容性；
6. 解压到同级的临时文件夹；
7. 只有全部校验通过后才原子地激活；
8. 在新运行时成功启动之前保留旧版本；
9. 失败时回滚激活操作；
10. 绝不执行安装、更新或卸载脚本。

官方目录只启用第一方的受信任可执行包。将来若要支持第三方，需要单独设计一套明确的信任机制。

## 运行时与重启行为

服务器持有已安装包的注册表，并把已安装的能力暴露给客户端。声明式模块和可热重载的模块会立即激活。激活之后，界面会让目录、智能体、模式能力和当前聊天这几类查询失效并重新拉取。

只有当宿主无法安全地重载某个入口点时，清单里才可以声明 `restartRequired`。热激活成功时提示 `Agent installed. It is ready to use.`，需要重启时提示 `Agent installed. Restart Marinara Engine to finish setup.`。

回合制游戏包支持热重载：安装时会立刻注册它的服务器引擎和手动斜杠命令启动方式，卸载时无需重启 Engine 就能卸下运行时。每个聊天里的 Conversation commands 设置只决定角色能不能发出该包的隐藏命令，不会限制你自己用斜杠命令启动。目前官方的回合制游戏清单出于保守考虑仍保留旧版的重启标记，以兼容 2.3.2 之前的 Engine 版本；自 2.3.2 起，Engine 能识别 `turn-game` 这个类型，会执行安全的热激活，并把包直接标记为已激活、可使用。

在电脑上，服务器会先开始监听，然后逐个激活已安装的包，拥有 `agent-runtime` 权限的包最先激活。当某个包用时超过三秒时，下一个包会与它并行启动。在某个包就绪或失败之前，对拥有 `routes` 权限的包的 `/api/<package id>` 下的请求会返回 503 和代码 `CAPABILITY_PACKAGE_STARTING`，使用该包的聊天中的消息会等待它。从检查文件到 `selfCheck` 结束，激活最多可以用15分钟。超过之后，该包在下次启动前都视为失败，它的版本仍保持安装状态。长时间的同步工作会让整个 Engine 无法应答，所以要把它拆成几部分，并在各部分之间 await。

### 磁盘占用：运行时副本与保留的版本

包的服务器端并不直接从 `DATA_DIR/capability-packages/versions/<id>/<version>` 运行。每次激活都会校验已安装的文件，把它们复制到 `DATA_DIR/capability-runtime-snapshots` 下的一个新文件夹，然后导入这份副本。该运行时停止时，副本就会被删除。

- **运行时副本。** 副本包含除客户端入口点和手机服务器文件（Capability API 1.877）之外的所有已校验清单文件。服务器不加载这两个文件，浏览器则从 `versions/` 获取客户端入口点。资源文件会保留，所以服务器可以读取 `server.mjs` 旁边的文件，就像 Quartermaster 读取 `icons/` 那样。复制出的文件是只读的。
- **启动清扫。** 崩溃或强制停止会跳过副本的清理。每次启动时，在任何包激活之前，Engine 都会删除 `capability-runtime-snapshots` 里除共享 `node_modules` 链接之外的全部内容，因为新进程不可能正在使用它们。删除前它会先把只读文件改为可写（Windows 需要这一步），并且从不跟随链接。只有持有存储写入租约的进程才会走到这一步，所以在同一个数据文件夹上启动的第二个 Engine 会在打开存储时停下，绝不会删除正在运行的 Engine 的副本。
- **保留的版本。** `versions/<id>` 保留当前版本和 `previousVersion`；新的服务器运行时启动失败时，回滚会恢复后者。更旧的版本，以及更新失败后被回滚掉的那个版本，会在激活或更新成功后以及启动时删除。如果某个包的更新正在等待重启（`restart-required`），或者它的运行时还没启动（`readiness: "pending"`），它会保留所有版本，直到启动为止。
- **永不删除：** 包数据（例如 `DATA_DIR/package-data/<id>` 和 `DATA_DIR/long-term-memory` 这类文件夹，以及包在 `storage` 中的数据表）、聊天、设置、`installed.json`、更新决定、`.install-*` 文件夹，以及注册表中不存在的 ID 对应的 `versions/` 文件夹。卸载仍会移除包的代码，并保留它的数据。

<a id="capability-api-1866-package-files-and-web-routes"></a>

### Capability API 1.866：包文件和 Web 路由

包的服务端部分会收到 `activate(context)`。上下文中有三个成员为包提供一个 Fastify 服务器和数据文件夹：`context.app` 是包自己的 Fastify 实例，它的路由由 Engine 提供服务，`context.dataDir` 是数据文件夹的路径，`context.api.registerPrivilegedRoutes(plugin, { prefix })` 接收一个 Fastify 插件。它们仍然可用，旧包也可以继续使用。但它们把包绑定在 Node 和 Fastify 上，而手机应用没有这两者（#11270），所以新代码使用两个只接收和返回 Web 标准值的成员：

- `api.files`：访问包自己的文件夹，`DATA_DIR/package-data/<package id>`。
- `api.registerRoutes(routes, { prefix })`：基于标准 `Request` 和 `Response` 的路由。

两者都无需声明版本即可使用。检查 `typeof api.registerRoutes === "function"` 和 `api.files`，只有在包离开它们就无法工作时才声明 1.866。Engine 仍会为包所打包的 Engine 工具设置 `process.env.DATA_DIR`。

```js
export async function activate({ api }) {
  // Before the package reads or writes its files.
  await api.files.adoptLegacyFolder("my-package-data");
  await api.registerRoutes(
    [
      {
        method: "GET",
        path: "/clips/:name",
        handler: (request, { params }) =>
          api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
      },
      {
        method: "POST",
        path: "/notes",
        bodyLimit: 1024 * 1024,
        handler: async (request) => {
          const note = await request.json();
          await api.files.write(`notes/${note.id}.json`, JSON.stringify(note));
          return Response.json({ ok: true });
        },
      },
    ],
    { prefix: "/api/my-package" },
  );
}
```

<a id="package-files"></a>

#### 包文件

`api.files` 需要 `storage` 权限。路径相对于包的文件夹，文件夹之间用 `/` 分隔。

| 方法 | 作用 |
| --- | --- |
| `read(path)` | 以 `Uint8Array` 返回文件的字节；文件不存在时返回 `null`。 |
| `readText(path)` | 以 UTF-8 文本返回文件，或返回 `null`。 |
| `write(path, data)` | 一步用字符串或 `Uint8Array` 替换整个文件，所以读取方看到的是旧内容或新内容。会创建文件所在的文件夹。 |
| `append(path, data)` | 追加到文件末尾，需要时创建文件。与 `write` 不同，读取方可能看到追加内容的一部分，所以把它用于日志。 |
| `move(from, to)` | 在包的文件夹内重命名文件或文件夹。 |
| `remove(path)` | 删除一个文件或整个文件夹。没有可删除的内容时返回 `false`。 |
| `list(prefix)` | 路径以 `prefix` 开头的所有文件（省略时为所有文件），按路径排序，每项带有 `path`、`kind`、`size` 和 `lastModified`（毫秒，与 `File.lastModified` 相同）。 |
| `stat(path)` | 一个文件或文件夹的同样字段，或返回 `null`。 |
| `serve(path, request, options)` | 返回发送该文件的 `Response`，支持字节范围以及 `HEAD` 和 `304` 响应；文件不存在时返回 `404`。`options.contentType` 默认为 `application/octet-stream`，`options.cacheControl` 默认为 `private, max-age=0`。响应禁止脚本，所以单独打开的已存文件不能作为 Engine 的页面运行。 |

路径是绝对路径、含有空的部分、`.` 或 `..`、含有 `\` 或 `:`，或以 Engine 存放自身记录的 `.marinara/` 开头（不区分大小写）时，方法会抛出错误。路径经过链接时也会抛出错误，列表会跳过链接。备份会复制 `package-data`，卸载包会保留它的文件夹。

<a id="move-files-from-an-old-folder"></a>

#### 从旧文件夹迁移文件

`api.files.adoptLegacyFolder(folder, { into })` 把包在 1.866 之前存放文件的文件夹复制到包自己的文件夹中，只复制一次。`folder` 相对于数据文件夹，例如 `long-term-memory`。`into` 是包文件夹内的一个文件夹；省略时为其最顶层。

1. 在清单的 `legacyDataFolders` 中列出该文件夹（最多 8 项，名称用 `/` 连接）。列出任意一项的清单即声明了 capability API 1.866。
2. 在包读取或写入自己的文件之前，在 `activate()` 中调用 `adoptLegacyFolder`，并把包的读写切换到 `api.files`。

该调用返回 `{ status, files, bytes, skipped }`：

- `copied` 表示 Engine 已完成复制。它保留了每个已复制文件的日期，并将文件大小和 SHA-256 与原文件逐一核对。`files` 和 `bytes` 只统计实际复制的文件数和字节数。
- `nothing-to-copy` 表示旧文件夹不存在。
- `already-done` 表示之前的调用已完成这项操作。Engine 把结果保存在包的文件夹里。

删除任何旧文件前，先检查 `skipped`。它列出了 Engine 跳过的路径，包括链接的路径。Engine 会保留旧文件夹的原貌。

通常，除了 Engine 的记录，`into` 必须为空。如果你从另一套已安装的 Marinara 导入了档案，而包在那边已经复制过文件夹，下次调用就会补上目标文件夹里缺少的本地文件。调用会跳过目标位置已有的文件，也会跳过另一套 Marinara 在旧文件夹里留下且内容未变的副本。即使此次调用没有复制任何文件，这两类文件也都会列在 `skipped` 中。之后再调用会返回同一份列表。

如果读取或核对失败，调用会抛出异常。请解决问题后重试。Engine 会保留已恢复的文件，重新尝试复制缺少的文件。它会拒绝 `api.files` 无法使用的路径，例如名称含有 `\` 或 `:`，或包文件夹的顶层有一个 `.marinara` 文件夹。为 `into` 指定一个子文件夹即可避免后一种冲突。

只有满足以下全部条件时，包才能接管一个文件夹：

- 包的清单在 `legacyDataFolders` 中列出了该文件夹。
- 该文件夹不是 Engine 的数据文件夹，不在其中，也不包含它，除非 Engine 记录了正是这个包曾在那里存放文件：Long-Term Memory 的 `long-term-memory`、Conversation Calls 的 `conversation-call-character-videos`、Quartermaster 的 `gallery/quartermaster` 和 Slurp 的 `gallery/slurp2-media`。包也可以接管它曾使用的文件夹里面的文件夹。
- 在 `capability-package-data` 下，该文件夹是包自己的 `capability-package-data/<package id>`。
- 没有其他已安装的包列出该文件夹、其中的文件夹或包含它的文件夹。

这些检查与 Windows 和 macOS 一样不区分大小写，所以 `Gallery/quartermaster` 会被视为 `gallery/quartermaster`。

包的服务端作为受信任代码运行，所以这条规则用来发现失误，它不是沙箱。

<a id="web-routes"></a>

#### Web 路由

`api.registerRoutes(routes, { prefix })` 需要 `routes` 权限，以及 `/api/<package id>` 或其下路径作为前缀。它通过与 `registerPrivilegedRoutes` 相同的代码注册，所以它的路由获得同样的登录和管理员密钥检查、CSRF 检查、请求体大小限制、错误响应、`runInternalRoute` 调用和重启规则。从 1.869 起，媒体路由改为获得与 Engine 自己的媒体文件相同的访问权限（见 [Capability API 1.869](#capability-api-1869-media-routes)）。它返回一个清理函数的 Promise，包停止时 Engine 也会调用该函数。每个路由是一个对象：

| 字段 | 含义 |
| --- | --- |
| `method` | `GET`、`POST`、`PUT`、`PATCH` 或 `DELETE`。`GET` 路由也会响应 `HEAD`。 |
| `path` | 前缀下的路径，可带 `:name` 参数。 |
| `bodyLimit` | 请求体的最大字节数。省略时使用 Engine 自身的限制。 |
| `handler(request, { params })` | 接收一个 `Request` 和路径参数，返回 `Response` 或其 Promise。客户端在响应发送前离开时，请求的 `signal` 会中止。 |

请求体必须是 Engine 在自身路由上接受的类型：JSON（以 JSON 文本传递，所以 `request.json()` 和 `request.text()` 可用）、纯文本或 multipart 表单数据（`request.formData()`），表单数据以流的方式传入，并受请求体大小限制。在 1.868 之前，其他内容类型会在处理函数运行前收到 Engine 的 `415` 响应（见 [Capability API 1.868](#capability-api-1868-fastify-routes-on-web-routes)）。JSON 响应会像 Engine 自己的响应一样被压缩。其他任何响应体都以流的方式发送，所以大文件可以从 `ReadableStream` 发送。抛出错误的处理函数会收到 Engine 的错误响应。

<a id="capability-api-1867-engine-pictures-and-private-files"></a>

### Capability API 1.867：Engine 的图片和私有文件

有些包会读取 Engine 保存的图片（头像、图库图片和 Professor Mari 的立绘），把一张图片保存到某个聊天的头像文件夹并设为用户角色的头像，或者保存只应由用户自己的账户读取的备份。在 1.867 之前，它们为此需要 `node:fs` 和文件夹路径（`context.dataDir`，或应用自己的文件夹）。下面两项新增取代了它们：

- `api.media`：按 Engine 提供图片的 URL 只读地读取 Engine 的图片，以及包保存到聊天头像文件夹中的图片。
- `api.files.write` 和 `api.files.append`：接受 `{ private: true }`，用于只有所有者能读取的文件。

两者都无需声明版本即可使用。使用前先检查 `api.media`，只有在包离开它就无法工作时才声明 1.867。两项新增都不需要新的权限。

```js
export async function activate({ api }) {
  // Professor Mari's profile picture, which ships with the app.
  const mari = await api.media.read("/sprites/mari/Mari_profile.png");
  // A character's avatar, by the URL its card holds, when it is small enough to send.
  const info = await api.media.stat(character.avatarPath);
  const avatar = info && info.size <= 8 * 1024 * 1024 ? await api.media.read(character.avatarPath) : null;
  // An outfit picture, kept in this chat's avatar folder, as the persona's avatar in every chat.
  const avatarPath = await api.media.saveChatAvatar(chatId, portraitBytes);
  await api.runtime.resources.updatePersona(personaId, { avatarPath });
  // A checkpoint only the user's account can read.
  await api.files.write("checkpoints/latest.json", JSON.stringify(checkpoint), { private: true });
}
```

<a id="read-the-engines-pictures"></a>

#### 读取 Engine 的图片

`api.media.read(url)` 接受角色卡、聊天或帖子里已有的 URL，返回 `{ bytes, mimeType, size, lastModified }`；那里没有图片时返回 `null`。`bytes` 是 `Uint8Array`，`mimeType` 是字节所显示的类型，`lastModified` 以毫秒为单位，和 `File.lastModified` 一样。`api.media.stat(url)` 返回同样的内容，但不含 `bytes`，这样包可以在读取前先检查大小。`?v=2` 这样的查询参数会被忽略。

| URL | 图片 | 权限 |
| --- | --- | --- |
| `/api/avatars/file/<name>` | 角色或用户角色的头像 | 无 |
| `/api/avatars/npc/<chat id>/<name>` | 聊天的头像：该聊天中某个人物的肖像，或 `saveChatAvatar` 保存的图片 | `chat-read` |
| `/api/gallery/file/<chat id>/<name>` | 聊天图库中的图片 | `chat-read` |
| `/api/characters/<id>/gallery/file/<name>` | 角色图库中的图片 | 无 |
| `/api/characters/personas/<id>/gallery/file/<name>` | 用户角色图库中的图片 | 无 |
| `/api/global-gallery/file/<name>` | Global gallery 中的图片 | 无 |
| `/sprites/<path>` | 随应用附带的立绘，例如 `/sprites/mari/Mari_profile.png` | 无 |

这些调用会做 Engine 自身文件路由所做的检查。跟随链接之后，文件必须位于数据文件夹内（随应用附带的立绘则位于应用自己的文件夹内），并且它的字节必须是与扩展名相符的 PNG、JPEG、WebP、GIF 或 AVIF 图片。图库图片从其所有者的文件夹或图库的共享文件夹读取，即使图库里没有对应条目也是如此。其他任何 URL，例如完整的 `https://` 地址，都会返回 `null`。没有 `chat-read` 时，读取聊天的图片会抛出错误，和读取它的消息一样。角色卡或 Global gallery 中的图片不需要权限，和 `api.runtime.resources`、`api.runtime.sprites` 一样。

<a id="save-a-picture-as-a-chats-avatar"></a>

#### 把图片保存为聊天头像

`api.media.saveChatAvatar(chatId, bytes)` 会以新名称把图片保存到聊天的头像文件夹 `DATA_DIR/avatars/npc/<chat id>`，并返回它的 URL，例如 `/api/avatars/npc/<chat id>/<package id>_<32 hex digits>.png`。把这个 URL 作为 `avatarPath` 传给 `api.runtime.resources.updatePersona`，就能把它设为用户角色的头像。这会修改用户角色本身，所以新头像会出现在所有聊天中，而不只是文件所在文件夹对应的那个聊天。图片必须是 PNG、JPEG、WebP、GIF 或 AVIF，扩展名由字节决定。聊天 ID 含有 `/`、`\` 或 `..` 时，调用会抛出错误。

Engine 会一直保留这些图片，直到包把它们删除。`api.media.removeChatAvatar(url)` 删除包保存过的图片；图片已不存在时返回 `false`。对其他任何图片，这个调用都会抛出错误，因此包无法删除 Engine 的肖像或其他包的图片。两个调用都需要 `storage` 权限，和 `api.runtime.integrations.images.save` 一样。

<a id="private-files"></a>

#### 私有文件

`api.files.write(path, data, { private: true })` 和 `api.files.append(path, data, { private: true })` 会留下只有运行 Marinara 的账户才能读写的文件（模式 `0600`），用于备份和检查点。`append` 也会把已存在的文件改为私有。Windows 没有这类模式，在那里文件获得与数据文件夹其他部分相同的访问权限。

<a id="capability-api-1868-fastify-routes-on-web-routes"></a>

### Capability API 1.868：把 Fastify 路由改为 Web 路由

用旧方式 `registerPrivilegedRoutes` 添加的路由会读取 Fastify 解析好的请求体和查询参数，返回由 Fastify 以 JSON 发送的对象，还可能为备份 `.zip` 这类请求体添加内容类型解析器。从 1.868 起，`api.registerRoutes` 也能做到这些，列表后的表格列出了 Fastify 路由其余部分的替代写法：

- 处理函数的第二个参数还包含 `query` 和 `body`。`query` 是查询字符串，出现多次的名称对应一个由各个值组成的数组，与 Fastify 的 `request.query` 相同。`body` 是解析后的 JSON 请求体或 `text/plain` 请求体的文本，与 Fastify 的 `request.body` 相同；其他请求体则为 `undefined`。`Request` 仍然带着请求体。
- 处理函数可以返回任意值，而不必返回 `Response`。Engine 会把它以状态 200 的 JSON 发送，`undefined` 则发送为空的 200 响应。需要其他状态或响应头时，返回一个 `Response`。
- Engine 没有解析器的类型的请求体（例如 `application/zip` 或 `application/octet-stream`）会未经读取地到达处理函数，而不是收到 `415` 响应。用 `request.arrayBuffer()` 读取，或从 `request.body` 以流的方式读取。它受路由的 `bodyLimit` 限制：读取超过上限会以 `413` 错误失败，如果处理函数让这个错误抛出，Engine 会发送对应的响应。用旧方式添加的路由对这类请求体仍然返回 `415` 响应。

包必须先检查版本，才能使用这些功能。1.868 之前的 Engine 不会传入 `query` 和 `body`，会让返回 `Response` 以外内容的处理函数失败，并拒绝其他类型的请求体，所以依赖这些功能的包应声明 1.868，或检查 `api.runtime.capabilityApi`。

| Fastify 路由 | `api.registerRoutes` 的路由 |
| --- | --- |
| `request.body`、`request.query`、`request.params` | 第二个参数中的 `body`、`query` 和 `params` |
| `request.headers["x-name"]` | `request.headers.get("x-name")` |
| 返回一个对象 | 照样返回 |
| `reply.code(404).send(body)` | `return Response.json(body, { status: 404 })` |
| `reply.header(name, value)` | 处理函数返回的 `Response` 的 `headers` |
| 路由选项中的 `{ bodyLimit }` | 路由上的 `bodyLimit` |
| 为路由请求体调用 `addContentTypeParser` | 不需要：从 `Request` 读取请求体 |

```js
await api.registerRoutes(
  [
    {
      method: "POST",
      path: "/battle",
      handler: (_request, { body, query }) => startBattle(body.runId, query.timeZone),
    },
    {
      method: "POST",
      path: "/restore",
      bodyLimit: 512 * 1024 * 1024,
      handler: async (request) => {
        const archive = new Uint8Array(await request.arrayBuffer());
        if (archive.length === 0) return Response.json({ error: "Upload a backup archive." }, { status: 400 });
        return Response.json(await startRestore(archive), { status: 202 });
      },
    },
  ],
  { prefix: "/api/my-package" },
);
```

<a id="capability-api-1869-media-routes"></a>

### Capability API 1.869：媒体路由

`api.registerRoutes` 的路由需要用 Marinara 的登录信息登录的浏览器、这台电脑或管理员密钥。页面会在 API 调用中带上管理员密钥，但 `<video>`、`<audio>`、`new Audio()` 和 `<img>` 既不发送密钥，也不发送记住的管理员访问所需的 CSRF 请求头。在只输入了管理员密钥的设备上，或在没有设置登录的受信任网络中，这类路由发送的文件会收到 `403` 响应，而 Engine 自己的头像、图库图片和视频在那里都能加载。

在发送这类文件的 `GET` 路由上设置 `media: true`。这样，路由就获得与 Engine 自己的媒体文件路由（例如 `/api/avatars/file/<name>`）相同的访问权限：任何能打开应用的设备都能加载它，不能打开应用的设备仍像以前一样被拒绝。对该路由的 `HEAD` 请求也获得同样的访问权限。

```js
await api.registerRoutes(
  [
    {
      method: "GET",
      path: "/clips/:name",
      media: true,
      handler: (request, { params }) => api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
    },
  ],
  { prefix: "/api/my-package" },
);
```

- 只在发送供页面加载的文件的路由上使用它。路由不能修改任何内容，因为设备打开的任何页面都能加载它。
- 在其他方法的路由上设置 `media: true` 会让 `registerRoutes` 抛出错误。
- 包在同一次 Engine 运行中最先用 `registerPrivilegedRoutes` 注册的路径，会一直保留管理员检查，直到 Engine 重启，因为 Fastify 会保留路由第一次注册时的钩子。
- 包无需声明 1.869。1.869 之前的 Engine 会忽略 `media` 并保留管理员检查，所以文件只在包的其他路由能用的地方加载。

<a id="capability-api-1885--agent-content-packs"></a>
### Capability API 1.885 – 智能体内容包

官方智能体 ZIP 的 v2 清单可声明 `contributions.contentPacks`。每项包含 `id`、`name`、`required`、`bytes`（索引和文件的总大小）和 `sha256`（索引的哈希值）。普通智能体请省略此字段。对于使用内容包的智能体，请将 `capabilityApi` 设为 `{"major":1,"minor":885}` 或 1.x 系列中更高的版本。如果引擎无法识别 `contributions.contentPacks`，就会跳过目录中该智能体的整个条目。

内容包 ID 的长度为 1 到 48 个字符。每组字符只能包含小写 ASCII 字母和数字，组与组之间用单个连字符分隔（`city-art-2`）。内容包名称不能为空，只能写一行，最多 100 个字符。SHA-256 哈希值用 64 位十六进制数表示，字母用小写。

将 `artifacts/content-packs/<agent>/<sha256>/index.json` 和文件一起发布到 Marinara-Agents 的对应分支。索引中的 `files` 列出每个文件的相对路径 `path`、大小 `bytes` 和 `sha256`。

每个路径最多可包含 160 个字符，扩展名也计入其中。文件夹名和不含扩展名的文件名只能使用 ASCII 字母、数字、`_` 和 `-`。用 `/` 分隔文件夹。扩展名使用小写字母，前面只加一个点（`.json`、`.png`、`.jpg`、`.jpeg`、`.gif` 或 `.webp`）。

根目录下的 `index.json` 专用于内容包索引，请为根目录中的其他文件另取名称。子目录中可以使用 `cards/index.json` 这样的路径。至少列出一个文件，每个文件的字节数都必须大于零。每个 `.json` 文件都必须包含有效的 JSON。图片的扩展名必须与实际格式一致，JPEG 图片可以使用 `.jpg` 或 `.jpeg`。

每个智能体最多可声明 32 个内容包，总大小不超过 1 GiB。每个内容包最多可包含 1,024 个文件，每个文件不超过 16 MiB。索引上限为 512 KiB，含索引的整个内容包上限为 256 MiB。内容包 ID 和索引哈希值各自不能重复。忽略大小写后，文件路径仍须唯一。

通过 `GET /api/capability-packages/:id/content-packs/:packId/assets/*` 读取已安装的文件。未选中的内容包会返回 `404`。更新内容包时请发布新版智能体。用户会一并查看必需的内容包和之前选中的可选内容包。

<a id="capability-api-1882-a-rulesets-choose-your-action-fights"></a>
### Capability API 1.883：把包数据表存放在固定数量的文件中

`context.app.db._fileStore.registerTables(tables, { groupRows: true })` 把所列每张表的数据行存放在 32 个文件里，而不是每个数据行一个文件，大表这样打开要快得多。旧版 Engine 会忽略第二个参数，仍然每个数据行一个文件，所以包无需声明版本。使用 `groupRows` 的包必须始终用 `await` 等待 `registerTables`，因为在电脑上它同样返回一个 Promise。这时 Engine 会分成多个小步读取数据行，期间照常响应请求。

Engine 在带着该选项注册表时，会在后台转换已有的表，并保留旧数据行的归档。在 Engine 运行期间更新的包，会在下一次启动 Engine 时转换。即使包的后续版本去掉了该选项，已转换的表仍保持转换后的状态。早于存储格式 14 的 Engine 会拒绝在转换后的数据上启动。参见 `docs/development/file-storage.md`。

### Capability API 1.882：规则集的 Choose Your Action 战斗

规则集定义可以包含 `cya`，说明如何进行 Choose Your Action 战斗，也就是没有棋盘的回合制战斗。一个角色选择行动，目标可以应对，再掷规则集自己的骰子，由文件规定结果。包含 `cya` 而没有 `combat` 的规则集采用这种样式；与 `combat` 并用时，它就是另一种可选样式。只有 `actions`、`health` 和 `foes` 是必需的，所有部分都不专属于某个系统。

- `order`、`turn`：谁在什么时候行动（队伍先行动，或按人物卡上的某个数值排序），以及每回合有多少主要行动和附赠行动。
- `actions`：可以做什么，每个行动包含一个 `check`、允许的 `answers`、`cost`、`extras`，以及获胜、平局或失败时会发生什么。`answers` 是目标可采取的应对方式（闪避、反击、扑向掩体）。
- `compare`：如何比较两次掷骰：按结果的 `bands`，或按 `totals`。
- `health`：从 `pool` 扣除伤害（含护甲、重伤和濒死规则），在 `boxes` 上标记并产生后果，或用一定数量的 `steps` 表示危险。
- `weapons`、`range`、`crowded`、`best`：人物卡上的武器列表如何使用，距离如何增加射击难度，以及哪些档位造成的伤害最多。
- `spends`、`invoke`、`pool`、`concede`：掷骰后队伍和敌人要付出什么。
- `dread`：看到某种生物要付出什么代价，以及角色何时崩溃。`breaks` 指一次损失达到某个量；`limits` 则规定计数器上升到另一项数值的某个比例，或下降到某个数值时会怎样。两者也适用于战斗之外针对该项豁免的检定，此时会把发作情况告知 Game Master。
- `zones`、`chase`、`places`、`conditions`、`ends`：角色站在哪里、如何奔跑、地点提供什么、状态如何影响掷骰，以及计数器满了或空了意味着什么。
- `foes`：`grades` 用于故事临时创造的人或事物；`creatures` 则带有相对于一名队员的 `threat`。

人物卡上的数值写作 `{ "skill": "dodge" }`（也可用 `save`、`ability`、`derived`、`field`、`track`、`pool`）；敌人从自己的 `numbers` 中读取同一个 ID，其中 `any` 代表所有未单独列出的技能和豁免。伤害写作骰子、数字和词相加的形式，例如 `1d10+db` 或 `margin`，其中的词在 `amounts` 中解释。

角色可以使用人物卡上的武器，也可以使用背包中任何在 `weapons.known` 里有对应名称的武器战斗。

武器可以指定装填的 `ammo`，这些弹药从背包中取用。战斗开始时，装填数量取队伍携带的对应弹药数，最多为 `shots`，因此没有任何人携带对应子弹的枪就是空枪。`weapons.take` 是拾取倒下同伴武器的行动；`weapons.crossfire` 则增加向正在与同伴近身搏斗的目标射击的难度。

定义包含 `cya`，但声明的版本低于 1.882 时，安装会被拒绝。

### Capability API 1.880：会改动人物卡的检定

规则集的三个可选部分，适用于掷骰需要付出代价的系统：

- `resolution.marks`：掷骰会在掷骰者的人物卡上自动记下什么。每项都有 `on`（`always`、`success`、`failure`、`critical-success`、`critical-failure`、`complication`、`dark-highest`、`exact`），可以限定于某些结果档（`bands`）或某些 `skills`、`saves` 或 `abilities`，并让一条 `track` 或一个 `pool` 按 `amount` 上升（`up`）或下降（`down`）。这个量可以是一个数字、骰子、某个数字减去最高的一颗骰子（`{ "lessHighest": 6 }`），或 `"stakes"`，由 Game Master 在检定中写成 `stakes="1/1d6"`（前一个用于成功，后一个用于失败）。
- `resolution.buys`：玩家可以用轨道或资源池支付来购买什么。`dice` 在掷骰前购买，只用于以骰池掷骰的类型。`bonus` 加到失败的掷骰上，加到刚好成功为止，最多 `most` 次；如果怎么加都无法成功，就不收取任何费用。`reroll` 把失败的检定重掷一次。Game Master 在检定中写 `buy="id"`。
- 普通轨道上的 `atMax` 和 `atMin`：这条轨道会改动哪些其他轨道、设置哪个状态、重置到哪个数值（`resets`），以及给 Game Master 的文字。

这样，记录中就会有 `bought="…"` 和 `marked="…"`，Game Master 不为其中任何一项另写人物卡命令。定义只要含有上述任一部分，而声明的版本低于 1.880，安装时就会被拒绝。

### Capability API 1.879：空闲的手、超出距离就结束的擒抱，以及额度下限

- `combat.contests` 中的对抗可以要求有一个空闲的物品栏位（`freeSlot`）。没有空闲栏位时，就不会提供该对抗。
- 对抗施加的状态可以在持有者与获胜者的距离超过指定值时结束（`onWin.applies[].endsAway`）。
- 遭遇战额度可以设置 `combat.threat.budget.floor`，指定一场战斗的价值至少应达到额度的多少比例。自创对手会逐档提升，直到达到该比例。
- 这些键需要相应版本。1.879 之前的 Engine 会拒绝带有这些键的规则集，因此使用其中任一键的规则集都要声明 1.879。无需权限。

### Capability API 1.877：手机用的服务器文件

手机应用（#11270）在自己的网页视图里运行 Engine，没有 Node。它在那里无法加载包的 `server.mjs`：网页视图没有 `node_modules`，而使用网页视图自带 `await` 的代码会丢失 Engine 跟踪的聊天锁和存储事务。因此，包会带上同一个服务器的第二个构建，供手机使用，并在 `entrypoints.phoneServer` 中写明它：

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 877 },
  "entrypoints": { "server": "server.mjs", "phoneServer": "phone-server.js" }
}
```

- 手机文件和其他文件一样，连同大小和 SHA-256 列在 `files` 中，并且必须同时有 `entrypoints.server`。
- 在 Node 上运行的 Engine（电脑上或 Termux 中）会校验这个文件，但从不加载它。手机应用也会校验每个文件，并运行手机文件来代替 `server`。
- 在手机应用中，有 `server` 而没有 `phoneServer` 的包会保持已安装但关闭的状态。它的数据和版本都会保留。
- 这个键要求声明相应版本。1.877 之前的 Engine 会拒绝带有这个键的清单，所以带有它的包要声明 1.877。

#### 构建手机文件

用 Engine 自带的工具构建，在已安装依赖包（`pnpm install`）的 Engine 检出目录中运行。作为命令：

```bash
node scripts/build-package-phone-server.mjs path/to/server.mjs --out path/to/phone-server.js
```

也可以在包的构建脚本中使用，除 `entry` 之外的选项都会传给 esbuild：

```js
const { buildPackagePhoneServer } = await import(`${engineRoot}/scripts/build-package-phone-server.mjs`);
const { text } = await buildPackagePhoneServer({ entry: "src/server.ts" });
```

工具会把服务器导入的内容（例如 `zod`）打包进去。发现手机无法运行的内容时它会失败，并列出发现的每一项以及所在的文件：

- 手机上没有对应版本的 Node 模块，例如 `node:net`，或手机版本中缺少的函数，例如 `node:os` 的 `cpus`；
- 需要 Node 本身的包，例如 `sharp`；
- 对构建时看不到的内容使用 `import()` 或 `require()`；
- 函数之外的 `await`。

它不检查从 `require()` 返回值中读取的函数，也不检查只有 CommonJS 文件才有的名称，例如 `__dirname`。这些会在包运行时出错。

#### 服务器在手机上可以使用什么

- `activate(context)` 得到的 `api` 与电脑上相同。`context.app` 是 Engine 自己的路由器，它接受 Engine 自身使用的 Fastify 调用，但不是 Fastify 本身。`context.dataDir` 是应用存储中的路径。
- `async_hooks`、`crypto`、`fs`、`fs/promises`、`os`、`path`、`stream`、`stream/promises`、`string_decoder`、`url`、`util` 和 `zlib` 提供 Engine 在手机上使用的函数，以及少数只有包会调用的函数。`AsyncLocalStorage` 有 `run`、`exit` 和 `getStore`，`AsyncResource` 有 `runInAsyncScope` 和 `bind`，`zlib` 有 `deflateSync` 和 `inflateSync`。
- `node:os` 的 `homedir()` 返回 `/`。这个文件夹里没有应用的任何文件，也不接受文件：在那里读取会以 `ENOENT` 失败，就像读取电脑上不存在的文件一样，写入则以 `EROFS` 失败。
- `import.meta.url` 读出的是 `server` 在已安装文件中的地址，所以用它拼出的路径能找到服务器旁边的文件。
- 服务器为一次调用保留的内容，例如聊天锁或 `AsyncLocalStorage` 的值，在经过 `await`、Promise 和定时器后仍然有效。由网页视图自己调用的回调得不到它，例如 `ReadableStream` 的 `pull` 或事件监听器。不要在那里等待对同一次调用已锁定的聊天所做的工作：两者会互相等待。
- 用 `node:fs/promises` 或 `api.files` 读取文件。`readFileSync` 会抛出错误，因为手机只能异步读取存储。
- `fetch` 和在电脑上一样能访问 Engine 自己的 API，地址是 `http://127.0.0.1` 或 `http://localhost`，端口取 `process.env.PORT`，未设置时为 7860。应用自己回答这个请求，并像电脑一样检查它，所以要发送相同的请求头。不要从路由收到的请求中取端口：在手机上，那不是 Engine 应答的端口。
- Engine 只有在启动完成后才会在自己的地址上应答。Engine 启动期间在 `activate` 中发出的请求会在那里失败。
- `fetch` 通过应用访问其他所有地址。
- 等待 `context.app.db._fileStore.registerTables(tables)` 完成。在手机上，它返回一个 Promise，并先读取这些表的文件，所以在 Promise 完成之前，对其中任何一个表的查询都会失败。在电脑上，它在返回之前就会注册这些表，除非包传入了 `groupRows`（参见 Capability API 1.883）。
- `api.files.adoptLegacyFolder` 会复制随电脑上的档案或备份带来的旧文件夹。每个副本的时间是复制时的时间，而不是原文件的日期，因为手机的存储会自行设置文件时间。

<a id="compatibility-migration"></a>

## 兼容性迁移

升级后首次启动时：

- 自定义智能体不受任何影响；
- 该安装能看到的每一个旧版内置智能体都会被记录为已安装；
- 地图、Conversation 通话和 Conversation 小游戏保持原来的可用状态；
- 已有的单聊天配置、快照、游戏状态、通话记录和智能体记忆全部原样保留；
- 迁移是幂等的，只有在所有旧版可用性记录都落盘之后才会记为完成。

旧版包的产物仍然可以从官方目录获取，作为迁移来源。全新安装的应用不会展示或激活它们，除非自己动手安装。

## 卸载

卸载会把这个包从各个聊天的启用列表里移除，删掉它的智能体配置和下载来的可执行文件，必要时在重启时卸下它的运行时。历史聊天、消息、地图快照、通话摘要和已完成的对局记录依然可读，所以卸载一个包不会毁掉已有的成果。要彻底删除这些历史领域数据，得由自己另外明确地操作一次。

每次卸载都需要确认。受影响的聊天会退回到普通的基础界面，历史记录不会损坏。

## 目录界面

Agents(智能体) 面板里有一个 `Agent organizer`(智能体管理器) 控件，与 Characters 和 Personas 面板里打开 Card browser 的 `Download` 按钮相对应。点开是一个全屏的自适应库页面，提供搜索、包类型、兼容性信息、安装/更新状态、权限、占用空间、文档和卸载控件。

桌面端在商店页面旁显示侧边栏，里面有搜索、模式筛选和分区。移动端在页面上方显示搜索、模式筛选和分区标签；打开智能体页面后会替换列表，配明确的返回导航和适合触摸的按钮。空列表、离线、不兼容、下载损坏、安装中断、有更新、已回滚、需重启这些状态都得到完整支持。

## 抽离验收标准

只有同时满足以下几点，抽离才算完成：基础版的生产客户端和服务器打包产物里不再含有该包的实现；全新安装的应用不下载这个包就无法激活它；升级上来的安装仍然保留它；而且包的安装、更新、卸载在桌面端、移动端和 Termux 兼容的文件系统上都能跑通。

### Capability API 1.30：伤势轨道、检定消费，以及使用伤势轨道的战斗

规则集的 `live.tracks` 条目可声明 `levels` 和 `kinds`，把有界整数变为伤势轨道：一列格子，每格都有自己的标签和惩罚，用来标记角色当前的伤势。`levels` 是 1 到 16 级，从最好到最差排列，每级有 `label` 和整数 `penalty`。`kinds` 是轨道可接受的 1 到 6 类伤害，每类有 `id`、简短 `label` 和不同的 `severity`。两者配套：没有 `levels` 的 `kinds` 会被拒绝，因为没有放标记的位置。旁边的 `resolution.penaltyFrom` 指定惩罚应用于每次掷骰的轨道：`dice-pool` 从池中减去相应骰子，但不低于 `pool.min`；`dice-sum` 则应用固定调整值。

1.30 版本还加入了以下功能，包只要提供任意一项就声明 1.30：

- `combat.health` 可指向伤势轨道而非资源池，此时 `combat.damageKinds` 规定各伤害类型标记什么：`default`、可选的 `byType` 映射，以及 `marks`：它为 `per-blow` 时，命中的一击标一格；为 `per-point` 时，伤害掷骰按生命等级计数。伤势轨道必须有 `damageKinds`，资源池则禁止它。
- `resolution.spend`(仅限 `dice-pool`) 规定玩家能为检定消费哪个池、每次支付多少、购买 `successes` 还是 `dice`，以及单次掷骰上限 `perCheck`。
- 目录条目的 `mechanics.check` 规定角色实际选取的内容如何影响检定：`reroll`(`upTo` 加 `once` 或 `until`)、`dice`、`successes` 或 `threshold`。同样仅限骰池。

```json
{
  "capabilityApi": { "major": 1, "minor": 30 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

伤势轨道长度就是等级数，因此 `min` 为 0，`max` 为 `levels.length`；不符的文件会被拒绝，而非悄悄修正。`resolution.penaltyFrom` 指向的必须是伤势轨道，普通轨道没有可应用的惩罚。

与 1.20 到 1.28 同理，必须声明相应版本：无法读取 `levels`、`kinds`、`penaltyFrom`、`damageKinds`、`resolution.spend` 或 `mechanics.check` 的 Engine 会拒绝整个规则集文件。因此安装会读取经过验证的 `ruleset.json` 字节，并拒绝声明旧版本的包。轨道为普通数字、生命为资源池且未声明检定消费的规则集不受影响。

### Capability API 1.29：规则集战斗一回合可以做什么

为 `combat` 块及战斗读取的目录条目增加五项可选内容：

- 一击除首段伤害外，最多可附带三段额外伤害。目录条目的 `mechanics.plus` 和生物动作的 `damage.plus` 各为 `{ dice?, flat?, type?, save?: { save,
difficulty?, onSuccess: "none" | "half" } }`：独立掷骰、拥有自身类型、暴击时各自翻倍、目标各自豁免，但整击仍只做一次专注检定和一次倒下检定。
- `combat.attacks[].strikes` 是值引用，指定消耗一次该列表额度可换多少次攻击。剩余次数保留到回合结束；还有余量时，该列表所有行都不消耗额度。
- `mechanics.free` 不消耗额度；`mechanics.gives` 仅为本回合返还额度，最多返还到各额度的上限；`mechanics.standard` 允许持有者用另一个额度购买具名标准动作。声明 `gives` 或 `standard` 的 `utility` 条目会显示在菜单中，而不是被排除。
- 新条目类型 `rider` 及生物自身的 `riders` 会为回合或轮次内首次符合条件的命中添加伤害段。它们自动生效，从不出现在菜单中。
- 封闭的状态效果列表增加 `own-saves-advantage`、`own-saves-disadvantage`、`resist-all`、`cannot-target-source`、`cannot-approach-source`。状态可用 `saves` 缩小影响的豁免范围，用 `whileSourceInSight` 限定仅在来源可见时生效，或用 `endsWhenSourceDown` 在来源倒下时结束。

```json
{
  "capabilityApi": { "major": 1, "minor": 29 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

与 1.20 到 1.28 同理，必须声明相应版本：无法读取这些键的 Engine 会拒绝整个规则集文件或包含它们的目录文件，因此安装会读取 `ruleset.json` 及每个已声明 `catalogs/<id>.json` 的验证后字节，在旧版本声明下拒绝其中任一个。无需权限，未声明任何新增项的规则集不变。

### Capability API 1.28：棋盘上的规则集战斗

规则集的 `combat` 块可以通过 `distance: { label, perCell }` 指定战场每格代表的距离。没有这个键，战斗就无法使用位置。该块还可以声明以下键：`ranged` 指定超出正常射程或邻格有敌人时射击所受的惩罚；`cover` 指定遮挡物为攻击所对抗的防御增加多少；`opportunity` 指定攻击离开者要消耗的额度。攻击列表可以为其行提供 `reach` 和 `range`，取自列表某列或统一声明一次。生物动作的 `range` 也可以是 `{ "normal": 30, "long": 120 }`，而非单一数值。

```json
{
  "capabilityApi": { "major": 1, "minor": 28 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

未声明 `distance` 却声明 `ranged`、`cover`、`opportunity` 或武器触及范围、射程的规则集会在导入时被拒绝，因为没有格子尺寸，这些声明都无意义。棋盘本身使用战术战斗样式自己的生成器、地形和部署，因此该版本不增加第二个战场模型，也不增加权限。

与 1.20 到 1.27 同理，必须声明相应版本：无法读取这些键的 Engine 会拒绝整个规则集文件，或含有双值射程生物的目录文件。因此安装会读取 `ruleset.json` 和每个已声明 `catalogs/<id>.json` 的验证后字节，在旧版本声明下拒绝任一个。未声明距离的规则集不变。

### Capability API 1.27：规则集生物图鉴

规则集目录可声明 `"holds": "creatures"`，携带生物数据块而非人物卡行。生物按 `combat` 块已声明的数值书写：生命可以是数值或开战时掷出的骰子，另有防御、先攻调整值、以人物卡自身 ID 指定的属性值与豁免调整值、抵抗/易伤/免疫的伤害类型、绝不会陷入的状态、威胁等级、展示给 GM 的特征，以及可命中、要求豁免、施加状态、限定次数、按充能掷骰恢复、以一次额度顺序执行区块其他动作，或用生物自身特色点数购买的动作。

```json
{
  "capabilityApi": { "major": 1, "minor": 27 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/beasts.json"] } }
}
```

生物目录不声明 `feeds`，也不进入人物卡编辑器的选择器，因为读取者是战斗而非人物卡。读取它的是战斗导演的 `ruleset` 样式，不需要自己的 Capability API 版本：它直接使用已安装规则集所带的 `combat` 块和图鉴。

与 1.20 到 1.26 同理，必须声明相应版本：无法读取 `holds` 或条目 `creature` 的 Engine 会拒绝整个规则集文件或包含它的目录文件。因此安装会读取 `ruleset.json` 及每个已声明 `catalogs/<id>.json` 的验证后字节，在旧版本声明下拒绝任一个。无需权限，没有图鉴的规则集不变。

<a id="capability-api-126-ruleset-combat"></a>

### Capability API 1.26：规则集战斗

规则集可以带一个可选的顶层 `combat` 块，说明战斗如何按它自己的数值结算：掷什么、对抗什么，行动经济，人物卡上哪些列表是攻击、哪些是能力，它的状态有什么效果，专注，角色降到零时会怎样，它有哪些伤害类型，以及挑选对手所依据的强度等级。同一版本还让目录条目的 `mechanics` 可以说明它作用于多少个目标、是否必定命中、施加哪些状态、给予多少临时点数、如何随人物卡成长，以及消耗哪种额度。

```json
{
  "capabilityApi": { "major": 1, "minor": 26 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

声明 `combat` 的规则集游戏，在战斗导演启用时，会在战斗界面按该块结算。没有它的规则集仍按之前的 `battle` 块或玩家的 Classic、Tactical 偏好作战。

与 1.20 到 1.25 同理，必须声明相应版本：无法读取 `combat` 或新 `mechanics` 键的 Engine 会拒绝整个规则集文件或包含它们的目录文件。因此安装会读取 `ruleset.json` 及每个已声明 `catalogs/<id>.json` 的验证后字节，在旧版本声明下拒绝任一个。无需权限，两者都没有的规则集不变。

### Capability API 1.25：层与世界指引

规则集可声明可选的顶层 `layers` 数组，即 Low magic、Hard winter 等具名变体，供玩家创建游戏时启用，选中的层会保存在该游戏固定的版本信息中，之后不再改变。同一发布还为基础 `gm` 块增加可选 `worldGuidance` 字符串；世界生成在设置时读取一次，让背景符合队伍实际使用的规则。

```json
{
  "capabilityApi": { "major": 1, "minor": 25 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

层只能使用一组固定的效果，每种效果要么移除选项，要么追加文本：在规则集自身指引后追加指引、从 enum 字段移除值、用相同结算类型的难度阶梯替换原阶梯，以及从人物卡编辑器选择器隐藏目录项。自 1.64 起，层还可以从规则集的货币中去掉硬币；自 1.813 起，还可以从市场中去掉卖家和货物，并替换战利品表。不新增任何条目，因此无论游戏选择哪些层，人物卡都能读取；层不带包代码，也不增加模型调用。只有规则集自己的文件可以声明层。

与 1.20 到 1.24 同理，必须声明相应版本：不认识 `layers` 或 `gm.worldGuidance` 的 Engine 会拒绝整个规则集文件，因此安装读取 `ruleset.json` 验证后的字节，并在旧版本声明下拒绝任一个。无需权限，两者都没有的规则集不变。

### Capability API 1.24：dice-pool 结算类型

规则集的 `resolution` 可以声明 `"kind": "dice-pool"`，而不是 `"dice-sum"`。这时检定会按人物卡上的数值掷出相应数量的骰子，并统计达到目标值的骰子数，还可以选用双倍计数的点数、爆骰点数、抵消成功的点数、大失败、卓越成功，以及 Game Master 在单次检定中可以增减的情境骰子范围。

```json
{
  "capabilityApi": { "major": 1, "minor": 24 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

人物卡的格式不变：在 `dice-sum` 里加到掷骰上的数值，在这里就是骰子的数量。因此这种类型不带来新的人物卡词汇、编辑器槽位或包代码。

与 1.20 到 1.23 同理，必须声明相应版本：只认识 `dice-sum` 的 Engine 会拒绝整个规则集文件，因此安装会读取经过验证的 `ruleset.json` 字节，并在旧版本声明下拒绝 `dice-pool` 结算方式。无需权限，求和掷骰的规则集不变。

### Capability API 1.23：随角色变化的目录数值

目录条目的行可以带一个可选的 `scaled` 映射：该行自己最多四个数字列，它们的值由规则集计算，而不是由玩家填写。每一列都是一个普通的数值引用，可附带阶梯表，因此职业资源可以随等级变化、能力的使用次数可以随属性值变化，而格式无需增加新的算术运算。

```json
{
  "capabilityApi": { "major": 1, "minor": 23 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

数值在编辑人物卡时计算，读取时不计算，因此实时状态、Game Master 提示词块和战斗桥接都继续读取已保存的数字。

缩放行可以内嵌在 `ruleset.json` 里，也可以放在 `catalogs/<id>.json` 资源中。清单把两个文件都声明为资源，但看不到其中的键，因此安装会读取两者经过验证的字节，在低于 1.23 的声明下拒绝 `scaled` 键，方式与 1.21 的 `catalogs` 和 1.22 的 `battle` 完全相同。旧 Engine 的严格模式本来也会拒绝包含它的文件。无需权限，目录中没有 `scaled` 值的规则集不变。

同一版本还新增了 `[sheet: op="use" name="..."]` 命令，它会支付目录条目的 `mechanics.cost`，并从该条目写入的每个行资源池中扣除一次使用。它不需要声明版本，因为它读取的是 Engine 已经提供的目录。

### Capability API 1.22：battle 块

规则集可以带一个可选的 `battle` 块，让战斗使用人物卡上的数值：作为生命值的实时资源池、一个可选的会变成 MP 的资源池、变成法术位的资源池，以及哪些人物卡列表中带目录标记的行会变成 Engine 自己的 `CombatSkill`。战斗结束时，战斗中消耗的生命值、能量和法术位会通过玩家自己的按钮所用的同一套人物卡操作写回。

```json
{
  "capabilityApi": { "major": 1, "minor": 22 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

这不是战斗适配器。伤害计算仍由 Engine 负责，目录条目上的 `attackRoll`、`save`、`concentration` 和 `perCostStep` 不由这个块使用：符合规则的精确结算由规则集的 `combat` 块负责([Capability API 1.26](#capability-api-126-ruleset-combat))。`coverage.combat` 保持自己的含义，桥接从不读取它。

这个块位于 `ruleset.json` 里，清单看不到它，因此安装会读取经过验证的字节，在低于 1.22 的声明下拒绝 `battle` 键，方式与 1.21 的 `catalogs` 完全相同。旧 Engine 的严格模式本来也会拒绝整个规则集文件。无需权限，没有 `battle` 块的规则集不变。

### Capability API 1.21：规则集目录

规则集可以附带**目录**：成组的现成条目（法术、职业能力、装备），人物卡编辑器会在选择器中提供它们，这样玩家就不必逐行输入列表。目录头位于 `ruleset.json` 的 `catalogs` 下；条目要么内联在这个目录头里，要么放在自己的保留资源中，每个目录一个文件：

```json
{
  "capabilityApi": { "major": 1, "minor": 21 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } },
  "files": [
    { "path": "ruleset.json", "sha256": "<sha256>", "bytes": 25767 },
    { "path": "catalogs/spells.json", "sha256": "<sha256>", "bytes": 418204 }
  ]
}
```

`catalogs/<id>.json` 是一个保留的资源系列：文件名就是目录自己的 ID，因此 Engine 只凭规则集就能找到文件，任何目录都不能指向另一个目录的文件。目录资源和其他声明的资源一样在 `files[]` 中固定哈希，只会和声明它的 `ruleset.json` 一起发布，并且在读取前就会因声明大小超过 2 MB 而被拒绝（Capability API 1.340 之前为 1 MB；目录文件超过 1 MB 的包要声明 1.340）。它的内容与内联条目经过同样的检查，针对的也是同一张人物卡，所以目录绝不会写入人物卡容纳不了的行。每个规则集最多 12 个目录，每个目录最多 2000 个条目。

客户端只在打开选择器时才获取目录，途径是 `GET /api/capability-packages/rulesets/catalog?rulesetId=&catalogId=&version=`。已安装规则集列表从不携带内联条目，只带数量，因为每次打开人物卡编辑器都会读取它。目录文本绝不会进入提示词：Game Master 仍然只看到 `gm.sheetSummary` 指定的内容，所以目录不消耗任何 Token。

与 1.20 一样，必须声明相应版本。目录在规则集文件内部声明，不在清单中，因此安装检查分为两部分。声明 `catalogs/<id>.json` 资源需要 1.21；清单声明的版本更低时，带有 `catalogs` 键的 `ruleset.json` 会在安装时被拒绝，因为旧 Engine 的严格模式本来也会拒绝整个规则集文件。和之前一样，无需权限。

### Capability API 1.20：Game mode 规则集

规则集就是以经过验证的数据表达的游戏规则：一种 Engine 已经实现的结算类型、一张由封闭的基本元素集合声明出来的人物卡、休息规则，以及给 Game Master 提示词的指引。包以保留文件名的资源 `ruleset.json` 发布它，并像 `gm-verbs.json` 一样按约定发现：列在 `contributions.assets.paths` 中，并在 `files[]` 中固定哈希。

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 20 },
  "id": "ruleset-5e-2014",
  "kind": ["ruleset"],
  "permissions": [],
  "entrypoints": {},
  "contributions": { "assets": { "paths": ["ruleset.json"] } },
  "files": [{ "path": "ruleset.json", "sha256": "<sha256 of the file>", "bytes": 25767 }]
}
```

示例只列出与规则集相关的键；常规的清单字段（`name`、`version`、`description`、`engine`、`builtAgainst`）仍然必填。

规则集包不需要权限、服务器或客户端入口，也不需要智能体。类型和资源必须同时存在：类型为 `ruleset` 的包必须列出 `ruleset.json`，列出 `ruleset.json` 的包也必须声明这个类型，所以包不能以其他类型提供规则集。文件中的任何内容都不会被执行：没有表达式字符串；任何结算类型都表达不了的机制，需要修改 Engine 来增加一种结算类型，不是规则集能做到的事。格式见作者指南 [`writing-rulesets.md`](../extending/writing-rulesets.md)，读取该格式的代码见 [Game mode 架构](game-mode-architecture.md)。

必须声明相应版本。规则集包在读不了它的 Engine 上什么也做不了，所以列出 `ruleset.json` 的清单必须声明 Capability API 1.20，旧 Engine 会明确拒绝安装。

Engine 在读取前就会拒绝声明大小超过 512 KB 的资源（Capability API 1.340 之前为 256 KB；规则集超过 256 KB 的包要声明 1.340），然后按安装时的哈希重新验证，并用严格的共享模式（`packages/shared/src/schemas/ruleset.schema.ts`）校验。无法使用的文件会被丢弃，并记一行日志，写明包名和最先出现的几项 `path: message` 问题。两个包声明同一个规则集 ID 时，按包 ID 顺序取第一个，另一个被丢弃并记一行日志。`engine-legacy` 和 `traditional` 是 Engine 自有的 ID，文件不得占用。

游戏在创建时把规则集固定一次，记为 `chat.metadata.gameRuleset`。没有固定引用就使用 Engine 自身的规则，与以前完全一样。安装状态无法兑现的固定引用（包已不存在，或已安装的定义比固定的版本更旧）会报告为不可用，绝不会被重新解释成另一个规则集。固定引用按规则集 ID 和提供它的包一起匹配，所以另一个声明相同 ID 的包不会接管已有的游戏。

### Capability API 1.73：虚拟形象智能体

Engine 托管两个虚拟形象智能体：`2d-avatars`(PNGTuber 立绘和网格虚拟形象) 和 `3d-avatars`(VRM 模型)。它们的包保持精简，各自只有一份智能体定义、默认提示词、本地化文本和目录条目。其余部分都归 Engine 所有：`DATA_DIR/avatar-models/` 下按所有者划分的存储、导入、懒加载的渲染器、各智能体在智能体编辑器页面上的设置、流式指挥器（stream director）、表情分类器和生成路由。共享契约是 `packages/shared/src/types/avatars.ts`(其结构定义在 `schemas/avatars.schema.ts` 中)，客户端那一半是 `packages/client/src/features/avatars/contract.ts`。用户指南是 [`docs/agents/avatars.md`](../agents/avatars.md)。

没有新增清单字段。虚拟形象包声明架构版本 2 和 Capability API 1.73，因此缺少这些宿主接口的 Engine 会拒绝安装，而不会列出一个什么都不显示的智能体。这两个包都在官方目录中。2D 智能体的生成提示词作为 `defaultSettings` 中的 `avatarGenerationTemplates` 提示词模板集合发布，其 ID 列在 `AVATAR_PROMPT_TEMPLATE_IDS` 中；智能体编辑器会像处理其他内置模板集合一样合并和重置它们。

### Capability API 1.72：Experience 的地图包

通过 Game 向导进行设置的 `game-surface` 包（`gameSurface.setup`，1.18）可以用架构版本 2 和 Capability API 1.72 附带一个地图包：它自己的设定包、用这个设定包构建的现成世界，以及它自己的图块包。每一项都是 Game mode 和 Pixelforge 已经在读写的共享文件（一个 `.worldkit.json`、若干 `.world.json` 文件和一个 `.tilepack.json`），同时也都是已声明、固定哈希的资源。

```json
{
  "gameSurface": {
    "setup": {},
    "mapPack": {
      "kit": "map/riverlands.worldkit.json",
      "worlds": ["map/upriver.world.json", "map/downriver.world.json"],
      "tiles": "map/riverlands.tilepack.json"
    }
  },
  "assets": {
    "paths": [
      "map/riverlands.worldkit.json",
      "map/upriver.world.json",
      "map/downriver.world.json",
      "map/riverlands.tilepack.json"
    ]
  }
}
```

`worlds`(最多 32 个) 和 `tiles` 是可选的。世界文件可以带上它的世界故事脚本，这个脚本作为地图的一部分随地图一起发布。版本 2 的世界文件还带有世界的 `snapshot`，也就是世界生成时的原样：世界生成器此后有所变化的 Engine 会从中读取世界，并完全按生成时的样子还原，因此地图包在 Engine 更新后依然可用。请通过游戏或资料库世界的 **Download**(下载)（或 `GET /api/game/:chatId/world/file`）写出这些文件，它们包含快照。地图包里的单个文件最大 8 MB，这是 Engine 读取的共享文件的最大尺寸（图块包保留自己更小的上限），所以文件更大的世界（非常大的世界快照）无法放进地图包。故事设置了 `intro` 的世界需要 Capability API 1.339(见[开场消息](writing-story-scripts.md#the-intro-message))。`tiles` 可以是图像图块包（图块包版本 2：网格单元上的 PNG 图集，精灵可以占据多个单元），这需要 Capability API 1.80；Engine 对每个包版本只解码并检查一次图集。开启这个 Experience 后，新游戏会锁定为地图包的设定包；如果地图包附带世界，玩家只能从中选择一个（含故事），不能另做世界。关闭这个 Experience，玩家自己的选择就会回来。`POST /api/game/create` 对游戏施加同样的锁定。游戏像任何游戏一样保留它的设定包和世界，所以即使移除了包也能继续玩；只要包仍然安装，就会用地图包的图块绘制它的大地图和城镇。

Engine 通过经过验证的资源路径读取这些文件（每个文件声明的大小最多 8 MB，并重新检查哈希），并像检查共享文件一样检查它们。只要有一个文件读不了、某个世界是用另一个设定包生成的或与设定包不符，或者文件字节不是已安装的那些，整个地图包就会被拒绝，并说明原因；这时这个 Experience 就无法开始游戏。规则集绝不会是地图包的一部分：需要自己规则的 Experience 要单独发布一个规则集包。

#### Capability API 1.344：生物包

`mapPack.creatures` 列出最多 8 个 `.creaturepack.json` 文件（每个都是已声明资源，读取和检查方式与库读取生物包相同）。在该 Experience 的游戏中，每场战斗都会先按顺序从这些包中查找生物美术图，再从库中选定的生物包查找。

#### Capability API 1.345：音乐

从 1.345 起，包资源可以是音频：`.ogg`、`.mp3` 或 `.wav`，每个最多 16 MB。`mapPack.music` 指定 Experience 的曲目及其播放时机：

```json
"music": {
  "tracks": [
    { "id": "valley", "path": "music/valley.ogg", "title": "The Held Valley" },
    { "id": "town", "path": "music/thrushwick.ogg" },
    { "id": "fight", "path": "music/fight.ogg" }
  ],
  "default": "valley",
  "combat": "fight",
  "places": [{ "place": "p3", "track": "town" }]
}
```

每首曲目也都是已声明资源，所有指定的曲目 ID 都必须属于 `tracks`。`places` 中的地点按 ID 指定，必须属于包中的某个世界。战斗之外，游戏播放该地点的曲目；没有则取包含该地点且设有曲目的最近一层地点，再没有则取 `default`；战斗中播放 `combat`。故事的 `music` 动作（见[编写 Game mode 故事脚本](writing-story-scripts.md)）会用指定曲目覆盖以上所有选择，直到该动作结束。以上均未设置时，播放 Engine 自己的音乐。玩家若选择了自己的音乐来源（Music DJ、Spotify），则播放该来源：玩家的选择始终优先。

#### Capability API 1.346：人物

`mapPack.people` 是一个 `.people.json` 文件（已声明资源），为包中各世界的具名人物补充形象和内容。人物来自世界本身，可能由生成器生成并命名，也可能通过手动编辑加入（Pixelforge 或 World 选项卡），因此像其他人一样站在各自地点；这个文件说明他们是谁：

```json
{
  "peopleVersion": 1,
  "people": [
    {
      "person": "p3-e1",
      "portrait": "people/maud.png",
      "expressions": { "happy": "people/maud-happy.png", "angry": "people/maud-angry.png" },
      "sprite": "maud-walk",
      "description": "Keeper of Thrushwick's bells, older than she lets on.",
      "voice": "Slow, warm, and fond of proverbs about weather.",
      "lore": [{ "keys": ["bells", "bell tower"], "content": "The bells have rung the year out for 200 years." }]
    }
  ],
  "lore": [{ "name": "The Held Autumn", "keys": ["autumn", "harvest"], "content": "The year has not turned." }]
}
```

- `person` 是包中某个世界的人物 ID(`<place id>-<n>`，手动添加的则为 `-e<n>`)，该人物必须在世界中有名字。
- `portrait` 和 `expressions`(`neutral`、`happy`、`sad` 及其他旁白表情) 是包资源中的图片。玩家遇到该人物后，头像会显示在 Journal(冒险日志) 中，其台词会使用对应表情。
- `sprite` 是包自身的图像图块中的角色，供其在城镇和地点地图上行走时使用，替代自动分配的形象。
- `description`、`voice` 和 `lore` 会成为每个 Experience 新游戏创建的世界书（_Experience 名称_：人物），从第一回合起生效：每个人物一条，由其名字引入；每条 `lore` 按自己的关键词引入；文件自身的 `lore` 也每项一条。

#### Capability API 1.347：同伴

人物可以成为同伴，供队伍招募，因此即使队伍缺少治疗、侦察或黑暗中的光源，也不会无法完成故事要求的事。

```json
{
  "person": "p3-4",
  "portrait": "people/hob.png",
  "companion": {
    "role": "Healing and herb lore",
    "sheets": {
      "5e-2014": {
        "v": 1,
        "level": ["level"],
        "builds": [
          { "at": 1, "build": { "abilities": { "wis": 16 }, "fields": { "level": 1, "class": "Cleric" } } },
          { "at": 3, "build": { "abilities": { "wis": 16 }, "fields": { "level": 3, "class": "Cleric" } } }
        ]
      }
    }
  }
}
```

- `sheets` 按规则集 ID 保存同伴可以加入的每种规则集游戏的人物卡。`v` 是这些构建所针对的人物卡版本（旧版本像已存储的人物卡一样迁移）。
- `level` 指定该规则集中保存角色等级的人物卡字段，取它们的和（多职业人物卡每个职业一个字段）。每个构建的等级字段之和必须等于其 `at`，构建按等级递增。
- 同伴加入时使用队伍已达到的最高等级所对应的构建（队伍低于所有构建时，取最低的），之后每回合结束时，只要队伍达到了更高构建的等级，就向上升级。玩家已将人物卡提升到构建之上的，保持原样，绝不降级。生命值、资源池和状态与构建分开保存，因此升级会保留它们。应为同伴需要可玩的每个等级提供一个构建。
- 故事通过 `recruit` 和 `dismiss` 动作招募和遣散他们。Game Master 会获知有哪些同伴、在哪里、能提供什么，也只能招募这些人（指名其他人的 `[party_change]` 会被拒绝）；玩家自己库中的角色仍可加入。
- 同伴像其他招募的角色一样加入：进入队伍列表，携带自己的角色卡和人物卡，并参与战术战斗。在他们没有对应人物卡的规则集游戏中，加入时使用空白人物卡。

带同伴的人物文件需要 1.347；不带则需要 1.346。招募或遣散人物的故事需要 1.347，且所指名的每个人物都必须是包的人物文件中的同伴。

#### Capability API 1.350：导出前检查地图包

编写工具（Pixelforge）可以在导出包之前，让 Engine 按读取已安装地图包的相同方式检查整个地图包，无需安装：

```
POST /api/game/experience/check
{ "mapPack": { ...the manifest's gameSurface.mapPack block },
  "files": { "map/valley.worldkit.json": { ...parsed JSON }, ... },
  "assets": [{ "path": "people/maud.png", "bytes": 48213 }, { "path": "music/valley.ogg", "bytes": 3100000 }] }
```

`files` 包含该块指定的所有 JSON 文件（设定包、世界、图块、生物包、人物），内容为已解析的 JSON；`assets` 按路径和大小列出包的其他资源（图片、音频）。返回值为 `{ "ok": true | false, "minor": <n>, "issues": [{ "path": "...", "message": "..." }] }`：`minor` 是地图包需要的 Capability API 次版本（1.`minor`），`issues` 按块中的键（`mapPack.music.default`）或所在文件列出每个问题。清单自身的规则（已声明资源、曲目 ID、音频大小）会全部报告；文件检查则和安装时一样，在第一个问题处停止。

#### Capability API 1.351：固定季节

世界的故事可以无视日期，将地点固定在某个季节（`seasons` 和 `season` 动作，见[编写故事脚本](writing-story-scripts.md#seasons)），世界的战场也可以绘制季节（`seasons` 行和 `seasonKeys`）。带有任一种的地图包都需要 1.351。大地图通过 `GET /api/game/:chatId/overworld` 的 `seasons` 返回这些固定的季节（地点 ID 映射到季节，`*` 表示整个世界）；生成的战场则在 `seasons` 中携带地块的初始季节，以 `"x,y"` 为键。

<a id="capability-api-1355-ruleset-overlays"></a>

#### Capability API 1.355：规则集叠加层

Experience 的地图包可以在该 Experience 启用期间，给游戏所用规则集追加内容：它自己的生物、状态和物品，这些不应由规则集包提供。

```json
"mapPack": { "kit": "...", "rulesets": [{ "ruleset": "5e-2014", "overlay": "rules/5e.overlay.json" },
                                        { "ruleset": "dnd5e", "overlay": "rules/dnd5e.overlay.json" }] }
```

每个 `.overlay.json`(和地图包的其他文件一样声明为资源) 按 ID 对应一个规则集。从文件（`local/<id>`）或仓库（`<owner>/<id>`）导入的规则集使用其裸 ID 对应的叠加层，除非地图包也指定了其完整 ID：

```json
{ "overlayVersion": 1,
  "creatureTags": [{ "id": "unreaped", "label": "Unreaped" }],
  "conditions": [{ "condition": "owed_frost_held", "effects": ["own-attacks-disadvantage"] }],
  "sheetConditions": [{ "id": "owed_frost_held", "label": "Held by the Frost" }],
  "creatures": [{ "id": "the-owed", "label": "The Owed", "creature": { ... } }],
  "catalogs": { "magic_items": [{ "id": "lantern-of-dusk", ... }] } }
```

`creatureTags` 加入规则集的 `combat.creatureTypes.tags`，`conditions` 加入 `combat.conditions`，`sheetConditions` 加入 `sheet.live.conditions`，`creatures` 加入 `creatures` 目录，`catalogs` 的每个列表加入相应 ID 的目录。启用 Experience 的该规则集游戏会将这些内容全部合并后使用（故事战斗、`give`、Game Master 自己的使用都包括在内），并重新完整验证规则集：若叠加层的条目不符合规则集，或复用了已有 ID，则丢弃整个叠加层，游戏继续使用原规则集。`POST /api/game/experience/check` 将每个叠加层与已安装的相应规则集合并，并报告不符合之处。

从 Capability API 1.367 起，叠加层也可以添加人物卡轨道：`"tracks": [{ "id": "owing", "label":
"Owing", "min": 0, "max": 20, "default": 0 }]`，结构与规则集的 `sheet.live.tracks` 相同，并加入其中。叠加层声明的轨道会显示在人物卡上，由人物卡命令推进，并保存故事 Held Ground 或棋盘光照规则留下的标记。带有添加轨道的叠加层的地图包需要 1.367。

#### Capability API 1.357：地下城外观与手工制作地图的 Game Master 描述

Experience 的手绘地图可以采用 Experience 自己的地下城美术素材，不限于库中的洞穴、地穴、神殿和空间站套装，也可以用自己的描述告知 Game Master。

```json
"mapPack": { "kit": "...", "dungeons": ["looks/corn-maze.tilepack.json", "looks/snowfield.tilepack.json"] }
```

每项都是按地下城套装布局的图像图块包（`tilePackVersion` 2）：`dn_floor`、`dn_wall`、`dn_liquid`、`dn_prop0` 到 `dn_prop7`(`dn_liquid` 可以和库中的套装一样带边缘块)。至少必须绘制 `dn_floor` 和 `dn_wall`；其余回退为纯色。手绘地图（`edits.maps`）的 `pack` 若是其中一个 ID，就会优先使用它，而非库中同 ID 的包。包之间的 ID 不得重复。

手绘地图也可以带给 Game Master 的自定义描述：

```json
"words": { "floor": "stubbled earth", "wall": "walls of standing corn", "liquid": "a ditch of rainwater",
           "props": ["a scarecrow", null, "a corn-dolly shrine"] }
```

`props` 每项对应一个物件槽位，0 到 7（未描述的槽位用 `null`）。Game Master 随后会获知：“一个手工制作的地点（留着茬的土地、直立玉米构成的墙），里面有一道雨水沟；其中有：稻草人（2 个）、玉米皮偶神龛”，而非仅获知它是手绘的。两项功能都需要 Experience 声明 1.357。

<a id="capability-api-1359-items-that-cost-a-story-number"></a>

#### Capability API 1.359：消耗故事数值的物品

叠加层可以指定一些物品，其使用会消耗（或增加）Experience 的某个故事数值型标志：

```json
{
  "overlayVersion": 1,
  "storyUses": [{ "item": "magic_items/jar-of-someone-elses-death", "flag": "debts_settled", "add": -2, "atLeast": 2 }]
}
```

`item` 是合并后规则集中的 `catalog/entry`(叠加层自己的物品也算)，每个只能指定一次。在战斗中，如果标志值（计入尚未记录的消耗）低于 `atLeast`，就会拒绝使用该物品（行动者人物卡上的物品）：“Jar of Someone Else's Death 需要 2 点 Debts Settled；队伍只有 1 点。”战斗接受的使用会随游戏保存，下一次故事回合由 Engine 记录一次（`spend="<id>"`），受标志的 `min` 和 `max` 限制，并告知 Game Master 消耗了什么。每个标志都必须是地图包某个故事中的数值型标志。带 `storyUses` 的地图包需要 1.359。

#### Capability API 1.360：超过六人的队伍，以及永不参战的同伴

故事战斗的变体可以面向超过六人的队伍，或不设上限（`"party": { "min": 7 }`），故事条件也可以检查队伍人数（`{ "partySize": { "is": ">=", "value": 7 } }`；见[编写故事脚本](writing-story-scripts.md#conditions)）。

人物文件中的同伴可以永不参战：

```json
{ "person": "p3-7", "companion": { "role": "Keeps the ledger", "noncombatant": true, "sheets": { ... } } }
```

非战斗同伴随队旅行，Game Master 会获知这位同伴永不参战。这类同伴不计入队伍人数（用于战斗变体和 `partySize` 条件），也不会被放入战斗。包含这类同伴的人物文件需要 1.360。

### Capability API 1.372：GM 设置值

`contributions.gameSurface.setup.defaults` 指定在 Game 向导中选取 Experience 时填入哪些内容。Pixelforge 的 Experience 选项卡会写入它。所有键都可选，玩家仍可修改每个值：

```json
"setup": {
  "defaults": {
    "name": "The Held Autumn",
    "genre": ["Fantasy"],
    "setting": "Sallowmarch, a valley where nothing has died for forty years.",
    "tone": ["Whimsical", "Dark"],
    "difficulty": "Normal",
    "rating": "sfw",
    "language": "English",
    "combatStyle": "tactical",
    "playerGoals": "Find out why the year will not turn.",
    "preferences": "Quiet dread over gore.",
    "gameSpecialInstructions": "Keep the valley's names.",
    "artStylePrompt": "Muted autumn watercolour.",
    "intro": { "mode": "defined", "text": "The leaves have not fallen in nine years.", "locked": true }
  }
}
```

- `name`：最多 100 个字符。
- `genre` 和 `tone`：各有 1 到 12 个名称，每个最多 60 个字符，不含逗号。各列表拼接后不超过 200 个字符。
- `difficulty`：`Casual`、`Normal`、`Hard` 或 `Brutal`。
- `rating`：`sfw` 或 `nsfw`。
- `combatStyle`：`classic`、`tactical` 或 `narrated`(1.878)。
- 文本上限：`setting` 4,000 个字符，`language` 100 个，`playerGoals` 和 `preferences` 2,000 个，`gameSpecialInstructions` 2,000 个，`artStylePrompt` 500 个。

`intro` 是 Game Master 的开场消息（1.339），规则与故事脚本的 `intro` 相同（见[编写故事脚本](writing-story-scripts.md#the-intro-message)）。只有这个值可以锁定。锁定的开场消息在向导中只读，无论设置提交什么，游戏都会用它开场。游戏保留开始时的开场消息（`chat.metadata.gameExperienceIntro`）。它优先于故事自身的 `intro`。导入设置文件时保留文件自己的值，关闭 Experience 也不会清空已填入的值。

### Capability API 1.373：Experience 文件

仅包含图片、音乐和数据的 Experience 可以通过一个 `<id>.experience.json` 文件分享，无需包 zip。玩家从 Game 向导的 Experiences 区块通过 **Import an experience file**(导入 Experience 文件) 导入，无需智能体目录。

其清单的 `kind` 为 `"kind": ["experience"]`，不含其他类型，需要 `capabilityApi` 1.373 或更新版本，且不携带代码：`entrypoints` 是 `{}`，`permissions` 为空，没有 `restartRequired` 或 `prepareBeforeStart`，`contributions.slots` 恰好为 `["game-surface"]`。`files` 中每个文件都是 `.png`、`.jpg`、`.jpeg`、`.gif`、`.webp`、`.ogg`、`.mp3`、`.wav` 或 `.json`。包不绘制自己的游戏界面；Experience 通过其 `gameSurface` 贡献项工作（设置、地图、世界、生物包、音乐）。

文件是 JSON，键按以下顺序排列：

```json
{"format":"marinara-experience","version":1,
"manifest":{ ... },
"files":{
"art/portrait.png":"iVBORw0KGgo...",
"music/theme.ogg":"T2dnUwAC..."
}}
```

- `manifest` 是上述包清单，最多 1 MB，排在所有文件之前。
- `files` 将清单 `files` 中的每条路径映射到其标准 base64 字节（填充仅在末尾，内部没有空白或换行）。列出的每个文件恰好出现一次，不得有其他文件。
- 路径不使用转义，因此含引号、反斜杠、控制字符或孤立代理项的路径会被拒绝。

发送任何内容之前，向导只读取文件开头，直到清单结束，并展示审查信息：名称、版本和说明、导入大小、图片、音乐和数据各占多少，以及 Import(导入) 和 Don't import(不导入)。Import 将文件发送到 `POST /api/capability-packages/experience-file`(内容类型为 `application/vnd.marinara.experience+json`)。服务器边接收边读取，将每个文件写入临时文件夹，并对照清单检查大小和 `sha256`。不匹配、缺失、多余、被截断或版本比已安装版本更旧的文件都会被拒绝，写入的内容全部不保留。

每个文件的内容还必须与扩展名匹配。图片通过角色卡导入使用的签名检查（`isAllowedImageBuffer`），且必须与扩展名指定的类型相同，因此命名为 `.png` 的网页或 SVG 会被拒绝。图片存储时会移除元数据：PNG 仅保留绘制所需的数据块（移除 `tEXt`、`zTXt`、`iTXt`、`eXIf` 和 `iCCP`）；JPEG 移除除 JFIF 和 Adobe 之外的 APP 段及注释（因此不保留 EXIF 方向）；GIF 移除注释、纯文本和应用扩展，但保留循环次数；WebP 移除 EXIF、XMP 和 ICC 数据块。音乐必须是格式正确的 Ogg Vorbis 或 Opus（检查每页校验和，原位清空注释和封面）、MP3（移除 ID3 和 APE 标签）或 WAV（仅保留 `fmt `、`fact` 和 `data` 数据块）。数据文件必须是 UTF-8 JSON。图片或音频结束之后的任何内容都会被丢弃。安装后的清单记录存储文件的大小和哈希。较新版本会像目录更新一样替换已安装版本。Experience 文件不能替换同 ID 的其他类型包。

Experience 绝不以包 zip 的形式被接受。智能体目录只有在产物 URL 以 `.experience.json` 结尾时才会列出它。Engine 通过相同的读取器、检查和元数据移除流程安装该文件；文件清单与目录列出的不一致则拒绝。若某个 Experience 目录条目（`kind` 为 `experience`，或有 `game-surface` 槽位）使用其他产物，则在下载任何内容之前就拒绝，首次启动时的目录安装也会跳过 Experience。已安装的 Experience 继续可用。

Pixelforge 0.45.0 将 Experience 导出为这种文件，也只打开 Experience 文件。

### Capability API 1.18：在 Game 向导中保留 Experience 设置

`game-surface` 包可以使用架构版本 2 和 Capability API 1.18 声明 `contributions.gameSurface.setup`。Engine 保留通常的七个设置步骤，包括 Party、目标、模型和世界书。只有新游戏提供 Experiences；重新打开已有游戏的设置会保留其 Experience 和包配置。没有此声明的包继续使用原有的设置对话框。

```json
{
  "setup": {
    "seed": { "key": "seed", "label": "World seed" },
    "config": { "generate": true, "packWanted": true },
    "requires": { "enableCustomWidgets": false }
  }
}
```

三个字段均为可选。声明的种子会显示在所选 Experience 下方，并带有 Randomize 按钮。种子是 0 到 4294967295 之间的无符号整数；空白、小数、负数、指数或十六进制输入都会阻止 Start。宿主将数值种子和声明的常量写入 `experienceConfig`；`config` 不能包含种子键。常量序列化后不得超过 8,000 个字符。种子标签是包作者提供的显示文本；省略它即可使用 Engine 的本地化标签。

声明的小组件要求在 Experience 处于启用状态时强制生效。宿主把控件设为声明的值并锁定，同时说明是哪个 Experience 设置的。导入设置文件无法覆盖声明的值。玩家自己之前的选择原样保留，一旦关闭这个 Experience 就会恢复。这些 Experiences 会隐藏空间地图设置控件，因此不会启动单独的地图草稿、模板或构建器。

Lorebooks 步骤最多可选择 100 条已启用的单独条目，也包括尚未附加的世界书中的条目。已禁用的世界书、条目和聊天排除设置都会得到遵守。这些 ID 通过 `GameSetupConfig.activeLorebookEntryIds` 传递。在 `/game/setup` 中，它们作为额外的强制条目加入：跳过概率判定，但仍受常规 Token 上限约束。全局、绑定角色和已附加的世界设定仍参与常规扫描。包也可以从设置配置中读取同一组已选 ID，用于自己的世界生成请求。导入的条目 ID 如果在这台机器上不存在，会报告并跳过。

导入设置文件时，会恢复已安装且兼容的 Experience 及其有效数值种子，但会丢弃任意包配置。常量由当前清单重新提供。文件里没有可用的 Experience 种子时，预先填好的随机种子保持不变。已有游戏会跳过 Experience 导入并说明原因。创建快照会保留 Experience 名称和种子，用于设置摘要。

如果世界必须在首个回合前准备完毕，请独立使用现有的启动就绪声明。将 API 1.18 声明为包的最低要求；旧宿主无法理解此设置声明。

### Capability API 1.71：按智能体读到的样子读取消息

在 Roleplay 中，一条消息可以带有不属于其 `content` 的耳语。Engine 运行的每个智能体都会读到这些耳语，现在自行读取聊天的包也能读到同样的文本。`persistence.listMessages(chatId)` 返回的每条记录都多了 `agentContent`：即 Engine 智能体读到的消息。每条耳语都留在原位，标为 `[Private whisper to <name>: …]`；只有耳语的消息，读到的就是它的耳语。带面具的说法显示为 `[mask: show="…" truth="…"]`，玩家只会读到 `show`。角色递交的文档（例如一封信）跟在消息后面。玩家的私人笔记不包含在内。

`agentContent` 只在 Roleplay 聊天中存在。其他模式下没有它，房主主持的多人模式房间里也没有，那里所有人都能看到智能体写出的内容。`content` 始终不变：它仍是公开文本。`extra` 也不变：它是消息保存的数据，在任何模式下都包含每一条耳语。绝不要把由它生成的文本展示给耳语对象以外的玩家或角色，也绝不要展示面具的真相。

```ts
const messages = await api.runtime.persistence.listMessages(chatId);
const history = messages.map((message) => message.agentContent ?? message.content);
```

旧 Engine 不提供这个字段，因此读取 `agentContent ?? content` 的包无需声明 1.71。它和 `listMessages` 一样需要 `chat-read` 权限。耳语是私密的：包根据耳语写下的任何内容，例如一条笔记或一段记忆，都可能传到耳语对象以外的角色那里。

### Capability API 1.68：把搜索查询作为查询嵌入

`embeddings.embed(texts, signal?, inputType?)` 接受第三个参数：搜索文本要传 `"query"`，例如召回查询。文本默认为 `"document"`。有些嵌入模型要求给查询加前缀，有些还要求给文档加前缀：e5 和 nomic-embed-text 对两者各加一个，Snowflake Arctic Embed v2 只给查询加。Engine 会加上正确的前缀。查询被当作文档嵌入时，召回效果会变差。其他模型，包括内置的 MiniLM 嵌入器，无论哪种类型都不加前缀。输入类型不会改变 `spaceId`，因此已存向量仍可比较，无需重新嵌入任何内容。

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const [queryVector] = (await embeddings.embed([query], signal, "query")) ?? [];
const memoryVectors = await embeddings.embed(memoryTexts, signal); // documents
```

旧 Engine 会忽略第三个参数，因此包始终可以传入它，无需声明 1.68。输入类型要作为第三个参数传入，绝不要放进选项对象：旧 Engine 会把第二个参数直接作为中止信号交给服务商。

### Capability API 1.67：在编辑器中打开角色

浏览器视图新增 `openCharacter(characterId, { tab })`。它会打开角色编辑器，有指定标签页时就打开到该标签页，这样包可以把用户带到它所读取的角色卡字段。旧 Engine 没有这个方法：显示链接前，先检查 `openCharacter` 是否存在。

从 #9191 开始，`tab` 也接受选项卡内的区域：`character-sheet`、`image-instructions`、`sprites` 和 `gallery` 都在 **Images** 选项卡内。`sprites` 和 `gallery` 原本是单独的选项卡，旧链接仍可用。角色的自拍指令（`conversationImageInstructions`）已从 `convo` 移到 `image-instructions`。#9191 之前的 Engine 无法识别这个 ID，会从编辑器顶部打开。

```ts
if (typeof props.openCharacter === "function") props.openCharacter(characterId, { tab: "image-instructions" });
```

### Capability API 1.66：来自包对话线程的场景

角色扮演场景通常从 Conversation 分支出来（`/scene`）。持有新权限 `scenes` 的包可以让它自己的对话线程（比如私信线程）作为场景的起点。这个场景就是普通的场景聊天：同样的规划器、提示词偏好对话框、场景指令、End scene、Discard 和 Convert 控件，结束时也同样写入角色记忆。线程那一侧归包负责：规划器读取什么、场景进行期间的锁定，以及回顾摘要如何处理。

```ts
export async function activate({ api }) {
  api.registerSceneOrigin({
    // Planning context, or null when the thread no longer exists.
    getContext: async (threadId) => ({
      characterIds: [creatorCharacterId],
      personaId,
      connectionId: null, // the Engine's default connection
      transcript: [{ speaker: "Mina", content: "Come to my shoot tonight?" }],
      notes: "Stage persona, limits and anything else the scene writer must respect.",
    }),
    // Lock the thread. Return false when it already has an active scene.
    claim: async (threadId, { sceneChatId, characterIds }) => lockThread(threadId, sceneChatId),
    // Unlock and receive the outcome.
    release: async (threadId, end) => {
      if (!(await holdsLock(threadId, end.sceneChatId))) return;
      if (end.kind === "concluded") await saveRecap(threadId, end.summary);
      await unlockThread(threadId);
    },
  });
}
```

浏览器视图（`home-browser-tab`）会收到这些属性：

- `startScene({ originId, prompt?, planHint?, plan?, data?, initiatorCharacterId?, initiatorName? })` 会打开场景提示词偏好对话框，规划并创建场景，然后打开它的聊天。传入 `plan`(一个 `SceneFullPlan`：名称、描述、隐藏情境、第一条消息、场景系统提示词、分级、关系历史、参与指南、背景、角色阵容) 就可以自己编写场景；这时会跳过对话框和 Engine 规划器，场景完全按计划创建。它解析为 `{ chatId }`；用户取消或创建失败时解析为 `null`(用户会看到原因)。这个辅助函数始终使用包自己的 ID。它只是便利工具，不是安全边界：场景路由接受任何包 ID，所以 `getContext` 只能返回玩家在那个线程里本来就能看到的内容。
- `openChat(chatId)` 会跳转到某个聊天，用于锁定线程上的“Go to scene”按钮。
- `focusSceneOriginId` 是用户从场景返回时（Back、End scene、Discard）要显示的线程。显示之后调用一次 `onFocusSceneOriginHandled()`。

重要规则：

- `data` 是这个场景自己的设置，是一个最多 4,000 字符的普通 JSON 对象。Engine 会把它随场景保存，并传给 `claim(originId, { sceneChatId, characterIds, data })`，以及以 `end.data` 的形式传给 `release`，这样每个场景都可以自行决定：`claim` 可以不加锁就接纳场景（返回 `true`，什么都不保存），`release` 可以解锁但不接收回顾摘要，或者按场景要求的范围接收它。
- 只有 `getContext` 是必需的。只想启动场景的包可以省略 `claim` 和 `release`：这样什么都不会锁定，同一个起点可以同时运行任意数量的场景，场景结束时也不会传回任何内容（**Back**(返回) 仍会回到包）。只省略 `release` 可以加锁而不接收结果，只省略 `claim` 可以接收结果而不加锁。
- 每个包只有一个提供者；再次注册会替换它，停用会移除它。
- `characterIds` 必须是 Engine 中的角色；未知 ID 会被丢弃，没有任何已知角色的上下文会被拒绝。未知的 `personaId` 视为没有。`notes` 会提供给规划器，并与对话记录一起作为隐藏上下文提供给场景编写者。它没有固定的长度限制，只有放不进模型的上下文窗口时才会缩短。
- `claim` 在场景聊天创建之后运行。返回 `false` 会以 409 丢弃场景聊天；抛出错误会以 503 丢弃它。`getContext`、`claim` 和 `release` 各有 8 秒时限：超时的 `getContext` 或 `claim` 算作失败（503，场景聊天会被移除），超时的 `release` 会记录日志后丢弃。
- `release` 会收到 `concluded`(带 `summary`、`description`、`scenario`、`rating` 和角色阵容)、`abandoned`、`deleted` 或 `converted`。它必须是幂等的，并且必须忽略没有持有锁的场景。抛出错误的 release，或者在包未激活时到达的 release，会记录日志后丢弃：无论哪种情况，场景聊天都保持结束状态，所以要通过 `chat-read` 读取场景聊天来清理过期的锁。它的元数据中有 `sceneStatus`，已结束的场景还有 `sceneSummary`。
- 对于来自包的起点，Engine 不会向任何 Conversation 写入内容。结束时的角色记忆与 Conversation 场景完全一样地保存。

声明的 `capabilityApi` 早于 1.66 时，清单中的 `scenes` 会被拒绝。

<a id="capability-api-1376-home-browser-fullscreen"></a>

### Capability API 1.376：Home 浏览器全屏

`home-browser-tab` 视图会收到 `capabilityProps.browserFullscreen`：

- `active`：此安装包当前是否填满 Home 浏览器的内容区域。
- `setActive(boolean)`：为当前活动安装包进入或退出全屏。
- `enterLabel` 和 `exitLabel`：切换按钮使用的本地化无障碍标签。

这是应用内全屏：Home 的标签页、地址栏和书签会隐藏，但 Engine 顶栏仍可使用。它不会调用浏览器的 Fullscreen API，也不要求浏览器支持全屏。该状态是临时的，离开安装包或 Home 后会重置。安装包的每个页面都应提供退出按钮，并用 `aria-pressed` 反映 `active`。属性更新必须更新按钮，不能替换尚未填写完的表单。依赖此控件的安装包应声明 Capability API 1.376 或更高版本；旧安装包可以保留现有布局。

<a id="capability-api-1814-cache-the-stable-part-of-a-package-prompt"></a>

### Capability API 1.814：缓存包提示词中不变的部分

借助 `api.runtime.languageModels` 写作的包，可以标出提示词中每次调用都相同的那部分在哪里结束：在传给 `chatComplete` 的某条消息上设置 `cacheBreakpoint: true`。到这条消息为止（包括这条消息）的提示词会被缓存，之后以相同文本开头的调用，在这部分上的花费就会更少。把指令、人物卡和到目前为止的故事放在前面，让它们在每次调用之间逐字节保持相同，再把会变化的内容放在标记的消息之后。

这次调用和该连接上的其他调用一样，遵循连接的 **Enable prompt caching**(启用提示词缓存) 设置（1.840）。关闭时，Engine 不会请求任何缓存，也会忽略标记；不过自行缓存的服务商仍会缓存，Claude (Subscription) 也是如此。开启时：

- Anthropic：Engine 会在每条标记的消息上放置一个缓存断点，包括系统消息，而且不会自行添加断点。没有标记消息的调用，按连接的缓存位置缓存：最后一条系统消息，以及 **Cache depth**(缓存深度) 位置上的那条消息。缓存保留 5 分钟或 1 小时（见 1.815）。缓存写入的价格高于输入价格，但只需支付一次；读取的价格只是输入价格的一小部分。具体费率取决于模型，见 Anthropic 的模型定价。Anthropic 最多接受四个断点：标记的消息更多时，以最后四条为准。没有文本的标记消息会改为标记它前面的那条消息。短于模型最低长度的前缀不会被缓存，照常计费。
- OpenAI、Gemini、xAI 和 DeepSeek 会自行缓存相同的前缀：标记不会带来任何变化。
- OpenRouter 不接受这个标记：调用按连接的缓存位置缓存。自定义 OpenAI 兼容端点会忽略它。
- Claude (Subscription)：Agent SDK 会自行缓存，不会发送标记。

服务商报告这两项时，`usage` 会给出 `cachedPromptTokens`(从缓存读取) 和 `cacheWritePromptTokens`(写入缓存)。`promptTokens` 仍按服务商的方式计数。在 Anthropic 和 Claude (Subscription) 上，它只包括既没有从缓存读取、也没有写入缓存的输入，因此整个提示词是 `promptTokens + cachedPromptTokens + cacheWritePromptTokens`；调用被缓存之后，`promptTokens` 就会降为未缓存的尾部。OpenAI 兼容路由（包括 OpenRouter）和 Gemini 已经把缓存的 Token 计入 `promptTokens`，再加一遍就会重复计算。

旧版 Engine 会忽略这个字段，因此包始终可以设置它。包依赖这项缓存或缓存用量时，请声明 1.814。

```ts
const model = await api.runtime.languageModels.resolveForRequest({ connectionId });
const result = await model.chatComplete([
  // Marking the instructions too keeps them read from the cache when the story so far changes.
  { role: "system", content: instructions, cacheBreakpoint: true },
  { role: "system", content: storySoFar, cacheBreakpoint: true },
  { role: "user", content: nextTurn },
]);
const cacheRead = result.usage?.cachedPromptTokens ?? 0;
```

<a id="capability-api-1815-choose-how-long-a-package-prompt-stays-cached"></a>

### Capability API 1.815：选择包提示词缓存多久

`chatComplete` 接受 `cacheTtl: "5m" | "1h"`：它决定这次调用的提示词在 Anthropic 上、以及在通过 OpenRouter 使用的 Claude 上缓存多久。连接的 **Extended token caching (1 hour)**(延长 Token 缓存，1 小时) 开启时，无论调用要求什么，缓存都保留一小时（1.840）。它关闭时，`"1h"` 会请求一小时，`"5m"` 或省略这个选项则为 5 分钟。同一个前缀相隔五分钟以上才再次出现时，就选用 `"1h"`，例如玩家阅读期间、每个场景都会复用的故事上下文。1 小时缓存的写入费用高于 5 分钟缓存，所以只有在这一小时内再次读取该前缀时才划算。

在 **Enable prompt caching** 关闭的连接上，此选项不起作用，因为什么都不会缓存。自行缓存的服务商（OpenAI、Gemini、xAI、DeepSeek）会忽略它。Claude (Subscription) 无论如何都会缓存：`"1h"` 或连接的 1 小时缓存会向 Agent SDK 请求一小时，`"5m"` 会请求 5 分钟；没有 `cacheTtl` 时，沿用 Claude 对该账号的默认设置，和它在聊天中一样。

旧版 Engine 会忽略此选项，因此包始终可以传入它。包依赖此选项时，请声明 1.815。

<a id="capability-api-1851-help-icon"></a>

### Capability API 1.851：帮助图标

`__MARINARA_HOST__.components.HelpTooltip` 是 Engine 共用的 `?` 帮助图标：传入 `text`，并可按需传入 `label`、`ariaLabel`、`side`、`wide` 或 `icon: "info"`。悬停或轻点时会显示帮助内容，打开一个会自动关闭其他已打开的提示。请做特性检测；不需要任何权限。

### Capability API 1.859：右键菜单

`__MARINARA_HOST__.components.ContextMenu` 是 Engine 共用的、锚定于指定位置的右键菜单：传入 `x`、`y`、`items`（每项为 `{ label, onSelect, icon?, disabled?, destructive?, hint?, checked?, toggle?, dividerBefore? }`）和 `onClose`，还可选传入 `align`、`side`、`autoFocus`、`destructiveTone`、`zIndex`、`catchOutside`，或用于弹出窗口的 `targetDocument`。使用前先检查它是否存在；不需要权限。

<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>

### Capability API 1.850：运行时世界书放置与分组

`api.registerLorebookProvider(handler, { timeoutMs })` 允许包返回世界书条目，交由 Engine 放置。选项参数是可选的。它需要 `prompt-context` 和 `chat-read` 权限（处理函数会在 `scanMessages` 中收到消息文本），以及针对当前聊天的 `registerLorebookClaims` 认领。请对该可选方法做特性检测，或在包依赖此功能时声明 Capability API 1.850。注册会返回一个清理函数；停用时会移除该提供者，并拒绝来自已结束激活期的注册调用。

处理函数接收 `(request, context)`，返回 `{ entries, handledLorebookIds?, diagnostics? }`。`request` 包含 `chatId`、`chatMeta`、`characterIds`、`personaId`、`activeLorebookIds`、`excludedLorebookIds`、`scanMessages`、`presetOutletNames`、`previewOnly` 和 `generationTriggers`。这里的排除列表包含用户和宿主的排除项，不含包认领。`presetOutletNames` 列出已启用预设分区中 `{{outlet::name}}` 宏里去重、去掉首尾空白后的名称；已禁用的分区和分组会被省略，名称保持区分大小写。`context` 标识包及其版本，并携带调用方的能力上下文。每个提供者都会拿到自己的一份 `request` 副本（包括数组和 `chatMeta`），因此修改它既不会影响 Engine 的扫描，也不会影响其他提供者；认领列表和其他宿主扫描状态不在其中。`request.mode` 是权威的聊天模式，优先于 `chatMeta.chatMode` 和 `chatMeta.mode`。`regenerateMessageId` 标识备选回复所替换的消息，没有替换对象时始终为 `null`，绝不是 `undefined`，例如新回复，或像预设编辑器预览那样根本不产生回复的扫描。如果当前模式没有对应的地图，`currentLocation` 为 null；否则包含从 World Maps 解析出的当前地点的 `{ locationId, path, lorebookEntryIds }`。预览会以 `previewOnly: true` 运行同一个提供者；处理函数应返回选中的条目，但不要记录任何状态。提供者不会在托管的多人房间中运行，也不会用于玩家明确选定的精确条目列表。Conversation 聊天的 Peek prompt 不运行世界书提供者（它不会传入提供者扫描），因此提供者返回的世界书内容会出现在实际生成中，但不会出现在那里。

每条贡献都必须包含 `lorebookId`，且该世界书必须由返回贡献的包认领。Engine 会对未认领的贡献发出警告并将其丢弃。带有 `entryId` 时，Engine 会解析已启用的已存储条目，并校验它确实属于该世界书。已禁用的世界书、条目和上级文件夹、被排除的来源智能体以及用户排除设置依然优先。不带 `entryId` 时，请提供 `content`；`id` 和 `name` 是可选的，Engine 会按包为内联 ID 加上命名空间。内联贡献同样要求目标世界书存在、已启用且已被认领，并遵守用户和来源排除设置。所有贡献都遵守该世界书的聊天范围。如果已存储条目的来源消息备选回复缺失或未处于活动状态，该条目会被排除。

| 条目字段 | 行为 |
| --- | --- |
| `content` | 覆盖内联或已存储条目的原始模板。省略时使用已存储的内容。Engine 会在放置前展开 include 并解析宏。 |
| `position` | `before`、`after`、`depth` 或 `outlet`。默认使用已存储的位置；内联条目默认为 `before`。 |
| `depth`, `role` | 默认使用已存储的值，或深度 `4`、角色 `system`。可用角色为 `system`、`user` 和 `assistant`。 |
| `outletName` | 具名 outlet 目标。默认使用已存储的名称。未命名的 outlet 没有注入目标。 |
| `order` | 与同一位置下的原生条目按顺序穿插排列；默认使用已存储的顺序或 `100`。 |
| `groupTag` | 相邻且可见、去掉首尾空白后共用同一非空标签的条目，会按预设的 `xml`、`markdown` 或 `none` 格式合并为一个外层包裹。Before、After 和每个具名 outlet 桶各自独立分组；深度分组还要求深度和角色相同。宏解析后内容为空的条目会被丢弃，因此空分组不会输出任何内容。 |
| `score`, `source` | 可选的激活元数据，会保留在扫描结果中。 |

提供者返回的条目按条目 ID 去重，且以提供者的放置设置为准，同时保留已存储的图片。仅含图片的已存储条目在解析后的文本为空时仍保持激活。已存储的提供者条目会使用按聊天设置的限次（Ephemeral）覆盖值，并在纳入真实回合时消耗一次计数；预览不会改变剩余次数。内联条目没有持久化的倒计数。提供者不会推进原生的保持（Sticky）、冷却（Cooldown）或延迟（Delay）状态，并维持所覆盖世界书中条目原有的状态。提供者条目不计入 Engine 的世界书 Token 预算：它们由包自行选出，由包自己控制检索预算。

提供者共享提示词上下文默认的 2 秒时限。注册时的 `timeoutMs` 可将其延长至 5 秒；调用方显式传入的超时优先，但受同样上限约束。如果抛出异常、超时、返回非数组的畸形 `entries`，或者提供者在轮到它之前或其处理函数运行期间被释放或替换（过期的结果会被丢弃），则仅把该包认领的世界书交回原生扫描。提供者处理的是本次扫描本身排除的认领；不会再次调用认领解析器。交回原生扫描有一个例外：如果另一家没有提供者的包也认领了同一本世界书，它会留给那个包的提示词上下文贡献者（以及该贡献者失败时的已认领世界书回退扫描），这样失败的提供者不会把同一本书第二次塞进提示词。预设预览不运行贡献者也不做回退扫描，因此它只为拥有提供者的包选择一次认领列表，同时用于排除和分派：仅由没有提供者的包认领的世界书会留在原生扫描中，在选择之后才注册的提供者不会在本次扫描中运行，在选择之后被释放的提供者则会把它的世界书交回。用户和宿主的排除设置依然有效。成功返回 `{ entries: [] }` 表示已处理所认领的世界书，不会触发回退扫描。`handledLorebookIds` 默认覆盖该包的全部认领；显式指定一个子集时，其余已认领的世界书会交给原生扫描处理。API 1.849 的提示词上下文贡献者保留其原有的已认领世界书重扫行为。

<a id="capability-api-1849-lorebook-management-for-packages"></a>

### Capability API 1.849：面向包的世界书管理

面向自行管理世界书的包（例如 Lorebook Manager），用于支撑其关系图、检索以及回合后更新器。

`api.runtime.resources` 上的**条目读写**方法（均为可选，使用前请做特性检测）：

- `listLorebookSummaries(lorebookIds?)` 返回世界书及其条目的摘要信息：`name`、`description`、`tag`、`keys`、`secondaryKeys`、`enabled`、`constant`、`locked`、`relationships` 和 `updatedAt`，不包含正文内容。适合用于路由、关系图，以及用低成本模型批量筛查大量条目。
- `createLorebookEntry(lorebookId, entry)` 创建一条条目并将其返回（包含 ID）。
- `updateLorebookEntry(entryId, patch)` 只修改补丁中指定的字段并返回该条目；ID 未知时返回 `null`。已锁定的条目会被拒绝修改，除非补丁只用于解锁它。
- 这两项写入都会按世界书编辑器的模式进行校验（格式错误的字段会抛出异常，未知字段会被丢弃），并像编辑器自身保存那样同步更新角色卡的内嵌世界书。

**世界书认领。** `api.registerLorebookClaims(resolver)` 需要 `prompt-context` 权限。每次扫描时，Engine 都会调用 `resolver({ chatId, chatMode, chatMeta })`，它返回的世界书 ID 会在该聊天的 Engine 自身扫描中被跳过。无论被认领的世界书是通过何种方式附加的（聊天、角色、用户角色或全局），都会被跳过，它所属的 World Maps `current_location` 条目也一并跳过。当包通过自己的提示词上下文贡献者自行注入这些世界书时使用此功能，避免重复注入。

- 解析器必须是同步且轻量的，应直接根据包保留在内存里的状态作答（例如它的聊天绑定关系）。抛出异常或返回 Promise 的解析器不会认领任何世界书。
- 不会向聊天写入任何内容。包被禁用或卸载后，认领即终止；托管的多人房间不运行包上下文，因此认领也不生效。
- 认领适用于构建提示词的各类扫描（生成、聊天的 Peek prompt、重试、世界书测试扫描）以及智能体在其中读取的世界书上下文。预设编辑器自身的预览会直接构建提示词，不运行包上下文，因此会在原生扫描中保留已认领的世界书。开启了 Advanced memory 的 Roleplay 聊天是例外：它的预览会经过试运行，后者会运行包上下文并应用认领。认领不会在成员关系检查、`{{include::}}`、智能体世界书触发器，或用户显式挑选的条目（Game 设置、Game 世界书自选条目）中隐藏世界书。
- 扫描会在贡献者之前运行，因此被认领的世界书只会由包注入。如果在回合运行时其贡献者抛出异常、超时或尚未注册，Engine 会按没有认领时的常规方式重扫该包认领的世界书（关键词、常驻条目、当前地点条目；不含嵌入检索和 Decision 语句），在当次扫描剩余的世界书 Token 预算内将结果放到原本属于该包文本的位置，从而不丢失设定内容。同一回合中已由另一认领方交付的世界书不会被重扫，已在扫描中由 1.850 世界书提供者覆盖的世界书（由其放置，或交回原生扫描的）也不会被重扫。恢复的条目视为本回合自身的一部分：Individual 群聊回合仍会丢弃限定给其他角色的条目，且条目的图片也会一并带入。有一个例外：按回复者分别扫描世界书的 Individual 群聊对话在该回合不会获得重扫。当可选的模型调用失败时，仍应返回本地结果：回退只是兜底措施。
- 聊天的 Lorebooks 区域会在被认领的世界书上显示“Handled by <package name>”。`GET /api/chats/:id/lorebook-claims` 返回 `{ claims: [{ packageId, packageName, lorebookIds }] }`。

**更长的贡献者时限。** `api.registerPromptContext(contributor, { timeoutMs })` 可以申请介于默认 2 秒和 5 秒之间的时限，供需要对候选条目做一次模型调用的贡献者使用。每多一秒都会延迟回复，因此在调用耗时过长时请返回本地回退结果，并只申请实际需要的时长。

**EntityRef。** `LorebookEntry.relationships` 的键可以是裸条目 ID，也可以是指向其他对象的带类型引用 `<kind>:<id>`：`char:`、`persona:`、`book:`、`loc:`、`npc:`、`item:`、`itemdef:`、`lore:`。`@marinara-engine/shared` 导出了 `parseEntityRef`、`formatEntityRef`、`toRelationshipKey`(条目以裸 ID 存储，其余均带类型前缀；可能会被反向解析成其他类型的条目 ID，例如 `loc:5` 或 `lore:abc`，则保留显式的 `lore:` 前缀) 和 `remapEntryRelationships`。复制世界书时，会重新映射本世界书内部条目之间的关联，并保留其他所有关联。在 1.849 之前，角色卡、用户角色和跨世界书的关联会丢失。

<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>

### Capability API 1.848：宿主选择器、浮动窗口和编辑器深层链接

`__MARINARA_HOST__.components` 新增了共用的可搜索选择器（`CharacterSelect`、`LorebookPickerField`、`LorebookListField`、`LorebookPickerWindow`、`PickerField`、`PickerListField`、`PickerListWindow`）以及 `FloatingWindow`。在智能体详情视图中渲染的包还会收到 `onOpenCharacter(characterId)` 和 `onOpenPersona(personaId)`，与 `onOpenLorebook(lorebookId, entryId?)` 并列；向后者传入 `entryId` 会直接跳转并展开对应的世界书条目。无需权限。

<a id="capability-api-1847-switched-off-lorebook-folders"></a>

### Capability API 1.847：关闭的世界书文件夹

`runtime.resources.listLorebooks()` 返回的每条记录都带有 `disabledFolderIds`：所有已关闭文件夹以及其内部所有子文件夹的 ID。游玩时会跳过 `folderId` 在该列表中的条目，无论条目自身的 `enabled` 是什么值，因此从世界书条目构建提示词的包也应该跳过这些条目。旧版 Engine 不包含该字段：把缺失的列表当作没有任何文件夹关闭，或者声明 1.847。

```ts
const books = await api.runtime.resources.listLorebooks(ids);
for (const book of books) {
  const off = new Set(book.disabledFolderIds ?? []);
  const entries = book.entries.filter((entry) => !off.has((entry as { folderId?: string | null }).folderId ?? ""));
}
```

<a id="capability-api-1853-add-and-change-wardrobe-items"></a>

### Capability API 1.853：添加和修改衣橱项目

包可以给角色卡或用户角色卡添加服装或形态，也可以修改一个项目。两项操作都需要 `character-write`，都和编辑器对同一张卡的保存操作排在同一队列里，而且都不用传卡片版本。早期引擎没有这些方法，调用前先检查。聊天会保存项目 ID，所以不提供删除操作。

- `wardrobe.addItem(ownerId, { name, kind, summary?, description?, tags?, triggerTags?, default? })` 把项目加到末尾，并以 `list` 中的格式返回项目，包含新 ID。`kind` 为 `"outfit"` 或 `"form"`。
- `wardrobe.updateItem(ownerId, itemId, changes)` 修改指定字段并返回项目。`null` 可清除 `summary`、`description`、`tags` 或 `triggerTags`。ID 不会改变，`itemId` 必须填写项目 ID。
- `list` 也新增了 `summary`：Character Tracker 和 Persona Stats 挑选服装时看到的一行描述。没有摘要时，该字段为空，它们会读 `description` 的开头。摘要最多保留 120 个字符。
- `default: true`（仅限服装）会把项目设为默认服装，取代原来的默认服装。`false` 会取消默认。和 `setTags` 一样，`triggerTags` 中不在 `tags` 里的条目会被丢弃。
- 不能写入图片和立绘文件夹。包看不到的项目字段和此次调用没涉及的项目都原样保留。
- 两个方法都会在以下情况抛出错误：所有者或项目未知、字段未知或格式有误、缺少名称或类型（`addItem`）、形态被标为默认，或者衣橱已满。这些情况下不会保存。

### Capability API 1.846：从智能体页面打开包指南

每个已安装包的详情视图（`view="detail"`）都会通过 `capabilityProps` 收到 `onOpenDocs?: (guideId?: string) => void`。调用 `onOpenDocs()` 会打开包的文档窗口并显示概览，也可以传入已注册的主题 ID（例如 `onOpenDocs("setup")`），直接打开该主题。未提供或无效的标识会回退到 `"overview"`。旧版 Engine 的 `onOpenDocs` 为 undefined，因此调用时先用 `props.onOpenDocs?.(...)` 检查，或者声明 `1.846`。

使用 `"header": "engine"` 的包还会自动在标题栏的 **Manage package**(管理软件包) 旁显示 Engine 的 **Read how this agent works**(了解此智能体的工作方式) 书本按钮。

### Capability API 1.845：形态与默认服装、形态关键词

- 穿着的形态如果用正文替换 Appearance，就会脱下角色卡的默认服装。此时 `wardrobe.active(ownerId, { chatId })` 返回 `outfit: null`，不带 `outfitIsDefault`，除非聊天选了服装穿在形态外面。没有正文的形态会保留默认服装。在本来就会穿默认服装的情况下选用它，会报告 `outfitIsDefault: true`。
- 形态也支持关键词标签：`wardrobe.list` 会为形态提供 `triggerTags`，`wardrobe.setTags` 会保留它们。旧版 Engine 会丢弃形态的关键词。

### Capability API 1.844：聊天的玩家

聊天的玩家可以是 Personas 中的卡片，也可以是从 Characters 中扮演的卡片；卡片可以在两个库之间移动，不会离开原有聊天。`getChat` 和 `listChats` 现在为每个聊天提供 `player`：卡片的 `id` 和它当前所在的 `library`，聊天没有玩家或卡片已不存在时则为 `null`。

`personaId` 仍是存储中的 Personas 字段。用户扮演 Characters 中的卡片时，它为空；用户角色移到 Characters 后，它仍保留该卡片的 id，因此要读取 `player` 来确定用户扮演谁。旧版 Engine 不提供 `player`，这时才回退到 `personaId`。

```ts
const chat = await api.runtime.persistence.getChat(chatId);
const playerId = chat?.player !== undefined ? (chat.player?.id ?? null) : (chat?.personaId ?? null);
```

### Capability API 1.843：关键词标签

服装的标签可以用作关键词（从 1.845 起，形态也可以）。最近两条消息中只要有一条提到某个关键词（完整单词，不区分大小写），`<current_wardrobe>` 就会提醒旁白，该角色拥有这套服装或形态，每回合每个人最多三项。标签本身绝不会发送给模型。

- `wardrobe.list(ownerId)` 为每个项目提供 `triggerTags`：用作关键词的标签，是 `tags` 的子集，没有时为空（1.845 之前的形态也为空）。旧版 Engine 不提供这个字段。
- `wardrobe.setTags(ownerId, itemId, tags, { triggerTags })` 设置哪些标签用作关键词。不在 `tags` 里的项会被丢弃。从 1.845 起，形态也接受它们。未传入 `triggerTags` 时，只要对应标签还在，就保留已存的关键词，因此删除标签也会删除它的关键词。调用仍返回存储后的标签；关键词要从 `list` 读取。旧版 Engine 会忽略这些选项。

```ts
const { wardrobe } = context.api.runtime;
// Make "party" bring up the club outfit when the chat mentions it.
await wardrobe?.setTags(villagerId, "club", ["party", "night"], { triggerTags: ["party"] });
```

### Capability API 1.842：默认服装

角色卡可以把一套服装标为默认服装：聊天未选服装时就穿它。它在提示词、图像和立绘里的作用与选中的服装一样，但不会在聊天历史之后添加提醒。

- `wardrobe.list(ownerId)` 用 `default: true` 标记该项目。其他项目和旧版 Engine 都不提供这个字段。
- 聊天未选服装时，`wardrobe.active(ownerId, { chatId })` 会把默认服装作为 `outfit` 返回，并带上 `outfitIsDefault: true`。聊天脱下服装（包括默认服装）时，`outfit` 为 `null`，并带上 `outfitOff: true`。
- `wardrobe.setActive(ownerId, { chatId, outfitId: null })` 清除选择，让默认服装重新穿上。`setActive(ownerId, { chatId, outfitOff: true })` 会脱下服装，包括默认服装。同时传入 `outfitOff` 和 `outfitId` 会抛出异常。旧版 Engine 会忽略 `outfitOff`，因此需要依赖它时，先检查 `capabilityApi`。

```ts
const { wardrobe } = context.api.runtime;
const now = await wardrobe?.active(villagerId, { chatId });
// Swimming: take everything off, even the usual clothes, until the scene puts something on.
if (now?.outfit) await wardrobe?.setActive(villagerId, { chatId, outfitOff: true });
```

### Capability API 1.841：衣橱标签

衣橱项目可以带 `date`、`formal` 或 `sportswear` 之类的标签。用户在角色卡编辑器里添加标签，给服装归类。标签绝不会发送给模型，因此包可以按标签选择或排序服装，无需调用模型。

- `wardrobe.list(ownerId)` 的项目带有 `tags`：一个字符串数组，项目没有标签时为空。旧版 Engine 不提供这个字段。
- `wardrobe.setTags(ownerId, itemId, tags)` 替换一个项目的标签，不动角色卡其余内容。它返回存储后的标签：去掉首尾空白，每个最多 40 个字符，每个项目最多 20 个标签，不区分大小写去重（保留第一个的写法）。`[]` 清空标签。它与编辑器对同一张卡的保存操作依次执行，不需要角色卡版本。它需要 `character-write` 权限，所有者或项目不存在时抛出异常。旧版 Engine 不提供这个方法，因此调用前要检查。

和包对角色卡的其他写入一样，如果用户保存了一份在标签更改前就已打开的编辑器草稿，这次标签更改可能会被覆盖，因为编辑器会发送整个衣橱。标签应使用 `setTags`，不要使用 `resources.updateCharacterExtensions`：后者会替换整个 `wardrobe` 值，包没有传回的项目都会丢失。

例如，一个应用智能体在自己的存档里为两名村民选用带 `date` 标签的服装去约会，一个管理包则为还没有标签的衣橱做一次标注：

```ts
const { wardrobe } = context.api.runtime;
const items = (await wardrobe?.list(villagerId)) ?? [];
// Tags keep the spelling the user typed, so compare without case.
const dateOutfits = items.filter(
  (item) => item.kind === "outfit" && item.tags?.some((tag) => tag.toLowerCase() === "date"),
);
const outfit = dateOutfits[Math.floor(Math.random() * dateOutfits.length)];
if (outfit) save.villagers[villagerId].outfitId = outfit.id;

// A manager with character-write: one model run suggests tags, then each item is written alone.
for (const [itemId, tags] of Object.entries(suggestedTags)) {
  await wardrobe?.setTags?.(villagerId, itemId, tags);
}
```

<a id="capability-api-1840-package-calls-follow-the-connections-prompt-caching"></a>

### Capability API 1.840：包调用遵循连接的提示词缓存设置

通过 `api.runtime.languageModels` 发出的 `chatComplete` 调用，会和该连接上的其他调用一样，遵循连接的 **Enable prompt caching**、**Cache depth** 和 **Extended token caching (1 hour)** 设置。1.814 和 1.815 两节说明了每项设置对包调用的影响。

1.840 之前，即使连接的缓存已关闭，Anthropic 也会缓存带标记的调用，却从不缓存不带标记的调用；OpenRouter 在包调用上收不到 `cache_control`；Claude (Subscription) 只在带标记的调用上采用连接的 1 小时缓存，而且从不采用 `"5m"`；`cacheTtl` 优先于连接的 1 小时缓存。包无需任何改动。只有包依赖这一行为时，才声明 1.840。

### Capability API 1.839：衣橱

`api.runtime.wardrobe` 读取角色或用户角色编写好的衣橱。缺少 `wardrobe` 表示这是旧版 Engine。应用智能体可以在自己的存档里保留穿衣选择，不改变聊天的选择。

- `list(ownerId)` 返回 `{ id, name, kind, description, spriteFolder, pictures }` 项目。`kind` 是 `"outfit"` 或 `"form"`，`description` 是项目的正文，`spriteFolder` 是关联的文件夹名称，未关联或已删除时为 null。图片带有 `index` 和来自已保存图片说明的可选 `label`，绝不携带存储路径。未知所有者返回空列表。
- `readPicture(ownerId, itemId, index)` 返回 `{ base64, mimeType }`，图片已不存在时返回 null。这些读取无需权限。
- `active(ownerId, { chatId })` 用 `chat-read` 权限读取聊天的 `{ outfit, form }`。聊天不存在或项目 id 失效时，对应槽位返回 null。
- `setActive(ownerId, { chatId, outfitId?, formId? })` 用 `chat-write` 权限更改聊天的选择。未传入的槽位保持不变，null 清除槽位。每个 id 都必须指向一个存在且类型匹配的项目。旁白、Illustrator 和立绘从下一条回复起采用新选择。打开的聊天在重新加载聊天数据后显示改动，每条回复之后都会重新加载，所以在回合期间（由追踪器智能体）做的改动会随该条回复出现，聊天空闲时做的改动则会在下一条回复出现。

`sprites.resolve` 也接受 `wardrobeItem`，值为项目的 id。它当前有效的文件夹优先于 `outfit`；项目未知或文件夹已删除时，照常按服装匹配。文件夹规则与聊天相同：服装允许用其他立绘补足缺少的表情，形态则在文件夹包含某一类立绘时，只从该文件夹内选取这一类。客户端 `/api/sprites/:ownerId/match` 路由也接受相同参数。

例如，一个应用智能体在自己的存档里给村民穿上“Rain gear”，并显示那套服装的开心表情立绘。如果没有匹配的已保存立绘，它会读取衣橱图片，作为图像生成的参考：

```ts
const { wardrobe, sprites } = context.api.runtime;
const item = (await wardrobe?.list(villagerId))?.find((entry) => entry.name === "Rain gear");
if (item) {
  save.villagers[villagerId].outfitId = item.id;
  const picture = await sprites?.resolve(villagerId, {
    kind: "expression", expression: "happy", wardrobeItem: item.id,
  });
  if (picture?.source === "selected" || picture?.source === "library") return picture.sprite.url;
  const references = (await Promise.all(item.pictures.map(({ index }) =>
    wardrobe!.readPicture(villagerId, item.id, index),
  ))).filter((image) => image !== null).map((image) => image.base64);
  // Pass `referenceImages: references` when generating the missing happy picture.
}
```

<a id="capability-api-1838-persona-records-carry-the-card"></a>

### Capability API 1.838：用户角色记录自带角色卡

`runtime.resources.listPersonas()` 和 `createPersona()` 返回用户角色的方式，与 `listCharacters()` 返回角色的方式相同：

- `data` 是为该用户角色编写的角色卡（一个 CharacterData 对象）。名称、描述、性格、场景设定、示例对话和标签位于顶层；背景故事、外观、About me、颜色、图像外观和状态栏（`personaStats`）位于 `data.extensions`。
- `comment`、`avatarPath`、`isActive`（保存的文本 `"true"` / `"false"`）、`createdAt` 和 `updatedAt` 位于记录本身。
- `data.avatarPath` 重复记录里的 `avatarPath`，所以仍读取扁平行的包可以继续拿到真实的肖像路径。它是为兼容而保留的副本，不属于角色卡：请从记录里读取 `avatarPath`。

1.838 之前，`data` 是扁平的用户角色行（`data.appearance`，`data.tags` 为 JSON 文本）。两种形态都要读取，优先使用记录字段和 `data.extensions.<key>`，这样同一个包版本就能在较旧和较新的 Engine 上运行。写入（`createPersona`、`updatePersona`）接受的字段与以前相同。

<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>

### Capability API 1.858：像 Speak 那样清理语音文本

`services.tts.ttsService.cleanSpeechText(text)` 返回一句台词经用户保存的语音合成设置清理之后，应当朗读出来的文本。Speak(朗读) 和自动朗读会让每句台词都经过同样的清理，因此用 `speak` 或 `speakSequence` 为自己的台词配音的包，也会跳过用户在设置里选择跳过的内容，例如方括号里的文字、标签内的文字和代码块，并去掉 Markdown 和场景标签。没有剩下可朗读的内容时，它返回 `""`，这时就跳过这句台词。

- 它是同步的。它读取 Speak 已经加载的设置，从不调用服务器。设置加载完成之前，使用默认设置。
- 结果是供合成使用的单行纯文本。界面上继续显示原文。
- 它只清理文本。它不会为 **Only read dialogues**(只朗读对白) 挑出对白，也不会把一条回复拆分给各个说话人或选择声音；这些由 Speak 另外处理。开启 **Only read dialogues** 时，`cleanSpeechText('She walks. "Hello."')` 仍会返回旁白，所以为旁白配音的包要自己决定是否跳过它。
- 把清理后的文本同时传给 `prepareAudio` 和之后的 `speak` 或 `speakSequence`。缓存只凭 `cacheKey` 查找片段，因此用原始文本准备的片段会代替清理后的台词播放。

不需要任何权限。旧版 Engine 没有这个方法，因此请检查 `typeof ttsService.cleanSpeechText === "function"`，并保留你自己的清理逻辑作为回退。只有包离不开它时，才声明 1.858。

<a id="capability-api-1835-prepare-voice-clips-ahead"></a>

### Capability API 1.835：提前准备语音片段

`services.tts.ttsService.prepareAudio(text, options?)` 会把一句台词的音频片段生成到共享音频缓存中，但不播放。调用时使用之后 `speak` 或 `speakSequence` 会用到的相同文本和选项：`cacheKey`、`cacheAliases`、`voice`、`speaker`、`tone` 和 `audioConnectionId`。这样那次调用会立即开始播放，无需再次合成。

- 已缓存或正被其他调用生成的片段不会重复生成。
- 它从不停止或改变播放，因此包可以在一句台词播放时准备后面的台词。
- 没有文本或没有 `cacheKey` 的台词会被跳过，因为没有办法找到它的片段。
- `options.signal` 只停止等待。已发出的合成会继续并写入缓存，除非设置了 `abortCacheGenerationOnAbort`。

不需要任何权限。旧版 Engine 没有这个方法，因此请检查 `typeof ttsService.prepareAudio === "function"`，并保留台词出现时再配音的做法。只有包离不开它时，才声明 1.835。

### Capability API 1.834：已保存的立绘与图片选用规则

`api.runtime.sprites` 读取角色或用户角色已保存的立绘，让包先使用用户已有的图片，再考虑生成新图。不需要权限。旧版 Engine 没有它，因此要先检查是否存在。

- `list(ownerId)`：返回所有已保存的立绘，每张的格式为 `{ handle, kind, name, label, folder, url, mimeType }`。`kind` 为 `"expression"`（面部表情）或 `"full-body"`。`folder` 是立绘所在的文件夹，用户常按服装命名。SVG 立绘不会列出，因为图像模型都无法读取它们。
- `resolve(ownerId, { kind, expression?, outfit?, selected?, maxReferences? })`：按以下顺序选用图片。
  1. `selected`：用户选中的已保存立绘句柄，例如已装备服装的图片。只要它还存在，就优先使用：`{ source: "selected", sprite }`。
  2. 已经符合要求的已保存立绘：`{ source: "library", sprite, match }`。表情（全身图则是姿势）必须按名称匹配，服装则按文件夹名或名称中的部分匹配（`happy_winter_coat`，见[名称变体](../characters/sprites.md#name-variants)）。未指定表情时，匹配该服装的默认图片（neutral、idle、default）。表情正确但服装不同的图片不算匹配。
  3. 可用作绘图参考的已保存立绘：`{ source: "reference", references }`，最多 `maxReferences` 张（1 到 4，默认 4），按适合程度排序：该服装的图片、其他服装下的指定表情，再到默认面部图片和默认全身图片。用 `read` 读取，并作为 `referenceImages` 传给 `integrations.images.generate`。
  4. `{ source: "none" }`：根据角色描述绘图。
- `read(ownerId, handle)`：返回 `{ base64, mimeType, transparent }`，立绘已不存在时返回 null。`transparent` 表示图片已有透明背景，应保留原样，不要再去除背景。

包自己为明确选项保存的图片，例如 Otome Hearth 的服装或 Life Sim 的季节服装，优先于以上所有规则，无需调用接口。客户端视图可通过 `GET /api/sprites/:ownerId/match?kind=expression&expression=happy&outfit=winter%20coat` 得到相同结果。

```ts
const sprites = context.api.runtime.sprites;
const pick = sprites ? await sprites.resolve(characterId, { kind: "full-body", expression: "wave", outfit }) : null;
if (pick?.source === "selected" || pick?.source === "library") return pick.sprite.url;
const references =
  pick?.source === "reference"
    ? (await Promise.all(pick.references.map((entry) => sprites!.read(characterId, entry.handle))))
        .filter((picture) => picture !== null)
        .map((picture) => picture.base64)
    : [];
// Generate with `referenceImages: references`, and ask for a transparent picture only on a connection that can
// make one (its Transparent backgrounds setting).
```

<a id="capability-api-1816-animated-gif-images"></a>

### Capability API 1.816：动态 GIF 图像

`images.generate` 的请求可以带上 `animation: { frameCount?, frameDurationMs? }`，这时它会返回一个循环播放的 GIF：`mimeType: "image/gif"`、`ext: "gif"`，`images.save` 会把它存成 `.gif` 文件。`{}` 使用 Engine 的默认值，即 9 帧、每帧 200 ms。Engine 会把 `frameCount` 限制在 2 到 12 之间，把 `frameDurationMs` 限制在 20 到 2000 之间、步长为 10，并自行选择帧尺寸：取与 `width` 和 `height` 宽高比一致的最小有效帧，例如正方形是 816x816，9:16 是 608x1088。这种尺寸的 12 帧合计仍低于 OpenAI 文档写明的 8,294,400 像素。

只有 OpenAI 连接上的 GPT Image 2.6 Flare 或 Sunburst(`gpt-image-2.6-flare`、`gpt-image-2.6-sunburst`) 能生成 GIF。GIF 只根据提示词绘制：OpenAI 只在 `/v1/images/generations` 上生成 GIF，而这个端点不接受图片。下面这些请求，Engine 会在占用任何队列位置、发出任何付费调用之前就拒绝，并返回一个 `code` 为 `"animation-unsupported"` 的错误：

- 不能生成 GIF 的连接（ChatGPT (Codex login)、OpenRouter、NanoGPT、ToAPIs，或其他任何服务或模型）：“This image connection can't make GIFs. Use GPT Image 2.6 Flare or Sunburst on an OpenAI connection.”
- 附带图片，即非空的 `referenceImage` 或 `referenceImages` 项，或者 `referenceIsCanvas: true`：“A GIF is drawn from the prompt alone, so it can't start from a picture.”

空的 `referenceImages` 数组或空字符串不算图片。`POST /api/characters/avatar-generation` 的请求体接受同样的 `animation`，遇到上述拒绝时返回 400 `{ error, code: "animation-unsupported" }`。否则，它返回的 `image` 是一个 `data:image/gif;base64,…` URL。

服务对 GIF 请求返回静态图时，请求会失败，并报“The image service sent back a still picture instead of a GIF.”这次回复已经计费，所以算作一次失败的尝试；如果请求的备用连接能生成 GIF，就改用它尝试一次。不能生成 GIF 的备用连接会被跳过。和生成静态图时一样，连接的自定义参数可以添加 `complexity` 等选项，也可以设置 `quality`，但不能更改模型、尺寸或帧，也不能添加 `background`、`output_compression`、`stream`、`partial_images`、`response_format` 或 `prompt_rewriter`。GIF 请求只有在 `quality` 为 `low`、`medium`、`high`、`xhigh` 或 `max` 时才会发送它；使用默认值（Auto）时不发送这个字段，因此以 OpenAI 的默认值为准。

旧版 Engine 会忽略 `animation`，改为画一张静态图，这会花掉一张图片的费用。请求之前先检查 Engine，免得旧版 Engine 为一张你并不想要的静态图收费：

- 客户端包读取 `__MARINARA_HOST__.capabilityApi`。
- 服务端包读取 1.816 新增的 `api.runtime.capabilityApi`。旧版 Engine 不提供这个值，所以值缺失就表示是旧版 Engine。

```ts
const host = context.api.runtime.capabilityApi;
const makesGifs = !!host && (host.major > 1 || (host.major === 1 && host.minor >= 816));
const result = await context.api.runtime.integrations!.images.generate(source, baseUrl, apiKey, serviceHint, {
  prompt,
  width: 1024,
  height: 1024,
  ...(makesGifs ? { animation: {} } : {}),
});
const isGif = result.mimeType === "image/gif";
```

在 1.816 Engine 上，捕获 `code === "animation-unsupported"` 后改画一张静态图。只有包离开 GIF 就无法工作时才声明 1.816。无需权限。

<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>

### Capability API 1.817：告诉包某个聊天已创建分支

`long-term-memory:runtime` 服务可以添加可选的 `chatBranched({ chatId, parentChatId })` 方法。聊天创建分支时，Engine 会调用它一次并等待它完成：时间点在分支路由完成复制（消息、元数据和快照）之后、返回新聊天之前，因此在调用内部已经可以读取分支的消息和 `branchParentChatId` 元数据。包可以借此在任何人读取之前修正这份副本。

出错的调用和耗时超过几秒的调用会记录日志后忽略；无论哪种情况，分支都会照常返回。没有这个方法时，一切照旧。旧版 Engine 从不调用它，因此包在收不到这次调用时也必须能正常工作。无需权限。

### Capability API 1.818：使用包自行选择的连接生成嵌入

`api.runtime.embeddingsFor(connectionId)` 从包自身设置指定的来源解析嵌入，而不是使用 `resolveEmbeddings()` 所跟随的智能体连接。与 `resolveEmbeddings()` 不同，它绝不会回退到应用全局的 **Embeddings**(嵌入) 默认值。

| `connectionId` | 解析结果 |
| --- | --- |
| `null` | 内置的本地 MiniLM 嵌入模型。 |
| 连接 ID | 该连接自身的嵌入来源：它的 **Embedding provider**(嵌入服务商)、**Embedding endpoint URL**(嵌入端点 URL) 和嵌入模型，与 **Test embedding**(测试嵌入) 的解析方式相同。 |
| 不对应任何连接的 ID，或没有可用嵌入来源的连接 | `null`。记录日志并返回，不抛出异常。 |

返回的宿主与 `resolveEmbeddings()` 结构相同：`spaceId`、`label` 和 `embed(texts, signal?, inputType?)`，采用相同限制（128 段文本，总计 200,000 个字符）和 1.68 的输入类型。调用失败时，`embed` 返回 `null`。每个来源都有自己的 `spaceId`，因此设置变更后要重新嵌入已保存的向量。

```ts
const runtime = api.runtime;
const chosen = settings.embeddingConnectionId ?? null; // null: the built-in local model
const embeddings =
  typeof runtime.embeddingsFor === "function"
    ? ((await runtime.embeddingsFor(chosen)) ?? (await runtime.embeddingsFor(null)))
    : await runtime.resolveEmbeddings();
const [queryVector] = (await embeddings?.embed([query], signal, "query")) ?? [];
```

旧 Engine 没有这个方法，因此调用前要检查是否存在，并像示例一样回退。只有包离不开它时才声明 1.818。不需要权限。

<a id="capability-api-1820-showing-a-package-in-agent-activity"></a>

### Capability API 1.820：在智能体活动中显示包

`chat-activity` 槽位会在聊天的智能体活动面板中放入你自己的卡片；这个面板由聊天抽屉和 Tracker panel 中的智能体活动图标打开。在 `contributions.slots` 中声明它，并注册一个 `activity` 视图；Engine 会为每个有客户端入口、且由该聊天运行的活跃包挂载一个元素（包的 ID 位于聊天已启用的智能体中）。它出现在智能体状态和输出之后、自定义智能体已保存的输出之前。

```json
{ "contributions": { "slots": ["chat-activity"] } }
```

元素会收到 `chatId` 和打开包自身智能体页面的 `onOpenAgentSettings()`，以及常规的能力标识和本地化 props。Engine 不会在元素周围添加框架：自行绘制卡片，没有内容时不渲染任何东西。客户端代码加载后，空元素不占空间。只要挂载了任意包卡片，面板就不会显示“No agent activity yet”，所以需要空闲提示时自行显示。

必须声明相应版本：早于 1.820 的 Engine 会拒绝该清单，因此声明 `chat-activity` 的包必须声明 1.820。

#### 显示包正在忙或需要关注

`__MARINARA_HOST__.stores.agent.getState().setPackageActivity(packageId, chatId, { busy?, alert? })` 会点亮该聊天的智能体活动图标（`packageId` 是清单中的 `id`），无论图标位于聊天抽屉、弹出窗口还是 Tracker panel。只要有包报告 `busy: true`，图标就像聊天自身智能体运行时那样旋转；`alert: true` 则显示提示圆点。省略的字段保留原值，两者都为 false 的条目会被移除。信号按聊天保存，因此切换聊天只显示对应聊天的信号。

```ts
const agent = globalThis.__MARINARA_HOST__?.stores.agent?.getState();
agent?.setPackageActivity?.(id, chatId, { busy: true });
try {
  await doWork();
} finally {
  agent?.setPackageActivity?.(id, chatId, { busy: false });
}
```

Engine 绝不会自行清除信号，即使 `activity` 元素已卸载也一样（面板关闭时，图标反而最有用）：包必须自行清除它，重新加载或调用 `reset()` 会清除全部信号。切换聊天不会清除。忙碌或发出提醒的包也算有活动，因此面板不会显示“No agent activity yet”；把信号与 `activity` 卡片搭配使用，让面板有内容可显示。旧 Engine 没有这个方法，因此如上例所示，先检查它是否存在。只有包离不开它时才声明 1.820。不需要权限。

### Capability API 1.833：列出聊天的 World State 快照

`persistence.getGameState(chatId)` 只返回最新提交的 World State。`persistence.listGameStates(chatId)` 按消息顺序返回每条消息当前备选回复已提交的快照，每条记录的格式与 `getGameState` 相同。包可以读取追踪器为任意消息保存的故事内日期，无需让模型从文本中查找。

没有已提交快照的消息、为用户未保留的备选回复保存的快照、所属消息已被删除的快照，以及未关联消息的快照，都不会列出，因此最后一条记录可能与 `getGameState` 不同。它需要 `chat-read` 权限，与 `getGameState` 相同，而且是只读的。旧版 Engine 没有这个方法，因此如上例所示，先检查它是否存在。只有包离不开它时才声明 1.833。

```ts
const states = (await api.runtime.persistence.listGameStates?.(chatId)) ?? [];
```

<a id="capability-api-1391-advanced-memory-scene-summaries-and-the-memory-block"></a>

### Capability API 1.391：Advanced memory(高级记忆) 场景摘要与记忆块

`persistence.listChatSummaries(chatId)` 还会返回 `advancedMemory`：聊天中已启用且已完成的 Advanced memory 场景摘要，按写入顺序排列；重新生成某个场景的摘要后，它会移到末尾，因此要按故事顺序排列时，应使用 `startMessageId`。每条摘要都有 `id`、`sceneId`、`kind`（`"scene"`）、`title`、`content`、`timeline`、`startMessageId`、`endMessageId`、`audienceCharacterIds`、`sourceFingerprint`、`updatedAt` 和 `memory`。旧聊天可能保留同一场景的多个副本，它们的 `sceneId` 相同。常驻、临时、摘录和回想记录不在此列表中。

`long-term-memory:runtime` 服务可以添加可选的 `summaryMemoryInstruction()` 方法，返回一个段落或 `null`。当聊天将 Long-Term Memory(长期记忆) 列为活跃智能体时，Engine 会把该段落附加到每个场景摘要的首轮请求中（场景拆成多部分时，每个部分都如此），并要求在同一份 JSON 回复中提供一个 `"memory"` 字符串。Engine 会原样存储该字符串，并将它作为 `memory` 返回；Engine 从不解析它，因此其格式由包决定。分成多部分生成摘要的场景会得到每个部分的记忆块，并用空行连接；合并请求不会看到这些记忆块。该段落最多 4,000 个字符。

回复没有记忆块时、手动编辑摘要后，以及在 1.391 之前写入的记录中，`memory` 都为 `null`。没有这个方法，或聊天没有列出 Long-Term Memory 时，摘要请求保持不变。

记忆块是根据整个场景写成的单个扁平字符串，包含某些参与者从未看到的消息；与回顾摘要不同，它没有按读者划分的部分。向角色展示记忆的包必须自行根据 `audienceCharacterIds` 筛选记录。

旧版 Engine 不返回 `advancedMemory`：先检查它是否存在，或声明版本 1.391。

```ts
const scenes = (await api.runtime.persistence.listChatSummaries?.(chatId))?.advancedMemory ?? [];
```

### Capability API 1.390：Engine 绘制智能体页面标题栏

带有 `contributions.agentDetail` 的安装包可以设置 `"header": "engine"`。此时，Engine 会绘制与其他智能体页面相同的标题栏：返回按钮、商店横幅和徽标、名称、当前打开聊天的 Active 开关、**Read how this agent works**(了解此智能体的工作方式) 书本按钮（自 1.846 起），以及管理安装包的操作。`detail` 视图会收到两个额外属性：`engineHeader: true` 和 `headerSlot`，后者是标题栏操作区域中的一个元素。设置了 `engineHeader` 时，请隐藏自己的标题栏，并通过 React portal 或 `appendChild` 将额外的标题栏按钮（例如“添加记忆”或帮助）渲染到 `headerSlot` 中。首次渲染时，`headerSlot` 为 `null`，因此请等待下一次属性更新。没有此标记时，安装包仍像以前一样保留整个页面。设置此项时，请声明 Capability API 1.390。

<a id="capability-api-1389-hide-or-show-messages-from-the-ai"></a>

### Capability API 1.389：对 AI 隐藏或显示消息

`persistence.setMessagesHiddenFromAI(chatId, messageIds, hidden)` 会对 AI 隐藏某个聊天的消息，或重新显示它们，作用与 Engine 摘要功能中的 **Hide summarised messages**(隐藏已摘要消息) 相同。它需要 `chat-write` 权限，会修改消息及其所有备选回复。找不到聊天时会拒绝调用。

- 不属于这个聊天的消息 ID 会被忽略。
- 用户手动设置过可见性的消息绝不会被修改。
- 返回本次调用实际改变了标志的消息 ID。已经隐藏的消息（例如被摘要功能隐藏的消息）不会返回，所以要记录返回的 ID，之后只重新显示这些消息。

旧版 Engine 没有这个方法：先检查它是否存在，或声明版本 1.389。

```ts
const hidden = (await api.runtime.persistence.setMessagesHiddenFromAI?.(chatId, messageIds, true)) ?? [];
```

<a id="capability-api-1388-a-service-only-the-engine-can-read"></a>

### Capability API 1.388：只有 Engine 能读取的服务

包注册的每个服务，其他所有包都能通过 `runtime.services.get(key)` 读取。如果服务只供 Engine 使用，例如由 Engine 在生成期间调用的运行时，就传入第三个参数：

```ts
api.registerService("my-package:runtime", service, { hostOnly: true });
```

Engine 自己查询时仍会返回该服务。任何包通过 `runtime.services.get` 查询它都会得到 `null`，包括注册它的包。释放服务会清除这个标志，因此可以重新注册同一个键而不设置它。早于 1.388 的 Engine 会忽略这个参数，服务在那里仍可读取；不要依赖 `hostOnly` 在旧版 Engine 上保密。

<a id="capability-api-1387-read-a-chats-summaries"></a>

### Capability API 1.387：读取聊天摘要

`persistence.listChatSummaries(chatId)` 返回引擎为聊天保存的摘要，安装包无需再从聊天元数据里解析摘要。与 `listMessages` 一样，它需要 `chat-read` 权限，并返回副本：

- `day` 和 `week`：按日期组织的 Conversation 摘要（`"DD.MM.YYYY"`，每周用周一的日期标识），每条都是 `{ summary, keyDetails }`。
- `rolling`：按聊天顺序排列的滚动摘要条目，包括已禁用的条目（检查 `enabled`）。如果聊天只有旧版单条摘要，会将其作为一条带 `origin: "legacy"` 的条目读取，日期使用聊天最后更新的时间。
- `gameSessions`：Game 游戏中每次过往会话的摘要。每条都会补齐：缺失的文本字段读作 `""`，缺失的列表读作 `[]`，旧版 `revelations` 列表并入 `keyDiscoveries`，缺失的 `sessionNumber` 使用条目的位置（从 1 开始）。没有日期的条目使用聊天最后更新的时间。

聊天没有摘要或找不到聊天时，返回空值。旧版引擎没有这个方法：先检查它是否存在，或声明版本 1.387。

```ts
const { day, week, rolling, gameSessions } = (await api.runtime.persistence.listChatSummaries?.(chatId)) ?? {};
```

<a id="capability-api-1386-open-a-connection-and-raw-generation-for-packages"></a>

### Capability API 1.386：打开连接，以及从安装包生成原始文本

浏览器视图会收到 `openConnection(connectionId)`。它会打开指定已保存连接的编辑器，因此，提供连接选择功能的安装包可以使用 **Edit connection**(编辑连接)，无需自行实现提供商设置。关闭编辑器后，Home 会返回安装包的标签页；如果通过其他方式离开，例如打开聊天，就不会返回。桌面布局会在编辑器打开期间卸载 Home 和安装包视图，因此要先保存用户输入的内容。旧版 Engine 没有此函数，显示按钮前应先检查 `openConnection` 是否存在。

```ts
if (typeof props.openConnection === "function") props.openConnection(connectionId);
```

浏览器安装包也可以直接通过已保存的连接生成文本，无需自己的服务器部分：使用宿主 API 客户端调用 `POST /api/generate/raw`，客户端会添加 CSRF 和管理员请求头。

- `connectionId`：已保存的连接。默认使用该连接保存的参数；`parameters`（`temperature`、`maxTokens`、`maxContext`、`topP`、`topK`、`minP`、`frequencyPenalty`、`presencePenalty`、`reasoningEffort`、`verbosity`、`serviceTier`、`customParameters`、`enabledParameters`）会逐字段覆盖它们。
- `messages`：1 到 200 条 `{ role: "system" | "user" | "assistant", content }` 消息。相邻且角色相同的消息会合并，提示词会像 Engine 自身的生成请求一样调整到模型上下文可容纳的范围。
- `streaming`：设为 `true` 时通过服务器发送事件返回结果；否则返回 `{ content, runId }` 或 `{ aborted: true, runId }`。
- `runId`：此次运行的标识。使用 `{ runId }` 调用 `POST /api/generate/raw/abort` 可停止运行，关闭请求也会停止运行。
- `debugMode`（1.386）：传入浏览器视图的 `debugMode`。其值为 true，或服务器启用了 `DEBUG_AGENTS` 时，服务器会记录最终发送给提供商的消息和回复。请求正文采用严格校验，旧版 Engine 会拒绝该字段；只有声明了 1.386 的安装包才能在值为 true 时发送它。

事件包括 `raw_started`（`{ runId }`）、`token`（下一段文本）、`result`（`{ content }`，完整文本）、`aborted`、`error`（错误消息）、由 Engine 备用连接作答时的 `fallback_used`，以及始终位于最后的 `done`。

<a id="capability-api-150-professor-mari-actions"></a>

### Capability API 1.50：Professor Mari 操作

拥有新权限 `mari-actions` 的包可以向 Professor Mari 提供命名操作。它以自己的 ID 注册一个服务；Mari 的 `package_service` 工具列出所有操作，并在用户要求时执行其中一个。

```ts
export async function activate({ api }) {
  api.registerService("mari-actions:my-package", {
    list: () => [
      {
        name: "add-idea",
        summary: "Give a Creator an idea for a post.",
        inputs: { accountId: "The Creator.", text: "The idea." },
      },
    ],
    run: async (name, input, { signal }) => {
      const parsed = schemas[name]?.safeParse(input);
      if (!parsed?.success) return { ok: false, status: 400, error: "Invalid input." };
      return { ok: true, value: await doIt(name, parsed.data, signal) };
    },
  });
}
```

重要规则：

- 键必须是注册包自身的 `mari-actions:<package-id>`。缺少权限或使用其他包的 ID 注册会抛错，确保 Mari 执行的操作始终属于它所指的包。
- `list()` 返回 `{ name, summary?, inputs? }` 条目。名称由 1 至 80 个字母、数字、`.`、`_` 或 `-` 组成；其他条目不显示。Mari 会读取 `summary` 和 `inputs`，请用清楚的文字编写。仅前 50 个操作可见或可执行；每个操作最多向 Mari 展示 40 个输入，输入名截为 80 个字符，每段文本截为 300 个字符。`list()` 必须在 5 秒内返回，否则略过该包的操作。
- `run(name, input, { signal })` 只会接收列表中的名称和不超过 64,000 字符的普通 JSON 对象。输入来自模型，执行前须用自己的 schema 验证。返回 `{ ok: true, value }` 或 `{ ok: false, status?, error }`；Mari 只看错误文本的前 2,000 个字符。用户停止 Mari 或经过 5 分钟后，`signal` 会中止；Engine 此时不再等待，因此也应停止工作。
- Engine 在 Mari 读取前省略 `value` 中的数据 URL，并截断长回复。应返回 ID 和短文本，而不是文件。
- 列表查询是只读的。每次执行在 Mari 的 Permissions mode 中都算变更：Plan 拒绝，Manual 等待用户接受操作。Engine 无法预览或撤销包操作，所以不显示带 **Undo**(撤销) 按钮的更改卡片。难以恢复的变更应提供自己的撤销操作。因此，Plan 也会拒绝只读操作。
- 停用或移除包会移除其操作。

声明的 `capabilityApi` 早于 1.50 时，清单中的 `mari-actions` 会被拒绝。

### Capability API 1.36：包成就

拥有新增 `achievements` 权限的包可以向主页的 **Achievements**(成就) 面板添加徽章、读取解锁状态，以及解锁徽章。面板会在 Engine 自身的徽章之后，用以包名称为标题的区块显示它们。

```ts
export async function activate({ api }) {
  api.registerAchievements([
    { id: "first_run", title: "First Run", description: "Ran the package once.", iconPath: "art/first-run.png" },
    {
      id: "ten_runs",
      title: "Regular",
      description: "Ran the package ten times.",
      target: 10,
      readProgress: () => runs,
    },
  ]);
  // Later, when the package decides a badge is earned:
  if (await api.runtime.achievements.unlock("first_run")) celebrate();
}
```

需要了解的规则：

- ID 使用 `<packageId>.<id>` 命名空间。内置 ID 没有点号，因此两者不会冲突。宿主接受本地 ID 或带命名空间的 ID，并拒绝该包未亲自注册的任何 ID。
- `unlock(id)` 只有在本次调用实际解锁了徽章时才返回 `true`。`isUnlocked(id)` 和 `list()` 读取状态；`list()` 返回该包自身的徽章及进度。
- 计数由包负责。分级徽章必须同时设置 `target` 和 `readProgress` 回调，或两者都不设置；当计数达到目标时，Engine 会在检查自身分级徽章的同一轮处理中将其解锁。请将计数器保存在持久化宿主中。回调若抛出异常，或未在 **2 秒**内完成，则报告为零并记入日志。与工具一样，这只限制异步等待：阻塞事件循环的同步工作无法被中断。
- `iconPath` 是包的资源根目录内的路径，通过包资源路由提供。锁定的卡片仍显示锁图标。图片加载失败时，卡片回退到 `icon`（默认值为 `trophy`）。
- `title` 和 `description` 是显示文本。语言包可以通过 `capabilityAchievements.<packageId>.<id>.title` 和 `.description` 覆盖它们。
- **每个包最多 32 枚徽章**。一批注册中只要有一个无效条目，整批就都不注册。
- 停用或移除包会隐藏其徽章。与 Engine 自身的徽章一样，解锁记录会保留，并在包恢复后再次显示。

`api.registerAchievements` 和 `api.runtime.achievements` 只存在于支持这一新版 API 的 Engine 中，因此使用它们的包需声明 `capabilityApi` 1.36。

<a id="capability-api-135-agent-home-widgets"></a>

### Capability API 1.35：智能体 Home 小组件

智能体包可为 Home 小组件网格提供最多三张卡片。Engine 不会自行放置；用户在 **Home widgets**(主页小组件) 窗口中添加、隐藏和恢复，卡片按智能体分组；要调整顺序，在 Home 上拖动卡片。Engine 管理网格、边框和布局，包负责卡片内部。

将 `home-widget` 插槽与小组件定义一起声明：

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 35 },
  "kind": ["agent"],
  "permissions": ["ui"],
  "entrypoints": { "client": "client.js" },
  "contributions": {
    "slots": ["home-widget"],
    "homeWidgets": [
      {
        "id": "latest",
        "label": "Latest Posts",
        "description": "The newest posts from the feed.",
        "size": "large",
        "iconPath": "art/widget.png",
        "accent": "violet",
        "surface": "solid",
        "header": "banner"
      }
    ]
  }
}
```

- `id` 使用小写 kebab-case，最多 64 个字符，在包内唯一。
- `label`（1–80 字符）是 **Home widgets** 窗口中的文本，`description`（最多 200 字符）会传给卡片。语言包可通过 `localizations.<locale>.homeWidgets.<id>.label` 和 `.description` 覆盖。
- `size` 为 `compact` 或 `large`。大型小组件占更多网格空间。
- `icon` 是 Engine 图标名之一（`activity`、`bell`、`calendar`、`chart`、`circle`、`clock`、`file`、`flame`、`heart`、`image`、`list`、`message`、`sparkles`、`star`、`zap`）。`iconPath` 是包图片（`gif`、`jpg`、`jpeg`、`png`、`webp`），必须列入 `files[]`。
- `accent`、`surface` 和 `header` 从 Engine 的显示预设中选择。

如果包不是具有 `ui` 权限和客户端入口的 `agent`、插槽与 `homeWidgets` 未一起声明、两个组件共用 ID，或 `capabilityApi` 早于 1.35，安装会被拒绝。

Engine 用 `view="widget"` 挂载包的客户端元素。除常见的 `packageId`、`packageVersion` 和 `localization` 外，`capabilityProps` 还包含：

- `widgetId`、`widgetLabel`、`widgetDescription`、`widgetIcon`、`widgetIconPath`、`widgetAccent`、`widgetSurface` 和 `widgetHeader`：正在绘制的卡片定义，使一个 bundle 能绘制其全部组件。
- `active`：仅当 Home 显示且卡片可见时为 `true`。为 `false` 时暂停轮询和动画。
- `onOpenNoodle()`：打开包自己的 Home 浏览器标签页。虽然名称如此，但适用于所有声明了 `home-browser-tab` 插槽的包。没有该标签页时，它与 `onOpenPost` 都不执行任何动作。
- `onOpenPost(id)`：打开包自己的 Home 标签页并定位一项。`id` 是最多 128 字符的字符串；其他值忽略。标签页的 `view="browser"` 元素随后收到 `focusPostId: id`。显示该项后应调用 `onFocusPostHandled()`，避免重复聚焦。切换到其他标签页会丢弃待处理的聚焦。

小组件是智能体的小视图，不是第二个副本。保持小巧，更大的操作引导用户进入浏览器标签页。

### Capability API 1.34：带有自己人物卡的生物

图鉴生物可以携带 `sheet`，即使用规则集自身字段的人物卡，可按需要只填写部分内容。战斗以与队员完全相同的方式构建它，因此生命、防御、豁免、先攻、速度和列表能力都来自规则集自身声明，生物使用能力时从自己的资源池支付。此时不得在人物卡旁再提供 `health`、`defense`、`initiativeModifier`、`speed`、`abilities` 或 `saves`，也不得拥有自己的区块动作：

```json
{
  "capabilityApi": { "major": 1, "minor": 34 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/creatures.json"] } }
}
```

安装检查与 1.27 一样，读取规则集自身字节和安装包含的每个目录文件。生物人物卡上的行可用 `_catalog: "<catalog>/<entry>"` 指向为该列表供给条目的目录项，Engine 会随图鉴一起为战斗加载这些目录。与 1.20 到 1.33 同理，必须声明相应版本：无法读取该键的 Engine 会拒绝整个严格目录文件，因此提供它的包必须声明 1.34。无需权限。

### Capability API 1.33：反应触发条件

目录条目的 `mechanics.reaction` 可以是对象，而非 `true`。`on` 指定触发反应的事件，`at` 指定反应的目标，`cancels` 则让待执行的动作完全不发生：

```json
{
  "capabilityApi": { "major": 1, "minor": 33 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

`on` 为 `aimed`（命中条目持有者之前）或 `harmed`（持有者已经受到伤害之后）。设置 `on` 才会把条目加入该事件的反应菜单。`at` 为 `source` 时，以引发事件者为目标；为 `chosen` 时，保留条目自身的目标。只有 `aimed` 条目可以 `cancel`，因为已经发生的事件无法取消。被取消动作的成本仍然消耗，因为在询问任何人是否反应之前就已支付。

仍只写 `"reaction": true` 的条目只说明它不在自身回合使用，这些信息还不足以向用户提供它，因此不会出现在菜单，也不需要更新的版本。与 1.20 到 1.32 同理，对象形式必须声明相应版本：无法读取该对象的 Engine 会拒绝整个严格目录文件，所以提供它的包声明 1.33。无需权限。

### Capability API 1.32：自行限制攻击次数的武器

攻击来源可声明 `strikesCappedBy`，即自身列表的一列布尔值。某行设为 true 时，无论列表的 `strikes` 提供多少次攻击，该行都只获得一次。因此每回合只能发射一次的武器仍只射一发，而列表其他武器可按人物卡允许的次数攻击。它对应 SRD 5.1 的 Loading 属性：“使用动作、附赠动作或反应射击时，只能发射一份弹药，无论你通常能进行多少次攻击。”

```json
{
  "capabilityApi": { "major": 1, "minor": 32 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

必须同时有 `strikes`，否则拒绝，因为每次消耗只换一次攻击的列表本就把每行限制为一次。与 1.20 到 1.31 同理，必须声明相应版本：无法读取该键的 Engine 会拒绝整个规则集文件，因此提供它的包声明 1.32。无需权限。

### Capability API 1.31：宿主生成服务集成

服务端包可调用 `api.runtime.integrations` 使用当前 Engine 的 LLM、图像和视频服务。在包清单中声明 Capability API 1.31，并在激活时检查集成宿主是否可用。旧 Engine 会在激活包之前拒绝更高 API 要求。服务商操作需要 `network` 权限；保存、暂存和移除媒体需要 `storage`。

- `llm.createProvider(...)` 接受与 Engine 服务商工厂相同的连接设置，包括自定义请求参数和请求头。返回的服务商支持 `chat`、`chatComplete`、`embed`、`maxContextValue` 和 `maxTokensOverrideValue`，不公开凭据属性。
- `llm.localSidecar()` 通过同一门面返回宿主本地侧车服务商。
- `llm.withFallback(...)` 包装同一包宿主创建的服务商，保留 Engine 的准入、回退通知和服务商选择行为。
- `images.generate(...)` 和 `videos.generate(...)` 使用当前 Engine 实现，包括取消、请求日志、网络检查和媒体队列。调用方提供 `signal` 和 UI `debugMode` 时，请转发。从 1.816 起，图像请求的 `animation` 会请求生成循环播放的 GIF(见 [Capability API 1.816](#capability-api-1816-animated-gif-images))。
- `images.save`、`images.remove`、`images.stage` 和 `images.sweepStaged` 复用图库安全写入和暂存文件生命周期。`videos.save` 与 `videos.remove` 复用视频存储路径。`images.resolveNovelAiRequestSize` 复用宿主的 NovelAI 尺寸规范化。视频时长和公开参考上传规范化也可通过 `videos.resolveDuration` 与 `videos.resolveReferenceUpload` 使用。
- `speech.transcribe(audio, { filename, mimeType, signal })` 把录制的音频发送到用户在 **Connections** 的 **Dictation** 工作设置中指定的语音识别服务器，并返回转写文本；该服务器关闭时返回 `null`，包据此继续使用自己的转写。它应用宿主的 URL 策略（`STT_LOCAL_URLS_ENABLED`）以及大小和时间限制，且从不暴露已保存的密钥。`speech` 是可选的，不需要更高版本的能力 API：检查 `typeof api.runtime.integrations?.speech?.transcribe === "function"`，在旧 Engine 上回退。

共享请求和结果类型由 `@marinara-engine/shared` 导出。包专属的提示词构建和流程编排应保留在包内；服务商 I/O 请调用这些宿主入口，而不要复制 Engine 服务实现。纯辅助函数和类型仍可打包。

<a id="capability-api-1881-what-a-video-connection-makes"></a>

### Capability API 1.881：视频连接能生成什么

用 `api.runtime.integrations.videos.animateGalleryImage` 把 Global gallery 中已保存的图片做成动画的包，要自己编写提示词。`api.runtime.integrations.videos.describe(connectionId)` 会告诉它提示词要适配什么。这个方法接受一个已保存的视频连接的 ID，返回一个 Promise，解析后得到：

- `minSeconds` 和 `maxSeconds`：短片的最短和最长时长，以整秒为单位。它们就是 `animateGalleryImage` 请求 1 秒和 60 秒时实际得到的时长。介于两者之间的时长仍可能变为模型支持的最接近的时长。如果服务用图片只能生成一种时长的短片，这两个值就相同。
- `promptMaxLength`：提示词最多有多少个字符会送到服务。更长的提示词会由 Engine 缩短，而超过 20,000 个字符的提示词会被 `animateGalleryImage` 拒绝。
- `startsFromPicture`：短片不以这张图片开头时为 `false`。可能是模型不接受图片，或只把图片当作参考，也可能是 ComfyUI 或 SwarmUI 工作流里没有放图片的位置。这时要在提示词里描述整个场景。
- `instructions`：用户在该连接上填写的 **Video prompting instructions**(视频提示词说明)，没有填写时为 `""`。这些说明是给编写提示词的模型看的，所以要把它们交给那个模型，不要照抄进提示词。

它只需要 `network` 权限：它不打开任何图片，但可能要向 OpenRouter 或 Atlas Cloud 查询该模型支持什么。和 `animateGalleryImage` 一样，连接不存在或不是视频连接时，它会抛出错误。密钥、地址和模型都留在 Engine 内。

有些服务（例如 NanoGPT）不会告诉 Engine 它们的短片最长可以是多久。此时 `maxSeconds` 为 60，也就是 Engine 会请求的最长时长，实际的短片可能更短。

每次编写提示词之前都要调用它，因为用户随时可能更改连接。旧版 Engine 没有这个方法，因此请检查 `typeof api.runtime.integrations?.videos.describe === "function"`，在没有它的 Engine 上自行选择时长。包无需声明 1.881。

<a id="package-audio"></a>

### 包音频

从 Capability API **1.381** 起，`__MARINARA_HOST__.services.audio` 提供由 Engine 管理的播放和素材选择。在包清单中声明该次版本，并随包一同更新 Engine。语音仍使用 `services.tts`，音乐和音效使用 `services.audio`。从 1.381 起，`services.tts.ttsService.speakSequence(requests, id?, options?)` 接受 `options.audioConnectionId`，将选中的语音连接应用到每个片段，同时保留各请求的声音。不设置时使用常规默认值；传入 `""` 可明确使用旧 TTS 设置。
未知、已删除、被隔离或不属于语音的 `audioConnectionId` 会被忽略，并执行正常的语音解析：先使用已保存的语音选择，再尝试默认/回退连接，最后使用旧设置。如果已保存的语音选择本身不可用，就会拒绝播放，而不会借用另一个连接。要求使用特定连接的包应在播放前验证保存的 ID。

如需在台词播放前生成语音片段，请参阅 [Capability API 1.835](#capability-api-1835-prepare-voice-clips-ahead)。

如需在配音前像 Speak 那样清理台词文本，请参阅 [Capability API 1.858](#capability-api-1858-clean-speech-text-the-way-speak-does)。

- `createPlayer()` 返回独立的播放器，具有 `unlock()`、`playMusic(tag, assets?)`、`stopMusic(immediate?)`、`playSfx(tag, assets?, loopCount?)`、`setVolumes({ music, sfx })`、`setMuted(boolean)` 和 `dispose()`。音量范围是 0 到 1。`assets` 是以标签为键的记录，条目格式为 `{ path: string, url?: string }`；路径使用现有的 Game 素材服务器，`url` 则可指向包自己的素材。播放复用 Engine 的交叉淡化、自动播放重试和音效池。开始播放音频时，在用户操作中直接调用 `unlock()`；浏览器的自动播放规则仍然适用。
- 为已挂载的包界面保留一个播放器，卸载时调用 `dispose()`。这会永久停止该播放器的音频，释放其上下文和手势监听器，并使之后的调用不再生效。它不会停止 Game 或另一个包的播放器。界面重新挂载时，创建新播放器。
- `getAssetManifest()` 通过 Engine API 客户端获取 `/api/game-assets/manifest`，返回 `{ scannedAt, count, assets, byCategory }`。每个素材包含 `tag`、`category`、`subcategory`、`name`、`path` 和 `ext`。将 `manifest.assets` 传给播放方法；需要时在添加生成素材后重新获取。
- `selectDefaultMusic(cue, manifest, { currentTag?, genre? }?)` 返回已有的音乐标签，或 `null`。情境包括 `home`、`combat`、`boss`、`happy`、`tense`、`sad` 和 `bond`。它复用 Game 音乐评分器，只使用按状态组织的音乐库；另一个 Game 的区域/等级曲目和生成的包情境曲目不参与选择。传入当前标签，让合适的音乐保持稳定。情境改变时再选，不要在音量变化时重新选择。自带的不同情境可能共用曲目：这个辅助函数不生成音乐，也不保证每种情绪都有独立曲目。

从 Capability API **1.857** 起，`registerMusicSource(packageId, source)` 让包本身成为音乐播放器，而不只是播放音频片段。Engine 会在音乐来源选择器中以 `package:<id>` 列出该来源，其中 `<id>` 同时也是 Music DJ 智能体设置里该包的 Music DJ 提示词模板的名称。此时 Music DJ 运行时不使用 Spotify 或 YouTube 工具，并把每个 `local_music_control` 意图交给 `source.play(intent)`；在 Game mode 中，每当场景变化，Engine 都会调用 `source.setScene({ state, tier })`。来源的结构是 `{ id, label, play(intent), stop() }`，另可选 `setVolume(v)`、`setMuted(m)`、`setActive(active, chatId?)` 和 `setScene(scene)`。音频和播放器状态由包管理；Engine 只显示共享的迷你播放器，并转发用户的选择。`registerMusicSource` 返回一个注销函数；同一个包再次注册相同 ID 会替换原有来源，其他包注册该 ID 则会被拒绝。用户关闭播放器或选择其他来源时，Engine 会先调用 `setActive(false)`，再调用 `stop()`。来源方法抛出的错误会写入日志，而不会继续向外传递。旧版 Engine 可能没有该函数，请先做特性检测。

对于 Engine 返回的生成结果 `{ tag, path }`，可用 `player.playMusic(tag, { [tag]: { path } })` 播放。生成和服务商选择保留在服务端；包不能自行重复向服务商发请求，也不能访问保存的凭据。按需启用的生成音乐和音效应使用 Engine 的生成端点，并为每个包的世界和情境保留独立的生成上下文键。生成曲目失败或不可用时，可以回退到 `selectDefaultMusic`。

### Capability API 1.341：宿主运行时服务和共享服务端库

如果服务端包把 Engine 服务的副本打进自己的包里，就会运行第二个实例，并维护独立的状态：独立的 Intiface 连接、连接准入、聊天元数据队列和服务注册表。Capability API 1.341 新增了能直接使用 Engine 当前运行实例的 `api.runtime` 成员，还允许服务端包直接使用 Engine 的一些库，不必自行打包。所有新成员在 `CapabilityRuntimeHost` 中都是可选的，使用前要检查是否存在。

- `runtime.services.get(key)` 返回某个包通过 `api.registerService` 注册的服务；服务不存在或共享房间正在生成时，返回 `null`。它读取 Engine 自己的注册表，因此每个包都能看到同一个服务。`agent-runtime:` 和 `mari-actions:` 键始终返回 `null`；这些键只有 Engine 自己读取。以 `hostOnly` 注册的服务（Capability API 1.388）也会对所有包返回 `null`，包括注册它的包。
- `runtime.commands.parse(content)`、`strip(content)` 和 `instructions()` 使用 Engine 的语法和所有包注册的标签读取 Conversation 命令。
- `runtime.logger.isLevelEnabled(level)` 表示 Engine 的日志器当前是否会记录该级别。
- `runtime.persistence.patchChatMetadata(chatId, patch, { touchUpdatedAt })` 使用 Engine 的队列修补元数据，每个聊天只有一个队列，与 Engine 自己的写入方共享，并保留共享房间保护和写入序号。补丁中的键会替换对应的键，其他键全部保留。`patch` 也可以是接收当前元数据的函数。在同一聊天的 `withChatLock` 内调用时，会在该锁内执行：其中的补丁逐个运行，每个都读取前一个的结果，全部完成后才释放锁。正在运行的补丁函数所等待的另一个补丁（例如 `await wardrobe.setActive(...)`）会先于该函数自身的写入落盘，因此只返回修改过的键。在其中启动补丁却不使用 `await`，就无法保证它与该次写入的先后顺序，所以要等待它。与 `updateChatMetadata` 一样，它会拒绝新增对 Global gallery 中已不存在图片的引用。
- `runtime.persistence.appendMessages(chatId, messages)` 批量添加消息，每条都带上第一条备选回复，并返回这些消息。`createChatNote` 和 `createChatInfluence` 会从 Conversation 向其连接的 Roleplay 添加笔记或一次性影响。这四个持久化成员需要 `chat-write`。
- `runtime.persistence.updateCharacterStatus(chatId, characterId, { status, activity, duration })` 会按 Engine 在
  Conversation 回复后采用的方式应用 `[schedule_update]`：在角色卡上设置临时状态，让这个角色在所有聊天里
  都显示该状态，直到状态到期。`status` 可以是 `online`、`idle`、`dnd` 或 `offline`，`activity` 最多
  500 个字符，两者至少要提供一个。`duration` 按命令使用的格式填写（`2h`、`30m`）；不填写或无法解析时，
  状态持续 60 分钟，而且最长不会超过一周。它返回 `{ status, activity, expiresAt }`，没有变化时返回 `null`：
  用户手动设置的状态会保留，共享房间也保留自己的日程。它会拒绝无效更新、不是 Conversation 的聊天，
  以及不在聊天中的角色，并且需要 `chat-write`。这个成员是在首批报告支持 1.341 的 Engine 发布之后加入
  Capability API 1.341 的，因此要检查 `typeof api.runtime.persistence.updateCharacterStatus === "function"`，
  如果没有这个方法，就跳过状态变更。
- `runtime.integrations.admission` 就是 Engine 的连接准入，因此包的后台任务会等待用户在同一连接上直接发出的请求。`withProvider(provider, connectionId, mode)` 包装同一个包的集成功能创建的服务商，`run(connectionId, mode, operation)` 执行一次尝试，`tryBackground(connectionId)` 在连接空闲时取得后台槽位，`isFailure(error)` 识别 Engine 的忙碌和拒绝错误。它只预约槽位，不需要权限。
- `runtime.integrations.haptics`（`status`、`connect`、`executeCommand`）使用 Engine 唯一的 Intiface Central 连接，需要 `network`。
- `runtime.integrations.spotify`（`commandsAvailable`、`playSong`）使用 Music DJ 智能体的 Spotify 账号。`playSong` 会以 `ConversationSpotifyCommandError` 拒绝；错误码 `spotify_unavailable` 和 `missing_playback_scope` 表示 Spotify 尚未设置，此时直接丢弃命令，不必提示。它需要 `network`。
- `runtime.integrations.speech.transcribeLocal(wav)` 使用在 **Connections**(连接) 中下载的 Local Whisper 模型转写 PCM WAV 录音；模型未下载时，以 Engine 的消息拒绝。它需要 `network`。
- `runtime.integrations.images.addToChatGallery(input)` 将通过 `images.save` 保存的图片列入聊天图库，`images.persistToEntityGalleries(input)` 则像 Engine 生成的图片一样，将它列入图中角色和用户角色的图库。两者都需要 `storage`。

**绝不使用打包的副本。** 缺少这些成员时，包会提示该功能需要更新的 Marinara Engine。它绝不会回退到自行打包的有状态 Engine 服务副本，例如服务商注册表、本地侧车、连接准入、触觉、Spotify、日志器、注册表或存储队列，因为第二个副本会拆散 Engine 集中维护的状态。纯辅助函数和类型仍可打包。

**共享服务端库。** 服务端包可以不把 `zod`、`adm-zip`、`dotenv`、`nanoid` 和 `jsonrepair` 打进包里，而是按名称导入，就像已有的 `@huggingface/transformers`、`onnxruntime-node`、`onnxruntime-web`、`sharp`、`pino`、`pino-pretty` 和 `undici` 一样。Engine 使用 Node 的包解析器解析其服务端声明的依赖，在每个包由宿主管理的运行时副本里建立托管链接。这适用于直接依赖、已提升和部分提升的依赖，`DATA_DIR` 位于 Engine 仓库之外时也一样。Zod 是兼容性例外：包的 `zod` 导入解析为完整的 `zod-v3` 依赖，包括默认、具名、CommonJS 和子路径导出。其他库仍与 Engine 使用完全相同的模块实例。Engine 自身的 `zod` 导入仍解析为原生 Zod 4。上述名称仍是 `packages/server` 的直接生产依赖。托管快照会链接已声明的依赖；像 `ws` 这样的未声明间接依赖不属于共享库契约。缺失的可选库会被跳过，已安装的开发工具仍然可用。Zod 3 别名缺失或不兼容时，激活会明确失败，而不会让包悄悄加载原生 Zod 4。宿主依赖设置失败时，会保留所请求的包版本和回滚元数据；修复 Engine 依赖后，无需重新安装包即可重试激活。Windows 使用目录联接建立这些链接；源码和启动器安装、Android 和 Termux，以及两种 Docker 镜像，都使用同一套依赖解析契约。实际的服务端依赖目录可用时，会刷新旧版共享数据链接。已有的真实目录会原样保留，新建的运行时副本会独立解析依赖，不依赖那个旧版数据链接。包自己声明并随包提供的依赖树保持完整。

启动时，因已知 Zod 迁移错误而被禁用的旧版 API-1 包，会经过正常的兼容性和文件完整性检查后重试。这样，修复后的 Engine 就能恢复已失败的安装，无需删除地图或其他包数据。因其他错误被禁用的包仍保持禁用。历史注册表条目只记录错误消息，因此恢复过程只识别确切的旧版 `innerType` 和嵌套 `curve` 错误。

**声明方式。** 使用这些功能的包需要声明 `schemaVersion: 2`、`capabilityApi: { major: 1, minor: 341 }` 和 `builtAgainst`，并保留 `engine` 版本范围。`schemaVersion: 1` 清单从不按能力 API 检查，因此需要改为版本 2。Engine 检查的是能力 API，而不是 Engine 版本：缺少这些成员的 Engine 会拒绝安装或更新（“Package requires capability API 1.341; this Engine supports ...”），将包排除在更新列表之外，并继续运行已安装的版本。
