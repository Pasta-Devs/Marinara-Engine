# 规则集设计指南

<a id="ruleset-creators-guide"></a>

在打开参考文档之前，用这一页规划适合自己桌面系统的 Game mode(游戏模式) 规则集。这里说明规则集的各部分如何配合、哪些选择最重要，以及我们转换 16 种差异很大的系统时积累的经验。要开始编写、试用和分享规则集文件，以及按阅读顺序查看参考文档，见[编写 Game mode 规则集](writing-rulesets.md)。下面每一节都链接了它所概述的文档。

Engine 会为每次检定掷骰、应用每次人物卡变更，还能按你的规则运行整场战斗。设计时，填入 Engine 已经支持的机制即可。如果你的系统需要 Engine 尚未支持的功能，可以在 Engine 仓库[提交 issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md)，说明规则需要什么。

键后用括号标出的数字，如 (1.135)，表示引入该键的 Capability API 次版本。使用该键的包需要声明这个次版本或更新版本。没有标出数字时，可以在链接指向的参考页面找到它（见[版本管理、测试与发布](#versioning-testing-and-publishing)）。

有两个概念容易混淆：

- **Turn-based**、**Tactical**、**Choose Your Action** 和 **Narrated** 是_战斗类型_（在规则集文件中用 `combat.styles` 表示，其中 Turn-based 的 ID 是 `classic`）。战斗类型决定怎么玩一场战斗：从菜单选择、在棋盘上行动、做几次重大选择，或在故事中展开。Choose Your Action 需要包含 `cya` 块的规则集，或 Marinara 自己的 MRPG 职业。[为规则集选择战斗类型](#choose-the-combat-types-for-your-ruleset)介绍了全部四种类型。
- **Marinara 自身的规则**是没有规则集时游戏采用的规则。规则集会替换这些规则。

## 规则集的组成

规则集是一个 JSON 文件，导入时会整体验证。较大的规则集会把目录和翻译拆分到资源包文件中。[编写 Game mode 规则集](writing-rulesets.md)提供了入门所需的内容：

- 可供复制的[示例文件](writing-rulesets.md#start-a-ruleset)，以及让编辑器提供自动补全和拼写检查的 `$schema` 行
- [文件的组成部分](writing-rulesets.md#parts-of-the-file)：所有顶层键、大小限制和 ID 规则
- [资源包文件](writing-rulesets.md#as-a-package-file)，以及各种共享规则集的存放位置

从一开始就有两条规则影响设计。发布后保持 ID 稳定，因为已保存的角色、借用你目录的其他规则集，以及 Experience 覆盖层都会引用它们。此外，任何发送给模型的内容（名称、标签、GM 文本）都只能有一行，不能包含方括号，也不能包含 `{{` 或 `}}`。

<a id="checks-dice-and-the-sheet"></a>

## 检定、骰子与人物卡

首先要做、也最重要的选择是 `resolution.kind`，因为其他所有内容都会按它来解读。GM 只指定技能和难度。Engine 负责掷骰、根据人物卡计算，并把结果告诉模型，所以绝不要在 GM 文本中要求模型做计算。

| 类型 | 掷骰方式 | 适合的系统 |
| --- | --- | --- |
| `dice-sum` | 掷骰，加上人物卡数值，达到或超过难度。支持自定义骰面、开放式连续掷骰和爆骰。 | d20 游戏、2d6 加属性、Fate(用 −1/0/+1 骰面表示 4dF)、Rolemaster |
| `dice-pool` | 按人物卡上的数量掷骰，数出达到目标的骰子。每次检定的目标都可从人物卡读取，可以要求高于或低于目标。 | World of Darkness、Exalted、类似 Shadowrun 的系统、Lasers & Feelings |
| `dice-highest` | 掷一个骰池，取最高的一颗，或把最高的几颗相加。支持零骰规则和第二组“黑暗”骰。 | Blades in the Dark 和其他 Forged in the Dark 游戏、Trophy Dark |
| `roll-against` | 掷出不超过（或不低于）人物卡数值的结果。 | Call of Cthulhu、GURPS、BRP、老派的 X-in-6 |
| `symbol-pool` | 组建并升级叙事骰，抵消对立符号。 | Genesys 及类似系统 |

再添加系统需要的内容。这些都在[规则集检定](ruleset-checks.md)中：

- **结果档**（`resolution.outcomes`，1.135）：按差值、总值，或（在结果不超过目标的 `roll-against` 检定中）目标值的比例，划分为两到八个带标签的结果，例如成功程度、“付出代价的成功”，或困难成功和极难成功。每档都可带一行说明，告诉 GM 这个结果在实际游玩中意味着什么。在我们转换过的系统中，这是需求最广泛的功能。
- **按自己的方式掷骰的检定**（`resolution.overrides`，1.140）：让少数技能使用不同的骰子，例如在 d20 游戏中让盗贼技能使用 d100、Open Doors 使用 d6。
- **消耗资源来改变掷骰**（`resolution.spend`）以及免费重掷（`resolution.reroll`）：消耗意志力换取成功、幸运、英雄点。`perCheck` 限制一次掷骰能换取多少收益，避免资源池满时能直接买到必然成功。
- **改变掷骰的护符**：在角色选取的目录条目上添加 `mechanics.check`，按该条目自身的费用支付。

**检定尚不能做什么。**对抗骰池（比较双方掷骰结果），以及 OpenD6 那样带狂野骰的求和骰池。如何请求新增结算类型，见[规则集能做什么、不能做什么](writing-rulesets.md#what-a-ruleset-can-and-cannot-do)。

**人物卡**（[规则集人物卡](ruleset-sheets.md)）包含属性、技能、字段、列表和派生值，以及 Engine 在游玩中会改变的实时状态：

- **资源池**，例如生命值、意志力、元气点或法术位，通过人物卡命令和休息消耗与恢复。
- **轨道**，例如压力、毁灭值或 XP，填满时会触发效果。
- **伤势轨道**，用于以具名等级或编号格子而非单一数值表示的生命状态，并对掷骰施加惩罚。
- **实时状态**，例如形态、架势或灵光，维持期间可以改变掷骰。
- **队伍人物卡与时钟**：团队、船只或共享故事点，以及进度时钟（默认为 4、6 或 8 格，可设为 2 到 12 格中的任意数量）。

GM 通过 Engine 自动教给它的人物卡命令来修改人物卡，使用的就是你自己的 ID，所以无需在 `gm.sheetGuidance` 中解释这些命令。永久成长（XP、新增点数、升级）使用目录人物卡命令；见[规则集目录](ruleset-catalogs.md)。

**创建角色。**[角色构建器](ruleset-character-builder.md)会引导玩家完成你定义的步骤：出身和职业、分值（掷骰、购买或分配）、熟练、法术、装备和初始货币，并检查是否合法，支持共同创建队伍。目录可用 `from`(1.220) 借用另一个已安装规则集的目录，因此 5e 变体可以复用 SRD 的生物和法术，无需复制。

**GM 文本。**`gm.checkGuidance` 和 `gm.sheetGuidance`（各 1,500 个字符）每回合都会发送，所以要写得精简。`gm.worldGuidance` 只在创建世界时读取一次（“没有火药”“魔法很罕见”）。`gmReference` 在稳定的系统提示词中存放最多 16,000 个字符的详细规则。`gm.sheetSummary` 决定模型能看到每个角色的哪些内容，其中所有内容每回合都会消耗 Token。全部用自己的话来写，绝不要复制规则书原文。

<a id="combat"></a>

## 战斗

先做两个决定：规则集提供哪些战斗类型，以及规则要多深入地参与战斗。

<a id="choose-the-combat-types-for-your-ruleset"></a>
### 为规则集选择战斗类型

使用规则集的游戏会采用四种战斗类型之一。玩家在创建游戏时选择类型，而你决定提供哪些选项。编写 `combat.styles` 前先读这一节，也可以把它交给帮你编写规则集的智能体。

| 战斗类型 | 玩家做什么 | 谁执行你的规则 | 需要的块 | ID |
| --- | --- | --- | --- | --- |
| **Turn-based** | 按行动顺序从菜单中选择行动，没有棋盘 | Engine，根据你的 `combat` 块 | `combat` | `classic` |
| **Tactical** | 在方格或六边形棋盘上移动参战者，并选择行动 | Engine，根据你的 `combat` 块 | 带 `distance` 的 `combat`，以及人物卡或生物上的移动能力 | `tactical` |
| **Choose Your Action** | 选择一个会带来实质后果的行动，目标可以应对 | Engine，根据你的 `cya` 块 | `cya` | `cya` |
| **Narrated** | 在普通聊天中写出角色的行动 | Game Master，借助人物卡、你的检定和 Engine 的骰子 | 无 | `narrated` |

**Turn-based** 用你的数值结算每次攻击、豁免、消耗和状态，但不追踪任何人的站位。

- **适合选择的情况：** 战斗分回合或轮次，攻击和防御需要掷骰，角色消耗资源来做更多事，距离只是“近”或“远”之类的粗略概念。它也适合所有人先声明行动再执行的规则，以及用命名距离段而非实际测量距离的规则。
- **不适合的情况：** 重要能力依赖精确位置。没有棋盘时，范围、触及、夹击和移动都不起作用。

**Tactical** 在同一套规则上加入棋盘。Engine 会测量移动、距离、掩护、范围，以及谁与谁相邻。

- **适合选择的情况：** 规则用英尺、米、方格或六边形格测量距离，且许多能力涉及推移、包围、阻挡、寻找掩体或范围攻击。
- **不适合的情况：** 规则从未说明角色能移动多远，或战斗本应在几次掷骰内结束。棋盘会拖长短战斗，而不涉及位置的能力也无法让玩家在棋盘上做出有意义的选择。

**Choose Your Action** 把战斗视为一连串简短的重要决定。玩家选择行动和目标，看到成功几率与代价，目标则可以闪避、反击或寻找掩体。一次掷骰可以决定很多事，也可能让获胜者付出代价。

- **适合选择的情况：** 一次掷骰就能决定整个交锋；受伤主要表现为标记、后果或状态，而不是很长的生命条；玩家可以认输、冒险一搏或付出代价改变结果；敌人是要克服的危险，甚至可能没有生命值。它适合恐怖、调查和戏剧性故事。
- **不适合的情况：** 战斗围绕大量攻击、法术和每回合资源展开。Turn-based 更能呈现这些内容。

**Narrated** 没有战斗界面。玩家写出行动，Game Master 在故事中讲述战斗。如果规则集包含 `combat` 块和生物图鉴，Engine 仍会根据队伍的人物卡为攻击掷骰、选择每个敌人的行动、把伤势和消耗写入人物卡，并记录敌人的生命值。

- **适合选择的情况：** 战斗少见、短促，或只是场景的一部分，角色每轮只做一两件明确的事。它也适合没有自有战斗规则的规则集。还可以把它与其他类型一起提供，因为有些玩家只想体验故事，不想使用战斗界面。
- **不适合的情况：** 一回合由多个小行动组成，角色经常在自己的回合之外作出反应，一次掷骰经常只是为别人的下一次掷骰换取一点加值或减值，或者距离决定哪些行动可行。Game Master 每次回复讲述一个场景，因此细小步骤、反应和短暂加值容易被忽略，也没有棋盘可供测量距离。

**快速判断。** 按顺序回答这些问题。第一个回答“是”的问题决定主要战斗类型：

1. 没有地图时，大多数能力是否就失去了意义？使用 Tactical。
2. 一个回合是否有多种可消耗的额度，比如行动、点数或法术？使用 Turn-based；如果规则还要测量距离，再加上 Tactical。
3. 一次掷骰是否就决定了整个交锋，并带来代价或后果？使用 Choose Your Action。
4. 规则集是否没有战斗规则？使用 Narrated。

接着加入所有能如实执行规则的其他类型。只有在其他类型会破坏或掩盖规则时，才把规则集限制为一种类型，因为每排除一种，玩家就少一种使用规则集的方式。

**写下限制。** 把 ID 作为 `styles` 加入已有的 `combat` 块。这个块仍需要其他键，比如 `kind`、`health` 和 `defense`。例如，不使用棋盘的战斗规则集可以加入：

```json
"styles": ["classic", "narrated"]
```

- 不写 `styles` 时，包含 `combat` 块的规则集提供 Turn-based、Tactical 和 Narrated；如果还包含 `cya` 块，也提供 Choose Your Action。如果 `combat` 没有 `distance`，Tactical 游戏就没有棋盘。
- 包含 `cya` 块而没有 `combat` 块的规则集提供 Choose Your Action 和 Narrated，无需列出列表。
- 同时包含两个块的规则集始终提供 Choose Your Action，即使 `styles` 没有列出它。要去掉该选项，就移除 `cya` 块。

[游戏可以使用哪些样式](ruleset-combat.md#positions-a-fight-on-a-board)说明了具体规则，比如已保存的游戏采用了未列出的类型时会怎样。`cya` 块的键列在 [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights) 下。要验证选择是否合适，用列出的每种类型玩同一场战斗。如果玩家经常没有有用的选项可选，或 Game Master 不得不纠正结果，就去掉该类型。

<a id="choose-how-deep-your-rules-go"></a>
### 选择规则参与的深度

规则集可以在四个深度上参与战斗。可以先浅后深，逐步完善。选择哪种深度，取决于战斗规则在多大程度上体现了系统的特色。

| 深度 | 编写什么 | 战斗中会发生什么 | 适合的系统 |
| --- | --- | --- | --- |
| 不参与 | 不写 `battle`、`combat` 或 `cya` 块。 | Marinara 自身的 Turn-based 或 Tactical 战斗自行构建参战者。人物卡不变。 | 战斗依靠叙事的系统 |
| 借出人物卡 | 一个 `battle` 块：生命池、可选的能量池、法术位，最多 8 个技能列表。 | 使用 Marinara 的计算和骰子，但初始生命条比例与人物卡相同，结果会写回人物卡。 | 希望战斗后果能保留下来的轻量系统 |
| 使用自己的规则 | 一个 `combat` 块。 | 每次攻击、豁免和对抗都用你的骰子结算。对手来自生物图鉴或威胁尺度，每笔消耗都会即时写入人物卡。 | 规则细致的战术系统（5e、Pathfinder、Storyteller、Genesys） |
| 少量关键掷骰 | 一个 `cya` 块。 | 每次一个行动，由目标应对，再由你的骰子决定结果。伤害可以是生命值、格子、后果或克服危险的步骤。 | 恐怖、调查和戏剧性故事 |

**`combat` 块**为 Engine 内置的三种类型之一提供参数：`attack-vs-defense`（掷骰对抗防御数值）、`dice-pool`（使用你的骰池，统计成功数）或 `symbol-pool`（带资源消费的叙事骰，1.382）。基本内容是 `health`（递减的资源池、标记伤势的轨道，或不断填满的普通轨道，1.383）、`defense`、`initiative`、`attackRoll`（仅适用于 `attack-vs-defense`；另外两种不接受它）、行动 `economy`，以及用作 `attacks` 和 `abilities` 的列表。一个小型块可以只有约 25 行；[规则集战斗](ruleset-combat.md#combat-a-fight-your-own-rules-resolve)中精简后的 Ember Roads 块就是很好的模板。

在基本内容之外，再添加系统需要的部分：

- **状态**，效果从固定列表中选择，例如改变防御、攻击掷骰、豁免、对抗、速度、最大生命值，以及造成和受到的伤害。
- **豁免**、专注、濒死规则，以及在**窗口**中触发的反应（条目可以等待 `used`、`aimed`、`attacked`、`hit`、`harmed`、`caught`、`falls` 或 `turn-start`）。
- **对抗**，用于擒抱、推撞和挣脱。
- **生物**：战斗会读取的生物图鉴目录，包含属性块、行动、感官和施法。**威胁尺度**让 GM 为单场战斗临时创造对手，`combat.threat.budget`(1.803) 则按每种难度的经验预算构建遭遇。
- 目录条目上的**条目机制**：范围形状、持续区域、墙、召唤物、治愈和感官。见[规则集条目机制](ruleset-mechanics.md)。

**Turn-based 或 Tactical。**只有 `combat` 声明了 `distance`（`label`、`perCell`），且人物卡或生物提供了移动能力，按你自己的规则运行的战斗才会有棋盘。缺少这些内容时，即使选择 Tactical，游戏仍会按你的规则战斗，只是没有棋盘，需在想象中进行。如果规则依赖站位（范围、触及、夹击），就设置 `"styles": ["tactical"]`(1.379)，让使用该规则集的每场游戏都有棋盘。

**生物美术资源**与规则分开：[生物包](writing-creature-packs.md)（`.creatures.json`，用 Pixelforge 制作最方便）通过匹配生物 ID，在 Tactical 棋盘上绘制生物图鉴中的生物。没有美术资源的生物仍以标记表示。

**已知限制**列在[尚未支持](ruleset-combat.md#not-yet)中。转换时最常遇到的是对抗防御掷骰（Dodge 和 Fight Back、Parry 和 Block）、命中部位、阵营先攻，以及对反应作出反应。这些由 GM 在 Engine 的战斗之外通过叙事处理。

## 战斗 AI：心智、性格与由谁操控对手

Engine 操控所有无人控制的对手和 AI 同伴，每回合无需调用模型。它不依赖特定规则集：除了 5e，我们也在 Storyteller、Exalted、老派系统、Call of Cthulhu、GURPS 和 Genesys 的转换版本上做过测试。即使没有下列任何键，它也能工作；这些键让生物的战斗方式更符合自身特点。所有键都在[规则集条目机制](ruleset-mechanics.md)中，设计说明见 [Game mode 战斗 AI](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-combat-ai.md)。

| 键 | 控制什么 | API |
| --- | --- | --- |
| 生物上的 `mind`，或按某项属性划分档位的 `combat.minds` | 战斗时的智能程度：`mindless`、`instinct`、`cunning`、`tactical`、`genius`。野兽默认使用本能，构装体和软泥怪默认无心智。 | 1.761 |
| `behavior.temperament` | 战斗方式：reckless、cautious、opportunistic、protective、supportive、disciplined、cowardly、patient、methodical、coordinated。 | 1.763 |
| 仅由故事指定的性格 | `fanatical`（从不溃逃）、`arrogant`（保留实力，拥有传奇能力且处于劣势时飞上天空）、`territorial`、`cruel`、`honourable`（向队伍提供 Surrender(投降)）、`hungry`（拖走猎物）。从不随机分配。 | 1.778 到 1.784 |
| `behavior.role` | bruiser、bulwark、skirmisher、marksman、spellcaster、supporter、controller、`solo`(1.776)。未指定时按其能力分配。 | 1.763 |
| `behavior.targets`, `opens`, `pack`, `ambush` | 目标优先级、开场动作、群体战术和隐藏待伏。 | 1.763 |
| `behavior.shifts` | 在重伤、盟友倒下、首领倒下或走投无路时转变的性格。 | 1.779 |
| `combat.morale` | 敌人何时、如何进行士气检定（2d6 掷出低于某个分值的结果，或进行豁免），以及谁会投降。 | 1.762, 1.775 |
| `gm.opposition: "game-master"` | GM 从 Engine 的合法选项中选择，操控每个对手，Engine 作为后备。 | 1.774 |

`behavior` 可以放在整个 `combat` 块、生物类型或单个属性块上，后者依次覆盖前者。SRD 中的例子：狼 `{"targets": ["wounded"], "pack": true}`、地精 `{"temperament": "cowardly", "targets": ["weakest"]}`、食尸鬼 `{"ambush": true}`。

**棋盘战斗中的 AI 需要** `combat.distance`、移动能力（`combat.economy.movement` 或生物的 `speed`）、远程攻击和武器条目上的 `range`，以及任何范围效果上的 `area`。没有射程，手枪就只能在近身距离使用。没有范围，AI 就永远不会分散站位。

**叙事系统。**默认由 Engine 操控普通敌人，GM 操控首领。对于通过叙事而非伤害来处理对抗的系统（Fate、Blades、Trophy、Lasers & Feelings），`gm.opposition: "game-master"` 让模型按每个对手的角色特点来操控它。只有在设置时开启了 **GM directs bosses**(由 GM 指挥首领) 的游戏中才会生效（默认开启），因为这代表玩家同意在战斗中调用模型。

**没有战斗块时**，Turn-based 和 Tactical 战斗中仍然有士气：每个非首领、非无心智的敌人都会按心智和性格获得一个 2 到 12 的分值，能够思考的敌人可能投降。遭遇的编写者可以标记一方的 `leader`。

**队伍性格。**游戏开始时，每个队员都会根据其 Description(描述) 获得一种性格，之后只会在会话结束回顾时因故事原因而改变。AI 同伴按此性格战斗。规则集不设置性格，但 GM 文本可以参考它。

<a id="layers-overlays-and-migrations"></a>
## 层、叠加层与迁移

有三种机制可以在不另建分支的情况下修改规则集。玩家选择的变体使用层，属于某次冒险的内容使用叠加层，改变人物卡结构时使用迁移。

**层**（`layers`，最多 12 个）是 New game(新游戏) 设置向导中的开关，在该局游戏的整个生命周期内固定不变。层只能缩小或替换规则集已有的内容，或添加文本，不能添加规则：

- 追加 GM 指引（`gm.guidance`、`gm.worldGuidance`；每层 4,000 个字符）；
- 从枚举字段中移除值、替换难度阶梯，或通过声明的过滤器隐藏目录条目；
- 移除货币（1.64）、移除市场卖家、把物品标为不出售，或替换战利品表（1.813）；
- 用 `conflicts` 声明与其他层的冲突。

层不能添加字段、值、技能、资源池、休息、卖家或战利品表，不能改变结算类型，也不能修改战斗数值。角色会保留层所移除的任何东西。SRD 的 **Low magic**(低魔) 层就是很好的范例：法术最高 5 级、魔法物品很少能找到且从不在商店出售、高魔生物不会进入随机遭遇，世界指引则要求 GM 解释魔法为何罕见。其他作者可以复制它。目前尚不支持为别人的规则集编写层。

**叠加层**(1.355) 让 Experience 的地图包在该 Experience 启用期间，为规则集添加生物、状态、人物卡状态、物品和轨道（1.367）。把冒险专用的怪物和战利品放在叠加层中，不要放进基础规则集。若叠加层复用了已有 ID，或与规则集不兼容，整个叠加层都会被忽略，这也是保持 ID 稳定的另一个原因。参考：[规则集叠加层](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/optional-agent-packages.md#capability-api-1355-ruleset-overlays)。

**迁移**（`sheet.migrations`，1.77）说明重命名字段、把单一等级拆成各职业等级，或拆分资源池时，已保存的角色如何转移数据。添加内容无需迁移；人物卡结构改变时，提高 `sheet.version`。参考：[层、翻译与迁移](ruleset-layers-and-translations.md)。

## 翻译

用英文编写规则集，其他每种语言各自以独立译文文件发布（1.811）。翻译只影响显示：规则、人物卡命令和发给 GM 的所有内容都保持英文，所以翻译绝不会破坏游戏。

译文以逐字一致的英文字符串为键：

```json
{
  "_meta": { "locale": "ru", "direction": "ltr" },
  "package": { "name": "5e (SRD 5.1)" },
  "ruleset": { "Prone": "Лежащий", "Fire Bolt": "Огненный снаряд", "Goblin": "Гоблин" }
}
```

- 语言代码与 Engine 自身一致（`ru`、`pt-BR`、`zh-Hans`）。字符串缺失或为空时显示英文，`pt-BR` 会先回退到 `pt`。
- **在共享的包文件中**，把译文放在 `locales/<language>.json`，最多 40 份，每份 8 MB。导入时只保留 Engine 当前语言的译文；要切换语言，先改语言，再重新导入。
- **在官方目录中**，每种语言都是一个独立的包，名为 `<id>-<version>.<language>.json`，列在目录条目的 `locales` 下，包含其 URL、sha256、大小，以及翻译后的商店名称和描述。Engine 只下载当前语言的包，语言改变时再替换。把 SRD 的全部 11 种语言放在单个文件里，会让下载量从 7 MB 增至 34 MB，因此各语言包分开提供。
- 修正译文不需要新的 `version`。

SRD 包以这种方式提供 11 种语言，是可以照着做的范例。参考：[翻译](ruleset-layers-and-translations.md#translations)。

## 5e (SRD 5.1) 包：完整规模的示例

Marinara-Agents 中的 [ruleset-5e-2014 包](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014)几乎使用了本页的所有功能，想看某个键的实际用法时可以参考它。值得借鉴的部分：

- **布局**：`ruleset.json` 加上 `catalogs/` 下每个目录各自的文件（生物、法术、魔法物品等），构建成一个 `.ruleset.json` 包。它的 README 和 MODELING.md 解释了每条规则如何建模。
- **授权许可**：`license` 下的 CC BY 4.0 署名、一行“无隶属关系”声明，以及任何地方都不使用受商标保护的产品名称。
- **完整战斗**：一个 d20 `attack-vs-defense` 块，包含动作、附赠动作和反应额度、专注、Shield 和 Counterspell 等反应、棋盘、带心智和性格的完整生物图鉴，以及遭遇预算。
- **构建器**：种族、职业、掷骰或购买分值、熟练、法术和初始装备。
- **一个层**（低魔）和作为按需包提供的 **11 份译文**。
- **稳定的 ID**：其他规则集会借用其生物和法术，所以它的 ID 从不改变。
- **回归测试**在每次修改时作为独立的 CI 任务运行。

如果你的系统是 d20 变体，可以考虑用 `from`(1.220) 借用它的目录，无需复制。

## 设计类似系统：转换带来的经验

我们把社区合集中的 16 套系统转换成了这种格式，从规则轻量的叙事游戏到 Rolemaster 都有。最重要的经验是：这里的规则集会强制执行，而非仅供参考。Engine 会掷出每次检定、应用人物卡上的每次改动，因此凡是留给“GM 会处理”的内容，实际上都没有处理。尽早决定哪些由 Engine 负责，哪些由 GM 叙述。

| 系统类别 | 示例 | 结算 | 实现所需的关键功能 | 留给 GM 的内容 |
| --- | --- | --- | --- | --- |
| 规则繁复的 d20 和 d% 系统 | 5e、Pathfinder 2e、Rolemaster | `dice-sum` | 用结果档表示成功程度；Rolemaster 使用 `openEnded` 和 `unmodified`；大型表格放在 `gmReference` 中。 | Pathfinder 中不叠加的加值类型；Rolemaster 中超出结果档的重击表。 |
| 老派系统 | OSE | `dice-sum` | 用 `resolution.overrides` 处理盗贼技能（d100）和 X-in-6(d6)；2d6 士气。 | 阵营先攻（按个人先攻运行）。 |
| 掷低系统 | Call of Cthulhu 7e、GURPS Lite | `roll-against` | `against`、奖励和惩罚 `tens` 骰、暴击骰面、困难和极难结果档。 | Dodge、Fight Back、Parry 对抗；GURPS 命中部位。 |
| Storyteller 骰池 | V20、W20、Exalted 3e、Exalted WoD | `dice-pool` | 带惩罚的伤势轨道、实时状态（形态、灵光）、让 1 点不抵消成功的覆盖规则、基于骰池的 `combat` 块。 | 未写成条目的范围 Disciplines 和 Gifts。 |
| Forged in the Dark | Blades in the Dark、Trophy Dark | `dice-highest` | `keep`、`zeroDice`、一组 `dark` 骰、结果档（6 / 4 到 5 / 1 到 3）、带 `onFull` 的轨道、时钟、用于团队的队伍人物卡。 | 通过 `gm.opposition: "game-master"` 处理战斗。 |
| 架势骰池 | Lasers & Feelings、一款原创游戏 | `dice-pool` | 从人物卡读取的 `target`、`stances`（掷低或掷高）、表示恰好相等的 `exact`、用于船只的队伍人物卡。 | 用叙事处理战斗。 |
| Fate | Fate Core | `dice-sum` | 4dF 自定义骰面、用于平局和出色成功的结果档。 | 用故事处理援引和强迫；用叙事处理战斗。 |
| 叙事骰 | Genesys | `symbol-pool` | `combat.kind: "symbol-pool"` 配合 `symbols.spends`、吸收值，以及用不断填满的 Wounds 轨道表示生命状态。 | 战斗外检定的资源消费。 |

**这些转换带来的实用建议：**

1. **先从骰子开始，再做人物卡，最后写 GM 文本。**先让一次检定正确掷出，再添加目录或战斗。
2. **系统哪里有结果档，就在哪里使用。**每档的 `text` 告诉模型实际游玩中会发生什么，这对叙事系统尤其重要。
3. **没有战斗块，也好过只有一半正确的战斗块。**叙事系统使用 Marinara 自身的战斗（或由 GM 操控对手），会比用只实现了一半规则的战斗块玩得更好。
4. **如果编写战斗块，就补齐棋盘基础内容**：`distance`、移动能力、远程武器的射程，以及至少一种范围攻击。我们用 AI 测试的每个转换版本都缺少其中一些内容，导致战斗停滞，或始终不利用站位。
5. **按距离比例检查移动能力。**每格 2 米时，速度为 2 的生物爬不上山坡，战斗因而停滞。
6. **记下来源。**为每个规则集保留一份笔记文件，列出每条原规则及其转换方式，尤其是对相互冲突的解读所作的取舍。这是审核者首先会要的东西。
7. **Engine 确实缺少某种机制时**，在 `gmReference` 中把它交给 GM，并附上演算完整的例子提交功能请求。本页许多功能（结果档、`dice-highest`、`roll-against`、符号骰战斗、时钟、队伍人物卡）都是因为转换时提出了需求才有的。

<a id="versioning-testing-and-publishing"></a>
## 版本管理、测试与发布

**有两个重要的版本号。**规则集的 `version` 是整数，每次发布修改都要提高。已安装的版本永远不会被重写。使用导入规则集的游戏会一直使用自己的版本，直到玩家在 Journal 中选择 **Update this game**(更新此游戏)，因此导入不会改变进行中战役的计算方式。使用官方目录规则集的游戏始终采用已安装的最新版本。**Capability API** 版本说明文件需要哪些 Engine 功能。包的清单声明 `schemaVersion: 2` 和 `capabilityApi: { "major": 1, "minor": N }`，其中 N 是所用键中最高的次版本，因此旧版 Engine 永远不会收到你的规则集。官方目录中的规则集至少需要 1.374。直接导入的普通文件无需声明，因为读取它的 Engine 会校验它。

**起草循环**（编辑、提高 `version`、导入、开始新游戏）见[修改已经导入的规则集](writing-rulesets.md#change-a-ruleset-you-already-imported)。人物卡结构改变时提高 `sheet.version`，值需要转移时编写迁移。

**测试。**

- 使用 `$schema` 行，让编辑器在编写时发现拼写和类型错误。
- 导入它（见[试用你的规则集](writing-rulesets.md#try-your-ruleset)）。保存之前，导入会指出前三个问题及其路径，包括没有指向任何内容的名称。
- 对声明的每种检定都在游戏中尝试几次，包括覆盖规则、资源消费和每个结果档。日志会显示实际计算过程。
- 如果有 `combat` 块，就测试它允许的每种战斗样式（见 `combat.styles`），带上 AI 同伴，对抗各种心智类型的生物。留意战斗卡住（谁也够不到谁）、范围效果误伤友军，以及敌人从不用最好的动作等问题。
- 逐一开启和关闭各个层；如果提供译文，也要切换 Engine 的语言。
- 如果有 Experience 为规则集添加叠加层，`POST /api/game/experience/check` 会报告不兼容的内容。
- 找一位不了解该系统的试玩者，用构建器创建角色。

**发布。**可以发送文件、发送 `.ruleset.json` 资源包文件、从公开的 GitHub 仓库发布，或提议将规则集加入官方目录。[分享你的规则集](writing-rulesets.md#sharing-your-ruleset)列出了各途径的步骤和限制，[许可](writing-rulesets.md#licensing)说明哪些规则文本可以发布。要为规则集添加冒险内容而不修改它，可以发布一个通过地图包覆盖它的 Experience（见[分层、覆盖层与迁移](#layers-overlays-and-migrations)）。

### 分享之前

- [ ] ID 已定稿，并符合 ID 规则。
- [ ] `license` 包含 SPDX ID 和署名，未在未经许可的情况下使用受商标保护的名称。
- [ ] 每种检定、覆盖规则、资源消费和结果档都至少在游戏中掷过一次。
- [ ] `gm.checkGuidance` 和 `gm.sheetGuidance` 简短、从不要求模型做计算，并且用自己的话编写。
- [ ] 已在规则集允许的每种样式中试过战斗，或用 `combat.styles` 限定了样式。
- [ ] 包清单声明了正确的 Capability API 次版本。
- [ ] `version` 高于他人手中上一份文件的版本。
- [ ] 笔记文件解释了每条原规则如何转换。

## 相关指南

- [编写 Game mode 规则集](writing-rulesets.md)
- [Game mode 架构](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-mode-architecture.md)，用于修改 Engine 的规则代码
- [Game mode 战斗 AI](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-combat-ai.md)
- [使用规则集游玩](../game/rulesets.md)
