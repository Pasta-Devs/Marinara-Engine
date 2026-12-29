# Chat settingsの概要

**Chat settings**(チャット設定)は、開いているチャットのオプションをまとめたパネルです。モデル、キャラクター、エージェント、検索、要約、分岐、ギャラリーを扱います。ほとんどの設定は、そのチャットだけに属します。

<a id="opening-chat-settings"></a>

## Chat settingsを開く

1. チャットを開きます。
2. **Chat settings**ボタン(スライダーのアイコン)をタップします。パネルが開きます。スマートフォンでは、**Help**(ヘルプ、**?**)でアイコンを説明するガイドを表示できます。
3. セクションのタイトルをタップすると開きます。タイトルをもう一度タップすると折りたたまれます。

Chat settingsは、チャットを作成すると自動で開きます。閉じるには、パネルの**X**をタップするか、スライダーボタンをもう一度タップしてください。

スマートフォンではボタンがチャットの上に浮かび、好きな場所にドラッグできます。上部バーの**More**ボタンの隣に置くには、**Settings → Appearance → App style**で**Chat settings in the top bar**をオンにしてください。

コンピューターでは、スライダーボタンは最初はチャットの右上にあります。Tracker panelを右側に表示している場合は、最初はそのパネルの左にあります。Tracker panelは、Roleplayのサイドパネルです。エージェント(返信と並行して動く補助機能)が追跡している内容、たとえばシーンにいるキャラクターを表示します。

スライダーボタンは、使いやすい場所へドラッグできます。ドラッグ中は、近くのチャットボタンに位置がそろいます。コンピューターでは<kbd>Alt</kbd>を押したままにすると、自由に配置できます。位置はチャットごとに記憶されます。ボタンの小さな点は、エージェントが動作中であることを示します。Advanced memory recallを使うRoleplayチャットで、反対側の角に点滅しない点が表示されている場合は、一部のシーンの記憶に対応が必要です。[記憶の問題を直す](../agents/advanced-memory.md#fixing-memory-problems)を参照してください。

初めてチャットを開くと、ボタンとウィンドウの配置方法を紹介する短い動画が表示されます。**Got it**(わかりました)をクリックしてください。ほかのチャットでも、ページを再読み込みした後も、閉じたままになります。1つのチャットでレイアウトのヒントを非表示のままにするには、ヒントの横の**X**(**Hide these tips for this chat**(このチャットのヒントを非表示))をクリックします。

## 設定を探す

Chat settingsの上部にある検索欄では、セクションとその中の設定を探せます。閉じているセクションの中も探せます。

1. **Search settings…**(設定を検索…)に、`recollections`のようにいくつかの語を入力します。
2. 結果を選びます。各結果の下には、その設定があるセクションが表示されます。

表示される内容: セクションが開き、Chat settingsがその設定までスクロールして、枠線が少しの間その設定を示します。オフになっているスイッチのせいで設定が隠れている場合は、枠線がそのスイッチを示し、どのスイッチをオンにすればよいかがメモで表示されます。検索で設定が変わることはありません。

キーボードでは、<kbd>↓</kbd>を押して結果に移り、<kbd>Enter</kbd>で選びます。<kbd>Esc</kbd>を押すと検索がクリアされます。

## セクションをQuick accessに置いておく

1. セクション名の横にあるピンをクリックします。たとえば**Pin Translation to Quick access**(TranslationをQuick accessにピン留め)です。
2. そのセクションが、検索欄の下にボタンとして表示されます。クリックすると、そのセクションが開きます。

順番を変えたりセクションを外したりするには、ボタンの横の**Edit**(編集)をクリックし、矢印か**X**を使います。終わったら**Done**(完了)をクリックします。Quick accessはほかの設定と一緒に保存されるので、ページを再読み込みしても残ります。各チャットには、ピン留めしたセクションのうち、そのチャットにあるものだけが表示されます。

## セクションの一覧

表示されるセクションは、チャットのモードによって変わります。**Impersonate**セクションについては、[ガイド付き生成とImpersonate](guided-and-impersonate.md)で説明しています。

- 設定プロファイルのバー: チャットの設定のまとまりを適用または保存します。[設定プロファイル](settings-profiles.md)を参照してください。(Conversation、Roleplay)
- **Search messages**(メッセージ検索): 語句、または`#`とメッセージ番号でメッセージを探します。**Bookmarks**と**Trash**タブには、ブックマークしたメッセージと削除したメッセージが並びます。(Game以外)
- **Chat name**(チャット名): チャット一覧に表示される名前です。クリックすると名前を変更できます。モデルには一切送られません。
- **Chat branches**(チャットの分岐): 分岐の切り替え、名前変更、エクスポート、インポートができます。[チャットの分岐](branches.md)を参照してください。
- **Connection**(接続): このチャットで返信するモデルです。下記を参照してください。
- **Card field alternatives**(カード項目の代替): このチャットで使うカード項目の代替版を選びます。[選んだチャットで項目の代替版を使う](../characters/creating-and-editing-characters.md#use-an-alternative-field-in-selected-chats)を参照してください。
- **Prompt preset**(プロンプトプリセット): このチャットで使う、保存済みのプロンプト構成です。ゲームでは、物語のスタイル、暴力表現、コンテンツの制限、レーティングのガイドラインも含まれます。[ゲーム中の変更](../game/story-settings.md#change-them-during-a-game)を参照してください。
- **Preset variables**(プリセットの変数): このチャットのプロンプトプリセットの変数を選びます。[プリセットの変数](../prompts/preset-variables.md)を参照してください。(プリセットに変数があるRoleplay。)
- **Advanced parameters**(詳細パラメーター): temperatureなどの生成設定を、このチャットだけ上書きします。[生成パラメーター](../prompts/generation-parameters.md)を参照してください。
- **Persona**(ペルソナ): 自分が演じる人物です。[チャットで使うペルソナの選択](../characters/choosing-your-persona.md)を参照してください。(Conversation、Roleplay)
- **Characters**(キャラクター): チャットに登場するキャラクターです。(Conversation、Roleplay)
- **Wardrobe**(ワードローブ): このチャットで各キャラクターとペルソナが着用する衣装と姿です。各アイテムのメニューに説明が表示されます。衣装を選んでいないとカードのデフォルトの衣装を着用し、メニューには**Default (name)**(デフォルト)と表示されます。**None**(なし)で外します。独自の文章を持つ姿を選ぶと、デフォルトの衣装も外れます。デフォルトは固有の名前でも並び、そこで選ぶと、チャット履歴の後のリマインダーを含む通常の衣装として、どの姿の上にも重ねて着用します。着用中のアイテムの横の展開ボタンで全体を表示し、**Edit in card**(カードで編集)でカードのそのアイテムを開きます。[ワードローブ: 衣装と変身](../characters/wardrobe.md#wear-an-item-in-a-chat)を参照してください。(チャットのカードにワードローブがあるときだけ表示されます。)
- **Ruleset**(ルールセット): 卓上ルールセットでチャットを遊びます。ダイス判定とキャラクターシートを使います。[Roleplay: ルールセットで遊ぶ](../roleplay/rulesets.md)を参照してください。(Roleplay)
- **Party**(パーティー): **Persona**と**Characters**の代わりに、両方を1か所にまとめたものです。(Game)
- **Group chat**(グループチャット): グループで誰が発言するかを決めます。[グループチャット](group-chats.md)を参照してください。(キャラクターが2人以上いるチャット)
- **Chat scenario override**(チャットのシナリオの上書き): キャラクターのシナリオの代わりに、このチャット専用のシナリオを使います。[Chat scenario override](group-chats.md#chat-scenario-override-roleplay)を参照してください。(キャラクターが1人のRoleplay。グループでは、この欄は**Group chat**にあります)
- **Scoped regex scripts**(範囲限定の正規表現スクリプト): キャラクターに属する正規表現スクリプトを、チャットごとに制御します。[正規表現スクリプト](../extending/regex-scripts.md#the-per-chat-scoped-regex-scripts-setting)を参照してください。(チャットのキャラクターが範囲限定のスクリプトを持つ場合にだけ表示)
- **Chat variables**(チャット変数): `{{name}}`で再利用する、名前付きのテキストです。下記を参照してください。
- **Connected chats**(接続チャット): チャットを別のチャットにつなぎます。[接続チャット](connected-chats.md)を参照してください。
- **Lorebooks**(ロアブック): 世界の設定を結び付けます。[ロアブックの概要](../lorebooks/overview.md)を参照してください。
- **Chat summary**(チャットの要約): 要約を確認、作成します。[Memory recallとチャットの要約](../agents/memory.md#chat-summary-roleplay)を参照してください。(要約を使える場合)
- **Active context**(有効なコンテキスト): このチャットで有効なロアブック、Chat summaryのエントリー、その他のコンテキストを表示します。[トークン予算と再帰](../lorebooks/token-budgets.md#seeing-skipped-entries-in-active-context)と[返信に使われた要約を確認する](../agents/memory.md#see-which-summaries-a-reply-used)を参照してください。
- **Agents**(エージェント): 補助機能をオンにします。[エージェント: チャットを支えるAIヘルパー](../agents/agents-overview.md)を参照してください。
- **Agent activity**(エージェントの動作): エージェントが行ったことを表示します。トラッカーの再実行、エージェントの再試行や停止、トラッカーの消去ができます。[エージェントの動作](../roleplay/getting-started.md#agent-activity)を参照してください。(Roleplayで、エージェントまたはAdvanced memoryがオンの場合)
- **Author's notes**(作者ノート): モデルが毎ターン読むメモです。[Author's notes](../roleplay/getting-started.md#authors-notes)を参照してください。(Roleplay)
- **Background**(背景): チャットの背景画像です。(Roleplay、Game)
- **Gallery**(ギャラリー): チャットの画像と動画です。[シーン背景とギャラリー](../media/scene-backgrounds.md)を参照してください。
- **Widgets**(ウィジェット): ゲームに表示するHUDウィジェットを選びます。(Game)
- **Combat style**(戦闘スタイル)と**Icon packs**(アイコンパック): 戦闘の進め方と、このゲームのアイコンに使う画像です。(Game。)
- **Scene instructions**(シーンの指示): シーンチャットの指示です。[シーン: Roleplayを枝分かれさせる](../roleplay/scenes.md)を参照してください。(シーンチャット。)
- **Impersonate**: `/impersonate`コマンドの設定です。(Roleplay)
- **Memory recall**(記憶の呼び出し): チャットの以前の部分を思い出します。[Memory recallとチャットの要約](../agents/memory.md)を参照してください。(Lite版にはありません)
- **Function calling**(関数呼び出し): このチャットで、モデルがツール(関数)を使えるようにします。
- **Translation**(翻訳): メッセージの自動翻訳です。[メッセージの翻訳](../integrations/message-translation.md)を参照してください。

Conversationのチャットには、Autonomous messaging(キャラクターから先にメッセージを送る機能)、Commands(キャラクターが自分から行う操作)、**Automatic summarization**(自動要約)のセクションもあります。これらは[Conversationモード: はじめに](../conversation/getting-started.md)で説明しています。

## チャットのモデルを選ぶ

**Connection**(接続)セクションでは、このチャットで返信するモデルを選びます。選んだモデルが変わるのは、このチャットだけです。

1. **Chat settings**を開き、**Connection**セクションを開きます。
2. **Model**(モデル)欄をタップします。現在のモデルが表示されています。
3. チャットが**Main**(メイン)に従っているかどうかを確認します。Mainとは、**Connections**(接続)で設定したデフォルトのモデルです。
4. モデルを選びます。選択画面は、チャット入力欄のモデルボタンと同じです。画面に余裕があれば現在のモデルが一番上に表示され、その下に星付きのモデルと最近使ったモデルが並びます。モデルとアカウントをまとめて検索するか、アカウントをクリックしてそのモデルを表示します。一覧が長い場合は、最初は折りたたまれていて、**Browse all N models**(N個のモデルをすべて参照)が表示されます。

**Follow Main**(メインに従う)は、チャット独自の選択を解除します。そのため、Mainを変えるとこのチャットのモデルも変わります。**Shuffle**(シャッフル)は、返信ごとにプールから別のモデルを選びます。[Shuffle](../connections/organizing-connections.md#shuffle)を参照してください。アカウントにキーが必要な場合やオフになっている場合は、そのモデルを選ぶと、問題を直せる場所に移動します。アカウントを追加するには、[AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)を参照してください。

## チャット変数を使う

チャット変数とは、テキストに付ける名前です。たとえば、`char1`という変数を値`Mary`で追加し、メッセージに`{{char1}} walks in.`と書くと、モデルは「Mary walks in.」と読みます。

1. **Chat settings**を開き、**Chat variables**(チャット変数)セクションを開きます。
2. **Add variable**(変数を追加)をタップし、行の**name**(名前)と**value**(値)を入力します。
3. <kbd>Enter</kbd>を押すか、欄の外をクリックすると保存されます。ゴミ箱ボタンで変数を削除できます。

メッセージには入力したタグがそのまま表示され、モデルだけが値を見ます。名前のルールや`{{setvar}}`との関係については、[チャット変数](../prompts/macros.md#chat-variables)を参照してください。

変数が多いときは、**Search and edit all in the State editor**(State editorですべて検索・編集)をクリックします。すべての変数が一覧で表示され、検索、編集、JSONでのまとめて貼り付け、保存前の変更の確認ができます。[State editor](../roleplay/hud-and-trackers.md#the-state-editor)を参照してください。

## 設定プロファイル

設定プロファイルとは、チャットの設定をまとめて保存し、ほかのチャットに適用できるようにしたものです。プロファイルのバーはパネルの上部にあり、Gameでは表示されません。保存、適用、インポート、エクスポート、デフォルトの選択については、[設定プロファイル](settings-profiles.md)で説明しています。

## Help、トラッカー、Reset view

これらのボタンはタイトルバーにあります。

- **Help**(ヘルプ、**?**)は、チャットの操作を説明するラベルを表示します。スマートフォンでは、先にChat settingsを閉じます。非表示にするには、**Settings → General → App behavior → Chat Help button**(設定 → 一般 → アプリの動作 → チャットのヘルプボタン)をオフにします。
- **Reset view**(表示をリセット、円形の矢印)は、確認を求めたうえで、このチャットの初期レイアウトを復元します。[チャットごとに保存されるレイアウト](windows-and-layouts.md#each-chat-keeps-its-own-layout)を参照してください。
- **Favorite layout**(お気に入りレイアウト、星)は、この配置を新しいチャット用に保存します。[新しいチャットのレイアウトを選ぶ](windows-and-layouts.md#choose-a-layout-for-new-chats)を参照してください。
- **Tracker panel**(トラッカーパネル、サイコロ)は、エージェントまたはAdvanced memoryを使うRoleplayチャットで、パネルのオンとオフを切り替えます。コンピューターでは、チャットの横に開きます。スマートフォンやタブレットでは、移動できるボタンで開きます。**Settings → Appearance**(設定 → 外観)のTracker panelの設定も変わります。

Tracker panelを表示していない場合、コンピューターのトラッカーは[Trackersウィンドウ](../roleplay/hud-and-trackers.md#the-trackers-window)を使います。メッセージの横に十分な空きがなければ、小さな**Trackers**ボタンとして始まります。Tracker panelを再び表示するには、サイコロを使ってください。

## ウィンドウとレイアウト

<a id="popping-a-section-out-into-its-own-window"></a>
<a id="control-windows-and-their-buttons"></a>
<a id="choosing-a-layout-for-new-chats"></a>
<a id="moving-pinning-and-locking-the-window"></a>
<a id="each-chat-keeps-its-own-window-layout"></a>
<a id="the-phones-chat-tools-menu"></a>
<a id="changing-how-chat-windows-look"></a>

コンピューターでは、Chat settingsは[移動、サイズ変更、ピン留め、ロック](windows-and-layouts.md#move-pin-and-lock-a-chat-window)ができるウィンドウで、[どのセクションも独立したウィンドウに切り離せます](windows-and-layouts.md#pop-a-section-out-into-its-own-window)。[チャットごとにレイアウトを記憶し](windows-and-layouts.md#each-chat-keeps-its-own-layout)、**Reset view**の隣の星で、[新しいチャット用のお気に入りレイアウト](windows-and-layouts.md#choose-a-layout-for-new-chats)を保存できます。[ウィンドウ、パネル、レイアウト](windows-and-layouts.md)の[スマートフォンのチャットツールメニュー](windows-and-layouts.md#the-phones-chat-tools-menu)と[チャットウィンドウの外観を変える](windows-and-layouts.md#change-how-chat-windows-look)も参照してください。

## 関連ガイド

- [ウィンドウ、パネル、レイアウト](windows-and-layouts.md): チャットウィンドウの移動、ピン留め、切り離し、レイアウトの保存。
- [設定プロファイル](settings-profiles.md): チャット設定を保存し、ほかのチャットに適用します。
- [チャットの分岐](branches.md): **Chat branches**(チャットの分岐)セクション。
- [グループチャットとグループ会話](group-chats.md): **Group chat**(グループチャット)セクション。
- [ConversationとRoleplayまたはGameをつなぐ](connected-chats.md): **Connected chats**(接続されたチャット)セクション。
