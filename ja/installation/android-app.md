# Androidアプリのインストールガイド

Marinara EngineのAndroidアプリは、スマートフォンやタブレットだけでMarinaraを動かします。コンピューターもTermuxも必要ありません。コンピューターなど、別のデバイスで動いているMarinaraを開くこともできます。

<a id="before-you-start"></a>

## 始める前に

- Android 8以降が必要です。
- スマートフォン自体でMarinaraを動かすには、**Android System WebView**のバージョン124以降も必要です。これは、アプリの中にWebページを表示するAndroidの部品です。Google Playでアップデートされます。スマートフォンによってはChromeがこの役割を担います。どちらをアップデートすればよいかは、アプリに表示されます。

これより古いバージョンでも、別のデバイスのMarinaraはアプリから開けます。

<a id="install-the-app"></a>

## アプリをインストールする

1. スマートフォンで[Androidアプリをダウンロード](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk)をタップします。ファイル名は`marinara-engine-android-app.apk`です。APKとは、Androidアプリのインストール用ファイルです。
2. ダウンロードしたファイルを開き、Androidにアプリをインストールさせます。
3. **Marinara Engine**を開きます。
4. **Are you 18 or older?**(18歳以上ですか?)の下の**Yes**(はい)をタップします。**No**(いいえ)を選ぶとアプリが閉じます。
5. 利用規約の要点を読み、**Accept**(同意する)をタップします。

アプリが年齢を尋ねるのは一度だけです。あとで規約が変わると、もう一度表示されることがあります。

> **Note:** 名前に`-app`が付かない`marinara-engine-android.apk`は、Termux APKです。AndroidでMarinaraを動かす以前からの方法で、別のアプリです。[Termuxのガイド](android-termux.md)を参照してください。

## スマートフォンでMarinaraを起動する

1. **Start Marinara Engine**(Marinara Engineを起動)をタップします。
2. ホーム画面が開くまで待ちます。
3. AIサービスのアカウントを追加します。[AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)を参照してください。

次にアプリを開いたときは、Marinaraが自動的に起動します。

チャットとキャラクターは、スマートフォンに保存されます。このMarinaraを開けるのは、このアプリだけです。ブラウザーやほかのデバイスからは開けません。

うまくいかなかった場合:

- **Start Marinara Engineボタンがない。** Android System WebViewまたはChromeが古すぎます。画面に表示されたほうをGoogle Playでアップデートしてから、もう一度Marinara Engineを開きます。
- **This is taking longer than usual.**と表示される。通常より時間がかかっています。そのまま待つか、**Try again**(もう一度試す)をタップします。

そのほかのメッセージについては、[Androidアプリの問題](../TROUBLESHOOTING.md#android-app-problems)を参照してください。

<a id="connect-to-marinara-on-another-device"></a>

## 別のデバイスのMarinaraに接続する

始める前に、別のデバイスのMarinaraがスマートフォンからの接続を受け付けていて、ログインが設定されていることを確認してください。[リモートアクセス](../REMOTE_ACCESS.md#option-1-login-recommended)を参照してください。[Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale)を使わない場合は、両方のデバイスが同じネットワークにつながっている必要があります。

1. 最初の画面で**Click here to connect to it**(ここをクリックして接続)をタップします。**Connect to your Engine**(Engineに接続)の入力欄が開きます。
2. 別のデバイスのアドレス(たとえば`192.168.1.50:7860`)を入力します。
   または、**Scan**(スキャン)をタップして、別のデバイスの**Settings → Advanced → Access**(設定 → 詳細設定 → アクセス)にあるQRコードにスマートフォンを向けます。この場合、アプリは自動的に接続します。
3. **Connect**(接続)をタップします。
4. ログインを求められたら、サインインします。

Marinaraの手前にある[ログイン用プロキシ](../REMOTE_ACCESS.md#login-proxies-forward-auth)は、自身のサインインページをアプリ内に表示できます。ただし、Googleのサインインページはアプリ内では開きません。

**Scan**をタップすると、アプリはカメラの使用許可を求めます。Android 17以降では、初回に**Nearby devices**(付近のデバイス)の許可も求められます。許可しないとアプリがネットワークに接続できないため、許可してください。

<a id="switch-between-your-phone-and-another-device"></a>

### スマートフォンと別のデバイスを切り替える

アプリは、最後に使ったMarinaraを開きます。切り替えるには、**Settings → Advanced → Engine in this app**(設定 → 詳細設定 → このアプリのEngine)を開きます。Marinaraがスマートフォンで動いている場合は**Connect to another device**(別のデバイスに接続)、別のデバイスで動いている場合は**Switch Engine**(Engineを切り替え)をタップします。アプリのアイコンを長押しして、**Change server**(サーバーを変更)をタップしてもかまいません。

## スマートフォンでの違い

スマートフォン自体でMarinaraを動かす場合、使えないものがあります。

| スマートフォンで使えないもの | 代わりにできること |
| --- | --- |
| **Built-in model**(内蔵モデル)、ローカルの音声認識、内蔵の声 | サービスのアカウントを使います。 |
| Claude、ChatGPT、Grokのサブスクリプション | APIキーを使います。サブスクリプションには、コンピューターで動くプログラムが必要です。 |
| Calls、Noodle、Slurpなど、スマートフォン版のないエージェント | **Agent organizer**(エージェント管理)で確認します。スマートフォン版がないエージェントには**No phone version yet**と表示されます。 |
| Marinaraの中でのキャラクターカードやロアブックのダウンロード | ブラウザーでファイルをダウンロードしてから、[インポート](../characters/import-export.md#importing-a-character)します。 |
| スプライトの作成、背景の除去、画像の編集 | コンピューターで行います。 |
| SillyTavernのフォルダー全体のインポート | キャラクター、チャット、プリセット、ロアブックを1つずつインポートします。 |
| Professor Mariによるプログラムファイルの操作 | 代わりの方法はありません。キャラクター、ペルソナ、ロアブック、プリセットの作成と編集は、これまでどおりできます。 |
| 他の人が作った拡張機能 | コンピューターのMarinaraを使います。スマートフォンでProfessor Mariが書いてくれた拡張機能は動きます。 |
| マルチプレイヤー、GIFの検索、別ウィンドウでの表示、サーバーの設定を書く`.env`ファイル | コンピューターのMarinaraを使います。 |

スクリプトを実行するカスタムツールはスマートフォンでも使えますが、最初はオフになっています。**Settings → Advanced → Custom script tools**(設定 → 詳細設定 → カスタムのスクリプトツール)で**Run custom script tools**(カスタムのスクリプトツールを実行)をオンにします。

アプリで別のデバイスのMarinaraを開いている場合は、そのデバイスが処理を行います。このとき使えないのは、別ウィンドウでの表示だけです。

スマートフォン自体でMarinaraを動かしている場合は、**Settings → Advanced → Background requests**(設定 → 詳細設定 → バックグラウンドのリクエスト)で、バックグラウンドで行われる2つのダウンロードをオフにできます。**Marinara notices**(Marinaraのお知らせ)は、セキュリティ上の問題などを伝える[メンテナーからの警告](../CONFIGURATION.md#marinara-notices)を1時間ごとにダウンロードします。**Background model list refresh**(モデル一覧のバックグラウンド更新)は、[オンラインサービスのモデル一覧](../CONFIGURATION.md#background-model-list-refresh)を1日1回ダウンロードします。2つ目のオンとオフを切り替えたら、アプリを閉じてもう一度開いてください。

スマートフォン自体でMarinaraを動かしている場合は、チャットがAIサービスに送られる前に、サービスごとに1回だけ確認があります。表示される質問は、たとえばサービス名の入った**Send your chats to …?**(チャットを…に送りますか?)です。同意する場合は**Allow**(許可)をタップします。**Not now**(今はしない)をタップすると、そのサービスには何も送られません。答えを変えるには、**Connections**(接続)を開き、アカウントの**⋯**をタップし、**Edit account**(アカウントの編集)を選んで、**What this phone sends**(このスマートフォンが送るもの)を見てください。スマートフォン上のモデルや自宅のネットワーク上のモデルについては、質問は出ません。Google TranslateやDeepLで初めてメッセージを翻訳するときにも、同じ質問が表示されます。その答えは、**Chat settings**(チャット設定)の**Translation**(翻訳)で変えられます。[Discordミラー](../integrations/discord-mirror.md)やカスタムツールのWebhookなど、自分で設定したほかのサービスについては、質問は表示されません。

### アプリのアイコンを変える

**Settings → Appearance → App style**を開き、**App icon**(アプリのアイコン)で1つ選びます。アプリを離れてから数秒後に、ホーム画面のアイコンが変わります。このときアプリは閉じるので、次に開くと最初から起動します。[App icon](../appearance/appearance-settings.md#app-icon)を参照してください。

<a id="leave-the-app-during-a-reply"></a>

### 返信の途中でアプリを離れる

Marinaraが返信を書いているあいだに、別のアプリを使ったりスマートフォンをロックしたりしてもかまいません。返信はバックグラウンドで最後まで書かれます。そのあいだ、Androidに**Finishing your reply**(返信を仕上げています)という通知が表示されることがあります。

返信ができたときに通知を受け取るには、次のようにします。

1. **Settings → General → Notifications**を開きます。
2. **System notifications**(システム通知)で**Generation completions**(生成完了)をオンにします。アプリからの通知を許可するかどうかをAndroidが確認します。
3. **Allow**(許可)をタップします。

通知には、誰が書いたかと「Open Marinara to read it.」が表示されます。タップするとアプリが開きます。通知を許可しなかった場合も、Androidの設定でMarinara Engineの通知をあとから許可できます。

アプリで別のデバイスのMarinaraを開いているときは、アプリを離れてから数秒以内に返信ができた場合にだけ、この通知が届きます。もっと時間のかかる返信には、[プッシュ通知](../settings/settings-overview.md#get-notifications-on-your-phone-while-marinara-is-closed)を使ってください。

最近使ったアプリの一覧からスワイプしてアプリを消さないでください。Androidの実行中のアプリの一覧で**Stop**(停止)をタップするのも避けてください。書きかけの返信が失われます。Androidの設定で、アプリのバッテリー使用量が**Restricted**(制限)になっている場合も、返信が途中で切れることがあります。

<a id="update-the-app"></a>

## アプリをアップデートする

アプリは、新しいバージョンがあるかを自分では確認しません。今のバージョンは**Settings → Advanced → App version**(設定 → 詳細設定 → アプリのバージョン)で確認できます。

Google Playからアプリをインストールした場合は、Google Playがアップデートします。GitHubのファイルからインストールした場合は、次のようにします。

1. もう一度[Androidアプリをダウンロード](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk)をタップします。このリンクからは、いつでも最新のリリースをダウンロードできます。
2. ダウンロードしたファイルを開き、Androidに今のアプリへ上書きインストールさせます。

チャットと設定はそのまま残ります。

> **Warning:** アップデートのためにアプリを削除しないでください。アプリを削除すると、Androidがチャットとキャラクターも一緒に削除します。

アプリで別のデバイスのMarinaraを開いている場合は、そのデバイスのMarinaraもアップデートします。[Marinara Engineのアップデート](../UPGRADING.md)を参照してください。

<a id="switch-to-a-pre-release-channel"></a>

## プレリリースのチャンネルに切り替える

リリースチャンネルとは、アプリが動かすMarinaraのバージョンのことです。**Latest Stable**はアプリに付属しています。**Staging/UAT**などのほかのチャンネルは、まだテスト中のバージョンです。新機能をいち早く受け取れますが、不具合がある場合もあります。

リリースチャンネルはGitHub版のアプリにだけあります。Google Playから入れたアプリはGoogle Playからバージョンを受け取り、**Release Channel**はありません。

1. **Settings → Advanced → App Version**(設定 → 詳細 → サーバーと更新)を開き、**Release Channel**(リリースチャンネル)を探します。
2. チャンネルを選びます。その下の行に、どんなチャンネルかが表示されます。
3. **Switch channel**(チャンネルを切り替え)をタップします。アプリがチャンネルをダウンロードし、進み具合を表示します。
4. **Restart now**(今すぐ再起動)をタップします。Marinaraが新しいチャンネルで再起動します。

ダウンロードにはインターネット接続と空き容量が必要です。アプリは、ダウンロードしたものを使う前に必ずチェックします。チャンネルが起動中に2回停止すると、アプリは**Latest Stable**に戻り、その理由を**Release Channel**に表示します。データがすでに**Latest Stable**で開けない形式になっている場合は、アプリはチャンネルにとどまります。

チャンネルがデータを今より新しい保存形式で保存する場合、アプリはまずデータをアプリ専用のストレージにバックアップします。アプリの**Latest Stable**では、新しい形式のデータを開けないことがあります。どこでも復元できるコピーを残すには、切り替える前に[バックアップをダウンロード](#keep-a-copy-of-your-data)してください。

<a id="update-a-pre-release-channel"></a>

### プレリリースのチャンネルを更新する

チャンネルに新しいバージョンがあると、Marinaraが起動時に確認します。**Download update**(アップデートをダウンロード)をタップし、準備ができたら**Restart now**をタップします。**Later**(後で)を選ぶと、次回また確認されます。

チャンネルのバージョンによっては、新しいバージョンのアプリそのものが必要です。その場合、**Release Channel**に先にアプリを更新するよう表示されます。[アプリを更新する](#update-the-app)を参照してください。

<a id="go-back-to-latest-stable"></a>

### Latest Stableに戻す

**Release Channel**で**Latest Stable**を選び、**Switch channel**、続いて**Restart now**をタップします。データの保存形式がアプリの**Latest Stable**で開ける形式より新しい場合、アプリは元に戻すことを拒否します。それを開ける**Latest Stable**がアプリのアップデートで届くまでチャンネルにとどまるか、切り替える前のバックアップを復元してください。

<a id="keep-a-copy-of-your-data"></a>

## データのコピーを取っておく

データはアプリ専用のストレージにあり、ほかのアプリからは読めません。アプリを削除したり**Clear storage**(ストレージを消去)を使ったりすると、Androidがデータを削除します。自動バックアップも同じストレージにあるため、一緒に削除されます。

1. **Settings → Data → Backup & restore**(設定 → データ → バックアップと復元)を開きます。
2. **Download backup**(バックアップのダウンロード)をタップします。アプリがダウンロードフォルダーにZIPファイルを保存します。
3. そのファイルを別のデバイスにコピーします。

> **Warning:** バックアップには、保存済みのAPIキーと、それを復号するファイルが入っています。絶対に共有しないでください。

### 新しいスマートフォンに移行する

Android 12以降では、Android標準のスマートフォン間のデータ移行で、2 GBまでのデータを移せます。2 GBを超えると何も移されず、そのことも知らされません。Googleのクラウドバックアップにデータが入ることはありません。先にバックアップを作成し、新しいスマートフォンでチャットを確認できるまで、古いスマートフォンを残しておいてください。

別のデバイスにあるMarinaraのアドレスとそのログインは移行されません。新しいスマートフォンで接続し直してください。

<a id="move-your-data-over-from-termux"></a>

## Termuxからデータを移す

Termuxにあるデータは、バックアップファイルを使ってアプリに移します。両方のアプリを同時にスマートフォンに入れておけるので、最初からやり直すことになっても何も失われません。

始める前に、[アプリをインストール](#install-the-app)します。空き容量も用意してください。インポートには、バックアップファイル自体のほかに、そのサイズの約2倍の空き容量が必要です。

1. TermuxでMarinaraを起動し、同じスマートフォンのChromeで`http://127.0.0.1:7860`を開きます。`PORT`や`HOST`を変更した場合や、証明書(`SSL_CERT`)を設定した場合は、代わりに、Termuxで`Local browser URL`のあとに表示されるアドレスを開きます。その行がなければ、`Starting Marinara Engine on`のあとに表示されるアドレスを開きます。
   Termux APKを使っている場合は、そのランチャーで**Open in browser**(ブラウザーで開く)、続いて**Retry connection**(接続を再試行)をタップします。APK自体のウィンドウではバックアップを保存できないため、使わないでください。
2. Marinaraが返信と画像の生成を終えるまで待ちます。それから**Settings → Data → Backup & restore**(設定 → データ → バックアップと復元)を開き、**Download backup**(バックアップのダウンロード)をタップします。Chromeが、`marinara-backup-`のあとに日付が続く名前のファイルをダウンロードフォルダーに保存します。
3. Androidアプリを開き、**Start Marinara Engine**(Marinara Engineを起動)をタップします。**Settings → Data → Backup & restore**を開き、**Import profile (JSON/ZIP)**(プロファイルをインポート)をタップしてファイルを選びます。見つかった内容がアプリに一覧表示されます。**Import**(インポート)をタップし、**Profile import complete with warnings**(プロファイルのインポートが警告付きで完了しました)と表示されるまで待ちます。警告には、オフの状態で移されたものが示されます。
4. APIキーを入力し直し、使いたいものをオンにして、エージェントをインストールし直します。
5. Termuxを削除すると、そのデータも一緒に消えます。削除する前に、すべて移っているか確認してください。チャットと画像を見て確かめます。次に、ファイルアプリでバックアップファイルを開き、中の`RESTORE.txt`を読みます。Marinaraが読み取れなかったファイルやフォルダーがある場合は、このメモの最後にその名前を示す警告があり、その部分は移っていません。足りないものがなければ、バックアップファイルをダウンロードフォルダーから削除するか、安全な場所に移します。このファイルには、すべてのチャットと保存済みのAPIキーが入っています。

うまくいかなかった場合:

- **ZIPにアセットファイルが足りないとアプリに表示される。** **Cancel**(キャンセル)をタップして、新しいバックアップを作成します。もう一度同じファイルの名前が表示される場合は、TermuxのMarinaraがそのファイルを読み取れません。そのままインポートしてください。残りは移されます。
- **`Import failed: ENOSPC: no space left on device`と表示される。** スマートフォンの空き容量がありません。アプリのデータは元のままです。空き容量を増やしてから、もう一度インポートしてください。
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
- 拡張機能。Marinaraがスマートフォンで動いている間は、Professor Mariが書いてくれたものでもオンにできません。インポートした拡張機能は、すべて他の人が作ったものとして扱われます。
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
4. **Check before sending**(送信前に確認)をタップします。報告に含まれる内容がすべて表示されます。変更したり取り除いたりするには、**Go back**(戻る)をタップします。
5. **Send**(送信)をタップします。

うまくいかなかった場合は、理由が表示され、書いた内容はそのまま残ります。**Try again**(もう一度試す)をタップしてください。

報告はDiscordのMarinaraチームに届き、90日後に削除されます。連絡先が含まれないため、報告に返信することはできません。返信が必要な場合は、こちらにメールを送ってください: marinara_spaghetti@proton.me

ほかのウェブサイトを開くときと同じように、リクエストによってインターネット上のアドレスも相手に伝わります。アプリで別のデバイスのMarinaraを開いているときは、そのMarinaraのアドレスも伝わります。

## 関連ガイド

- [Marinara Engineのインストール](../INSTALLATION.md)
- [Marinara Engineのアップデート](../UPGRADING.md)
- [Marinaraのバックアップと復元](../data/backup-and-restore.md)
- [リモートアクセス: ログインとIP許可リスト](../REMOTE_ACCESS.md)
