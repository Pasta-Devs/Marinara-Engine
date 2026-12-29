# リリースチャンネル

リリースチャンネルとは、あなたが使うMarinaraのバージョンのことです。ほとんどの人は **Latest stable** のままにしています。新機能をリリース前に試したいときは別のチャンネルに切り替え、いつでも元に戻せます。

| チャンネル | ブランチ | 内容 |
| --- | --- | --- |
| **Latest stable** | `main` | 最新のリリースです。普通はこれを選びます。 |
| **Staging/UAT** | `staging` | テスト中の次のリリースです。新機能が最初に届き、不具合がある場合があります。 |
| **ui/kolacheee** | `ui/kolacheee` | レイアウトとデザインが異なるkolacheeeのバージョンです。毎日 **Staging/UAT** の変更を取り込み、独自の変更も加わります。 |

ブランチとは、GitHub上のMarinaraのコードにある作業の流れのひとつです。チャンネルの一覧は、アプリを更新しなくても変わることがあります。

> **警告:** プレリリースのチャンネルは、**Latest stable** では開けない新しいストレージ形式でデータを保存することがあります。切り替える前に **Download backup**(バックアップをダウンロード)でバックアップを作ってください。[古いバージョンに戻す](../UPGRADING.md#downgrading-to-an-older-version)を参照してください。

<a id="which-way-works-on-your-device"></a>

## デバイスごとの切り替え方法

| インストールの種類 | 切り替え方 |
| --- | --- |
| Windows、macOS、Linuxのデスクトップアプリ | アプリの **Settings**(設定)で切り替えます。[デスクトップアプリ](#desktop-app)を参照してください。 |
| GitHubから入れたAndroidアプリ | アプリの **Settings**(設定)で切り替えます。[Androidアプリ](#android-app)を参照してください。 |
| Google Playから入れたAndroidアプリ | 切り替えできません。Google Playから入れたアプリには **Release channel**(リリースチャンネル)がありません。チャンネルを試すにはGitHubのアプリを使ってください。 |
| iPhone・iPadアプリ | チャンネルごとのTestFlightリンクを使います。[iPhone・iPadアプリ](#iphone-and-ipad-app)を参照してください。 |
| `start.bat`、`start.sh`、Termux | **Settings**(設定)か、2つのコマンドで切り替えます。[ランチャーやソースからのインストール](#launcher-and-source-installs)を参照してください。 |
| DockerまたはPodman | **Latest stable** と **Staging/UAT** だけです。[DockerまたはPodman](#docker-or-podman)を参照してください。 |

<a id="desktop-app"></a>

## デスクトップアプリ

デスクトップアプリには **Latest stable** が入っています。チャンネルはアプリの中で切り替えます。新しくインストールする場合は、先にアプリをインストールしてから切り替えます。[デスクトップアプリ](desktop-app.md)を参照してください。

### ui/kolacheeeまたはStaging/UATに切り替える

1. **Settings → Advanced → Server & updates**(設定 → 詳細 → サーバーと更新)を開き、**Release channel**(リリースチャンネル)を探します。
2. **ui/kolacheee** か **Staging/UAT** を選びます。その下の行に、そのチャンネルの説明が出ます。
3. **Switch channel**(チャンネルを切り替え)をクリックし、アプリの確認で **Accept**(承認)をクリックします。
4. **Restart now**(今すぐ再起動)をクリックします。次にアプリを起動したときに切り替えるなら **Later**(後で)をクリックします。

アプリがGitHubからブランチをダウンロードしてビルドするため、チャンネルでの初回起動には10分以上かかります。そのあと、トレイアイコンのメニューに **Channel:**(チャンネル)とチャンネル名が表示されます。

### Latest stableに戻す

**Release channel**(リリースチャンネル)で **Latest stable** を選び、**Switch channel**(チャンネルを切り替え)をクリックしてから、アプリを再起動します。**ui/kolacheee** と **Staging/UAT** の間で移るときも、同じ方法でもう一方を選びます。

更新、バックアップ、ビルドに失敗したときのことは、[プレリリースのチャンネルに切り替える](desktop-app.md#switch-to-a-pre-release-channel)を参照してください。

<a id="android-app"></a>

## Androidアプリ

リリースチャンネルがあるのは、GitHubから入れたAndroidアプリだけです。Google Playから入れたものは、Google Play経由で新しいバージョンを受け取ります。GitHubからアプリをインストールする方法は、[Androidアプリ](android-app.md)を参照してください。

### ui/kolacheeeまたはStaging/UATに切り替える

1. **Settings → Advanced → App version**(設定 → 詳細 → アプリのバージョン)を開き、**Release channel**(リリースチャンネル)を探します。
2. **ui/kolacheee** か **Staging/UAT** を選びます。
3. **Switch channel**(チャンネルを切り替え)をタップします。アプリがチャンネルをダウンロードし、進み具合を表示します。
4. **Restart now**(今すぐ再起動)をタップします。Marinaraが新しいチャンネルで起動し直します。

ダウンロードには、インターネット接続と少しの空き容量が必要です。

### Latest stableに戻す

**Release channel**(リリースチャンネル)で **Latest stable** を選び、**Switch channel**(チャンネルを切り替え)をタップしてから、**Restart now**(今すぐ再起動)をタップします。

更新や、チャンネルが起動しないときのことは、[プレリリースのチャンネルに切り替える](android-app.md#switch-to-a-pre-release-channel)を参照してください。

<a id="iphone-and-ipad-app"></a>

## iPhone・iPadアプリ

iPhoneアプリは、自分の新しいバージョンをダウンロードできません。そのため、プレリリースのチャンネルはそれぞれ別のTestFlightビルドとして配布されます。TestFlightは、App Storeに出る前のアプリをテストするためのAppleのアプリです。

### ui/kolacheeeまたはStaging/UATに切り替える

1. App Storeから **TestFlight** をインストールします。
2. iPhoneかiPadで、使いたいチャンネルのリンクを開きます: [TestFlightのui/kolacheee](https://testflight.apple.com/join/dQFpkG5g)、または[TestFlightのStaging/UAT](https://testflight.apple.com/join/j5NWcw7e)。
3. **Accept**(承認)をタップし、TestFlightで **Install**(インストール)をタップします。TestFlightのビルドが今のアプリと置き換わり、データはそのまま残ります。

参加するチャンネルはひとつだけにしてください。2つに参加すると、TestFlightは新しいほうのビルドをインストールします。別のチャンネルに移るには、TestFlightで今のチャンネルを開いて **Stop Testing**(テストを停止)をタップし、それからもう一方のリンクを開きます。

使っているチャンネルを確かめるには、**Settings → Advanced → App version**(設定 → 詳細 → アプリのバージョン)を開き、**Release channel**(リリースチャンネル)を見ます。

### Latest stableに戻す

Appleの承認後に、App StoreからMarinara Engineをインストールします。それまでは、TestFlightのチャンネルがアプリを使う唯一の方法です。[プレリリース版を試す](iphone-app.md#try-a-pre-release-version)を参照してください。

<a id="launcher-and-source-installs"></a>

## ランチャーやソースからのインストール

ここは、`start.bat`、`start.sh`、Termuxでインストールしたか、コードから手動でセットアップしたMarinaraの場合です。こうしたインストールは、ひとつのブランチのGitコピーです。ランチャーは起動するたびに、今いるブランチから更新します。ただし、そのブランチが一覧にあるチャンネルの場合に限ります。

### 設定で切り替える

1. Marinaraを動かしているコンピューターで、`http://127.0.0.1:7860` を開きます。
2. **Settings → Advanced → Server & updates**(設定 → 詳細 → サーバーと更新)を開き、**Release channel**(リリースチャンネル)を探します。
3. **ui/kolacheee**、**Staging/UAT**、**Latest stable** のどれかを選びます。
4. **Switch to**(切り替え先)とチャンネル名が書かれたボタンをクリックします。処理中、ボタンには **Switching…**(切り替え中…)と表示されます。
5. 「Update applied successfully. Please relaunch the app to use the new version.」(更新を適用しました。新しいバージョンを使うにはアプリを再起動してください)というメッセージが出るまで待ちます。そのあとMarinaraは停止します。ランチャーでもう一度起動してください。

バージョン2.5.4以前では、**Latest stable** と **Staging/UAT** しか表示されません。その場合は、まず **Staging/UAT** に切り替えます。すると一覧に **ui/kolacheee** が出るので、もう一度切り替えられます。

このボタンは、Marinaraを動かしているコンピューターから使えます。別のデバイスから使うには、[Apply update](../UPGRADING.md#apply-update)の設定が必要です。

### コマンドで切り替える

Marinaraを止めてから、Marinaraのフォルダーでターミナルを開きます。Windowsではコマンドプロンプト、AndroidではTermuxを使います。コマンドはどのシステムでも同じです。

**ui/kolacheee** にするには:

```bash
git fetch origin +refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee
git checkout -B ui/kolacheee origin/ui/kolacheee
```

**Staging/UAT** にするには:

```bash
git fetch origin +refs/heads/staging:refs/remotes/origin/staging
git checkout -B staging origin/staging
```

**Latest stable** に戻すには:

```bash
git fetch origin +refs/heads/main:refs/remotes/origin/main
git checkout -B main origin/main
```

そのあと、いつもどおりランチャーでMarinaraを起動します(`start.bat`、`./start.sh`、`./start-termux.sh`)。ランチャーは新しいブランチをインストールしてビルドし、以後は起動のたびにそのブランチを追いかけます。

`git checkout` が「ローカルの変更が上書きされる」と言う場合は、Marinaraのフォルダー内のファイルが変更されています。そのファイルのコピーを保存し、`git stash` を実行してから、もう一度コマンドを実行してください。

### 最初からui/kolacheeeをインストールする

**ui/kolacheee** で新しいコピーを用意するには、コードをダウンロードするときにブランチを指定します。

```bash
git clone --branch ui/kolacheee https://github.com/Pasta-Devs/Marinara-Engine.git
```

そのあと、[Windowsでのインストール](windows.md#install-from-source)または[macOSとLinuxでのインストール](macos-linux.md)の残りの手順に進みます。

<a id="docker-or-podman"></a>

## DockerまたはPodman

コンテナイメージがあるのは **Latest stable** と **Staging/UAT** だけなので、コンテナでは **ui/kolacheee** を動かせません。この2つの間で切り替えるには、イメージのタグを変えます。[コンテナでのインストール](containers.md)を参照してください。**Staging/UAT** には専用のボリュームを用意して、安定版のデータを変えられないようにします。

サーバーで **ui/kolacheee** を試すには、代わりに[ランチャーやソースからのインストール](#launcher-and-source-installs)を使ってください。
