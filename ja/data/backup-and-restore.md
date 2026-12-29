# Marinaraのバックアップと復元

Marinara Engineのデータのコピーを保存し、後から戻す方法を説明します。アップデートの前、新しいデバイスへの移行前、[データを消去する](clearing-data.md)前に行ってください。

## 使う方法の選び方

| 方法 | 作られるもの | 用途 |
| --- | --- | --- |
| **Download Backup** | すべてのデータとファイルを収めた`.zip`。 | すべてをまるごと1つにしたコピー。 |
| **Export Profile** | アカウントのデータ(キャラクター、チャット、ロアブックなど)だけを収めた小さめのファイル。 | 秘密の値を含まないコピーや、他のツール向けのファイル。 |

`.zip`は、たくさんのファイルを1つにまとめたファイルです。ダウンロード、エクスポート、復元は、どれも**Settings → Data → Backup & Restore**(設定 → データ → バックアップと復元)で行えます。

**始める前に:** Marinaraを動かしているコンピューターでは、これらの機能はそのまま使えます。スマートフォン、タブレットなどの別のデバイスから使う場合は、サーバーに管理者用のシークレットを設定し、同じ値を**Settings → Advanced → Server & Updates → Admin Access**(設定 → 詳細設定 → サーバーとアップデート → 管理者アクセス)に入力してください。管理者用のシークレットは、サーバーの`.env`ファイルに`ADMIN_SECRET`という設定で書くパスワードです。[サーバー設定リファレンス](../CONFIGURATION.md)の「Privileged APIs (ADMIN_SECRET)」のセクションと[リモートアクセス](../REMOTE_ACCESS.md)を参照してください。

## Download Backup

1. **Settings → Data → Backup & Restore**を開きます。
2. **Download Backup**をクリックします。ボタンの表示は**Creating backup…**になります。
3. ブラウザーが確認したらファイルを保存します。または、ダウンロードフォルダーで見つけます。

`.zip`には次のものが入っています。

- 保存済みのテキストデータ(キャラクター、チャット、ロアブック、プリセット、接続、設定)
- アップロードしたファイルと生成したファイル(アバター、スプライト、背景、ギャラリーの画像、フォント、カスタム絵文字とスタンプ、自分で設定した通知音など)
- `.encryption-key`ファイル(存在する場合)。iPhoneとiPadのアプリにはありません([暗号化キーのファイルを残す](where-data-is-stored.md#keep-the-encryption-key-file)を参照)
- 手作業での復元方法を書いた`RESTORE.txt`のメモ([手作業での復元](#restore-by-hand)を参照)

フォルダー名については、[Marinaraがデータを保存する場所](where-data-is-stored.md)を参照してください。

> **Warning:** バックアップには、保存済みのAPIキーと、それを復号する`.encryption-key`ファイルが入っています。絶対に共有しないでください。他人に見られない場所に保管してください。

AndroidとiPhone、iPadでは、アプリのデータフォルダーに手が届きません。そのため、デバイスの外にコピーを取り出すには**Download Backup**を使います。

うまくいかなかった場合: 「Backup preparation timed out after one hour.」と表示されたら、もう一度試してください。別のデバイスからダウンロードできない場合は、**Admin Access**を確認してください(上記を参照)。

<a id="automatic-backups"></a>

## 自動バックアップ

Marinaraは、動かしているコンピューター上で、スケジュールに沿って完全バックアップを作れます。

1. **Settings → Data → Backup & Restore**を開きます。
2. **Automatic backups**をオンにします。
3. **Daily**、**Weekly**、**Monthly**のいずれかを選びます。
4. **Automatic backups kept**を1から9999までの範囲で設定します。

Marinaraは、オンにしてまもなく最初のバックアップを作ります。実行のたびに、新しいバックアップを設定した数まで残し、古い自動バックアップを削除します。**Download Backup**で作ったバックアップは削除しません。

自動バックアップは、データフォルダー内の`backups/`フォルダーにあります。最新のものは`marinara-automatic-backup.zip`です。古いものは、名前に日付と時刻が付きます。形式は**Download Backup**と同じです。

新しいアーカイブが完成するまで古いものが残るため、実行のたびに完全なアーカイブ1つ分の空き容量が必要です。空き容量が足りないと、Marinaraはその回をスキップし、設定の横に理由を表示します。空き容量ができたら、再試行します。

> **Tip:** データフォルダーの外にも、コピーをもう1つ置いてください。ディスクの故障やアプリの消去では、自動バックアップも一緒に消えます。

<a id="export-a-profile"></a>

## プロファイルのエクスポート

1. **Settings → Data → Backup & Restore**を開きます。
2. **Export Profile**をクリックします。同じタイトルのウィンドウが開きます。
3. 形式を選びます。
4. ブラウザーがファイルをダウンロードします。

- **Marinara Native**は、キャラクター、ペルソナ、チャット、ロアブック、プリセット、エージェント、テーマ、Personal Extensionのコード、メディアを保持します。APIキー、Webhookのリンク、一部のチャット設定、1つのインストールに属する設定は復元されません([キーの再入力](#enter-your-keys-again)を参照)。Marinaraで復元できます。
- **Compatible JSON**は、他のツール向けに、素のキャラクター、ペルソナ、ロアブックのファイルを集めた`.zip`を作ります。Marinaraでは復元できません。

ネイティブ形式のプロファイルは、`marinara-profile.json`としてダウンロードされます。大きすぎる場合、MarinaraはZIPファイルを代わりに提案します。**Export ZIP**をクリックすると、`marinara-profile.zip`がダウンロードされます。

ネイティブ形式のプロファイルにはPersonal Extensionのコードも残りますが、有効かどうかの状態と承認は残りません。復元された拡張機能はすべて無効の状態で入ります。**Settings → Addons**で、もう一度確認してください。

ネイティブ形式のプロファイルには、正規表現スクリプト、そのフォルダー、各フォルダーの一時停止設定も残ります。個別のスクリプトをJSONで共有するには、[正規表現スクリプト](../extending/regex-scripts.md#import-and-replace-scripts)を参照してください。

## Import Profileでの復元

**Import Profile**は、プロファイルのファイルまたは**Download Backup**の`.zip`を読み込みます。

1. **Settings → Data**を開きます。
2. **Backup & Restore**で**Import Profile (JSON/ZIP)**をクリックします。
3. `marinara-profile.json`、`marinara-profile.zip`、またはバックアップの`.zip`を選びます。ボタンの表示は**Scanning Profile...**になります。
4. **Import Profile**ウィンドウを読みます。Marinaraが見つけた内容が一覧表示されます。Marinaraにすでにある項目は、ファイル側のバージョンに置き換えられます。ただし、[足りないものだけを追加する](#only-add-whats-missing)場合は置き換えられません。
5. 続けるなら**Import**を、やめるなら**Cancel**をクリックします。ボタンの表示は**Importing Profile...**になります。Marinaraはまずデータの安全用コピーを保存し、その後に進捗バーが続きます。完了すると、プロファイルをインポートしたというメッセージが表示されます。

うまくいかなかった場合:

- `localhost`、`127.0.0.1`、`[::1]`以外でMarinaraを開いている場合、プロファイルのインポートにはHTTPSが必要です。エラーは「Profile import requires HTTPS outside local development.」です。HTTPSのアドレスでMarinaraを開いてください。
- `.zip`の中にメディアのファイルが一部欠けていても、インポートは最後まで進みます。欠けているものを列挙した警告が表示され、Marinaraは残りをインポートします。
- ディスクの空き容量が足りず安全用コピーを保存できない場合、何もインポートされません。エラーは「Nothing was imported, because a safety copy could not be saved first.」で始まります。完全バックアップ1つ分ほどの空き容量を作ってから、もう一度インポートしてください。
- インポートで置き換えられるファイルを安全用コピーに含められなかった場合、何もインポートされません。エラーにそのファイルの名前が表示されます。そのファイルを開いているアプリを閉じてから、もう一度インポートしてください。

同じプロファイルを2回インポートすると、Marinaraは項目をコピーせずに更新します。かなり古いバージョンのプロファイルでは、重複が作られることがあります。

<a id="only-add-whats-missing"></a>

### 足りないものだけの追加

削除したものを、その後の変更を失わずに取り戻すには、**Import Profile (JSON/ZIP)**の上にある**Keep my current versions**(現在の内容を保持し、足りない項目だけ追加)をオンにしてから、上の手順でインポートします。Marinaraにすでにある項目とファイルはすべてそのまま残り、Marinaraにないものだけが追加されます。これには、取り戻したかった項目だけでなく、ファイルの保存後に削除したもの(個々のメッセージやロアブックのエントリーなど)がすべて含まれます。長期記憶は1つの項目として扱われます。Marinaraにすでに長期記憶が少しでもあれば、ファイルの長期記憶は追加されません。

何も置き換えないため、Marinaraは安全用コピーを保存しません。また、**Undo Last Import**(前回のインポートを元に戻す)では、引き続きこの1つ前のインポートを元に戻せます。

かなり古いバージョンのプロファイルでは、これはできません。こうしたプロファイルは、常に今ある項目とは別に項目を追加します。**Import Profile**ウィンドウにもそのことが表示されます。

### インポートを元に戻す

項目を置き換えるインポートの前には毎回、Marinaraがデータ全体のコピーを、データフォルダー内の`backups/`フォルダーに保存します。ファイル名は`marinara-before-import-`で始まり、その後に日付と時刻が続きます。インポートが完了すると、その前のインポートのときのコピーは削除されるため、残るのは最新の1つだけです。

1. **Settings → Data → Backup & Restore**を開きます。
2. **Undo Last Import**をクリックします。その下の行に、安全用コピーを保存した日時が表示されます。
3. 表示されたウィンドウで**Undo Last Import**をクリックして確定します。

元に戻すと、前回のインポートで置き換えられた項目とファイルが、インポート前のものに戻ります。インポートの後でそれらの項目を変更していた場合、その変更は失われます。それ以外はそのまま残り、インポートで追加された項目も残ります。インポートを元に戻せるのは1回だけで、その後、安全用コピーは削除されます。

インポート時には、安全のために一部の項目がオフになります。元に戻しても、それらはオンに戻りません。次のものは手作業でもう一度オンにしてください。

- 使用中のテーマ
- Personal Extensions(**Settings → Addons**でもう一度確認)
- スクリプトまたはWebhookを実行するカスタムツール
- Professor Mariの記憶

インポートで接続のAPIキーが消去された場合は、キーを入力し直してください([キーの再入力](#enter-your-keys-again)を参照)。その接続がデフォルトの接続またはフォールバック接続だった場合は、もう一度そのように設定してください。

インポートで置き換えられた分岐のチャットは、分岐元のチャットとのつながりが切れたままです。このつながりはインポートの時点ですでに外れていて、元に戻しても戻りません。

かなり古いバージョンのプロファイルは項目を追加するだけなので、Marinaraは安全用コピーを保存せず、元に戻すものもありません。

停電などで、Marinaraがインポートや元に戻す操作の途中で止まった場合、一部の項目だけが置き換えられていることがあります。次にMarinaraを開くと、「The last profile import or undo did not finish」というメッセージが表示されます。その中の**Open Backup & Restore**(バックアップと復元を開く)をクリックし、上の手順で**Undo Last Import**を使って、項目を元のバージョンに戻してください。

安全用コピーは、完全バックアップと同じだけの容量を使います。インポートを元に戻さずにその容量を空けるには、**Backup & Restore**で**Delete Safety Copy**(安全用コピーを削除)をクリックして確定します。データはそのまま残りますが、そのインポートは元に戻せなくなります。古いバージョンのMarinaraがインポートの途中で止まった場合、**Delete Safety Copy**だけが表示されることがあります。そのときのコピーは元に戻す操作には使えませんが、削除はできます。

<a id="enter-your-keys-again"></a>

## キーの再入力

**Import Profile**は、**Download Backup**の`.zip`からでも、APIキーとWebhookのリンクを復元しません。APIキーとは、サービスが発行する秘密のコードです。プロファイルのファイルと、バックアップの中のプロファイルでは、これらの値が空になっています。そのため、新しいコンピューターにインポートした後は、次の手順で入力し直します。

1. 上部バーから**Connections**を開きます。
2. 使っているアカウントを1つずつ開き、APIキーを入力して保存します。[AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)を参照してください。
3. Webhookのリンクを使うカスタムツールごとに、リンクを入力し直します。

アドレスやキーを含む一部のチャット設定(Discord、DeepL、Intiface)も、空の状態で戻ります。各チャットの**Chat Settings**で入力し直してください。

一部の設定は、それを設定したインストールに属します。プロファイルにはこれらの設定が含まれず、インポートしても、このインストールにすでにある設定がそのまま残ります。新しいコンピューターでは、次の設定をもう一度行ってください。

- プッシュ通知([Notifications](../settings/settings-overview.md#notifications)を参照): **Send push notifications**(プッシュ通知を送信)、**ntfy server**(ntfyサーバー)、**Topic**(トピック)
- Professor Mariの**Permissions mode**(権限モード)、**Runtime**(ランタイム)、**Read the handbook before the first write**(最初の書き込み前にハンドブックを読む)
- **Allow custom Agent imports**(カスタムエージェントのインポートを許可)と**Allow third-party extension imports**(サードパーティー製拡張機能のインポートを許可)
- 読み上げサービスと音声認識サーバーのアドレスとAPIキー。声やそのほかの音声の設定は、引き続きプロファイルに含まれます。

インポートで、同じインストールにすでに設定したキーが空になることはありません。

<a id="move-to-a-new-computer"></a>

## 新しいコンピューターへの移行

1. 新しいコンピューターにMarinaraをインストールして起動します。[インストール](../INSTALLATION.md)を参照してください。
2. **Settings → Data → Backup & Restore**を開き、**Import Profile (JSON/ZIP)**をクリックします。
3. **Download Backup**の`.zip`またはプロファイルのファイルを選び、**Import**をクリックします。
4. 上で説明したとおり、APIキーを入力し直します。

バックアップに入っているキーのファイルが役に立つのは、次のようにデータフォルダー全体を手作業でコピーする場合だけです。

<a id="restore-by-hand"></a>

## 手作業での復元

**Import Profile**が使えない場合にだけ使ってください。`.zip`の中には、たとえば`marinara-backup-...`のようなフォルダーが1つあり、`RESTORE.txt`のメモが入っています。

1. Marinaraを停止します。
2. バックアップを展開します。
3. 展開したフォルダーから、各フォルダーと`.encryption-key`ファイルを、データフォルダーへコピーします。[Marinaraがデータを保存する場所](where-data-is-stored.md)を参照してください。
4. Marinaraを起動します。

`.encryption-key`ファイルは`storage`フォルダーと一緒に置いてください。そうしないと、保存済みのAPIキーを読み取れません。iPhoneやiPadのアプリのバックアップにはこのファイルがないため、APIキーを入力し直してください。

**Backup & Restore**の**Existing backups**(既存のバックアップ)一覧には、[データを消去](clearing-data.md)したときに**Save a backup first**(先にバックアップを保存)が作ったバックアップのフォルダーが表示されます。この一覧で削除するまで、フォルダーは残ります。

## 関連ガイド

- [Marinaraがデータを保存する場所](where-data-is-stored.md)
- [データの消去とリセット](clearing-data.md)
- [Marinara Engineのアップデート](../UPGRADING.md)
- [AIプロバイダーへの接続](../connections/connecting-to-a-provider.md)
- [リモートアクセス: ログインとIP許可リスト](../REMOTE_ACCESS.md)
