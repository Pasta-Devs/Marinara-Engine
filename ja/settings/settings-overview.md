# 設定の概要

**Settings**(設定)のどこに目的のコントロールがあるのかを調べ、**General**タブを設定し、設定がデバイス間で同期する仕組みを学びます。

## Settingsパネルと6つのタブ

上部バーの歯車アイコンから**Settings**を開きます。上部の**Search all settings**(すべての設定を検索)に`delete`、`streaming`、`quotes`などの語句を入力します。検索結果を選ぶと、その設定があるトピックが開きます。画面の表示言語と英語のどちらの名前でも探せます。

パネルには6つのタブがあります。タブ内のトピックを選ぶか、**All settings**(すべての設定)を選んですべてのセクションを表示します。

### やりたいこと

| やりたいこと | 移動先 |
| --- | --- |
| 言語を変える | **Settings → General → App behavior → Language** |
| 文字を大きくする | **Settings → Appearance → Text & scale** |
| テーマや色を変える | **Settings → Appearance → App style** |
| 通知音を設定する | **Settings → General → Notifications** |
| クイック返信を追加する | **Settings → General → Input & editing** |
| バックアップを取る | **Settings → Data → Backup & restore** |
| データを削除する | **Settings → Advanced → Danger zone** |
| Marinaraをアップデートする | **Settings → Advanced → Server & updates** |

### 各タブの内容

- **General**には、**App behavior**、**Search and Professor Mari**、**Notifications**、**Responses**、**Input & editing**があります。
- **Appearance**には、アプリのスタイル、テーマ、テキスト、各チャットモード、背景に関する9つのトピックがあります。[外観の設定](../appearance/appearance-settings.md)を参照してください。
- **Images & video**(画像と動画)には、**Overall generations**(生成全般)、**Style profiles**(スタイルプロファイル)、**Canvases**(キャンバス)、**Video generation**(動画生成)、**Prompt overrides**(プロンプトの上書き)があります。Illustratorをインストールしなくても使えます。
- **Addons**(アドオン)には、**Revision history**(変更履歴)と**Personal extensions**(個人用拡張機能)があります。ロックを解除すると**External extensions**(外部拡張機能)も表示されます。[個人用拡張機能](../extending/personal-extensions.md)を参照してください。
- **Data**(データ)には、**Backup & restore**(バックアップと復元)、**Game assets**(ゲームアセット)、**SillyTavern import**(SillyTavernからのインポート)、**Storage optimization**(保存領域の最適化)があります。[Marinaraのバックアップと復元](../data/backup-and-restore.md)を参照してください。
- **Advanced**では、アクセス、マルチプレイヤー、機能スイッチ、アップデート、診断、タイムアウト、パラメーター、メッセージツール、データの削除を扱います。[Advancedタブ](#the-advanced-tab)を参照してください。

<a id="float-a-panel-beside-your-work-computer"></a>

### 作業画面の横にパネルを浮かべる(コンピューター)

<a id="float-an-editor-over-the-chat-computer"></a>

コンピューターでは、Settingsのヘッダーにある**Float Settings**(Settingsをフローティング表示)(ピクチャーインピクチャーのボタン)をクリックすると、Settingsが独立したウィンドウで開き、移動、サイズ変更、画面端へのドッキングができます。ほかのパネルやエディターも同じように浮かべられます。[作業画面の横にパネルを浮かべる](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer)と[チャットの上にエディターを浮かべる](../chats/windows-and-layouts.md#float-an-editor-over-the-chat-computer)を参照してください。

## Generalタブ

**General**タブの各セクションは、**Settings → General**にあります。

| セクション | 制御する内容 |
| --- | --- |
| **App behavior** | 言語、チャットの**Help**ボタン、実績、**Music player**。[App behavior](#app-behavior)を参照してください。 |
| **Notifications** | 通知音、ブラウザーとAndroidの通知、ntfyによるプッシュ通知。[Notifications](#notifications)を参照してください。 |
| **Responses** | ストリーミング、トリミング、**Messages per page**。[メッセージの送信とストリーミング](../chats/sending-and-streaming.md)を参照してください。 |
| **Input & editing** | **Send on Enter**、**Quick replies**、スワイプと編集のショートカット。[Input and Editing](#input-and-editing)を参照してください。 |
| **Search and Professor Mari** | 検索、クイック回答、Mariの設定。SearchとMariからも直接開けます。 |

### App behavior

| 設定 | 働き |
| --- | --- |
| **Language** | 画面の表示言語を設定します。モデルへのプロンプトやチャットの内容は変わりません。まだ翻訳されていないテキストは英語で表示されます。アラビア語では右から左に読むレイアウトになります。新しくインストールしたときは、最初に言語を尋ねられます。デフォルトは英語です。 |
| **Documentation language** | 組み込みのガイドの言語を設定します。下記を参照してください。デフォルトは英語です。 |
| **Chat Help button** | Conversation、Roleplay、Gameのチャットに**Help**ボタンを表示します。デフォルトはオンです。 |
| **Show Android status bar** | 時刻、バッテリー、通知アイコンをMarinaraの上に表示したままにします。Androidアプリでだけ働きます。デフォルトはオフです。 |
| **Achievements** | 実績を記録し、解除の通知、ホームのブックマーク、ウィジェットを表示します。[実績](../home/achievements.md)を参照してください。デフォルトはオンです。 |
| **Music player** | コンパクトなMusic playerを表示します。**Agents → Agent organizer**の**Music DJ**または**Procedural Music**エージェントが必要で、どちらかをインストールするまでグレー表示のままです。[Music DJ](../media/music.md)を参照してください。デフォルトはオンです。 |

**General → Search and Professor Mari**を開くと、その場で設定を変更できます。SearchとMariの設定ボタンからも、それぞれのウィンドウで同じ項目を開けます。[Professor Mari](../home/professor-mari.md)を参照してください。

画面の表示言語は、アラビア語、簡体字中国語、英語、フランス語、ドイツ語、ヒンディー語、日本語、韓国語、ポーランド語、ブラジルポルトガル語、ロシア語、スペイン語です。翻訳を改善したい場合や言語を追加したい場合は、GitHubの[UIのローカライズ](https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/development/localization.md)を参照してください。

**Documentation language**では、英語は最初から入っています。別の言語を選んで**Download & replace**をクリックします。Marinaraはその言語パックを一度だけダウンロードして、前のパックを削除します。そのため、ダウンロード済みの言語は1つだけです。まだ翻訳されていないガイドは、小さな`EN`バッジ付きで英語のまま開きます。ガイド検索は、選択中の言語で動作します。選んだ言語はアップデート後も引き継がれ、翻訳に変更があったパックは、アップデート後に再取得されます。ダウンロードしたガイドが失われたり壊れたりした場合は、**Fix documentation**ボタンが現れます。このボタンはパックを再ダウンロードします。ダウンロード元に接続できないときは、ガイドを英語に戻します。

### Notifications

Marinaraは、通知に標準の音を鳴らします。自分の音を使うには、次の手順に従います。

1. **Settings → General → Notifications**を開きます。
2. **Reply sound**(返信音)にファイルをアップロードします。MP3、WAV、OGG、M4A、MP4、WebMのいずれかで、10 MBまでです。

この音は、このサーバーに接続しているすべてのデバイスで鳴ります。試聴、差し替え、削除ができます。ファイルを読み込めない場合、Marinaraは標準の音を鳴らします。このファイルは、バックアップとプロファイルのエクスポートに含まれます。

**System notifications**(システム通知)で、**Automatic Conversation replies**(Conversationの自動返信)と**Generation completions**(生成完了)のそれぞれに**Browser**または**Android**を選びます。Marinaraの操作中にも通知を受け取るには、**Show notifications when Marinara is focused**をオンにします。ブラウザーとAndroidの通知にメッセージの本文は表示されません。

スマートフォンのMarinara Engineアプリでは、どちらの通知も**This app**(このアプリ)にあります。通知が表示されるのは、アプリが画面に出ていないあいだだけです。初めてオンにするときに、アプリからの通知を許可するかどうかをスマートフォンが確認します。

<a id="get-notifications-on-your-phone-while-marinara-is-closed"></a>

#### Marinaraを閉じているときにスマートフォンで通知を受け取る

**Push notifications (ntfy)**(ntfyによるプッシュ通知)は、Marinaraのタブをすべて閉じ、Androidアプリも閉じているときでも、スマートフォンに届きます。通知は、自分のMarinaraサーバーがntfyを通じて送ります。ntfyは無料の通知サービスで、AndroidとiPhone向けのアプリがあります。

始める前に、スマートフォンにntfyアプリをインストールしてください。また、Marinaraを動かしているコンピューターでMarinaraを開くか、このデバイスに管理者用のシークレットを保存しておく必要があります。[リモートアクセス](../REMOTE_ACCESS.md)を参照してください。

1. **Settings → General → Notifications**(設定 → 一般 → 通知)を開き、**Send push notifications**(プッシュ通知を送信)をオンにします。Marinaraがランダムな**Topic**(トピック)を作ります。トピックとは、通知の送り先になる自分専用のチャンネルです。
2. スマートフォンで**Open in ntfy**(ntfyで開く)をクリックするか、**Copy**(コピー)をクリックしてntfyアプリでそのトピックを購読します。
3. **Send test notification**(テスト通知を送信)をクリックします。スマートフォンに「Marinara test notification」と表示されます。

何を通知するかは、2つのスイッチで選びます。

- **Messages characters send on their own**(キャラクターが自分から送るメッセージ): 何も送らなくてもキャラクターが書く、Conversationのメッセージです。どのデバイスでもMarinaraを開いていないあいだも、サーバーがこのメッセージを書きます。
- **Replies that finish after I close Marinara**(Marinaraを閉じたあとに完了した返信): 返信が保存される前にMarinaraを閉じたか、ページを離れた場合にだけ通知します。Marinaraを開いているあいだは、Marinara自身の通知が知らせます。

通知には、誰が書いたかと「Open Marinara to read it.」が表示されます。**Show a message preview**(メッセージのプレビューを表示)をオンにすると、その代わりに返信の冒頭を最大200文字まで送ります。通知をタップすると、**Marinara address**(Marinaraのアドレス)でチャットが開きます。これは、通知をオンにしたときに使っていたアドレスです。スマートフォンから別のアドレスでMarinaraに接続する場合は、このアドレスを変更してください。

> **Note:** `ntfy.sh`では、通知のタイトルとプレビューが公開サーバーを経由するため、トピックを知っている人なら誰でも読めます。ほかの人にトピックを知られた場合は、**New topic**(新しいトピック)をクリックしてください。すべてを自分のコンピューターの中にとどめるには、自分のntfyサーバーを動かし、そのアドレスを**ntfy server**(ntfyサーバー)に入力します。ローカルネットワーク上のサーバーでも使えます。

テストに失敗すると、Marinaraがその理由をメッセージで表示します。いちばん多い原因は、**ntfy server**のアドレスに、Marinaraのサーバーから接続できないことです。

### Input and Editing

**Settings → General → Input & editing**の設定は次のとおりです。

| 設定 | 働き |
| --- | --- |
| **Send on Enter** | Enterキーを押したときに送信するモードを選びます。 |
| **Use drafts to guide replies** | 返信を再生成したり、キャラクターに返信を求めたりするとき、下書きを指示として使います。 |
| **Keep guidance after regenerating** | ガイド付きの再生成の後も、指示をメッセージ入力欄に残します。デフォルトでオンです。 |
| **Add CYOA choices to draft** | クリックした選択肢をメッセージ入力欄に入れるので、送信する前に編集できます。 |
| **Quick replies** | 送信ボタンの横に、下書きを作る操作を追加します。[ガイド付き生成とImpersonate](../chats/guided-and-impersonate.md)を参照してください。 |
| **Speech-to-text** | チャットの入力欄にマイクのボタンを表示します。 |
| **Intuitive swipe navigation** | 矢印キーや画面のスワイプで、スワイプ(1つのメッセージに残した複数の回答)を切り替えます。 |
| **Reroll past the newest swipe** | いちばん新しいスワイプの先へ進んだときに、新しい返信を生成します。 |
| **Up arrow edits last message** | 入力欄が空の状態でUp Arrowを押すと、自分のものでもキャラクターのものでも、最新のメッセージを編集できます。 |
| **Double-click edits messages in Roleplay**(ダブルクリックでメッセージを編集) | Roleplayのメッセージをダブルクリックすると編集できます。 |

**Responses**セクションには、**Stream responses**、**Streaming speed**、**Trim incomplete sentences from the response**、**Add a new line before /continue text**(デフォルトでオン)、**Messages per page**があります。[メッセージの送信とストリーミング](../chats/sending-and-streaming.md)を参照してください。メッセージの操作については、[メッセージの操作](../chats/messages.md)を参照してください。

### Text rules

<a id="bold-dialogue-in-quotes"></a>
<a id="convert-latex-symbols"></a>

**Bold dialogue in quotes**(引用符内のセリフを太字にする)、**Quote style**(引用符のスタイル)、**Convert LaTeX symbols**(LaTeXの記号を変換)は、**Settings → Appearance → Text & scale**(設定 → 外観 → テキストとサイズ)にあります。[画面とチャットの文字サイズ](../appearance/appearance-settings.md#display-size-and-chat-font-size)を参照してください。

<a id="automatically-load-external-images"></a>

### 外部画像を自動で読み込む

このスイッチは**Settings → General → App behavior**にあります。オフのあいだは、メッセージ、挨拶メッセージ、カードのプレビューにあるほかのWebサイトの画像の代わりに、そのWebサイトの名前と**Load image**ボタンが表示されます。これで、メッセージが自動的にほかのサイトへ接続することはなくなります。**Load image**を選ぶと、その画像が表示されます。Marinaraは、その選択をすべてのデバイスで記憶します。すべての画像をすぐに表示するには、この設定をオンにします。ギャラリーの画像、アバター、スプライトなど、Marinaraに保存されている画像は、常に表示されます。

<a id="the-advanced-tab"></a>

## Advancedタブ

セクションは次の順に並びます。アプリでだけ、またはコンピューターでだけ表示されるものもあります。

| セクション | 内容 | 詳しい情報 |
| --- | --- | --- |
| **Engine in this app**(このアプリのEngine) | スマートフォンのアプリが開くEngineを、スマートフォン内か別のデバイス上かで選びます。スマートフォンのアプリのみです。 | [Androidアプリ](../installation/android-app.md#switch-between-your-phone-and-another-device)、[iPhoneとiPadのアプリ](../installation/iphone-app.md#switch-between-your-iphone-and-another-device) |
| **Access**(アクセス) | ほかのデバイスからMarinaraを開くためのログインです。Marinaraがスマートフォン自体で動いているあいだは表示されません。 | [リモートアクセス](../REMOTE_ACCESS.md) |
| **Multiplayer**(マルチプレイヤー) | 共有セッションのホストと参加です。Marinaraがスマートフォン自体で動いているあいだは表示されません。 | [マルチプレイヤー](multiplayer.md) |
| **Features**(機能) | サーバーのオプションの動作です。デフォルトではすべてオフです。 | [機能スイッチ](features.md) |
| **Server & updates**(アップデート) | 管理者アクセス、サーバーの再起動、アップデート、**Refresh app**(アプリを更新)です。Marinaraがスマートフォン自体で動いているあいだは、このセクションは**App version**(アプリのバージョン)です。 | [Marinara Engineのアップデート](../UPGRADING.md)と[管理者アクセス](../REMOTE_ACCESS.md#admin-access-and-privileged-actions) |
| **Source mode**(ソースモード) | ソースコードのコピーからデスクトップアプリを実行します。デスクトップアプリのウィンドウのみです。 | [デスクトップアプリ](../installation/desktop-app.md#turn-on-source-mode) |
| **Debug & support**(デバッグとサポート) | サポート用の診断情報、デバッグログ、サーバーのコンソールです。 | [デバッグとサポート](#debug-and-support) |
| **Background requests**(バックグラウンドのリクエスト) | Marinaraをスマートフォン自体で実行するとき、お知らせとモデル一覧のバックグラウンド更新をオフにします。 | [Marinaraのお知らせ](../CONFIGURATION.md#marinara-notices) |
| **Custom script tools**(カスタムスクリプトツール) | Marinaraをスマートフォン自体で実行するとき、カスタムツールによるスクリプトの実行を許可します。 | [特権API](../CONFIGURATION.md#privileged-apis-admin_secret) |
| **Request timeouts**(リクエストのタイムアウト) | テキスト、エージェント、メディアが遅いバックエンドを待つ時間です。 | [タイムアウト](../CONFIGURATION.md#timeouts) |
| **Model request parameters**(パラメーター) | Top Aやシードなど、再利用できる追加のリクエスト欄です。 | [生成パラメーター](../prompts/generation-parameters.md) |
| **Message tools**(メッセージツール) | メッセージの表示とエクスポートのスイッチです。 | [Message tools](#message-tools) |
| **Danger zone**(危険な操作) | データの削除と、カスタムエージェントや拡張機能のインポートを許可するスイッチです。 | [データの消去とリセット](../data/clearing-data.md) |

### Message tools

これらのスイッチは、**Settings → Advanced → Message tools**にあります。**Show context usage**と**Show when older messages were left out**(「送信されなかった古いメッセージ」の注記を表示)を除いて、すべてデフォルトでオフです。

| スイッチ | 働き |
| --- | --- |
| **Show message timestamps** | ConversationとClassic Roleplayでメッセージの時刻を表示します。まとめて表示されるメッセージには共通の時刻が付きます。 |
| **Show characters in persona pickers** | ペルソナの選択画面に自分のキャラクターも並べるので、キャラクターになりきってプレイできます。 |
| **Show model name on messages** | 返信を書いたモデルの名前を表示します。 |
| **Show token usage on messages** | メッセージごとに、プロンプトと返信のトークン数を表示します。 |
| **Show context usage** | 最後に計測したリクエストで、コンテキストウィンドウがどれだけ埋まっていたかを、接続の切り替えメニューとGameのチャット設定に表示します。 |
| **Show message numbers** | メッセージごとに番号を表示します。 |
| **Show when older messages were left out** | 古いメッセージがプロンプトに収まらなかったときに、最新の返信の下に注記を表示します。途中で切れた返信や空の返信には、それぞれの注記が引き続き表示されます。 |
| **Include reasoning in exports** | モデルの表に出ない思考を、チャットのエクスポートに含めます。 |
| **Include private notes in exports** | メッセージに付けた非公開のメモを、JSONLとテキストのエクスポートに含めます。記録を共有するときは、オフのままにしてください。 |

詳しくは、[メッセージの操作](../chats/messages.md)、[ペルソナ](../characters/personas.md)、[1つのチャットで使うモデルを選ぶ](../connections/connecting-to-a-provider.md#choosing-a-model-for-one-chat)、[Peek prompt](../chats/peek-prompt.md)、[ガイド付き生成とImpersonate](../chats/guided-and-impersonate.md)、[チャットのエクスポートとインポート](../chats/export-import.md)、[トラブルシューティング](../TROUBLESHOOTING.md)を参照してください。

<a id="debug-and-support"></a>

### デバッグとサポート

**Settings → Advanced → Debug & support**(設定 → 詳細設定 → デバッグとサポート)を開きます。**Copy support diagnostics**でサポートに問い合わせるための診断情報をコピーできます。**Debug mode**はモデルへのリクエストと応答を記録します。**Show tap timings**は、このデバイスがタップやクリックに反応するまでの時間を測ります。

**Open console**(コンソールを開く)を選ぶと、サーバーの最近のログが、移動できる読み取り専用ウィンドウに表示されます。サーバーを実行しているコンピューターで使うか、**Server & updates → Admin access**に管理者用のシークレットを保存してください。コンピューターでは、ポップアウトボタンでコンソールを別のウィンドウに開けます。

<a id="how-settings-sync-across-devices"></a>

## 設定がデバイス間で同期する仕組み

Marinaraはほとんどの設定をサーバーに保存します。そのため、使うブラウザーやデバイスがどれでも、同じ設定が適用されます。

1. **Settings**で設定を変更します。
2. 約1秒後に、Marinaraがその設定をサーバーに保存します。
3. 同じサーバーを開いた別のブラウザーが、その設定を読み込みます。

いちばん新しい変更が優先されます。変更の直後に2台目のデバイスでMarinaraを開くと、そちらの古いコピーが、変更内容を上書きすることがあります。デバイスを切り替える前に、少し待ってください。

一部の設定は同期されません。デバイスごとに設定し直してください。

- **Display size**(画面のテキストの大きさ)と**Chat font size**(チャットのテキストの大きさ): **Settings → Appearance → Text & scale**
- **Pulse accent colors**、**RGB mode**、**Tint menus with the accent color**、**Marinara mouse pointer**: **Settings → Appearance → App style**
- **Roleplay avatars**、**Message avatar scale**、**Simplify Roleplay effects**: **Settings → Appearance → Roleplay presentation**
- **Send on Enter**: **Settings → General → Input & editing**
- **Debug mode**: **Settings → Advanced → Debug & support**

[外観の設定](../appearance/appearance-settings.md)を参照してください。サーバーに接続できないときは、アプリは手元の設定で動き続け、次に変更したときに再送を試みます。

## 関連ガイド

- [外観の設定](../appearance/appearance-settings.md)
- [メッセージの操作](../chats/messages.md)
- [Marinaraがデータを保存する場所](../data/where-data-is-stored.md)
- [トラブルシューティング](../TROUBLESHOOTING.md)
