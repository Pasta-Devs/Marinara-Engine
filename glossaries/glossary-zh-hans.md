# Simplified Chinese (`zh-hans`) — documentation-pack glossary

## Provenance

This is the **second-generation** glossary for the `zh-hans` documentation pack. The original
working glossary from the pack's translation cycle was lost to temp-directory cleanup; this file
was **re-derived on 2026-09-01** from, in authority order:

1. **The shipped pack as it exists on `docs-i18n`** (125 `.md` files + `manifest.json`) — the
   ground truth. Every prescriptive rule below was re-measured against it; terminology rows cite a
   pack file and line.
2. **The pack's shipping PR decision write-up** — Pasta-Devs/Marinara-Engine **PR #4435**
   ("Simplified Chinese documentation pack"), plus the `zh-hans` convention bullet it added at
   `CONTRIBUTING.md:242`.
3. **The 2026-09-01 mirror-cycle notes** (`prd-notes-zh-hans.md`) — evidence-backed choices made
   during the #5604 / #5720 / #5718 delta mirror, each carrying its own pack citation.
4. **The app locale** `packages/client/src/localization/locales/zh-Hans.json` — consulted for
   byte-exact UI strings, **not** used as a terminology authority (see §6.4).

Rules are marked one of two ways:

- **[V]** — verified against the pack as shipped, with a citation.
- **[R]** — a **recorded maintainer/cycle ruling** carried forward from the original cycle. The
  pack cannot show it (it is a process fact, a historical count, or a runtime behavior), so it is
  preserved as-recorded rather than re-derived.

Line numbers are as of the 2026-09-01 worktree state. Paths are pack-relative.

---

## 1. Register & address

| # | Rule | Evidence |
|---|---|---|
| 1.1 | **[V]** Second person is **你**. **您 is banned outright** — zero occurrences across all 125 files. This is the modern mainland software register; 您 reads as customer-service deference and is wrong for a self-hosted tool. | `grep -r 您` → 0 hits, whole pack |
| 1.2 | **[V]** Pronouns stay **sparse**. Chinese drops subjects; do not carry EN "you/your" across mechanically. Measured retention: EN docs contain **4,051** `you`/`your`; the pack contains **511** 你 over 312,388 CJK characters — roughly **13%** carry-through, about one 你 per 611 characters. Of those 511, 85 are 你的 and 38 are 你自己; **do not add 511 + 85**, 你的 is counted inside the 511. | `docs/**.md` vs pack char census |
| 1.3 | **[V]** No honorific or polite-register openers: 您好, 请您, 敬请 — zero occurrences. Imperatives are bare (打开…, 设为…, 见…). | `CONFIGURATION.md:12–16`; `data/backup-and-restore.md:81` (要把…用 **Import Profile**) |
| 1.4 | **[V]** Register is **plain technical mainland Chinese**, not literary and not 翻译腔. Colloquial-but-clean connectives are in-register and used freely: 就行, 直接, 顺手, 省得, 一句, 照常. | `chats/settings-profiles.md:3` (直接套用方案就行，不必从头再设一遍) |
| 1.5 | **[V]** Gender-neutral by default — Chinese third person in text is 它 for software/agents and 角色 for in-fiction people. 他/她 appear only where the EN source refers to a specific gendered character (Professor Mari is 她). Never invent a gender for a UI actor. | `home/professor-mari.md:120` (她保存的记忆…); `agents/agents-overview.md` (智能体…它) |
| 1.6 | **[R]** Four independent native-reader QA panels read every file end-to-end during the original cycle (~150 fixes: 翻译腔 rewrites, mistranslation catches, one profile-term unification), followed by a reconciliation pass resolving cross-panel conflicts with recorded rulings. Register decisions above are the settled output of that process. | recorded ruling (PR #4435 "Validation performed") |

---

## 2. Product, feature & mode names

| # | Rule | Evidence |
|---|---|---|
| 2.1 | **[V]** Product names stay in **Latin script, never transliterated**: Marinara, Marinara Engine, Noodle, NoodleR, Professor Mari, Termux, Android, Node, Docker, Tailscale, SillyTavern, ComfyUI. Zero occurrences of 玛丽娜拉 / 马里纳拉 / 面条. | `CONFIGURATION.md:3`; `home/professor-mari.md` |
| 2.2 | **[V]** The three **mode names stay English**: `Conversation`, `Roleplay`, `Game Mode`. On first mention per file they take a tight half-width gloss, then run bare. Gloss counts: **44 / 37 / 36**. The gloss is usually written on the **plain, unbolded** name per §5.2.b — `Conversation(对话模式)`, `Roleplay(角色扮演)`, `Game Mode(游戏模式)`; only 3 / 10 / 4 of those are bolded (**Conversation**(对话模式) etc.), and bolding is reserved for where the name is being introduced as a UI surface. | `FAQ.md:53–55` (bolded); `conversation/profiles.md:3`, `integrations/discord-mirror.md:3` (unbolded) |
| 2.3 | **[V]** `Noodle` and `NoodleR` are never translated and never glossed. | `noodle/overview.md`; `FAQ.md:119` |
| 2.4 | **[V]** Panel / editor / screen names that the app renders in English stay English in bold and take a gloss on first mention: **Character Editor**(角色编辑器), **Persona Editor**(用户角色编辑器), **Preset Editor**(预设编辑器), **Chat Settings**(聊天设置), **Connections**(连接), **Agents**(智能体). | `FAQ.md:101`; `conversation/profiles.md:11–12`; `prompts/presets.md:3` |
| 2.5 | **[V]** Environment-variable names, file names, CLI commands, paths and code literals are **byte-exact and never translated**: `MARINARA_MAX_RESIDENT_CHATS`, `UPDATES_APPLY_DISABLED`, `termux-wake-lock`, `termux-tools`, `server-*.log`, `start.bat`, `.env`, `DATA_DIR`. | `CONFIGURATION.md:155`, `:238`; `TROUBLESHOOTING.md:326` |
| 2.6 | **[V]** Navigation paths keep the English segment names and join them with `→` or `>` exactly as EN does; when a path is glossed, the **gloss** joins the Chinese segment names with `→`: **Settings → Advanced → Danger Zone**(设置 → 高级 → 危险区域). | `CONFIGURATION.md:31` |
| 2.7 | **[V]** Version literals, release-tag forms and numeric identifiers are byte-exact half-width: `2.4.5`, `v2.3.1`, `pnpm@10.34.5`, `7860`. Full-width digits would silently break the in-app substring search. | `TROUBLESHOOTING.md:37`, `:47`; `CONFIGURATION.md:156` |
| 2.8 | **[V]** `SillyTavern` stays Latin everywhere; the community nickname **酒馆** is sanctioned **exactly once**, as a parenthetical in the import guide's opening sentence, and appears nowhere else. | `data/importing-from-sillytavern.md:3` — `SillyTavern(社区常称“酒馆”)`; whole-pack count for 酒馆 = 1 |

---

## 3. Core terminology

Every row is one term, one rendering, pack-wide — the in-app docs search is literal substring
matching, so a synonym is a search miss.

**How to read the "Banned alternates" column.** A ban is **sense-scoped**: the listed string is
banned *as a rendering of that English term*, not as a string anywhere in the pack. Many banned
alternates are ordinary Chinese words the pack uses freely in another sense (指令 = "instruction",
标记 = "to mark", 信息 = "information", 镜像 = "Docker image"), and several are pure substring
artifacts (词条 inside 关键词+条目, 复写 inside 回复+写). Where a banned string is attested in
another sense, the count and that sense are given in parentheses so the C-checks in §7.1 are not
read as failures. **A count of 0 means the string is genuinely absent pack-wide.**

Rows whose banned alternate is genuinely competing with the prescribed term — i.e. the pack itself
is inconsistent — are marked **⚠ residual** and carry a §7.4 entry with counts and file cites.

| English term | Pack term | Banned alternates | Evidence |
|---|---|---|---|
| prompt | **提示词** (625) | 提示語 (0), 提示詞 (0), 提示文本 (0); 指令 (76 — but only as *prompt*: 指令 is the pack's own word for an **instruction** — 智能体指令, 引导指令, Maps 指令, CPU 指令) | `prompts/presets.md:3` |
| token (LLM unit) | **Token**, capital T, Latin script, spaced from CJK | 令牌 (0), 词元 (0), 符元 (0); 标记 (140 — but only as *token*: 标记 is the pack's verb "to mark/tag" and its noun for a **map marker**) | `FAQ.md:105` — `Token(模型切分文本的最小单位)`; `chats/messages.md:95` |
| token budget | **Token 预算** | 令牌预算 (0) | `lorebooks/linking-to-characters.md:101` |
| token (auth/API credential) | **Token** in Latin, or **密钥** for "key" | 令牌 (0). Note the one lowercase exception: `characters/bot-browser.md:175` writes `token 或 cookie 值` in Chinese prose. Elsewhere lowercase `token` only appears inside code, file names and verbatim EN labels. | `characters/bot-browser.md:175`; `FAQ.md:65` (API 密钥) |
| preset (prompt preset) | **预设** / **提示词预设** (224 / 36) | 配置文件 (0), 方案 (that is a *settings profile*); 预置 (6 — but only as *preset*: 预置 is the pack's adjective for "bundled/preconfigured", 包内预置的链路) | `prompts/presets.md:3`; `chats/settings-profiles.md:9` |
| settings profile | **设置方案** (18; short form 方案) | 设置预设 (0), 设置档案 (0), 配置文件 (0) | `chats/settings-profiles.md:1`, `:3` |
| lorebook | **世界书** (568) | 世界書 (0 — traditional; breaks search), 知识书 (0), 设定集 (0), 传说书 (0) | `FAQ.md:105`; `lorebooks/overview.md` |
| lorebook entry | **条目** (515) | 词条 (0 — the 2 grep hits are substrings of 关键词+条目 and 关键词+条件); 项目 (30 — but only as *entry*: 项目 is "project" (项目根目录) and generic "item" (图库项目)) | `lorebooks/entries.md:13` |
| character card | **角色卡** (199) | 角色檔 (0). **人物卡 is NOT banned** — see the next row; it is a different EN term. | `FAQ.md:101` |
| character sheet (Game Mode party stat block, EN **Sheet**) | **人物卡** (17) | 角色卡 (that is the *character card*) | `game/party-and-npcs.md:23` — 人物卡…和角色卡是两回事; `:39` **Regenerate Sheet**(重新生成人物卡); `:43` **Edit Sheet**(编辑人物卡); `:45` **Sheet Details**(人物卡详情); `:50` **Save Sheet**(保存人物卡) |
| character | **角色** (2,046) | 人設 (0); 人物 (21 — 17 of them inside 人物卡 above, and 4 in `development/hierarchical-locations-prd-v3.md` meaning "figures visible in an image": 出镜人物) | `characters/creating-and-editing-characters.md:3` |
| persona (the user's own card) | **用户角色** (443) | **人设** — this is what the *app UI* uses (218 hits in `zh-Hans.json`) and it is **banned in docs**; also 角色扮演身份, 个人形象 | `FAQ.md:107` — **Linked Personas**(关联用户角色); `characters/personas.md:97` |
| chat | **聊天** (1,910) | 对话 (reserved for the Conversation mode gloss), 会话 (reserved for Game sessions) | `chats/managing-chats.md:3` |
| group chat | **群聊** (64) | 团体聊天 (0), 多人对话 (0) | `chats/group-chats.md:77` |
| message | **消息** (802) | 讯息 (0), 留言 (0); 信息 (112 — but only as *message*: 信息 is "information" — 接入信息, 登录信息, 报错信息, 诊断信息) | `chats/messages.md:1` |
| swipe | **swipe** when quoting the UI label; **备选回复** (96) in Chinese prose | 划动 (0); 滑动 (3 — but only as *swipe the feature*: 滑动 is the literal finger gesture, 向左滑动 / 触屏滑动) | `chats/messages.md:60` — **Previous swipe**(上一条备选回复) |
| regenerate | **重新生成** (67) | 重生 (0); 再生成 (0 — the 1 grep hit is 再 + 生成, "generate again") | `chats/messages.md:1` |
| greeting / first message | **开场白** (9) — ⚠ **residual**, see §7.4 **R-8** | 招呼语 (0); 问候语 (4 — a genuinely competing rendering of the same EN "greeting", not a different sense) | `FAQ.md:101`; `characters/creating-and-editing-characters.md:73` — **Dialogue & Greetings**(对白与开场白) |
| agent | **智能体** (766) | **代理** — reserved for network *proxy*, never for agents; also 助手 (0 as *agent*), 代理人 (0), 特工 (0) | `FAQ.md:115`; `agents/agents-overview.md:1` |
| tracker (agent) | **追踪器** (85) | 跟踪器 (0), 追蹤器 (0) | `agents/agents-overview.md:50` |
| proxy (network) | **代理** (26) — only ever this sense | — | `REMOTE_ACCESS.md:150`; `CONFIGURATION.md:135` (反向代理) |
| connection | **连接** (775) | 联接 (0), 链接 (reserved for hyperlinks); 连线 (1 — but only as *connection*: `media/comfyui.md:101` 节点连线 is ComfyUI node wiring) | `FAQ.md:65` |
| provider | **服务商** (364) | 供应商 (0), 提供商 (0); 厂商 (3 — but only as *provider*: 厂商 is the device **OEM** — 手机厂商, `TROUBLESHOOTING.md:324`, `:326`, `:330`) | `FAQ.md:65` |
| API key | **API 密钥** (103) | API 金鑰 (0), 接口密码 (0) | `FAQ.md:65` |
| launcher (the shell start script) | **启动脚本** (81) | 启动程序, 载入器 | `CONFIGURATION.md:155` (Termux 启动脚本); `CONFIGURATION.md:88` |
| launcher (the updater component that gates downgrades) | **启动器** (8) | — (see §7.4 residual R-5 on the two-form split) | `TROUBLESHOOTING.md:262`; `UPGRADING.md:186` |
| update (noun/verb) | **更新** (297) | 升级 (reserve for "upgrade" headings) | `installation/windows.md:190` |
| apply (an **update**) | **应用更新** / **应用** (13) | 套用, 施加 — **scoped to the update sense only**. 套用 (27) is the pack's established verb for applying a **settings profile, preset or map template** (`chats/settings-profiles.md:3` 直接套用方案就行; `:30` ## 套用方案), and 施加 (5) is for applying a **penalty or status effect** (施加惩罚, 施加增益). Neither is a defect. | `installation/windows.md:204` — **Apply Update**(应用更新); `CONFIGURATION.md:238` |
| release channel | **发布通道** (6) | 发行通道 (0 here — this is the *app locale's* term, see §5.4), 频道 (that is a Discord channel), 渠道 (0) | `CONFIGURATION.md:237`; `installation/windows.md:201` |
| channel (Discord / media) | **频道** (10) | 通道 | `integrations/discord-mirror.md:3` |
| channel (audio bus, alpha, map link) | **通道** | 频道 | `media/tts-setup.md:150`; `characters/sprites.md:76` |
| checkout (a git working tree) | **仓库** (58) | 检出 (0), 工作树 (0), 签出 (0 — the 2 grep hits are 标签 + 出现) | `TROUBLESHOOTING.md:39` — "如果仓库本身没法更新"; `CONFIGURATION.md:238` |
| loopback | **环回** (32) | 回环 (0), 本地回送 (0) | `CONFIGURATION.md:114` — 环回（loopback） |
| wake lock | **唤醒锁** (2) | 唤醒锁定 (0), 屏幕锁 (0) | `TROUBLESHOOTING.md:324` |
| battery optimization | **电池优化** (2) | 省电优化 (0), 电量优化 (0) | `TROUBLESHOOTING.md:326` |
| run in the background | **后台运行** (3) | 背景运行 (0) | `TROUBLESHOOTING.md:326` |
| background activity (the Android setting) | **后台活动** — deliberately distinct from 后台运行, mirroring EN's own distinction | 后台运行 (that is the *other* term) | `TROUBLESHOOTING.md:332` |
| frozen (cached-app freezer) | **冻结**; the freezer itself is **缓存应用冻结器** | 卡死, 挂起 (used for "suspends", not "frozen") | `TROUBLESHOOTING.md:330` |
| memory (RAM) | **内存** (27) | 记忆体 (0), 存储器 (0) | `CONFIGURATION.md:155` |
| in memory / resident | **保留在内存里**, **载入内存** | 驻留内存 (0); 常驻 (6 — but only as *RAM-resident*: 常驻 is the gloss for the lorebook/memory **Persistent** flag, `home/professor-mari.md:127` **Persistent**(常驻，见下文), and 常驻角色 "recurring character") | `CONFIGURATION.md:155`; `development/file-storage.md:39` |
| eviction (drop from memory) | **从内存中移出（不会从磁盘删除）** | 逐出 (0), 淘汰 (0), 驱逐 (0) | `CONFIGURATION.md:155` |
| least-recently-used | **最久未使用** | 最近最少使用 (0 — rejected as textbook jargon for a table cell), LRU (0) | `CONFIGURATION.md:155` |
| VRAM | **显存** (22) | 视频内存 (0) | `game/ltx-2-3-storyboards.md:40` |
| memory (the agent feature) | **记忆** (123); the feature is **Memory Recall**(记忆功能) (15) | 内存 (that is RAM); 记忆召回 (0 — the *app locale's* term, see §5.4); 回忆 (9 — but only as the **noun**: 回忆 is the pack's **verb** "to recall", 回忆到的记忆 / 回忆不出来, and a "flashback" in `roleplay/scenes.md:7`) | `FAQ.md:127`; `agents/memory.md` |
| unsaved changes | **未保存的改动** (6) | 未保存的更改 (0) | `CONFIGURATION.md:155`; `agents/approvals-and-agent-suite.md` |
| cache (noun/verb) | **缓存** (49) | 快取 (0); 暂存 (2 — but only as *cache*: 暂存 is git **stash**, `installation/windows.md:192` 把它们暂存起来，更新完再放回去) | `agents/approvals-and-agent-suite.md:95`; `:3` — **Cached prompt injections**(缓存的提示词注入) |
| backup | **备份** (96); full archive = **完整备份** (7) | 备存 (0), 备分 (0 — the 2 grep hits are 设备 + 分配) | `data/backup-and-restore.md:9` — **Download Backup**(下载备份) |
| snapshot | **快照** (108) | 截图 (that is a screenshot, 1 hit, correct); 镜像 (59 — but only as *snapshot*: 镜像 is the pack's established term for a **Docker/container image** and for the verb "to mirror", `installation/containers.md:14`, `integrations/discord-mirror.md:3`) | `development/file-storage.md:7`, `:51` |
| profile (portable account archive: Export/Import Profile) | **档案** (60) | 配置文件 (0), 个人资料 (that is the social profile), 存档 (that is a Game save) | `data/backup-and-restore.md:10` — **Export Profile**(导出档案) |
| profile (Conversation / Noodle social profile) | **个人资料** (26) | 档案 (that is the account archive); 简介 (8 — but only as *profile*: 简介 is the gloss for the Noodle **Bio** field, `noodle/overview.md:90` **Bio**(简介)) | `conversation/profiles.md:1`, `:3`; `noodle/overview.md:88` |
| save / save file (Game Mode) | **存档** (20) | 档案 (that is the account archive), 保存点 (0) | `game/sessions-and-saves.md:1` — Game Mode：会话与存档 |
| session | **会话** (102) | 场次 (0), 对话 (reserved for the Conversation gloss) | `game/sessions-and-saves.md:1`; `TROUBLESHOOTING.md:324` (服务器会话) |
| extension | **扩展** (190); the feature is **个人扩展** (15) but the product name **Personal Extension(s)** stays Latin | 外挂 (0), 擴充 (0); 插件 (8 — but only as *extension*: 插件 is the gloss for the **Addons** settings section, `CONFIGURATION.md:59` **Settings → Addons**(插件), and for a native/Vite **plugin**) | `extending/personal-extensions.md:1`, `:3`; `data/backup-and-restore.md:10` |
| NPC | **NPC**, Latin, uppercase; glossed on first mention per file, in two attested forms — `NPC(玩家之外的角色)` and `非玩家角色（NPC，即玩家之外的角色）` | 路人 (0); 非玩家角色 **as a running term** (used once, only as that first-mention expansion) | `game/party-and-npcs.md:1`, `:3`; `game/getting-started.md:11` |
| GM / game master | **游戏主持人（GM）** (27) on first mention, **GM** after | 主持人 as a standalone term (0), 地下城主 (0) | `FAQ.md:55`; `game/party-and-npcs.md:106` |
| sprite | **立绘** (224) | 精灵图 (0), 立繪 (0), 角色图 (0 as *sprite* — the 20 grep hits are all 角色图库 / 角色图片 / 角色图像 / 角色图包) | `FAQ.md:54`; `characters/sprites.md` |
| narrator / narration | **旁白** (25) — ⚠ **residual**, see §7.4 **R-9** | 解说 (3 — but only as *narrator*: 解说 is the gloss for the table-games **Announcer** role, `conversation/table-games.md:135`); 叙述者 (3 — a genuinely competing rendering, all in `roleplay/combat-encounters.md:34`–`:35`) | `chats/group-chats.md:77`; `appearance/card-css-theming.md:147` |
| branch (chat branch) | **分支** (178) | 分岔 (0); 支线 (5 — but only as *chat branch*: 支线 is the narrative side-branch — **Party Arcs**(队伍支线), 场景支线) | `chats/branches.md:1` |
| keyword (lorebook trigger) | **关键词** (160) | 关键字 (0), 触发词 (0) | `agents/custom-agents.md:3` |
| macro | **宏** (142) | 巨集 (0), 宏指令 (0) | `prompts/macros.md` |
| slash command | **斜杠命令** (26) | 斜線指令 (0); 命令行 (6 — but only as *slash command*: 命令行 is "command line", 命令行工具（CLI）) | `chats/slash-commands.md`; `development/optional-agent-packages.md:124` |
| regex / regex script | **正则** (52) / **正则脚本** (37); the UI label `Regex` stays Latin | 正規表示式 (0), 规则表达式 (0) | `extending/regex-scripts.md:7` — Regex 是“regular expression”（正则表达式）的缩写 |
| tool / function calling | **工具** (333); function calling = **函数调用** (11) | 功能 as a rendering of *tool* (0), 函式 (0) | `agents/custom-agents.md:137` |
| completion | **补全** (6) | 完成 as a rendering of *completion* (0), 完稿 (0) | `chats/messages.md:95` (补全 Token 数) |
| streaming | **流式** / **流式输出** (29) | 串流 (0), 实时输出 (0) | `chats/sending-and-streaming.md:1` |
| override | **覆盖** (125) | 覆寫 (0), 复写 (0 — the 6 grep hits are all 回复 + 写, e.g. 回复写完) | `agents/custom-agents.md:162` — **Connection Override**(连接覆盖) |
| empty (default-column value) | **空** | 未设置 (that is the *other* value) | `CONFIGURATION.md:154` (`ENCRYPTION_KEY` \| 空) |
| unset (default-column value) | **未设置** (6) | 空 (that is the *other* value), 无 | `CONFIGURATION.md:238` (`UPDATES_APPLY_DISABLED` \| 未设置); prose at `CONFIGURATION.md:277` |
| off (default-column value) | **关闭** (238) | 关 (0 standalone), 停用 (0) | `CONFIGURATION.md:156` (`MARINARA_EAGER_STORAGE` \| 关闭) |
| unlimited ("set 0 for unlimited") | **不限** (5 in this sense) is the pack's dominant prose form; **无限制** (1) and **不限制** (2) also occur — ⚠ **residual**, see §7.4 **R-7**. In a config table's default column the attested form is `` `0` ``(无限制). | 无限 as a standalone rendering (0 in this sense) | `lorebooks/token-budgets.md:20`, `:36`; `lorebooks/overview.md:90` (不限); `CONFIGURATION.md:155` — `` `0` ``(无限制) |

### 3.1 The four-way "profile" split

**[V]** EN "profile" lands on **four** distinct Chinese terms. The original cycle recorded this as
a *three-way* split (ruling **[R]**); the shipped pack shows four, and the pack governs:

| EN sense | Term | Where |
|---|---|---|
| portable account archive (Export/Import Profile, `marinara-profile.json`) | **档案** | `data/backup-and-restore.md:10`, `:72`; `CONFIGURATION.md:245` |
| a character's/persona's Conversation & Noodle social profile (display name, about-me) | **个人资料** | `conversation/profiles.md:1`; `noodle/overview.md:88` |
| a named, reusable bundle of chat settings ("settings profile") | **设置方案** | `chats/settings-profiles.md:1` |
| a Game Mode save | **存档** | `game/sessions-and-saves.md:1` |

Never swap these. 档案 in a Game Mode context, or 存档 in a backup context, is a bug.

---

## 4. Typography & punctuation

### 4.1 Script and width

| # | Rule | Evidence |
|---|---|---|
| 4.1.1 | **[V]** **Simplified characters only.** A scan of 216 unambiguously traditional-only forms (們個這來時對開關實現後點於為將學會體發動與並書據絡經過準備聯繫緩衝擊選擇檔軟訊資製視圖傳儲執覽權誤碼註釋讀寫參變陣迴語範輸畫顯單鈕捲標籤頁欄屬繼緒瀏戶請應憑證簽雜亂裡著妳佔說話認識誰讓訪載離網絡電腦…) returns **0 distinct forms, 0 occurrences** across all 125 files. The sense-split pairs are clean too: 裡 = 0, 著 = 0, 妳 = 0, 佔 = 0, 檔 = 0, 說 = 0, 個 = 0, 們 = 0, 時 = 0, 後 = 0. **Build the scan list carefully** — every form must have a *distinct* simplified counterpart. Shared forms (器 硬 料 窗 用 方 行 果 除 法 回 型 性 索 素 繁 厚 明 容 查 列 境 函 照 警 象 累 返 翻 紫 …) are identical in both scripts and will report thousands of false hits (see §7.3 **T1**). | whole-pack scan |
| 4.1.2 | **[V]** **All Latin letters and digits are half-width ASCII.** Zero characters in U+FF10–FF19 / U+FF21–FF3A / U+FF41–FF5A. Full-width ７８６０ would never match a search for `7860`. | whole-pack scan |
| 4.1.3 | **[V]** Text is **NFC-normalized**; every file round-trips through `unicodedata.normalize("NFC", …)` unchanged. | whole-pack scan |
| 4.1.4 | **[V]** **No ideographic space** (U+3000) and **no NBSP** (U+00A0, U+2007, U+202F): 0 occurrences. Also 0 zero-width joiners/non-joiners (U+200D, U+200B), 0 bidi marks (U+200E) and 0 BOMs (U+FEFF). Separation is always a plain half-width space. | whole-pack scan |
| 4.1.5 | **[V]** CJK punctuation is full-width: ，(10,573) 。(13,643) 、(4,292) ；(442) ：(2,600) ？(35). **！ is not used at all** (0) — the EN docs' exclamation-free register carries over. | `CONFIGURATION.md`, whole-pack census |

### 4.2 The two-case parenthesis rule

**[V]** Parenthesis width is decided by **what precedes the opening paren, never by what is inside
it**. This is the single most load-bearing typography rule in the pack.

The classifier is the immediately preceding character, with one refinement: when that character is
a bold close `**` or a closing `)`, look at the **span it closes** — an English label behaves as
Latin (half-width), a Chinese span behaves as CJK (full-width). Never look at the gloss.

Counts below are of **conforming** parens (prose only, code fences excluded); the non-conforming
ones are itemised in §7.4 **R-1**.

| Preceding character | Paren | Count | Example |
|---|---|---|---|
| Latin letter or digit | half-width `( )`, tight | 437 | `Token(模型切分文本的最小单位)` — `FAQ.md:105` |
| bold close `**`, **English** bold content | half-width `( )`, tight | 2,111 | `**Export Profile**(导出档案)` — `data/backup-and-restore.md:10` |
| bold close `**`, **Chinese** bold content | full-width `（ ）` — the bold is Chinese prose, so the CJK rule applies | 2 (against 3 half-width; see §7.4 **R-10**) | `初始处于**禁用**（关闭）状态` — `home/professor-mari.md:120` |
| inline-code close `` ` `` | half-width `( )`, tight | 64 | `` `0` ``(无限制) — `CONFIGURATION.md:155` |
| a Chinese character | full-width `（ ）` | 471 | `环回（loopback）` — `CONFIGURATION.md:114` |
| a preceding **Chinese gloss's** `)` | full-width `（ ）` | 16 | `**Chat Settings**(聊天设置)（齿轮图标）` — `agents/approvals-and-agent-suite.md:12` |
| a preceding **English label's own** `)` | half-width `( )` — the label is byte-exact per §5.1, so its `)` counts as Latin | 2 | `Covers (Blinds & Garage)(遮挡设备：窗帘与车库门)` — `integrations/home-assistant.md:119`, `:124` |
| CJK punctuation (。 ” 、) | full-width `（ ）` | 2 | `…改成 **Constant**。（不带关键词的条目…）` — `lorebooks/entries.md:366` |

Corollaries:

- **4.2.a [V]** A markdown link's `](` is not a paren for this purpose — it is always ASCII (941
  instances).
- **4.2.b [V]** Verbatim English quoted from the app is **exempt**: whatever parens the app's own
  string contains stay byte-exact, e.g. **Unreachable (request timed out)** keeps its half-width
  paren *and* its space, inside CJK prose. `TROUBLESHOOTING.md:330`
- **4.2.c [V]** 14 in-pack violations survive; see §7.4 residual **R-1**.

### 4.3 Close-side spacing after a gloss — the §4(e) rule

**[V]** Measured over 2,101 `**Label**(Chinese gloss)` instances:

| What follows `)` | Treatment | Count |
|---|---|---|
| anything that is not CJK punctuation — Chinese prose, a table pipe `\|`, `→`, `/`, `>` | **one half-width space**, then it | 1,185 (of which 1,127 are Chinese prose) |
| CJK punctuation (。，、：；？”) or a closing `）` | **no space** | 887 (879 + 8 closing `）`) |
| a chained full-width `（…）` aside | **no space** | 16 |
| end of line / list item | nothing | 9 |
| *(violations: CJK prose with no space)* | — | 4 (§7.4 **R-2**) |

Example of both halves in one line: `**Export Profile**(导出档案) 生成的文件更轻，…（角色、…）。`
— `data/backup-and-restore.md:10`.

### 4.4 CJK ↔ Latin spacing

**[V]** **Exactly one half-width space** separates a CJK character from an adjacent Latin
letter or digit, in both directions. Measured: 7,202 `Latin␠CJK` and 6,326 `CJK␠Latin`
adjacencies, and **zero** tight adjacencies of either kind across the whole pack. This holds for
inline code, bold labels, product names and version literals alike: `Token 数`, `Marinara 会自动…`,
`pnpm 10.34.5 的…`.

The space is *not* inserted between CJK and a full-width punctuation mark, and never before
，。、；：？.

### 4.5 Quotes

| # | Rule | Evidence |
|---|---|---|
| 4.5.1 | **[V]** Chinese-prose quoting uses **curly “ ”** (GB/T 15834): 414 pairs, perfectly balanced. **‘ ’ is unused** (0), and 「」《》 are unused (0). | `CONFIGURATION.md:7` — “让多台设备访问同一个服务器” |
| 4.5.2 | **[V]** A quoted **English UI string** also sits inside the pack's curly “ ”, but the string itself is **byte-exact** — including its own ellipsis character. 312 of the 414 quoted spans are pure ASCII English. | `UPGRADING.md:164` — “Update applied successfully. Please relaunch the app to use the new version.” |
| 4.5.3 | **[V]** Straight ASCII `"` survives **only when the quote marks are part of the string the app renders**: `Theme "My Theme" saved and activated.`, `Delete "your connection name"?`, `-tag:"tag name"`, `Use "🔞 Popular NSFW" sort…`. Exactly **14** such spans exist in prose pack-wide (there are 360 more inside code fences and inline code, which this rule does not govern). Never use straight quotes for the pack's own quoting. | `appearance/custom-css-themes.md:29`; `connections/organizing-connections.md:47`; `characters/library-organization.md:22`, `:68`, `:93`; `characters/bot-browser.md:85`; `connections/local-model.md:185`; `development/optional-agent-packages.md:61` (×4), `:67`; `media/scene-video.md:159`, `:163` |
| 4.5.4 | **[R]** The original cycle resolved the quote-style question into a principled **301 / 12** split (curly for the pack's own quoting; straight only where the rendered string owns the marks). Today's re-measurement gives **414 curly pairs / 14 straight prose spans** — the *rule* is unchanged; the historical counts are recorded, not re-derivable. | recorded ruling (PR #4435); re-measured 2026-09-01 |

### 4.6 The quoted-sentence terminator ruling

**[V]** When a quoted string already carries its own terminal punctuation (`.`/`!`/`?`), **no
outer 。 is added after the closing ”**. Measured: **0 violations** pack-wide.

- quoted **sentence** → `”` then end-of-line (62), a continuing Chinese clause (68), or ，(12) —
  never 。 (0). `UPGRADING.md:172` — …会看到：“Could not check for updates. Try again later.”这通常是…
- quoted **term/fragment** (no internal terminator) → the outer 。 is added normally (73).
  `TROUBLESHOOTING.md:145` — …“修复”。

Mechanical check: `grep -rP '[.!?。？]”。'` must return zero.

### 4.7 Dashes, ellipses, separators

| # | Rule | Evidence |
|---|---|---|
| 4.7.1 | **[V]** The Chinese dash is the **doubled em dash ——**, set **tight** (no surrounding spaces), and it is rare: 2 occurrences pack-wide. Use it only where EN uses a dash to pivot a sentence. | `TROUBLESHOOTING.md:260` — 聊天看起来是空的——数据仍在磁盘上; `TROUBLESHOOTING.md:330` |
| 4.7.2 | **[V]** A **single spaced em dash `—`** appears **3 times**, only inside content byte-inherited from EN (two list-item dashes, one quoted English card description). Do not author one in Chinese prose. | `agents/custom-agents.md:113`, `:114`; `lorebooks/entries.md:189` |
| 4.7.3 | **[V]** Ellipsis follows the **string being quoted**, never a house style: `…` (U+2026) where the app renders U+2026 (**Creating backup…**, **Saving…**), and ASCII `...` where the app renders ASCII (“正在打开聊天...”, key `ui.chat.chatarea.openingChat`). | `UPGRADING.md:27`; `TROUBLESHOOTING.md:330` |
| 4.7.4 | **[V]** `·` (U+00B7) and `–` (U+2013) appear once each and are inherited from EN table cells, not authored. `–` at `noodle/settings.md:219` is a **drift** from EN's ASCII hyphen (§7.4 **R-3**). | `INSTALLATION.md:14`; `noodle/settings.md:219` |

### 4.8 Headings, lists, tables

| # | Rule | Evidence |
|---|---|---|
| 4.8.1 | **[V]** Headings are **translated into Chinese** and take **no terminal 。** (0 of 1,861). Question headings take **？** (24). A heading that names a UI surface keeps the English name: `## Agents 面板`. | `agents/agents-overview.md:21`; `FAQ.md:49` |
| 4.8.2 | **[V]** A heading that pairs a scope with a topic uses a **full-width ：**: `# Game Mode：会话与存档`, `### Windows：构建 shared 包时提示 …`. | `game/sessions-and-saves.md:1`; `TROUBLESHOOTING.md:35` |
| 4.8.3 | **[V]** Heading **level structure is identical to EN**, in order — 123 of 125 files match exactly (the 2 deltas are EN drift, §7.4 **R-4**). | structural diff vs `docs/` |
| 4.8.4 | **[V]** Of 4,644 list items: **3,774** are full sentences ending with **。**; **480** are a label plus a gloss ending at the closing `)` with no terminator; **119** are members of a semicolon series ending with **；**. The remaining 271 are fragments, bare labels and table-like rows. | `FAQ.md:53–55`; `agents/custom-agents.md:162` |
| 4.8.5 | **[V]** Table cells that are sentences end with **。**; the header row and column count mirror EN exactly. The pack writes cells with a **single space** on each side (`\| x \| y \| z \|`) and does **not** column-align them to equal width the way the EN source does — 0 column-aligned tables pack-wide. Match the surrounding file, not the EN source. | `CONFIGURATION.md:150–156` vs `docs/CONFIGURATION.md:124–131` |
| 4.8.6 | **[V]** **Code fences are byte-identical to EN** — content, language tag and all. 123 of 125 files match exactly; the 2 deltas are EN drift (§7.4 **R-4**). Never translate anything inside a fence, including comments. | fence diff vs `docs/` |
| 4.8.7 | **[V]** **Link targets are byte-identical to EN**, in order — 120 of 125 files match exactly. Link *text* is translated. The 5 deltas are all mirror lag (EN gained one link each), not retargeting: `CONFIGURATION.md`, `agents/built-in-agents.md`, `characters/creating-and-editing-characters.md`, `extending/personal-extensions.md`, `media/tts-setup.md` — see §7.4 **R-4**. | link diff vs `docs/` |

---

## 5. UI labels & glosses

### 5.1 The byte-exact rule

**[V]** Any string the app actually renders is reproduced **byte-exact**, in English, whenever the
app renders it in English — including capitalization, internal punctuation, its own parentheses,
its own quote marks and its own ellipsis character. Bold if EN bolds it; plain if EN does not.

`TROUBLESHOOTING.md:330` carries all three cases in one paragraph:
**Server unreachable** (bold, EN-only string, no gloss), **Unreachable (request timed out)** (bold,
EN-only, half-width paren preserved inside CJK prose), and “正在打开聊天...” (translated in
`zh-Hans.json` as `ui.chat.chatarea.openingChat`, so quoted in Chinese with the label's own ASCII
dots).

### 5.2 The gloss pattern

**[V]** `**English Label**(中文释义)` — bold English, tight half-width paren, Chinese gloss, then
§4.3 close-side spacing. **2,103 of 6,688** bold spans carry a Chinese gloss (2,101 with a
half-width paren, 2 with a full-width one — the §7.4 **R-1** violations). A further 26 bold spans are
followed by a paren whose contents are **not** Chinese (a number, an EN mode name, a unit); those
are not glosses.

- **5.2.a [V] Gloss on first mention per file, then run bare.** **763** English labels repeat within
  a file and are glossed at least once. Of those, **702 (92%)** are glossed on the first occurrence
  only — the target pattern. The rest split two ways: **18** repeat the gloss on a later occurrence
  as well, and **43** are glossed *once but not on the first occurrence* (the label first appears
  bare, then picks up a gloss later — e.g. `agents/memory.md` **Backfill** bare at `:149`, glossed
  at `:166`). Do not gloss every occurrence, and put the gloss on the **first** one.
- **5.2.b [V] Plain (unbolded) Latin UI names take the same tight gloss**: `Chat Settings(聊天设置)`,
  `Support Diagnostics(支持诊断信息)`. `FAQ.md:61`; `TROUBLESHOOTING.md:330`
- **5.2.c [V] Bold spans whose content is already Chinese are not glossed** — **312 of 314**. The 2
  exceptions are not glosses but **parenthetical asides** in Chinese, and they take the full-width
  paren the CJK rule calls for: `home/professor-mari.md:120` 初始处于**禁用**（关闭）状态 and `:127`
  简短**索引**（只有标题和一行描述）. Never write `**中文**(中文)` as if it were a gloss.
- **5.2.d [V] Status / error sentences are not glossed.** Of 67 bold spans that are full English
  sentences ending in `.`/`!`/`?`, **58 carry no gloss**; the **9** that do are all progress or
  placeholder strings (**Preparing context...**(准备上下文), **Search characters...**(搜索角色)),
  which are labels, not messages. An EN-only error string stands alone: **Save blocked: missing
  CSRF header** (`REMOTE_ACCESS.md:209`, `TROUBLESHOOTING.md:114`), **Server unreachable**
  (`TROUBLESHOOTING.md:330`). Glossed set: `chats/sending-and-streaming.md:80`–`:86`, `:135`;
  `chats/group-chats.md:19`
- **5.2.e [V] Long navigation paths are glossed as a whole**, arrows and all:
  **Settings → Advanced → Danger Zone**(设置 → 高级 → 危险区域). `CONFIGURATION.md:31`

### 5.3 Untranslated labels

**[V]** When the app renders a label in English for *every* locale, the pack keeps it English and
either glosses it (if it is a clickable control) or leaves it bare (if it is a status/error
string — §5.2.d). It is **never** replaced with a Chinese translation, because the reader has to
find that exact string on screen.

### 5.4 The locale file is a source, not an authority

**[V] and [R].** `packages/client/src/localization/locales/zh-Hans.json` is consulted for two
things only: (a) whether a given label is translated in the app at all, and (b) if it is, its
byte-exact Chinese string for quoting. It is **not** the terminology authority for glosses.

Measured (2026-09-01, over the 2,101 `**EN Label**(中文)` glosses of §5.2): **1,804** of those labels
appear verbatim as a string in `en.json` and have a `zh-Hans.json` translation. Of those,
**1,281 (71%)** reproduce the app's Chinese string exactly and **523 diverge**. The divergences are
deliberate house terms, and the pack wins:

| Label | App locale (`zh-Hans.json`) | Pack gloss |
|---|---|---|
| Persona / Linked Personas | 人设 / 关联人设 (218 occurrences across 207 of the 8,706 strings; 用户角色 appears in 0) | **用户角色** (443) |
| Memory Recall | 记忆召回 | **记忆功能** |
| Conversation | 对话 | **对话模式** |
| Release Channel | 发行通道 | **发布通道** |
| Import Profile | 导入资料 | **导入档案** |
| Full page access | 完整页面访问 | **整页访问** |
| Text to Speech | 文本转语音 | **语音合成** |
| Ask Professor Mari | 询问 Mari 教授 | **问问 Professor Mari** (the locale translates the product name; the pack does not — §2.1 wins) |
| Replay Tutorial | 重播教程 | **重看教程** |

A gloss that differs from `zh-Hans.json` is therefore **not automatically a bug** — check §3
first. (The 人设/用户角色 divergence is a real cross-surface trap; see §7.4 **R-6**.)

---

## 6. Language-specific mechanics

| # | Rule | Evidence |
|---|---|---|
| 6.1 | **[V]** **CJK-initial link text takes no space against preceding Chinese prose.** A markdown link whose visible text starts with a Chinese character is written tight against the CJK character or CJK punctuation before it: of 660 CJK-initial link texts, **306 sit directly after CJK/CJK punctuation and all 306 are tight — 0 spaced**. (The other 354 start a line, a list item or a table cell, where the question does not arise.) `见[连接 AI 服务商](…)`, `想看带示例的分步说明，读[远程访问：…](…)`. | `CONFIGURATION.md:18`, `:110`, `:166` |
| 6.2 | **[V]** **Latin-initial link text takes the normal §4.4 space** — the CJK↔Latin rule looks *through* the `[`: `…看 [Marinara Engine 故障排查](TROUBLESHOOTING.md)`. Of 280 Latin-initial link texts, **106 sit after CJK prose and all 106 take the space — 0 tight**. | `FAQ.md:39`, `:45` |
| 6.3 | **[V]** Chinese has no plural morphology and no articles — do not carry EN's *a/the/s*. EN "the least-recently-used chat with no unsaved changes" becomes 最久未使用、且没有未保存改动的那个聊天; the definite article surfaces (only when needed) as 那个/这个, not as a fixed particle. | `CONFIGURATION.md:155` |
| 6.4 | **[V]** Enumerations use the **、 (ideographic comma)** between items and **，** between clauses: 角色、聊天、用户角色、世界书、预设和各项设置。 Never `、` before 和/或 — the last item joins with 和/或 directly. | `FAQ.md:153`; `CONFIGURATION.md:22` |
| 6.5 | **[V]** Measure words are used naturally and are not mechanical: 一份档案, 一本世界书, 一张角色卡, 一条消息, 一个聊天, 一段文字. 一个 appears 1,879 times; do not default to it where a specific classifier reads better. | `data/backup-and-restore.md:10` (一份便携副本); `FAQ.md:105` (一组世界设定条目) |
| 6.6 | **[V]** Locative 里 (never 裡) for "in/inside": `.env` 里, 应用里, 聊天里. | `CONFIGURATION.md:18`, `:78` |
| 6.7 | **[V]** Chinese compounds do **not** take an internal space, and a Latin token inside a compound keeps its §4.4 spaces on both sides: `Token 预算`, `Discord 频道`, `Termux 启动脚本`, `Basic Auth 与 IP 允许列表`. | `lorebooks/token-budgets.md:1`; `CONFIGURATION.md:331` |
| 6.8 | **[V]** Prefer active, verb-first constructions over 被-passives and 进行-nominalizations. 进行 appears **37 times**, and almost all of it is legitimate: the aspectual 进行中/进行时 "in progress, while running" (通话进行中, 游戏进行时, 正在进行的生成) and 进行 as a full main verb (进行遭遇战, 打开一个角色…进行编辑). Only a couple are the light-verb nominalization to avoid — `development/file-storage.md:33` 根据所有权键**进行**百分号编码 and `data/where-data-is-stored.md:21` 从旧存储**进行**一次性升级; prefer 按…编码 / 从旧存储一次性升级. 被 (282) is used only for genuine passives (被冻结, 被跳过, 被拒绝). | whole-pack scan; `TROUBLESHOOTING.md:330` |
| 6.9 | **[V]** Chinese-language quotes attributed to a character or to the user are written in Chinese inside “ ”, with 、 separating alternatives: 也可以直接问她：“你记得哪些事？”、“把我那条世界书格式的记忆改一下，…”. | `home/professor-mari.md:131` |

---

## 7. QA checks & known traps

### 7.1 Mechanical checks (run all of these before pushing a `zh-hans` change)

| # | Check | Expected |
|---|---|---|
| C1 | `您` count | **0** — 您 is banned (§1.1) |
| C2 | Traditional-character scan over the 216-form list in §4.1.1 | **0 distinct forms, 0 occurrences.** Build the list from forms that have a *distinct* simplified counterpart; a list contaminated with shared forms (器 硬 料 窗 用 方 行 果 除 法 回 型 性 索 素 繁 …) reports thousands of bogus hits |
| C3 | Full-width alnum scan U+FF10–FF19 / U+FF21–FF3A / U+FF41–FF5A | **0** — full-width digits break the in-app search (§4.1.2) |
| C4 | `U+3000` / `U+00A0` / `U+2007` / `U+202F` / `U+200B` / `U+200D` / `U+FEFF` scan | **0** (§4.1.4) |
| C5 | NFC round-trip per file | **byte-identical** (§4.1.3) |
| C6 | `“` count == `”` count, per file and pack-wide | balanced (414 today; 0 unbalanced files) |
| C7 | regex `[.!?。？]”。` | **0** — the quoted-sentence ruling (§4.6) |
| C8 | Tight CJK↔Latin adjacency: `[一-鿿][A-Za-z0-9]` and the reverse | **0** (§4.4) |
| C9 | Paren-width classifier: for every `(` / `（` outside code fences, classify the preceding character per §4.2 | 14 known violations, no new ones (§7.4 **R-1**) |
| C10 | Gloss close-side spacing per §4.3 | 4 known violations, no new ones (§7.4 **R-2**) |
| C11 | Code-fence content vs the EN file it mirrors | byte-identical (§4.8.6) |
| C12 | Heading-level sequence vs EN; link-target list vs EN | identical (§4.8.3, §4.8.7) |
| C13 | Bold-span count per file vs EN | equal (§7.2) |
| C14 | `node scripts/docs-i18n/build-manifest.mjs <pack-dir>` then `node scripts/docs-i18n/validate-pack.mjs <pack-dir>` | passes; manifest hashes refreshed. **[R]** — required by `CONTRIBUTING.md:244`, not observable from pack content alone |
| C15 | **[R]** Runtime search probe on a smoke server: search 世界书 → many guides; search the traditional 世界書 → **0 results**. This probe is *why* C2 exists; the pack alone shows only the 0-occurrence half of it. | recorded ruling (PR #4435) |
| C16 | Sense-scoped term scan: for every §3 row, count the prescribed term **and** each banned alternate | Match the §3 counts. A banned alternate carrying a parenthesised count in §3 is **expected**, not a failure — read its noted sense before "fixing" anything, and never regex a ban without checking for substring artifacts (词条, 复写, 签出, 备分, 再生成, 角色图 are all 0 in their banned sense). The only rows that should ever move are the ⚠ residuals **R-7** (unlimited), **R-8** (greeting), **R-9** (narrator) |

### 7.2 Bold parity — how to run it honestly

**[V] and [R].** The cycle ruling is **strict bold-span parity with EN**: the pack may translate a
bold span's content but may never add or drop one. (**[R]**: 80 translator-added bolds were removed
across 36 drifted files during the original normalization — a process fact the pack cannot show.)

Re-measured 2026-09-01 against current `staging`: **115 of 125** files have identical bold-span
counts. All 10 deltas were traced and **none is a translation defect** — each is EN content that
changed after the pack's last mirror:

| File | EN / ZH bolds | EN last touched |
|---|---|---|
| `agents/hierarchical-maps.md` | 204 / 218 | 2026-08-04 |
| `FAQ.md` | 130 / 121 | 2026-08-21 |
| `characters/galleries.md` | 48 / 40 | 2026-08-03 |
| `noodle/overview.md` | 69 / 66 | 2026-08-09 |
| `agents/built-in-agents.md` | 197 / 195 | 2026-08-22 |
| `game/storyboard.md` | 144 / 142 | 2026-08-15 |
| `roleplay/hud-and-trackers.md` | 86 / 84 | 2026-08-17 |
| `characters/personas.md` | 132 / 133 | 2026-08-04 |
| `extending/personal-extensions.md` | 19 / 18 | 2026-08-14 |
| `home/professor-mari.md` | 60 / 61 | 2026-08-16 |

Worked examples: `characters/galleries.md` is missing 8 bolds because EN commit `cd22b2057` split
one paragraph into a bulleted list the pack has not mirrored yet; `characters/personas.md` has one
*extra* bold (**Character Tracker**) because EN line 127 was rewritten to "Tracker agents do not
update them"; `home/professor-mari.md` has one extra (**Professor Mari 在线状态指示器**) because the
EN sentence it translated has since been removed.

**Therefore: always run C13 against the EN revision the pack was mirrored from, not against tip.**
A count delta is a mirror-lag signal first and a parity bug second.

### 7.3 Tooling traps

- **T1 [V]** `grep` under Git Bash/MSYS mis-handles full-width character classes — `grep -o "[０-９]"`
  reported 796,725 bogus hits on this pack. Do all Unicode-class scans in Python with explicit
  codepoint ranges, not with shell `grep` character classes.
- **T2 [V]** Python on this machine defaults stdout to cp1252 and will `UnicodeEncodeError` on ，or
  （. Prefix every analysis command with `PYTHONIOENCODING=utf-8`.
- **T3 [V]** `grep -c` over a byte-oriented pattern returns per-file counts that look like matches
  even when the pattern never matched (the NBSP scan reported 125 "files" before being redone in
  Python). Confirm any zero/nonzero result with a second method before writing it into a rule.
- **T4 [R]** Committed git blobs were re-hashed against the manifest during the shipping cycle
  (9 packs × 124 files, 0 mismatches). Rebuild the manifest after *any* pack edit or the download
  verification fails at runtime.
- **T5 [V]** **`\w` does not match Chinese.** In JavaScript (and in Python without `re.UNICODE`
  semantics for byte patterns), `\w` is `[A-Za-z0-9_]` — it matches **zero** characters of this
  pack's 312,388 CJK characters, so `\b`, `\w+` and `\W` word-boundary logic silently no-op on
  Chinese text. This matters twice: when writing scan scripts for the pack, and when documenting
  `extending/regex-scripts.md` for readers, whose CJK patterns need explicit codepoint ranges
  (`[一-鿿]`) or lookarounds instead. The same trap is recorded for `ru` (Cyrillic) — do
  not drop it from either glossary.
- **T6 [V]** In Python, `'' in '(（'` is **True**. A "is the next character a paren?" test written as
  `line[i:i+1] in '(（'` therefore counts every **end-of-line** bold span as glossed. This inflated
  a draft of the §5.2.d count from 9 to 16 before it was caught. Guard the empty case explicitly.

### 7.4 Known pack residuals

These are **documented, not silently fixed** — the shipped pack is the ground truth, and changing
them is a separate, deliberate change.

- **R-1 — 14 paren-width violations of §4.2.**
  Full-width where half-width is expected (preceding token is Latin/bold-EN/inline-code): 5 in
  `agents/built-in-agents.md:159` (（默认使用 Agent 连接）、（20）、（10）、（5）、（3） after English bold
  labels), 1 in `characters/galleries.md:73` (**Copy image reference**（链接图标）), 1 in
  `characters/galleries.md:89` (`id（…`), 3 in `development/optional-agent-packages.md:69` (after
  inline-code closes).
  Half-width where full-width is expected (preceding token is CJK): 4, all in
  `development/optional-agent-packages.md:26` (×2), `:59`, `:67`.
  `development/optional-agent-packages.md` is the hotspot — 7 of the 14.
- **R-2 — 4 missing close-side spaces (§4.3).** `agents/built-in-agents.md:250`
  (**Touch Sensitivity**(触感强度)选项), `integrations/haptic-feedback.md:11`
  (**Agents**(智能体)之一), `:80` (**Touch sensitivity**(触感强度)控件) and `:94`
  (**Incidental contact**(无意触碰)开关). `integrations/haptic-feedback.md` holds 3 of the 4.
- **R-3 — one dash drift.** `noodle/settings.md:219` renders EN's `23:00-07:00` as `23:00–07:00`
  (U+2013). A literal search for the EN range string misses. Single occurrence.
- **R-4 — mirror lag, not defects.** Structural deltas against current `staging` EN, all caused by
  EN moving after the last mirror:
  - **code fences (2 files)** — `TROUBLESHOOTING.md` (EN bumped `pnpm@10.33.2`→`10.34.5` in two
    fences), `game/ltx-2-3-storyboards.md` (EN renamed a pipeline step to "Narration Passthrough").
  - **heading structure (2 files)** — `FAQ.md`, `prompts/macros.md` (one EN heading each added).
  - **link targets (5 files)** — `CONFIGURATION.md`, `agents/built-in-agents.md`,
    `characters/creating-and-editing-characters.md`, `extending/personal-extensions.md`,
    `media/tts-setup.md` (EN gained one link each).
  - **bold-span counts (10 files)** — the table in §7.2.

  Fold these into the next mirror cycle rather than patching in isolation.
- **R-5 — the launcher two-form split.** 启动脚本 (81) is the shell start script; 启动器 (8) is the
  updater/downgrade-guard component. Both are attested and the split is coherent, but it is *not*
  a rule the EN source distinguishes — EN says "launcher" for both. Treat 启动脚本 as the default and
  only reach for 启动器 where the pack already does (`TROUBLESHOOTING.md:47`, `:49`, `:262`;
  `UPGRADING.md:186`).
- **R-6 — persona is 用户角色 in docs, 人设 in the app.** The docs pack uses 用户角色 (443) and never
  人设 (0); the shipped UI uses 人设 (218 occurrences across 207 of the 8,706 strings in
  `zh-Hans.json`, which itself contains 用户角色 zero times). A reader who reads "人设" on
  screen and searches the docs for it finds **nothing**. This is a genuine cross-surface
  inconsistency. Do not "fix" it inside the pack — it needs a decision about which surface moves.
- **R-7 — "unlimited" has three renderings.** EN "set 0 for unlimited" lands on **不限** at
  `lorebooks/token-budgets.md:20` and `:36` and `lorebooks/overview.md:90` (plus the same sense as
  不限次数 at `lorebooks/entries.md:119` and 不限深度 at `extending/regex-scripts.md:128` — 5 in all),
  on **不限制** at `lorebooks/linking-to-characters.md:101`, and on **无限制** in the config table
  cell `CONFIGURATION.md:155` (`` `0` ``(无限制)). Two files in the same lorebook-budget cluster
  disagree with each other, and a reader searching 无限制 finds the config table and misses every
  lorebook page. 不限 is the majority form; 无限制 and 不限制 are the outliers. Do not settle this by
  preference — it needs the C15 search probe and a recorded ruling.
- **R-8 — "greeting" has two renderings.** EN "greeting(s)" is **开场白** (9) everywhere it means a
  character card's first message (`FAQ.md:101`, `characters/creating-and-editing-characters.md:73`
  **Dialogue & Greetings**(对白与开场白), `:76`, `characters/import-export.md:5`,
  `characters/bot-browser.md:5`), but **问候语** (4) in two files that mirror the same EN word:
  `characters/galleries.md:71` (the heading, EN "Reuse a gallery image in messages and greetings")
  and `:73`, and `chats/sending-and-streaming.md:54` and `:56`. A reader searching 开场白 will not
  find the gallery-reuse guide. 开场白 is the established term; 问候语 is the drift.
- **R-9 — "narrator" has two renderings.** **旁白** (25) is the pack-wide term for narration and the
  narrator voice (`FAQ.md:54`, `chats/group-chats.md:77` **Merged (Narrator)**(合并叙述),
  `appearance/card-css-theming.md:147`). **叙述者** (3) appears only in
  `roleplay/combat-encounters.md:34`–`:35`, for the narrating perspective (**Omniscient**(全知),
  **Limited**(限知)). Arguably a persona-vs-text distinction, but it is not one EN makes and it is
  confined to one file. Unrelated: 解说 (3) is *not* part of this — it is the sanctioned gloss for
  the table-games **Announcer** role.
- **R-10 — 3 Chinese bold spans take a half-width paren.** Against the §4.2 rule that a Chinese bold
  close takes full-width `（ ）` (attested twice, `home/professor-mari.md:120`, `:127`), three
  spans use the half-width form: `agents/hierarchical-maps.md:421` (**(copy)**, **(copy N)**) and
  `roleplay/combat-encounters.md:48` (**(You)**). All three are byte-exact English strings the app
  renders, so they are arguably §4.2.b exemptions rather than defects — but the classifier flags
  them, so they are recorded here rather than silently excluded.

### 7.5 Standing process rulings

- **P1 [R]** Never change an established term without re-running the runtime search probe (C15) on
  a smoke server. The pack's search is literal substring matching; a synonym introduced in one file
  silently partitions the result set.
- **P2 [R]** Terminology decisions were reconciled across four native-reader panels with recorded
  rulings. A new proposal that reopens a settled term needs a stated reason, not a preference.
- **P3 [R]** The docs pack's term wins over the app locale (§5.4). If they should converge, that is
  an Engine-side locale change, not a pack edit.
- **P4 [R]** Do not fix unrelated pre-existing issues while mirroring a delta; the diff scoped to
  `zh-hans/` must show only the intended hunks. Residuals in §7.4 belong to a dedicated cleanup.

## Native NovelAI character descriptions (2026-09-09)

In `media/illustrator-agent.md`, translate a native NovelAI character caption as
**角色描述**: the description sent as a per-character image prompt,
not a subtitle or text drawn on the image. Keep this sense distinct from captions
on comic pages. The accompanying `media/image-providers.md` wording uses the same
native character-prompt meaning.

## Combat handoffs and provider follow-ups (2026-09-18)

Cycle precedent for the new `development/game-combat-ai-design.md`,
`development/game-combat-rulesets-implementation.md`, and
`development/game-combat-difficulty-weather.md` translations:

- Temperament uses **性格**; a ruleset uses **规则集**. Keep capability,
  combat role, temperament and controller distinct (AI design, section 3).
- Legendary actions use **传奇动作**; triggered reactions use **反应**
  (AI design, section 16). Neither means a free ordinary turn or an ordinary
  exchange counterattack.
- Keep policy/class identifiers such as Mindless, Protective, Bruiser, Classic,
  Tactical, Traditional and Counterspell recognizable in Latin script. They name
  specific policies or mechanics; translate the explanations, not code values.
- The source intentionally retains historical audits and proposed future work
  alongside implemented boundaries. Preserve those distinctions and the original
  validation limitations; a translated test report is not a new test run.
- In `media/image-providers.md`, keep fal.ai and endpoint/model IDs unchanged.
  **Test Connection** checks configuration; **Test Image** can incur generation
  charges. In `conversation/selfies.md`, preserve the exact case-insensitive
  marker examples and their Conversation-only scope.

These are documented translation choices from this cycle, not a claim of a new
independent native-reader panel review. Existing pack-wide rules still apply.

Use **服务商** for provider, **人物卡** for combat sheets, and **角色卡**
for character cards. A combat behavior profile is **行为档案**; this qualified
term is distinct from a Game save (**存档**) and an account archive (**档案**).

## Decision and ruleset catchup (2026-09-24)

| English concept | Translation |
| --- | --- |
| decision statement | Decision 语句 |
| activation question | 激活问题 |
| wound track | 伤势轨道 |

Keep **Decision model**, **Jev**, backend names, and executable statement examples unchanged. Translate their surrounding explanations. Activation questions decide whether an agent runs; statements inside its prompt select the instructions for an agent that is already running. These are translation choices, not a new native-reader review.

## Character Editor Voice tab (2026-10-03)

| English label | Gloss | Note |
| --- | --- | --- |
| Voice (Character Editor tab and field) | 声音 | The pack's word for a TTS voice (`media/tts-setup.md`: 全局声音, 单独配声). `editor.tabs.voice` has no zh-Hans string, so the tab renders in English. |
| Preview (plays a voice sample) | 试听 | Matches `settings.notifications.customSound.actions.preview` in `ui/zh-Hans.json`. Visual previews keep 预览. `media/tts-setup.md:169` still glosses the TTS card's voice **Preview** as 预览; align it in a later cleanup. |
| Use a voice per character | 为每个角色单独配声 | Reuses 单独配声. |
| Open Text to Speech settings | 打开语音合成设置 | Keeps the pack's 语音合成, not the app's 文本转语音 (§5.4). |

**Phonetic name** keeps 读音名, not the app's 名称读音 (§7.5 P1). An AU copy is an **AU 副本**; the card it was copied from is the **原版卡**. These are translation choices, not a new native-reader review.

## Prompt Block wrapper switch (2026-10-03)

| English label | Gloss | Note |
| --- | --- | --- |
| Send without wrapper (Prompt Block switch on the Sections tab) | 不加包装发送 | `ui.presets.sectionstab.sendWithoutWrapper` has no zh-Hans string, so the switch renders in English. The gloss keeps the pack's 包装 (`prompts/presets.md`: 包装格式, 不加任何包装), not the app's 包裹 (§5.4). |

The bare result is described with 按原样发出, the same phrase as the **NONE** bullet, so one search finds both. These are translation choices, not a new native-reader review.

## Noodle automatic translation (2026-10-03)

| English label | Gloss | Note |
| --- | --- | --- |
| Translate posts automatically (Noodle settings toggle) | 自动翻译帖子 | Follows the app's 自动翻译回复 pattern for **Auto-Translate Responses**. |
| Save translator defaults (chat **Translation** settings button) | 保存翻译默认设置 | `chat.translation.defaults.save` has no zh-Hans string, so the button renders in English. "translator defaults" in prose is **翻译默认设置**; the pack already uses 默认设置 for saved defaults. |

**Translate** keeps (翻译) and a hidden translation is 隐藏, matching **Hide translation**(隐藏译文) in `integrations/message-translation.md`. A translation shown under a post is **译文**. These are translation choices, not a new native-reader review.

## Professor Mari, Search and interactive onboarding (2026-10-11)

Cycle precedent for the #7382, #7396, #7372 and #7309 sync. None of these labels has a zh-Hans string except where noted, so they render in English.

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| Ask Prof. Mari | 问问 Professor Mari | Same gloss as **Ask Professor Mari** (§5.4). The gloss spells out the product name; it is never 询问 Mari 教授. |
| Prof. Mari (chat widget style preset) | no gloss | A style name, like **Dottore**. |
| Search (the `Cmd/Ctrl+K` feature) | Latin **Search** in prose; first plain mention Search(搜索栏) | The settings group **Search** takes (搜索). A lowercase "a search" is 搜索. |
| Search and Professor Mari settings | Search 与 Professor Mari 设置 | Also the prose name of the settings page. |
| Ask Professor Mari from Search | 从 Search 问问 Professor Mari | |
| Quick answers / quick answer | 快速回答 | **Quick answers in Search** is (Search 中的快速回答), also the heading; **Quick answer · Read-only** is (快速回答，只读). |
| Answer again / Continue with Prof. Mari / Ask Prof. Mari more… | 重新回答 / 和 Professor Mari 接着聊 / 继续问 Professor Mari | |
| Wait after typing / Answer with / Same as Prof. Mari | 输入后等待 / 回答使用 / 与 Professor Mari 相同 | |
| Try again / Retry | 再试一次 / 重试 | Kept distinct although the app uses 重试 for both. |
| Choose a model | 选择模型 | |
| Aware of | 已知晓 | The context chips are 小标签. |
| change card | 改动卡片 | Replaces the retired Keep/Restore 审查卡片. |
| Show all / Technical details / Undo / Not saved | 全部显示 / 技术细节 / 撤销 / 未保存 | |
| Undo until / Undo closed | 可撤销至 / 已无法撤销 | |
| Apply / Don't apply / Put back / Open / Review / Turn on | 应用 / 不应用 / 放回 / 打开 / 审查 / 开启 | **Review** follows `home/professor-mari.md`'s 审查 for reviewing changes. |
| permissions mode (prose) | 权限模式 | Manual mode is Manual 模式. |
| Enter sends to Professor Mari | 按 Enter 发送给 Professor Mari | |
| Mini Professor Mari visits / Around the app / In use | 迷你 Professor Mari 来访 / 应用各处 / 使用中 | An appearance pack is a 形象包. |
| Command Center | 命令中心 | An extension revision is a 修订版本; "fails closed" is 按拒绝方式失败, as in `development/game-rulesets-and-sheets-implementation.md`. |
| Show "older messages not sent" note | 显示“较早消息未发送”提示 | The label keeps its straight ASCII quotes; the gloss uses the pack's curly quotes. |
| Re-scan scenes / Re-scan | 重新扫描场景 / 重新扫描 | 重新扫描 matches **Rescan** in `game/game-assets.md`. |
| scene check / scene change / scene starts | 场景检查 / 场景变化 / 场景起点 | `agents/memory.md` no longer uses 场景结束检查. `chats/peek-prompt.md` keeps 场景结束检查 because its English still says "scene-end check". Out-of-character is 戏外. |
| interactive onboarding | 交互式引导 | Never 新手引导, which is the app tutorial (`home/tutorial.md`). The **Onboarding** tab and the **Interactive onboarding** switch both take (交互式引导). The new chat wizard is 新建聊天的设置向导, as in `conversation/schedules.md`. |
| How onboarding works / Onboarding Questions / Add Question | 交互式引导的用法 / 引导问题 / 添加问题 | |
| Help text for players / Allow own answer / Write your own | 给玩家的说明文字 / 允许自己作答 / 自己填写 | |
| Create your persona / Create persona / Your Persona | 创建你的用户角色 / 创建用户角色 / 你的用户角色 | A persona template is a 用户角色模板; the player is the 玩家. |

Reused glosses: **Variable Name**(变量名), **Question (shown to user)**(向用户展示的提问), **Options**(选项), **Value**(值) and **Multi-Select**(多选) from `prompts/preset-variables.md`; **Available variables**(可用变量) and **Rendered preview**(渲染预览) from `prompts/prompt-overrides.md`; **Persona & Characters**(用户角色与角色) from `roleplay/getting-started.md`; the five persona fields take the Card-tab glosses of `characters/creating-and-editing-characters.md`, so **Appearance** is (外观), not the (外貌) of `characters/import-export.md`. These are translation choices, not a new native-reader review.

## Game sections and Advanced Memory setup (2026-10-14)

Cycle precedent for #7604 and #7595 (`appearance/appearance-settings.md`, `appearance/custom-css-themes.md`, `agents/memory.md`).

| English | Rendering | Note |
| --- | --- | --- |
| dialogs (Game windows such as End session or Repair JSON) | 弹窗 | Kept apart from Game 对话框 / 对白框, the dialogue box. Same word as the **Memories for This Chat** window in `agents/memory.md`. |
| logs / combat panels / choices (Game sections) | 日志 / 战斗面板 / 选项 | 日志 as the **Logs**(日志) button in `appearance/appearance-settings.md`. |
| the Inventory (in prose) | 物品栏 | As **Inventory**(物品栏) in `game/party-and-npcs.md`. |
| older context is cut off (Maximum allowed context) | 较早的上下文会被截断 | Same 截断 as the automatic cutoff in **While chatting**. |

These are translation choices, not a new native-reader review.

## Character recollections (2026-10-14)

Cycle precedent for #7605 (`agents/memory.md`: the new Character recollections section and the Setup priority sentence that links to it). None of the `chat.advancedMemory.characterRecollections`, `recollections.*`, `stage.recollecting` or `manual` keys has a zh-Hans string, so these labels render in English.

| English | Rendering | Note |
| --- | --- | --- |
| recollection / character recollections | 回想 / 角色回想 | Never 回忆, which `agents/memory.md` already uses for *recall* (普通回忆, 回忆记录), nor 记忆, the memory feature itself. The only other 回想 in the pack is the plain verb in `agents/custom-agents.md:35`. |
| Character recollections (the switch, and the section in **Access memories for this chat**) | **Character recollections**(角色回想) | Glossed once. Heading `### 角色回想` with the pack's `<a id="character-recollections"></a>` anchor; the Setup link reads 开启时的[角色回想](#character-recollections). |
| personal recollections | — | Only inside the inline-code prompt line `` `Kaito's personal recollections from this scene: *…*` ``, which stays English. |
| Writing character recollections (progress stage) | 正在撰写角色回想 | A stage label, glossed like other progress labels (§5.2.d). |
| Manually edited | 已手动编辑 | Follows the file's 手动编辑过的摘要. |
| Prepare (short for the memory preparation action) | 准备 | As in **Prepare existing history**(准备现有历史). |
| the four-word copy check | 连续照抄了四个词 | Prose, not a label; a dropped recollection is 舍弃. |
| knowledge start | 知识范围起点 | Follows the file's 知识范围 for "knowledge range". |

These are translation choices, not a new native-reader review.

## TTS emotion indicators (2026-10-17)

Cycle precedent for #7763 (`media/tts-setup.md`).

- **Roleplay speaker extractor**(Roleplay 说话人提取器)
- **Enable emotion indicators**(启用情绪提示)

These are translation choices, not a new native-reader review.


## Agent Organizer

Use the English UI label **Agent Organizer** for the renamed official agent store.

## Mari question card, queued messages, to-do list and Automate active characters (2026-10-31)

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| Send now / Queue for later | 立即发送 / 加入队列稍后发送 | From `mari.queue.sendNow` and `mari.queue.later` in `ui/zh-Hans.json`. Glossed once, in the first bullet of the new section. |
| Sends when she finishes / Held / Still working / Plan from before your last message / 2 of 5 | no gloss | Status strings, left bare under §5.2.d. |
| Automate active characters | 自动管理活跃角色 | From `autoActiveCharacters.label`. The link text in prose is the same phrase. |
| question card | 问题卡片 | The Submit button keeps the pack's **Submit**(提交). |
| to-do list | 待办清单 | Heading 她的待办清单, with the pack's 她 instead of the app's Mari 教授. |
| pin (Automate active characters) | 固定 / 图钉 | The run-in **固定。** names the rule; 图钉 is the pin icon beside the eye. |
| name aliases (Colors tab) | 名字别名 | |

Reused: **Off**(关闭), **Narrator**(旁白), **Roleplay Commands**(Roleplay 命令), **Stop**(停止), **Send**(发送), **Also gate agents that run before the reply**(也判定回复前运行的智能体). **Decision model** stays bare in the new group-chats section because the file glosses it later, and prose says Decision 模型. These are translation choices, not a new native-reader review.

## Connections redesign and HTML artifacts (2026-11-01)

Cycle precedent for the #8464 and #8603 catch-up against Engine `staging` `6d96cf919` (the Connections redesign, `/html` and **HTML Artifacts**). None of the `connections.accounts`, `add`, `defaults`, `list`, `picker`, `row`, `star`, `switcher` or `usage` keys has a zh-Hans string in `ui/zh-Hans.json`, so those labels render in English and their glosses are coined here unless a note names a matching app string; recheck them when the UI pack ships the keys.

- An account is **账号**, defined once as **account**(账号) beside **model**(模型) in `connections/connecting-to-a-provider.md`. The account editor is 账号编辑器 and the model editor 模型编辑器; 连接编辑器 stays where the English still says connection editor. Keep 账号 apart from the account archive **档案** (§3). The four older 账户 (`connections/providers-reference.md:133`, `:140`; `CONFIGURATION.md:85`, `:364`) are left under §7.5 P4. Connection stays **连接** (§3), now defined as 一个 API 密钥、账号或端点 (`FAQ.md`, `chats/chat-settings.md`, `home/welcome.md`).
- The panel box **Jobs** is glossed (分工) and is the **Jobs** 框 in prose; one job is a **工作** (每项工作, 这项工作). Its picker **Model for** is glossed (用于……的模型); a picker is **选择器** (模型选择器, and the heading `### 共享的连接选择器` in `development/optional-agent-packages.md`). **Parallel jobs**(并行任务数) and **Max Parallel Agent Jobs**(智能体最大并行任务数) keep 任务: they count work running at once, not Jobs rows. Groups and rows: **Chat**(聊天), **Omnibar**(搜索栏) (the 搜索栏 of Search, 2026-10-11), **Pictures & sound**(画面与声音), **Behind the scenes**(幕后), **Image reading**(读图) and **Decision**(判定). 画面与声音 and 幕后 match `ui.agents.organizer.sections.media.title` and `chat.settingsProfile.builder.group.behind`; 判定 is the pack's existing gloss (`connections/providers-reference.md`, `connections/decision-models.md`), not the app's 决策 (`connections.decision.label`, §5.4).
- **Main**, the chat job, is glossed (主模型), matching `generation.fallback.category.main`; prose keeps Latin Main (Main 模型, 设为 Main). This retires **Main**(主连接) from the old `connections/organizing-connections.md`. Lowercase "main model" stays a plain 主模型 (`agents/memory.md`, `connections/local-model.md`), and the 主连接 in `contrib/engine-foundations-overview.md` is a separate technical sense. Related: **Follow Main**, **Follows Main** and **follows Main**(跟随主模型); **Make … my Main**(把……设为我的主模型), whose bold label copies each file's English `...` or `…` byte-exact while the gloss always writes ……; **Make it my Main model**(设为我的主模型).
- **Shuffle** is glossed (随机轮换) and stays Latin in prose (加入 Shuffle, 你的 Shuffle); the first plain mention is Shuffle(随机轮换) (§5.2.b). **Add to Shuffle**(加入随机轮换), **Remove from Shuffle**(移出随机轮换). It retires 随机池 in the connection guides; `TROUBLESHOOTING.md:206` (随机池) and `prompts/generation-parameters.md:140` (随机连接池) keep theirs while their English still says random pool. The heading stays `## Shuffle` so the `#shuffle` link from `chats/chat-settings.md` resolves without an `<a id>`.
- Starred models use **星标**: **Starred**(星标), **Star**(加星标), 加了星标的模型. This replaces the retired switcher's **Pinned**(已固定) for models; 固定 stays the Automate active characters pin (2026-10-31). Keep it apart from **Favorite**(收藏), whose star is the 收藏星标 (`characters/library-organization.md`, `appearance/custom-css-themes.md`).
- The field **Address** is glossed (地址) and is 地址 in prose; `connections/local-self-hosted.md` says **Address** 也叫 Base URL, and **Base URL** keeps (基础 URL). An endpoint is **端点**: **Endpoint**(端点) in `media/image-providers.md`, the local-server table header 端点, and the connection definition above.
- An artifact from `/html` or **HTML Artifacts** is a **物件**, counted with 件 (一件物件, 每件物件, 最多 3 件); in-world is 世界观内, as in the Immersive HTML entry of `agents/built-in-agents.md`. **HTML Artifacts** is glossed (HTML 物件), and the section is `## 按需生成物件` under `<a id="artifacts-on-demand"></a>`. `ui/zh-Hans.json` labels it HTML 制品 (`roleplay.commands.html.label`) while its description says 物件; the pack keeps 物件 (§5.4, §7.5 P3). 物件 already names in-world props in `extending/ruleset-mechanics.md` and `extending/writing-story-scripts.md`; package and build artifacts stay **产物** (`development/optional-agent-packages.md`, `TROUBLESHOOTING.md`).
- `<a id="choosing-the-model-for-each-job"></a>` and `<a id="choosing-a-model-for-one-chat"></a>` sit above the translated headings in `connections/connecting-to-a-provider.md`. The removed `the-random-pool-and-quick-connection-switcher` anchor has no zh-hans link left.
- Where English dropped a label's first use, its one gloss moved to the new first use (§5.2.a): **Connections**(连接) and **API Key**(API 密钥) in `connections/providers-reference.md`; **Model**(模型), **Save**(保存) and **Send Test Message**(发送测试消息) in `connections/subscription-clis.md`; **Thinking**(推理) in `connections/decision-models.md`. The renamed **API key** takes the same (API 密钥); each file copies its English capitalization.
- Other new glosses: **Add account**(添加账号), **Connect**(连接) (the noun's 连接, as in the app's `ui.chat.hapticconnectionpanel.connect`), **Done**(完成), **Start chatting**(开始聊天), **Edit account**(编辑账号), **Test account**(测试账号), **Import account**(导入账号), **Export all accounts**(导出全部账号), **Search models and accounts**(搜索模型和账号), **Replace key**(更换密钥), **Model for this chat**(此聊天的模型) (as `commandCenter.controls.chatModel`), **This chat only**(仅此聊天), **Now**(当前), **If it fails**(失败时), **On your computer**(在你的电脑上), **Built-in model**(内置模型), **Plan**(套餐), **Images, video & voice**(图像、视频与声音) and **Save and test**(保存并测试). Usage labels use 用量: **Usage and balance**(用量与余额), **Usage and limits**(用量与限制), **Usage only**(仅用量), **Show usage**(显示用量), **Show the usage meter on the card**(在卡片上显示用量条). The remaining panel and menu glosses are literal; copy them from `connections/connecting-to-a-provider.md` and `connections/organizing-connections.md`. The statuses **Needs key**, **Connected** and **No key needed. Marinara uses the login on this computer.** stay bare (§5.2.d), as does the row menu **⋯**.
- The NanoGPT **Management token** keeps the section's older 管理令牌 (**Management token**(管理令牌，推荐)) despite §3's ban on 令牌, so the file stays consistent (§7.5 P4). It is not a precedent; align it in a later cleanup.

These are translation choices, not a new native-reader review.

## Faceted sprites, GLB/FBX avatars and profile pickers (2026-11-01)

Cycle precedent for the #8654 / #8657 catch-up and the profile-builder rewrite (#8646) against Engine `staging` `7450d4e70` (`characters/sprites.md`, `agents/avatars.md`, `agents/built-in-agents.md`, `chats/settings-profiles.md`).

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| extra words after the expression / full names (faceted sprite names) | 表情名后面再加几个词 / 完整名称 | "Outfit or condition" is 服装或状态; a trailing `_01` is 末尾的数字 and marks 另一个版本. English never says "facet", so no term is coined for it. |
| rigged / rig (verb) / rigs | 已绑定骨骼的 / 给模型绑定骨骼 / 骨骼绑定 | Follows 绑定骨骼 in the mesh-avatar and Mesh Avatar Studio parts of `agents/avatars.md`. Heading `## GLB 和 FBX 虚拟形象：已绑定骨骼的模型` under `<a id="glb-and-fbx-avatars-rigged-models"></a>`; link text GLB 和 FBX 虚拟形象. |
| bone / body bones | 骨骼 / 身体骨骼 | Counted with 根. Hips, spine, upper and lower arms are 髋部、脊柱、上臂和前臂. |
| blend shape (shape key, morph target) | 混合形状（也叫形态键或变形目标） | 形态键 is the shape-key word already in the Blender steps. |
| A-pose / centimetres / 3D app | A 字姿势 / 厘米 / 3D 软件 | A 字姿势 follows the file's T 字姿势. |
| GLB or FBX model | **GLB or FBX model**(GLB 或 FBX 模型) | Coined after **VRM model**(VRM 模型): `avatars.setup.kind.glbFbx` has no zh-Hans string. Recheck. |
| Import GLB or FBX | **Import GLB or FBX**(导入 GLB 或 FBX) | Coined after **Import PMX or ZIP**(导入 PMX 或 ZIP): `avatars.glbFbx.import` has no zh-Hans string. Recheck. |
| Embed Media / Embed Textures | no gloss | FBX exporter options in a third-party app, bare like the file's Blender labels (**Preferences**, **Get Extensions**). Embedded is 嵌入. |
| Tools (profile slot) | **Tools**(工具) | Matches `chat.settingsProfile.builder.slot.tool`. Its checkboxes are 复选框. |
| Clear selection | **Clear selection**(清除选择) | `chat.settingsProfile.builder.clear` has no zh-Hans string; the gloss copies 清除选择 from the other **Clear selection** keys. Recheck. |
| None (single-item profile field) | **None**(无) | `chat.settingsProfile.builder.none` has no zh-Hans string; the gloss matches `avatars.vrm.expressions.none`. Recheck. |
| hold Ctrl (Command on macOS) to pick several | 按住 Ctrl(macOS 上是 Command)，就能选择多个项目 | Half-width paren as in `chats/messages.md` (Ctrl + Enter(Mac 上是 Cmd + Enter)). Phone selection controls are 选择控件. |
| library sidebar / field / desktop | 资料库侧边栏 / 字段 / 桌面端 | 资料库 and 字段 match `chat.settingsProfile.builder.library` and `libraryHint`. Slots stay 槽位. |

The new GLB/FBX section uses **服务商** for provider (§3); the MMD paragraph above it keeps its older 提供商 under §7.5 P4. **Faces and mouth shapes** keeps (表情和口型) and runs bare in the new section. These are translation choices, not a new native-reader review.

## Semantic search labels, scoped regex in favorites and Termux upgrades (2026-11-02, #8681)

Cycle precedent for the #8681 catch-up against Engine `staging` `db2d6ead7` (`lorebooks/semantic-search.md`, `chats/chat-settings.md`, `chats/settings-profiles.md`, `extending/regex-scripts.md`, `installation/android-termux.md`, `TROUBLESHOOTING.md`).

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| Embedding provider | **Embedding provider**(嵌入服务商) | Replaces **Embedding Connection**(嵌入连接) in `lorebooks/semantic-search.md`; 服务商 is the §3 provider term. `ui.connections.connectioneditor.embeddingConnection` in `ui/zh-Hans.json` still reads 嵌入连接, the old label's wording. Coined; recheck. `agents/memory.md`, `agents/knowledge-sources.md` and `connections/providers-reference.md` keep **Embedding Connection** while their English does. |
| Same as this provider | **Same as this provider**(与此服务商相同) | Patterned on the stale `sameAsThisConnection` value 与此连接相同. Coined; recheck. |
| Semantic search (embeddings) | keeps (语义搜索与嵌入) | Heading `## Semantic search (embeddings) 面板`; the label's own half-width parens stay byte-exact (§4.2.b). The app's 语义搜索（嵌入） is not copied (§5.4). |
| Built-in model (lorebook picker option) | **Built-in model**(内置模型) | The 2026-11-01 gloss. Retires **Local Model (sidecar)** in this file only; `connections/local-model.md`, `agents/memory.md` and `home/professor-mari.md` keep it while their English does. |
| Advanced / More (connection editor) | **Advanced**(高级) / **More**(更多) | `connections.editor.section.advanced` and `connections.editor.more` have no zh-Hans string; the glosses match `settings.tabs.advanced.label` and `navigation.topbar.more`. Recheck. |
| Test embedding | **Test embedding**(测试嵌入) | Coined after **Test account**(测试账号); `connections.embeddingTest.*` has no zh-Hans string. Recheck. The result “1536 dimensions” is quoted byte-exact (§4.5.2); vector size is 向量维度, as in the file's dimension-mismatch paragraph. |
| Scoped Regex Scripts (the mode, in prose) | Scoped Regex Scripts 模式; first plain mention per file Scoped Regex Scripts(限定正则脚本) (§5.2.b) | Reuses the `extending/regex-scripts.md` gloss, not the app's 限定范围的正则脚本 (§5.4). The link text in `chats/chat-settings.md` stays Latin. |
| Use preset default | **Use preset default**(使用预设默认值) | Matches `chat.settings.regex.usePreset`. |
| Scoped regex default | **Scoped regex default**(限定正则默认模式) | Reuses `prompts/presets.md`, not the app's 限定范围正则的默认值 (§5.4). |
| per-script switch / overrides it for this chat | 这个开关属于脚本本身，所以会在所有聊天里改变这条脚本 / 在这个聊天里覆盖它 | 覆盖 is the §3 override term. The favorite layout star is 收藏布局星标. |
| upgrade all Termux packages (`pkg upgrade`) | 升级 Termux 的所有软件包 | English now contrasts upgrade with update, so 升级 renders "upgrade" here (the §3 update row keeps 更新 for update). Termux libraries are Termux 库. |
| keep a configuration file | 询问是否保留某个配置文件，按 Enter 保留当前的那份 | 配置文件 is a literal configuration file, as at `TROUBLESHOOTING.md:46`; the §3 ban on 配置文件 covers the preset and profile senses only. |

New anchors let the new English fragment links resolve against translated headings: `<a id="the-per-chat-scoped-regex-scripts-setting"></a>` above `### 按聊天生效的 Scoped Regex Scripts 设置` and `<a id="choosing-the-default-profile"></a>` above `## 指定默认方案`. The new heading `### Termux：报错 CANNOT LINK EXECUTABLE "node"` (`TROUBLESHOOTING.md:30`) keeps the straight quotes Termux prints (§4.5.3), so the §4.5.3 prose count grows by one. **Could not verify that this Marinara Android build can safely read your stored data** stays bare (§5.2.d); **Install / Start Marinara** runs bare as elsewhere in `TROUBLESHOOTING.md`; the updated launcher is Termux 启动脚本 (§3). These are translation choices, not a new native-reader review.

## GPT Image 2.6 and animated GIFs (2026-11-05, #8872)

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| Image quality (GPT Image field on the image model) | **Image quality**(图像质量) | Matches `ui.connections.connectioneditor.gptImageQuality` in `ui/zh-Hans.json`. |
| Max (its top option) | **Max**(最高) | Matches `imageQualityMax`; written 可以一直调到 **Max**(最高) 档. The Reasoning Effort levels in `prompts/generation-parameters.md` stay bare. |
| still / still picture | 静态图 | Reuses `game/storyboard.md` and `media/animated-expressions.md`; a GIF frame is 帧 (9 帧、每帧 200 ms). |

The Engine's GIF refusal strings stay English inside “ ” (§4.5.2). **Custom Parameters**(自定义参数) moved to its new first use in `media/image-providers.md` (§5.2.a). These are translation choices, not a new native-reader review.

## ComfyUI authenticated proxy (2026-11-06, #8854)

Precedents from the #8854 mirror of #8844 (`media/comfyui.md`), drafted against #8844 head `fbd9ca8821`:

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| Custom Request Headers (image or video model field) | **Custom Request Headers**(自定义请求头) | Equals `settings.connection.customHeaders.label` in `ui/zh-Hans.json` and fits the pack's 请求头 (`REMOTE_ACCESS.md`) and 自定义. Glossed once, in step 3 of the new section. |
| Use an authenticated proxy (heading) | `## 使用需要认证的代理` | Sits under `<a id="use-an-authenticated-proxy"></a>`; both links read 使用需要认证的代理. 需要认证 (the proxy asks Marinara for credentials) keeps it apart from the forward-auth 转发认证代理 and 登录代理 in `REMOTE_ACCESS.md` and `CONFIGURATION.md`, and pairs with the LAN row's 没有认证的. |
| a proxy in front of ComfyUI | ComfyUI 前面的代理 | 代理 is the §3 network-proxy term. |
| scheme (an `Authorization` value such as `Basic ...`) | 认证类型 | Not 认证方案, because 方案 is the settings-profile term (§3). |
| non-secret headers / secrets | 非机密的请求头 / 机密 | 非机密 follows `settings.connection.customHeaders.help`; 机密 as in 服务器机密 (`extending/custom-tools.md`). |
| token checked by the proxy | Token | The §3 auth-credential row; never 令牌. |

**API key**(API 密钥), **Video defaults**(视频默认值) and **Test video**(测试视频) take their first gloss in this file in the new section, copied from the 2026-11-01 entry and `media/scene-video.md`. These are translation choices, not a new native-reader review.

## Music DJ folders per chat and character (2026-11-07, #8913, #8931)

Precedents from the #8913 and #8931 mirror (`media/music.md`, `game/game-assets.md`, `connections/decision-models.md`), against Engine `d055e94915`:

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| Apply to (Music DJ setup field) | **Apply to**(应用到) | Equals `ui.agents.regexscripteditor.applyTo`; the sprite-layout string is 应用于. Glossed at its first mention in `media/music.md` and in `game/game-assets.md`. |
| This chat (Apply to option) | **This chat**(此聊天) | Matches **This chat only**(仅此聊天) and `generationParameters.source.chat`; running prose keeps 这个聊天. |
| All chats (default) / In use: / Use default / Unlink from / Reinstall | (所有聊天，默认) / (当前使用) / (使用默认) / (取消关联) / (重新安装) | Coined: `ui/zh-Hans.json` has none of the new `musicdjsetupfields`, `agenteditor` or `decisionmodelmodal` keys. Recheck when they ship. |
| Default music folder on this device | **Default music folder on this device**(本设备上的默认音乐文件夹) | `game/game-assets.md` only, which glosses nearly every label. `media/music.md` leaves its folder fields and **Choose Folder** bare. |
| Use a different folder for a chat or character (heading) | `### 为聊天或角色使用不同的文件夹` | Sits under `<a id="use-a-different-folder-for-a-chat-or-character"></a>`; the `game/game-assets.md` link reads 为聊天或角色使用不同的文件夹. |
| branch / group chat / soundtrack / runtime | 分支 / 群聊 / 配乐 / 运行时 | 配乐 follows **Soundtrack**(配乐) in `roleplay/getting-started.md`; settings profiles stay 设置方案 (§3). |
| a chat plays a folder | 聊天播放的文件夹 | The new row is 聊天播放的文件夹不对; the scope choice is 选择文件夹保存在哪一级. |

**From**, **Default**, **Needs reinstall** and **Not set up** stay bare as statuses. The Troubleshooting row says 看看 **In use:** 显示的是什么, so the label's colon does not run into 。. These are translation choices, not a new native-reader review.

## Chat Settings card link, per-chat Game Assets folder, local voice servers (2026-11-07, #8938, #8940, #8942)

Precedents from the #8938, #8940 and #8942 mirror (`chats/group-chats.md`, `media/music.md`, `media/tts-setup.md`), against Engine `9650a8e6f0`:

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| Open character card (member-name tooltip under **Characters**) | **Open character card**(打开角色卡) | Equals `ui.chat.chatsettingsdrawer.openCharacterCard` in `ui/zh-Hans.json`. Sits in the row's full-width parentheses like the other tooltips: （**Open character card**(打开角色卡)）. |
| Game Assets Music Folder (per-chat field) | **Game Assets Music Folder** | Bare, like the other folder fields in `media/music.md`. `ui/zh-Hans.json` has 游戏资源音乐文件夹 (`ui.chat.musicdjsetupfields.gameAssetsMusicFolder`); no gloss coined. The English casing is the add-to-chat label; Chat Settings shows the same field under the editor key **Game Assets music folder**, which has the same `ui/zh-Hans.json` value. |
| members already in the chat are checked | 聊天里已有的成员都处于勾选状态 | 勾选 as in `chats/settings-profiles.md` and `characters/bot-browser.md`. A member's full card is 完整角色卡. |
| This chat also shows … | 选中 **This chat** 时还会出现 … | The field appears only when **This chat** is the **Apply to** choice (`ChatSettingsDrawer.tsx`, `AgentAddSetupFields.tsx`). Subfolder is 子文件夹, as in the file's **On** bullet; the default is 默认文件夹. |
| a voice server on your computer or private network | 你的电脑或私有网络上的 PocketTTS 或其他语音服务器 | The place covers both servers. 私有网络 as in `REMOTE_ACCESS.md`; voice server is 语音服务器, as in the PocketTTS bullet. **On this device** keeps its existing gloss (在你的电脑上). |

**Add Character** and **Chat Settings** stay bare in the new rows; both are glossed earlier in `chats/group-chats.md`. These are translation choices, not a new native-reader review.

## Notices DNS and Capability API 1.817 (2026-11-07, #8954)

Precedents from the #8954 mirror (`CONFIGURATION.md`) and the #8951 section in `development/optional-agent-packages.md`, against Engine `dd85f7b40d`:

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| hosts file | hosts 文件 | Coined. `hosts` stays Latin with §4.4 spaces; `TROUBLESHOOTING.md` writes the path as `/etc/hosts`. |
| DNS servers / asks the DNS servers directly | DNS 服务器 / 直接向 DNS 服务器查询 | Coined. The table row's "Its host must be in the hosts file or DNS" is 该 URL 的主机必须能在 hosts 文件或 DNS 中找到 (主机 as in the `MARINARA_SHARED_GPU_HOSTS` row). |
| short names without a domain other than `localhost` | 除 `localhost` 外不带域名的单段名称 | 单段 follows the `TRUSTED_HOSTS` row (单段局域网名称) and `REMOTE_ACCESS.md` (单段机器名). Local network is 本地网络. |
| the DNS servers are the ones in `$PREFIX/etc/resolv.conf` … unless you edit that file | DNS 服务器就是 `$PREFIX/etc/resolv.conf` 里列出的那些：除非你修改这个文件，否则就是 Google 的 … | Path and addresses byte-exact (§2.5). |
| outbound proxy (inline link to `#outbound-http-proxy`) | 出站代理 | The heading 出站 HTTP 代理 without HTTP; 代理 is the §3 network-proxy term. |
| Capability API 1.817 (heading) | `### Capability API 1.817：告诉包某个聊天已创建分支` | Sits under `<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>`, like the 1.814 to 1.816 headings (full-width ：, §4.8.2). |
| a chat is branched / branch route | 聊天创建分支 / 分支路由 | 分支 as in the file's 1.7 section. Snapshots are 快照, metadata 元数据. |
| awaits it once | 调用它一次并等待它完成 | After 等待 `ensureMarinaraHost()` 完成 in the same file. |
| logged and ignored / soft seam | 记录日志后忽略 / 软接口 | After the file's 记录日志后丢弃 and the 软接口 of its 1.12, 1.13 and 1.816 sections. |

- The UI Editor steps for the app background (#8927): **UI Editor** is glossed once as (界面编辑器), **Whole app** as (整个应用) and **Choose what to change…** as (选择要更改的内容); the heading is "应用背景和 Accent Color". The sentence before the list ends with the full-width colon after the closing parenthesis.

These are translation choices, not a new native-reader review.

## Card field alternative names and the Chat Settings picker (2026-11-10, #9012)

Precedents from the #9011 mirror (`characters/creating-and-editing-characters.md`, `characters/personas.md`), against Engine `ee5bc8e080`:

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| Card Field Alternatives (Chat Settings section) | **Card Field Alternatives**(卡片字段替代版本) | First bold use in `creating-and-editing-characters.md`, bold plus tight half-width gloss, and again in the personas bullet inside the combined **Chat Settings → Card Field Alternatives**(聊天设置 → 卡片字段替代版本) pair. The first rule never names the label and writes **Chat Settings** bare. |
| Original (picker row) | **Original**(原始) | Glossed once, in the paragraph. 原始 as in the pack's 原始命令 and 原始字段. |
| Backstory alternative 1 (alternative title) | **Backstory alternative 1**(背景故事的第 1 个替代版本) | The app's string: `ui/zh-Hans.json` `ui.cardFields.alternativeTitle` is {{field}}的第 {{index}} 个替代版本 with `chat.settings.inlineEditor.fields.backstory` = 背景故事. |
| Optional: | 可选： | Full-width colon, as in `agents/custom-agents.md:184` and the pack's other optional steps. |
| names are up to 60 characters | 名字最多 60 个字符 | Half-width digits (§4.4); 名字 as in the **Name** field. |
| leave the name empty to keep the numbered title | 名字留空则保留带编号的标题 | 留空 as elsewhere for an empty field; 保留 for a value that is kept. |
| applies from the next reply | 从下一条回复开始生效 | 下一条回复 (14 uses in the pack) rather than 下一次回复. |
| the section is hidden | 这个区域不会显示 | 区域 for a panel region, 不会显示 for something that does not appear. |

**Chat Settings** stays bare after its first-mention gloss in the paragraph, and the first rule writes it bare as well, as the file does elsewhere. In the personas bullet, *name each alternative* is 每个替代版本都可以命名 and *switch between them* is 在 … 里切换; the path is **Chat Settings → Card Field Alternatives**(聊天设置 → 卡片字段替代版本), one gloss pair for the whole bold span. These are translation choices, not a new native-reader review.
## Rulesets in Roleplay (2026-11-11, #8999)

Precedents from the #8999 sync of `roleplay/rulesets.md` (new), `game/rulesets.md`, `chats/chat-settings.md` and `roleplay/getting-started.md`, plus the 22 `chat.settings.ruleset.*` UI strings, against Engine `dcbaa4b9b8` (merge of #8998):

| Item | zh-hans | Note |
| --- | --- | --- |
| ruleset / sheet / check | 规则集 / 人物卡 / 检定 | The Game Mode words `game/rulesets.md` already uses; *sheet* stays 人物卡, never 表格. |
| skill / difficulty / turn | 技能 / 难度 / 回合 | As in `game/dice-and-skill-checks.md` and `chats/branches.md`. |
| dice card | 骰子卡 | `game/dice-and-skill-checks.md`. |
| tracker panel | Tracker Panel | Latin, as `roleplay/hud-and-trackers.md` writes it. |
| sheet resource | 资源 | `game/rulesets.md` 消耗哪些资源. |
| swipe / branch | 备选回复 / 分支 | `chats/branches.md` wording; the page says 当前选中的备选回复. |

- Labels use the pack's gloss form (English bold, Chinese in half-width parentheses, no space before the bracket): **Chat Settings**(聊天设置), **Ruleset**(规则集), **Build sheet**(建立人物卡), **Open sheet**(打开人物卡), **Remove sheet**(移除人物卡), **Add missing sheets**(补齐缺少的人物卡), **No sheet:**(没有人物卡), **Give Mira a sheet**(给 Mira 一张人物卡), **Edit ruleset sheet**(编辑规则集人物卡), **Save sheet**(保存人物卡), **Rest**(休息), **Success**(成功), **Failure**(失败). **None** is (无), matching `chat.settings.ruleset.none`.
- The troubleshooting table keeps English's UI sentence verbatim, as the English guide does: **This chat's ruleset is not installed here, so its checks and sheets are paused.**
- UI cross-references quote the pack's own translated label in “” and point with **→**: `chat.settings.ruleset.noMembers` says “补齐缺少的人物卡” and `removeMessage` says 聊天设置 → 规则集. Prose uses the pack's 你 and full-width ，。; the UI strings keep the same 你 imperatives (先添加…再使用…).
- `game/rulesets.md` gains the Roleplay sentence after the Official/Community bullets and, with it, `<a id="get-a-ruleset"></a>` above **获取规则集**: the new page links `#get-a-ruleset`, and a translated heading yields no English slug.

These are translation choices, not a new native-reader review.

## Roleplay message box opacity (2026-11-11, #9063)

Precedents from the #9063 sync of `characters/colors-and-stats.md`,「三种颜色」, against Engine `ced9558565` (merge of #9091): the old sentence saying the slider *replaces* saved transparency is gone. The verb is **按比例缩放** ("这个滑块会按比例缩放…透明度"). *Alpha* stays Latin **alpha**, as the pack writes it in prose. *Fill* is **填充** (noun and verb), after **Background Color**(背景色) 填充… in `appearance/custom-css-themes.md`; *chat widget* is **聊天组件**, matching **Chat widget style**(聊天组件样式). The new paragraph reuses **Apply preset colors**(应用预设颜色) with the pack's tight half-width parens and runs the label bare afterwards. The two sentences use 全角 ，。 and keep one half-width space between CJK and Latin/code.

**ntfy push notifications (2026-11-24, #9756):** *push notification* is **推送通知**; an ntfy *topic* is **主题** (ntfy's own Chinese UI term; context keeps it apart from the theme sense), glossed **Topic**(主题) and **New topic**(新主题), subscribing is 订阅; `ui/zh-Hans.json` has no ntfy keys, so the glosses in `settings/settings-overview.md` are coined (recheck when they ship).

**Connections Jobs page (2026-11-24, #9760):** the old **Jobs** 框/区域 is now the **Jobs** 摘要 at the panel top and the **Jobs** 页面 opened from **All jobs**(全部工作); **Jobs** keeps (分工), also replacing the stray (任务) in `prompts/generation-parameters.md`. Coined (no zh-Hans keys): **Own model**(自有模型), **Follow Agents**(跟随智能体), **Saved**(已保存), **Browse all N models**(浏览全部 N 个模型), **All**(全部), **Sort: Custom**(排序：自定义) etc., **Low balance**(余额不足), **No credit left**(余额已用完); **Set up** reuses (设置).

**NovelAI V5 references and automatic defaults (2026-11-25, #9772, `media/image-providers.md`):** **Steps**(步数) and **Prompt guidance**(提示词引导) are the `ui/zh-Hans.json` strings, and **Automatic**(自动) repeats the file's gloss on the English label (§5) for the empty fields' placeholder *Automatic (23)*, which `ui/zh-Hans.json` renders *自动（23）*; the defaults-table cell is 自动 and the automatic value is 自动值. Prose uses 步 and 提示词引导. **Style fidelity (V4.5 only)** runs bare because the sentence names 风格保真度 (`ui/zh-Hans.json`). NovelAI's currency **Anlas** stays Latin (每张 5 Anlas).

## v2.5.3 catch-up: agent guides, new packages, floating Mari, rank display (2026-11-28)

Precedents from the catch-up of the zh-hans pack from Engine `3e8a0f5687` to `f9fdcdb48d`. Glosses marked coined have no zh-Hans string in `ui/zh-Hans.json`; recheck when the keys ship.

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| Read how this agent works | **Read how this agent works**(了解此智能体的工作方式) | Equals `ui.agents.agentcatalogview.readHowThisAgentWorks`. The heading is `### 阅读智能体的指南` under `<a id="read-an-agents-guides"></a>`; a topic is 主题, the docs window 文档窗口. |
| View source / Show older versions / Show fewer versions | (查看来源) / (显示较早版本) / (显示较少版本) | Coined. **What's new**(更新内容) moved its one gloss to the new first use in `agents/agents-overview.md` (§5.2.a). |
| Float Prof. Mari / Dock Prof. Mari back / Back to Search | (让 Professor Mari 浮动) / (把 Professor Mari 放回去) / (返回 Search) | The first two are coined; the third keeps Latin Search (2026-10-11) instead of the app's 返回搜索. Float is 浮动, dock is 停靠, the picture-in-picture button is 画中画按钮. |
| Workspace (Mari's mode) | Workspace(工作区) 模式 | 工作区 is `ui.chat.homeprofessormarichat.workspaceStatus`. |
| Otome Hearth terms | 乙女游戏 / 攻略对象 / Starlight / 支线故事 / **Lines & Veils**(底线与帷幕) / **Remind Me**(提醒我) | Starlight stays Latin, like Anlas. A character bible is 角色设定资料, never 设定集 (§3). |
| Saucelings tabs | **Nook**(小窝)、**Journal**(日记)、**Album**(相册)、**Menagerie**(宠物园) | Coined; the caretaker is 照看者, a Home widget is Home 小组件. |
| Blackjack / Five Letters | 二十一点 / Five Letters 猜词竞赛 | The house is 庄家. **Chat Settings → Agents → Commands** is glossed as a whole (聊天设置 → 智能体 → 命令). |
| Show ranks on the sheet as, and its options | (人物卡上的等级显示方式); **Check value (+2)**(检定值)、**Rank name**(等级名称)、**Dots (●●○)**(圆点)、**Roman numerals (II)**(罗马数字)、**Rank number (2)**(等级序号) | Coined except 等级名称 (`rulesetBuilder.rankName`). A check value is 检定值, a proficiency tier 熟练档位, untrained 未受训练. |
| Revert to card portrait / Rewrite portrait prompts with AI | (恢复为角色卡肖像) / (用 AI 改写肖像提示词) | Coined. A per-scene portrait is 当前场景专用的肖像. |
| network share / another drive / home folder | 网络共享 / 其他驱动器 / 主文件夹 | 主文件夹 as in `data/importing-from-sillytavern.md`. The heading `### 无法访问网络文件夹或外部文件夹` sits under `<a id="cannot-access-a-network-or-external-folder"></a>`; `<a id="storage"></a>` now sits above `## 存储` for the new `CONFIGURATION.md#storage` link. |
| Edit an existing picture | `## 编辑已有图片`; whole-image edit 整图编辑, painted-mask edit 涂抹蒙版编辑, source canvas 源画布 | The labels take their `ui/zh-Hans.json` strings: **Edit image**(编辑图片), **Apply edit**(应用编辑), **Inpaint image**(局部重绘图片), **Strength**(强度), **Noise**(噪声), **Reuse original seed**(复用原始种子), **Edit avatar**(编辑头像), **Use as avatar**(用作头像). Native NovelAI is 原生 NovelAI. |

These are translation choices, not a new native-reader review.

## v2.5.3 security guides (2026-11-28, #9918, #9920, #9924)

- `REMOTE_ACCESS.md` gains `### 添加转发请求头` under `<a id="add-a-forwarding-header"></a>`. English now links three older headings by fragment, so `<a id="option-2-ip-allowlist"></a>`, `<a id="private-network-bypass-reference"></a>` and `<a id="set-the-admin-secret-in-env"></a>` sit above them. *Forwarding header* is 转发请求头, *single-label name* 单段名称, *this computer's own name* 这台电脑自己的名称; a device that can *answer for* a name 冒名应答.
- **These can open Marinara without a password:**(以下对象可以免密码打开 Marinara：) equals `settings.accessStatus.peersIntro` and **Permissions mode**(权限模式) equals `ui.chat.homeprofessormarichat.permissionsMode`. **Read the handbook before the first write** keeps the pack's (首次写入前阅读手册), not the UI's 首次写入前先读手册 (§5.4). **Too many wrong admin secrets.** stays English, like **Too many wrong passwords.**
- Professor Mari's limits: *dependency patches* 依赖补丁, *background jobs* 后台任务, *symbolic links* 符号链接; emoji stays 表情 and avatar models 虚拟形象模型, as elsewhere in the pack.

## Card ID macro selectors and Individual turns (2026-11-28, #9931)

- `prompts/macros.md` gains `### 通过 ID 引用其他卡片` under `<a id="reference-another-card-by-its-id"></a>`, because the macro table and `chats/group-chats.md` link that fragment.
- *Reference* is 引用 (被引用的卡片). A *field word* is 字段词, and the *card added* column is 加入的卡片内容 with 无.
- **ID Macro Cards**(ID 宏卡片) 标记 keeps the `prompts/presets.md` gloss. **Author's Notes**(作者注释) is the `ui/zh-Hans.json` string, glossed once, and the unbolded singular in `chats/group-chats.md` is Author's Note(作者注释).
- *Tracker defaults* is 追踪器默认值 and *RPG attributes* RPG 属性. Group modes: Merged 群聊, Individual 群聊, Roleplay 的 Individual 模式. A *member* is 成员, a *turn* 回合, *knowledge range* 知识范围, an *impersonated reply* 用 Impersonate 代写的回复, and the `<Bob>` *tags* 标签. *At most eight* is 最多八张.

These are translation choices, not a new native-reader review.

## World Maps 1.8.1 travel, Chat Settings search and the narrator source (2026-11-30, #9971, #9958, #9957, #9973, #9975)

- `agents/hierarchical-maps.md` gains `### 模型读到的是哪些地点文字` under `<a id="which-location-text-the-model-reads"></a>` and `### 选择目的地和前往方式` under `<a id="choose-a-destination-and-how-to-travel"></a>`, because the file links both fragments. The renamed troubleshooting headings (`### 排队中的行程显示 Needs review`, `### 逐站行程不往前走`, `### 地点显示 No available route from here`) and `chats/chat-settings.md`'s `## 查找设置` and `## 把区域放在 Quick Access 里` take no anchor; nothing links them. `development/frontend.md` gains the missing `<a id="panel-system-componentspanels"></a>` above its 面板系统 heading, so the existing `[面板系统](#panel-system-componentspanels)` link resolves.
- World Maps package labels have no `ui/zh-Hans.json` key and run bare, as the file already leaves **Story map**, **Explore inside** and **Set current story location** bare: **Step by step**, **Travel now**, **Shortest route**, **Next stop**, **Replace move**, **Leave**, **Enter**, **Nearby**, **Show in bar** and its four options. **No available route from here** and **Needs review** are status strings (§5.2.d).
- *Stop* is 站 (前进一站, 沿途各站); *step-by-step travel* is 逐站前进 / 逐站行程; *queued travel* is 排队中的行程, replacing 排队的目的地或路线; *one step away* is 一步之内. The location bar is **Story location** 栏, replacing 控件. The phone's map pin and the section pin are both 图钉.
- The new field table glosses **Public description**(公开描述), **Private model memory**(私密备注) and **Awareness summary**(感知摘要); the 私密备注 gloss moved up from the old paragraph to the table, its new first use (§5.2.a), and prose keeps 感知摘要. **Talk to Party**(对队伍说) and **Talk to GM**(对 GM 说) reuse `game/getting-started.md` and equal `ui/zh-Hans.json`.
- `chats/chat-settings.md`: `chat.settings.find.*` and `chat.settings.quickAccess.*` have no zh-Hans value, so these glosses are coined (recheck when they ship): **Search settings…**(搜索设置), which drops the ellipsis like **Search characters...**(搜索角色) (§5.2.d) and equals `settings.common.search`; **Pin Translation to Quick Access**(把 Translation 固定到快速访问), with `settings.common.quickAccess`'s 快速访问; **Edit**(编辑) and **Done**(完成). Quick Access stays Latin in the heading and prose, and a Chat Settings section stays 区域.
- `development/frontend.md` (#9957): *upright phone* is 竖屏手机, the *Home browser tab strip* 主页浏览器的标签栏, the *pasta logo* 意面标志; *every device* is 所有设备.
- `media/tts-setup.md`: **Narrator source**(旁白来源) and **Same as character voices**(与角色声音相同) are coined (no `tts.narratorSource.*` value). **This device**(本设备) keeps the pack's 本设备, as in **Default music folder on this device**(本设备上的默认音乐文件夹), not the app's 此设备 (§5.4); other files gloss **On this device**(在你的电脑上). **Local PocketTTS**(本地 PocketTTS) equals the app string. **Built-in model (TTS)**(内置模型) is the 2026-11-01 **Built-in model** gloss without "(TTS)", to avoid nested parentheses. **Default voice** runs bare, as elsewhere in the file. *Source* is 来源, *main voice model* 主语音模型, *auto-play* 自动朗读.
- **Roleplay speaker extractor**(Roleplay 说话人提取器) moved its one gloss from the emotion-indicators paragraph to the new first use in 旁白声音 (§5.2.a); the two later mentions run bare.
- Residual: the extractor gloss keeps Latin Roleplay against the app's 角色扮演说话人提取器, and **Built-in model (TTS)**(内置模型) against 内置模型（TTS）. The Speed sentence and table still use bare Latin Source (随 Source 而定, `| Source | 范围 |`), while the narrator paragraphs say 来源.

These are translation choices, not a new native-reader review.

## Floating panels (2026-12-01, #10041)

- Coined on the Prof. Mari pattern: **Float Settings**(让 Settings 浮动), likewise for Characters, Personas, Lorebooks and Presets; **Dock Settings back into the sidebar**(把 Settings 放回侧边栏). *Reduced motion* is 减少动态效果, as in `appearance/appearance-settings.md`.

## Weighted Shuffle (2026-12-03, #10150)

- *weight* is **权重**; the input is **输入框**. A model's chance in the formula is **概率**; *the same chance* stays **机会都相同**. A *share* is **份额**, the figure **百分比**.
- **Weighted Shuffle** is glossed(加权随机轮换), extending **Shuffle**(随机轮换), although `connections.switcher.shuffle` ships 随机. The switch heading is `### 加权随机轮换` and the guide heading `### 让部分模型更常被选中`.
- **Skipped** is a status string (§5.2.d): bold English, no gloss.
- *Waiting for review* is **等待审查**; *untick* is **取消勾选**; *the nearest limit* is **最接近的边界值**; "or" between two predicates is **或**, not 、. Ranges up to 1000 keep the English `1000`.
- `ui/zh-Hans.json` has no `settings.features.weightedShuffle.*` or `connections.switcher.shuffle*` value yet, so the **Weighted Shuffle** gloss is coined; recheck it when the UI pack ships those keys.
- Both new headings carry English anchors: `<a id="weighted-shuffle"></a>` in `configuration/features.md` and `<a id="pick-some-models-more-often"></a>` in `connections/organizing-connections.md`, which `features.md` links.

These are translation choices, checked by one review agent per script family, not a new native-reader review.

## Music & Sound Effects accounts and Own speech server (2026-12-03, #10198, #10205, #10204)

- `ui/zh-Hans.json` has no `connections.add.speechServer` or `connections.add.musicServer` value yet, so **Own speech server**(自有语音服务器) and **Own music server**(自有音乐服务器) are coined after the pack's **Own decision server**(自有判定服务器). Recheck them when the UI pack ships those keys.
- The three new headings carry English anchors: `<a id="adding-a-music--sound-effects-account"></a>` in `connections/connecting-to-a-provider.md`, `<a id="your-own-speech-server"></a>` in `media/tts-setup.md` and `<a id="generate-music-and-sound-effects"></a>` in `media/music.md`.

These are translation choices, checked by one review agent per language, not a new native-reader review.

## Floating Windows step, Drag and drop it, whole-chat memory (2026-12-03, #10234, #10235, #10236)

- `ui/zh-Hans.json` has no `ui.layout.panelFloat.*` or `onboarding.floatPanels.*` value yet. **Float Chats**(让 Chats 浮动) follows **Float Settings**; **Drag and drop it**(拖动并放下) is coined. The tutorial card title **Floating Windows** runs bare, like the pack's other card titles. Recheck them when the UI pack ships those keys.
- `chats/export-import.md`: *search vectors* are 搜索向量; a *range export* is 按范围导出, after **Export a range**(导出指定范围); *this install* is 这个安装, as in `chats/settings-profiles.md`.

These are translation choices, not a new native-reader review.

## World State hover, deleting messages in memory, Character fields, API 1.847 (2026-12-06, #10300, #10301, #10304, #10311)

- `ui/zh-Hans.json` has no `ui.agents.agenteditor.characterFields` or `ui.agents.agenteditor.defaultCustomFields` value yet. **Character fields**(角色字段) and **Default custom fields**(默认自定义字段) are coined; recheck them when the UI pack ships those keys.
- New headings carry English anchors: `<a id="deleting-messages"></a>` in `agents/memory.md` and `<a id="capability-api-1847-switched-off-lorebook-folders"></a>` in `development/optional-agent-packages.md`.

These are translation choices, not a new native-reader review.

## Capability API 1.848–1.851: host pickers, lorebook management, lorebook providers, help icon (2026-12-06, #10311)

- `development/optional-agent-packages.md` gains four new Capability API sections, each preceded by its English anchor: `<a id="capability-api-1851-help-icon"></a>` (`### Capability API 1.851：帮助图标`), `<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>` (`### Capability API 1.850：运行时世界书放置与分组`), `<a id="capability-api-1849-lorebook-management-for-packages"></a>` (`### Capability API 1.849：面向包的世界书管理`) and `<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>` (`### Capability API 1.848：宿主选择器、浮动窗口和编辑器深层链接`).
- Prose terms: *lorebook claim* is **世界书认领** (*to claim* 认领, *claimant* 认领方); *lorebook provider* is **世界书提供者** (after the file's 提供者); *dry run* is **试运行** (glossed once as 试运行（dry run）); *saved lorebook sets* reuses **已保存的世界书组合** (`lorebooks/overview.md`); *minimize bubble* reuses **最小化为气泡** (`appearance/custom-css-themes.md`). "Handled by <package name>" stays verbatim English in curly quotes.

These are translation choices, not a new native-reader review.

## Nested folders (2026-12-07, #10403, #10404)

| English label or term | Gloss / rendering | Note |
| --- | --- | --- |
| New subfolder | **New subfolder**(新建子文件夹) | Coined: `ui.folders.newSubfolder` has no zh-Hans string. Same words as the **Create subfolder**(新建子文件夹) gloss in `game/game-assets.md`. Recheck. |
| Move folder | **Move folder**(移动文件夹) | Coined (`ui.folders.moveFolder`). Moves the folder itself; the app's 移至文件夹 stays the item-level **Move to folder**. Recheck. |
| Top level (Move folder option) | **Top level**(顶层) | Coined (`ui.folders.topLevel`); 顶层 as in **No folder (top level)**(无文件夹，顶层) and `ui.lorebooks.lorebookfolderrow.topLevel`. Recheck. |
| Delete folder (the dialog, formerly **Delete Folder**) | **Delete folder**(删除文件夹) | Reused from `appearance/chat-backgrounds.md` and `lorebooks/entries.md`; `ui.folders.deleteTitle` has no zh-Hans string. |
| Folders inside folders (heading) | `### 嵌套文件夹` | Under `<a id="folders-inside-folders"></a>` in `characters/library-organization.md`. 嵌套 as in `lorebooks/entries.md` (可以嵌套). The six linking guides say 文件夹里还可以再放文件夹，见[嵌套文件夹](…)。 |
| the folder above it (the parent) | 上一级文件夹 | "to the folder above it, or to the top level" is 移到上一级文件夹或顶层. A subfolder is 子文件夹, six levels 六层, the same level 同一层; settings-profile folders are 设置方案的文件夹. |

These are translation choices, not a new native-reader review.

## Wardrobe, panel follow-ups, card libraries and device-local settings (2026-12-09)

These precedents accompany #10070, #10079, #10086, #10191, #10284 and #10410. Labels stay bold English with one tight half-width gloss on first mention per file, then run bare. Product and mode names stay Latin. These are translation choices checked by AI-assisted independent review, not a new native-human review.

| English label or term | Accepted gloss / rendering | Current evidence |
| --- | --- | --- |
| Wardrobe | 衣橱 | `characters/creating-and-editing-characters.md`; current UI `ui.cards.wardrobe.title`, `ui.chatSettings.wardrobe.title`, `ui.agents.agenteditor.wardrobe`. |
| Add outfit / Outfit / outfit | 添加服装 / 服装 / 服装 | Current UI `ui.cards.wardrobe.addOutfit`, `modeOutfit`, `ui.chatSettings.wardrobe.outfit`; lowercase bold outfit defines the concept. |
| Add transformation / Transformation / transformation | 添加变身形态 / 变身形态 / 变身形态 | Current UI `ui.cards.wardrobe.addTransformation`, `modeTransformation`. |
| Form | 形态 | Current UI `ui.chatSettings.wardrobe.form`; also used in API prose. |
| Outfit 1 | 服装 1 | Current UI `ui.cards.wardrobe.defaultOutfitName`: `服装 {{index}}`. Preserve the English example label. |
| Change outfits and forms from the story | 根据剧情更换服装和形态 | Current UI `ui.agents.agenteditor.changeOutfitsFromStory`; `agents/built-in-agents.md`. |
| Wardrobe instruction | 衣橱指令 | Current UI `ui.agents.agenteditor.wardrobeInstruction`. |
| Default (name) | 默认（名称） | Current UI `ui.chatSettings.wardrobe.defaultOutfit`: `默认（{{name}}）`; Chinese inner parentheses stay full-width. |
| Edit in card | 在角色卡中编辑 | Current UI `ui.chatSettings.wardrobe.editInCard`; `chats/chat-settings.md`. |
| Only the outfit | 仅服装 | Current UI `ui.cards.wardrobe.imageOutfitOnly`. |
| Reference pictures per image | 每张生成图片的参考图数 | Current UI `ui.connections.imagegenerationdefaultspanel.novelaiReferenceBudget`; `media/image-providers.md`. |
| Character references without their art style | 仅参考角色，不参考画风 | Current UI `ui.connections.imagegenerationdefaultspanel.novelaiCharacterReferenceWithoutStyle`. |
| Add image | 添加图片 | Current UI `ui.lorebooks.expandeddrawer.addImage` and `ui.noodle.postimageeditcontrols.addImage`. |
| Adjust crop | 调整裁剪 | Current UI `ui.noodle.noodlehome.adjustCrop`; the exact `editor.avatar.adjustCrop` key has no zh-Hans value. |
| Avatar while worn | 穿着时用作头像 | Coined in the character guide; current UI has no `ui.cards.wardrobe.imageAsAvatar` value. |
| Reference for image generation | 用作图像生成参考 | Coined in the character guide; current UI has no `ui.cards.wardrobe.imageAsReference` value. |
| Current Wardrobe | 当前衣橱 | Coined in the character guide and `prompts/presets.md`; current UI has no `ui.presets.sectionstab.currentWardrobe` value. |
| Prefer same outfit | 优先保持相同服装 | Coined in `media/image-providers.md` for NovelAI's control; no exact label in Engine's English catalog. |
| Keyword tags | 关键词标签 | Coined from settled 关键词 and 标签; no exact English catalog label. Current related `tagsKeywordHint` says 点击标签可将其设为关键词. |
| Chat Settings › Wardrobe | 聊天设置 › 衣橱 | Composite of existing Chat Settings and shipped Wardrobe; preserve English `›`. |
| Images › Sprites | 图像 › 立绘 | Composite of existing Images and Sprites; preserve English `›`. |
| Outfit · White Raven | 服装 · White Raven | Dynamic badge; mode glosses, example proper name and middle dot stay literal. |
| Show White Raven in Sprites | 在立绘中显示 White Raven | Current UI `ui.cards.wardrobe.spritesShowFolder`: `在立绘中显示 {{name}}`. |
| Move to Characters | 移至角色 | Current UI `ui.cards.move.toCharacters`; `characters/personas.md`. |
| Move to Personas | 移至用户角色 | Current UI says 移至人设; docs deliberately retain 用户角色 under §3, §5.4 and R-6. |

Historical missing-UI-key notes in earlier appendices describe their dates, not current coverage. The current-UI evidence above takes precedence for these labels; coined entries explicitly identify keys still absent. The UI remains a source rather than a terminology authority.

Reused panel glosses include **Float Chats**(让 Chats 浮动), **Browse agents**(浏览智能体), **Jobs**(分工), **Keep editing**(继续编辑), **Discard**(放弃), **Save & close**(保存并关闭). Use 放弃 for editor discard, distinct from deleting a scene/proposal. Evidence: `chats/managing-chats.md`, `agents/agents-overview.md`, `connections/organizing-connections.md` and `prompts/presets.md`.

Wardrobe prose distinguishes long authored 正文 from the short Description; the established **Prose** gloss remains (文字描述). Technical card library is 库, field 字段, an app agent's own save 存档, portable profile archive 档案, tracker paint 追踪器配色, and turn 回合. Keyword limits are 每回合每个人/每个角色, never 每条回复. A negative outfit tag joins the card's 负向标签.

Device-local settings reuse **Roleplay Avatars**(Roleplay 头像), **Message avatar scale**(消息头像缩放), **Text & Scale**(文字与缩放) and **Settings → Appearance → Roleplay**(设置 → 外观 → Roleplay). The new linked sections in `characters/creating-and-editing-characters.md` and `characters/personas.md` have explicit `dress-a-character-with-the-wardrobe` and `move-a-card-between-characters-and-personas` anchors respectively; existing API 1.840/1.838 anchors remain with their original headings.

## Scene Summary Prompt, Content Security Policy and Capability API 1.858 (2026-12-15, #10837, #10859, #10860, #10839)

- `roleplay/scenes.md`: `ui/zh-Hans.json` has no `chat.sceneSummary.*` value yet, so **Scene Summary Prompt**(场景摘要提示词), **Save as template**(另存为模板) and **Maximum words**(最大词数) are coined; recheck them when the UI pack ships those keys. **Built-in default**(内置默认值) and **Delete template**(删除模板) reuse `chats/guided-and-impersonate.md`, and **Restore defaults**(恢复默认值) reuses `prompts/presets.md`. The new window is the **End Scene** 窗口, like the **Memories for This Chat** 窗口; *200 words* is 200 个词. `## 更改场景摘要的写法` takes no anchor; nothing links it.
- `development/optional-agent-packages.md`: *Content Security Policy* is 内容安全策略（Content Security Policy）, the English in full-width parentheses on first use, like 试运行（dry run）. The bare CSP in `development/multiplayer.md` and `development/personal-extensions.md` stays. WebAssembly stays Latin, as in `TROUBLESHOOTING.md`.
- `<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>` sits above `### Capability API 1.858：像 Speak 那样清理语音文本`, which `### 包音频` links. *Clean* and *cleanup* are 清理, *speech text* is 语音文本. The unbolded Speak takes the pack's (朗读) once, as Speak(朗读), then runs bare.

These are translation choices, not a new native-reader review.

## Game Mode NPC looks, voices and card sprites (2026-12-16, #10911, #10914, #10918)

- `ui/zh-Hans.json` has no `ui.game.npcsview.*` image-appearance or `ui.game.npcvoicepicker.*` value yet, so **Edit image appearance**(编辑图片外貌), **Image appearance**(图片外貌), **Voice:**(声音), **Automatic**(自动) and **Use automatic voice**(使用自动声音) are coined; recheck them when the UI pack ships those keys. **Preview**(试听) and **Random NPC voices**(随机 NPC 声音) keep `media/tts-setup.md` (the app says 随机 NPC 语音; §5.4). The palette icon is a chained full-width aside, 按钮（调色板图标）. The status line is bold English, no gloss, followed by ，.
- The portrait stays the file's 头像; *scene illustrations* are 场景插图, an NPC's *look* 外貌 (as **Attach Card Appearance**(附带角色卡外貌)), a *voice model* 语音模型, *narration* 旁白, the Adventure Journal 冒险日志.
- New anchors, because the new links point at translated headings: `<a id="npc-voices"></a>` and `<a id="recruit-and-remove-party-members"></a>` in `game/party-and-npcs.md`, `<a id="random-npc-voices-game-mode-only"></a>` in `media/tts-setup.md`. The new image-appearance heading takes none; nothing links it.

These are translation choices, not a new native-reader review.

## Texts that join the story (#11157)

Terms in `chats/connected-chats.md`:

- A *round* of texts (your message and the replies to it) is **来回**, never 轮, the file's word for a turn.
- Two chats *tied together* for a while are **联动**, never the word for *linked*: the link stays, the tie ends after at most 8 rounds.
- Card titles (**Texts with Raven**, **Private texts with Raven**, **Texts in**, **Private text from Raven**) stay unglossed, like **Text from Raven**.

These are translation choices, not a new native-reader review.

## Styling menus and the renamed switches (#11166)

Terms in `appearance/custom-css-themes.md` and `appearance/appearance-settings.md`:

- A *wash* of color is **一层薄薄的半透明强调色**; *solid* in the sense of opaque is **不透明**, never 实心 or 实色, and **纯色** stays a color without a gradient; a *busy* background is **花哨**.
- A phone *sheet* is **底部面板**, never bare 面板 next to 浮动面板. The *answer buttons* of an incoming call are both buttons: **接听和拒接按钮**.

## Claude Code download (#11285)

Terms in `connections/subscription-clis.md` and `CONFIGURATION.md`:

- The *desktop app* (Marinara's packaged app) is **桌面应用**; the *npm registry* is **npm 仓库**.
- Glosses: **Provider tests** (连接测试), which follows the shipped UI pack string, and **Try again** (重试).
- `CONFIGURATION.md` has `<a id="integrations-and-extras"></a>` above the translated heading, so the guide's link to `#integrations-and-extras` lands there.

These are translation choices, not a new native-reader review.

## Narrated battle system (2026-12-25, #11591)

- The battle system name **Narrated** stays English beside **Turn-Based** and **Tactical**, glossed (叙述式战斗) at first use. The section in `game/combat.md` is **Narrated 战斗**, under `<a id="narrated-battles"></a>`.
- Gloss for the setting **Battle narration**: (战斗描述).

These are translation choices, not a new native-reader review.

## Desktop app and Android app guides (2026-12-25, #11588)

New guides `installation/desktop-app.md` and `installation/android-app.md`, and the passages that link them in `INSTALLATION.md`, `UPGRADING.md`, `FAQ.md`, `TROUBLESHOOTING.md`, `CONFIGURATION.md`, `data/where-data-is-stored.md` and the other installation guides.

| English | Pack term | Note |
| --- | --- | --- |
| desktop app / Android app / Termux APK | **桌面应用** / **Android 应用** / **Termux APK** | Three separate programs, never swapped. In `installation/android-termux.md` and the Termux part of `TROUBLESHOOTING.md`, a bare 应用 is the Termux APK, and the file says so once. |
| earlier install / earlier ways | **旧的安装** / **以前的方式** | 旧的安装 follows the shipped `desktop.firstRun.*` strings. Never 早期安装. |
| tray icon / notification area / system tray / menu bar | **托盘图标** / **通知区域** / **系统托盘** / **菜单栏** | As in `desktop.stillRunning.*`. The macOS Dock is 程序坞 and the Applications folder “应用程序”文件夹. |
| let other devices connect | **让其他设备连接** | Heading and link text in every guide. The app *answers only its own computer* is 只响应它所在的电脑. |
| comes over / comes over switched off | **导入** / **导入后处于关闭状态** | The move from Termux to the Android app. |
| private storage (Android) | **私有存储空间** | |
| speech to text (local model) / built-in voices / avatar mood reader | **语音转文字** / **内置语音** / **虚拟形象情绪识别** | As in `installation/containers.md`. |

- Desktop labels and messages (`desktop.*` in `ui/zh-Hans.json`) are glossed with the shipped string, whole questions and error titles included, because the app shows them in the chosen language: **Start fresh**(重新开始), **Bring my data**(带入我的数据), **Your data is in the app**(你的数据已在应用中), **Keep running when the window is closed**(关闭窗口后继续运行), **Quit Marinara Engine**(退出 Marinara Engine), **Check for updates now**(立即检查更新), **Check for updates automatically**(自动检查更新), **Hardware acceleration**(硬件加速), **Move data folder…**(移动数据文件夹…), **Make the folder**(创建文件夹), **Install and restart**(安装并重启), **Later**(稍后), **Open the download page**(打开下载页面), **Choose where it is now**(选择它现在的位置), **Use the default folder**(使用默认文件夹).
- The Android app's start screen is English only, so its glosses are coined: **Start Marinara Engine**(启动 Marinara Engine), **Click here to connect to it**(点击这里连接到它), **Connect to your Engine**(连接到你的 Engine), **Scan**(扫描), **Open the app's settings**(打开应用设置), **Change server**(更换服务器), **Finishing your reply**(正在完成你的回复). Its error sentences stay bare (§5.2.d).
- Coined because `ui/zh-Hans.json` has no value yet, or an older one: **Engine in This App**(此应用中的 Engine), **Connect to another device**(连接到其他设备), **Switch Engine**(切换 Engine), **App Version**(应用版本), **No phone version yet**(暂无手机版), **Server & Updates**(服务器与更新), **Settings → Data → Backup & Restore**(设置 → 数据 → 备份与恢复). Recheck them when the UI pack ships those keys.
- Android and Windows settings: **Nearby devices**(附近的设备), **Restricted**(受限), **Clear storage**(清除存储空间), **Stop**(停止), **Installed apps**(已安装的应用).
- New English anchors sit above every translated heading that a guide links to by fragment, among them `<a id="manual-setup-without-the-launcher"></a>` in `installation/windows.md` and `installation/macos-linux.md`, `<a id="find-the-data-folder"></a>` in `data/where-data-is-stored.md` and `<a id="when-marinara-downloads-claude-code"></a>` in `connections/subscription-clis.md`.
- *Spell-check* (`installation/desktop-app.md`, #11624) is **拼写检查**.
- The right-click menu (`installation/desktop-app.md`, #11633, #11636): *Right-click* is **右键点击**, and an *underlined word* is **带下划线的单词**. Glosses: **Add to dictionary**(添加到词典), **Cut**(剪切), **Paste**(粘贴). **Copy** stays bare there, because the guide glosses it earlier.

These are translation choices, not a new native-reader review.

## Termux APK wording and missing anchors (2026-12-25, #11610, #11611)

- Two headings now name the Termux APK: "用 Termux APK 安装" (`installation/android-termux.md`) and "Termux APK 卡在 Connecting 或 Waiting for Server" (`TROUBLESHOOTING.md`). Each keeps its old English slug and its old translated slug as `<a id>` anchors on one line above it, so links to either still land there. Do the same when an English heading is renamed.
- The old **Settings → Advanced → Backup & Export** and **Settings → Imports** are gone from the guides. Glosses: **Data**(数据), **Backup & Restore**(备份与恢复).
- "There is no replacement" was already "没有替代办法。" (`installation/android-app.md`, Professor Mari's work on program files).
- 30 English anchors were added above translated headings that English links by fragment, plus `<a id="timeouts"></a>` in `CONFIGURATION.md`. `validate-pack.mjs` now fails on a link whose `#fragment` has no heading or anchor in the pack.

These are translation choices, not a new native-reader review.

## The phone apps' two switches (2026-12-25, #11607, #11620)

- `CONFIGURATION.md` names a new section, **Settings → Advanced → Background Requests**(后台请求), with the switches **Marinara notices**(Marinara 通知) and **Background model list refresh**(后台刷新模型列表). The glosses follow the pack's headings for the same two features.
- "The phone app" is "手机应用" in both sentences.

These are translation choices, not a new native-reader review.

## Source mode of the desktop app (2026-12-26, #11632)

- *Source mode* is **源码模式** in prose, and the bold **Source mode** takes the gloss (源码模式). *The source* is **源码**, *the built-in version* is **内置版本**, *to build* and *a build* are **构建**, and *the npm registry* is **npm 注册表**.
- **Build again** is glossed (重新构建).
- `installation/desktop-app.md` has `<a id="let-professor-mari-change-marinaras-own-code"></a>` above the new section, because its own list and `home/professor-mari.md` link there.

These are translation choices, not a new native-reader review.

## Source mode after an update of the app (2026-12-26, #11632)

- *The changes come along* is **一起带到新版本**, *a change fits* is **适用于新版本**, and *the old copy* is **旧副本**.
- `installation/desktop-app.md` has `<a id="if-a-build-fails"></a>` above "构建失败时", because the new section "If a change does not fit the new version" links there.

These are translation choices, not a new native-reader review.

## What a tracker agent may return (2026-12-26, #11694)

- `agents/custom-agents.md`: a *tracker agent* is **追踪器智能体**, *the short form* of a reply is **简写形式**, *a whole list* is **完整列表**, and a JSON *key* is **键**.
- **Tracker data**(追踪器数据), **All**(全部) and **Custom fields**(自定义字段) under **Context Sources** take their glosses from the UI pack.
- `agents/custom-agents.md` has `<a id="what-a-tracker-agent-may-return"></a>` above the new section, because its own list and `roleplay/hud-and-trackers.md` link there.

These are translation choices, not a new native-reader review.

## Read what an agent thought (2026-12-26, #11685)

- `agents/agents-overview.md`: **Agent thoughts**(智能体的思考) is the heading in the app's **Injections** tab. The UI pack has no value for it yet. An agent's *thoughts* are **思考内容**, and one *call* of an agent to its model is **调用**.
- `UPGRADING.md`, `INSTALLATION.md` and the Windows and macOS / Linux guides: *running Marinara headless* is **以无头方式（没有窗口）**. A *headless server* in `REMOTE_ACCESS.md` stays **无头服务器**.

These are translation choices, not a new native-reader review.

## Changing a speaker, whispers read aloud and long tracker texts (2026-12-28)

- `chats/messages.md` and `chats/group-chats.md`: **Change speaker**(更改发言者) has no value in the UI pack yet. A *speaker* in a group chat is **发言者**.
- `media/tts-setup.md`: **Voice script & takes**(朗读台词与录音) has no value in the UI pack yet. A *whisper* that is read aloud is **悄悄话**, as in `roleplay/commands.md`.
- `roleplay/hud-and-trackers.md`: **Expand editor**(展开编辑器), as in `prompts/macros.md`.
- `chats/sending-and-streaming.md`: **Rate limited. Retrying in 12s (3/6)…** and **Pacing requests. Continuing in 4s…** are glossed like **Finishing in background...** in the same guide.
- `<a id="change-who-said-a-message"></a>` and `<a id="whispers-to-your-persona"></a>` stand above the new sections, because other guides link there.

These are translation choices, not a new native-reader review.

## Options and ranges of a persona's status bars (2026-12-28, #11937)

- `characters/colors-and-stats.md`: a *range* of a status bar is **区间**, its *effect* **影响** and its *label* **标签**. **More options** (更多选项), **Bad end** (差的一端) and **Tracking note** (追踪备注) have no value in the UI pack yet.
- `<a id="say-what-a-status-bar-means"></a>` stands above the new section, because its own guide, `roleplay/hud-and-trackers.md` and the JSON section link there.

These are translation choices, not a new native-reader review.

## The mask command (2026-12-28, #11981)

- `roleplay/commands.md`: a *mask* is **面具**, the *phrase* it shows is **说法**, and the *truth* behind it is **真相**. **Masks**, **Masked phrases**, **Hidden**, **Spoiler**, **Truth** and **Who else knows the truth** have no value in the UI pack yet.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0 (2026-12-29)

Terms chosen for the interface texts that had no translation yet:

- Source mode = 源代码模式; copy of the source = 源代码副本; built-in version = 内置版本; npm registry = npm 仓库
- Server & Updates = 服务器与更新; Backup & Restore = 备份与恢复; Data (settings tab) = 数据; App Version = 应用版本; Revision history = 版本历史; Debug & Support = 调试与支持
- Engine in This App = 此应用中的 Engine; Connect to another device = 连接到其他设备; Background Requests = 后台请求; Background model list refresh = 后台刷新模型列表; Marinara notices = Marinara 通知
- Player Setup = 玩家设置; editor tabs: Basics = 基础信息, Card details = 角色卡详情, Model override = 模型覆盖, Opening questions = 开场问题
- mask = 面具; masked phrase = 戴面具的说法; truth = 真相; Spoiler = 剧透
- text (story phone) = 短信; Text a character = 给角色发短信; Story phone = 故事手机; All texts = 全部短信; Open phone = 打开手机; private = 私聊; Out of character = 戏外
- influence = 影响; Pending Influences = 待生效的影响
- Shared time = 共处时间; Link characters = 关联角色; Together / Leads / Follows = 共同 / 主导 / 跟随; Redraft = 重新起草; Out of date = 已过时
- Voice script & takes = 语音脚本与音频版本; take = 音频版本; New take = 生成新版本; line = 台词; emotion cue = 情绪提示
- Private notes (summaries) = 私密笔记; Re-summarize = 重新摘要; Keep as is = 保持原样; Messages changed = 消息已更改; Timeframe = 时间段; Read behind (summaries) = 延后读取
- Older Summaries = 较早的摘要; Recent History = 近期历史; Current Wardrobe = 当前衣橱; Scene Summary = 场景摘要
- Backfill Trackers = 补填追踪器; Change speaker = 更改发言者; Agent thoughts = 智能体的思考; pass (tracker) = 分项
- Status bar ranges = 区间; effect = 影响; Tracking note = 追踪备注; Bad end = 差的一端 (High is bad 高为差, Low is bad 低为差)
- Avatar while worn = 穿着时用作头像; Reference for image generation = 用作图像生成参考; Negative tags = 负面标签; Image appearance = 图片外貌
- GM voice = GM 语音; global narrator = 全局旁白; look (Slurp) = 造型; Marinara Native = Marinara 原生; Compatible JSON = 兼容 JSON
- Float / Dock = 浮动 / 停靠; Top level = 顶层; New subfolder = 新建子文件夹; package = 软件包
- Mari presets: Classic Mari = 经典 Mari, Office Mari = 办公室 Mari, Party Mari = 派对 Mari, Safari = 探险家 Mari, Raccoon = 野生浣熊 Mari, Golden = 黄金大佬 Mari, Hungover = 派对之后的 Mari
- App icons: Beetroot = 甜菜根, Carbonara = 培根蛋酱, Midnight = 午夜, Pesto = 青酱, Squid Ink = 墨鱼汁
- Multiplayer: host = 主持人, room = 房间, guest = 访客, round = 回合, pass = 跳过, invite code = 邀请码, fingerprint = 指纹, bag = 背包, gear = 装备, Shared scene = 共享场景
- tray = 系统托盘; notification area = 通知区域; macOS Dock = 程序坞; headless server = 无头服务器; icon pack = 图标包
- Release notes 2.5.4: chat, item and outfit names seen in the screenshots (Night Shift, The Last Departure, Moonlit compass, House uniform, Midnight masquerade) stay in English; 'the Doctor' = 博士

Places that a native reader should look at first:

- roleplay.commands.mask.phrase and roleplay.commands.mask.display.*: 戴面具的说法 for 'masked phrase' is coined; a native speaker should say whether it reads naturally
- agents.thoughts.call.lane: 分项 for a tracker 'pass' is coined
- multiplayer.guest.fightHeighten: 强化对象 is a guess at what 'Heighten against' asks for
- mari.appearancePacks.golden.label: 黄金大佬 Mari is a playful choice
- ui.personas.personastatstab.direction, directionHighBad, directionLowBad, directionNeutral: short labels (差的一端, 高为差, 低为差, 都不是) may need softer wording
- ui.chat.ttsscriptmodal.*: 'take' is 音频版本 because the audio is generated, not recorded; check that it is clear next to 版本 for app versions
- ui.chat.summarypopover.readBehind: I wrote 延后读取, while the older ui.chat.agentaddsetupfields.readBehind still says 回读消息, which means reading back; the older one should be changed
- home.professorMari.widgetPhoneDescription and ui.chat.homeprofessormarichat.welcomeIntro: the 'skill issue' joke is rendered as 还不能怪你不会用
- chat.presence.storyTime.roundsOrHeard_one/_other: I added 轮 to {{heard}} because the English gives a bare number
- desktop.channel.noSourceMode and desktop.channel.builtInDetail: still quote 设置 > 高级 > 更新, but that section is now 服务器与更新
- desktop.source.offDetail: says 源码模式 and 源码副本, other texts say 源代码模式 and 源代码副本
- ui.agents.agentcatalogview.downloadAgents, omnibar.aside.downloadAgents, onboarding.agents.body and ui.agents.agentupdateprompter.*: still say 下载智能体 where the English now says Agent Organizer
- ui.characters.onboarding.tutorialResultBefore: mentions only roleplay, so tutorialResultAfter had to add the conversation part
- ui.agents.agenteditor.connectionOverride: still 连接覆盖, while the new tab is 模型覆盖
- ui.agents.agenteditor.trackerDataMode.pick: 吸取 is the eyedropper sense; it should be something like 选择
- connections.add.makeMain and connections.add.isMain: mix 'Main 模型' with 主模型
- chat.help.targets.connectedChat.title: 已连接的聊天, elsewhere 关联聊天
- settings.gameAssets.meaningMatch.label: 资源, elsewhere 素材
- ui.characters.colorstab.dialogueHighlightColor: 对白, elsewhere 对话高亮颜色
- ui.chat.summarypopover.summaryBacklog: quotes “补写摘要”, but the button says 补生成摘要
- game.combat.ruleset.screen.host: 房主, elsewhere 主持人
- ui.presets.sectionstab.recentHistoryWarning.duplicate: still 'Recent History 区块', while the marker is now 近期历史
- navigation.back.toSettingsPanel: 返回设置面板, while the new settings.backToSettings text is 返回设置
- Mixed terms already in the interface that I could not settle: Music DJ / 音乐 DJ, Character Tracker / 角色追踪器, Persona Stats 人设属性 / 人设状态, 账号 / 账户, Scenario 情景 / 场景, Chat History 聊天记录 / 聊天历史; 任务 also stands for both Jobs and Quests

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, second round (2026-12-29)

Buttons, messages and option names that were written in the code until now, and older translations that still used an English or a former name for them. Where this list differs from an earlier section, this list counts.

Chosen terms:

- Latest Stable = 最新稳定版
- Staging/UAT = 测试版（Staging/UAT）
- Docked / Floating = 停靠 / 浮动
- Compact / Standard / Expanded = 紧凑 / 标准 / 展开
- Glued Side Panel = 贴合侧面板; Small Circles / Small Rectangles = 小圆形 / 小矩形
- Active & Hovered = 当前和悬停; Every Row = 每一行
- Classic Dialogue Box = 经典对话框; History Above Dialogue Box = 对话框上方显示历史
- Bubbles / Linear = 气泡 / 线性; Straight / Typographic (quotes) = 直引号 / 弯引号
- Prompt markers: Chat History = 聊天记录, Chat Summary = 聊天摘要, Agent Data = 智能体数据, Character Info = 角色信息, Dialogue Examples = 对话示例, ID Macro Cards = ID 宏卡片, Lorebook Marker (All/After/Before) = 世界书标记（全部/之后/之前）, Recalled Scenes = 回忆的场景, Memory Recall = 记忆召回, Recent History = 近期历史
- AND All / AND Any / NOT All / NOT Any = 与全部 / 与任一 / 非全部 / 非任一
- Trigger Cadence = 触发频率
- Backfill (summaries) = 补生成; Backfill (Lorebook Keeper) = 补处理, as the interface already had it
- Agent Organizer = Agent Organizer (stays English everywhere)
- Character Tracker = 角色追踪器; Custom Tracker = 自定义追踪器; Quest Tracker = 任务追踪器; World State = 世界状态
- Persona Stats = 人设属性; Lorebook Keeper = 世界书管理员; Music DJ stays English
- Built-in decision model = 内置决策模型; built-in model = 内置模型 (replaces 决策辅助服务 / 本地辅助服务)
- Context Injection = 上下文注入; Prompt Patch = 修补提示词; Text Rewrite = 改写文本
- Pre-Generation / Parallel / Post-Processing = 生成前 / 并行 / 后处理
- Conversation commands: Cross-Post = 跨聊天转发, 8-Ball Pool = 美式八球, Haptics = 触觉反馈, Reactions = 表情回应, Schedule Updates = 更新日程, Rock-Paper-Scissors = 石头剪刀布, Tic-Tac-Toe = 井字棋; Last Card stays English
- Check-in styles Balanced / Quiet / Rare / Social / Very frequent = 均衡 / 安静 / 很少 / 爱社交 / 非常频繁; talkativeness = 主动程度
- Genres: 赛博朋克 / 历史 / 恐怖 / 现代 / 奇幻 / 末日废土 / 科幻 / 蒸汽朋克 / 武侠
- Tones: Campy 夸张搞笑, Comedic 喜剧, Dark 黑暗, Gritty 粗粝写实, Heroic 英雄史诗, Serious 严肃, Whimsical 奇趣
- Difficulties Casual / Normal / Hard / Brutal = 休闲 / 普通 / 困难 / 残酷; Strict lore = 严格遵循设定
- Widget types: 计数器 / 仪表 / 背包格 / 列表 / 进度条 / 关系条 / 属性区块 / 计时器
- Reputations Allied / Devoted / Enemy / Friendly / Hostile / Neutral / Unfriendly = 盟友 / 忠诚 / 敌人 / 友好 / 敌对 / 中立 / 不友好
- Tactical classes Archer / Fighter / Healer / Knight / Mage / Rogue = 弓箭手 / 战士 / 治疗者 / 骑士 / 法师 / 盗贼; Boss Mechanics = 首领机制
- Library (game journal tab) = 藏书; Spellbook = 法术书
- Tracker card colors: Surface = 卡面, Display = 显示, Accent = 强调色, Glow = 光晕, Material = 材质; stages Ambient / Haze / Plain / Spotlight = 环境光 / 薄雾 / 素净 / 聚光; presets Crisp / Soft / Vivid = 清晰 / 柔和 / 鲜明
- Sprite tools Clean / Erase / Brush / Wand / Blur = 清理 / 擦除 / 画笔 / 魔棒 / 模糊
- Listbox / Radios = 列表框 / 单选按钮; HTML artifact = HTML 制品; tracker art = 追踪器图片; Heads / Tails = 正面 / 反面
- Experience (file) = 体验包
- Persona = 人设 everywhere (older texts said 用户角色); Game Assets = 游戏素材 everywhere (older texts said 游戏资源); Impersonate = 代写 everywhere (older texts said 代演)

Places that a native reader should look at first:

- ui.ui.trackercardcolorcontrols.surface, stageHaze, stagePlain, stageAmbient: 卡面, 薄雾, 素净, 环境光 are coined for this window; check that they read well together as short option labels
- ui.ui.trackercardcolorcontrols.surfaceTitle: 'shelves' (the strips on a tracker card) is 栏位, a guess from the code
- ui.lorebooks.lorebookentryrow.logicAndAll / logicAndAny / logicNotAll / logicNotAny: 与全部 / 与任一 / 非全部 / 非任一 are literal logic labels; SillyTavern users may know other wording
- ui.game.gamesetupwizard.tones.gritty / campy / whimsical: 粗粝写实 / 夸张搞笑 / 奇趣 are longer or freer than the English
- ui.botBrowser.sort.fresh: 新鲜 for a sort order from a card site; its exact meaning is not visible in the text
- game.narration.badge.direction: 演出 for the badge of a stage-direction command
- ui.chat.characterscheduleeditormodal.checkInStyle.socialChip and quietChip: 主动程度：爱社交 / 安静 mixes a noun with an adjective; a native speaker may prefer another form
- ui.chat.conversationcommands.lastCard and settings.controls.musicPlayer.requiresMusicAgent: Last Card and Procedural Music stay English because the interface shows those names in English
- generation.parameterError.thoughtSignature: kept 'thought signature' in brackets after 思考签名, so users can search for it
- ui.chat.chatsettingsdrawer.widgetsImported_one/_other: widgets are 组件 there (as in that panel), but 小组件 in the rest of the app
- ui.agents.agentaddsetupfields.readBehind (ui.chat.agentaddsetupfields.readBehind): changed to 延后读取, as the glossary asked
- Older texts: about 30 older texts change 用户角色 to 人设 and about 25 change 游戏资源 to 游戏素材, so that they match the panel and section titles
- ui.agents.secretplotpanel.*: arc is 故事线 there, while the game session texts say 剧情线; I followed each window's own older wording
- Professor Mari and Mari 教授 are still mixed in older texts; not touched
- ui.panels.advancedsettings.youReOnTheLatest: the sentence is put together from pieces and now reads 你使用的是最新版本 最新稳定版 目标（…; it needs a new structure in the code
- ui.ui.generationparameterseditor.sendParameter: 发送 {{label}} 参数 has spaces around the label because some labels are Latin (Top P) and some Chinese; screen readers only

These are translation choices, not a native-reader review.

## ElevenLabs voice IDs (2026-12-29, #12042)

- `media/tts-setup.md`: a *voice ID* is **语音 ID** and ElevenLabs' *Default voices* are **默认声音**, with the English name once in brackets. **Add voice ID**(添加语音 ID) follows the app's own label.
- **My Voices**(我的声音) and **Copy voice ID**(复制语音 ID) are labels on the ElevenLabs website. The link text **What are Default voices?** is the title of an English page and stays English.
- `<a id="one-voice-for-all"></a>` stands above its section, because the troubleshooting list links there.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0, third round (2026-12-29)

The FAQ on Home, renamed buttons and the ElevenLabs voice IDs. Chosen terms:

- voice ID (ElevenLabs) = 语音 ID
- FAQ category Setup = 安装
- FAQ badge Top issue = 热门问题
- Agents tab / panel in FAQ paths = 智能体
- Calls (agent) = Calls (kept in English, as the agent package shows it); Calls command = 通话
- Voice settings = 语音（语音合成）设置 (the job label 语音（语音合成） plus 设置)
- Decision settings = 决策设置
- Game Mode (in the two mention texts) = 游戏模式
- Tools tab in Presets = “函数”标签页 (the name current.json shows)
- elements fire/ice/lightning/poison/holy/shadow = 火/冰/雷/毒/圣/暗
- private window = 无痕窗口
- finish M/G/C = 表面效果（材质/光晕/对比度）
- commits behind = 落后…个提交
- built-in model (older texts corrected) = 内置模型
- Marinara's own search = Marinara 自带的搜索
- Game Master model = 游戏主持人模型
- World map source = 世界地图来源

Places that a native reader should look at first:

- ui.faq.audioCalls.voice, ui.faq.voices.*, tts.errors.timeout, ui.characters.voice.help: the job label is 语音（语音合成）, so the path 连接 → 任务 → 语音（语音合成）设置 is long. The window name is built from the job label.
- ui.faq.audioCalls.*, ui.faq.pictureModes.default, ui.faq.gameSetup.repair: Audio/Video Calls, Call Audio Pipeline, Audio input mode, the Illustrator modes and Repair Game Setup JSON stay in English because the app shows them in English in Chinese too.
- ui.faq.proseGuardian.*, ui.faq.pushStory.question, ui.faq.sprites.expression: the Chinese agent name is followed once by the English name in brackets, because Agent Organizer lists agents in English.
- ui.game.gamesurfacecomponent.elements.*: single characters, meant to stand inside a phrase such as “{{element}} 打击”; a native player may prefer 火焰/冰霜 and so on.
- ui.ui.trackercardcolorcontrols.colorsSummary: writes out the three finish names instead of the initials M/G/C, so it is longer than the English.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, older texts read again and number forms (2026-12-29)

About 1,450 older translations were compared with the present English, and about 80 messages with a number became whole sentences with real number forms. Where an older section names something differently, this one counts.

One name per thing:

- Tools (tab in Presets and its section) = 工具 (was 函数); Chat Settings > Function Calling stays 函数调用, because English still says function there
- account (in Connections) = 账号 (was 账户 or 连接); the tab was already 账号
- provider = 服务商 (was 连接, once 提供商)
- Service (field in the model editor) = 服务 (was 服务商)
- Main / Main model = 主模型 (was Main, 主连接)
- Image model = 图像模型 on all labels with that English (was 图片连接, 图像连接)
- image provider = 图片服务商 (was 图像连接, 图片连接, 图像服务商)
- Video model = 视频模型, Video generation model = 视频生成模型 (was 视频连接, 视频生成连接)
- Image reading = 读取图片 (was also 图片识别, 图片读取, 图像描述)
- Captioning = 图像描述 (was also 字幕生成, 图片描述; Noodle's own window keeps 图片描述)
- Embedding provider = 嵌入服务商 (was 嵌入连接)
- Provider test(s) = 服务商测试 (was 连接测试)
- Built-in model = 内置模型 (one text still said 内置本地模型)
- Talkativeness = 主动程度 (was 健谈程度 in two places)
- Memory Recall = 记忆召回 (one text said 记忆功能)
- ruleset sheet = 规则集人物卡 (the edit button said only 人物卡)
- Death rolls passed / failed = 成功 / 失败 (was 撑住 / 失手)
- arc in the secret plot panel = 故事线 (one text said 剧情弧)
- Decision model = 决策模型, Game Master model = 游戏主持人模型, Model override = 模型覆盖, Agent Organizer in Latin letters: checked, already the same in the texts I read

Messages with a number, and the last new texts:

- Measure words: 个 as the default, 张 for sprites, images and backgrounds, 本 for lorebooks, 件 for inventory items, 条 for notes and summaries, 项 for changes, 台 for devices, 次 for calls and sessions
- backgrounds = 张 (the old toast said 个, the background folders already say 张)
- prompt sections = 分区, as in the rest of that window (the old piece said 部分)
- game assets = 素材 (the old upload error said 资源)
- disabled draft = 停用的草稿
- entries in the summaries editor = {{count}} 条摘要
- agent jobs = 最多同时运行 {{count}} 个智能体任务, so that it also reads right for 1
- ~N tokens = 约 N 个 token
- Follow Main = “跟随主模型”, Shuffle = “随机”, pool = 随机池
- Tools = 工具 (the present name of the tab)
- field = 字段

Places that a native reader should look at first:

- roleplay.commands.sound.defaultConnection, roleplay.commands.sound.requirements: English still says connection, while the setting they point to is now called an account. I followed the English, so 连接 and 账号 differ here.
- chat.advancedMemory.*: Advanced Memory Recall is 高级记忆回忆, but Memory Recall is 记忆召回. I kept both; a native speaker may want one word.
- ui.game.gamecharactersheet.editSheet, ui.game.gamecharactersheet.editSheet_8c3fdc2: the button now says 编辑角色卡 as in English (Edit card), but other texts in that window may still say 面板 (sheet).
- ui.chat.chatsettingsdrawer.youtubeModeUsesTheMusicDjAgentSYoutube, ui.chat.musicdjsetupfields.youtubeModeUsesTheMusicDjAgentSSaved: "YouTube provider" became YouTube 服务商; it probably means the saved YouTube key.
- game.ruleset.rules.poolTargetRange: I read min to max as the range in which the needed number can be set for each check, not as the die results that succeed. The English allows both.
- ui.chat.chatsettingsdrawer.memoryNagSetupMessage: I kept the button name Create Memories in Latin letters because it belongs to the package and has no label in these files; I did not check the package.
- avatars.generation.imageConnection and others: 图像模型 and 图片模型 both occur in older texts (connections.needsModel.image, ui.faq.sprites.model). I made only the labels one and left the sentences alone.
- connections.switcher.shuffleSkippedAccountOff, chat.settings.connectionModel.shuffleDetail: Shuffle is translated as 随机 in some places and may still be in Latin letters in others.
- ui.ui.spritegenerationmodal.providerType: I corrected this sentence fragment, but found no use of its key in the client code, so I could not check it in context.
- All *_one keys: Chinese has only the category 'other', so the app always shows the _other form, also for 1. The _one texts are written, but should never be seen.
- ui.chatSettings.connectionsection.whichAiProviderAndModelToUseForThis: the button is 随机, but three other texts call it Shuffle in English (加入 Shuffle, 移出 Shuffle, 加权 Shuffle). I followed the button.
- ui.connections.connectioneditor.parallelAgentJobs_other: 最多同时运行 (at most, at the same time) says a little more than 'N agent jobs', because it also has to stand for 'One agent job at a time'.
- ui.panels.extensionsettings.extensionsSavedAsDrafts: '个个人扩展' puts two 个 in a row. It is correct and already used in the import window, but it looks odd. One older neighbour still says 禁用草稿 instead of 停用的草稿.
- ui.game.gamesessionhistory.pastSessionCount: 次 for sessions (21 次过往会话); 个 would also be possible.
- ui.chat.unifiedlinediff.unchangedLines: {{count}} 行未更改 stands after @@ in the diff; check it there.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, numbers and forgotten English words (2026-12-29)

About 200 messages with a number got a form for each number, and words that were still English in the middle of a translation were translated. Where an older section names something differently, this one counts.

Names that were settled:

- Archetypes: Blade 剑士, Channeler 元素使, Guard 守卫, Herald 传令官, Hexer 咒术师, Marksman 神射手 (as in game.combat.ai.role.marksman), Mender 治疗师, Scout 斥候
- Stats, same word for the long and the short form: 力量, 魔力, 技巧, 速度, 防御, 抗性, 幸运; Stamina 耐力 (ST stays); Pure 专修; Boss 首领
- Temperaments: 傲慢, 谨慎, 善于配合, 怯懦, 残忍, 自律, 正直, 有条理, 投机, 耐心, 保护欲强, 鲁莽, 乐于支援 (arrogant, cautious, coordinated, cowardly, cruel, disciplined, honourable, methodical, opportunistic, patient, protective, reckless, supportive)
- Shuffle 随机, Shuffle pool 随机池: a deviation from your rule, see the first doubt
- Decision model 决策模型; account 账号; provider 服务商; Overworld (game style) 大地图; Omnibar 搜索栏; Professor Mari in two labels Mari 教授, as in most Chinese texts; mode names in connections.add.mode.* 对话, 游戏, 角色扮演
- Measure words: 个 as the default, 条 for messages, notes and summaries, 张 for images, cards and backgrounds, 本 for lorebooks, 颗 for dice, 名 for persons and opponents
- Shuffle = 随机 and Shuffle pool = 随机池 in every text; four texts still had the English word

Places that a native reader should look at first:

- game.combat.marinara.sheet2.temperament.*: 善于配合, 保护欲强 and 乐于支援 are longer than the English; 正直 for Honourable and 投机 for Opportunistic are free choices
- game.combat.marinara.card.statName.magic: 魔力 is close to 法力, the word for MP in game.combat.director.mpCost
- game.combat.marinara.sheet.pure, sheet2.pureTree: 专修 for Pure is my choice, taken from 修习 in the texts around it
- game.combat.marinara.sheet.baseOf, sheet.trees, sheet.treeTrait, sheet2.treeName, card.autoGuess: these older texts have spaces around {{tree}}, which look a little wide now that the tree names are Chinese; not changed
- game.combat.marinara.archetype.*: the class names in the engine data stay English and stand beside the Chinese tree names
- connections.builtin.fitBody, connections.switcher.appliesToMari, omnibar.float.* and others still say Professor Mari, while most texts say Mari 教授
- game.ruleset.rules.situational: 将骰池调整 {{min}} 到 {{max}} 颗骰子 should be checked with a negative {{min}}

These are translation choices, not a native-reader review.

## The omnibar by name (2026-12-30)

- The app's search has a name of its own now: **万能搜索栏**, in the interface texts and the guides (`onboarding.omnibar.*`, `home.browser.omnibar*`, `home/tutorial.md`, `home/welcome.md`). A transliteration would say nothing to a Chinese reader, and the 多功能框 of Chrome is hardly known. The first mention explains it: 也就是 Marinara 的搜索栏, or 搜索功能 on phones and tablets, where there is no bar to click. The welcome guide adds the Latin word once: 万能搜索栏（omnibar）. The region of the UI Editor (`settings.appearance.uiStyles.regions.omnibar`) uses it too, instead of 搜索栏, and `development/localization.md` keeps omnibar in Latin letters.
- The new card title in `home/tutorial.md` is glossed, unlike its neighbours, so that the name in the app can be found from the guide: **The omnibar finds everything**(万能搜索栏，什么都能找到).
- *Pull down from the top bar* = 从顶部栏向下拉 in the interface and 从顶栏往下拉 in the guides, as before; *an empty spot on the bar* = 顶部栏的空白处, as in `home/professor-mari.md`.
