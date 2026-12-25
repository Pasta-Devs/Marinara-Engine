# Marinara Engineのインストール

Marinaraは自分のデバイスで動きます。下の表から、使っているデバイスに合ったガイドを選んでください。

## プラットフォームを選ぶ

| 使っているデバイス | ガイド |
| --- | --- |
| Windows、macOS、Linux | [デスクトップアプリ](installation/desktop-app.md) |
| Androidのスマートフォンやタブレット | [Androidアプリ](installation/android-app.md) |
| DockerまたはPodman | [コンテナーでの実行(Docker / Podman)](installation/containers.md) |
| iPhoneやiPad | [iOS / iPadOS](installation/ios-pwa.md) |

## どれを選べばよいか?

- **Windows、macOS、Linux:** デスクトップアプリを使います。ファイルを1つダウンロードするだけで、Marinaraが専用のウィンドウで開きます。そのコンピューターですでにMarinaraを使っている場合は、アプリがデータのコピーを提案します。
- **Android:** Androidアプリを使います。スマートフォンだけでMarinaraを動かします。別のデバイスのMarinaraを開くこともできます。
- **家庭内のサーバーなど、画面のないコンピューター:** DockerまたはPodmanを使います。コンテナーならNode.jsは不要で、ビルドも行いませんが、先にDockerをインストールする必要があります。
- **iPhoneやiPad:** これらのデバイスではMarinaraのサーバーを動かせません。コンピューター、家庭内のサーバー、Androidデバイスのいずれかでサーバーを動かし、Safariで開きます。手順はiOSのガイドで説明しています。
- **コードを編集したい場合:** ソースから実行します。コードをダウンロードし、自分のコンピューターでアプリをビルドする方法です。[Windowsでランチャーを使わない方法](installation/windows.md#manual-setup-without-the-launcher)または[macOSとLinuxでランチャーを使わない方法](installation/macos-linux.md#manual-setup-without-the-launcher)を参照してください。

### 以前からのインストール方法

次の方法は、このリリースではまだ使えますが、今後のリリースで削除されます。新しくインストールする場合は、上のアプリのどちらかを使ってください。データをアプリに移すには、[既存のインストールからアプリに移行する](UPGRADING.md#move-an-existing-install-into-an-app)を参照してください。

| 以前からの方法 | ガイド |
| --- | --- |
| Windowsインストーラーまたは`start.bat` | [Windowsインストールガイド](installation/windows.md) |
| macOSまたはLinuxの`start.sh` | [macOS / Linuxインストールガイド](installation/macos-linux.md) |
| AndroidのTermux | [Android(Termux)インストールガイド](installation/android-termux.md) |

## 必要なもの

- デスクトップアプリの場合: ほかに必要なものはありません。
- Androidアプリの場合: Android 8以降が必要です。スマートフォン自体でMarinaraを動かすには、新しい**Android System WebView**も必要です。[始める前に](installation/android-app.md#before-you-start)を参照してください。
- ソースから実行する場合: **Node.js**のバージョン24、25、26のいずれかと、**Git**が必要です。Node.jsはアプリを動かします。Gitはコードをダウンロードし、アップデートします。どちらのダウンロード先へのリンクも、プラットフォームごとのガイドにあります。
- DockerまたはPodmanの場合: Node.jsは不要です。推奨しているCompose構成では、プロジェクトのファイルをダウンロードするために、Gitを一度だけ使います。

## Marinaraを開く

デスクトップアプリとAndroidアプリは、Marinaraを専用のウィンドウに表示します。そのほかのインストールでは、Marinaraが動いているあいだに、同じデバイスのブラウザーで次のアドレスを開きます。このアドレスは別のデバイスからは使わないでください。

```text
http://127.0.0.1:7860
```

`127.0.0.1`はこのデバイスを指します。`7860`はデフォルトのポートで、アプリが待ち受ける番号です。ランチャー(Marinaraを起動するスクリプト)は、同じネットワーク上のほかのデバイスからもMarinaraに届くようにしますが、ログインを設定するまでそれらのデバイスはブロックされたままです。デスクトップアプリは、[ほかのデバイスから接続できるようにする](installation/desktop-app.md#let-other-devices-connect)の手順を行うまで、このコンピューターからの接続にしか応答しません。DockerまたはPodmanでインストールした場合は、ポートの行を変更するまで、このデバイスからの接続にしか応答しません。[コンテナー](installation/containers.md#open-marinara-from-another-device)を参照してください。

## スマートフォンでMarinaraを開く

Androidのスマートフォンでは、[Androidアプリ](installation/android-app.md)を使えば、ほかのデバイスなしでMarinaraを動かせます。別の場所で動いているMarinaraを開く手順は、次のとおりです。

1. コンピューターまたは家庭内のサーバーにMarinaraをインストールして起動します。
   デスクトップアプリの場合は、先に[ほかのデバイスから接続できるようにする](installation/desktop-app.md#let-other-devices-connect)の手順に従ってください。DockerまたはPodmanの場合は、先に[別のデバイスからMarinaraを開く](installation/containers.md#open-marinara-from-another-device)の手順に従ってください。
2. そのデバイスでログインを設定します。[リモートアクセス](REMOTE_ACCESS.md#option-1-login-recommended)を参照してください。
3. そのデバイスのMarinaraで**Settings → Advanced → Access**(設定 → 詳細設定 → アクセス)を開きます。**Open on a phone or tablet**(スマートフォンやタブレットで開く)に、アドレスとそのQRコードが表示されます。アドレスが複数ある場合は、スマートフォンが使っているネットワークのものを選びます。アドレスが表示されない場合は、[スマートフォンやタブレットからのアクセス](REMOTE_ACCESS.md#access-from-a-phone-or-tablet)の手順に従ってください。
4. スマートフォンのカメラでQRコードを読み取るか、ブラウザーでそのアドレスを開きます。Androidアプリでは、[アプリから接続](installation/android-app.md#connect-to-marinara-on-another-device)します。

iPhoneの場合は、[iOS / iPadOS](installation/ios-pwa.md)を参照してください。

## インストールが終わったら

接続の追加、キャラクターの作成やインポート、チャットの開始については、[Marinara Engineをはじめる](home/welcome.md)を読んでください。後からアップデートするには、[Marinara Engineのアップデート](UPGRADING.md)を参照してください。

## 関連ガイド

- [デスクトップアプリのインストールガイド](installation/desktop-app.md)
- [Androidアプリのインストールガイド](installation/android-app.md)
- [コンテナーでの実行(Docker / Podman)](installation/containers.md)
- [Windowsインストールガイド](installation/windows.md)
- [macOS / Linuxインストールガイド](installation/macos-linux.md)
- [Android(Termux)インストールガイド](installation/android-termux.md)
- [iOS / iPadOS](installation/ios-pwa.md)
- [Marinara Engineのアップデート](UPGRADING.md)
- [Marinara Engineをはじめる](home/welcome.md)
