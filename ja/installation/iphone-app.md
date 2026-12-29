# iPhoneとiPadのアプリのインストールガイド

iPhoneとiPad用のMarinara Engineアプリは、そのデバイスだけでMarinaraを動かします。コンピューターは必要ありません。コンピューターなど、別のデバイスで動いているMarinaraを開くこともできます。

このアプリはテスト中で、Appleに承認されしだいApp Storeで公開されます。それまでMarinaraを使う方法については、[Marinara Engineのインストール](../INSTALLATION.md)を参照してください。

このガイドでiPhoneと書いてあるところは、iPadにも当てはまります。アプリの画面では、どちらでも「phone」(スマートフォン)と表示されます。

## 始める前に

- アプリをインストールするには、iOS 16またはiPadOS 16以降が必要です。
- iPhone自体でMarinaraを動かすには、iOS 17.4またはiPadOS 17.4以降が必要です。

これより古いバージョンでも、別のデバイスのMarinaraはアプリから開けます。

## 初めてアプリを開く

1. **Marinara Engine**を開きます。
2. **Are you 18 or older?**(18歳以上ですか?)の下の**Yes**(はい)をタップします。**No**(いいえ)をタップすると、アプリはその先に進みません。次に開いたときに、もう一度質問します。
3. 利用規約の要点を読み、**Accept**(同意する)をタップします。

アプリが年齢を尋ねるのは一度だけです。あとで規約が変わると、もう一度表示されることがあります。

地域によっては、代わりにiOSが、年齢の範囲をアプリと共有するかどうかを確認します。アプリが覚えておくのは成人であることだけで、年齢の範囲は覚えません。共有しない場合は、アプリが自分で質問します。

## iPhoneでMarinaraを起動する

1. **Start Marinara Engine**(Marinara Engineを起動)をタップします。
2. ホーム画面が開くまで待ちます。
3. AIサービスのアカウントを追加します。[AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)を参照してください。

次にアプリを開いたときは、Marinaraが自動的に起動します。

チャットとキャラクターは、iPhoneに保存されます。このMarinaraを開けるのは、このアプリだけです。Safariやほかのアプリ、ほかのデバイスからは開けません。

うまくいかなかった場合:

- **Start Marinara Engineボタンがない。** iOSが古すぎます。iPhoneの設定の**General → Software Update**(一般 → ソフトウェアアップデート)でアップデートしてから、もう一度Marinara Engineを開きます。
- **This is taking longer than usual.**と表示される。通常より時間がかかっています。そのまま待つか、**Try again**(もう一度試す)をタップします。

そのほかのメッセージについては、[iPhoneとiPadのアプリの問題](../TROUBLESHOOTING.md#iphone-and-ipad-app-problems)を参照してください。

<a id="connect-to-marinara-on-another-device"></a>

## 別のデバイスのMarinaraに接続する

始める前に、別のデバイスのMarinaraがiPhoneからの接続を受け付けていて、ログインが設定されていることを確認してください。[リモートアクセス](../REMOTE_ACCESS.md#option-1-login-recommended)を参照してください。[Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale)を使わない場合は、両方のデバイスが同じネットワークにつながっている必要があります。

1. 最初の画面で**Click here to connect to it**(ここをクリックして接続)をタップします。**Connect to your Engine**(Engineに接続)の入力欄が開きます。
2. 別のデバイスのアドレス(たとえば`192.168.1.50:7860`)を入力します。
   または、**Scan**(スキャン)をタップして、別のデバイスの**Settings → Advanced → Access**(設定 → 詳細設定 → アクセス)にあるQRコードにiPhoneを向けます。この場合、アプリは自動的に接続します。
3. **Connect**(接続)をタップします。
4. 初回は、アプリがローカルネットワーク上のデバイスに接続してよいかどうかをiOSが確認します。許可してください。
5. アプリにログインを求められたら、サインインします。

`http://`のアドレスに使えるのは、IPアドレス、ドットのない名前、`.local`で終わる名前だけです。それ以外のアドレスには`https://`が必要です。

Marinaraの手前にある[ログイン用プロキシ](../REMOTE_ACCESS.md#login-proxies-forward-auth)は、自身のサインインページをアプリ内に表示できます。ただし、Googleのサインインページはアプリ内では開きません。

うまくいかなかった場合:

- **This phone does not let the app reach your network.**と表示される。iPhoneがアプリのネットワーク接続を許可していません。iPhoneの設定で**Privacy & Security → Local Network**(プライバシーとセキュリティ → ローカルネットワーク)を開き、Marinara Engineをオンにします。それからアプリで**Try again**(もう一度試す)をタップします。iPhone自体で動くMarinaraも、自宅のネットワーク上のモデルを使うには同じ許可が必要です。
- **This phone keeps the app off the camera.**と表示される。アプリにカメラの使用が許可されていません。**Open the app's settings**(アプリの設定を開く)をタップしてカメラをオンにするか、アドレスを入力します。アプリがカメラの許可を求めるのは、**Scan**をタップしたときだけです。

<a id="switch-between-your-iphone-and-another-device"></a>

### iPhoneと別のデバイスを切り替える

アプリは、最後に使ったMarinaraを開きます。切り替えるには、**Settings → Advanced → Engine in this app**(設定 → 詳細設定 → このアプリのEngine)を開きます。MarinaraがiPhoneで動いている場合は**Connect to another device**(別のデバイスに接続)、別のデバイスで動いている場合は**Switch Engine**(Engineを切り替え)をタップします。アプリのアイコンを長押しして、**Change server**(サーバーを変更)をタップしてもかまいません。

別のデバイスを使っているあいだも、iPhoneのチャットはiPhoneに残ります。2つのあいだでチャットは共有されません。

## iPhoneでの違い

iPhone自体でMarinaraを動かす場合、使えないものがあります。

| iPhoneで使えないもの | 代わりにできること |
| --- | --- |
| **Built-in model**(内蔵モデル)、ローカルの音声認識、内蔵の声 | サービスのアカウントを使います。 |
| Claude、ChatGPT、Grokのサブスクリプション | APIキーを使います。サブスクリプションには、コンピューターで動くプログラムが必要です。 |
| Calls、Noodle、Slurpなど、スマートフォン版のないエージェント | **Agent organizer**(エージェント管理)で確認します。スマートフォン版がないエージェントには**No phone version yet**と表示されます。 |
| Marinaraの中でのキャラクターカードやロアブックのダウンロード | Safariでファイルをダウンロードしてから、[インポート](../characters/import-export.md#importing-a-character)します。 |
| スプライトの作成、背景の除去、画像の編集 | コンピューターで行います。 |
| SillyTavernのフォルダー全体のインポート | キャラクター、チャット、プリセット、ロアブックを1つずつインポートします。 |
| Professor Mariによるプログラムファイルの操作 | 代わりの方法はありません。キャラクター、ペルソナ、ロアブック、プリセットの作成と編集は、これまでどおりできます。 |
| 他の人が作った拡張機能 | コンピューターのMarinaraを使います。iPhoneでProfessor Mariが書いてくれた拡張機能は動きます。 |
| マルチプレイヤー、GIFの検索、別ウィンドウでの表示、サーバーの設定を書く`.env`ファイル | コンピューターのMarinaraを使います。 |

スクリプトを実行するカスタムツールはiPhoneでも使えますが、最初はオフになっています。**Settings → Advanced → Custom script tools**(設定 → 詳細設定 → カスタムのスクリプトツール)で**Run custom script tools**(カスタムのスクリプトツールを実行)をオンにします。

アプリで別のデバイスのMarinaraを開いている場合は、そのデバイスが処理を行います。このとき使えないのは、別ウィンドウでの表示だけです。

iPhone自体でMarinaraを動かしている場合は、**Settings → Advanced → Background requests**(設定 → 詳細設定 → バックグラウンドのリクエスト)で、バックグラウンドで行われる2つのダウンロードをオフにできます。**Marinara notices**(Marinaraのお知らせ)は、セキュリティ上の問題などを伝える[メンテナーからの警告](../CONFIGURATION.md#marinara-notices)を1時間ごとにダウンロードします。**Background model list refresh**(モデル一覧のバックグラウンド更新)は、[オンラインサービスのモデル一覧](../CONFIGURATION.md#background-model-list-refresh)を1日1回ダウンロードします。2つ目のオンとオフを切り替えたら、アプリを閉じてもう一度開いてください。

iPhone自体でMarinaraを動かしている場合は、チャットがAIサービスに送られる前に、サービスごとに1回だけ確認があります。表示される質問は、たとえばサービス名の入った**Send your chats to …?**(チャットを…に送りますか?)です。同意する場合は**Allow**(許可)をタップします。**Not now**(今はしない)をタップすると、そのサービスには何も送られません。答えを変えるには、**Connections**(接続)を開き、アカウントの**⋯**をタップし、**Edit account**(アカウントの編集)を選んで、**What this phone sends**(このスマートフォンが送るもの)を見てください。自宅のネットワーク上のモデルについては、質問は出ません。Google TranslateやDeepLで初めてメッセージを翻訳するときにも、同じ質問が表示されます。その答えは、**Chat settings**(チャット設定)の**Translation**(翻訳)で変えられます。[Discordミラー](../integrations/discord-mirror.md)やカスタムツールのWebhookなど、自分で設定したほかのサービスについては、質問は表示されません。

### YouTubeの音楽を流す

iPhone自体でMarinaraを動かしている場合、YouTubeはプレーヤーが見えている間だけ再生されます。プレーヤーは、最初の曲と一緒に上部バーの下に開きます。何かに隠れたとき、アプリを離れたとき、**Pause and hide video**(一時停止して動画を隠す)をタップしたときに一時停止し、また見えるようになると続きを再生します。プレーヤーには音量の調節がないため、iPhoneの音量ボタンを使います。

YouTubeのCookieはiPhoneに保存されません。音楽を止めたとき、別の音楽ソースを選んだとき、アプリを閉じたときに消えます。YouTubeには無料のAPIキーが必要です。[YouTubeの設定](../media/music.md#set-up-youtube)を参照してください。

### アプリのアイコンを変える

この設定にはiOS 16.4またはiPadOS 16.4以降が必要です。**Settings → Appearance → App style**を開き、**App icon**(アプリのアイコン)で1つ選びます。ホーム画面のアイコンがすぐに変わり、変更したことを知らせるメッセージがiOSに表示されます。[App icon](../appearance/appearance-settings.md#app-icon)を参照してください。

<a id="leave-the-app-during-a-reply"></a>

### 返信の途中でアプリを離れる

Marinaraが返信を書いているあいだに、別のアプリを使ったりiPhoneをロックしたりしてもかまいません。どのくらい続けられるかは、iOSによって違います。

- **iOS 26以降:** iOSが許すかぎり、Marinaraは続けます。そのあいだiOSは「Finishing what you started」(始めた作業を仕上げています)というタイトルのライブアクティビティを表示し、そこから止めることもできます。iPhoneの設定で**Background App Refresh**(Appのバックグラウンド更新)がオフになっている場合は、30秒ほどです。
- **それより前のバージョン:** 30秒ほどです。

iOSまたは自分がこの作業を止めると、返信も止まります。すでに保存された分は残ります。アプリに戻ると、残りがまだ届くこともあります。そうでなければ、返信が途中で切れたことがMarinaraに表示され、**Retry**(再試行)を選べます。

返信ができたときに通知を受け取るには、次のようにします。

1. **Settings → General → Notifications**を開きます。
2. **System notifications**(システム通知)の**This app**(このアプリ)の列で、**Generation completions**(生成完了)をオンにします。アプリからの通知を許可するかどうかをiOSが確認します。
3. **Allow**(許可)をタップします。

通知には、誰が書いたかと「Open Marinara to read it.」が表示されます。タップするとアプリが開きます。通知を許可しなかった場合も、iPhoneの設定の**Notifications**(通知)で、Marinara Engineの通知をあとから許可できます。

アプリで別のデバイスのMarinaraを開いているときは、iPhoneが何をしていても、そのデバイスが返信を最後まで書きます。この通知が届くのは、アプリを離れてから数秒以内に返信ができた場合だけです。もっと時間のかかる返信には、[プッシュ通知](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed)を使ってください。

<a id="update-the-app"></a>

## アプリをアップデートする

アプリは、新しいバージョンがあるかを自分では確認しません。App Storeで公開されたあとは、アップデートはApp Storeから届きます。今のバージョンは**Settings → Advanced → App version**(設定 → 詳細設定 → アプリのバージョン)で確認できます。

> **Warning:** アップデートのためにアプリを削除しないでください。アプリを削除すると、iOSがチャットとキャラクターも一緒に削除します。

アプリで別のデバイスのMarinaraを開いている場合は、そのデバイスのMarinaraもアップデートします。[Marinara Engineのアップデート](../UPGRADING.md)を参照してください。

<a id="try-a-pre-release-version"></a>

## プレリリース版を試す

リリースチャンネルとは、アプリが動かすMarinaraのバージョンのことです。App Storeのアプリは、Appleの承認後、**Latest Stable**に従います。iPhoneでは、ほかのチャンネルはTestFlightのビルドとして配信されます。App Storeのアプリは、自分の新しいバージョンをダウンロードできないためです。TestFlightは、App Storeに出る前のアプリをテストするためのAppleのアプリです。

| チャンネル | 内容 | 参加 |
| --- | --- | --- |
| **Staging/UAT** | テスト中の次のリリース | [TestFlightのStaging/UAT](https://testflight.apple.com/join/j5NWcw7e) |
| **ui/kolacheee** | レイアウトとデザインが異なるバージョン。毎日**Staging/UAT**の変更を取り込み、独自の変更もあります。 | [TestFlightのui/kolacheee](https://testflight.apple.com/join/dQFpkG5g) |

1. App Storeから**TestFlight**をインストールします。
2. iPhoneで使いたいチャンネルのリンクを開き、**Accept**(承認)をタップします。
3. TestFlightで**Install**(インストール)をタップします。TestFlightのビルドが今のアプリと置き換わり、データはそのまま残ります。

参加するチャンネルは1つだけにしてください。2つに参加すると、TestFlightはどちらか新しいほうのビルドをインストールします。使っているチャンネルを確認するには、**Settings → Advanced → App Version**(設定 → 詳細 → サーバーと更新)を開き、**Release Channel**(リリースチャンネル)を探します。**Latest Stable**に戻すには、App Storeに公開されたらそこからMarinara Engineをインストールしてください。

> **Warning:** チャンネルによっては、App Store版では開けない新しい保存形式でデータが保存されます。参加する前に[データのコピーを取っておいてください](#keep-a-copy-of-your-data)。

<a id="keep-a-copy-of-your-data"></a>

## データのコピーを取っておく

データはアプリ専用のストレージにあります。「ファイル」アプリには表示されず、アプリを削除するとiOSがデータも削除します。自動バックアップも同じストレージにあるため、一緒に削除されます。

iPhone自体のバックアップには、iCloudでもコンピューターでも、このデータが含まれます。自分で開いたり移したりできるコピーを取っておくには、次のようにします。

1. **Settings → Data → Backup & restore**(設定 → データ → バックアップと復元)を開きます。
2. **Download backup**(バックアップのダウンロード)をタップします。ZIPファイルができると、保存する場所をiOSが確認します。
3. 「ファイル」のフォルダー(たとえばiCloud Drive)を選び、ファイルを保存します。キャンセルすると、何も保存されません。

> **Warning:** バックアップには、すべてのチャットとすべてのキャラクターが入っています。絶対に共有しないでください。

バックアップにはAPIキーも入っていますが、暗号化されていて、復号するキーは入っていません。インポートしたら、APIキーを入力し直してください。

### 新しいiPhoneに移行する

iPhoneからiPhoneへの転送と、iPhone全体のバックアップでも、データを移せます。先に**Download backup**でバックアップを作成し、新しいiPhoneでチャットを確認できるまで、古いiPhoneを残しておいてください。新しいiPhoneでは、次の2つに対応が必要になることがあります。

- **APIキー。** iPhoneからiPhoneへの転送と、コンピューターに作成した暗号化バックアップでは一緒に移ります。iCloudバックアップの場合は、そのバックアップを作成したiPhoneにしか戻りません。別のiPhoneでは、Marinaraに**Some API keys are needed again**(もう一度必要なAPIキーがあります)とアカウントの名前が表示されます。
- **エージェント。** **Agent organizer**(エージェント管理)に「Not downloaded on this device. Get it again to use it.」(このデバイスでダウンロードされていません。使うにはもう一度入手してください)と表示されます。もう一度ダウンロードしてください。エージェントのデータは残っています。

<a id="move-your-data-over-from-another-marinara"></a>

## 別のMarinaraからデータを移す

データは、バックアップファイルを使ってアプリに移します。移行元のMarinaraのデータはそのまま残るので、最初からやり直すことになっても何も失われません。

コンピューターやホームサーバーのMarinaraを使い続ける場合は、何も移す必要はありません。[アプリをそのMarinaraに接続](#connect-to-marinara-on-another-device)すると、どちらでも同じチャットを見られます。これまでSafariやホーム画面のアイコンからMarinaraを使っていた場合も同じです。チャットは、Marinaraを動かしているデバイスにあります。

始める前に、iPhoneの空き容量を増やしておきます。インポートには、バックアップファイル自体よりも多くの空き容量が必要です。

1. Marinaraを動かしているデバイスで、返信と画像の生成が終わるまで待ちます。それから**Settings → Data → Backup & restore**を開き、**Download backup**をクリックします。`marinara-backup-`のあとに日付が続く名前のファイルができます。それ以外のデバイスでは、Marinaraが先に管理者用のシークレットを求めます。[Marinaraのバックアップと復元](../data/backup-and-restore.md)を参照してください。
2. iPhoneの「ファイル」アプリに表示される場所(たとえばiCloud Drive)に、そのファイルを置きます。
3. アプリを開き、**Start Marinara Engine**をタップします。**Settings → Data → Backup & restore**を開き、**Import profile (JSON/ZIP)**(プロファイルをインポート)をタップしてファイルを選びます。見つかった内容がアプリに一覧表示されます。**Import**(インポート)をタップし、**Profile import complete with warnings**(プロファイルのインポートが警告付きで完了しました)と表示されるまで待ちます。警告には、オフの状態で移されたものが示されます。
4. APIキーを入力し直し、使いたいものをオンにして、エージェントをインストールし直します。
5. 移行元のMarinaraを削除する前に、すべて移っているか確認してください。チャットと画像を見て確かめます。次に、コンピューターでバックアップファイルを開き、中の`RESTORE.txt`を読みます。Marinaraが読み取れなかったファイルやフォルダーがある場合は、このメモの最後にその名前を示す警告があり、その部分は移っていません。足りないものがなければ、バックアップファイルを削除するか、安全な場所に移します。このファイルには、保存済みのAPIキーと、それを復号するファイルが入っていることがあります。

うまくいかなかった場合:

- **ZIPにアセットファイルが足りないとアプリに表示される。** **Cancel**(キャンセル)をタップして、新しいバックアップを作成します。もう一度同じファイルの名前が表示される場合は、移行元のMarinaraがそのファイルを読み取れません。そのままインポートしてください。残りは移されます。
- **`Import failed: ENOSPC: no space left on device`と表示される。** iPhoneの空き容量がありません。空き容量を増やしてから、もう一度インポートしてください。
- **JSONファイルが大きすぎると表示される。** **Export profile**(プロファイルをエクスポート)で作ったファイルを選んでいます。代わりに**Download backup**を使ってください。

### インポートされるもの

- キャラクター、ペルソナ、グループ。
- すべてのチャット。メッセージ、スワイプ、分岐、要約、記憶を含みます。
- ロアブック、プリセット、設定プロファイル、正規表現スクリプト、エージェント、ゲーム。
- ギャラリー、背景、スプライト、アバター、フォント、絵文字、スタンプ、サウンド、知識ソース。
- 設定。ただし、プッシュ通知や音声サーバーのアドレスなど、1つのインストールに属する一部の設定は除きます。[その一覧](../data/backup-and-restore.md#enter-your-keys-again)を参照してください。

### オフの状態でインポートされるもの

ファイルはほかの人から受け取ったものである可能性もあるため、インポートでは必ず次のものがオフになります。内容を確認してから、使いたいものをオンにしてください。

- **Connections**(接続)のアカウント。それぞれ、開いて内容を確認し、保存するまでオフのままです。デフォルトに設定されたアカウントもありません。
- スクリプトを実行したり、Webhookを呼び出したりするカスタムツール。スクリプトを実行するツールを使うには、**Settings → Advanced → Custom script tools**の**Run custom script tools**もオンにする必要があります。[Script](../extending/custom-tools.md#script)を参照してください。
- Professor Mariへの指示。
- 拡張機能。MarinaraがiPhoneで動いている間は、Professor Mariが書いてくれたものでもオンにできません。インポートした拡張機能は、すべて他の人が作ったものとして扱われます。
- 使っていたテーマ。

### インポートされないもの

- APIキー、アカウントに設定した独自ヘッダーの値、Webhookのアドレス、エージェントのキー。
- 分岐と分岐元のチャットとのつながり。分岐そのものは、名前と一緒に残ります。
- インストール済みのエージェント。データの大部分は移され、エージェントをインストールするとまた使えます。ただし、Slurpのデータは移されません。
- ダウンロードしたモデル、以前のバックアップ、ログ。

<a id="report-a-problem"></a>

## 問題を報告する

アプリには、不具合を報告するためのフォームがあります。GitHubやDiscordのアカウントは必要ありません。

1. **Settings**(設定)を開き、一番下の**Report a problem**(問題を報告)をタップします。ホーム画面のブックマークでは、**FAQ**の隣にあります。
2. 問題の種類を選び、何が起きたかを書きます。パスワード、キー、個人情報は書かないでください。画像は送れないため、何が写っているかを文章で説明してください。
3. **Offensive AI reply**(不快なAIの返信)では、その返信を貼り付けることもできます。AIサービスと、開いているチャットのモデルはアプリが入力します。
4. **Phone system**(スマートフォンのシステム)には、iOSとだけ入力され、バージョンは入りません。わかる場合は、バージョンを書き足します。
5. **Check before sending**(送信前に確認)をタップします。報告に含まれる内容がすべて表示されます。変更したり取り除いたりするには、**Go back**(戻る)をタップします。
6. **Send**(送信)をタップします。

うまくいかなかった場合は、理由が表示され、書いた内容はそのまま残ります。**Try again**(もう一度試す)をタップしてください。

報告はDiscordのMarinaraチームに届き、90日後に削除されます。連絡先が含まれないため、報告に返信することはできません。返信が必要な場合は、こちらにメールを送ってください: marinara_spaghetti@proton.me

ほかのウェブサイトを開くときと同じように、リクエストによってインターネット上のアドレスも相手に伝わります。アプリで別のデバイスのMarinaraを開いているときは、そのMarinaraのアドレスも伝わります。

## 関連ガイド

- [Marinara Engineのインストール](../INSTALLATION.md)
- [Marinara Engineのアップデート](../UPGRADING.md)
- [Marinaraのバックアップと復元](../data/backup-and-restore.md)
- [リモートアクセス: ログインとIP許可リスト](../REMOTE_ACCESS.md)
