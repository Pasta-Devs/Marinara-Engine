# Marinara Engineのアップデート

Marinara Engineを新しいバージョンにアップデートする方法、アプリ内でアップデートを確認する方法、問題が起きたときに元のバージョンへ戻す方法を説明します。アップデートしてもチャットと設定はそのまま残ります。

## どのアップデート方法を使うか

| インストールした方法 | アップデートの方法 |
| --- | --- |
| デスクトップアプリ | アプリに表示されたら、**Install and restart**(インストールして再起動)をクリックします。[デスクトップアプリ](#desktop-app)を参照してください。 |
| Androidアプリ | アプリを入手した場所からアップデートします。[Androidアプリ](#android-app)を参照してください。 |
| DockerまたはPodman | 新しいイメージを取得して再起動します。[DockerまたはPodman](#docker-or-podman)を参照してください。 |
| Windowsインストーラーまたは`start.bat` | Marinaraを終了して、もう一度開きます。[Windows](#windows)を参照してください。 |
| macOSまたはLinuxの`start.sh` | `./start.sh`をもう一度実行します。[macOSとLinux](#macos-and-linux)を参照してください。 |
| AndroidのTermux | ランチャーを実行するか、Termux APKを使います。[Android (Termux)](#android-termux)を参照してください。 |
| iPhoneまたはiPadのアプリ | App Storeで公開されたあとは、アップデートはApp Storeから届きます。[iPhoneとiPad](#iphone-and-ipad)を参照してください。 |
| iPhoneまたはiPadのSafari | Marinaraを動かしているデバイスをアップデートします。[iPhoneとiPad](#iphone-and-ipad)を参照してください。 |

表のWindows、`start.sh`、Termuxの行は、Marinaraを動かす以前からの方法で、バージョン3.0が最後のバージョンです。アプリに切り替えるには、[既存のインストールからアプリに移行する](#move-an-existing-install-into-an-app)を参照してください。

<a id="back-up-first"></a>

## 事前のバックアップ

バージョンを大きく飛ばす前には、バックアップを作成してください。古いバージョンに戻す可能性があるときは、必ず作成してください。

1. **Settings**(設定)を開きます。
2. **Data**(データ)タブを開きます。
3. **Backup & restore**(バックアップと復元)セクションを探します。
4. **Download backup**(バックアップのダウンロード)をクリックします。
5. `.zip`ファイルを安全な場所に保存します。

処理中はボタンの表示が**Creating backup…**に変わります。完了すると、ブラウザーがデータの`.zip`を保存します。復元については[Marinaraのバックアップと復元](data/backup-and-restore.md)を参照してください。

## プラットフォーム別のアップデート

Marinaraをインストールした方法に合う節を選んでください。gitのコピーとは、Gitというツールでインストールしたコピーのことです。Windowsインストーラーでのインストールや、`git clone`で取得したものも含みます。

<a id="desktop-app"></a>

### デスクトップアプリ

アプリは、起動時に新しいバージョンがあるかを確認します。

1. 新しいバージョンがあるとアプリに表示されたら、**Install and restart**(インストールして再起動)をクリックします。
2. アプリが新しいバージョンをダウンロードし、Marinaraを停止して再び起動するまで待ちます。

Linuxで`.deb`からインストールしたアプリは、自分自身を置き換えられません。代わりに**Open the download page**(ダウンロードページを開く)が表示されます。この場合の手順、すぐに確認する方法、自動の確認をオフにする方法は、[アプリをアップデートする](installation/desktop-app.md#update-the-app)を参照してください。

<a id="android-app"></a>

### Androidアプリ

アプリは、新しいバージョンがあるかを自分では確認しません。新しいバージョンは、アプリを入手した場所から入手してください。

- Google Playからアプリをインストールした場合は、Google Playがアップデートします。
- GitHubのファイルからインストールした場合は、スマートフォンで[最新のAndroidアプリをダウンロード](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android-app.apk)します。ダウンロードしたファイルを開き、Androidに今のアプリへ上書きインストールさせます。

> **Warning:** 先にアプリを削除しないでください。アプリを削除すると、Androidがチャットとキャラクターも一緒に削除します。

### Windows

ランチャーは、起動したときにMarinaraをアップデートします。

> **Note:** Windowsインストーラーと`start.bat`で使えるのは、バージョン3.0までです。それより後のバージョンを使うには、[既存のインストールからアプリに移行する](#move-an-existing-install-into-an-app)を参照してください。

1. Marinara Engineを終了します。
2. デスクトップかスタートメニューのショートカットから開き直すか、`start.bat`を実行します。

ランチャーが最新のコードを取得し、変更された部分を再インストールし、ビルドし直して新しいバージョンを起動します。自分でコードを変更していた場合は、その変更をいったん退避し、アップデート後に元に戻します。退避できない場合は、今のバージョンのままにして、その旨を表示します。アップデートの前にはデータをコピーし、データを読み取れないほど古いバージョンをインストールするアップデートはスキップします([古いバージョンへダウングレードする](#downgrading-to-an-older-version)を参照)。このコピーには、自動バックアップ(データフォルダー内の`backups/`フォルダーにある`marinara-automatic-backup`のZIPファイル)は含まれません。そのフォルダーにあるほかのバックアップは、通常どおりコピーされます。

1回だけアップデートを飛ばすには、`start.bat --skip-update`を実行します。起動のたびにインストール済みのバージョンを保つには、プロジェクトの`.env`に`AUTO_UPDATE_ENABLED=false`を設定します。これでオフになるのは自動アップデートだけです。手動のコマンドと**Settings → Advanced → Server & updates → Check for updates**(設定 → 詳細設定 → サーバーとアップデート → アップデートの確認)は引き続き使えます。

Node.jsが古いとランチャーに表示された場合は、Node.js 24 LTS(Long Term Support。推奨される安定版)をインストールしてから、Marinaraを起動し直します。GitHubのReleasesページから最新のインストーラーをダウンロードして実行することもできます。

<a id="macos-and-linux"></a>

### macOSとLinux

> **Note:** `start.sh`で使えるのは、バージョン3.0までです。それより後のバージョンを使うには、[既存のインストールからアプリに移行する](#move-an-existing-install-into-an-app)を参照してください。

1. Marinara Engineを終了します。
2. Marinaraのフォルダーからランチャーを実行します。

```bash
./start.sh
```

ランチャーが最新のコードを取得し、変更された依存パッケージを再インストールし、ビルドし直して新しいバージョンを起動します。1回だけ飛ばすには`./start.sh --skip-update`を使います。自動アップデートをオフにするには、`.env`に`AUTO_UPDATE_ENABLED=false`を設定します。Node.jsが古い場合は、Node.js 24 LTSをインストールしてからランチャーを実行し直します。

<a id="docker-or-podman"></a>

### DockerまたはPodman

コンテナーは、ランチャーではなく新しいイメージを取得してアップデートします。バックアップを作成してから、Composeファイルのあるフォルダーで次のコマンドを実行してください。

```bash
docker compose pull && docker compose up -d
```

Podmanでは、代わりに`podman compose`を使います。リリースイメージは`ghcr.io/pasta-devs/marinara-engine:X.Y.Z`と`:latest`、および対応する`-lite`タグです。pullしても、`marinara-data`ボリュームの中のデータには影響しません。[コンテナーでのインストール](installation/containers.md)を参照してください。

### Android (Termux)

Termuxは、Marinaraのために小さなLinux環境を動かすAndroidアプリです。Termuxのランチャーは、実行するたびにMarinaraをアップデートします。

> **Note:** TermuxとTermux APKで使えるのは、バージョン3.0までです。それより後のバージョンを使うには、[既存のインストールからアプリに移行する](#move-an-existing-install-into-an-app)を参照してください。

1. Termuxを開きます。
2. ランチャーを実行します。

```bash
cd Marinara-Engine
./start-termux.sh
```

ランチャーはコードをアップデートし、必要に応じてNode.jsをアップグレードし、ビルドし直してサーバーを起動します。アップデートで問題が起き、今のコピーのまま使いたいときは、`--skip-update`を付けます。自動アップデートをオフにするには、プロジェクトの`.env`に`AUTO_UPDATE_ENABLED=false`を設定します。

Termux APKを使っている場合は、[最新のTermux APK](https://github.com/Pasta-Devs/Marinara-Engine/releases/latest/download/marinara-engine-android.apk)(`marinara-engine-android.apk`)をダウンロードして開き、Androidにアプリをアップデートさせます。その後Marinara Engineを開き、**Install / Start Marinara**(Marinaraのインストール/起動)をタップして、Termux側のコピーをアップデートして起動します。アップデートの際に、署名の認証情報やシークレットを求められることはありません。

<a id="iphone-and-ipad"></a>

### iPhoneとiPad

**iPhoneとiPadのアプリの場合:** アプリは、デバイス自体でMarinaraを動かします。アプリはテスト中で、Appleに承認されしだいApp Storeで公開されます。その後のアップデートはApp Storeから届きます。[アプリをアップデートする](installation/iphone-app.md#update-the-app)を参照してください。アプリで別のデバイスのMarinaraを開いている場合は、そのデバイスのMarinaraもアップデートしてください。

> **Warning:** アップデートのためにアプリを削除しないでください。アプリを削除すると、iOSがチャットとキャラクターも一緒に削除します。

**Safariやホーム画面のアイコンの場合:** Marinaraは別のデバイスで動いています。アイコンはPWAです。PWAとは、ホーム画面に保存してアプリのように開けるWebサイトのことです。

1. Marinaraのサーバーを動かしているコンピューター、コンテナーのホスト、Androidデバイスをアップデートします。上にあるそのデバイスの節を参照してください。
2. ホーム画面のアプリか、Safariのタブを再読み込みします。

Safariが古いビルドを表示し続ける場合は、PWAをインストールし直します。[PWAの削除と再インストール](installation/ios-pwa.md#clearing-and-reinstalling-the-pwa)を参照してください。

<a id="manual-update-git-copy-no-launcher"></a>

### 手動アップデート(gitのコピー、ランチャーなし)

ランチャーではなく`pnpm start`でgitのコピーを動かしている場合は、この方法を使います。次のコマンドはMarinaraのフォルダーで実行します。

1. 最新の安定版のコードを取得します。

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
```

2. そのコードに移動します。

```bash
git merge --ff-only origin/main || git checkout --detach origin/main
```

3. 依存パッケージを再インストールし、ビルドし直して起動します。

```bash
pnpm install --force --frozen-lockfile
pnpm build
pnpm start
```

staging(テスター向け)版では、手順1と2の代わりに次の2つのコマンドを実行します。

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

> **Warning:** stagingのビルドは、リリース前のテスター向けビルドです。使う前にデータをバックアップしてください。

<a id="move-an-existing-install-into-an-app"></a>

## 既存のインストールからアプリに移行する

Windowsインストーラー、`start.bat`と`start.sh`のランチャー、Termuxで使えるのは、バージョン3.0までです。それより後のバージョンは、デスクトップアプリ、Androidアプリ、iPhoneアプリ、Dockerで提供されます。サーバーやNASなどでMarinaraをヘッドレス(ウィンドウなし)で動かす使い方は、今後もDockerまたはPodmanでサポートされます。[ソースコードからの手動セットアップ](installation/macos-linux.md#manual-setup-without-the-launcher)は引き続き使えます。

どちらのアプリも、データをコピーします。既存のインストールはそのまま残るので、削除するまではいつでも戻れます。

### バージョン3.0を使い続ける場合

バージョン3.0のインストールはそのまま動きますが、それより後のバージョンは届きません。

- ランチャーは、起動するたびにターミナルにお知らせを表示します。アプリの入手先と、このセクションへのリンクが書かれています。
- Marinaraでは、サーバーの管理者に**Marinara Engine is an app now**(Marinara Engineはアプリになりました)というバナーが表示されます。バナーは閉じられます。**Settings → Advanced → Server & updates**には、アプリとこのセクションへのリンクが残ります。
- 新しいバージョンにランチャーが含まれなくなると、ランチャーはアップデートせず、今あるバージョンを起動します。**Check for updates**には新しいバージョンが引き続き表示されますが、**Apply update**の代わりに「No further updates for this way of installing」(このインストール方法へのアップデートは終了しました)と表示されます。

### Windowsインストーラーまたはランチャーからデスクトップアプリへ

1. Marinaraを終了します。
2. デスクトップアプリをインストールします。[デスクトップアプリのインストールガイド](installation/desktop-app.md)を参照してください。
3. アプリを起動します。**Do you already use Marinara Engine on this computer?**(このコンピューターですでにMarinara Engineを使っていますか?)と表示されたら、**Bring my data**(データを引き継ぐ)をクリックし、既存のインストールのフォルダーを選びます。

アプリがコピーするものと確認することについては、[以前のインストールからデータを引き継ぐ](installation/desktop-app.md#bring-your-data-from-an-earlier-install)を参照してください。スマートフォンでこのコンピューターのMarinaraを開いている場合は、[ほかのデバイスから接続できるようにする](installation/desktop-app.md#let-other-devices-connect)の手順も行ってください。

### ランチャーからDockerまたはPodmanへ

サーバーなどでMarinaraをヘッドレスで動かしている場合の方法です。お使いのコンピューター向けのデスクトップアプリがない場合(ARMプロセッサーのLinuxなど)や、コンテナーを使いたい場合にも、この方法を使ってください。

1. 既存のインストールでバックアップを作成します。[事前のバックアップ](#back-up-first)を参照してください。
2. Marinaraを終了します。
3. コンテナーをインストールします。[コンテナーでのインストール](installation/containers.md)を参照してください。
4. 新しいMarinaraにバックアップをインポートします。[新しいコンピューターへの移行](data/backup-and-restore.md#move-to-a-new-computer)を参照してください。

### TermuxからAndroidアプリへ

Termuxでバックアップを作成し、Androidアプリでインポートします。[Termuxからデータを移す](installation/android-app.md#move-your-data-over-from-termux)を参照してください。

### iPhoneとiPadのアプリに移行する

Safariやホーム画面のアイコンから開いている場合も、チャットは、Marinaraを動かしているコンピューターまたはサーバーにあります。次の2つから選べます。

- **そのまま残す。** アプリをそのMarinaraに接続します。何も移す必要はありません。[別のデバイスのMarinaraに接続する](installation/iphone-app.md#connect-to-marinara-on-another-device)を参照してください。
- **iPhoneやiPadに移す。** その後は、ほかのデバイスは必要ありません。Marinaraを動かしているデバイスでバックアップを作成し、アプリでインポートします。[別のMarinaraからデータを移す](installation/iphone-app.md#move-your-data-over-from-another-marinara)を参照してください。

## アプリ内からのアップデート

MarinaraはGitHubを確認して、新しいバージョンがあるかを調べられます。インストールによっては、ブラウザーからアップデートを適用することもできます。デスクトップアプリは自分自身をアップデートし、スマートフォンのアプリにはアップデートの確認機能がありません。そのため、このセクションはどのアプリにも当てはまりません。

1. **Settings**(設定)を開きます。
2. **Advanced**(詳細設定)タブを開きます。
3. **Server & updates**(サーバーとアップデート)セクションを探します。

### リリースチャンネルを選ぶ

**Release channel**(リリースチャンネル)で、どのビルドを追うかを決めます。

- **Latest stable:** `vX.Y.Z`のタグが付いたリリースです。通常はこちらを選びます。
- **Staging/UAT:** リリース前のテスター向けビルドで、未完成の場合があります。選ぶと「Staging builds are pre-release tester builds. Back up your app data before applying them.」という警告が表示されます。
- Marinaraチームが一覧に加えたほかのプレリリースのブランチも、それぞれの警告付きでここに表示されます。一覧はリポジトリの `release-channels.json` です。コンテナのインストールでは、イメージがあるLatest stableとStaging/UATだけが表示されます。

デスクトップアプリには独自の **Release channel** の選択肢があります。[プレリリースのチャンネルに切り替える](installation/desktop-app.md#switch-to-a-pre-release-channel)を参照してください。スマートフォンのアプリやGitのコマンドを含む、すべてのインストール方法については[リリースチャンネル](installation/release-channels.md)を参照してください。

サーバーを動かしているコンピューター上のブラウザーで別のチャンネルを選ぶと、アップデートのボタンが**Switch to**とチャンネル名の表示に変わります。このボタンは通常のアプリ内アップデートがオフでも動き、実行中は**Switching…**と表示されます。別のデバイスからは、後述の**Apply update**(アップデートの適用)の条件を満たさないかぎり、この操作はできません。

### Check for updates

**Check for updates**(アップデートの確認)をクリックします。処理中はボタンに**Checking…**と表示されます。ボタンの下には、**Release**のバージョン、**Build**のコミットコード、わかる場合は**Branch**が表示されます。

- 最新の状態なら、緑の行に「You're up to date on」とリリースチャンネル、バージョンが表示されます。
- 新しいリリースがある場合は、「vX.Y.Z available」と表示されたカードに**Release notes**リンクが付きます。
- gitのコピーが遅れている場合は、カードに「N commits behind」と表示されます。コミットとはコードに保存された変更1件のことなので、この数にはまだリリースされていない作業も含まれることがあります。

リリースの確認結果は約15分、コミット数は約5分キャッシュされます。そのため、すぐにもう一度クリックしても同じ数字が表示されることがあります。

確認に失敗すると「Could not check for updates. Try again later.」と表示されます。たいていはネットワークかGitHub側の問題です。

### Apply update

**Apply update**(アップデートの適用)は、ブラウザーからgitのコピーをアップデートします。このボタンは、次の条件がすべて満たされている場合にだけ表示されます。

- gitのコピーでインストールしていること。コンテナーやその他のインストールでは、この方法で適用できません。
- ブランチが`main`、`master`、`staging`、一覧にあるリリースチャンネルのブランチのいずれかか、detached状態のチェックアウトであること。それ以外のブランチにあるコピーは開発用のチェックアウトとみなされ、Marinaraは適用を拒否します。
- サーバーの管理者が、サーバーの`.env`ファイルに`UPDATES_APPLY_ENABLED=true`を設定していること。
- `UPDATES_APPLY_DISABLED`が設定されていないこと。これはチャンネルの切り替えも含めてすべての適用を止める設定で、開発者向けのランチャーが設定します。

サーバーを動かしているコンピューターから適用する場合は、管理者用シークレットは不要です。Marinaraを`http://127.0.0.1:7860`または`http://localhost:7860`で開いてください。

次の2つの設定で、この扱いが変わります。

- リバースプロキシやトンネルが提供するアドレスは、別のデバイスとして扱われます。`REQUIRE_AUTH_FOR_LOOPBACK_PROXY=false`を設定すると、そうした訪問者もローカルとして扱われ、ローカルでは管理者用シークレットが不要になる扱いも適用されます。公開しているプロキシやトンネルでは、この設定をオンのままにしてください。
- `MARINARA_REQUIRE_ADMIN_SECRET_ON_LOOPBACK=true`を設定すると、ローカルからのリクエストでもシークレットが必要になります。

別のデバイスからの適用は、デフォルトでオフです。次の3つがすべて必要です。

- サーバーの`.env`に`UPDATES_ALLOW_REMOTE_APPLY=true`が設定されていること。
- サーバーの`.env`に`ADMIN_SECRET`が設定されていること。これは、危険を伴う操作のための2つ目のパスワードです。
- 同じシークレットが、手元のデバイスの**Settings → Advanced → Server & updates → Admin access**(設定 → 詳細設定 → サーバーとアップデート → 管理者アクセス)に保存されていること。

**Apply update**をクリックします。サーバーがコードを取得し、再インストールし、ビルドし直して停止するまでの間、ボタンには**Updating…**と表示されます。その後「Update applied successfully. Please relaunch the app to use the new version.」と表示されます。Marinaraを起動し直せば完了です。

うまくいかなかった場合: **Apply update**が表示されないときは、その理由をMarinaraが表示します。

- コンテナーでのインストールでは、イメージのタグと、ホストで実行する`docker compose pull && docker compose up -d`コマンドが表示されます。
- 適用がオフになっているgitのコピーでは、コピーして使える手動のコマンドが表示されます。
- 新しいバージョンにランチャーが含まれなくなったインストールでは、「No further updates for this way of installing」と表示されます。[既存のインストールからアプリに移行する](#move-an-existing-install-into-an-app)を参照してください。
- それ以外のインストールでは、GitHubのリリースへの**Download**リンクが表示されます。

<a id="refresh-the-app-in-your-browser"></a>

## ブラウザーでアプリを再読み込みする

**Refresh app**(アプリの再読み込み)は、同じ**Server & updates**セクションにあります。これはサーバーをアップデートしません。サービスワーカー(通知を表示するためにブラウザーが使う小さなスクリプト)と、以前のバージョンのMarinaraがアプリ用に保存したデータを削除してから、現在のバージョンのページを読み込みます。チャットと設定はそのまま残ります。

サーバーのアップデートは済んでいるのに、アプリの表示が古いままだったり真っ白になったりするときに使います。処理中はボタンに**Refreshing…**と表示されます。

<a id="your-data-and-optional-downloads"></a>

## データと任意のダウンロード

アップグレードで置き換わるのはアプリのコードだけで、データフォルダーや`marinara-data`ボリュームは置き換わりません。チャット、キャラクター、ペルソナ、ロアブック、プリセット、接続、設定はそのまま残ります。データの保存場所については、[Marinaraのバックアップと復元](data/backup-and-restore.md)を読んでください。

- **年齢と利用規約。** まだ尋ねていないインストールでは、アップデートのあとに一度だけ、18歳以上かどうかを尋ね、利用規約を表示します。[年齢を確認して利用規約に同意する](home/welcome.md#confirm-your-age-and-accept-the-terms)を参照してください。回答するまで待つのは、アプリのページだけです。サーバーは動き続け、自動アップデートもマルチプレイヤーのゲストの接続も止まりません。
- **任意のパッケージ。** 公式のエージェント、マップ、通話、Conversationのゲームを同梱していたバージョンからアップグレードすると、最初の起動時に、対応する任意のパッケージをダウンロードします。選択、設定、履歴はそのまま残ります。この最初の起動の間は、サーバーをオンラインのままにしてください。ダウンロード元に接続できない場合、Marinaraは何も削除せず、次回の起動時にもう一度試します。
- **ガイドの言語。** ダウンロードしたドキュメント言語(**Settings → General → Documentation language**(設定 → 一般 → ドキュメント言語))を使っている場合は、アップデート後の最初の起動時にその言語を最新の状態にします。ダウンロード元に接続できない場合は、インストール済みのパックをそのまま使い、パックにないガイドを英語で表示して、次回の起動時にもう一度試します。
- **Music & sound effectsアカウント。** このアカウントの種類がなかったバージョンからアップグレードすると、生成がオンのAudioアカウントごとに、独立したMusic & sound effectsアカウントが追加されます。以前の独立したElevenLabsのGame設定からも作成されることがあるため、複数表示される場合があります。音声アカウントと声の割り当てはそのままで、保存されているGameのアカウントIDも変わりません。生成が動作するのは、移行された該当アカウントが利用でき、音楽または効果音のオプションがオンの場合だけです。そうでない場合は、別の適切なアカウントを選んでください。移行されたアカウントを削除しても、再起動時に作り直されることはありません。プロファイルから復元したエンドポイントは、ローカルで確認して保存するまで使えません。
- **接続されたチャット。** **Out of character**(キャラクターの外での会話) / **Part of the story**(物語の一部)の選択肢が追加される前に作成したリンクも、引き続き機能します。**Time together**(一緒に過ごした時間)または**Allow character DMs**(キャラクターのDMを許可)がオンだった場合は物語の一部、そうでなければキャラクターの外での会話として扱われます。[接続されたチャット](chats/connected-chats.md)を参照してください。
- **画面の言語。** UI言語パックは、別に手動でダウンロードします。翻訳を同梱していたバージョンから初めてアップグレードすると、画面は英語に戻ります。**Settings → General → Language**(設定 → 一般 → 言語)で言語を選び直してください。その後のアップデートでは、ダウンロード済みのパックは保持されます。新しい翻訳を入れるには**Refresh language pack**(言語パックを更新)を使います。翻訳がない部分は英語で表示されます。

<a id="updating-from-250"></a>

## アップデート後の共有サーバー

ほかのデバイスや人が使うサーバーでも、アップデートの手順は同じです。2.5.0以前からアップデートした後は、次の点を確認してください。

- **同じコンピューター上のリバースプロキシやトンネル。** nginx、Caddy、Cloudflare Tunnel、Tailscale Serve、ngrokがMarinaraに中継した訪問者は、リモートとして扱われます。ログインがない場合、訪問者にはセットアップページが表示され、バックアップなどの保護された操作には管理者用シークレットが必要です。[同じコンピューター上のリバースプロキシとトンネル](REMOTE_ACCESS.md#reverse-proxies-and-tunnels-on-the-same-computer)を参照してください。
- **Tailscaleのログインバイパス。** このコンピューターのTailscaleアドレスへの直接接続は、引き続きログインを省略します。`100.64.0.0/10`からのそれ以外の接続はログインを省略しなくなり、Tailscale ServeやFunnel経由の訪問者にはログインが必要です。[TailscaleとDockerのバイパス](REMOTE_ACCESS.md#tailscale-and-docker-bypass)を参照してください。
- **パスワードや許可リストを設定したDocker。** ログイン(アプリのログインまたはBasic Auth)を設定している場合、ホストのコンピューター上のブラウザーでもログインを求められます。`TRUSTED_AUTH_PROXY`でも、接続してくるのがそのプロキシ自身でないかぎり、同じことが起こります。`IP_ALLOWLIST`だけを設定している場合は、コンテナーのゲートウェイをリストに加えないかぎりホストのブラウザーも拒否されるため、ログインを使ってください。[TailscaleとDockerのバイパス](REMOTE_ACCESS.md#tailscale-and-docker-bypass)を参照してください。
- **別のインストールに移したチャットとプロファイル。** チャットのログ、設定プロファイル、完全なプロファイルを別のインストールに移しても、**Discord mirror**、**DeepLX URL**、**DeepL API key**、**Intiface URL**は引き継がれなくなりました。移した先で入力し直してください。自分のプロファイルと、同じインストールに復元した完全なプロファイルでは、これらは保持されます。
- **アップデート後にログインできなくなりましたか?** [アップデート後にログインできなくなった場合](REMOTE_ACCESS.md#locked-out-after-updating)を参照してください。

<a id="downgrading-to-an-older-version"></a>

## 古いバージョンへダウングレードする

古いビルドでは、新しいストレージ形式で保存されたデータを開けません。ストレージ形式は、Marinaraがディスク上にデータを配置する方式を表す番号です。バージョン番号とは別で、配置方式が変わるときだけ変わります。バージョン2.5.4はストレージ形式13を使い、2.5.3では開けません。

ランチャーは互換性のないバージョンをインストールする自動アップデートをスキップし、アプリ内のアップデーターもその適用を拒否します。古いビルドへ戻すには、次の手順に従ってください。

1. Marinaraを停止します。
2. アップグレードする前に作成した完全なバックアップを復元します。[Marinaraのバックアップと復元](data/backup-and-restore.md)を参照してください。
3. 古いビルドを起動します。

形式番号を手作業で変更しないでください。データが形式12に移ったとき、Marinaraは、以前の`.pre-v11`のコピーも含めて、古いペルソナのファイルを`storage/tables/personas.pre-v12/`に保持しています。

データがストレージ形式8より古い場合は、1つのコマンドでチャットファイルを以前の配置に戻せます。[古いバージョンへ切り替えたらチャットのメッセージが表示されない](TROUBLESHOOTING.md#chats-show-no-messages-after-switching-to-an-older-version)を参照してください。

<a id="going-back-to-250"></a>

### 2.5.0に戻す

バージョン2.5.0は、ストレージ形式8以降にアップグレードしたデータを開けません。アップグレード前に作成したバックアップを使ってください。

2.5.0が開ける古いデータでも、2.5.0は新しい機能が追加したデータを認識できません。具体的には、一部の接続設定、チャットの画像を再生成するための情報、ゲームのチェックポイント、ルールセットのクロック、シーン動画の一部です。2.5.0がチャットや接続を保存すると(たとえば、メッセージを送る、ゲームのターンを進める、画像を作る、接続を変更するといった操作のとき)、その新しいデータはチャット全体または接続全体から削除されます。もう一度アップデートしても、削除されたデータは戻りません。

元の状態にそのまま戻れるようにするには、アップデートの前にバックアップを作成してください。[事前のバックアップ](#back-up-first)を参照してください。

## アップデートに失敗したとき

失敗のほとんどは、古いNode.js、途中で終わったダウンロード、ブラウザーの古いキャッシュが原因です。

- Node.jsが古いとランチャーに表示された場合は、Node.js 24 LTSをインストールしてから起動し直します。
- サーバーのアップデート後にアプリの表示が崩れている場合は、**Refresh app**(アプリの再読み込み)をクリックします。
- gitのコピーがうまくアップデートできない場合は、[手動アップデート](#manual-update-git-copy-no-launcher)のコマンドを使います。

エラーメッセージと対処法は、[Marinara Engineのトラブルシューティング](TROUBLESHOOTING.md)を参照してください。

## 関連ガイド

- [Marinaraのバックアップと復元](data/backup-and-restore.md)
- [Marinara Engineのトラブルシューティング](TROUBLESHOOTING.md)
- [デスクトップアプリのインストールガイド](installation/desktop-app.md)
- [Androidアプリのインストールガイド](installation/android-app.md)
- [iPhoneとiPadのアプリのインストールガイド](installation/iphone-app.md)
- [Windowsインストールガイド](installation/windows.md)
- [macOS / Linuxインストールガイド](installation/macos-linux.md)
- [コンテナーでの実行(Docker / Podman)](installation/containers.md)
- [Android(Termux)インストールガイド](installation/android-termux.md)
- [iOS / iPadOS PWAガイド](installation/ios-pwa.md)
