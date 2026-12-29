# 多人模式

与朋友共享一个新的 Conversation(对话模式)、Roleplay(角色扮演) 或 Game mode(游戏模式) 会话。每个人都运行自己的 Marinara，只有主持人需要用于生成回复的 AI 账号。可以沿用现有聊天的设置，但其中的消息、备注和记忆会保持私密。

> **警告：** 只和信任的人一起玩。主持人能看到你的网络地址，保留你分享的内容，并把它们发送给自己的 AI 服务。不要分享登录信息、API 密钥或个人信息，也不要安装主持人提供的文件、扩展或客户端。

## 开启多人模式

1. 设置 `MULTIPLAYER_ENABLED=true`，写入每位玩家的 Marinara `.env` 文件。只有精确写为 `true` 才有效。查找文件的方法见[编辑 .env 文件](../CONFIGURATION.md#edit-the-env-file)。
2. 重启每个人的 Marinara。
3. 打开 **Settings → Advanced → Multiplayer**(设置 → 高级 → 多人模式)。阅读警告，并选择 **Enable multiplayer**(启用多人模式)。

多人模式默认关闭。这些步骤会让相关控件可用。在主持或加入会话之前，不会建立连接。

<a id="prepare-the-hosts-https-address"></a>

## 准备主持人的 HTTPS 地址

选择一个访客的 Engine 能访问的主机名，以及单独的房间端口，例如 `7861`。在防火墙中允许玩家访问该端口，普通的 Marinara 端口则保持私密。Marinara 不会替你转发端口。

主持人需要该主机名的证书，签发机构必须受访客的 Engine 信任。如果现有的 `SSL_CERT` 和 `SSL_KEY` 已满足这两项要求，且 `MULTIPLAYER_SSL_CERT` 和 `MULTIPLAYER_SSL_KEY` 为空，可跳到[主持房间](#host-a-room)。

例如，使用 Tailscale 时，把所有运行 Marinara 的电脑连接到同一个私有 Tailscale 网络。在 [Tailscale 的 DNS 设置](https://tailscale.com/docs/how-to/set-up-https-certificates)中启用 MagicDNS 和 HTTPS。签发证书会把主持人的完整设备名称记录在公开日志中。

1. 在主持人电脑的私有文件夹中打开终端。把 `host.example.ts.net` 换成主持人的完整 Tailscale 名称，再运行[证书命令](https://tailscale.com/docs/reference/tailscale-cli#cert)。

   ```bash
   tailscale cert --cert-file=room.crt --key-file=room.key host.example.ts.net
   ```

2. 在主持人的 `.env` 文件中设置这两个路径。把示例换成文件的完整路径。私钥留在主持人的电脑上。

   ```text
   MULTIPLAYER_SSL_CERT=/path/to/room.crt
   MULTIPLAYER_SSL_KEY=/path/to/room.key
   ```

3. 重启主持人的 Marinara。房间地址要使用同一个完整名称，例如 `https://host.example.ts.net:7861`。

这两项设置只用于房间。两项都为空时，房间会使用 `SSL_CERT` 和 `SSL_KEY`。只设置其中一项会阻止主持房间。证书到期前要续期。证书变更后，重启 Marinara 并发送新邀请。

<a id="host-a-room"></a>

## 主持房间

1. 选择 **Create shared session**(创建共享会话) 或 **Play together**(一起玩)。检查设置、显示名称和要分享的用户角色文本。
2. 输入 **Your multiplayer HTTPS address**(你的多人模式 HTTPS 地址)，并设置单独的房间密码。至少使用 12 个字符，开头和结尾的空格不计入。
3. 选择 **Start hosting**(开始主持)。这会开放房间端口。
4. 打开 **Players**(玩家)，选择 **Copy invite code**(复制邀请码)。把邀请码发给访客，密码分开发送。
5. 在 **Players** 中检查每个请求。查看玩家的角色，再选择 **Approve**(批准)，向对方共享房间历史记录。

邀请会在 30 分钟后过期。**Replace invitation**(替换邀请) 和 **Revoke invitation**(撤销邀请) 会阻止新访客使用旧邀请码。要断开已获准访客的连接，选择 **Remove player**(移除玩家)。访客会话最长持续 12 小时。

## 加入房间

1. 在自己的 Marinara 中打开 **Join session**(加入会话)。把邀请码粘贴到 **Invite code**(邀请码)，选择 **Review invitation**(查看邀请)。
2. 检查房间名称。通过可信渠道与主持人核对 **Host fingerprint**(主持人指纹)。Marinara 会在发送密码前检查证书链、主机名和指纹。
3. 输入房间密码，检查要分享的显示名称和用户角色文本。
4. 选择 **Request to join**(请求加入)。主持人批准后，房间就会打开。

如果邀请失败，检查[房间地址和证书](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems)。Termux APK 无法以访客身份加入，而在手机本机上运行的 Marinara 没有多人模式。

<a id="play-game-mode-as-a-party"></a>

## 组队玩 Game mode

1. 主持人在 **Players** 中检查队伍，然后选择 **Start game**(开始游戏)。AI 同伴不是必需的。
2. 访客可以打开 **Game status**(游戏状态)，查看自己的角色、背包、队伍任务和已发现的地点。选择物品、能力、目的地或建议行动，会把它加入草稿。草稿为空时，**Roll dice**(掷骰) 会添加一个可以编辑的掷骰行动。
3. 提交之前，打开 **Character**(角色)，编辑 **Character sheet**(人物卡) 或管理 **Your bag**(你的背包)。见[管理角色](#manage-your-character)。
4. 选择 **Submit action**(提交行动) 或 **Pass**(跳过)。主持人也可以在 **Game screen**(游戏界面) 中操作。队伍还在决定行动时，可以用 **Edit action**(编辑行动) 更改自己的行动。

所有人都准备好后，游戏主持人（GM）会结算这一回合。新玩家和用户角色的更改会在下一回合生效。有人断线时，主持人可以等待，为该玩家选择 **Record pass**(记录跳过)，或选择 **Remove player**。

主持人控制自动回复、**Pause session**(暂停会话) 和 **Resume session**(恢复会话)。每次主持会话默认最多生成 100 回合。一次群聊回合或游戏设置可能会多次调用模型。

回合中途停止时，游戏会等待主持人处理。如果 GM 还没有回复，**Try the round again**(重试此回合) 会复用已提交的行动。否则，**Resume session** 会开始下一回合。

访客选择 **Leave**(离开) 可断开连接，主持人选择 **Stop hosting**(停止主持) 则会为所有人结束房间。关闭多人模式或重启自己的 Engine 会结束当前连接。重启后，Marinara 从不自动重新连接。

<a id="manage-your-character"></a>

### 管理角色

作为访客，可以在回合之间、队伍决定行动时进行更改。提交行动或跳过后，要等到下一回合。战斗期间使用战斗控件。

- 在 **Character sheet** 中更改描述、职业、能力、优势或弱点。选择 **Save sheet**(保存人物卡)。这会更改当前游戏里的角色。
- 在 **Character progression**(角色成长) 中选择字段和值，然后选择 **Apply change**(应用更改)。可用选项取决于规则集和角色等级。
- 在 **Your bag** 中选择物品，可以重命名或拆分堆叠。要分享普通物品，设置 **Quantity**(数量)，选择玩家，再选择 **Give**(给予)。要赠送装备，先卸下并解除绑定，再选择玩家和 **Offer**(赠送)。
- 有人向你赠送装备时，选择 **Accept gear**(接受装备) 或 **Decline**(拒绝)。物品看起来无害，接收时也可能造成伤害。双方任意一人提交行动或跳过后，赠送就会过期。
- 游戏规则决定哪些物品可以装备、绑定或开启。这些更改不会结束你的回合。
- **Use and submit turn**(使用并提交回合) 会立即消耗物品或一次充能，并把发生的事告诉 GM。之后不能编辑这个行动。想先描述行动，就改在 **Game status** 中选择物品。

### 一起移动和战斗

- 在 **Game status** 中打开 **Party map**(队伍地图)，选择一个已发现的地点。这会把旅行提议加入草稿。回合结束时，GM 决定队伍前往哪里。
- 战斗中要等到自己角色的回合。选择行动，再按提示选择目标或格子。连接中断时，主持人可以接管。重新加入后，先检查轮到谁，再行动。
- 打开 **Party minigames**(队伍小游戏)，玩 **Match the runes**(匹配符文) 或 **Pick the lock**(撬锁)。每个人在同一回合得到相同的挑战。**Quick-time event**(快速反应事件) 要在准备好后启动计时器。选择 **Submit result as my action**(将结果作为我的行动提交)，把结果发给 GM。这会用掉你的回合。

<a id="share-a-scene"></a>

## 分享场景

1. 在房间中打开 **Shared scene**(共享场景)。想让玩家分享预览，主持人需选择 **Allow guests to replace the shared scene**(允许访客替换共享场景)。
2. 选择不超过 24 MB 的图片或音频文件。主持人还可以选择视频。分享前先检查预览。音频最长 5 秒，静音循环视频取前 3 秒。
3. 选择 **Share with everyone**(与所有人分享)。房间里的任何人，包括之后加入的玩家，都可以打开预览。选择 **Play**(播放) 可收听音频或开始循环播放。
4. 要移除预览，发送者或主持人选择 **Clear for everyone**(为所有人清除)。

原文件保留在自己的设备上。主持人的 Engine 会保留一份预览，直到有人替换、清除它，或停止主持。Marinara 不会把预览放进聊天历史或 AI 请求。

<a id="what-works-in-a-shared-room"></a>

## 共享房间中可以使用什么

所有内容都在主持人的 Engine 上运行。访客不会为房间在自己的 Engine 上运行命令或代码。如果房间不允许某条命令，就不会执行该命令，消息框里会说明原因。

| 功能 | 在共享房间中 |
| --- | --- |
| 消息和 `/send` | 每位玩家都可以发消息。`/send` 发送消息但不自动回复。在 Game mode 中，消息会纳入当前回合。 |
| `/roll`、`/r`、`/dice` | 每位玩家都可以掷骰，结果会显示在玩家名字旁。在 Game mode 中，掷骰算作该玩家本回合的行动。 |
| 生成和 `/trigger` | 在 Conversation 和 Roleplay 中，每位玩家都可以请求回复。Game mode 没有单独的触发操作：所有人准备好后结算回合。 |
| 其他斜杠命令 | 不可用。 |
| 群聊 | 主持人选择 AI 角色。`{{user}}` 指主持人的用户角色，不是最后发言的访客。 |
| Conversation 定时任务 | 只有主持人运行。45 秒内未检测到任何玩家时会暂停，Game mode 中从不运行。 |
| 记忆、定时任务更改、表情回应 | 留在该房间的聊天里，不会改变角色在其他聊天里的记忆。 |
| Roleplay 备注、悄悄话和面具 | 私人备注保持私密。悄悄话只显示给接收它的玩家，但主持人仍会保存悄悄话。访客只能看到面具的说法，看不到真相。智能体从不读取悄悄话，也不读取面具背后的真相。 |
| 跨聊天场景和浏览器提醒 | 不可用。改为在聊天里描述场景，或使用 Conversation 定时任务。 |
| 世界书 | 只使用主持人附加到房间的世界书，不包含全局世界书和其他聊天的记忆。 |
| 追踪器、摘要和游戏状态 | 玩家只能看到公开部分。隐藏的推理、调试提示词和 GM 私人备注都留在主持人这边。 |
| 游戏行动、人物卡和背包 | 每位访客可以看到自己的属性和背包，以及公开任务和已发现的地点。见[组队玩 Game mode](#play-game-mode-as-a-party)。 |
| 战斗 | 主持人运行战斗。每位访客指挥自己的角色，只能在自己的回合行动。 |
| 建议回复和骰子 | 选择建议回复（Conversation 和 Roleplay）或使用骰子选择器（所有模式），会填入草稿，供你在发送前检查。 |
| 自定义工具、扩展和设备 | 访客不能运行另一位玩家的代码、使用触觉反馈等设备功能，也不能通过邀请安装包。 |

每条文本消息最多 8,000 个字符。参与的人数和 AI 角色数量没有固定上限，但大型房间取决于主持人的电脑、网络和模型的上下文窗口。

## 相关指南

- [设置总览](settings-overview.md#the-advanced-tab)
- [服务器配置参考](../CONFIGURATION.md#optional-multiplayer)
- [通过 HTTPS 提供服务](../REMOTE_ACCESS.md#serving-over-https)
- [故障排查：多人模式的连接或回合问题](../TROUBLESHOOTING.md#multiplayer-connection-or-turn-problems)
