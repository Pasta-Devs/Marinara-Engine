# 機能スイッチ

サーバーの一部の動作はオプションです。**Settings → Advanced → Features**(設定 → 詳細設定 → 機能)でオンにします。すべてのスイッチは初期状態でオフです。

変更はすぐに反映されます。サーバーの再起動やページの再読み込みは不要です。

<a id="overview"></a>

## スイッチの一覧

| スイッチ | 設定キー | デフォルト | 環境変数 |
| --- | --- | --- | --- |
| **Reuse lorebook group picks**(ロアブックの選択を固定) | `stableLorebookGroupPicks` | オフ | `LOREBOOK_STABLE_GROUP_WINNERS` |
| **Retry provider connection errors**(失敗したプロバイダーの呼び出しを再試行) | `providerRetry` | オフ | `PROVIDER_RETRY_TRANSIENT_ERRORS` |
| **Lorebook and tool stats**(ロアブックとツールの統計) | `usageAndActivationStats` | オフ | なし |
| **Keep deleted Conversation messages**(削除したチャットメッセージを復元) | `messageTrash` | オフ | なし |
| **Vectors on for new lorebooks**(新しいロアブックのベクトルをオンにする) | `newLorebookVectors` | オフ | `LOREBOOK_NEW_BOOK_VECTORS` |
| **Weighted shuffle**(重み付きシャッフル) | `weightedShuffle` | オフ | なし |

設定で`features`を検索するとこのセクションに移動します。

<a id="switches"></a>

## スイッチ

<a id="stable-lorebook-picks"></a>

### Reuse lorebook group picks

設定キー: `stableLorebookGroupPicks`。環境変数: `LOREBOOK_STABLE_GROUP_WINNERS`。

オン: ロアブックの包含グループは、一致する候補が同じ間、そのチャットで同じ採用項目を維持します。別のチャットや候補集合では異なる選択が可能です。

オフ: 生成のたびに採用項目を抽選し直します。

<a id="retry-failed-provider-calls"></a>

### Retry provider connection errors

設定キー: `providerRetry`。環境変数: `PROVIDER_RETRY_TRANSIENT_ERRORS`。

オン: 接続拒否・到達不能、またはゲートウェイの502・503を、短いランダムな待機を挟んで最大2回再試行します。テキストが届く前だけが対象です。504や途中で切れた接続は再試行しません。接続にフォールバックがある場合は、この処理ではなく直ちにフォールバックを試します。

オフ: レート制限だけを再試行します。

<a id="lorebook-and-tool-stats"></a>

### ロアブックとツールの統計

設定キー: `usageAndActivationStats`。環境変数はありません。

オン: 返信が正常に保存されたあと、Marinaraはどのロアブックのエントリーが有効になったかを記録します。これにより、ロアブックエディターで、使われた回数によってエントリーを並べ替えたり絞り込んだりできます。**Continue**(続ける)で追加したテキストは、有効化の記録に加わりません。

Marinaraは、カスタムツールごとに、呼び出された回数と呼び出しが失敗した回数も数えます。ツールエディターには、その回数と直近5件のエラーが表示されます。[チャットでのツールの動作状況を確認する](../extending/custom-tools.md#see-how-a-tool-does-in-your-chats)を参照してください。

オフ: 何も記録されず、ロアブックエディターとツールエディターに統計は表示されません。

<a id="recover-deleted-chat-messages"></a>

### Keep deleted Conversation messages

設定キー: `messageTrash`。環境変数はありません。

名前はConversationですが、このスイッチはConversationとRoleplayのチャットに適用されます。

オン: 削除したチャットメッセージは、チャット検索の**Trash**(ゴミ箱)タブに移ります。30日以内ならそこで**Restore**(復元)を使えます。30日を過ぎると完全に削除されます。Gameのメッセージと、ロールバックによる削除は、引き続き元に戻せません。

オフ: 削除したメッセージはすぐに削除されます。

### Vectors on for new lorebooks

設定キー: `newLorebookVectors`。環境変数: `LOREBOOK_NEW_BOOK_VECTORS`。

オン: 新しいロアブックは**Vectors**(ベクトル)がオンの状態で作成され、エントリーをすぐにベクトル化して意味で検索できます。

オフ: 新しいロアブックは**Vectors**がオフの状態で作成されます。キーワードは引き続き使え、後からそのロアブックで**Vectors**をオンにできます。

このスイッチが設定するのは、独自の**Vectors**の値を持たずに作成されるロアブックの初期値だけです。対象は、**Create lorebook**(ロアブックを作成)(スイッチが表示され、その本に使う値を変更できます)、ファイルに独自の設定がないインポート、Game modeやLorebook Keeperが作成する本です。既存のロアブックはそれぞれの設定を維持します。Professor Mariが作成するロアブックは、すでに**Vectors**がオンの状態で作成されます。

<a id="weighted-shuffle"></a>

### 重み付きシャッフル

設定キー: `weightedShuffle`。環境変数はありません。

オン: Shuffleのプールにある各モデルに重みが付き、重みが大きいモデルほど選ばれやすくなります。重みの入力欄は、チャットのモデル選択画面にあるShuffleの一覧で、各モデルの横に表示されます。[一部のモデルを選ばれやすくする](../connections/organizing-connections.md#pick-some-models-more-often)を参照してください。

オフ: プールのどのモデルも同じ確率で選ばれます。保存した重みは残ります。

<a id="precedence"></a>

## 優先順位

1. **環境変数。** 設定されていれば、オン・オフとも保存済みスイッチより優先します。Settingsでは変数名を付けてロック表示します。空の値は未設定と見なします。
2. **保存済みスイッチ。** **Settings → Advanced → Features**(設定 → 詳細設定 → 機能)で保存した値です。
3. **デフォルト。** オフです。

| 変数 | 対象 | 値 |
| --- | --- | --- |
| `LOREBOOK_STABLE_GROUP_WINNERS` | ロアブックのグループの選択を再利用 | `true`、`1`、`yes`、`on`でオン。それ以外はオフ。 |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | プロバイダーの接続エラーを再試行 | `true`、`1`、`yes`、`on`でオン。それ以外はオフ。 |
| `LOREBOOK_NEW_BOOK_VECTORS` | Vectors on for new lorebooks | `true`、`1`、`yes`、`on`でオンになります。それ以外の値はオフです。 |

環境変数は確認のたびに読むため、`.env`変更は再起動なしで反映されます。

<a id="for-developers"></a>

## 開発者向け

<a id="where-the-settings-are-stored"></a>

すべてのスイッチは、アプリ設定`features`に真偽値のJSONオブジェクトとしてまとめて保存します。デフォルトと異なる値だけを保存します。キーがない場合、空のオブジェクト、読み取れない値はいずれもデフォルト、つまり全スイッチがオフになります。サーバーはコピーをメモリー上に保持し、`features`行への書き込みがあると即座に更新します。APIは`GET`と`PUT /api/app-settings/features`です。`PUT`はオブジェクト全体を置き換え、不明なキーや真偽値以外の値を拒否します。

レジストリーは`packages/shared/src/schemas/feature-settings.schema.ts`で、スイッチ名とデフォルトを定義します。`FEATURE_SWITCH_NAMES`、`FEATURE_SWITCH_DEFAULTS`、`featureSettingsSchema`へ追加し、英語カタログの`settings.features.<key>`(または`FeatureSwitchesSettings.tsx`の`TEXT_KEYS`に記載した別の名前)にラベルとヘルプを用意します。さらに`packages/client/src/components/panels/settings/FeatureSwitchesSettings.tsx`の`SERVER_SWITCHES`へ登録するとSettingsに表示されます。サーバーでは`packages/server/src/services/features/feature-settings.ts`の`isFeatureEnabled("<key>")`、クライアントでは`packages/client/src/hooks/use-feature-settings.ts`の`useFeatureEnabled("<key>")`を使って確認します。

## 関連ガイド

- [設定の概要](settings-overview.md)
- [サーバー設定リファレンス](../CONFIGURATION.md#feature-switches)
- [メッセージの操作](../chats/messages.md)
