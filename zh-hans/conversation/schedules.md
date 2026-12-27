# 角色日程与自主消息

自主消息是你安静一段时间之后，角色主动发给你的消息。日程是角色的每周计划，让它在不同时段显得清醒、忙碌或在睡觉。两者都只在 Conversation(对话模式) 中生效。

日程是可选的。关闭日程后，角色仍会根据健谈度（角色主动开启对话的频率）和你的在线状态来主动联系你。

如果只想设置日程，见[开启日程](#turn-on-schedules)。

## 开启自主消息

**开始之前：** 打开一个 Conversation 聊天。新聊天默认开启此功能（参见[Conversation 模式：入门](getting-started.md)）。

1. 在聊天中打开 **Chat Settings**(聊天设置)。
2. 找到 **Autonomous Messaging**(自主消息设置) 部分。
3. 开启 **Autonomous Messages**。

如果没有成功：当你的在线状态为 **Do Not Disturb**(勿扰) 时，角色会保持沉默（参见[你的在线状态](getting-started.md#your-presence-status)）。

### 设置问候次数上限

在 **Chat Settings → Autonomous Messaging** 中，**Chat Check-In Cap**(问候次数上限) 限制角色每天在这个聊天中可以发送的问候次数。

- **Default chat ceiling (talkativeness-based)** 会根据每个角色的健谈度设置上限（见下表）。
- **Numeric value** 会显示数字输入框，可以输入任意 1 或更大的整数。数字越大，模型请求和通知可能越多。

角色还可以在自己的日程中设置单独的 **Daily safety limit**(每日安全上限)。角色的上限按以下规则生效：

- 聊天上限设为 **Numeric value**，且设置了 **Daily safety limit**：以较小的数字为准。
- 只设置了其中一个：以该数字为准，即使它高于下表中的健谈度数字。
- 两者都未设置：数字取自角色的健谈度。

| 角色健谈度 | 每天问候次数 |
| --- | --- |
| 80 或更高 | 8 |
| 60 到 79 | 6 |
| 40 到 59 | 5 |
| 20 到 39 | 3 |
| 低于 20 | 2 |

<a id="turn-on-schedules"></a>
## 开启日程

**开始之前：** 开启 **Autonomous Messages**。

1. 在 **Chat Settings → Autonomous Messaging** 中开启 **Schedules**(日程)。（在新建聊天向导中，同一选项叫 **Generate Schedules**(生成日程)。）已有的日程会立即显示。
2. 在其下方的字段中选择你的时区。
3. 点击 **Generate**(生成)，为尚无日程的角色生成日程。日程存在后，按钮会显示 **Regenerate**(重新生成)。
4. 等待生成完成。随后会出现 **Edit schedules**(编辑日程) 列表，每个角色占一行。每行显示已安排的天数（例如 **3 days scheduled**），或显示 **Create schedule**(创建日程)。只有存在日程后，列表才会显示。
5. 点击某个角色的行，打开其日程编辑器（见下一节）。

日程属于角色，会在每个 Conversation 聊天中复用。在某个聊天中关闭 **Schedules**，只会让该聊天中的日程保持关闭，日程本身会保留。

每个日程请求都使用 **Connections → Jobs**(连接 → 分工) 中 **Schedules** 工作所用的模型。该工作没有设置模型时，会用聊天的模型；没有打开任何聊天时用 Main。该工作的 **If it fails**(失败时) 模型，会在第一个模型返回错误时回答一次。**Character Schedule Manager**(角色日程管理器) 和日程编辑器各有一个 **Generation model**(生成模型) 列表，仅在当前窗口覆盖该工作，且这项选择不会保存。更新以及其他生成日程的地方都使用该工作。

除非你在 **Character Schedule Manager** 中为该角色开启 **Renew weekly**(每周更新)，否则自动每周更新默认关闭。点击 **Chats**(聊天) 的 **CONVO** 选项卡底部状态框旁边的日历按钮即可打开它。

每次加载应用页面时，Marinara 会对每个聊天尝试一次更新。如果失败，在你重新加载页面之前不会再次尝试。点击 **Generate** 即可重试。

**Schedule generation preferences**(日程生成偏好) 位于 **Chat Settings → Autonomous Messaging**(聊天设置 → 自主消息) 中的时区下方。可以在这里用自由文本说明该怎么写日程。下次生成日程时，它会应用于每个 Conversation 聊天。示例：

```text
Make everyone go to sleep before midnight. I work 9-5 on weekdays.
```

## 日程编辑器

编辑器的标题由 **Edit**、角色名和 **Schedule** 组成。

编辑器顶部的 **Routine profile**(作息概况) 用通俗的语言概括一周的安排。点击 **Generate summary**(生成摘要) 即可生成它，点击 **Refresh summary**(刷新摘要) 即可更新它。修改日程后，会出现 **Summary may be stale**(摘要可能已过时) 提示。**Generation model** 用来选择负责编写日程的模型。它一开始是 **Schedules job (→ model)**，即 **Connections → Jobs** 里 **Schedules** 工作所用的模型；在那里选另一个模型，就只对这个编辑器使用它。

### 调节

打开 **Tuning**(调节)，即可看到主要控件。

- **Chat talkativeness**(聊天健谈度)：一个滑块，档位有 **Rare**、**Quiet**、**Balanced**、**Social** 和 **Very frequent**。默认是 **Balanced**。它决定角色主动发消息和加入群聊闲聊的频率，也决定它的默认每日上限。
- **Wait before checking in**(问候前等待)：角色可以开始问候之前，需要保持安静的分钟数。默认为 120。可以设为 15 到 360。
- **Check-in moments**(问候时机)：包括 **Morning**、**Goodnight**、**Meal breaks**、**After busy** 和 **Long absence** 几个标签。默认全部开启。点击某个标签即可关闭它。

在 **Tuning** 中展开 **Advanced timing**(高级时间设置)，可以看到另外三个控件。

- **Daily safety limit**(每日安全上限)：这个角色每天最多的问候次数。保持 **Default** 即可，也可以输入 1 或更大的整数。如果聊天也设置了数字上限，以较小的数字为准；否则，这个数字会取代健谈度对应的数字。
- **Delay while you're away**(离开时的延迟)：角色状态为 **Away** 时，回复前额外等待的分钟数。留空则随机等待 1 到 3 分钟。可以设为 0 到 120。
- **Delay while you're busy**(忙碌时的延迟)：角色状态为 **Busy** 时的相同设置。留空则随机等待 2 到 5 分钟。可以设为 0 到 120。

对 `@mention` 的回复同样会等待这些延迟，所以设为 0 时角色会立即回答。如果留空，`@mention` 的回复会来得更快：**Away** 状态下为 5 到 15 秒，**Busy** 状态下为 30 到 90 秒。

### 共处时间：关联角色的日程

把每天会一起活动的角色关联起来，例如室友、小队成员或伴侣。**Schedule AI** 就会根据对方的日程安排这个角色的一周。关联本身不会改变对方的日程。

1. 在日程编辑器里打开 **Shared time**(共处时间)。
2. 点击 **Link characters**(关联角色)，选择一个或多个角色。每个角色各占一行。当前聊天中的角色排在最前面，列在 **In this chat**(在此聊天中) 下。
3. 给每行选一个 **Link type**(关联类型)，见下表。
4. 可选：在 **What they share**(共同活动) 中写下他们会一起做什么，例如 `roommates; breakfast together at 7`。
5. 点击 **Save schedule**。关联会随日程一起保存。

| 关联类型 | 结果 |
| --- | --- |
| **Together**(一起安排) | 两名角色安排日程时都考虑对方。 |
| **Follows**(跟随) | 这个角色配合对方的日程。 |
| **Leads**(主导) | 对方配合这个角色的日程。 |

每对角色只有一条关联。双方的编辑器都会从自己的角度显示它（一方的 **Follows** 就是另一方的 **Leads**），也都能修改或删除。如果三个或更多角色的 **Follows** 关联连成一个环（A 跟随 B，B 跟随 C，C 跟随 A），每对直接关联的角色会像 **Together** 那样互相配合。

在 **Chat Settings** 或 **Character Schedule Manager** 中用 **Generate** 一次生成多个角色的日程时，会把关联的角色当成一组来安排：

1. **Schedule AI** 先定下每组角色一起做什么，例如团队训练或晚餐，并为全组定出同一个时间。这期间 **Character Schedule Manager** 会在对应的行显示 **Planning shared time**(正在安排共处时间)。
2. 再围绕这些共同计划起草每个角色的一周。被其他角色跟随的角色先安排，跟随者根据新日程安排自己的时间。

日程参与的共同计划列在编辑器的 **Shared time** 下、**Planned with the group**(与小组共同安排) 后面。这些计划只能查看。想改动，可以为小组重新生成日程。

**Character Editor** 的 **Conversation** 区域中，**Weekly schedule** 卡片会在摘要下方的 **Shared time with**(共处时间对象) 后列出关联角色。**Chat Settings** 和 **Character Schedule Manager** 中的 **Edit schedules** 列表行也会显示这些角色。

#### 已过期的日程

日程会记住制定时参考了哪些关联日程。如果其中一份后来变了，这份日程就会标为 **Out of date**(已过期)，并显示哪名角色的日程变了：

- **Character Schedule Manager** 会在日程所在的行显示徽章，还可以用 **Select out of date**(选择已过期日程) 一起重新生成；
- 编辑器中 **Shared time** 下的对应角色行会显示一行提示；
- **Character Editor** 中的 **Weekly schedule** 卡片也会显示一行提示。

日程制定后才添加的关联，或尚无日程的关联角色，都不会使任何日程过期。

#### 重新起草关联日程

保存一份有改动且被其他角色参考的日程时，编辑器会在关闭前提供 **Redraft N linked schedules**(重新起草 N 份关联日程)。它会根据刚保存的日程重新起草这些角色的一周，像 **Generate** 一样直接保存，并显示各角色的进度。点击 **Done** 可跳过。关联角色的日程如果因此过期，也可以点 **Shared time** 下该角色行的 **Redraft**(重新起草)，单独重写。

> **注意：**每条 **Together** 或 **Follows** 关联都会把对方的日程加入 Schedule AI 请求，所以关联越多，用到的 Token 就越多。**Leads** 不会给当前角色的请求加内容，除非关联连成环，这时按 **Together** 处理。关联角色还没有日程时，会使用 **What they share** 和该角色卡的摘要（没有摘要时用描述开头）。一次为多个关联角色生成日程时，每组会为共同计划多发一次 Schedule AI 请求。

### Schedule AI：重新起草一周

展开 **Schedule AI**(日程 AI)，让模型重写日程。选择一个 **Week action**(整周操作)：

| 操作 | 结果 |
| --- | --- |
| **Rewrite** | 重新起草一整周的新草稿。 |
| **Adjust** | 保留大部分日程，并应用你的指导。 |
| **Vary** | 生成明显不同、但仍然可信的一周。 |
| **Repair** | 用小改动修补空缺和明显的问题。 |

1. 选择一个 **Week action**。
2. 在 **Weekly generation**(整周生成方式) 下，选择 **Entire week in one request**(整周一次请求) 或 **One request per day**(每天一次请求)。每天一次请求会发出七个较小的请求，可能消耗更多 Token(模型切分文本的最小单位)。
3. 在 **Week guidance**(整周说明) 中输入可选的提示，例如 `make weekdays more nocturnal, keep weekends social`。
4. 点击写有你所选操作的按钮，例如 **Rewrite week**(重写整周)。
5. 点击 **Save schedule**(保存日程) 保留结果。在此之前，它只是草稿（**Unsaved draft**(未保存的草稿)）。

如果没有成功：草稿会保留。如果调用在 **If it fails** 模型之后仍然失败，请再次点击按钮。模型写出的格式不对的回复，不会再发给 **If it fails** 模型。点击 **Stop**(停止) 或关闭编辑器，即可取消正在运行的请求。如果编辑器显示 **Edit generated schedule JSON**，表示模型返回了 Marinara 无法读取的文本。请在那里修正文本，然后点击 **Apply to draft**(应用到草稿)。

### 每日时段

从周一到周日，每一天各占一行。没有安排的那天会显示 **No blocks scheduled for this day**。每个时段包含一个状态、一个时间范围（例如 `09:00-11:30`）和一段简短的活动（例如 `at work`）。

1. 点击某一天下方的 **Add block**(添加时段)。
2. 选择状态：**Online**、**Away**、**Busy** 或 **Offline**。
3. 输入时间范围和活动。
4. 点击 **Save schedule**。**Cancel**(取消) 会关闭编辑器，但不保存。

使用垃圾桶图标可以删除一个时段。要重新起草某一天，请在 **Guide Monday**(或你想要的那一天)中输入提示，然后点击 **Regenerate Monday**。

在 **Offline** 时段内，角色绝不会先发消息，也不回复你的消息。在 **Busy** 时段内，它等待的时间是平常的三倍。

### 在角色之间移动日程

点击 **Export schedule**(导出日程)，把草稿下载为 JSON 文件（包括每周时段、摘要、健谈度、问候时机和时间设置）。在另一个角色的编辑器中，点击 **Import schedule**(导入日程) 加载该文件。Marinara 会检查文件，并把日程移到当前这一周。点击 **Save schedule** 之前，不会保存任何内容。

## 角色离线时获得回复

角色处于 **Offline** 时，你的消息得不到回复。消息下方有一张卡片，写着谁离线、在做什么，以及按日程它什么时候回来，例如“Mira is offline”，下面是“sleeping · back around 7:00 AM”。这张卡片会一直留到有回复为止，重新加载聊天后也在。

点击 **Get reply now**，角色就会照样回复。它会像看了一眼手机那样回复。

开启自主消息时，这张卡片会多出“they'll reply when they're back”：角色按日程回来后会自己回复。关闭自主消息时，除非你点击 **Get reply now**，或在它回来后再发一条消息，否则没有人会回复。

角色处于 **Busy** 或 **Away** 时，同一张卡片会写明它回来后会回应，**Get reply now** 则会结束等待。在 **Trigger Response** 选择器里选一个角色，效果相同：它会立刻回复，即使它处于 **Offline**。

正在进行的场景里的角色，即使用 **Get reply now** 也无法回复。

## 用 /status 设置状态

`/status` 为角色设置或清除临时状态，不会改变已保存的日程。它只在 Conversation 模式中生效。这个状态属于角色本身，因此它会应用于该角色所在的每个聊天。

在消息框中输入以下命令之一：

```text
/status dnd Mira
/status clear Mira
```

第一条命令会让 Mira 进入忙碌状态。第二条会让她回到自己的日程。如果聊天中只有一个角色，可以省略名字。单独输入 `/status` 会列出角色和用法。

完整格式如下。`idle` 表示 **Away**，`dnd` 表示 **Busy**。方括号表示名字可以省略。

```text
/status online|idle|dnd|offline|clear [character name]
```

你设置的状态会一直保留，直到你清除它，角色无法替换它。

## 让角色更改自己的状态

在 **Chat Settings → Agents → Commands** 中开启 **Schedule Updates**(更新日程) 后，角色可以设置它自己的临时状态和活动。例如，如果你请它专心一小时，它可以切换到 **Busy**，并把活动设为 “Studying”。

- 这项改动持续的时间由角色指定；如果角色没有指定，则为一小时。最长为七天。
- 时间到后，角色会回到自己的日程；如果没有日程，则回到 **Online**。
- 它绝不会编辑已保存的日程。

## 问候节奏

| 规则 | 说明 |
| --- | --- |
| 第一次问候 | 角色会等到你保持安静达到它的 **Wait before checking in** 时间（默认为 120 分钟）。 |
| 回应 | 只做出回应、没有发送新消息时，问候前的等待时间会缩短。 |
| **Offline** 状态 | 不进行问候。 |
| **Busy** 状态 | 等待时间为三倍。 |
| 追加问候 | 只要你保持安静，最多再追加两条，共三条。第一条追加在两倍等待时间后发出，第二条在四倍等待时间后发出。 |
| 你的回复 | 计数归零。 |
| 多个角色已准备好 | 健谈度最高、时机最合适的角色先发。**Online** 的角色排名更靠前。 |

在每个角色各自回复的群聊中（参见[群聊](../chats/group-chats.md)），角色共享同一个每日上限和同一套问候时间安排。任何角色完成问候之后，下一次问候无论来自谁，都要像追加消息那样等待。自己的等待时间已过的角色都可以发出问候，当天问候次数最少的角色优先。长时间离开之后，只会有一个角色进行问候。

<a id="let-group-characters-talk-to-each-other"></a>

## 让群聊角色互相交谈

在 **Chat Settings → Autonomous Messaging** 中开启 **Character Exchanges**(角色互动轮次)，角色就能互相交谈，而不只是和你说话。它默认关闭，只在群聊中显示。无论是否设置角色日程，都能使用。

- **在你发消息后。** 在 **Individual**(单独) 聊天中，角色回复你之后，另一个角色会稍等片刻，再回复最后发言的角色。角色越健谈，就越可能接话。之后还可能再有最多两条回复，每条是否发出都取决于接话角色的健谈度。发送新消息或按 **Stop** 就会结束这轮交谈。无论 **Autonomous Messages** 开关是否开启，这个功能都能使用，但只在当前打开的聊天中运行，不计入每日消息上限。在 **Grouped**(合并) 聊天中，角色本来就会在同一条回复里互相交谈。
- **主动交谈。** 只有同时开启 **Autonomous Messages** 时才会发生。聊天安静的时间达到某个角色的问候等待时间后，该角色就可能和其他角色聊起来。越健谈的角色越常主动开口。处于离线、忙碌、在群聊中暂停或正在场景中的角色不会参与。你至少在聊天里发过一次消息后，角色才会主动交谈。
- **交谈的形式。** 在 **Grouped** 聊天中，先开口的角色和其他角色会在同一条回复里交谈。在 **Individual** 聊天中，其他角色会逐个回复，每轮交谈最多三条回复。一次问候之后，其他角色也可以用同样的方式接话。
- **何时暂停。** 有两轮交谈你还没看过时，角色会等到你打开聊天。自你上次发消息以来有了六轮交谈后，无论你是否读过，角色都会等到你再次发消息。每一轮你没有回复的交谈，也会让下一轮多等一会儿。
- **上限。** 主动发起的交谈和对问候的回复，共用自主消息的每日上限。在 **Individual** 群聊中，角色交谈和 `@mention` 回复都不会用掉群聊当天最后一次问候的额度。
- **在哪里运行。** Marinara 打开时，主动交谈既可以在当前聊天里运行，也可以在后台运行；没有浏览器打开 Marinara 时，也会在服务器上运行。
- **关联 Roleplay 时。** 聊天跟随关联的 Roleplay 时间时，如果你正在玩那个 Roleplay，角色就不会主动发起交谈。

## 相关指南

- [Conversation 模式：入门](getting-started.md)
- [Conversation Mode 个人资料（显示名称、自我介绍、行为指令）](profiles.md)
- [聊天设置总览](../chats/chat-settings.md)
- [群聊与群组对话](../chats/group-chats.md)
