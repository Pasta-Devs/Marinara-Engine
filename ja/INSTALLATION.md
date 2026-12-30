# Marinara Engineのインストール

Marinaraは自分のデバイスで動きます。下の表から、使っているデバイスに合ったガイドを選んでください。

## プラットフォームを選ぶ

| 使っているデバイス | ガイド |
| --- | --- |
| Windows、macOS、Linux | [デスクトップアプリ](installation/desktop-app.md) |
| Androidのスマートフォンやタブレット | [Androidアプリ](installation/android-app.md) |
| DockerまたはPodman | [コンテナーでの実行(Docker / Podman)](installation/containers.md) |
| iPhoneやiPad | [iPhoneとiPadのアプリ](installation/iphone-app.md)、または[Safari](installation/ios-pwa.md) |

## どれを選べばよいか?

- **Windows、macOS、Linux:** デスクトップアプリを使います。ファイルを1つダウンロードするだけで、Marinaraが専用のウィンドウで開きます。そのコンピューターですでにMarinaraを使っている場合は、アプリがデータのコピーを提案します。
- **Android:** Androidアプリを使います。スマートフォンだけでMarinaraを動かします。別のデバイスのMarinaraを開くこともできます。
- **家庭内のサーバーなど、画面のないコンピューター:** DockerまたはPodmanを使います。コンテナーならNode.jsは不要で、ビルドも行いませんが、先にDockerをインストールする必要があります。
- **iPhoneまたはiPad:** アプリは、iPhoneやiPadだけでMarinaraを動かします。別のデバイスのMarinaraを開くこともできます。アプリはテスト中で、Appleに承認されしだいApp Storeで公開されます。それまでは、コンピューターまたはホームサーバーでMarinaraを動かし、[Safariで開いてください](installation/ios-pwa.md)。
- **コードを編集したい場合:** ソースから実行します。コードをダウンロードし、自分のコンピューターでアプリをビルドする方法です。[Windowsでランチャーを使わない方法](installation/windows.md#manual-setup-without-the-launcher)または[macOSとLinuxでランチャーを使わない方法](installation/macos-linux.md#manual-setup-without-the-launcher)を参照してください。

### 以前からのインストール方法

新しくインストールする場合は、上にあるアプリのいずれかを使ってください。これらの方法は今後のリリースで削除されます。[既存のインストールからアプリに移行する](UPGRADING.md#move-an-existing-install-into-an-app)を参照してください。サーバーなどでMarinaraをヘッドレス(ウィンドウなし)で動かす使い方は、今後もDockerまたはPodmanでサポートされます。

| 以前からの方法 | ガイド |
| --- | --- |
| Windowsインストーラーまたは`start.bat` | [Windowsインストールガイド](installation/windows.md) |
| macOSまたはLinuxの`start.sh` | [macOS / Linuxインストールガイド](installation/macos-linux.md) |
| AndroidのTermux | [Android(Termux)インストールガイド](installation/android-termux.md) |

## 必要なもの

- デスクトップアプリの場合: ほかに必要なものはありません。
- Androidアプリの場合: Android 8以降が必要です。スマートフォン自体でMarinaraを動かすには、新しい**Android System WebView**も必要です。[始める前に](installation/android-app.md#before-you-start)を参照してください。
- iPhoneとiPadのアプリの場合: iOS 16またはiPadOS 16以降が必要です。デバイス自体でMarinaraを動かすには、バージョン17.4以降が必要です。
- ソースから実行する場合: **Node.js**のバージョン24、25、26のいずれかと、**Git**が必要です。Node.jsはアプリを動かします。Gitはコードをダウンロードし、アップデートします。どちらのダウンロード先へのリンクも、プラットフォームごとのガイドにあります。
- DockerまたはPodmanの場合: Node.jsは不要です。推奨しているCompose構成では、プロジェクトのファイルをダウンロードするために、Gitを一度だけ使います。

## Marinaraを開く

デスクトップアプリとスマートフォンのアプリは、Marinaraを専用のウィンドウに表示します。そのほかのインストールでは、Marinaraが動いているあいだに、同じデバイスのブラウザーで次のアドレスを開きます。このアドレスは別のデバイスからは使わないでください。

```text
http://127.0.0.1:7860
```

`127.0.0.1`は、このデバイスを指します。`7860`はデフォルトのポートで、アプリが接続を待ち受ける番号です。

## スマートフォンでMarinaraを開く

[Androidアプリ](installation/android-app.md)と[iPhoneとiPadのアプリ](installation/iphone-app.md)では、ほかのデバイスなしにMarinaraを動かせます。コンピューターやホームサーバーで動くMarinaraをスマートフォンから開くには、[スマートフォンやタブレットからのアクセス](REMOTE_ACCESS.md#access-from-a-phone-or-tablet)を参照してください。iPhoneやiPadのSafariで開くには、[iOSとiPadOS](installation/ios-pwa.md)を参照してください。

## インストールが終わったら

接続の追加、キャラクターの作成やインポート、チャットの開始については、[Marinara Engineをはじめる](home/welcome.md)を読んでください。後からアップデートするには、[Marinara Engineのアップデート](UPGRADING.md)を参照してください。**Staging/UAT** や **ui/kolacheee** などのプレリリース版を試すには、[リリースチャンネル](installation/release-channels.md)を参照してください。

## 関連ガイド

- [Marinara Engineのアップデート](UPGRADING.md)
- [リモートアクセス: ログインとIP許可リスト](REMOTE_ACCESS.md)
- [サーバー設定リファレンス](CONFIGURATION.md)
- [Marinara Engineをはじめる](home/welcome.md)
