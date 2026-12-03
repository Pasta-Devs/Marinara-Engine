# 設定の概要

**Settings**(設定)のどこに目的のコントロールがあるのかを調べ、**General**タブを設定し、設定がデバイス間で同期する仕組みを学びます。

## Settingsパネルと6つのタブ

上部バーの歯車アイコンから**Settings**を開きます。パネルの上部にある**Search settings**ボックスで、名前から設定を探せます。`delete`、`streaming`、`quotes`のような語句を入力すると、Marinaraが該当するセクションまで移動します。画面の言語での名前でも英語の名前でも一致します。

パネルには6つのタブがあります。各タブには、それぞれのセクションがあります。

### やりたいこと

| やりたいこと | 移動先 |
| --- | --- |
| 言語を変える | **Settings → General → App Behavior → Language** |
| 文字を大きくする | **Settings → Appearance → App → Text & Scale** |
| テーマや色を変える | **Settings → Appearance → App → App Style** |
| 通知音を設定する | **Settings → General → Notifications** |
| 削除の確認を止める | **Settings → General → App Behavior** |
| クイック返信を追加する | **Settings → General → Input & Editing** |
| バックアップを取る | **Settings → Advanced → Backup & Export** |
| データを削除する | **Settings → Advanced → Danger Zone** |
| Marinaraをアップデートする | **Settings → Advanced → Updates** |

### 各タブの内容

**General**(このガイド)

- **App Behavior**(**Search and Professor Mari settings**の行を含む)
- **Notifications**
- **Responses**
- **Input & Editing**
- **Text Rules**
- **Game Playback**

**Appearance**には4つのボタンがあります。[外観の設定](../appearance/appearance-settings.md)を参照してください。

- **App**: **App Style**、**Text & Scale**、**Atmosphere**、**Backgrounds**
- **Conversation**: **Conversation Display**、**Conversation Theme**
- **Roleplay**: **Tracker Panel**、**Roleplay Presentation**
- **Game**: **Game Presentation**

**Generations**には、**Overall Generations**、**Image Generation**、**Video Generation**、**Prompt Overrides**があります。Illustratorエージェントをインストールするまで、このタブにはダウンロードを促す表示だけが出ます。[スタイルプロファイル](../media/style-profiles.md)と[シーン動画](../media/scene-video.md)を参照してください。

**Addons**には、拡張機能の変更履歴、**Personal Extensions**、**External Extensions**(解放した場合のみ)、**Theme Library**があります。[個人用拡張機能](../extending/personal-extensions.md)と[カスタムCSSテーマ](../appearance/custom-css-themes.md)を参照してください。

**Imports**には、**Profile & Marinara**、**SillyTavern Import**、**Game Assets**があります。[Marinaraのバックアップと復元](../data/backup-and-restore.md)と[SillyTavernからのインポート](../data/importing-from-sillytavern.md)を参照してください。

**Advanced**には、次のセクションが、この順序で並びます。[Advancedタブ](#the-advanced-tab)を参照してください。

- **Multiplayer WIP**
- **Access**
- **Admin Access**
- **Features**
- **Updates**
- **Support Diagnostics**
- **Request timeouts**
- **Parameters**
- **Message Tools**
- **Backup & Export**
- **Storage Optimization**
- **Danger Zone**

<a id="float-a-panel-beside-your-work-computer"></a>

### 作業画面の横にパネルを浮かべる(コンピューター)

Settings、**Characters**(キャラクター)、**Personas**(ペルソナ)、**Lorebooks**(ロアブック)、**Presets**(プリセット)は、それぞれ専用のウィンドウに浮かべられます。どれも同じ操作で、ここではSettingsを例にします。

Settingsはサイドバーで開きます。もっと広く使うには、ヘッダーにある**Float Settings**(Settingsをフローティング表示)をクリックします(ピクチャーインピクチャーのボタン)。このボタンは、アプリのウィンドウの幅が1024ピクセル以上で、アプリがスマートフォン用レイアウトでないときに表示されます。Settingsは専用のウィンドウで開きます。初回は画面の中央付近に、その後は最後に移動した場所に表示されます。数秒間、ヘッダーに**Drag and drop it**(ドラッグ&ドロップしてください)と表示されます。

サイドバーから直接引き出すこともできます。ヘッダーを強めにドラッグしてください。最初は引っかかり、そのあとポインターの下でウィンドウとして切り離されます。切り離される前に離すと、元の位置に戻ります。うっかり切り離したときは、引き始めた位置まで戻して離すか、サイドバーの端にドロップすると、サイドバーに戻ります。

上部バーのボタンからパネルを引き出すこともできます。ボタンを押し、そこから離れる向きに強めにドラッグしてください。最初はボタンがポインターを追って伸び、そのあと、パネルが以前どこにあったかに関係なく、ボタンから伸びてポインターの下でウィンドウになります。端にドロップすればドッキングできます。素早いスワイプはさらに遠くまで動かす必要があるため、上部バーをさっとなぞってもパネルは引き出されません。ボタンをクリックすれば、これまでどおりパネルを開閉できます。やめたいときは、ウィンドウをそのボタンの上に戻してドロップします。すぐでも、ウィンドウが開いている間なら後からでも構いません。閉じていたパネルは再び閉じ、サイドバーにあったパネルはサイドバーに戻ります。すでにフローティング表示だったパネルは、サイドバーに移ります。

- ヘッダーをドラッグすると移動します。端や角をドラッグすると、大きさを変えられます。フローティングのウィンドウは、サイドバーの上と同じように、ドッキングしたパネルの上を移動します。
- パネルをドラッグしている間、上部バーにあるそのパネル自身のボタンが光ります。ポインターをそのボタンに近づけると、より明るく光って揺れます(動きを減らす設定がオンのときは、より明るくなるだけです)。そこで離すと、パネルはサイドバーに戻ります。そのボタンから引き出したパネルは、代わりに上で説明したとおりに戻ります。そのボタンのすぐ横からドラッグを始めるときは、先にボタンから離れてください。
- 画面の左端か右端にドロップするとそこにドッキングし、アプリ側がパネルのための場所を空けます。内側の端をドラッグすると、幅を変えられます。上端にドロップすると、上部バーの下の画面全体に広がります。サイドバーが開いているときは、サイドバーまでです。もっと大きくしたいときは、端をサイドバーの上までドラッグします。どこに収まるかは枠線で示されます。端は、パネルがドッキングしていても画面の端です。[Prof. Mari](../home/professor-mari.md#float-her-beside-your-work-computer)が同じ側にドッキングしているときは、Mariがその端を保ち、Settingsはその隣にドッキングします。
- 幅の広いウィンドウでは、6つのタブが1行に並び、セクションは2列になります。Characters、Personas、Lorebooks、Presetsのリストでは、行が2列で表示され、とても広いウィンドウでは3列になります。
- 複数のパネルを同時に浮かべられます。ウィンドウをクリックすると前面に出ます。ドッキングしたパネルは、フローティングのウィンドウの下に置かれます。Prof. Mariは例外で、ドッキング中でもフローティングのウィンドウの上にとどまります。
- 画面の端ごとに、パネルは1つだけです。別のパネルがある端にパネルをドロップしたり、そこにドッキングしていたパネルを開いたりすると、もう一方のパネルは端から外れ、専用のウィンドウになります。Prof. Mariは端を保ち、パネルはその隣にドッキングします。
- ドッキングしたウィンドウは、上部バーのすべてのボタンのために常に余白を残します。ドッキングしたウィンドウはそこより広がらず、余白が残っていない端は暗いままなので、ウィンドウは離した場所にとどまります。あとで余白が足りなくなり、ドッキングしたウィンドウが最小の幅でも収まらなくなると(アプリのウィンドウが小さくなった、サイドバーが開いたなど)、最後にドッキングしたパネルが端から外れ、専用のウィンドウになります。
- 歯車アイコンと、Settingsへのリンクはすべて、最後に置いた場所にあるフローティングのウィンドウを開きます。ほかのパネルの上部バーのボタンも同様です。閉じるには、ウィンドウの中で<kbd>Esc</kbd>を押すか、**X**をクリックします。テキストが入った入力欄では<kbd>Esc</kbd>は入力欄が受け取るので、**X**をクリックするか、先に入力欄から出てください。
- サイドバーに戻すには、**Dock Settings back into the sidebar**(Settingsをサイドバーに戻す)をクリックします(同じボタンです)。**Settings → Appearance**の**Reset Appearance**(外観のリセット)は、すべてのパネルをこの状態にします。
- フローティング表示とドッキングをしても、作業中の状態は保たれます。検索、開いているフォルダー、スクロール位置はそのままです。
- 幅が1024ピクセル未満のウィンドウや、アプリがスマートフォン用レイアウトのときは、パネルはサイドバーで開きます。ウィンドウの幅が1024ピクセル以上に戻り、アプリがスマートフォン用レイアウトから出ると、再び浮かべられます。

## Generalタブ

**General**タブの各セクションは、**Settings → General**にあります。

| セクション | 制御する内容 |
| --- | --- |
| **App Behavior** | 言語、削除時の安全確認、表示と非表示のスイッチ、**Search and Professor Mari settings**の行。[App Behavior](#app-behavior)を参照してください。 |
| **Notifications** | 通知音、ブラウザーとAndroidの通知、ntfyによるプッシュ通知。[Notifications](#notifications)を参照してください。 |
| **Responses** | ストリーミング、トリミング、**Messages per page**。[メッセージの送信とストリーミング](../chats/sending-and-streaming.md)を参照してください。 |
| **Input & Editing** | **Send on Enter**、**Quick replies**、スワイプと編集のショートカット。[Input and Editing](#input-and-editing)を参照してください。 |
| **Text Rules** | チャットの文章の整形方法。[Text Rules](#text-rules)を参照してください。 |
| **Game Playback** | Game Modeでの読み進め方と画面移動。[Game Mode: はじめに](../game/getting-started.md)を参照してください。 |

### App Behavior

| 設定 | 働き |
| --- | --- |
| **Language** | 画面の表示言語を設定します。モデルへのプロンプトやチャットの内容は変わりません。まだ翻訳されていないテキストは英語で表示されます。アラビア語では右から左に読むレイアウトになります。デフォルトは英語です。 |
| **Documentation Language** | 組み込みのガイドの言語を設定します。下記を参照してください。デフォルトは英語です。 |
| **Confirm before deleting** | チャット、キャラクター、その他の項目を完全に削除する前に、Marinaraが確認します。デフォルトはオンです。 |
| **Hide chat Help button** | Conversation、Roleplay、Gameのチャットから**Help**ボタンを隠します。デフォルトはオフです。 |
| **Show Android status bar** | 時刻、バッテリー、通知アイコンをMarinaraの上に表示したままにします。Androidアプリでだけ働きます。デフォルトはオフです。 |
| **Achievements** | 実績を記録し、解除の通知、ホームのブックマーク、ウィジェットを表示します。[実績](../home/achievements.md)を参照してください。デフォルトはオンです。 |
| **Disable seasonal ME themes** | Marinaraの季節限定テーマをオフにします。デフォルトはオフです。 |
| **Music Player** | コンパクトなMusic Playerを表示します。**Agents → Agent Organizer**の**Music DJ**エージェントが必要で、インストールするまでグレー表示のままです。[Music DJ](../media/music.md)を参照してください。デフォルトはオンです。 |

**Search and Professor Mari settings**は、**App Behavior**の最下部にある行です。**Open**を選ぶと、Search、クイック回答、Professor Mariの設定ページに移動します。[Professor Mari](../home/professor-mari.md)を参照してください。

画面の表示言語は、アラビア語、簡体字中国語、英語、フランス語、ドイツ語、ヒンディー語、日本語、韓国語、ポーランド語、ブラジルポルトガル語、ロシア語、スペイン語です。翻訳を改善したい場合や言語を追加したい場合は、[UIのローカライズ](../development/localization.md)を参照してください。

**Documentation Language**では、英語は最初から入っています。別の言語を選んで**Download & Replace**をクリックします。Marinaraはその言語パックを一度だけダウンロードして、前のパックを削除します。そのため、ダウンロード済みの言語は1つだけです。まだ翻訳されていないガイドは、小さな`EN`バッジ付きで英語のまま開きます。ガイド検索は、選択中の言語で動作します。選んだ言語はアップデート後も引き継がれ、翻訳に変更があったパックは、アップデート後に再取得されます。ダウンロードしたガイドが失われたり壊れたりした場合は、**Fix documentation**ボタンが現れます。このボタンはパックを再ダウンロードします。ダウンロード元に接続できないときは、ガイドを英語に戻します。

### Notifications

Marinaraは、通知に標準の音を鳴らします。自分の音を使うには、次の手順に従います。

1. **Settings → General → Notifications**を開きます。
2. **Custom sound**をアップロードします。MP3、WAV、OGG、M4A、MP4、WebMのいずれかで、10 MBまでです。

この音は、このサーバーに接続しているすべてのデバイスで鳴ります。試聴、差し替え、削除ができます。ファイルを読み込めない場合、Marinaraは標準の音を鳴らします。このファイルは、バックアップとプロファイルのエクスポートに含まれます。

**Background Notifications**は、キャラクターが自分から送るConversationのメッセージが対象です。**Generation Completion Notifications**は、Conversation、Roleplay、Game Modeで自分から始めた返信が対象です。どちらも、Marinaraを開いていてもフォーカスが外れているときに動作します。メッセージの中身は表示しません。

#### Marinaraを閉じているときにスマートフォンで通知を受け取る

**Push notifications (ntfy)**(ntfyによるプッシュ通知)は、Marinaraのタブをすべて閉じ、Androidアプリも閉じているときでも、スマートフォンに届きます。通知は、自分のMarinaraサーバーがntfyを通じて送ります。ntfyは無料の通知サービスで、AndroidとiPhone向けのアプリがあります。

始める前に、スマートフォンにntfyアプリをインストールしてください。また、Marinaraを動かしているコンピューターでMarinaraを開くか、このデバイスに管理者用のシークレットを保存しておく必要があります。[リモートアクセス](../REMOTE_ACCESS.md)を参照してください。

1. **Settings → General → Notifications**(設定 → 一般 → 通知)を開き、**Send push notifications**(プッシュ通知を送信)をオンにします。Marinaraがランダムな**Topic**(トピック)を作ります。トピックとは、通知の送り先になる自分専用のチャンネルです。
2. スマートフォンで**Open in ntfy**(ntfyで開く)をクリックするか、**Copy**(コピー)をクリックしてntfyアプリでそのトピックを購読します。
3. **Send test notification**(テスト通知を送信)をクリックします。スマートフォンに「Marinara test notification」と表示されます。

何を通知するかは、2つのスイッチで選びます。

- **Messages characters send on their own**(キャラクターが自分から送るメッセージ): 何も送らなくてもキャラクターが書く、Conversationのメッセージです。どのデバイスでもMarinaraを開いていないあいだも、サーバーがこのメッセージを書きます。
- **Replies you started, when you closed Marinara before they finished**(完了前にMarinaraを閉じた、自分で始めた返信): 返信が保存される前にMarinaraを閉じたか、ページを離れた場合にだけ通知します。Marinaraを開いているあいだは、Marinara自身の通知が知らせます。

通知には、誰が書いたかと「Open Marinara to read it.」が表示されます。**Show a message preview**(メッセージのプレビューを表示)をオンにすると、その代わりに返信の冒頭を最大200文字まで送ります。通知をタップすると、**Address to open**(チャットを開くアドレス)でチャットが開きます。これは、通知をオンにしたときに使っていたアドレスです。スマートフォンから別のアドレスでMarinaraに接続する場合は、このアドレスを変更してください。

> **Note:** `ntfy.sh`では、通知のタイトルとプレビューが公開サーバーを経由するため、トピックを知っている人なら誰でも読めます。トピックが漏れた場合は、**New topic**(新しいトピック)をクリックしてください。すべてを自分のコンピューターの中にとどめるには、自分のntfyサーバーを動かし、そのアドレスを**ntfy server**(ntfyサーバー)に入力します。ローカルネットワーク上のサーバーでも使えます。

テストに失敗すると、Marinaraがその理由をメッセージで表示します。いちばん多い原因は、**ntfy server**のアドレスに、Marinaraのサーバーから接続できないことです。

### Input and Editing

**Settings → General → Input & Editing**の設定は次のとおりです。

| 設定 | 働き |
| --- | --- |
| **Send on Enter** | Enterキーを押したときに送信するモードを選びます。 |
| **Keep guidance after regenerating** | ガイド付きの再生成の後も、指示をメッセージ入力欄に残します。デフォルトでオンです。 |
| **Add CYOA choices to the message box instead of sending them** | クリックした選択肢をメッセージ入力欄に入れるので、送信する前に編集できます。 |
| **Quick replies** | 送信ボタンの横に、下書きを作る操作を追加します。[ガイド付き生成とImpersonate](../chats/guided-and-impersonate.md)を参照してください。 |
| **Speech-to-text microphone** | チャットの入力欄にマイクのボタンを表示します。 |
| **Intuitive swipe navigation** | 矢印キーや画面のスワイプで、スワイプ(1つのメッセージに残した複数の回答)を切り替えます。 |
| **Reroll past the newest swipe** | いちばん新しいスワイプの先へ進んだときに、新しい返信を生成します。 |
| **Up Arrow edits last message** | 入力欄が空の状態でUp Arrowを押すと、直前のメッセージを編集できます。 |
| **Double-click edits messages** | Roleplayのメッセージをダブルクリックすると編集できます。 |

**Responses**セクションには、**Enable streaming**、**Streaming speed**、**Trim incomplete sentences from the response**、**Add a new line before /continue text**(デフォルトでオン)、**Messages per page**があります。[メッセージの送信とストリーミング](../chats/sending-and-streaming.md)を参照してください。メッセージの操作については、[メッセージの操作](../chats/messages.md)を参照してください。

### Text Rules

これらのルールは、**Settings → General → Text Rules**で、チャットの文章の扱い方を変えます。**Bold dialogue in quotes**と**Convert LaTeX symbols**は見た目だけを変えるので、保存済みのメッセージは変わりません。**Quote style**は、入力して保存する文章の引用符を書き換えます。

| 設定 | 働き |
| --- | --- |
| **Bold dialogue in quotes** | 引用符で囲まれた文章を太字で表示します。デフォルトでオンです。 |
| **Convert LaTeX symbols** | LaTeXの数式コマンドを記号として表示します。コードはそのままです。デフォルトでオンです。 |
| **Quote style** | **Straight**はまっすぐな記号のままにします(デフォルト)。**Typographic**は、曲がった引用符とアポストロフィーに書き換えます。 |
| **Load images from other websites in messages** | ほかのWebサイトにある画像の扱いを決めます。デフォルトでオフです。 |

#### Bold dialogue in quotes

オンにすると、`"I missed you," she said.`の引用符の中の言葉が太字で表示されます。セリフの色だけを残して太字をやめたいときは、オフにします。

#### Convert LaTeX symbols

モデルによっては、数式をLaTeXのコマンドで書きます。オンにすると、`\rightarrow`、`\neq`、`\times`、`\alpha`が、`→`、`≠`、`×`、`α`として表示されます。

#### Load images from other websites in messages

オフのあいだは、メッセージ、挨拶メッセージ、カードのプレビューにあるほかのWebサイトの画像の代わりに、そのWebサイトの名前と**Load image**ボタンが表示されます。これで、メッセージが勝手にほかのサイトへ接続することはなくなります。**Load image**を選ぶと、その画像が表示されます。Marinaraは、その選択をすべてのデバイスで記憶します。すべての画像をすぐに表示するには、この設定をオンにします。ギャラリーの画像、アバター、スプライトなど、Marinaraに保存されている画像は、常に表示されます。

<a id="the-advanced-tab"></a>

## Advancedタブ

| セクション | 詳しい情報 |
| --- | --- |
| **Admin Access** | [リモートアクセス](../REMOTE_ACCESS.md) |
| **Features** | [機能スイッチ](../configuration/features.md) |
| **Updates** | [Marinara Engineのアップデート](../UPGRADING.md) |
| **Message Tools** | [Message Tools](#message-tools) |
| **Backup & Export** | [Marinaraのバックアップと復元](../data/backup-and-restore.md) |
| **Danger Zone** | [データの消去とリセット](../data/clearing-data.md) |

### Message Tools

これらのスイッチは、**Settings → Advanced → Message Tools**にあります。**Show context usage**と**Show "older messages not sent" note**を除いて、すべてデフォルトでオフです。

| スイッチ | 働き |
| --- | --- |
| **Show message timestamps** | メッセージごとに日付と時刻を表示します。 |
| **Show characters in Persona pickers** | ペルソナの選択画面に自分のキャラクターも並べるので、キャラクターになりきってプレイできます。 |
| **Show model name on messages** | 返信を書いたモデルの名前を表示します。 |
| **Show token usage on messages** | メッセージごとに、プロンプトと返信のトークン数を表示します。 |
| **Show context usage** | 最後に計測したリクエストで、コンテキストウィンドウがどれだけ埋まっていたかを、接続の切り替えメニューとGameのチャット設定に表示します。 |
| **Show message numbers** | メッセージごとに番号を表示します。 |
| **Show "older messages not sent" note** | 古いメッセージがプロンプトに収まらなかったときに、最新の返信の下に注記を表示します。途中で切れた返信や空の返信には、それぞれの注記が引き続き表示されます。 |
| **Guide swipes/regens with chat input** | 再生成のときに、入力欄の下書きを指示として使います。 |
| **Include reasoning in exports** | モデルの表に出ない思考を、チャットのエクスポートに含めます。 |
| **Include private notes in exports** | メッセージに付けた非公開のメモを、JSONLとテキストのエクスポートに含めます。記録を共有するときは、オフのままにしてください。 |
| **Debug mode** | サポート用に、モデルへ送ったデータをサーバーのコンソールに記録します。 |
| **Open Console**(コンソールを開く) | サーバーの最近のログを、移動できる読み取り専用ウィンドウに表示します。サーバーと同じコンピューターから、または**Admin Access**に管理者用のシークレットを保存したデバイスから使えます。プロンプトと応答を見るにはウィンドウ内で**Debug mode**をオンにし、すべてを記録するには`.env`に`LOG_LEVEL=debug`を設定します。コンピューターでは、ポップアウトボタンで別のブラウザーウィンドウに移し、Marinaraの横や別の画面に置けます。もう一度押すと元に戻ります。 |

詳しくは、[メッセージの操作](../chats/messages.md)、[ペルソナ](../characters/personas.md)、[1つのチャットで使うモデルを選ぶ](../connections/connecting-to-a-provider.md#choosing-a-model-for-one-chat)、[Peek Prompt](../chats/peek-prompt.md)、[ガイド付き生成とImpersonate](../chats/guided-and-impersonate.md)、[チャットのエクスポートとインポート](../chats/export-import.md)、[トラブルシューティング](../TROUBLESHOOTING.md)を参照してください。

## 設定がデバイス間で同期する仕組み

Marinaraはほとんどの設定をサーバーに保存します。そのため、ブラウザーやデバイスを変えても設定はついてきます。

1. **Settings**で設定を変更します。
2. 約1秒後に、Marinaraがその設定をサーバーに保存します。
3. 同じサーバーを開いた別のブラウザーが、その設定を読み込みます。

いちばん新しい変更が優先されます。変更の直後に2台目のデバイスでMarinaraを開くと、そちらの古いコピーが、変更内容を上書きすることがあります。デバイスを切り替える前に、少し待ってください。

同期しない設定が2つあります。**Settings → Appearance → Text & Scale**で、使うデバイスごとに設定し直してください。

- **Display Size**(画面のテキストの大きさ)
- **Chat Font Size**(チャットのテキストの大きさ)

[外観の設定](../appearance/appearance-settings.md)を参照してください。サーバーに接続できないときは、アプリは手元の設定で動き続け、次に変更したときに再送を試みます。

## 関連ガイド

- [外観の設定](../appearance/appearance-settings.md)
- [メッセージの操作](../chats/messages.md)
- [Marinaraがデータを保存する場所](../data/where-data-is-stored.md)
- [トラブルシューティング](../TROUBLESHOOTING.md)
