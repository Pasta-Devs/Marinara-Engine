# エージェントリポジトリーと外部拡張機能

Marinaraは、信頼するカタログから公式エージェントをインストールします。このガイドでは、それ以外の入手元を説明します。他の人が作ったエージェントファイル、エージェントやGame modeのルールセットを公開するGitHubリポジトリー、サードパーティーの拡張機能です。いずれも未確認のプロンプトやコードを実行するため、許可するまでオフになっています。

<a id="how-installed-agent-packages-are-kept"></a>

## インストールしたエージェントパッケージの管理

公式のオプションエージェントは、アプリの**Agents → Agent organizer**(エージェント → エージェント整理)でインストールします。Marinaraは、自身のメジャーバージョンに合う[Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents)のカタログを選びます。

- **アップデート:** インストール済みパッケージの新しいバージョンをダウンロードする前に、Marinaraが確認します。**Not now**(今はしない)を選ぶと現在のバージョンを保ち、あとからAgent organizerで**Update**(アップデート)をクリックできます。新規インストールにはパッケージはありません。
- **保存場所:** `DATA_DIR/capability-packages`です。Dockerのボリューム、独自のデータフォルダー、バックアップ、通常のアップグレードでも保持されます。デスクトップ、Docker、Termuxに共通です。iPhoneのSafariなど、別のデバイスのブラウザーは、開いているMarinaraのパッケージを使います。[iPhoneとiPadのアプリ](../installation/iphone-app.md)が自分でMarinaraを動かしているときは、そのデバイスで公式カタログからダウンロードしたパッケージだけを実行します。
- **ディスク使用量:** Marinaraは各パッケージの現在と1つ前のバージョンを保ち、それより古いバージョンと`DATA_DIR/capability-runtime-snapshots`内の一時コピーを削除します。パッケージのデータは削除しません。
- **オフライン:** GitHubに接続できないとき、アップデートを断ったとき、検証に失敗したときも、インストール済みのパッケージはそのバージョンで動き続けます。

エージェントのインストール前に、**Content packs**(コンテンツパック)で必須パックを、**Size**(サイズ)でダウンロードの合計サイズを確認します。後から任意のパックを追加するには、エージェントのページで**Download pack**(パックをダウンロード)を選びます。ダウンロードが止まったら、もう一度お試しください。Marinaraは検証済みのファイルを再利用します。**Remove pack**(パックを削除)を選ぶと、このエンジンを使う全員のパックが削除されます。セーブデータは残ります。

## Allow custom agent imports

外部のエージェントファイル、フォルダー、リポジトリーはロックされています。許可するには、**Settings → Advanced → Danger zone**(設定 → 詳細設定 → 危険な操作)で**Allow custom agent imports**(カスタムエージェントのインポートを許可)をオンにしてください。環境変数は不要です。オンにするまで、インポートの操作はグレー表示のままです。

インポートのたびに、まずエージェントが要求する機能が表示され、権限ごとに承認が必要です。スイッチをオフにすると、インポートしたエージェントは停止します。Marinaraで作ったエージェントや公式パッケージには影響しません。インポートの手順と、インポートしたエージェントからMarinaraが削除する内容については、[エージェントのインポートとエクスポート](custom-agents.md#import-and-export-agents)を参照してください。

<a id="add-a-custom-agent-repository"></a>

## 独自のエージェントリポジトリーを追加する

リポジトリーのプロンプトやツールは未確認のため、デフォルトではオフです。

1. Marinaraを実行するコンピューターの`.env`に`ENABLE_CUSTOM_AGENT_REPOS=true`を設定します。[.envファイルの編集](../CONFIGURATION.md#edit-the-env-file)を参照してください。
2. **Settings → Advanced → Danger zone**(設定 → 詳細設定 → 危険な操作)で**Allow custom agent imports**(カスタムエージェントのインポートを許可)をオンにします。
3. **Agents → Agent organizer → Custom sources**(エージェント → エージェント整理 → カスタムソース)を開き、公開GitHubリポジトリーのアドレスを入力します。GitHubのリポジトリーのルートURLだけが使えます。
4. プレビューを確認し、承認してソースを追加します。

同期は手動です。Marinaraがバックグラウンドでリポジトリーをクローンしたり、定期的に確認したりすることはありません。ソースの後からの変更を適用する際も確認が必要です。

### リポジトリーに入れられるもの

リポジトリーでは、エージェント、Game modeのルールセット、またはその両方を公開できます。ルートに次を配置します。

- `agents.json`は、ダウンロード可能なエージェント形式の配列です。

  ```json
  [
    {
      "id": "continuity-helper",
      "name": "Continuity Helper",
      "description": "Checks recent turns for contradictions.",
      "phase": "post_processing",
      "enabledByDefault": false,
      "category": "writer",
      "defaultPromptTemplate": "Check {{messages}} for continuity errors."
    }
  ]
  ```

- `rulesets`には、`.json`ファイル1つにつきルールセットを1つ入れます。最大32ファイルで、各ファイルは512 KBまでです。直下のファイルだけを読みます。プレビューには、各ルールセットの名前、バージョン、扱う範囲が表示されます。ルールセットのGame Master向けテキストは、それを使うすべてのゲームでモデルに送られるため、信頼する人からだけインストールしてください。

インポートしたルールセットは、`alice/my-5e`のようにリポジトリーの所有者に基づく名前になり、公式の名前を使うことはありません。すべてのバージョンが保持され、ゲームは開始時とまったく同じバージョンを使い続けます。同じバージョンで内容が異なるものが届くと、Marinaraはインストール済みのものを保ち、作者にバージョン番号を上げてもらうよう案内します。読み取れないファイルは理由とともに一覧に表示され、スキップされます。

### 同期による変更

同期すると、プレビューに表示されたリポジトリー管理の値は、ソース側のプロンプト、設定、ツールの値に置き換わります。アカウントとアートの選択はローカルに残ります。リポジトリーからエージェントが削除されても、手元のコピーは通常のローカルエージェントとして残り、リポジトリーとのリンクだけが外れます。ソースを削除した場合も同じで、ルールセットはインストールされたまま残ります。

## エージェントに自分の前回の出力を読ませる

カスタムエージェントは、**Context sources**(コンテキストのソース)の**Previous output**(前回の出力)をオンにすると、非公開のJSONコンテキスト欄も含め、自分が前回正常に出力した内容を読めます。[その他の設定](custom-agents.md#other-settings)を参照してください。

## Allow External extensions

サードパーティーの拡張機能をインポートするには、2つの許可が必要です。`.env`の`ENABLE_EXTERNAL_EXTENSIONS=true`(ホスト運用者の許可)と、**Settings → Advanced → Danger zone**(設定 → 詳細設定 → 危険な操作)の**Allow third-party extension imports**(サードパーティーの拡張機能のインポートを許可)(利用者の同意)です。その後、**Settings → Addons**(設定 → アドオン)に**External extensions**(外部拡張機能)セクションが表示されます。手順、ファイル形式、**Full page access**(ページ全体へのアクセス)のリスクについては、[サードパーティーのインポートを許可する](../extending/personal-extensions.md#allow-third-party-imports)を参照してください。

## 関連ガイド

- [エージェント: チャットを支えるAIヘルパー](agents-overview.md)
- [カスタムエージェントの作成](custom-agents.md)
- [個人用拡張機能](../extending/personal-extensions.md)
- [サーバー設定リファレンス](../CONFIGURATION.md#privileged-apis-admin_secret)
