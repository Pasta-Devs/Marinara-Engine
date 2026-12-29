# グループチャットとグループでの会話

グループチャットとは、2人以上のキャラクターがいるConversationまたはRoleplayのチャットのことです。Game Modeには代わりに独自のパーティーの仕組みがあります。

「group chat」専用のボタンはありません。2人目のキャラクターを追加した時点で、そのチャットがグループチャットになります。グループチャットは、**Folder**(フォルダー、再利用できるキャラクターの一覧を保存したもの)とも、**Chat Branch**(チャットの分岐、1つのチャットの別バージョン)とも違います。

## グループチャットを作る

1. **Chats**(チャット)パネルで使いたいモードのタブを開き、**Add**(追加、**+**ボタン)をクリックします。
2. 設定ウィザードが開きます。**Persona & Characters**(ペルソナとキャラクター)ステップでキャラクター欄をクリックします。検索とフォルダーのある選択ウィンドウが開きます。
3. 2人以上のキャラクターをクリックして追加します。
4. ウィザードを完了すると、チャットが開きます。

Conversationでは、選択欄の上に**Who do you want to message?**(誰にメッセージを送りますか?)と表示され、2人目のキャラクターを選ぶと**Group Chat · N members**に変わります。チャットの名前を変更しない場合、Marinaraはキャラクター名から「Alice, Bob, Carol」のような名前を付けます。

キャラクターの人数に決まった上限はありません。ただし人数が増えるほどプロンプトは長くなり、返信1回あたりの費用も上がります。そのシーンに必要なキャラクターだけを追加してください。

フォルダーをまとめて追加するには、選択画面のフォルダーの行にある**Add all**(すべて追加)をクリックします。すでにチャットにいるキャラクターは追加されません。[キャラクターライブラリーの整理](../characters/library-organization.md)を参照してください。**Random**の行(表示は**Dice pick**)は、まだチャットにいないキャラクターを1人ランダムに追加します。

## メンバーを管理する

**Chat Settings**(チャット設定)を開き、**Characters**セクションを探します。このセクションはGame Modeにはありません。各メンバーの行には、アバター、名前、ドラッグハンドル、目のアイコン、ゴミ箱アイコンが並びます。

| したいこと | 操作 |
| --- | --- |
| キャラクターを追加する | **Add Character**をクリックして検索します。 |
| フォルダーを追加する | **Add Character**をクリックし、フォルダーの行にある**Add all**をクリックします。 |
| 複数をまとめて変更する | **Add Character**をクリックします。すでにチャットにいるメンバーにはチェックが入っています。名前をクリックすると、追加したり外したりできます。 |
| メンバーのカード全体を開く | メンバーの名前(**Open character card**)をクリックします。**Chat Settings**が閉じ、カードが開きます。 |
| キャラクターを外す | ゴミ箱アイコン(**Remove from chat**)をクリックします。 |
| 並べ替える | ハンドル(**Drag to reorder**)をドラッグします。**Sequential**の順番では、この順にキャラクターが返信します。 |
| 一時的にオフにする | 目(**Disable in chat**)をクリックします。もう一度クリックするとオンに戻ります(**Enable in chat**)。 |

無効にしたキャラクターは一覧に残りますが、どの返信にも加わりません。カードはモデルに送られず、発言者として選ばれることもありません。全員を無効にすると、返信が空にならないよう、Marinaraは全員を有効として扱います。この設定はチャットごとに保存され、ほかのチャットには影響しません。MergedのRoleplayグループでは、[アクティブなキャラクターの自動化](#automate-active-characters-merged-only)で自動的に設定できます。

<a id="choose-who-speaks"></a>

## 発言者を決める

**Chat Settings → Group Chat**(チャット設定 → グループチャット)を開きます。このセクションは、チャットにキャラクターが2人以上いるときだけ表示されます。どちらのモードでも、同じ**Mode**(モード)トグルを使います。

- 1回の返信で全キャラクターを演じます。Roleplayでは**Merged (Narrator)**、Conversationでは**Grouped**です。これがデフォルトです。Roleplayでは、ナレーターはシーンを描写する語り手で、同じ返信の一部です。
- **Individual**は、キャラクターごとに別々の返信を生成します。

モードを切り替えても、保存済みの返信の文章は変わりません。Roleplayでは、**Merged (Narrator)**の返信は、**Individual**に切り替えたあともナレーターの返信のままです。チャットでも、エクスポートでも、モデルが読む内容でも同じです。バージョン2.5.2より前のMergedの返信には、ナレーターが話したという記録がありません。そのため、**Individual**では最初のキャラクターの名前で表示されます。チャットが**Merged (Narrator)**のあいだは、**Individual**でキャラクターが書いたものも含めて、すべての返信がナレーターのものとして表示されます。返信を1件だけ直すには、[Change speaker](messages.md#change-who-said-a-message)(発言者を変更)を使います。

Conversationで**Individual**に切り替えると、**Individual replies can use many tokens**という警告が表示されます。返信するキャラクターごとに別々のモデルリクエストを使うため、Autonomous Messagingを使う大きなグループではトークンをすぐに消費します。

### Color Dialogues(Roleplay、Merged時のみ)

**Color Dialogues**(セリフの色分け)は、デフォルトでオフです。オンにすると、各キャラクターのセリフに、Character Editorの**Colors**セクションで設定したそのキャラクター独自の色が使われます。Conversationのグループでは、セリフは発言者ごとに自動で色分けされ、トグルはありません。

<a id="response-order-individual-only"></a>

### Response Order(Individual時のみ)

**Mode**が**Individual**のときは、**Response Order**(応答順)が表示されます。デフォルトは**Sequential**です。

| 順番 | 動作 |
| --- | --- |
| **Sequential** | **Characters**一覧の順に、キャラクターが順番に返信します。Conversationでは、オフラインのキャラクターは飛ばされます。 |
| **Smart** | 短い非表示のモデル呼び出しで、次に返信するキャラクターを選びます。たいていは1人です。メッセージに`@Alice`のようなメンションを書くと、そちらが優先されます。Conversationでは、会話の流れ、スケジュール上の状態、発言頻度をもとに選びます。 |
| **Manual** | 誰も自分からは返信しません。Roleplayでは、**Trigger Response**の選択メニューを使います。Conversationでは、1人以上のキャラクターに`@mention`するか、選択メニューを使います。 |

**Smart**では、モデルが複数のキャラクターを順番待ちに並べることがあります。すぐに返信するのは最初の1人だけです。順番待ちの次のキャラクターに生成させるには、**Trigger Response**の選択メニューを使うか、空のメッセージを送ってください。

[Decisionモデル](../connections/decision-models.md)を選んでいる場合は、その下にある**Also use it to pick who speaks when Response Order is Smart**(Smart応答順の発言者選択にも使用)をオンにできます。すると、Smart順序は候補ごとに「はい/いいえ」のスコアを求めます。

- 質問には、共通の直近5件のメッセージと、各候補の名前、状態、活動、発言頻度、短い性格の抜粋を含む一覧を使います。ホスト型のサービスにも、この一覧が送られます。[モデルが受け取る情報](../connections/decision-models.md#what-the-model-sees)を参照してください。
- 速度と費用は、モデルと候補の数によって変わります。
- Roleplayでは、Marinaraが最も可能性の高い発言者を選びます。Conversationでは、答える理由のある全員が、可能性の高い順に返信します。直前に話したキャラクターは、ほかに答える理由のある人がいれば順番を待ちます。
- Decisionモデルが答えない場合、Smart順序は通常のモデル呼び出しを行います。

Roleplayの**Individual**モードで順序が**Smart**または**Manual**の場合、選択メニューの最初の項目は、人物のアイコンが付いた**Smart**です。その1回の返信について、次の発言者をモデルに選ばせます。保存した順序は変わりません。

### 返信を手動で指示する

**Trigger Response**の選択メニューで発言者を選びます。コンピューターでもスマートフォンでも、**Send**の横にあるボタンで、ラベルは**Trigger character response**です。メッセージで発言者を指定するには、`@`に続けてキャラクター名を入力します。候補の一覧が表示されます。

<a id="more-individual-settings"></a>

### そのほかのIndividualの設定

- **Add Turn To Prompt**は、デフォルトでオンです。どのキャラクターが返信するかを示す短い指示を追加します。
- **Name Prefix History**(Roleplayのみ)は、デフォルトでオフです。過去のメッセージに発言者名を付ける方法を変えます。誰が何を言ったかをキャラクターが取り違え続ける場合以外は、オフのままにしてください。
- **Others' Public Faces**(他のキャラクターの表向きの情報、Roleplayのみ)は、デフォルトでオフです。各キャラクターに渡るのは自分のカードだけなので、ほかのキャラクターについてはチャットで起きたことからしか知りません。オンにすると、各ターンにほかのアクティブなキャラクターの**Public Face**(表向きの情報)の内容が追加されます。秘密を除き、その場の誰でも知り得る情報です。Public Faceが空のキャラクターや、非アクティブなキャラクターは対象外です。Marinaraはこのテキストを最初のシステムメッセージの直後に追加します。プリセットに**Others' Public Faces**マーカーがあれば、その位置に追加します。書き方は[性格と物語](../characters/creating-and-editing-characters.md#personality--story)を参照してください。マーカーについては[プリセット](../prompts/presets.md)を参照してください。

RoleplayのIndividualモードでは、各キャラクターのターンで送られるキャラクターカードは、そのキャラクター自身のものだけです。そのカードのExample Dialogue、Depth Prompt、Post-History Instructionsも一緒に送られます。そのキャラクターに適用されるロアブックのエントリー、Author's Note、プリセットのセクションは、ほかのキャラクターについて書かれていても、削られずにそのまま送られます。全キャラクターに知っておいてほしいことは、これらに書いてください。ほかのメンバーのカードをキャラクターたちに渡すには、そのメンバーのカードIDマクロをプリセットのセクションに入れます。これにはプロンプトプリセットを使うチャットが必要です。[IDでほかのカードを参照する](../prompts/macros.md#reference-another-card-by-its-id)を参照してください。

ConversationのIndividualモードでは、各ターンでさらに、ほかのキャラクターのものと示されたテキストも省かれます。たとえば`<Bob>`タグで囲んだロアブックのエントリーや、ほかのキャラクターのカードのテキストのコピーです。

<a id="chat-scenario-override-roleplay"></a>

### Chat scenario override(Roleplay)

**Chat scenario override**(チャットのシナリオの上書き)は、グループ全体に共通のシナリオを1つ与えます。欄のテキストは、プロンプト内で各キャラクター自身のシナリオの代わりになります。欄が空なら、各シナリオはそのまま使われます。スイッチはありません。大きなウィンドウで編集するには、展開アイコン(**Expand editor**、タイトルは**Chat scenario override**)をクリックします。このテキストはこのチャットだけに適用され、設定プロファイルには保存されません。

キャラクターが1人のRoleplayチャットでは、同じ欄が**Chat Settings → Chat scenario override**にあります。カードを変更せずに、同じキャラクターを別の状況で使いたいときに使います。

### Character Exchanges(Conversation)

Conversationのグループチャットでは、**Character Exchanges**(キャラクター同士の会話、**Chat Settings → Autonomous Messaging**(チャット設定 → 自律メッセージ))を使うと、キャラクターがユーザーだけでなく互いにも話せます。デフォルトではオフです。[グループのキャラクター同士を会話させる](../conversation/schedules.md#let-group-characters-talk-to-each-other)を参照してください。

## 設定とデフォルト

| 設定 | 場所 | デフォルト |
| --- | --- | --- |
| **Mode** | Group Chatセクション | Roleplayでは**Merged (Narrator)**、Conversationでは**Grouped** |
| **Color Dialogues** | Roleplay、Merged | オフ |
| **Automate active characters** | Roleplay、Merged | オフ |
| **Response Order** | Individual | Sequential |
| **Add Turn To Prompt** | Individual | オン |
| **Name Prefix History** | Roleplay、Individual | オフ |
| **Others' Public Faces** | Roleplay、Individual | オフ |
| **Chat scenario override** | Roleplay | 空 |
| **Character Exchanges** | Conversation、Autonomous Messaging | オフ |

設定プロファイルには、**Chat scenario override**と自動化のピン留めを除き、これらが保存されます。[設定プロファイル](settings-profiles.md)を参照してください。

## リファレンス

<a id="automate-active-characters-merged-only"></a>

<a id="automate-active-characters-roleplay-merged-only"></a>

### Automate active characters(Merged時のみ)

Mergedモードでは、アクティブなキャラクター全員のカードが、返信のたびにプロンプトに入ります。Roleplayでは、**Automate active characters**(アクティブなキャラクターを自動化)がカードのオンとオフを代わりに切り替えるため、出演者が多くてもコンテキストがいっぱいになりません。選択肢は3つで、デフォルトは**Off**(オフ)です。

| 選択肢 | 動作 |
| --- | --- |
| **Off** | 目のトグルで、誰をアクティブにするかを自分で選びます。 |
| **Decision model** | 返信のたびにその前に、[Decisionモデル](../connections/decision-models.md)がキャラクターごとに「はい/いいえ」の質問に1つずつ答えます。そのキャラクターは、返信が続くシーンにいるか、またはこれから登場するか、という質問です。話題に出ただけ、思い出されただけのキャラクターはオフのままです。 |
| **Character Tracker** | [Character Tracker](../agents/built-in-agents.md#character-tracker)が直近の返信で記録した登場キャラクターをもとに、誰をアクティブにするかが決まります。追加のモデル呼び出しは不要ですが、1ターン遅れて反映されます。今登場したキャラクターは、次の返信でオンになります。 |

設定の下のヒントは、足りないものがあるときに知らせます。Decisionモデルが選ばれていない場合、このチャットでCharacter Trackerがオフの場合、またはトラッカーが手動で実行される設定の場合です。手動の場合、一覧が変わるのは実行したあとだけです。

- **ピン留め。** 自動化がオンの間、各キャラクターの行で、目の左にピンが表示されます。クリックすると、そのキャラクターを現在の状態(オンまたはオフ)のままピン留めし、自動化によってその状態が変わらなくなります。目を手動で切り替えたキャラクターも、ピン留めされます。もう一度ピンをクリックすると解除されます。自動化を**Off**にすると、すべてのピン留めが解除されます。
- **ナレーターはアクティブのままです。** 指定したナレーターがオフになることはありません。
- **回答がなければ一覧は維持されます。** **Decision model**モードでモデルが回答しなかった場合は、あればCharacter Trackerの直近のシーンが使われます。先に思考するモデルの場合(**Also gate agents that run before the reply**(返信前に実行するエージェントも判定)がオンのときを除く)や、Decisionモデルの入力に収まらないほど出演者が多い場合も同じです。どちらからも回答がなければ、一覧はそのままです。
- **少なくとも1人はアクティブのままです。** 全員をオフにしてしまう結果は適用されません。
- **Character Activityエージェントが優先されます。** 結果の種類に**Character Activity**を使うカスタムエージェントがあるチャットでは、そのエージェントが誰をアクティブにするかを管理します。

Character Trackerは、キャラクターごとに独自の名前を書き込みます。Marinaraはその名前を、カードのID、名前、カードの**Basics**(基本情報)セクションにある**Other names**(別名)の順に照合して、カードと対応付けます。チャットのキャラクターが1人も含まれないトラッカーの一覧では、現在の一覧が維持されます。自動化は、返信、スワイプ、再生成のたびにその前に実行され、**Continue**とImpersonateでは実行されません。この設定は設定プロファイルに保存されます。ピン留めは現在のチャットだけに適用されます。

## 関連ガイド

- [Conversationモード: はじめに](../conversation/getting-started.md): 自律メッセージとスケジュール。
- [キャラクターライブラリーの整理](../characters/library-organization.md): まとめて追加するためのフォルダーを作ります。
- [Chat Settingsの概要](chat-settings.md): **Characters**と**Group Chat**のセクション。
- [判定モデル](../connections/decision-models.md): **Automate active characters**を支えるモデル。
