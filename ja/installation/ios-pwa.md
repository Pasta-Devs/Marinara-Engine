# iOS / iPadOS PWAガイド

アプリを使わずに、iPhoneやiPadでMarinara Engineを使います。別のデバイスで動いているMarinaraをSafariで開きます。その後、PWAとしてホーム画面に保存できます。PWA(Progressive Web App)は、アプリのように専用のウィンドウで開くウェブサイトです。

iPhoneやiPad自体でMarinaraを動かすには、[iPhoneとiPadのアプリ](iphone-app.md)を参照してください。このアプリはテスト中で、Appleに承認されしだいApp Storeで公開されます。

## サーバーを動かす場所

次のいずれかでMarinaraを起動し、そのまま動かしておいてください。

- [デスクトップアプリ](desktop-app.md)を使うWindows、macOS、Linuxのコンピューター。その後、[ほかのデバイスから接続できるようにする](desktop-app.md#let-other-devices-connect)に従ってください。
- [DockerまたはPodman](containers.md)を使うホームサーバーやコンピューター。
- 以前のインストール: [Windows](windows.md)、[macOSまたはLinux](macos-linux.md)、[AndroidのTermux](android-termux.md)。

[Androidアプリ](android-app.md)と[iPhoneとiPadのアプリ](iphone-app.md)は、ほかのデバイスにサービスを提供できません。

<a id="quick-path"></a>
<a id="connect-from-safari"></a>
<a id="find-the-address-yourself"></a>

## SafariでMarinaraを開く

1. サーバー側のデバイスで[スマートフォンやタブレットからのアクセス](../REMOTE_ACCESS.md#access-from-a-phone-or-tablet)に従い、ログインを設定して、**Settings → Advanced → Access**(設定 → 詳細設定 → アクセス)でアドレスを確認してください。アドレスが表示されない場合は、[自分でアドレスを調べる](../REMOTE_ACCESS.md#find-the-address-yourself)を参照してください。
2. iPhoneやiPadのカメラでQRコードを読み取るか、**Safari**を開いて、`http://192.168.1.42:7860`などのアドレスにアクセスしてください。
3. サーバーのユーザー名とパスワードでサインインしてください。代わりにセットアップページが表示された場合は、サーバーのログにある一度限りのセットアップコードを入力し、ユーザー名とパスワードを決めてください。

Marinaraのホーム画面が読み込まれます。iPhoneやiPadでは`127.0.0.1`を使わないでください。このアドレスはiPhone自身を指します。別のネットワークから接続するには、[Tailscale](../REMOTE_ACCESS.md#connect-from-anywhere-with-tailscale)を使ってください。

うまくいかない場合: サーバーが引き続き動いていることと、両方のデバイスが同じネットワークまたはTailscaleに接続していることを確認してください。IPアドレスとポートも確認してください。[Marinara Engineのトラブルシューティング](../TROUBLESHOOTING.md#app-not-loading-on-mobile--another-device)を参照してください。

<a id="add-to-home-screen"></a>

## ホーム画面に追加する

1. **Safari**でMarinaraのサーバーを開きます。
2. 共有ボタン(上向きの矢印が付いた四角のアイコン)をタップします。
3. 共有シートを下にスクロールし、**Add to Home Screen**(ホーム画面に追加)をタップします。
4. 必要なら名前を変更し、**Add**(追加)をタップします。

ホーム画面にMarinaraのアイコンが追加されます。タップすると、Safariのアドレスバーのない専用のウィンドウでMarinaraが開きます。

## アプリがうまく動かないときはHTTPSを使う

PWAは、HTTPS(`https://`で始まる安全な接続)で使うのがいちばん安定します。暗号化なしの`http://`のアドレスでも、Safariでは動きます。ただしiOSやiPadOSのバージョンによっては、暗号化なしの`http://`のアドレスではホーム画面のアプリが制限されます。その場合は、MarinaraをHTTPSで配信するか、Safariのブックマークとして使ってください。

Tailscaleを使うだけでは、アドレスはHTTPSになりません。HTTPSで配信する設定のTailscaleを使うか、サーバーの管理者にMarinaraをHTTPS経由にしてもらってください。[リモートアクセス](../REMOTE_ACCESS.md#serving-over-https)を参照してください。

<a id="clearing-and-reinstalling-the-pwa"></a>

## PWAの削除と再インストール

Safariが古いバージョンのアプリを保持し続けたり、保存したアプリが反応しなくなったりすることがあります。たいていは、入れ直せば直ります。チャット、キャラクター、設定はサーバーにあるので、入れ直しても消えません。

1. ホーム画面のMarinaraのアイコンを長押しします。
2. アプリを削除する項目をタップし、確認します。
3. iPhoneまたはiPadで**Settings**(設定)アプリを開きます。
4. **Safari**をタップします。新しいバージョンのiOSやiPadOSでは、**Apps**(アプリ)の中の**Safari**にある場合があります。
5. **Advanced**(詳細)をタップし、続いて**Website Data**(Webサイトデータ)をタップします。
6. MarinaraのアドレスのWebサイトの項目を探します。見つからない場合は、**Show All Sites**(すべてのサイトを表示)をタップします。
7. その項目を左にスワイプし、**Delete**(削除)をタップします。
8. 上の手順で、もう一度**Safari**でMarinaraを開き、ホーム画面に追加し直します。

## トラブルシューティング

**Safariでページが開かない。** サーバーが動いているか、両方のデバイスが同じネットワークかTailscaleにつながっているか、IPアドレスとポート`7860`が正しいかを確認してください。[リモートアクセス](../REMOTE_ACCESS.md)と[Marinara Engineのトラブルシューティング](../TROUBLESHOOTING.md)を参照してください。

**アップデート後、Safariにサインインまたはセットアップのページが表示される。**

- `/login`で、サーバーのユーザー名とパスワードでサインインします。
- ログインがまだない場合は、サーバーのログにある1回限りのセットアップコードを、セットアップページで入力します。
- サーバーがコードを表示しない場合は、サーバーのデバイスで**Settings → Advanced → Access**からログインを設定します。
- **403**は、iPhoneが`IP_ALLOWLIST`に入っていないことを意味する場合があります。そのリストは、サーバーの管理者が変更します。
- PWAからサーバーのログインをリセットすることはできません。サーバーの所有者はリセットできます。[方法1: ログイン](../REMOTE_ACCESS.md#option-1-login-recommended)を参照してください。

[アップデート後にログインできなくなった場合](../REMOTE_ACCESS.md#locked-out-after-updating)を参照してください。

**Safariが古いビルドを表示し続ける。** ページを再読み込みします。それでも古いままなら、上の手順でPWAを入れ直してください。

**生成中にホーム画面のアプリが閉じる、または真っ白になる。** アプリを開き直して、チャットに戻ってください。正常なサーバーは処理を続けます。チャットの返信とIllustratorの画像の要求はサーバーで続き、開き直したチャットは処理が終わると更新されます。**Stop**(停止)は引き続き、選択中のチャットの生成をキャンセルします。白い画面が繰り返される場合は、Support Diagnosticsを添えて報告してください。

**保存が黙って失敗するという赤いバナーが表示される。** これはサーバーが出しているネットワークの信頼に関する警告で、iPhoneやiPadの問題ではありません。サーバーの管理者が、こちらのアドレスを信頼済みにする必要があります。[リモートアクセス](../REMOTE_ACCESS.md#why-is-my-save-blocked-csrf)を参照してください。

**権限が必要な操作がブロックされる。** 一部のメンテナンス用の操作には、サーバーの管理者から受け取る管理者用シークレット(2つ目のパスワード)が必要です。iPhoneやiPadの**Settings → Advanced → Server & Updates → Admin Access**(設定 → 詳細設定 → サーバーとアップデート → 管理者アクセス)に保存してください。[リモートアクセス](../REMOTE_ACCESS.md#admin-access-and-privileged-actions)を参照してください。

## 関連ガイド

- [iPhoneとiPadのアプリのインストールガイド](iphone-app.md)
- [リモートアクセス: ログインとIP許可リスト](../REMOTE_ACCESS.md)
- [よくある質問](../FAQ.md)
- [Marinara Engineのトラブルシューティング](../TROUBLESHOOTING.md)
- [Android(Termux)インストールガイド](android-termux.md)
