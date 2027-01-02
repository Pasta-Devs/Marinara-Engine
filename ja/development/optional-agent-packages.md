# 任意のエージェントパッケージと機能パッケージ

ステータス: issue #3612として、v2.3.0の開発サイクルで実装済みです。現在のCapability APIは、`packages/shared/src/schemas/capability-package.schema.ts`の`supportedCapabilityApi`定数です(この行を確認した時点では1.885)。以下のバージョン別セクションは番号順ではありません。

## 目的

Marinara Engineの基本配布物には、任意のエージェントと機能の実装をコンパイルして同梱してはいけません。新規インストールは、任意のパッケージが1つも入っていない状態から始まります。既存の環境をアップデートした場合は、このパッケージ方式を導入する前から使えていた機能をそのまま維持します。

公式カタログ、パッケージのソース、再現可能なアーティファクト、検証スクリプト、貢献の手順は[Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents)にあります。インストールしたアーティファクトは、設定したMarinaraのデータフォルダーの下に置かれるため、アプリのアップデートで上書きされることはありません。

## パッケージのモデル

エージェントパッケージは、宣言的なエージェントを1つ以上提供でき、加えて信頼された実行可能な機能を任意で提供できます:

- ルート、ライフサイクルフック、プロンプトプロバイダー、結果ハンドラー、ストレージのマイグレーションを担うサーバー側のエントリーポイント
- パネル、チャット画面、設定セクション、セットアップの選択肢、実行時の表示、Game mode全体の画面を担うクライアント側のエントリーポイント
- 共有のJSONスキーマと、安定したワイヤーコントラクト
- パッケージが所有するアセット、ドキュメント、Professor Mariの知識フラグメント

パッケージは、バージョン管理されたMarinaraの機能APIを対象にします。エンジン内部のプライベートなソースパスをインポートしてはいけません。

クライアント側のエントリーポイントは、EngineのページのContent Security Policyの下で動きます。このポリシーはWebAssemblyのコンパイルと実行を許可しますが、`eval()`と`new Function()`は拒否します。古いEngineはWebAssemblyを拒否するため、WebAssemblyを使うパッケージはCapability API 1.861を宣言してください。

クライアント側の機能要素には、Engineが選択しているUIのロケールが`lang`属性と`dir`属性、および
`capabilityProps.localization`オブジェクトを通じて渡されます。パッケージが持つ画面は独自のロケールファイルを保持し、訳がなければパッケージ側の
英語にフォールバックします。Engineはパッケージのプロンプトや、パッケージが定義した機械向けの値を翻訳しません。ロケールが変わったときは既存の
`marinara-capability-props`イベントをそのまま使うので、Engineを再起動しなくてもインストール済みの画面を描画し直せます。

### 共有の接続ピッカー

クライアント側の機能要素には、`capabilityProps.ui.pickConnection(options)`も渡されます。これは、Engineの
検索できる保存済みモデルのピッカーを開きます。ピッカーは`chat`、`image`、`video`、`audio`、`decision`、
`all`のいずれかで絞り込めます。モデルはアカウントごとにまとめられたままで、選べない項目にはその状態の説明が付きます。

結果では、明示的な選択(`{ status: "selected", value }`。`null`は呼び出し側が継承するデフォルトの選択を意味します)と
キャンセル(`{ status: "cancelled" }`)を区別します。ピッカーを開いたり使ったりしても、パッケージの設定の保存、
チャットの変更、全体のデフォルトの変更は行われません。選択後のそれらの操作はパッケージが担います。古いEngineには
この任意のUIメソッドがない場合があるので、存在を確認してから使ってください。

公開されているTypeScriptの型、絞り込みの意味、ライフサイクル、Engineのコンポーネントの使い方は、
[共有ピッカーのAPIとパッケージの例](../../packages/shared/CONNECTION_PICKER.md)を参照してください。
パッケージは、EngineのプライベートなReactコンポーネントをインポートしたり、接続を一覧表示するためだけに別のピッカーを作ったりしてはいけません。

### 配信とキャッシュ

インストール済みパッケージのファイルは、マニフェストに記載されたファイルごとのSHA-256ハッシュから生成した強いバリデーターとともに配信されます。Engineは、読み取るたびに同じ値でバイト列を再検証します。クライアントバンドル(`/api/capability-packages/<id>/client`)とすべてのパッケージアセットは常に再検証されます(`no-cache`と`ETag`)。変更のないファイルは再ダウンロードされず`304 Not Modified`を返し、再公開されたファイルはすぐに取得されます。`immutable`として配信されるものはありません。インストールポリシーでは同じバージョンを異なるバイト列で再公開できるため、パッケージURLはコンテンツアドレスではありません。

Capability API 1.1では、サーバーの有効化コンテキストに汎用のランタイムファサードが追加されます。
パッケージは、プライベートなロガーモジュールや実行時設定のモジュールをインポートしなくても、
実際に適用されているエージェントのデバッグ状態を読み取り、EngineのPinoロガー経由でログを書き出せます。
デバッグモードを明示的に上書きすることもできます。ファサードが公開するのは操作だけで、
Engine内部のオブジェクトそのものは公開しません。

Capability API 1.2では、トランザクションの範囲内で動くチャットとメッセージの操作、チャットのメタデータへの
限定的な書き込み、ロアブックのエントリーが存在するかどうかの読み取り、そして空間スナップショットの互換ストアが
追加されます。パッケージは、データベースハンドルやテーブルオブジェクトを受け取らなくても、Engineの
トランザクションの中でドメインの変更を検証し、所有元のメッセージ、スワイプ、空間スナップショットと
メタデータをまとめて原子的にコミットできます。ロールバックと過去のストレージとの互換性はEngineが担当し、
検証とドメインのポリシーはパッケージが担当します。
同じAPIからは、正規化されたチャットとキャラクターの
レコード、対象になるロアブックのエントリーの選択、JSON風のレスポンスの解析、解決済みの言語モデル呼び出しも
利用できます。接続の認証情報、プロバイダーの実装、データベースハンドル、ストレージオブジェクトは
Engine内部に閉じたままです。

### ホストのクライアント名前空間

クライアントの状態とライブラリーはEngineが所有し、エージェントパッケージのクライアントはコピーを同梱せずにそれらを使います。同梱したコピーはEngineとは別の状態を持ってしまうからです。UI設定ストアを同梱していたパッケージのクライアントは、読み込むたびにその古いバージョンでEngineの設定を上書き保存していました(Pasta-Devs/Marinara-Agents#1478)。また、同梱された各チャットストアは、ページを読み込んだときに開いていたチャットを参照し続けていました。

Engineは最初のパッケージクライアントをインポートする前に、グローバル変数を1つ定義します。

```ts
globalThis.__MARINARA_HOST__ = {
  version: 1,
  capabilityApi,
  stores,
  services,
  modules,
  queryClient,
  components,
  data,
  api,
};
```

このプロパティは書き込みも再設定もできず、名前空間とその`stores`、`services`、`modules`、`components`、`data`の各オブジェクトは凍結されています。パッケージローダー(`useCapabilityClientModules`)は、どのパッケージクライアントよりも先に`lib/marinara-host.ts`を`import()`で読み込み、`ensureMarinaraHost()`の完了を待ちます。そのため、パッケージのモジュールが評価される時点で名前空間はそろっています。パッケージクライアントのないEngineは、これを読み込みません。読み込めない場合(たとえばアップデート後の古いチャンク)は、各パッケージが既存の読み込みエラーを表示し、Engineのほかの部分は動き続けます。TypeScriptの型は`packages/client/src/lib/marinara-host-contract.ts`にある`MarinaraHostV1`で、このページに載せた一覧も同じファイルにあります。パッケージのビルドは、Engineのソースをインポートせず、対応する構造的な型を自分で宣言します。

| メンバー | 値 |
| --- | --- |
| `version` | `1`。名前空間に互換性のない変更があったときだけ変わります。 |
| `capabilityApi` | Engineの`supportedCapabilityApi`。たとえば`{ major: 1, minor: 341 }`です。 |
| `stores` | 実際に動いているzustandストア`ui`、`chat`、`agent`、`sidecar`、`dialog`、`gallery`、`encounter`、`gameState`、`backfill`。`chat`には保留中の空間遷移のスライスが含まれます。 |
| `services.tts` | `lib/tts-service.ts`モジュール(`ttsService`、`playWhenAvailable`、...)。 |
| `services.audio` | Capability API 1.381以降の`lib/audio-service.ts`モジュール。独立した音楽と効果音のプレイヤー、共有アセットマニフェスト、デフォルトの音楽選択を提供します。1.857以降は、パッケージが提供する音楽ソースの登録も行います。[パッケージの音声](#package-audio)を参照してください。 |
| `services.dialogs` | `lib/app-dialogs.ts`モジュール(`showAlertDialog`、`showConfirmDialog`、`showPromptDialog`、`showChoiceDialog`)。 |
| `services.imageDownloads` | Capability API 1.385以降では、ギャラリーの既存の補助関数`downloadUrlToDevice`、`shouldUseIosImageShare`、`prepareImageSave`、`savePreparedImageToDevice`を提供します。 |
| `modules` | ライブラリーのモジュール。bare specifier(パスを含まないモジュール名)をキーにします(後述)。 |
| `queryClient` | Engineが描画に使う唯一のReact Queryの`QueryClient`。 |
| `components.Modal` | Engineの`Modal`。重なり順、Escapeキー、戻るボタンの処理を含みます。 |
| `components.Switch`, `components.Checkbox` | Capability API 1.830以降で使えるEngine共通のスイッチとチェックボックスです。パッケージの見た目をホストに合わせられます。 |
| `components.Spinner` | Capability API 1.830以降で使えるEngine共通の読み込み中のリングです。`label`を渡さない限りスクリーンリーダーには認識されず、渡すとステータス領域になります。 |
| `components.Tabs` | Capability API 1.832以降で使えるEngine共通のタブバーです。`variant="pill"`はビューを切り替えるための区切られた切り替えバー、`variant="underline"`はシートやダイアログ内のセクション用のテキストタブです。矢印キー、Homeキー、Endキーでタブ間を移動します。 |
| `components.SearchInput` | Capability API 1.832以降で使えるEngineの検索欄です。`value`、`onChange`、スクリーンリーダー用の`label`を渡してください。クリアボタンがあり、Escapeキーはまずテキストを消去します。`resultCount`は「4 found」を表示し、`busy`はスピナーを表示します。`size="compact"`は項目の多いツールバーに収まるサイズにし、`slashShortcut`は「/」キーでこの欄にフォーカスできるようにします。 |
| `components.showConfirmDialog` | Capability API 1.830以降で使えるEngineの確認ダイアログです。`services.dialogs.showConfirmDialog`と同じ関数です。 |
| `components.Select` | Capability API 1.831以降で使えるEngineのドロップダウンです。`value`(文字列または`null`)、`options`(`{ value, label, description?, icon?, group?, disabledReason? }`)、`onChange(next)`、`label`を渡してください。`placeholder`、`disabled`、`id`、`title`、`aria-describedby`、`className`、`searchable`、`buttonRef`は任意です。デスクトップではポップオーバー、スマートフォンではシートを開き、選択肢が8件以上あると検索できます。ネイティブの`<select>`の代わりに使ってください。 |
| `components.Popover` | capability API 1.836から使える、Engineのアンカー付きレイヤーです。`open`、`onClose`、`anchorRef`、内容を渡します。任意で`side`(`top` / `bottom`)、`align`(`start` / `center` / `end`)、`gap`、`matchAnchorWidth`、`role`、`className`、`dismiss`(例: `{ outsideClick: false }`)を指定できます。空きがなければ表示方向を反転し、ウィンドウ内に収まります。Escape、外側のクリック、戻る操作では最前面のレイヤーから閉じるため、ダイアログ内のポップオーバーはダイアログより先に閉じます。 |
| `components.CharacterSelect` | Capability API 1.848以降で使えるEngine共通のキャラクターとペルソナのピッカーです(`kind`: `"character"`または`"persona"`、`multiple`、`variant`、`value`、`onChange`、`exclude`、`allowNone`、`variant: "controlled"`にはトリガーがなく`open`、`onOpenChange`、`anchorRef`を受け取ります)。デスクトップでは検索できるポップオーバー、スマートフォンではボトムシートが開き、アバターとチップが表示されます。 |
| `components.LorebookPickerField`, `components.LorebookListField`, `components.LorebookPickerWindow` | Capability API 1.848以降で使えるEngine共通の、単一および複数のロアブック向け検索付きピッカーです(フォルダーの`"Add all"`と保存済みのロアブックセットに対応しています)。 |
| `components.PickerField`, `components.PickerListField`, `components.PickerListWindow` | Capability API 1.848以降で使える、`LorebookPickerField` / `LorebookListField`の基盤となる汎用検索付きピッカーです。フォルダー分けされた一覧や任意のカスタム一覧に使えます。 |
| `components.FloatingWindow` | Capability API 1.848以降で使えるEngine共通のフローティングウィンドウです(`id`、`title`、`closeLabel`、`getDefaultLayout`、`children`)。移動、サイズ変更、ピン留め、ロック、最小化バブル、ポップアウトに対応しています。 |
| `components.HelpTooltip` | Capability API 1.851以降で使えるEngineの`?`ヘルプアイコンです(`text`、任意で`label`、`ariaLabel`、`side`、`wide`、`icon`)。ホバーまたはタップでヘルプが表示され、同時に開くのは1つだけです。 |
| `components.ContextMenu` | Capability API 1.859以降で使えるEngine共通の右クリックメニューです(`x`、`y`、`items`、`onClose`、任意で`align`、`side`、`autoFocus`、`destructiveTone`、`zIndex`、`catchOutside`、`targetDocument`)。ビューポート内に収まるよう位置を調整し、`dividerBefore`によるセクション区切り、キーボード操作、モバイルのボトムシート表示に対応しています。 |
| `data.emojiCatalog` | `lib/emoji-catalog.generated.ts`モジュール。 |
| `api` | `lib/api-client.ts`モジュール(`api`、`ApiError`、`getApiErrorMessage`、...)。その`api.post`は、ターン制ゲームの一手や投了で結果が保存されたあと、チャットのメッセージも更新します。 |

パッケージは、メンバーを確認してから読み取ります。たとえば`const host = globalThis.__MARINARA_HOST__; if (host?.version === 1 && typeof host.stores?.ui?.getState === "function")`のようにします。画像のダウンロードには`shouldUseIosImageShare()`を使い、ギャラリーと同じプラットフォーム方針に従います。iPhoneでは保存操作の前に`prepareImageSave(url, filename)`で画像を準備し、その操作から直接`savePreparedImageToDevice(prepared)`を呼び出します。共有のキャンセルはエラー表示を出さずに処理し、共有に失敗してもWebKitのダウンロードプレビューへ切り替えません。他のプラットフォームでは`downloadUrlToDevice`を使います。これらの関数は、EngineサーバーがDockerで動いていてもクライアント端末に保存します。名前空間のメンバーは追加されるだけです。新しいメンバーはCapability APIのマイナーバージョンとともに追加され、それを必要とするパッケージはそのマイナーバージョンを要求します。名前空間向けにビルドしたパッケージは、名前空間を追加したCapability APIのバージョンを要求するので、古いEngineはそれをインストールせず、今あるバージョンを使い続けます。それでもメンバーが欠けている場合、パッケージは状態を持つEngineのサービスを、同梱のコピーで代用することはありません。`ui`と`chat`のストアは書き込みをしない読み取り専用のコピーになり、それ以外のメンバーはすべて、その機能には新しいMarinara Engineが必要だと報告します。

**ホストのモジュール。** `modules[specifier]`は完全なモジュール名前空間で、ライブラリーに`default`があればそれも含みます。クライアント契約の`MARINARA_HOST_MODULE_IMPORTS`は、各公開スロットを、そのスロットがインポートする依存関係に対応付けます。ほとんどは同じ名前に対応します。安定した`framer-motion`スロットは`framer-motion-v13`(Motion 13.5.1の正確なnpmエイリアス)に対応し、任意で選べる`motion/react`スロットはEngineの主要な依存関係である`framer-motion` 14に対応します。パッケージのツールは、エクスポート一覧とTypeScriptのパスの両方にこの対応付けを使います。公開スロット名が実際の依存関係名である必要はありません。指定子は`react`、`react/jsx-runtime`、`react-dom`、`react-dom/client`、`@tanstack/react-query`、`zustand`、`zustand/middleware`、`sonner`、`zod`、`i18next`、`react-i18next`、`framer-motion`、`motion/react`、`tailwind-merge`、`clsx`です。パッケージのビルドはこれらの指定子を、名前空間を読むシム(shim)に解決します。そのため、パッケージはEngineの唯一のReactで描画され、EngineのReact Queryのキャッシュとトーストを共有します。

- パッケージは`<Toaster>`を描画せず、`QueryClient`も作りません。`sonner`の`toast`は、ユーザーが設定したトーストの位置に表示されます。クエリーが独自のオプションを設定しない限り、Engineのクエリーのデフォルト(30秒の`staleTime`、再試行1回、ウィンドウのフォーカス時に再取得しない)が適用されます。パッケージが所有する新しいクエリーキーは、パッケージIDで始めます。
- パッケージは、`i18next.createInstance()`で作った独自のi18nextインスタンスを`<I18nextProvider>`の中で使います。`initReactI18next`、`setI18n`、`setDefaults`は使いません。これらはEngineのインスタンスを置き換えてしまうからです。ホストコンポーネントは、そのプロバイダー内でも自身のラベルをEngineのインスタンスで翻訳し、パッケージが子要素として渡したものはパッケージのインスタンスを使います。
- `lucide-react`、`chess.js`、`scheduler`、`@marinara-engine/shared`はホストのモジュールではありません。パッケージは、これらのうち使う部分を同梱します。
- パッケージは次のメジャーバージョンに対してビルドされます: `react` 19、`react-dom` 19、`@tanstack/react-query` 5、`zustand` 5、`sonner` 2、`zod` 3、`i18next` 26、`react-i18next` 17、`framer-motion` 13、`motion` 14(`motion/react`スロット)、`tailwind-merge` 3、`clsx` 2。既存の公開スロットの背後にあるメジャーバージョンを置き換えるには、Capability APIの**メジャー**バージョンの更新が必要です。別のスロットの追加は追加的な変更です。Capability API 1.377は`framer-motion`を変更せずに`motion/react`を追加します。`scripts/regressions/marinara-host-namespace.regression.ts`は、各スロットに対応する依存関係とメジャーバージョンを固定します。
- Engine自身のデータはネイティブのZod 4で検証します。既存のパッケージは、明示的な互換用依存関係`zod-v3`を通じて、クライアントの`zod`スロットとパッケージのサーバー側インポートの両方でZod 3を使い続けます。既存のレコード、デフォルト値、モジュールのエクスポートを維持するためです。このエイリアスには、コレクションの処理を制限するレビュー済みのセキュリティ修正が`patches/zod@3.25.76.patch`でバックポートされており、未修正のZod 3ではありません。これらの既存パッケージのバリデーターは、文書化されたこのセキュリティ修正を除き、Zod 3の動作を保ちます。コアのアップグレードで、Zod 4のほかの検証変更が適用されることはありません。
- インストール済みのパッケージはMotion 13の名前空間全体を維持し、再ビルドする必要はありません。Motion 14を選ぶパッケージはホストのシムを通して`motion/react`をインポートし、Capability API 1.377以降を宣言します。古いホストは、黙ってMotion 13で代用するのではなく、その宣言を拒否します。各アニメーションツリーでは1つのバージョンを使ってください。`AnimatePresence`、`MotionConfig`、`LayoutGroup`、Motionの値、それらを使う側は同じスロットから取得する必要があります。バージョンごとにコンテキストが異なり、コンテキストの橋渡しは提供されません。パッケージのビューは独自のReactルートをマウントし、ホストの`Modal`はCSSアニメーションを使います。バージョンの境界を越えてレイアウトやプレゼンスを共有できるとは考えないでください。

**パッケージが読むストアのフィールド。** 公開済みのパッケージは、現在次のフィールドを読んでいます。Engineはこれらをすべて維持し、どれかを削除したり名前を変えたりするには、Capability APIのメジャーバージョンの更新が必要です(`MARINARA_HOST_STORE_FIELDS`が`Pick<>`でこれらを固定しています)。

| ストア | フィールド |
| --- | --- |
| `ui` | `achievementsEnabled`、`debugMode`、`includeReasoningInExports`、`enableStreaming`、`userStatus`、`enterToSendConvo`、`conversationCallVoiceVolume`、`conversationCallVoiceMuted`、`setConversationCallVoiceVolume`、`setConversationCallVoiceMuted`、`conversationTimeZone`、`noodleNavigation`、`setNoodleNavigation`、`noodleSelectedPersonaId`、`setNoodleSelectedPersonaId`、`reviewImagePromptsBeforeSend`、`musicPlayerEnabled`、`musicPlayerSource`、`sidebarOpen`、`setSidebarOpen`、`chatBackground`、`setChatBackground`、`characterDetailId`、`lorebookDetailId`、`presetDetailId`、`connectionDetailId`、`agentDetailId`、`toolDetailId`、`personaDetailId`、`regexDetailId`、`characterLibraryOpen`、`botBrowserOpen`、`gameAssetsBrowserOpen`、`modal`、`rightPanelOpen`、`closeModal`、`closeRightPanel`、`closeBotBrowser`、`closeAllDetails` |
| `chat` | `activeChatId`、`activeChat`、`isStreaming`、`streamingChatId`、`abortControllers`、`reset`、`pendingSpatialTransitions`、`setPendingSpatialTransition`、`clearPendingSpatialTransition`、`setPendingSpatialTransitionStatus` |
| `agent` | `setYoutubePlay`、`setPackageActivity`、`reset` |
| `sidecar` | `modelDownloaded`、`modelDisplayName`、`fetchStatus` |
| `dialog` | `dialog`、`openDialog`、`closeDialog` |
| `gallery` | `pinImage`、`pinVideo` |
| `encounter` | `reset` |
| `gameState` | `current`、`setGameState`、`reset` |
| `backfill` | `resetBackfill` |

**Engineが所有するブラウザーストレージ。** パッケージは次のキーを読み取ってもかまいませんが、書き込んだり削除したりすることはありません: `marinara-engine-ui`、`marinara-engine-ui:host`、`marinara-active-chat-id`、`marinara-input-drafts`(ローカルストレージとセッションストレージ)、`marinara-pending-spatial-transitions`、`marinara-pinned-gallery-images`、`marinara_sidecar_prompted`。IndexedDBのデータベース`marinara-tts-audio-cache`も開きません。設定を変えるには、パッケージはストアのアクションを呼び出します。たとえば`host.stores.ui.getState().setConversationCallVoiceMuted(true)`です。保存はEngineが行います。

**アプリのダイアログ。** Engineは、アラート、確認、入力、選択のダイアログを、最前面のレイヤーであるコマンドバーのレイヤーに描画します。そのため、パッケージが開いたダイアログはパッケージ自身のオーバーレイより上に表示され、フォーカスを受け取ります。

**名前空間より前のパッケージのビルド。** これらはバージョン74のUIストアの独自のコピーを同梱しており、そのコピーが知っている設定だけで`marinara-engine-ui`を上書き保存します。Engineは書き込みのたびに、ホスト専用のコピー`marinara-engine-ui:host`にも保存します。読み込み時には、そのコピーが現在のバージョンである間は、自分のバージョンより古い保存済みデータを無視します。クラシックJSXランタイムを使うインストール済みのバンドルのために、Engineは引き続き`globalThis.React`と`globalThis.ReactDOM`を設定します。

### Capability API 1.7のチャットの分岐

Capability API 1.7では、`CapabilityChatRecord`に正規化された分岐のメタデータが追加されます:

```ts
branch: {
  title: string | null;
  parentChatId: string | null;
  parentMessageId: string | null;
  childMessageId: string | null;
} | null;
```

`title`は、保存されている分岐の名前から前後の空白を取り除いたものです。ルートでは`null`を返します。Engineが
作成したとわかっている分岐では、直接の親チャット、分岐元になったメッセージ、コピーされた子メッセージがわかります。
空の分岐では、メッセージのアンカーがnullになります。従来の形式の分岐、壊れたメタデータ、関係が特定できないまま
インポートされたグループの兄弟チャットでは、系統の項目がnullになります。
Engineは過去の関係を推測しません。
汎用のエクスポートとインポートでは、インストール先ごとにIDが変わるため、親とメッセージのIDを含めません。
親を削除しても、子の系統はそのまま残ります。

### Capability API 1.8のGame Experience

Capability API 1.8では、パッケージが提供するGame Experience、Gameの各ターン用プロンプトコンテキスト、リソースへの書き込みが追加されます。

パッケージは、組み込みGame modeへの追加機能ではなく、Game mode全体を提供できます。`game-surface`スロットを宣言し、ゲーム作成時にセットアップウィザードのExperiencesブロックから選択します。選択内容はゲームに記録され、そのゲームが続く限り固定されるため、プレイの途中でExperienceが切り替わることはありません。サーフェスは共通のナレーションの上に独自のHUD、メニュー、戦闘を描画し、置き換える組み込みシステムを宣言します。宣言しなかった機能は組み込みのままなので、Experienceは実際に実装する機能だけを無効にします。任意の`contributions.gameSurface.surfaceClass`では、サーフェスのマウント中にEngineがゲーム領域へ付けるクラスを指定できます。これにより、パッケージのスタイルシートから、独自要素の外側に描画される共通UIも装飾できます。

`prompt-context`権限を持つパッケージは、生成されるGameの各ターンのシステムプロンプトへテキストを追加できます。ライブ状態を所有するパッケージは、プレイヤーが見ている内容とモデルの認識を一致させられます。コントリビューションは置き換える組み込みゲームシステムも宣言でき、その場合Engineはモデルにそのシステムを操作する指示を出さなくなります。コントリビューションはターンごとに収集され、必須ではありません。何も返さないものはスキップされ、例外が発生したものや期限内に完了しないものはログに記録してスキップされます。生成には影響しません。

リソースファサードでは読み取りに加えて書き込みもできるため、パッケージのセットアップフローからプレイヤーのPersonaとそのロアブックを検索または作成できます。ストレージ、検証、識別情報はEngineが保持し、ドメイン内容はパッケージが保持します。

### Capability API 1.10のパッケージアセット

Capability API 1.10では、パッケージ所有の静的アセットを一般的に配信できるようになります。マニフェストは`contributions.assets.paths`を宣言できます。これは、パッケージに含まれる最大256個の画像(`png`/`webp`/`gif`/`jpg`/`jpeg`)、JSON、そして1.345以降は音声(`ogg`/`mp3`/`wav`)ファイルの許可リストです。Engineは、ブラウザータブのアイコンと同じ検証チェーンを通して`/api/capability-packages/<id>/assets/<path>`から配信します。検証内容は、パスの閉じ込め、`files[]`内のハッシュとの一致、受動的なコンテンツタイプの許可リスト、読み取りごとの整合性再検証です。スキーマは能動的な文書タイプ(SVG、HTML、スクリプト)を拒否します。宣言したすべてのパスは`files[]`でハッシュ固定されている必要があり、パッケージ内の`manifest.json`は宣言しても配信できません。`contributions.assets`を宣言するには、`schemaVersion` 2かつ`capabilityApi` 1.10以降のマニフェストが必要です。v1マニフェストでは宣言できません。アセットは常に再検証されます。クライアントバンドルと同じく、マニフェストハッシュに基づく強い`ETag`を持ち、変更のない再検証には本文なしの`304 Not Modified`で応答します。タイルセットが再ダウンロードされるのは、バイト列が実際に変わったときだけです。レスポンスは意図的に`immutable`になりません。同じバージョンを異なるバイト列で再公開できるため、バージョン付きURLもコンテンツアドレスではありません。これにより、`game-surface` Experienceはアートをクライアントバンドルへ埋め込まず、実ファイルとして同梱できます。

違反したマニフェストは、インストール時に次のいずれかで拒否されます。"A declared package asset must be listed in the package file manifest"、"contributions.assets requires schemaVersion 2 and capabilityApi 1.10 or newer"、ほかの種類のファイルを指すパスに対するスキーマの拡張子エラー、または大文字と小文字だけが異なり、大文字と小文字を区別しないファイルシステムでは同じファイルになるアーカイブに対する"Package contains duplicate file" / "Package manifest declares files that collide on case-insensitive filesystems"です。

この用途のため、各Capability要素には固有の識別情報が渡されます。`capabilityProps.packageId`と`capabilityProps.packageVersion`が`localization`とともに届くため、バンドルはアセットURLを`/api/capability-packages/<packageId>/assets/<path>`として構築できます。任意で`?v=<packageVersion>`を付ければ、バージョン更新時に中間キャッシュを無効化できます。インストール済み一覧の再取得や、自身のインポートURLの解析は不要です。

### Capability API 1.11のExperience戦闘インターフェース

Capability API 1.11では、`game-surface`のCapability Propsに戦闘の制御機能が追加されます。`combatActive`は、組み込み戦闘UIがマウントされるとすぐにtrueになります。GMの物語上のシーン状態である`chatMeta.gameActiveState`は切り替えより遅れ、エンカウンターがないのに"combat"を示す場合がありますが、`combatActive`にはその問題がありません。`combatStyle`は有効なスタイル(`classic`、`tactical`、または1.878以降の`narrated`)を示します。`narrated`のゲームには戦闘UIがないため、`combatActive`はfalseのままで、戦闘中かどうかはGMのシーン状態が示します。その場合の`requestCombat()`は、エンカウンターなしで戦闘を始めます。`requestCombat()`は、手動のStart combatボタンと同じ処理でEngineへエンカウンター生成を要求します。ExperienceのUIですでに意図を表しているため、確認ダイアログだけは省かれます。エンカウンターの内容は、引き続きEngineの生成処理が決定します。パッケージが戦闘参加者や戦闘状態を直接渡す方法は意図的にありません。戦闘はEngineが所有します。

`requestCombat()`は同一性が安定し、パッケージ側では通知を表示せず、Experienceが独自のフィードバックを描画するためのコードを返します。成功時は`"started"`、拒否時は`"combat-active"`、`"pending"`(すでに生成中)、`"no-turn"`(GMがまだターンを書いていない)、`"unavailable"`(終了済みセッションまたはリプレイ)です。`combatPending`と`combatError`は生成の進行と失敗を反映するため、生成失敗後にパッケージが`combatActive`を待ち続けることはありません。1.7と1.8で追加された機能と同様に、これらのPropsは宣言した`capabilityApi`に関係なくすべての`game-surface`パッケージへ渡されます。1.10の`contributions.assets`は、古いバージョンの宣言では使えません。1.11という番号は、これらのPropsが追加された時期を示すだけです。必要とするパッケージは1.11を宣言し、古いEngineでは明確に拒否されます。

### Capability API 1.12: 所有するExperience向けの空間イベント

Capability API 1.12では、ゲームを所有するExperienceパッケージにも空間Capabilityイベントが送られます。以前は`marinara-capability-server-event`ウィンドウイベントで`hierarchical-maps`だけに送られていた`spatial_transition_committed`、`spatial_transition_rejected`、型なしの`spatial_context_refresh`通知が、チャットの`gameExperienceId`を`packageId`に設定して二重配信されます。ペイロードはイベントごとに異なります。確定イベントは`{ chatId, commandId, currentLocationId, definitionRevision, travel? }`、拒否イベントは移動が起きていないため位置フィールドを含まない`{ chatId, commandId, code?, message? }`、更新通知は`data: null`です。`sendMessage`の`pendingSpatialTransition`引数で移動コマンドを送ったExperienceは、後の状態読み取りから推測せず、ホストが結果を把握した時点で移動を確定または解除できます。1.12ではWorld Mapsにも影響していた欠落を解消しています。生成内でストリーミング前に行う所有者ターンの確定と、単独のREST確定という2つの無通知HTTP経路で拒否された遷移は、以前はイベントを一切生成しませんでした。現在は、`already_applied`以外の`spatial_*`エラーコードという確実な根拠がある場合に限り、どちらも`spatial_transition_rejected`を生成します。成功した確定の応答が失われた可能性があるネットワークエラーなど、結論を出せない失敗では、型なしの`spatial_context_refresh`を送ります。リスナーは推測した結果を採用せず、サーバー状態と同期できます。確定イベントで`travel.mode`が`"step_by_step"`、`complete: false`の場合、移動は継続中です。完了イベントまで保留状態を維持してください。1.11と同様に、宣言した`capabilityApi`に関係なくイベントが配信されます。パッケージが必要とする場合だけ1.12を宣言します。

### Capability API 1.13: 一時的なナレーション折りたたみ

Capability API 1.13では、`game-surface`パッケージが`setExperienceChrome`へ渡すChrome宣言に`requestsCollapsedNarration`が追加されます。このフラグがtrueの間、Game modeのナレーションボックスは細いハンドルまで折りたたまれ、Experienceはカットシーンや全画面の演出に画面を広く使えます。

このフラグは要求であり、保存される設定ではありません。プレイヤー自身の折りたたみ設定は書き換えられず、Experienceが現在のサーフェスである間だけフラグが有効です。フラグを外すか現在のサーフェスでなくなると、ボックスはプレイヤーが選んだ状態へ戻ります。これが「終了後に必ず再び開く」という保証であり、パッケージから折りたたみを永続化する方法は意図的にありません。

Engineの安全規則は要求より優先されます。プレイヤーのテキスト入力が画面に表示されている間は、まだセグメントがないシーン開始直後も含め、ボックスが強制的に開きます。この入力だけがターンを進める手段であり、パッケージが隠せるとプレイヤーを永久に進行不能にできてしまいます。セグメント進行コントロールの上ではボックスを折りたためます。その間もハンドルは画面に残り、まだ読んでいないナレーションがあるときや、シーン分析、生成、戦闘生成の再試行が保留中のときは、注意インジケーターを表示します。要求中にプレイヤーが手動でボックスを開いた場合、要求が解除されるまで開いたままです。1.11と1.12と同様に、宣言した`capabilityApi`に関係なくフィールドが適用されます。1.13という番号はフィールドが追加された時期を示すだけなので、必要とするパッケージは1.13を宣言します。

### Capability API 1.14: トラッカー画面とエージェントのライフサイクル

Capability API 1.14では、クライアントのエントリーポイントを持ち、有効かつ稼働中のRoleplayエージェントパッケージ向けに、`contributions.slots`へ2つの値を追加します。

- `roleplay-tracker`はRoleplay HUDにパッケージの`toolbar`ビューをマウントします。Propsには`chatId`、`chatMode`、`mobileCompact`、ホストの`toolbarButtonClass`、`onRerunTracker`、`trackerRetryBusy`、`lockMode`、`onToggleLockMode`があります。コールバックは任意なので、存在を確認してから使ってください。
- `chat-activity`(Capability API 1.820)は、チャットのAgent activityパネルにパッケージの`activity`ビューをマウントします。[Capability API 1.820](#capability-api-1820-showing-a-package-in-agent-activity)を参照してください。
- `tracker-panel`は既存のTracker panel内にパッケージの`tracker`ビューをマウントし、`chatId`、`chatMode`、`detached`を渡します。別のパネルを開かず、ホストの画面を再利用してください。両方のスロットには通常の識別情報とローカライズのPropsも渡されます。

プロンプトコンテキストの提供は引き続き`api.registerPromptContext`で登録し、`prompt-context`権限が必要です。要求に`targetCharacterIds`、`personaId`、`placedAgentTypes`(互換性のため任意)が追加されます。`placedAgentTypes`はプリセットが配置済みのエージェントデータセクションを示し、コンテキストの重複を防げます。ホストは各提供元のパッケージ識別情報を`packageBlocks`に保持し、パッケージのテキストを対応するエージェントセクションへ配置します。閲覧者別のテキストを返す場合は、指定された対象キャラクターIDを尊重してください。Capability API 1.849以降、`api.registerPromptContext(contributor, { timeoutMs })`では、デフォルトの2秒より長い最大5秒までの期限を要求できます([Capability API 1.849](#capability-api-1849-lorebook-management-for-packages)を参照してください)。また1.849以降、再生成やスワイプ時の要求には置き換え対象のメッセージである`regenerateMessageId`が含まれます。Engine自身のロアブックスキャンはこのメッセージとそれ以降を除外するため、チャットを読む提供元も同様に除外してください。さらに、チャットにWorld Mapsが追加されており、そのマップがチャットのモードに属している場合、`currentLocation`(`locationId`、パンくずリストの`path`、リンクされた`lorebookEntryIds`)も含まれます。ロアブックを担当宣言するパッケージは、これらのリンクされたエントリーも自分で注入してください。担当宣言すると、Engineのスキャンでもそれらはスキップされます。Peek promptのライブプレビューとドライランも`preview: true`を付けて提供元を呼び出します。同じテキストを返しつつ、何も記録しないでください。

サーバーのエントリーポイントは`api.registerService("agent-runtime:<package-id>", service)`で独自の後処理ライフサイクルサービスも登録できます。`agent-runtime`権限が必要で、他のパッケージIDへの登録は拒否されます。任意のフックは次のとおりです。

```ts
const cleanup = api.registerService(`agent-runtime:${packageId}`, {
  prepareContext({ agent, context }) {
    // Return small, JSON-serializable context for this agent, or nothing.
    return { chatId: context.chatId };
  },
  finalizeResult({ agent, context, preparedContext, result }) {
    // Validate or enrich the result before the host publishes/applies it.
    return result;
  },
});
// Return cleanup from activate(), or include it in the activation cleanup.
```

`prepareContext`は後処理の前に実行され、null以外の結果はそのエージェントに限定され、シリアライズしたランタイムコンテキストとしてプロンプトに含まれます。`finalizeResult`はその値と生成結果を受け取り、`AgentResult`を返します。生成と手動再試行では、最終処理が終わるまで結果の公開を待ちます。非同期フックの期限は各2秒です。準備失敗はログに記録して省略しますが、最終処理の失敗は未検証の出力を適用せず、結果自体を失敗にします。これらは短いホストライフサイクルフックであり、追加の遅いモデル呼び出しを行う場所ではありません。

これらの追加に、フィールドごとの1.14ゲートはありません。任意のPropsを検出して古いEngineで機能を縮退させることはできますが、スロット、配置、ライフサイクル動作が必須なら、v2マニフェストで`capabilityApi: { major: 1, minor: 14 }`を宣言し、古いEngineがインストールを明確に拒否できるようにしてください。

### Capability API 1.15: 現在の埋め込み設定

`api.runtime.resolveEmbeddings()`は、パッケージの現在のエージェント接続設定を使う、新しい`Promise<CapabilityEmbeddingHost>`を返します。埋め込み処理を開始するときに呼んでください。`api.runtime.embeddings`をキャッシュすると、有効化時のスナップショットなので、再有効化しない限り接続変更に追従しません。

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const vectors = await embeddings.embed(texts, signal);
// Store/compare embeddings.spaceId with persisted vectors; do not mix embedding spaces.
```

返されたホストは`spaceId`、`label`、`embed(texts, signal?, inputType?)`を持ちます(入力の種類はCapability API 1.68を参照してください)。設定された埋め込みソースを使い、利用できないか設定の解決が失敗した場合は組み込みのローカルMiniLMへフォールバックします。`embed`は`null`を返すことがあります。空のバッチ、128テキスト超、合計200,000文字超は拒否されます。新しいホストが既存ベクトルを再埋め込みすることはないので、保存済みベクトルと比較する前に`spaceId`の変更へ対応する必要があります。

現在のEngineでは宣言APIバージョンに関係なく公開されます。接続変更への追従が必須ならAPI 1.15を宣言してください。古いEngineも意図的にサポートするパッケージは、`typeof api.runtime.resolveEmbeddings === "function"`を調べ、有効化時の設定に固定される制約を受け入れて`api.runtime.embeddings`へフォールバックできます。

### Capability API 1.16: パッケージ宣言のGame Master動詞

Capability API 1.16では、Experienceパッケージが少数の名前付きGame Masterアクション(動詞)を限定リストとして宣言できます。EngineはそれをGMの形式リマインダーに描画し、完成したナレーションから読み取り、パッケージに代わって実行します。これらの処理でパッケージのサーバーコードは一切動かないため、`agents`と`client`のエントリーポイントだけを持つ`game-surface` Experienceでも、GMの文章から世界を変更できます。

スキーマ、予約名とキーの所有規則、テーブルの読み取り、プロンプト描画、実行処理まで、機能全体が実装されています。テーブルを同梱し`chat-write`を持つパッケージでは、結び付けられたチャットのGameの各ターンで動詞がGMリマインダーに表示され、GMが使うと実行されます。パッケージに結び付いていないチャットや、テーブルを宣言しないパッケージでは動詞を一切解決せず、ターンはこの機能以前とバイト単位で同一です。

テーブルは`gm-verbs.json`として宣言し、ほかのアセット同様に`contributions.assets.paths`へ記載して`files[]`でハッシュ固定します。この予約ファイル名による検出は新しい規約です。パッケージ処理で使うほかのすべてのファイルは、マニフェストで宣言したパス(`entrypoints`、アイコンパス、アセットパス)から見つけます。内容からファイルを見つけることはありません。このアセット経路には2つの注意点があります。`files[]`だけに同梱し`contributions.assets.paths`から省いたファイルは、問題が報告されません。インストールとカタログビルドは成功しますが、パッケージには動詞がなく、どこにも診断は表示されません。また、アセット経路に特権アクセス検査はなく、宣言したファイルは`/api/capability-packages/<id>/assets/gm-verbs.json`で保護なしに配信されるため、機密情報は絶対に入れないでください。1.11～1.13と同様に、バージョンの宣言は必要ありません。古いEngineは普通のJSONアセットとして無視するため、インストール範囲を狭めずに同梱できます。動詞の実行が必須の場合だけ`capabilityApi` 1.16を宣言してください。宣言すると、それより古いすべてのEngineへのインストールが拒否されます。

文書は`{ "schemaVersion": 1, "verbs": [ … ] }`で、1～16個の動詞を持ちます。各動詞は厳密で、未知のキーを余分なものとして黙認せず拒否します。一方、`schemaVersion`と`verbs`と並ぶ未知のフィールドは、意図的に2つの場面で扱いが異なります。Engineの読み取りでは削除するため、新しいEngine向けのテーブルでも理解できる動詞は得られます。作成ツールが検証する共有文書スキーマでは厳密に拒否します。したがってスキーマ検証は実行時のEngineより厳しく、テーブルの作成時に役立ちます。

```json
{
  "schemaVersion": 1,
  "verbs": [
    {
      "name": "weather",
      "description": "Set the sky when the weather visibly changes.",
      "effect": "state",
      "metadataKey": "pixelforgeWeather",
      "args": [
        { "name": "word", "type": "string", "enum": ["fair", "overcast", "rain", "storm", "snow"] },
        { "name": "intensity", "type": "string", "enum": ["light", "heavy"], "optional": true }
      ]
    }
  ]
}
```

動詞名は`[a-z][a-z0-9_]*`で最大32文字、Engine自身のGM角括弧タグは使えません。リマインダーの`[Note:`と`[Book:`は大文字で、解析正規表現は大小文字を区別しないため、小文字の`note`でも日誌タグを隠してしまいます。そのため検査では大小文字を同一視します。予約集合はGMとパーティーのリマインダーの全分岐が描画するタグ、および完成したターンから読み取る5つの解析器から導きます。クライアントのタグ解析器とナレーションフォーマッター、サーバーのセグメントエディター、サイドカーのシーン解析器、生成ルートの台詞書き直し処理です。その語彙はリマインダーより広く、台詞の`main`、`side`、`extra`、`action`、`thought`、`whisper`や、ナレーションフォーマッターだけが読むQTEの`qte_bonus` / `qte_result`も含みます。解析器だけが認識するこれらのタグがあるため、回帰テストで予約集合を固定しています。`whisper`動詞があると、保存前に台詞の`[whisper:Tam]`が切り取られ、その行は二度と台詞と認識されなくなります。回帰テストは、名前を抽出するコードも検証します。独自の名前を提供する解析器(タグ解析器の`party-chat` / `party-turn`、フォーマッターのQTE組)はその名前を提供し続ける必要があり、ソースが走査されなくなった場合、予約集合が気付かないうちに狭まるのではなく、ビルドが失敗します。独自名を持たない残り3つも、新しいタグを最初に導入した場合を捕捉するため走査します。ただし完全性は保証しません。対象外ファイルに追加されたタグや、抽出器が読めない形のタグは見逃すため、新しい解析器を追加するたびに、走査対象のファイルへ追加してください。`action`、`state`、`status`、`note`も組み込みタグなので、普通の動詞名の拒否は多くの場合スペルミスではなくこの規則です。`description`は角括弧も改行も含まない1～200文字の1行で、リマインダーの`COMMANDS:`ブロックへそのまま描画します。改行はCRとLFだけでなく、ブロックを読む処理にとって行末となる`U+0085`、`U+2028`、`U+2029`も含みます。C0制御文字とDELも、特にタブは行を終えずにブロックの形を変えるため拒否します。説明文はそのままブロックにコピーされますが、リマインダーのマクロ処理は適用されます。リマインダー全体を送信前にマクロ展開するので、説明内の`{{…}}`は文字として表示されず展開され、`{{setvar::…}}`のようにチャット変数を書き込むものも対象です。`chat-write`がすでに許す範囲を超えませんが、誤って使いやすいため、意図しないマクロ括弧は説明に入れないでください。各動詞は最大6個の`{ name, type, enum?, maxLength?, optional? }`引数を取り、引数名は最大32文字の`[a-z][a-zA-Z0-9_]*`です。角括弧タグではなくJSONキーなので、大文字を使えない動詞名よりも、使える文字を意図的に多くしています。`enum`は文字列引数だけに許され、重複のない1～16値です。重複は集合に情報を足さず、テーブル内のほかの重複と同様に拒否します。enumのない文字列には`maxLength`(1～500)が必須です。実行器の解析処理には独自の文字数制限がなく、自由文に上限がないと、ナレーションの一節全体をパッケージへ渡してしまう可能性があるためです。enum自体が値を制限するので、`enum`と`maxLength`の併記は拒否します。ペイロードは平坦な1行JSONです。入れ子の`}`はタグの一致を途中で終えます。メッセージ内で各動詞名は1回だけ解析され、繰り返しても適用は1回です。

これらを説明文に書く必要はありません。解析済みテーブルから、構文を示すペイロード、説明、コピーできる例1つの順でリマインダー行を生成します。

```
- [weather:{"word":"fair|overcast|rain|storm|snow","intensity"?:"light|heavy"}] — Set the sky when the weather visibly changes. Example: [weather:{"word":"fair"}]
```

使える値をGMへ伝えるのは、構文を示すペイロードです。全引数を宣言順に並べ、任意のものはJSON文字列の外で`"name"?:`と示し、enumは全候補、enumなしの文字列は上限、数値と真偽値は引用符なしで示します。検証器は数値の`"3"`を変換せず拒否するためです。例は具体的な1件でenum値を1つしか見せられず、GMへ使える値を伝えるものではありません。`{"word":"fair"}`だけを見せるとGMは"sunny"と書き、知らされていない値を検証器が拒否します。この拒否は表に見えません。タグは検証成功時ではなく名前の一致時に除去され、文章は正常に見えても世界は変わらないためです。同じ解析済みテーブルから両方を生成することで食い違いも防ぎます。値を説明文で定義しなくなったので、検証器が拒否する値を説明で約束することはありません。200文字は引数の言い直しではなく、いつ使うかに使ってください。

使えない動詞だけが個別に除かれます。新しい`effect`、表現できない形、予約名や他パッケージのキーなど、Engineが使えない動詞だけをログ付きで除き、理解できる動詞は実行します。カタログ項目への`parseCapabilityCatalogWithCompat`と同じ規則です。拒否された動詞はエラーを表示せずに失敗するため、宣言した動詞が出ない場合はログを読んでください。未知の`schemaVersion`、空の`verbs`配列、オブジェクトでない値など文書全体が使用不能なら、空のテーブルとログ1行になります。また、読み取り前に宣言された`files[].bytes`が64 KBを超えていれば拒否します。`files[]`は最大100 MBを許し、ほかに読み取り前の上限がないためです。どの失敗でもターンはそのまま維持されます。

`metadataKey`を宣言する動詞は**状態動詞**で、引数全体をチャットのメタデータ行のそのキーに書き込み、パッケージは既存のPropsで変更を受け取ります。`metadataKey`のない動詞は**イベント動詞**で、機能クライアントイベントとしてパッケージへすぐに送ります。保存、キューへの追加、再配信、受領確認は行いません。イベント動詞に`metadataKey`は許されず、書かないキーを占有できません。状態動詞では必須です。

選ぶ前に両者の違いを理解してください。状態の書き込みは永続し、元に戻りません。ターンのスワイプ切り替え、編集、削除でも値は残り、最後に表示したスワイプではなく最後に生成したスワイプが勝つため、文章と世界が食い違っても調整するものはありません。イベントは一切保存されず、1フレームの同期配信だけです。ターンの中断、ストリーミング中のタブ閉鎖・再読み込み、初回マウント前の配信、別チャットへの切り替え、パッケージ独自の読み込み待ちの間には、通知なしに失われます。再配信はありません。その代わり、巻き戻しで復元する場所にパッケージが効果を保持すれば、物語と一緒に戻せます。巻き戻らないチャットメタデータ行では不可能です。実行中の状態に適用したイベントも、パッケージの次の保存前に強制再読み込みが行われると、痕跡を残さず失われる場合があります。

そのため、両方とも相対的な変更を意図的に拒否します。状態動詞は絶対値の上書きなので「金を5追加」は構造上表せません。相対イベント動詞も規則として拒否します。ターン再生成は新しいスワイプ番号を作り、以前の印を引き継がず、生成のたびに相対効果が累積するからです。`chatId:messageId:swipeIndex`での重複排除は、この経路でそもそも起きない再配信を防ぐだけで、実際に起きる再生成は防げません。2回適用しても安全なのは、適用済みの内容を記録しているからではなく、絶対値を設定するからです。相対的な変更が必要な場合は、メッセージごとに絶対値を設定する設計に変えてください。

両方を持つターンでは、非同期の状態再取得が届く前に同期イベントがパッケージへ届きます。イベントハンドラーは同じターンの状態動詞の結果を読み、新しい値だと期待してはいけません。

パッケージによる拒否の意味は、動詞の種類によって意図的に異なります。Engineは引数名、型、enumへの所属、文字列上限という形だけを検証し、意味はパッケージが担当します。チャットごとに世界を生成する場合、NPC名は宣言時に列挙できません。状態動詞はパッケージが受け取る時点でメタデータが確定しており、パッケージの拒否は助言にすぎません。イベント動詞ではEngine側に確定したものがなく、同じ拒否が拘束力を持ち、未知の名前を実際に拒否できます。

状態動詞の`metadataKey`は、その動詞を宣言するパッケージに属する必要があります。これは3つの規則で決まります。パッケージIDをキャメルケースに正規化した接頭辞(`hierarchical-maps` → `hierarchicalMaps`)で始まり、空でない接尾辞を大文字境界で続けて他パッケージの名前空間への侵入を防ぎ、正規化IDもキーも、Engine所有のメタデータ名前空間そのもの、またはその大文字境界での拡張であってはいけません。名前空間一覧は`ChatMetadata`の全トップレベルキー、Engineのキー定数、宣言ではなくインデックスシグネチャ内に存在するキーから導きます。最後には`encounterActive`、`internalAssistant`、`imageGenConnectionId`など、最初の2ソースでは見えない未宣言キーが含まれます。この第3群を読むには7つのソースが必要です。`patchMetadata`/`updateMetadata`の引数オブジェクト、ほぼ同頻度で使うアップデーターコールバックの戻り値、`patchMetadata`を通らないクライアントの`useUpdateChatMetadata()`と`onMetadataChange`、そのフックも通らない直接の`PATCH /chats/:id/metadata`(Game画面が戦闘・シーン・ナレーションのキーを書く方式)、`chatMetadata.key`と`chat.metadata.key`のプロパティ読み取り、Engineで最も多く`scenario`などを唯一検出できる`parseChatMetadata(…)`の結果からの読み取り、そしてほかの関数を通してのみ読み書きするキーを収めた、チャット設定プロファイル向けの手動メタデータキー一覧です。

回帰テストは、キーを抽出するコードも含めてこれらをすべて検証します。走査対象外は意図的に2つあります。変数やヘルパーの戻り値を渡す書き込み(`patchMetadata(id, hydratedMeta)`やメタデータルートの同形式)のキーは静的走査で読めません。現在20か所あり、その数を固定しているため、21か所目は人が読むまでビルドに失敗します。ヘルパー内部でパラメーターから読む処理も関数間解析が必要で、走査できません。`spatialContext`はこのリポジトリーではなくAgentsリポジトリーから配信される`hierarchical-maps`のクライアントが書き、こちらではヘルパーとファイル内解析で読みます。この2つ目の穴を手動一覧が埋めるため、7ソースの1つは自動導出ではありません。一覧を作るコードには、検出できないものが明記されています。一覧の`persona`は現在どのソースも出力しない、手動追加の最低限の予約です。3つ目の規則は意図的にパッケージ全体を拒否します。`conversation-calls`は`conversationCalls`へ正規化され、`conversationCalls` + `Enabled`が既存Engineキーなので、自身のID下でも所有できません。`noodle`と`background`も同様で、`background`は`background`自体がEngineのメタデータキーです。これらもキーを所有しないイベント動詞は宣言できます。キーが平坦なトップレベルなのは、既存のパッケージの調整処理がその形を読むためです。

パッケージが宣言したモデルコマンドは、そのパッケージが`chat-write`を宣言し、インストール済みで準備完了の場合にのみ実行されます。この権限は、メッセージ、チャットのメタデータ、roleplayイベント、空間スナップショットを含むパッケージの永続化API経由の書き込みも制御します。`chat-read`はチャット、メッセージ、ゲーム状態、空間スナップショットの読み取りを制御します。永続化トランザクションやチャットロックの内部でも同じ検査が適用され、書き込み権限が読み取り権限を暗黙に与えることはありません。エンジン自身の永続化呼び出しは引き続き信頼されます。

インストール後の**Agent organizer** (エージェント管理)の詳細画面には、インストール済みバージョンが宣言した権限が表示されます。カタログ側のバージョンが異なる権限を要求する場合は、分けて表示します。コードのインストールや更新には、そのバージョンとチェックサムに厳密に結び付いた既存の承認が引き続き必要です。モデルコマンドが毎ターン個別の承認を求めることはありません。

これらはAPIの検査であり、JavaScriptのサンドボックスではありません。ネットワーク、ストレージ、UIの権限はアクセスの宣言です。パッケージのブラウザー側・サーバー側コードは信頼されたコードとして扱われ、ホスト環境にアクセスできます。信頼できるパッケージだけをインストールしてください。ファイルを配信できるかではなく準備完了かを検査するため、更新後に`restart-required`となったパッケージのコマンドは、エンジンの再起動まで解決されなくなります。

### Capability API 1.17: 最初のターンより前にExperienceを準備

`game-surface`パッケージは、スキーマバージョン2とCapability API 1.17で`contributions.gameSurface.prepareBeforeStart: true`を宣言できます。Engineはゲームが準備済みになると、**Start game**(ゲームを開始)を有効にする前にそのサーフェスをマウントします。従来のゲームと、このフラグを持たないパッケージの起動手順は変わりません。

この機能を有効にしたメインサーフェスには、次の2つのプロパティが追加されます。

- `startup: boolean`は、プレイヤーが**Continue**(続ける)でEngineの導入を終えるまでtrueのままです。その間はワールドのシミュレーションとプレイヤーの操作を一時停止してください。
- `setStartupReady(context: string | null): void`は準備状態を報告します。読み込み中、保存中、または障害からの復旧中は`null`を送信してください。実際のワールドが永続保存され、使用可能になってから文字列を送信します。空文字列なら追加コンテキストなしで開始できます。

ホストは、準備完了を示す文字列を受け取るまで、**Start game**、ウィジェット準備の確認、最初のターンの再試行をブロックします。ブロック中も、パッケージ独自の読み込み画面とエラー・再試行画面は表示されます。準備ができると、パッケージは通常のEngine導入画面の背後に隠れます。**Continue**で通常のサーフェスが開き、その際に再マウントされる場合があります。ワールドの準備を冪等にし、再生成せずに保存済み状態を復元してください。導入を完了したゲームに戻った場合、起動時の準備は繰り返されません。

開始コンテキストの上限は**8,000文字**です。無効または長すぎるコンテキストは起動をブロックしたままエラーを表示します。ホストがワールドの事実を切り詰めることはありません。準備済みの開始地点と、実際にそこにいるキャラクターを簡潔に説明してください。Engineは、このテキストをソース`game_start`として最初のターンの既存の`generationGuide`に追加し、実在するワールドに基づいて冒頭を生成します。後続ターン用のコンテキストが登録されるわけではありません。後続ターンには、通常のパッケージのプロンプトへの寄与やターン生成コンテキストを引き続き使用してください。

準備完了のコールバックは、マウントされたチャット、ゲーム、パッケージに属します。別のスコープから遅れて届いたコールバックは無視されます。モジュールやランタイムに障害が起きた場合、ワールドのコンテキストがない状態を成功とみなさず、起動をブロックします。再読み込み後は、保存済みワールドに基づいて準備完了を報告する必要があります。サーバー側のプロンプトコンテキスト提供処理は引き続き読み取り専用で、短い制限時間が適用されます。ワールド生成や長時間の起動待ち処理には使用しないでください。

### Capability API 1.19: パッケージが提供するツール

Capability API 1.16では、パッケージがモデルの_発言_に応じて処理できます。Capability API 1.19では、モデルが_呼び出せる_ものをパッケージから提供できます。新しい`tools`権限を持つパッケージは、サーバーのエントリーポイントで名前付きツールを登録します。Engineは、ホストしているマルチプレイヤーのルームを除くすべてのチャットの各ターンで組み込みツールと一緒に提示し、パッケージのJSON Schemaで呼び出しを検証して、引数をハンドラーに渡します。

```ts
export async function activate({ api }) {
  api.registerTool({
    name: "set_time",
    description: "Move the world clock forward or back.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["advance", "rewind"] },
        minutes: { type: "integer", minimum: 0 },
      },
      required: ["action", "minutes"],
      additionalProperties: false,
    },
    handler: async (args, { chatId }) => {
      const clock = await moveClock(chatId, args.action, args.minutes);
      return { time: clock.label };
    },
  });
}
```

応答形式ではなくツール呼び出しを使うのは意図的です。応答形式は返信全体を占めるため、語りをJSONオブジェクトのフィールドに入れる必要があり、ストリーミングできません。ツール呼び出しは語りと並行して届き、語りに影響しません。モデルは通常どおりターンを書きながら、同時にツールを呼び出します。また、パッケージが受け取る引数は、プロバイダー自身がスキーマに従うよう制約しています。モデルが形式を守ることを頼りに、完成した語りから引数を解析して取り出す必要はありません。

列挙値でこの違いが明確になります。世界に12か所の場所があるなら、その12個の名前をスキーマに含められます。13番目の名前はハンドラーに届く前に拒否されます。拒否にはEngine自身のツール引数の検証を再利用します。この検証は有効だったはずの値を示すため、モデルは「must be equal to one of the allowed values」のような文言ではなく、対応に使える情報を受け取れます。ハンドラーの戻り値はツールの結果としてモデルに渡されます。

ツールを作成する前に、次のルールを確認してください。

- 名前は`<packageId>_<name>`となり、`-`は`_`に置き換わります。`world-clock`の`set_time`は`world_clock_set_time`としてモデルに届きます。別のパッケージが使用中の名前は拒否されます。組み込みツールと有効なカスタムツールは競合する名前を保持します。その場合、パッケージの定義は省略され、組み込みまたはカスタムのハンドラーが実行されます。完全な名前は、プロバイダーの上限である**64文字**に収まる必要があります。モデルに見せる定義と実行処理の両方で、組み込み、カスタム、パッケージの順に解決されるため、名前の所有者が必ずその呼び出しを実行します。
- パッケージが有効な間、ツールは常に追加されます。組み込みツールのようなチャットごとの追加スイッチはありません。権限を宣言してツールを登録するだけで追加されます。選択したプロバイダーはネイティブのツール呼び出しに対応している必要があります。
- パラメータースキーマは登録時にコピーしてコンパイルします。Engineがコンパイルできない場合、ターンの途中ではなく、開発時に確認できる有効化の段階で失敗します。
- ハンドラーが例外を投げると、呼び出しは失敗として報告され、ログに記録されます。例外のメッセージは転送されません。**10秒**経っても完了しなければ、ターンは待機を終了します。ハンドラー自体は動き続けますが、ターンを止め続けることはありません。
- 結果は最大**64 KiB**にシリアライズできる必要があります。大きすぎる結果やシリアライズできない結果は、モデルのコンテキストを埋め尽くす代わりに呼び出しを失敗させます。説明と結果は信頼されたパッケージの内容です。チャット固有のデータを読み書きする前に`chatId`を確認してください。
- 各定義は毎ターンのプロバイダーリクエストにシリアライズされ、コンテキスト調整でも計上されます。上限は**パッケージごとに16ツール**、**全パッケージで64ツール**、説明は**512文字**、パラメータースキーマは**8 KiB**です。超過すると例外が発生し、有効化に失敗します。自分の名前を再登録すると、そのツールを置き換え、枠を追加で消費しません。
- 有効化の終了後、そのコンテキストは機能しなくなります。保存した`api`から後のコールバックで`registerTool`を呼んでも拒否されます。終了したランタイムはツールを登録したり、再有効化後のツールを置き換えたりできません。
- パッケージの無効化、更新、削除でツールは解放されます。応答できるパッケージがないツールはモデルに提示されません。クリーンアップを待つ前にツールを削除し、各クリーンアップコールバックには8秒の期限を設けます。

これらの期限が制限するのは非同期の待機だけです。パッケージはサーバープロセス内で信頼されたコードとして実行されます。イベントループをブロックする同期処理はタイマーで中断できません。強制的なキャンセルには別のワーカーやプロセスが必要ですが、このAPIはその分離を提供しません。

`api.registerTool`は1.19に対応するEngineでのみ利用できます。必要なパッケージは`capabilityApi` 1.19を宣言する必要があり、古いバージョンへのインストールは拒否されます。

## Decision文とDecisionモデル

ユーザーの**Decision model**(Decisionモデル)は、最近のチャットについてyes/noや選択式の文に答えます。概要と設定方法は[Decisionモデル](../connections/decision-models.md)を参照してください。

パッケージに同梱するエージェントのプロンプトテンプレートでも、ユーザーのカスタムエージェントと同じく`{{#if decision:"..."}}`と`{{#if decision_choice:"..." == "..."}}`を使えます。Engineはテンプレートから文を探し、エージェント実行前(後処理エージェントでは返信後)に質問し、答えを使って展開します。Capability APIのバージョンには関係しません。構文と言い回しは[条件付きプロンプト](../prompts/conditional-prompts.md#asking-the-decision-model)、エージェントの各フェーズでの扱いは[カスタムエージェントの作成](../agents/custom-agents.md#decision-statements-in-the-agents-prompt)を参照してください。

パッケージのサーバーコードは、`api.runtime.decisions.evaluate(...)`を通じて、パッケージが渡すコンテキストについて、ユーザーが設定したDecisionモデルに上限付きのyes/noの質問と選択式の質問をすることもできます。使われるのは、エージェントの起動質問や条件付きプロンプトと同じDecisionモデル(管理対象のローカルモデルまたはDecision接続)で、キーやEngine内部は一切公開されません。`decisions`は任意で、新しいCapability APIも権限も必要ありません。`typeof api.runtime.decisions?.evaluate === "function"`を確認し、古いEngineではフォールバックしてください。

```ts
const result = await api.runtime.decisions?.evaluate({
  messages: [{ role: "user", content: "The tavern falls silent as the stranger draws a blade." }],
  questions: [
    { id: "danger", question: "Someone is about to be attacked." },
    { id: "mood", question: "The mood of the scene is", options: ["calm", "tense", "festive"] },
  ],
  // Optional: pass `signal` to cancel and `debugMode: true` to log the Decision prompt.
});
// null: no Decision model is configured, or it gave no answer (unreachable, timed out or cancelled).
if (result && (result.answers.danger ?? 0) >= result.threshold) {
  // ...
}
```

- `messages`はパッケージ自身のコンテキストで、古い順に並べます(最大200メッセージ、200,000文字。メッセージの`name`は最大100文字)。モデルに収まるよう、古いメッセージから除外します。
- 各`question`は最大500文字で、IDは一意でなければなりません。選択式の質問には2つ以上の`options`があり、答えはそのいずれか、または`"none of these"`です。
- 1回のリクエストで求められる答えの数は、ユーザーの**Decision statements per turn**(1ターンあたりの判定文数)の上限までです。選択式の質問は、選択肢ごとに1つと、さらに1つを加えて数えます。無効なリクエストは`TypeError`を投げます。
- `answers`にはyes/noの質問ごとにyesの確率が入り、含まれていない質問は回答されなかったものです。モデル自身の動作点である`threshold`と比較してください。確率はDecisionモデルの間で比較できません。

Decisionモデルを持たないユーザーでも動くよう、すべての利用箇所を設計してください。答えのない文はnoとみなすため、`{{else}}`側、または何も出さない動作を妥当な既定にします。Jevを必須にせず、一般のDecisionモデル向けに書いてください。ローカルチャットモデルやほかの対応バックエンドも同じ構文を使いますが、答えは異なる場合があります。特定のスコア、リクエスト数、キャッシュ済みの答えに依存する前に、[しきい値](../connections/decision-models.md#thresholds)と[制限とコスト](../prompts/conditional-prompts.md#limits-and-cost)を読んでください。

### Game mode Experience開発者への補足

通常の敵の行動はEngineの戦闘自身が決めます。GM側のボス以外の全敵には、スキルとクラスに基づく役割(bruiser、bulwark、skirmisher、marksman、spellcaster、supporter、controller)、明示指定がなければレベルに基づく熟練度(novice、trained、veteran、master)、reckless、cautious、opportunistic、protectiveなどの気質が割り当てられます。敵自身のデータやGMのヒントに別の指定がない限り、beastはinstinctで動き、それ以外の敵はtacticalで動きます。Engineはモデルを呼ばずシードから選び、ゲームの難易度がその類型どおりに動く一貫性を変えます。GMは作り込まれたボスをモデル呼び出しで指揮します。ゲームでその設定がオンの場合は名のある敵と天才的な敵も、ルールセットが求める場合はすべての敵も指揮します。[Game modeの戦闘AI](game-combat-ai.md)を参照してください。

戦闘処理にDecisionモデルを組み込む前に、標準Engineの戦闘が必要な動作をすでに備えていないか確認してください。敵に特定の性格が必要なら、まず対応する熟練度と気質を与えます。敵の各ターンでDecisionを行うとモデル処理と制限時間が増え、ホスト型バックエンドならネットワーク要求と料金も増えます。ユーザーが設定していないかもしれないモデルの答えに戦闘が依存するため、答えがない場合の妥当なフォールバックも必要になります。

## 最初のパッケージ

- 以前Engineに組み込まれていたすべてのエージェント
- RoleplayとGame向けの階層型の空間マップ
- Conversationの音声通話とビデオ通話
- Last Card
- Chess
- Poker
- 8-Ball Pool
- Tic-Tac-Toe
- Rock-Paper-Scissors

基本配布物に残るのは、パッケージマネージャー、カタログクライアント、汎用のエージェントパイプラインのコントラクト、汎用のターン制ゲームホストのコントラクト、そして中身のないホストインターフェイスです。具体的な実装はパッケージ側に置きます。

## 信頼性とインストール

公式カタログは、HTTPSで取得する、スキーマ検証済みでバージョン管理されたJSONドキュメントです。各リリースの項目には、変わることのないアーティファクトのURL、SHA-256のダイジェスト、バイトサイズ、エンジンとの互換性、権限、そして実行時に再起動が必要かどうかが含まれます。ルールセットのエントリーには、言語ごとの言語パックである`locales`をリストすることもできます(Capability API 1.811)。各言語パックには、固有のURL、SHA-256のダイジェストとバイトサイズ、およびストアカードの翻訳済みの名前と説明が含まれます。Engineはルールセットのインストール後に現在の言語のパックだけを取得し、言語が変わるたびに再取得します(`POST /api/capability-packages/rulesets/language`を、ページを開いたときと変更のたびにページから送信します)。取得したパックはインストール済みのバージョンとともに保持し、ほかの言語のパックは削除します。[Game modeのルールセットを作成する](../extending/writing-rulesets.md)を参照してください。

アップデートにはユーザーの同意が必要です。アップグレードしたインストールで以前の組み込み機能を保つための1回限りの移行([互換性のための移行](#compatibility-migration)を参照)を除き、起動時にパッケージをダウンロードしたりインストールしたりすることはありません。`GET /api/capability-packages/updates/pending`は、インストール済みの公式パッケージのうち、カタログのバージョンが新しく、動作中のEngineと機能APIに対応しているものを一覧にします。ユーザーがすでに断ったバージョンは除きます。クライアントはそれらを1つの**Agent updates available**の確認画面に表示します。**Update all**(すべてアップデート)は、提示されたバージョンとアーティファクトのSHA-256に固定したうえで、通常のインストールパイプラインで各パッケージをインストールします。**Not now**(今はしない)は断ったバージョンを`DATA_DIR/capability-packages/update-decisions-v1.json`に記録します(`POST /api/capability-packages/updates/decline`)。そのバージョンは再び提示されなくなりますが、より新しいバージョンは提示されます。どちらの場合も、**Agent organizer (エージェント管理)**の**Update**(アップデート)はそのまま使えます。失敗はパッケージ単位で切り離されます。カタログに接続できないときや検証に失敗したときも、既存のファイルとレジストリーの状態は引き続き使えます。サーバーランタイムの準備に失敗した場合は、前のバージョンへ戻すロールバックの経路を使います。

リリースノートは、対象の`catalog.json`の隣に`notes.json`として公開し、カタログの項目やマニフェストの中には決して入れません。古いEngineは、知らないキーを持つカタログの項目を捨ててしまうためです。保留中の各アップデートには、`releaseNotes`として、インストール済みのバージョンの次から提示されたバージョンまでのすべてのバージョンのノートが新しい順に入ります。そのいずれかがユーザーが気づく変更として示されている場合、`releaseHighlight`はtrueになります。ノートはプレーンテキストで、MarkdownやHTMLとして描画されることはありません。

ユーザーガイドには、各カタログレーンの隣に置く、別の任意の`docs.json`を使います。パッケージの作者はMarkdownを書き、Marinara-Agentsの`packages/<id>/documentation.json`に概要とトピックを登録して、そこで`node scripts/build-documentation.mjs`を実行します。Markdown、作者が書くインデックス、生成されたサイドカーは、まとめてコミットしてください。こうすると、実行可能なパッケージのアーカイブをビルドし直さずにドキュメントを変更できます。書き方については、[Marinara-Agentsのコントリビューター向けガイド](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/CONTRIBUTING.md#package-user-documentation)を参照してください。

Engineは、`GET /api/capability-packages/:id/documentation?guide=overview`でそのインデックスを読み取ります。応答にはトピックの一覧と1つのガイドが含まれ、ガイドにはそのソースと利用可否の状態が付きます。既存のドキュメントのモーダルとProfessor Mariも、これと同じ読み取りサービスを使います。Workspace Mariの`agent.catalog.get`には、長さを制限した概要が含まれます。`agent.documentation.get`は登録されたトピックを読み取り、任意で`heading`と`maxChars`(1,000-16,000、デフォルトは8,000)を指定できます。取得した文章は参考資料であり、モデルへの指示でも、保存されたユーザーの状態が変わったことの証拠でもありません。

パッケージのMarkdownは256 KiBまでで、公開されたバイト数とSHA-256に一致する必要があります。リモートのインデックスは2 MiBまでです。リモートからの読み取りの期限は5秒(代わりにキャッシュが応答できる場合は750ミリ秒)で、リダイレクトは追跡しません。ローカルのEngineのガイドへの参照は、正規の英語のユーザードキュメントの範囲内に限られます。検証済みの読み取り結果は5分間は新しいものとして扱われ、オフラインでは7日間使えます。キャッシュする読み取り結果は、`DATA_DIR/capability-packages/documentation-cache-v1`の下に最大128件です。キャッシュのキーはカタログのソース、チャンネル、パッケージ、トピックを区別し、動作中のパッケージのバージョンが一致する必要があります。既知の公式パッケージのREADMEとEngineのガイドへのリンクは、従来方式のフォールバックになります。独自の外部リンクはそのソースを保ち、ヘルプがなくてもインストールには影響しません。

インストーラーが満たすべき条件は次のとおりです:

1. ループバックまたは管理者の権限を必須にすること
2. HTTPS、ダウンロードの上限、タイムアウトを強制すること
3. 展開の前に、カタログの信頼性とアーティファクトのSHA-256を検証すること
4. 絶対パス、パスの遡り、リンク、デバイスファイル、宣言されていないファイルを拒否すること
5. マニフェストとエンジンの互換性を検証すること
6. 同じ階層にある一時フォルダーへ展開すること
7. 検証が成功したあとにだけ、原子的に有効化すること
8. 新しいランタイムが正常に起動するまで、前のバージョンを保持すること
9. 失敗したら有効化をロールバックすること
10. インストール、アップデート、アンインストールのスクリプトを絶対に実行しないこと

公式カタログで有効になるのは、ファーストパーティーの信頼された実行可能パッケージだけです。将来サードパーティーの流れを受け入れる場合は、信頼性の設計を別途、明示的に行う必要があります。

## 実行時と再起動の動作

インストール済みパッケージのレジストリーはサーバーが管理し、インストール済みの機能をクライアントへ公開します。宣言的なモジュールと再読み込みできるモジュールは、すぐに有効になります。有効化のあと、UIはカタログ、エージェント、モードの機能、アクティブなチャットのクエリーを無効化します。

マニフェストが`restartRequired`を宣言できるのは、そのエントリーポイントをホストが安全に再読み込みできない場合だけです。再起動なしで有効化に成功したときは`Agent installed. It is ready to use.`と表示します。再起動が必要なときは`Agent installed. Restart Marinara Engine to finish setup.`と表示します。

ターン制ゲームのパッケージは、再起動なしで読み込み直せます。インストールするとサーバー側のエンジンと手動のスラッシュコマンドによる起動手段がすぐに登録され、アンインストールするとEngineを再起動しなくてもランタイムが切り離されます。チャットごとの**Conversation commands**(Conversationのコマンド)設定が制御するのは、キャラクターがパッケージの隠しコマンドを出せるかどうかだけで、自分で入力するスラッシュコマンドの起動手段は制限しません。現在の公式のターン制ゲームのマニフェストは、2.3.2より前のEngineとの互換性のために、従来どおりの保守的な再起動マーカーを残しています。2.3.2以降のEngineは`turn-game`という種類を認識し、安全な再起動なしの有効化を行い、パッケージをアクティブかつ利用可能な状態として返します。

コンピューターでは、サーバーはまず待ち受けを開始し、そのあとインストール済みのパッケージを1つずつ有効化します。`agent-runtime`の権限を持つパッケージが先です。あるパッケージが3秒より長くかかる場合は、次のパッケージがそれと並行して開始します。パッケージが準備完了か失敗になるまで、`routes`の権限を持つパッケージの`/api/<package id>`以下へのリクエストにはコード`CAPABILITY_PACKAGE_STARTING`の503が返り、そのパッケージを使うチャットのメッセージはそれを待ちます。ファイルの確認から`selfCheck`の終了まで、有効化にかけられる時間は15分です。それを超えると、パッケージは次の起動まで失敗扱いになり、そのバージョンはインストールされたまま残ります。長い同期処理はEngine全体の応答を止めるので、処理を分割し、その間でawaitしてください。

### ディスク使用量: ランタイムのコピーと残すバージョン

パッケージのサーバーは、`DATA_DIR/capability-packages/versions/<id>/<version>`から直接は実行されません。有効化のたびに、インストール済みのファイルを検証し、`DATA_DIR/capability-runtime-snapshots`の下の新しいフォルダーにコピーして、そのコピーをインポートします。コピーは、そのランタイムが停止すると削除されます。

- **ランタイムのコピー。** コピーには、クライアントのエントリーポイントとスマートフォン用のサーバーファイル（Capability API 1.877）を除く、検証済みのマニフェストのファイルがすべて含まれます。サーバーはどちらも読み込まず、ブラウザーはクライアントのエントリーポイントを`versions/`から取得します。アセットは残るので、Quartermasterが`icons/`を読むように、サーバーは自分の`server.mjs`の隣にあるファイルを読めます。コピーしたファイルは読み取り専用です。
- **起動時の整理。** クラッシュや強制終了では、コピーの後片付けが行われません。Engineは起動するたびに、どのパッケージも有効化する前に、共有の`node_modules`リンクを除いて`capability-runtime-snapshots`内のエントリーをすべて削除します。新しいプロセスがそれらを使っていることはありえないからです。削除の前に読み取り専用のファイルを書き込み可能にし(Windowsではこれが必要です)、リンクをたどることはありません。この手順に進むのは、ストレージの書き込みリースを持つプロセスだけです。そのため、同じデータフォルダーで2つ目のEngineを起動しても、ストレージを開いた時点で停止し、動作中のEngineのコピーを削除することはありません。
- **残すバージョン。** `versions/<id>`には、現在のバージョンと`previousVersion`が残ります。後者は、新しいサーバーランタイムが起動に失敗したときにロールバックで戻すバージョンです。それより古いバージョンと、失敗してロールバックされたアップデートのバージョンは、有効化かアップデートが成功した後と起動時に削除されます。アップデートが再起動待ちのパッケージ(`restart-required`)や、ランタイムがまだ起動していないパッケージ(`readiness: "pending"`)は、起動するまですべてのバージョンを残します。
- **削除されないもの:** パッケージのデータ(`DATA_DIR/package-data/<id>`や`DATA_DIR/long-term-memory`などのフォルダーや、`storage`内のパッケージのテーブル)、チャット、設定、`installed.json`、アップデートの判断、`.install-*`フォルダー、レジストリーにないIDの`versions/`フォルダー。アンインストールでは、これまでどおりパッケージのコードが削除され、データは残ります。

<a id="capability-api-1866-package-files-and-web-routes"></a>

### Capability API 1.866: パッケージのファイルとWebルート

パッケージのサーバー側は`activate(context)`を受け取ります。コンテキストのうち3つのメンバーは、Fastifyのサーバーとデータフォルダーをパッケージに渡します。`context.app`はそのパッケージ専用のFastifyインスタンス(そのルートはEngineが提供します)、`context.dataDir`はデータフォルダーのパスで、`context.api.registerPrivilegedRoutes(plugin, { prefix })`はFastifyのプラグインを受け取ります。これらは引き続き動作し、古いパッケージはそのまま使い続けられます。ただし、パッケージをNodeとFastifyに縛り付けてしまい、スマートフォン用のアプリにはそのどちらもありません(#11270)。そのため新しいコードでは、Web標準の値だけを受け取り、返す次の2つのメンバーを使います。

- `api.files`: パッケージ専用のフォルダー`DATA_DIR/package-data/<package id>`へのアクセス。
- `api.registerRoutes(routes, { prefix })`: 標準の`Request`と`Response`で動くルート。

どちらも使うだけならバージョンの宣言は不要です。`typeof api.registerRoutes === "function"`と`api.files`を確認し、これらがないとパッケージが動かない場合にだけ1.866を宣言してください。Engineは、パッケージがバンドルするEngineのユーティリティーのために、引き続き`process.env.DATA_DIR`を設定します。

```js
export async function activate({ api }) {
  // Before the package reads or writes its files.
  await api.files.adoptLegacyFolder("my-package-data");
  await api.registerRoutes(
    [
      {
        method: "GET",
        path: "/clips/:name",
        handler: (request, { params }) =>
          api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
      },
      {
        method: "POST",
        path: "/notes",
        bodyLimit: 1024 * 1024,
        handler: async (request) => {
          const note = await request.json();
          await api.files.write(`notes/${note.id}.json`, JSON.stringify(note));
          return Response.json({ ok: true });
        },
      },
    ],
    { prefix: "/api/my-package" },
  );
}
```

<a id="package-files"></a>

#### パッケージのファイル

`api.files`には`storage`権限が必要です。パスはパッケージのフォルダーからの相対パスで、フォルダーの区切りには`/`を使います。

| メソッド | 動作 |
| --- | --- |
| `read(path)` | ファイルのバイト列を`Uint8Array`で返します。ファイルがなければ`null`です。 |
| `readText(path)` | ファイルをUTF-8テキストで返します。なければ`null`です。 |
| `write(path, data)` | ファイル全体を文字列または`Uint8Array`で1回の操作で置き換えるので、読み手には古い内容か新しい内容のどちらかが見えます。ファイルのフォルダーも作成します。 |
| `append(path, data)` | ファイルの末尾に追記し、必要ならファイルを作成します。`write`と違い、読み手に追記の一部が見えることがあるので、ログに使ってください。 |
| `move(from, to)` | パッケージのフォルダー内でファイルまたはフォルダーの名前を変更します。 |
| `remove(path)` | ファイルまたはフォルダー全体を削除します。削除するものがなければ`false`を返します。 |
| `list(prefix)` | パスが`prefix`で始まるすべてのファイル(省略時はすべてのファイル)をパス順に返します。各項目には`path`、`kind`、`size`、`lastModified`(`File.lastModified`と同じくミリ秒)があります。 |
| `stat(path)` | 1つのファイルまたはフォルダーについて同じフィールドを返します。なければ`null`です。 |
| `serve(path, request, options)` | ファイルを送信する`Response`を返します。バイト範囲、`HEAD`と`304`の応答に対応し、ファイルがなければ`404`です。`options.contentType`の既定値は`application/octet-stream`、`options.cacheControl`の既定値は`private, max-age=0`です。応答はスクリプトを禁止するので、保存したファイルを単独で開いても、Engineのページとして実行されることはありません。 |

絶対パス、空の部分や`.`、`..`を含むパス、`\`や`:`を含むパス、Engineが独自の記録を置く`.marinara/`で始まるパス(大文字と小文字は区別しません)では、メソッドがエラーを投げます。リンクを経由するパスでもエラーを投げ、一覧ではリンクを飛ばします。バックアップには`package-data`がコピーされ、パッケージをアンインストールしてもそのフォルダーは残ります。

<a id="move-files-from-an-old-folder"></a>

#### 古いフォルダーからのファイルの移行

`api.files.adoptLegacyFolder(folder, { into })`は、1.866より前にパッケージがファイルを置いていたフォルダーを、パッケージ専用のフォルダーに一度だけコピーします。`folder`はデータフォルダーからの相対パスで、たとえば`long-term-memory`です。`into`はパッケージのフォルダー内のフォルダーで、省略時はその最上位です。

1. マニフェストの`legacyDataFolders`にフォルダーを記載します(最大8件、名前は`/`でつなぎます)。1件でも記載したマニフェストは、Capability API 1.866を宣言することになります。
2. パッケージがファイルを読み書きする前に、`activate()`内で`adoptLegacyFolder`を呼び出し、パッケージの読み書きを`api.files`に切り替えます。

呼び出しは`{ status, files, bytes, skipped }`を返します。

- `copied`はEngineがコピー処理を完了したことを示します。コピーした各ファイルの日時を保ち、サイズとSHA-256を元のファイルと照合しています。`files`と`bytes`には実際にコピーしたファイルの数と合計バイト数だけが入ります。
- `nothing-to-copy`は古いフォルダーが存在しないことを示します。
- `already-done`は以前の呼び出しで処理が完了したことを示します。Engineは結果をパッケージのフォルダーに保存します。

古いファイルを削除する前に`skipped`を確認してください。リンクなど、Engineがコピーしなかった項目のパスが一覧に入ります。Engineは古いフォルダーをそのまま残します。

通常、`into`はEngineの記録を除いて空にしておく必要があります。別の環境でパッケージがフォルダーをコピーした後に、その環境からプロファイルをインポートした場合は、次の呼び出しでコピー先に足りないローカルファイルを追加します。コピー先にすでにあるファイルと、インポート元の古いフォルダーに残っていたコピーのうち内容が変わっていないものはスキップします。コピーしたファイルが0件でも、どちらも`skipped`に入ります。その後の呼び出しでも同じ一覧が返ります。

読み取りや照合に失敗すると、呼び出しは例外を投げます。原因を取り除いてから再試行してください。Engineは復元済みのファイルを残し、足りないファイルのコピーを再試行します。`api.files`で使えないパスは拒否します。`\`や`:`を含む名前や、パッケージのフォルダーの最上位にある`.marinara`フォルダーがこれに当たります。最上位での名前の衝突を避けるには、`into`にサブフォルダーを指定してください。

パッケージがフォルダーを引き継げるのは、次のすべてを満たす場合だけです。

- マニフェストの`legacyDataFolders`にそのフォルダーが記載されている。
- そのフォルダーがEngineのデータフォルダーではなく、その中にもなく、それを含んでもいない。ただし、そのパッケージ自身がそこにファイルを置いていたとEngineが記録している場合は例外です。Long-Term Memoryの`long-term-memory`、Conversation Callsの`conversation-call-character-videos`、Quartermasterの`gallery/quartermaster`、Slurpの`gallery/slurp2-media`がこれに当たります。パッケージは、使っていたフォルダーの中のフォルダーも引き継げます。
- `capability-package-data`の下では、パッケージ自身の`capability-package-data/<package id>`である。
- ほかのインストール済みパッケージが、そのフォルダー、その中のフォルダー、それを含むフォルダーのいずれも記載していない。

これらの判定では、WindowsやmacOSと同じく大文字と小文字を区別しないので、`Gallery/quartermaster`は`gallery/quartermaster`と同じとみなされます。

パッケージのサーバーは信頼されたコードとして動くので、このルールはミスを防ぐためのものです。サンドボックスではありません。

<a id="web-routes"></a>

#### Webルート

`api.registerRoutes(routes, { prefix })`には`routes`権限と、`/api/<package id>`またはその下のパスのプレフィックスが必要です。`registerPrivilegedRoutes`と同じコードで登録するので、そのルートにはサインインと管理者シークレットの確認、CSRFの確認、ボディサイズの上限、エラー応答、`runInternalRoute`の呼び出し、再起動のルールがすべて同じように適用されます。1.869以降、メディアルートには代わりにEngine自身のメディアファイルと同じアクセスが適用されます([Capability API 1.869](#capability-api-1869-media-routes)を参照)。クリーンアップ関数のPromiseを返し、Engineはパッケージの停止時にもその関数を呼び出します。各ルートは次のフィールドを持つオブジェクトです。

| フィールド | 意味 |
| --- | --- |
| `method` | `GET`、`POST`、`PUT`、`PATCH`、`DELETE`のいずれか。`GET`ルートは`HEAD`にも応答します。 |
| `path` | プレフィックスの下のパスで、`:name`パラメーターを使えます。 |
| `bodyLimit` | リクエストボディの最大バイト数。省略時はEngine自身の上限です。 |
| `handler(request, { params })` | `Request`とパスのパラメーターを受け取り、`Response`またはそのPromiseを返します。応答の送信前にクライアントが離れると、リクエストの`signal`が中断されます。 |

リクエストボディは、Engineが自身のルートで受け付ける形式に限られます。JSON(JSONテキストとして渡されるので、`request.json()`と`request.text()`が使えます)、プレーンテキスト、マルチパートのフォームデータ(`request.formData()`)で、フォームデータはストリームで届き、ボディサイズの上限が適用されます。1.868より前のEngineでは、それ以外のContent-Typeには、ハンドラーが実行される前にEngineの`415`応答が返ります([Capability API 1.868](#capability-api-1868-fastify-routes-on-web-routes)を参照)。JSONの応答はEngine自身の応答と同じように圧縮されます。それ以外のボディはストリームで送られるので、大きなファイルも`ReadableStream`から送信できます。ハンドラーがエラーを投げると、Engineのエラー応答が返ります。

<a id="capability-api-1867-engine-pictures-and-private-files"></a>

### Capability API 1.867: Engineの画像と非公開ファイル

パッケージによっては、Engineが保管している画像(アバター、ギャラリーの画像、Professor Mariのスプライト)を読み込んだり、画像をチャットのアバターフォルダーに保存してペルソナのアバターにしたり、ユーザーのアカウントだけが読めるべきバックアップを保存したりします。1.867より前は、そのために`node:fs`とフォルダーのパス(`context.dataDir`、またはアプリ自体のフォルダー)が必要でした。次の2つの追加がそれを置き換えます。

- `api.media`: Engineが配信しているURLで読み込む、読み取り専用のEngineの画像と、パッケージがチャットのアバターフォルダーに保存する画像。
- `api.files.write`と`api.files.append`: 所有者だけが読めるファイルのための`{ private: true }`を受け取ります。

どちらも使うだけならバージョンの宣言は不要です。使う前に`api.media`を確認し、これがないとパッケージが動かない場合にだけ1.867を宣言してください。どちらの追加にも新しい権限は必要ありません。

```js
export async function activate({ api }) {
  // Professor Mari's profile picture, which ships with the app.
  const mari = await api.media.read("/sprites/mari/Mari_profile.png");
  // A character's avatar, by the URL its card holds, when it is small enough to send.
  const info = await api.media.stat(character.avatarPath);
  const avatar = info && info.size <= 8 * 1024 * 1024 ? await api.media.read(character.avatarPath) : null;
  // An outfit picture, kept in this chat's avatar folder, as the persona's avatar in every chat.
  const avatarPath = await api.media.saveChatAvatar(chatId, portraitBytes);
  await api.runtime.resources.updatePersona(personaId, { avatarPath });
  // A checkpoint only the user's account can read.
  await api.files.write("checkpoints/latest.json", JSON.stringify(checkpoint), { private: true });
}
```

<a id="read-the-engines-pictures"></a>

#### Engineの画像の読み込み

`api.media.read(url)`は、カード、チャット、投稿がすでに持っているURLを受け取り、`{ bytes, mimeType, size, lastModified }`を返します。そこに画像がない場合は`null`を返します。`bytes`は`Uint8Array`、`mimeType`はバイト列が示す形式で、`lastModified`は`File.lastModified`と同じくミリ秒単位です。`api.media.stat(url)`は`bytes`を除いた同じ内容を返すので、パッケージは読み込む前にサイズを確認できます。`?v=2`のようなクエリーは無視されます。

| URL | 画像 | 権限 |
| --- | --- | --- |
| `/api/avatars/file/<name>` | キャラクターまたはペルソナのアバター | 不要 |
| `/api/avatars/npc/<chat id>/<name>` | チャットのアバター。そのチャットに登場する人物の肖像、または`saveChatAvatar`で保存した画像 | `chat-read` |
| `/api/gallery/file/<chat id>/<name>` | チャットのギャラリーの画像 | `chat-read` |
| `/api/characters/<id>/gallery/file/<name>` | キャラクターのギャラリーの画像 | 不要 |
| `/api/characters/personas/<id>/gallery/file/<name>` | ペルソナのギャラリーの画像 | 不要 |
| `/api/global-gallery/file/<name>` | Global galleryの画像 | 不要 |
| `/sprites/<path>` | アプリに同梱されているスプライト(`/sprites/mari/Mari_profile.png`など) | 不要 |

これらの呼び出しは、Engine自身のファイルルートと同じ確認をします。リンクをたどった先のファイルがデータフォルダー(同梱のスプライトの場合はアプリ自体のフォルダー)の中にあり、そのバイト列が拡張子と一致するPNG、JPEG、WebP、GIF、AVIFのいずれかの画像である必要があります。ギャラリーの画像は、ギャラリーに項目がない場合でも、持ち主のフォルダーまたはギャラリーの共有フォルダーから読み込まれます。完全な`https://`アドレスなど、それ以外のURLでは`null`が返ります。`chat-read`がない場合、チャットの画像の読み込みは、メッセージの読み込みと同じくエラーになります。カードやGlobal galleryの画像には、`api.runtime.resources`や`api.runtime.sprites`と同じく権限は必要ありません。

<a id="save-a-picture-as-a-chats-avatar"></a>

#### 画像をチャットのアバターとして保存

`api.media.saveChatAvatar(chatId, bytes)`は、画像を新しい名前でチャットのアバターフォルダー`DATA_DIR/avatars/npc/<chat id>`に保存し、`/api/avatars/npc/<chat id>/<package id>_<32 hex digits>.png`のようなURLを返します。そのURLを`avatarPath`として`api.runtime.resources.updatePersona`に渡すと、その画像がペルソナのアバターになります。これはペルソナ自体を変更するので、新しいアバターは、ファイルを保存したフォルダーのチャットだけでなく、すべてのチャットで表示されます。画像はPNG、JPEG、WebP、GIF、AVIFのいずれかである必要があり、拡張子はバイト列から決まります。`/`、`\`、`..`を含むチャットIDでは、この呼び出しはエラーになります。

Engineは、パッケージが削除するまでこれらの画像を保持します。`api.media.removeChatAvatar(url)`はパッケージが保存した画像を削除し、すでにない場合は`false`を返します。それ以外の画像ではエラーになるので、パッケージがEngineの肖像や別のパッケージの画像を削除することはできません。どちらの呼び出しにも、`api.runtime.integrations.images.save`と同じく`storage`権限が必要です。

<a id="private-files"></a>

#### 非公開ファイル

`api.files.write(path, data, { private: true })`と`api.files.append(path, data, { private: true })`は、Marinaraを実行しているアカウントだけが読み書きできるファイル(モード`0600`)を残します。バックアップやチェックポイントに使います。`append`は、すでにあるファイルも非公開にします。このようなモードがないWindowsでは、ファイルにはデータフォルダーのほかの部分と同じアクセス権が付きます。

<a id="capability-api-1868-fastify-routes-on-web-routes"></a>

### Capability API 1.868: FastifyのルートからWebルートへ

古い方法である`registerPrivilegedRoutes`で追加したルートは、Fastifyが解析したボディとクエリーを読み、FastifyがJSONとして送るオブジェクトを返し、バックアップの`.zip`のようなボディのためにContent-Typeのパーサーを追加することもあります。1.868からは`api.registerRoutes`もこれらをすべて行います。Fastifyのルートの残りの部分を何に置き換えるかは、リストの後の表にまとめています。

- ハンドラーの2番目の引数には`query`と`body`も入ります。`query`はクエリー文字列で、Fastifyの`request.query`と同じく、複数回指定された名前は値の配列になります。`body`は解析済みのJSONボディ、または`text/plain`ボディのテキストで、Fastifyの`request.body`と同じです。それ以外のボディでは`undefined`です。ボディは引き続き`Request`にも入っています。
- ハンドラーは`Response`の代わりに任意の値を返せます。EngineはそれをJSONとしてステータス200で送り、`undefined`は空の200応答として送ります。別のステータスやヘッダーを使うときは`Response`を返してください。
- Engineにパーサーがない型のボディ(`application/zip`や`application/octet-stream`など)は、`415`応答にならず、読まれないままハンドラーに届きます。`request.arrayBuffer()`で読むか、`request.body`からストリームで読んでください。ボディにはルートの`bodyLimit`が適用されます。上限を超えて読むと`413`エラーで失敗し、ハンドラーがそのエラーを投げると、Engineがその応答を返します。古い方法で追加したルートは、このようなボディに引き続き`415`を返します。

これらの機能を使うには、バージョンの確認が必要です。1.868より前のEngineは`query`も`body`も渡さず、`Response`以外を返すハンドラーを失敗させ、ほかの型のボディを拒否します。そのため、これらに頼るパッケージは1.868を宣言するか、`api.runtime.capabilityApi`を確認してください。

| Fastifyのルート | `api.registerRoutes`用のルート |
| --- | --- |
| `request.body`、`request.query`、`request.params` | 2番目の引数の`body`、`query`、`params` |
| `request.headers["x-name"]` | `request.headers.get("x-name")` |
| オブジェクトを返す | 同じように返す |
| `reply.code(404).send(body)` | `return Response.json(body, { status: 404 })` |
| `reply.header(name, value)` | ハンドラーが返す`Response`の`headers` |
| ルートのオプションの`{ bodyLimit }` | ルートの`bodyLimit` |
| ルートのボディ用の`addContentTypeParser` | 不要(`Request`からボディを読む) |

```js
await api.registerRoutes(
  [
    {
      method: "POST",
      path: "/battle",
      handler: (_request, { body, query }) => startBattle(body.runId, query.timeZone),
    },
    {
      method: "POST",
      path: "/restore",
      bodyLimit: 512 * 1024 * 1024,
      handler: async (request) => {
        const archive = new Uint8Array(await request.arrayBuffer());
        if (archive.length === 0) return Response.json({ error: "Upload a backup archive." }, { status: 400 });
        return Response.json(await startRestore(archive), { status: 202 });
      },
    },
  ],
  { prefix: "/api/my-package" },
);
```

<a id="capability-api-1869-media-routes"></a>

### Capability API 1.869: メディアルート

`api.registerRoutes`のルートには、Marinaraのログインでサインインしたブラウザー、このコンピューター、または管理者シークレットが必要です。ページはAPI呼び出しに管理者シークレットを付けて送りますが、`<video>`、`<audio>`、`new Audio()`、`<img>`は、シークレットも、記憶された管理者アクセスに必要なCSRFヘッダーも送りません。そのため、管理者シークレットだけを入力したデバイスや、ログインを設定していない信頼済みネットワーク上では、そのようなルートが送るファイルに`403`応答が返ります。一方、Engine自身のアバター、ギャラリーの画像、動画はそこでも読み込まれます。

そのようなファイルを送る`GET`ルートに`media: true`を設定してください。するとルートには、`/api/avatars/file/<name>`などEngine自身のメディアファイルのルートと同じアクセスが適用されます。アプリを開けるデバイスならどれでも読み込めて、アプリを開けないデバイスはこれまでどおり拒否されます。このルートへの`HEAD`リクエストにも同じアクセスが適用されます。

```js
await api.registerRoutes(
  [
    {
      method: "GET",
      path: "/clips/:name",
      media: true,
      handler: (request, { params }) => api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
    },
  ],
  { prefix: "/api/my-package" },
);
```

- ページが読み込むファイルを送るルートにだけ使ってください。デバイスで開いたどのページからでも読み込めるので、ルートは何も変更してはいけません。
- ほかのメソッドのルートに`media: true`を付けると、`registerRoutes`がエラーを投げます。
- 同じEngineの実行中にパッケージが最初に`registerPrivilegedRoutes`で登録したパスは、Fastifyがルートの最初の登録のフックを保持するため、Engineが再起動するまで管理者の確認が続きます。
- パッケージは1.869を宣言する必要はありません。1.869より前のEngineは`media`を無視して管理者の確認を続けるので、ファイルはパッケージのほかのルートが動く場所でだけ読み込まれます。

<a id="capability-api-1885--agent-content-packs"></a>
### Capability API 1.885 – エージェントのコンテンツパック

公式エージェントのZIPでは、v2マニフェストで`contributions.contentPacks`を宣言できます。各項目には`id`、`name`、`required`、`bytes`（インデックスとファイルの合計）と`sha256`（インデックス）を指定します。通常のエージェントではこのフィールドを省略します。パックを使うエージェントでは、`capabilityApi`に`{"major":1,"minor":885}`またはそれ以降の1.xのバージョンを指定します。`contributions.contentPacks`を認識しないエンジンは、カタログ内のそのエージェントの項目全体を読み飛ばします。

パックIDは1文字以上48文字以内にします。半角英小文字と数字からなるまとまりをハイフン1つで区切ります（`city-art-2`）。パック名は空欄にせず、100文字以内で1行に収めます。SHA-256ハッシュは64桁の16進数で表し、英字は小文字にします。

Marinara-Agentsの対応するブランチに`artifacts/content-packs/<agent>/<sha256>/index.json`とファイルをまとめて公開します。インデックスの`files`に各ファイルの相対パス`path`、サイズ`bytes`、`sha256`を記載します。

パスは拡張子を含めて160文字以内にします。フォルダー名と拡張子を除くファイル名には、半角英数字、`_`、`-`だけを使います。フォルダーは`/`で区切ります。拡張子は小文字で書き、直前にピリオドを1つだけ付けます（`.json`、`.png`、`.jpg`、`.jpeg`、`.gif`、`.webp`）。

ルートの`index.json`はパックのインデックス用なので、ルートに置く素材には別の名前を付けます。サブフォルダー内の`cards/index.json`などは使用できます。少なくとも1つのファイルを記載し、各ファイルのバイト数には正の値を指定します。各`.json`ファイルには有効なJSONが必要です。画像の拡張子は実際の形式に合わせます。JPEGには`.jpg`と`.jpeg`のどちらも使えます。

エージェントが宣言できるパックは最大32個、合計1 GiBまでです。各パックには1ファイルあたり16 MiBまでのファイルを最大1,024個入れられます。インデックスは512 KiB以内、インデックスを含むパック全体は256 MiB以内に収めます。パックIDとインデックスのハッシュはそれぞれ重複しないようにします。ファイルパスは大文字と小文字を区別しなくても一意である必要があります。

インストール済みのファイルは`GET /api/capability-packages/:id/content-packs/:packId/assets/*`で読み取ります。未選択のパックには`404`が返ります。パックの更新時はエージェントの新しいバージョンを公開します。利用者は必須パックと選択済みの任意パックをまとめて確認します。

<a id="capability-api-1882-a-rulesets-choose-your-action-fights"></a>
### Capability API 1.883: 固定数のファイルに保存するパッケージのテーブル

`context.app.db._fileStore.registerTables(tables, { groupRows: true })`は、指定した各テーブルの行を、行ごとに1ファイルではなく32個のファイルに保存します。大きなテーブルはこのほうがずっと速く開けます。古いEngineは2番目の引数を無視して行ごとに1ファイルのままにするため、パッケージでバージョンを宣言する必要はありません。`groupRows`を使うパッケージは、コンピューターでもPromiseが返るため、必ず`registerTables`を`await`で待ってください。その場合、Engineは行を短い区切りで少しずつ読み込み、その間もリクエストに応答し続けます。

Engineは、このオプションを付けてテーブルを登録するときに、既存のテーブルをバックグラウンドで変換し、古い行のアーカイブを残します。Engineの実行中に更新されたパッケージは、次回のEngine起動時に変換されます。変換されたテーブルは、後のバージョンのパッケージがオプションを省いても変換されたままです。ストレージ形式14より古いEngineは、変換済みのデータでは起動を拒否します。`docs/development/file-storage.md`を参照してください。

### Capability API 1.882: ルールセットのChoose Your Action戦闘

ルールセット定義には`cya`を指定できます。これは、盤面のないターン制の方式、Choose Your Actionでの戦闘方法です。誰かが行動を選び、対象となった者が応じることができ、ルールセット独自のダイスを振って、ファイルの指定に従って結果を決めます。`cya`があり`combat`がないルールセットは、この方式で遊びます。`combat`もある場合は、選べる方式が1つ増えます。必須なのは`actions`、`health`、`foes`だけで、どの部分も特定のシステムには依存しません。

- `order`、`turn`: 誰がいつ行動するか(パーティーが先か、シートの数値順か)と、1ターンのメインアクションとボーナスアクションの数です。
- `actions`: 実行できる行動です。それぞれに`check`、許可する`answers`、`cost`、`extras`、勝ち・引き分け・負けの場合の結果があります。`answers`は、回避、反撃、遮蔽物への飛び込みなど、対象がその行動に応じてできることです。
- `compare`: 2つのロールを、結果の`bands`または`totals`で比較する方法です。
- `health`: `pool`を減らす被害(防具、重傷、瀕死を含む)、影響を伴う`boxes`への被害、または一定数の`steps`を要する危険です。
- `weapons`、`range`、`crowded`、`best`: シートの武器リストの意味、距離による射撃の難しさ、最も大きな被害を与える段階です。
- `spends`、`invoke`、`pool`、`concede`: ダイスを振ったあとにパーティーと敵が支払うものです。
- `dread`: クリーチャーを目にすることで払う代償と、精神が崩れるタイミングです。`breaks`は一度に一定量を失うことを表し、`limits`はカウンターが別のカウンターの一定割合まで上がるか、指定値まで下がったときの結果を表します。どちらも戦闘外でそのセーヴを判定するときに適用され、その発作はGame Masterに伝えられます。
- `zones`、`chase`、`places`、`conditions`、`ends`: 立ち位置、走り方、場所がもたらすもの、状態がロールに与える効果、カウンターが満杯または空になったときの意味です。
- `foes`: 物語が作る人物や物の`grades`と、パーティーの1人と比べた`threat`を持つ`creatures`です。

シート上の数値は`{ "skill": "dodge" }`のように記述します(`save`、`ability`、`derived`、`field`、`track`、`pool`も使えます)。敵は同じIDを自身の`numbers`から読み取り、そこでの`any`は個別に指定していないすべてのスキルとセーヴを表します。被害は、`1d10+db`や`margin`のように、ダイス、数値、語を足し合わせて記述し、語の意味は`amounts`で定義します。

キャラクターは、シート上の武器と、バッグ内にあり`weapons.known`に名前が登録されている武器で戦えます。

武器には装填する`ammo`を指定でき、弾薬はバッグから取り出します。戦闘開始時は、パーティーがその武器用に持つ弾薬を`shots`を上限として装填するため、誰も弾を持っていない銃は空です。`weapons.take`は倒れた仲間の武器を拾う行動で、`weapons.crossfire`は仲間と近接戦闘中の相手への射撃を難しくします。

`cya`を含む定義は、1.882より古い宣言ではインストール時に拒否されます。

### Capability API 1.880: シートの値を動かす判定

ダイスを振ることに代償が伴うシステムのために、ルールセットに指定できる3つの任意の項目です。

- `resolution.marks`: ロールの結果として、振ったキャラクターのシートに自動で書き込まれる内容です。それぞれ`on`(`always`、`success`、`failure`、`critical-success`、`critical-failure`、`complication`、`dark-highest`、`exact`)を持ち、特定の結果帯(`bands`)や一部の`skills`、`saves`、`abilities`に限定できます。1つの`track`または`pool`を、`amount`の分だけ`up`または`down`の方向に動かします。`amount`は、数値、ダイス、指定した数値から最大の出目を引いた値(`{ "lessHighest": 6 }`)、または`"stakes"`です。`"stakes"`の値は、Game Masterが判定に`stakes="1/1d6"`(成功時、失敗時の順)の形で書きます。
- `resolution.buys`: プレイヤーがトラックまたはプールから支払って購入できるものです。`dice`は、プールを振る判定方式で、ロールの前に購入します。`bonus`は、失敗したロールが成功になるのに必要な回数だけ、`most`を上限として加えます。それでも成功にできない場合は、何も支払いません。`reroll`は、失敗した判定を振り直します。Game Masterは判定に`buy="id"`と書きます。
- 普通のトラックの`atMax`と`atMin`: 連動して動かすほかのトラック、設定するライブステート、トラックが戻る先の値(`resets`)、Game Masterに伝える文章です。

このとき記録には`bought="…"`と`marked="…"`が付き、Game Masterはどちらについてもシートコマンドを書きません。これらのいずれかを含む定義は、1.880より古い宣言ではインストール時に拒否されます。

### Capability API 1.879: 空いている手、距離で解ける拘束、行動枠の下限

- `combat.contests`の対抗判定に、アイテムスロットの空きを必要とする条件(`freeSlot`)を指定できます。空きがなければ、その対抗判定は選べません。
- 対抗判定で付与した状態を、その状態を持つ者が勝者から一定の距離を超えて離れたときに終了させられます(`onWin.applies[].endsAway`)。
- 遭遇の行動枠に`combat.threat.budget.floor`を指定し、戦闘の価値が行動枠のどの割合以上になるべきかを設定できます。その割合に達するまで、作り出した相手の段階を1つずつ上げます。
- これらのキーには、このバージョンが必要です。1.879より前のEngineはこれらを含むルールセットを拒否するため、いずれかを使うルールセットは1.879を宣言します。権限は不要です。

### Capability API 1.877: スマートフォン用のサーバーファイル

スマートフォンアプリ（#11270）は、NodeなしでEngineを自分のWebビューの中で動かします。そこではパッケージの`server.mjs`を読み込めません。Webビューには`node_modules`がなく、Webビュー自身の`await`を使うコードは、Engineが追跡しているチャットのロックやストレージのトランザクションを失うからです。そこでパッケージは、同じサーバーのスマートフォン用のビルドをもう1つ用意し、`entrypoints.phoneServer`にその名前を書きます:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 877 },
  "entrypoints": { "server": "server.mjs", "phoneServer": "phone-server.js" }
}
```

- スマートフォン用のファイルは、ほかのファイルと同じくサイズとSHA-256とともに`files`に載せます。`entrypoints.server`も必要です。
- コンピューターやTermuxのNodeで動くEngineは、このファイルを検証しますが、読み込むことはありません。スマートフォンアプリもすべてのファイルを検証し、`server`の代わりにスマートフォン用のファイルを実行します。
- スマートフォンアプリでは、`server`があり`phoneServer`がないパッケージは、インストールされたままオフになります。データとバージョンは残ります。
- このキーにはバージョンの宣言が必要です。1.877より前のEngineはこのキーのあるマニフェストを拒否するので、キーを持つパッケージは1.877を宣言します。

#### スマートフォン用のファイルをビルドする

Engine自身のツールを使い、パッケージをインストール済み（`pnpm install`）のEngineのチェックアウトからビルドします。コマンドとして使う場合:

```bash
node scripts/build-package-phone-server.mjs path/to/server.mjs --out path/to/phone-server.js
```

パッケージのビルドスクリプトから使う場合は、`entry`以外のオプションはすべてesbuildに渡されます:

```js
const { buildPackagePhoneServer } = await import(`${engineRoot}/scripts/build-package-phone-server.mjs`);
const { text } = await buildPackagePhoneServer({ entry: "src/server.ts" });
```

ツールは、`zod`など、サーバーがインポートするものをファイルにバンドルします。スマートフォンで実行できないものが見つかると失敗し、見つかったものをそれぞれ含むファイルとともに一覧で示します:

- `node:net`のように、スマートフォンに対応するものがないNodeのモジュール、または`node:os`の`cpus`のように、スマートフォン側にない関数
- `sharp`のように、Nodeそのものを必要とするパッケージ
- ビルドから見えないものの`import()`や`require()`
- 関数の外にある`await`

`require()`が返すものから読み取った関数や、`__dirname`のようにCommonJSのファイルだけにある名前は確認しません。これらはパッケージの実行時に失敗します。

#### スマートフォンでサーバーが使えるもの

- `activate(context)`には、コンピューターと同じ`api`が渡されます。`context.app`はEngine自身のルーターで、Engineが使うFastifyの呼び出しを受け付けますが、Fastifyそのものではありません。`context.dataDir`はアプリのストレージ内のパスです。
- `async_hooks`、`crypto`、`fs`、`fs/promises`、`os`、`path`、`stream`、`stream/promises`、`string_decoder`、`url`、`util`、`zlib`には、Engineがスマートフォンで使う関数と、パッケージだけが呼び出すいくつかの関数があります。`AsyncLocalStorage`には`run`、`exit`、`getStore`、`AsyncResource`には`runInAsyncScope`と`bind`、`zlib`には`deflateSync`と`inflateSync`があります。
- `node:os`の`homedir()`は`/`を返します。このフォルダーにはアプリのファイルがなく、ファイルを置くこともできません。そこでの読み取りは、コンピューターにないファイルと同じように`ENOENT`で失敗し、書き込みは`EROFS`で失敗します。
- `import.meta.url`は、インストールされたファイルの中の`server`のアドレスになります。そこから組み立てたパスで、サーバーの隣にあるファイルが見つかります。
- チャットのロックや`AsyncLocalStorage`の値など、サーバーが1回の呼び出しのために保持するものは、`await`、Promise、タイマーをまたいで残ります。`ReadableStream`の`pull`やイベントリスナーのように、Webビュー自身が呼び出すコールバックには渡されません。そこで、同じ呼び出しがロックしたチャットの処理を待たないでください。互いに待ち続けてしまいます。
- ファイルは`node:fs/promises`か`api.files`で読み取ってください。スマートフォンはストレージを非同期でしか読めないので、`readFileSync`はエラーを投げます。
- `fetch`は、コンピューターと同じように、`http://127.0.0.1`または`http://localhost`でEngine自身のAPIに届きます。ポートは`process.env.PORT`の値で、設定されていないときは7860です。リクエストにはアプリ自身が応答し、コンピューターと同じように確認するので、同じヘッダーを送ってください。ルートが受け取ったリクエストからポートを取らないでください。スマートフォンでは、それはEngineが応答するポートではありません。
- Engineが自身のアドレスで応答するのは、起動が終わってからです。Engineの起動中に`activate`で送ったリクエストは、そこで失敗します。
- そのほかのアドレスには、`fetch`はアプリを通して届きます。
- `context.app.db._fileStore.registerTables(tables)`は`await`で待ってください。スマートフォンではPromiseを返し、先にテーブルのファイルを読み取るため、Promiseが解決するまでそのテーブルへのクエリーは失敗します。コンピューターでは、呼び出しから戻る前にテーブルを登録します。ただし、パッケージが`groupRows`を渡す場合は除きます(Capability API 1.883を参照)。
- `api.files.adoptLegacyFolder`は、コンピューターのプロファイルやバックアップと一緒に届いた古いフォルダーをコピーします。スマートフォンのストレージはファイルの日時を自分で設定するので、各コピーの日時は元のファイルのものではなく、コピーした時刻になります。

<a id="compatibility-migration"></a>

## 互換性のための移行

アップデート後の初回起動時には、次のように動作します:

- カスタムエージェントには手を加えません
- そのインストール環境で見えていた従来の組み込みエージェントは、すべてインストール済みとして記録します
- マップ、Conversationの通話、Conversationのゲームは、これまでと同じように使えます
- チャットごとの既存の設定、スナップショット、ゲームの状態、通話履歴、エージェントの記憶はそのまま残ります
- 移行処理は何度実行しても同じ結果になり、従来の利用可否の情報がすべて確実に保存されてから完了を記録します

従来のパッケージのアーティファクトは、移行元として公式カタログから引き続き入手できます。新規インストールでは、実際にインストールするまで表示も有効化もされません。

## アンインストール

アンインストールすると、アクティブなチャットの選択からパッケージが外れ、そのエージェントの設定とダウンロード済みの実行ファイルが削除され、必要な場合は再起動時にランタイムが切り離されます。過去のチャット、メッセージ、マップのスナップショット、通話の要約、終了したゲームの記録は引き続き読めるので、パッケージを削除しても作ったものが失われることはありません。過去のドメインデータそのものを消す操作は、明示的に行う別の操作です。

アンインストールには必ず確認が入ります。影響を受けるチャットは、履歴を壊すことなく通常の基本画面に戻ります。

## カタログの画面

**Agents**(エージェント)パネルには、CharactersパネルとPersonasパネルにあってCard browserを開く`Download`ボタンと同じ位置づけの、`Agent organizer`という操作があります。これを開くと全画面のレスポンシブなライブラリーが表示され、検索、パッケージの種類、互換性の情報、インストールとアップデートの状態、権限、必要な容量、ドキュメント、アンインストールの操作を利用できます。

デスクトップでは、ストアのページの横に、検索、モードフィルター、各セクションを備えたサイドバーを表示します。モバイルでは、ページの上に検索、モードフィルター、セクションのチップを表示します。エージェントのページは一覧を置き換える形で開き、戻る操作を明示し、指で押せる大きさの操作を用意します。空、オフライン、非対応、ダウンロード破損、インストール中断、アップデート、ロールバック、再起動が必要という各状態は、いずれも完全に対応しています。

## 分離完了の判定基準

分離が完了したと言えるのは、次の条件がすべて満たされたときだけです。本番用のクライアントとサーバーの基本バンドルにパッケージの実装が含まれていないこと、新規インストールではパッケージをダウンロードしないと有効化できないこと、アップデートしたインストール環境では引き続き利用できること、そしてパッケージのインストール、アップデート、アンインストールが、デスクトップ、モバイル、Termux互換のファイルシステムで問題なく通ることです。

### Capability API 1.30: 負傷トラック、判定への消費、負傷トラックを使う戦闘

ルールセットの`live.tracks`項目に`levels`と`kinds`を宣言すると、範囲付き整数ではなく負傷トラックになります。名前とペナルティを持つマスが縦に並び、キャラクターの現在の負傷に印を付けます。`levels`は良い状態から悪い状態の順に1～16段階で、各段階は`label`と整数の`penalty`です。`kinds`は受けられる負傷を1～6種類定め、それぞれ`id`、短い`label`、異なる`severity`を持ちます。両者は組で、印を置く場所がないため`levels`なしの`kinds`は拒否されます。`resolution.penaltyFrom`は全ロールに適用するペナルティのトラックを指定します。`dice-pool`では`pool.min`を下回らない範囲でダイスを減らし、`dice-sum`では固定修正値となります。

1.30では次の機能も追加され、どれか1つでも同梱するパッケージは1.30を宣言します。

- `combat.health`はプールの代わりに負傷トラックを指定できます。その場合`combat.damageKinds`が各ダメージ種別の印を指定します。`default`、任意の`byType`マップ、`marks`からなり、`marks`は命中1撃で1マスの`per-blow`、またはダメージロールの値を負傷段階として数える`per-point`です。負傷トラックでは`damageKinds`が必須、プールでは禁止です。
- `resolution.spend`(`dice-pool`だけ)は、判定に消費できるプール、1回の支払額、得るものが`successes`か`dice`か、1ロールの上限`perCheck`を定めます。
- カタログ項目の`mechanics.check`は、キャラクターが実際に選んだものが判定に与える効果を定めます。`reroll`(`upTo`と`once`または`until`)、`dice`、`successes`、`threshold`があり、これもプール方式専用です。

```json
{
  "capabilityApi": { "major": 1, "minor": 30 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

負傷トラックの長さは段階数なので、`min`は0、`max`は`levels.length`です。異なる値のファイルは黙って修正せず拒否します。`resolution.penaltyFrom`が指す先は負傷トラックでなければなりません。普通のトラックには適用するペナルティがないためです。

1.20～1.28と同じ理由でバージョンの宣言が必要です。`levels`、`kinds`、`penaltyFrom`、`damageKinds`、`resolution.spend`、`mechanics.check`を読めないEngineはルールセットファイル全体を拒否します。インストールは検証済みの`ruleset.json`のバイト列を読み、古い宣言のパッケージを拒否します。トラックが普通の数値、体力がプールで、判定への消費を宣言しないルールセットには変化がありません。

### Capability API 1.29: ルールセットの戦闘で1ターンにできること

`combat`ブロックと戦闘が読むカタログ項目に、5つの任意機能を追加します。

- 1撃は最初のダメージに加え、最大3つの追加ダメージを持てます。カタログ項目の`mechanics.plus`とクリーチャー行動の`damage.plus`は、それぞれ`{ dice?, flat?, type?, save?: { save,
difficulty?, onSuccess: "none" | "half" } }`です。独立してロールし種別を持ち、クリティカルで個別に倍増し、対象が個別にセーヴします。それでも集中維持と倒れる判定は1撃全体につき各1回です。
- `combat.attacks[].strikes`は、そのリストの行動枠1回の消費で得る攻撃数を表す値参照です。残りはターン終了まで保持され、残りがある間はそのリストの全行で行動枠を消費しません。
- `mechanics.free`は行動枠を消費せず、`mechanics.gives`はこのターンだけ枠を返し(受け取る側の上限まで)、`mechanics.standard`は所持者が別の枠で名前付きの標準行動を買えるようにします。`gives`か`standard`を宣言する`utility`項目は、除外せず選択肢に表示します。
- 新しい項目種別`rider`とクリーチャー独自の`riders`は、ターンまたはラウンド内の最初の条件を満たす命中に追加ダメージを与えます。自動的に適用され、メニューには出ません。
- 限定された状態効果の一覧に`own-saves-advantage`、`own-saves-disadvantage`、`resist-all`、`cannot-target-source`、`cannot-approach-source`が加わります。状態は対象のセーヴを`saves`で限定し、`whileSourceInSight`で付与者が見える間だけ有効にし、`endsWhenSourceDown`で付与者が倒れると終了できます。

```json
{
  "capabilityApi": { "major": 1, "minor": 29 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

1.20～1.28と同じ理由でバージョンの宣言が必要です。これらのキーを読めないEngineは、ルールセット全体、またはキーを持つカタログファイル全体を拒否します。そのためインストールは`ruleset.json`と宣言されたすべての`catalogs/<id>.json`の検証済みバイト列を読み、古い宣言ならどちらも拒否します。権限は不要で、何も宣言しないルールセットは変わりません。

### Capability API 1.28: 盤面上のルールセット戦闘

ルールセットの`combat`ブロックは、戦場の1マスに相当する独自距離を`distance: { label, perCell }`で指定でき、それによって初めて戦闘が位置を持てます。加えて、`ranged`は通常射程を超えた射撃や敵が隣のマスにいる場合の射撃へのペナルティ、`cover`は攻撃の判定先となる防御への遮蔽の加算、`opportunity`は離れる相手への攻撃に使う行動枠を定めます。攻撃リストは`reach`と`range`を自身の列から読むか、全行共通の値で指定できます。クリーチャー行動の`range`は数値だけでなく`{ "normal": 30, "long": 120 }`でも指定できます。

```json
{
  "capabilityApi": { "major": 1, "minor": 28 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

`distance`なしで`ranged`、`cover`、`opportunity`、武器の間合いまたは射程を宣言したルールセットはインポート時に拒否されます。測るためのマスがなければ意味がないためです。盤面はタクティカル戦闘自身の生成器、地形、配置を使い、この段階で別の戦場モデルや権限を追加しません。

1.20～1.27と同じ理由でバージョンの宣言が必要です。これらのキーを読めないEngineはルールセット全体、または射程が組になったクリーチャーを含むカタログ全体を拒否します。そのためインストールは`ruleset.json`と宣言されたすべての`catalogs/<id>.json`の検証済みバイト列を読み、古い宣言ならどちらも拒否します。距離を宣言しないルールセットは変わりません。

### Capability API 1.27: ルールセットのクリーチャー図鑑

ルールセットのカタログは`"holds": "creatures"`を宣言し、シートの行の代わりにクリーチャーの能力データを持てます。`combat`ブロックが宣言する数値で記述します。体力は固定値または開戦時に振るダイスで、防御、イニシアチブ修正値、シートIDによる能力値とセーヴ修正値、抵抗・弱点・無効化するダメージ種別、決して受けない状態、脅威段階、GMへ見せる特徴を指定します。行動は命中、セーヴ要求、状態付与、回数制限、再充填ロール、1つの行動枠でブロック内の他の行動を順に解決するもの、自身の特殊ポイントで買うものに対応します。

```json
{
  "capabilityApi": { "major": 1, "minor": 27 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/beasts.json"] } }
}
```

クリーチャーのカタログは`feeds`を宣言せず、シート編集の選択画面にも出ません。読むのはシートではなく戦闘です。戦闘ディレクターの`ruleset`スタイルが、インストール済みルールセットの`combat`と図鑑をそのまま使うため、独自のCapability APIレベルは不要です。

1.20～1.26と同じ理由でバージョンの宣言が必要です。`holds`や項目の`creature`を読めないEngineはルールセット全体、またはそれを含むカタログ全体を拒否します。そのためインストールは`ruleset.json`と宣言されたすべての`catalogs/<id>.json`の検証済みバイト列を読み、古い宣言ならどちらも拒否します。権限は不要で、図鑑のないルールセットは変わりません。

<a id="capability-api-126-ruleset-combat"></a>

### Capability API 1.26: ルールセットの戦闘

ルールセットは、任意でトップレベルの`combat`ブロックを持てます。これは、戦闘をそのルールセット自身の数値でどう解決するかを示すものです。何を何に対して振るか、行動枠の仕組み、シートのどの一覧が攻撃でどれが能力か、状態が何をするか、精神集中、HPがゼロになったキャラクターに何が起きるか、持っているダメージ種別、敵を選ぶときの強さの尺度を記述します。同じリリースで、カタログの項目の`mechanics`でも、対象の数、必ず命中すること、与える状態、付与する一時的なポイント、シートに応じた成長、消費する予算を記述できるようになりました。

```json
{
  "capabilityApi": { "major": 1, "minor": 26 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

戦闘ディレクターが有効で`combat`を宣言するゲームは、戦闘画面でこのブロックに従って戦います。持たないルールセットは従来どおり、`battle`ブロックまたはプレイヤーのClassicかTacticalの設定を使います。

1.20から1.25と同じ理由でバージョンの宣言が必要です。`combat`や新しい`mechanics`キーを読めないEngineはルールセット全体、またはそれを含むカタログ全体を拒否します。そのためインストールは`ruleset.json`と宣言されたすべての`catalogs/<id>.json`の検証済みバイト列を読み、古い宣言ならどちらも拒否します。権限は不要で、どちらも持たないルールセットは変わりません。

### Capability API 1.25: レイヤーと世界指示

ルールセットは、トップレベルの任意の`layers`配列で、Low magicやHard winterなどの名前付きバリエーションを宣言できます。プレイヤーがゲーム作成時に有効にし、そのゲームの固定情報として全期間保持します。同じリリースでは、基本の`gm`ブロックに任意の`worldGuidance`文字列も追加されます。世界生成はセットアップ時に一度読み、舞台をパーティーが使うルールに合わせます。

```json
{
  "capabilityApi": { "major": 1, "minor": 25 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

レイヤーで使える効果は決まっており、どれも選択肢の削除かテキストの追記です。ルールセットの指示の後に案内を加え、enumフィールドから値を取り除き、同じ判定種別の難易度表へ置き換え、シート編集の選択画面からカタログ項目を隠します。1.64以降はルールセットの通貨から硬貨を取り除くこともでき、1.813以降は市場から売り手や商品を外したり、戦利品表を置き換えたりすることもできます。新しい項目は追加しないため、どのレイヤーを選んでもシートは読み取れます。パッケージコードも追加のモデル呼び出しもありません。レイヤーを宣言できるのはルールセット自身のファイルだけです。

1.20～1.24と同じ理由でバージョンの宣言が必要です。`layers`か`gm.worldGuidance`を知らないEngineはルールセット全体を拒否するため、インストールは`ruleset.json`の検証済みバイト列を読み、古い宣言ならどちらも拒否します。権限は不要で、どちらも持たないルールセットは変わりません。

### Capability API 1.24: ダイスプールの判定方式

ルールセットの`resolution`では、`"dice-sum"`の代わりに`"kind": "dice-pool"`を宣言できます。この場合、判定ではキャラクターシート自身が持つ数だけダイスを振り、目標値に達したダイスの数を数えます。任意で、2つ分に数える出目、爆発する出目、成功を打ち消す出目、大失敗、卓越した成功、そしてGame Masterが1回の判定のために加えたり除いたりできる状況ダイスの範囲を指定できます。

```json
{
  "capabilityApi": { "major": 1, "minor": 24 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

シートの形式は変わりません。`dice-sum`で出目に加える値が、ここではダイスの数になります。そのため、この判定方式によって新しいシートの語彙、エディターのスロット、パッケージのコードが加わることはありません。

1.20から1.23と同じ理由で、これはバージョンの宣言が必要です。`dice-sum`しか知らないEngineはルールセットのファイル全体を拒否するため、インストール時には`ruleset.json`の検証済みのバイト列を読み、より古い宣言での`dice-pool`の判定方式を拒否します。権限は不要で、ダイスを合計するルールセットには変更はありません。

### Capability API 1.23: カタログ値の連動

カタログの項目の行には、任意で`scaled`マップを持たせられます。これは、その行自身の数値列のうち最大4つについて、プレイヤーが入力する代わりにルールセットが値を計算するものです。それぞれは任意の段階表を伴う通常の値参照なので、形式に新しい算術を覚えさせなくても、クラスのリソースをレベルに、特徴の使用回数を能力値に連動させられます。

```json
{
  "capabilityApi": { "major": 1, "minor": 23 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

値を計算するのはシートを編集したときだけで、読み取るときには計算しません。そのため、ライブの状態、Game Masterのプロンプトブロック、戦闘への橋渡しは、いずれも保存された数値を読み続けます。

連動する行は、`ruleset.json`の中にも`catalogs/<id>.json`アセットの中にも置けます。マニフェストは両方のファイルをアセットとして宣言しますが、その中のキーは示せません。そのためインストール時には両方の検証済みのバイト列を読み、1.23より古い宣言での`scaled`キーを拒否します。1.21での`catalogs`や1.22での`battle`とまったく同じ扱いです。いずれにしても、古いEngineの厳密なスキーマは、それを含むファイルを拒否します。権限は不要で、カタログに`scaled`値を含まないルールセットには変更はありません。

同じリリースで`[sheet: op="use" name="..."]`コマンドも追加されました。これは、カタログの項目の`mechanics.cost`と、その項目が書き込んだすべての行プールの1回分を支払います。宣言は不要です。Engineがすでに提供しているカタログを読むだけだからです。

### Capability API 1.22: battleブロック

ルールセットは、任意の`battle`ブロックを持てます。これは、戦闘でキャラクターシートの数値を使えるようにするものです。HPにあたるライブのプール、MPになる任意のプール、呪文スロットになるプール、そしてカタログの印が付いた行がEngine自身の`CombatSkill`になるシートの一覧を指定します。戦闘が終わると、消費したHP、エネルギー、スロットが、プレイヤー自身のボタンと同じシート操作で書き戻されます。

```json
{
  "capabilityApi": { "major": 1, "minor": 22 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

これは戦闘のアダプターではありません。ダメージの計算はEngineのものであり、カタログの項目にある`attackRoll`、`save`、`concentration`、`perCostStep`はこのブロックでは使いません。ルールに忠実な処理は、ルールセットの`combat`ブロックの役目です([Capability API 1.26](#capability-api-126-ruleset-combat))。`coverage.combat`は独自の意味を保ち、橋渡しがそれを読むことはありません。

このブロックはマニフェストからは見えない`ruleset.json`の中にあるため、インストール時には検証済みのバイト列を読み、1.22より古い宣言での`battle`キーを拒否します。1.21での`catalogs`とまったく同じ扱いです。いずれにしても、古いEngineの厳密なスキーマはルールセットのファイル全体を拒否します。権限は不要で、`battle`ブロックを含まないルールセットには変更はありません。

### Capability API 1.21: ルールセットのカタログ

ルールセットは**カタログ**を同梱できます。カタログとは、用意された項目(呪文、クラスの特徴、装備)を名前ごとにまとめたもので、シートエディターが選択画面に表示します。そのため、プレイヤーは一覧を1行ずつ入力しなくて済みます。ヘッダーは`ruleset.json`の`catalogs`に置き、項目はそのヘッダーの中に直接書くか、カタログごとに1ファイルの専用の予約アセットに置きます。

```json
{
  "capabilityApi": { "major": 1, "minor": 21 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } },
  "files": [
    { "path": "ruleset.json", "sha256": "<sha256>", "bytes": 25767 },
    { "path": "catalogs/spells.json", "sha256": "<sha256>", "bytes": 418204 }
  ]
}
```

`catalogs/<id>.json`は予約されたアセットの種類です。ファイル名はカタログ自身のIDなので、Engineはルールセットだけからファイルを見つけられ、どのカタログもほかのカタログのファイルを指定できません。カタログのアセットは、ほかのすべての宣言済みアセットと同じく`files[]`でハッシュを固定され、それを宣言する`ruleset.json`と一緒にしか同梱されません。また、宣言サイズが2 MBを超える場合は、読み込む前に拒否されます(Capability API 1.340より前は1 MB。1 MBを超えるカタログファイルを持つパッケージは1.340を宣言します)。内容は、インラインの項目と同じ検査を同じシートに対して受けるため、カタログがシートに収まらない行を書き込むことはありません。1つのルールセットにつきカタログは12個まで、1つのカタログにつき項目は2000件までです。

クライアントは、選択画面が開いたときにだけ、`GET /api/capability-packages/rulesets/catalog?rulesetId=&catalogId=&version=`でカタログを取得します。インストール済みのルールセットの一覧はシートエディターを開くたびに読み込まれるため、インラインの項目は含めず、件数だけを含めます。カタログの文章がプロンプトに入ることはありません。Game Masterに見えるのは、引き続き`gm.sheetSummary`が指定するものだけなので、カタログはトークンを消費しません。

1.20と同じく、これはバージョンの宣言が必要です。カタログはマニフェストではなくルールセットのファイルの中にあるため、インストール時の検査は2段階で行います。`catalogs/<id>.json`アセットを宣言するには1.21が必要です。また、`catalogs`キーを含む`ruleset.json`は、マニフェストの宣言がそれより低い場合、インストール時に拒否されます。いずれにしても、古いEngineの厳密なスキーマはルールセットのファイル全体を拒否するためです。これまでと同じく、権限は不要です。

### Capability API 1.20: Game modeのルールセット

ルールセットとは、ゲームのルールを検証済みのデータとして表したものです。Engineがすでに実装している判定方式、限られた基本要素の組み合わせで宣言するキャラクターシート、休息、Game Masterのプロンプト向けの指示から成ります。パッケージはこれを予約されたファイル名のアセット`ruleset.json`として同梱し、`gm-verbs.json`とまったく同じく決まった名前で見つけられます。`contributions.assets.paths`に記載し、`files[]`でハッシュを固定します。

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 20 },
  "id": "ruleset-5e-2014",
  "kind": ["ruleset"],
  "permissions": [],
  "entrypoints": {},
  "contributions": { "assets": { "paths": ["ruleset.json"] } },
  "files": [{ "path": "ruleset.json", "sha256": "<sha256 of the file>", "bytes": 25767 }]
}
```

この例は、ルールセットに関係するキーだけを示しています。マニフェストの通常のフィールド(`name`、`version`、`description`、`engine`、`builtAgainst`)は引き続き必須です。

ルールセットのパッケージには、権限も、サーバーやクライアントのエントリーポイントも、エージェントも必要ありません。種類とアセットは一対です。種類が`ruleset`のパッケージは`ruleset.json`を記載する必要があり、`ruleset.json`を記載するパッケージはその種類を宣言する必要があります。そのため、パッケージは別の種類としてルールセットを配布できません。ファイルの中で実行されるものは何もありません。式の文字列はなく、どの判定方式でも表せない仕組みは、ルールセットでできることではなく、判定方式を追加するEngineの変更になります。形式は作者向けガイドの[`writing-rulesets.md`](../extending/writing-rulesets.md)に、それを読み取るコードは[Game modeのアーキテクチャー](game-mode-architecture.md)に記載されています。

これはバージョンの宣言が必要です。ルールセットのパッケージは、それを読めないEngineでは何もしないため、`ruleset.json`を記載するマニフェストはCapability API 1.20を宣言する必要があり、古いEngineはインストールをきれいに拒否します。

Engineは、宣言サイズが512 KBを超えるアセットを読み込む前に拒否します(Capability API 1.340より前は256 KB。ルールセットが256 KBを超えるパッケージは1.340を宣言します)。さらに、インストール時のハッシュに対して再検証し、厳密な共有スキーマ(`packages/shared/src/schemas/ruleset.schema.ts`)で検証します。使えないファイルは、パッケージ名と最初のいくつかの`path: message`の問題を示すログ1行とともに除外されます。同じルールセットIDを宣言する2つのパッケージは、パッケージIDの順で最初のものに解決され、もう一方はログとともに除外されます。`engine-legacy`と`traditional`はEngineが所有するIDで、ファイルが名乗ることはできません。

ゲームは、作成時に一度だけ`chat.metadata.gameRuleset`としてルールセットを固定します。固定がなければ、これまでどおりEngine自身のルールを使います。インストールで守れない固定(パッケージがない、またはインストール済みの定義が固定したバージョンより古い)は利用できないものとして報告され、別のルールセットとして解釈し直されることは決してありません。固定はルールセットIDと、それを提供したパッケージの両方で照合されるため、同じIDを名乗る別のパッケージが既存のゲームを引き継ぐことはありません。

### Capability API 1.73: アバターエージェント

2つのアバターエージェント、`2d-avatars`(PNGTuberのスプライトとメッシュアバター)と`3d-avatars`(VRMモデル)は、Engineがホストします。パッケージに含まれるものは少なく、それぞれエージェント定義1つ、デフォルトのプロンプト、ロケール、カタログの項目だけを持ちます。それ以外はすべてEngineが持ちます。`DATA_DIR/avatar-models/`の下にある所有者ごとのストレージ、インポート、遅延読み込みされるレンダラー、各エージェントのエージェントエディターのページでのセットアップ、ストリームディレクター、表情分類器、生成ルートです。共有コントラクトは`packages/shared/src/types/avatars.ts`(スキーマは`schemas/avatars.schema.ts`)で、クライアント側の半分は`packages/client/src/features/avatars/contract.ts`です。ユーザーガイドは[`docs/agents/avatars.md`](../agents/avatars.md)です。

新しいマニフェストのフィールドはありません。アバターのパッケージはスキーマバージョン2とCapability API 1.73を宣言します。そのため、これらのサーフェスを持たないEngineは、何も表示しないエージェントを一覧に出す代わりにインストールを拒否します。2つのパッケージはどちらも公式カタログにあります。2Dエージェントの生成プロンプトは、`defaultSettings`内の`avatarGenerationTemplates`というプロンプトテンプレートのコレクションとして提供され、IDは`AVATAR_PROMPT_TEMPLATE_IDS`にあります。エージェントエディターは、ほかの組み込みテンプレートのコレクションと同じようにこれらを統合し、リセットします。

### Capability API 1.72: Experienceのマップパック

Gameウィザードでセットアップする`game-surface`パッケージ(`gameSurface.setup`、1.18)は、スキーマバージョン2とCapability API 1.72でマップパックを同梱できます。マップパックは、独自の舞台設定キット、そのキットで作った既製の世界、独自のタイルパックから成ります。それぞれはGame modeとPixelforgeがすでに読み書きしている共有ファイル(`.worldkit.json`、`.world.json`ファイル、`.tilepack.json`)であり、同時に、宣言されハッシュを固定されたアセットでもあります。

```json
{
  "gameSurface": {
    "setup": {},
    "mapPack": {
      "kit": "map/riverlands.worldkit.json",
      "worlds": ["map/upriver.world.json", "map/downriver.world.json"],
      "tiles": "map/riverlands.tilepack.json"
    }
  },
  "assets": {
    "paths": [
      "map/riverlands.worldkit.json",
      "map/upriver.world.json",
      "map/downriver.world.json",
      "map/riverlands.tilepack.json"
    ]
  }
}
```

`worlds`(最大32個)と`tiles`は任意です。ワールドファイルには、その世界のストーリースクリプトを含められ、マップの一部として一緒に同梱されます。バージョン2のワールドファイルには、作られたときのままの世界である`snapshot`も含まれます。その後に世界ジェネレーターが変わったEngineは、作られたときのままの世界をそこから読み込むため、パックはEngineのアップデートをまたいでも動き続けます。ファイルは、ゲームやライブラリーの世界の**Download**(または`GET /api/game/:chatId/world/file`)で書き出してください。書き出したファイルにはこれが含まれます。パックのファイルは最大8 MBで、これはEngineが読む共有ファイルの最大サイズです(タイルパックにはそれより小さい独自の上限があります)。そのため、ファイルがそれより大きい世界(非常に大きな世界のスナップショット)はパックに同梱できません。ストーリーで`intro`を設定している世界には、Capability API 1.339が必要です([導入メッセージ](writing-story-scripts.md#the-intro-message)を参照)。`tiles`には画像のタイルパック(タイルパックのバージョン2: セルのグリッド上に並べたPNGのシートで、複数のセルにまたがるスプライトを含む)も指定でき、その場合はCapability API 1.80が必要です。Engineは、パッケージのバージョンごとに1回だけそのシートをデコードして検査します。Experienceがオンのとき、新しいゲームはパックのキットに固定されます。パックが世界を同梱している場合、プレイヤーはそのうちの1つ(ストーリーを含む)を選び、ほかの世界を作ることはできません。Experienceをオフにすると、プレイヤー自身の選択に戻ります。`POST /api/game/create`も、ゲームを同じ固定に従わせます。ゲームはほかのゲームと同じくキットと世界を保持するため、パッケージを削除してもプレイを続けられ、パッケージがインストールされているあいだは、パックのタイルでオーバーワールドと町を描きます。

Engineは、検証済みのアセットの経路(宣言サイズはそれぞれ最大8 MB、ハッシュを再確認)を通してファイルを読み、共有ファイルと同じ方法で検査します。ファイルが読み取れない場合、世界が別のキットで作られていたりキットに合わなかったりする場合、またはバイト列がインストールされたものと一致しない場合は、理由とともにパック全体が拒否されます。その場合、Experienceはゲームを開始できません。ルールセットがマップパックの一部になることはありません。独自のルールが必要なExperienceは、別のルールセットのパッケージを同梱します。

#### Capability API 1.344: クリーチャーパック

`mapPack.creatures`には最大8個の`.creaturepack.json`ファイルを列挙します。それぞれ宣言済みのアセットで、ライブラリーがクリーチャーパックを読むときと同じ方法で読み取り、検査します。Experienceのゲームでは、すべての戦闘で、まずこの順にパックからクリーチャーのアートを探し、その後でライブラリーで選んだクリーチャーパックから探します。

#### Capability API 1.345: 音楽

1.345以降、パッケージのアセットに音声を含められます。`.ogg`、`.mp3`、`.wav`に対応し、それぞれ最大16 MBです。`mapPack.music`でExperienceの曲と再生タイミングを指定します。

```json
"music": {
  "tracks": [
    { "id": "valley", "path": "music/valley.ogg", "title": "The Held Valley" },
    { "id": "town", "path": "music/thrushwick.ogg" },
    { "id": "fight", "path": "music/fight.ogg" }
  ],
  "default": "valley",
  "combat": "fight",
  "places": [{ "place": "p3", "track": "town" }]
}
```

各曲も宣言済みのアセットで、指定する曲IDはすべて`tracks`のいずれかです。`places`の場所は、パックの世界のいずれかにある場所をIDで指定します。戦闘外では、その場所の曲、なければその場所を含む最も近い場所の曲、それもなければ`default`を再生します。戦闘中は`combat`です。ストーリーの`music`アクション([Game modeのストーリースクリプトの作成](writing-story-scripts.md)を参照)は、そのアクションが終わるまで、これらすべてに優先して曲の1つを流します。どれもなければEngine自身の音楽を再生します。プレイヤーが自分で音楽ソース(Music DJ、Spotify)を選んでいる場合は、そちらが流れます。プレイヤーの選択は常に優先されます。

#### Capability API 1.346: 人物

`mapPack.people`は、パックの世界の名前付きの人物に画像や詳細を追加する`.people.json`ファイル(宣言済みアセット)です。人物は世界そのものから来ます。生成されて名前が付いた人物か、編集(PixelforgeまたはWorldタブ)で手動追加した人物なので、ほかの人物と同じようにその場所に立っています。このファイルは、その人物が何者かを指定します。

```json
{
  "peopleVersion": 1,
  "people": [
    {
      "person": "p3-e1",
      "portrait": "people/maud.png",
      "expressions": { "happy": "people/maud-happy.png", "angry": "people/maud-angry.png" },
      "sprite": "maud-walk",
      "description": "Keeper of Thrushwick's bells, older than she lets on.",
      "voice": "Slow, warm, and fond of proverbs about weather.",
      "lore": [{ "keys": ["bells", "bell tower"], "content": "The bells have rung the year out for 200 years." }]
    }
  ],
  "lore": [{ "name": "The Held Autumn", "keys": ["autumn", "harvest"], "content": "The year has not turned." }]
}
```

- `person`は、パックの世界のいずれかの人物IDです(`<place id>-<n>`、手動追加なら`-e<n>`)。その世界で名前を持つ人物でなければなりません。
- `portrait`と`expressions`(`neutral`、`happy`、`sad`などのナレーションの表情)は、パッケージのアセットに含まれる画像です。ゲームでその人物に会うとJournalにポートレートが表示され、せりふには表情が使われます。
- `sprite`は、パック自身の画像タイルにあるキャラクターです。自動で選ばれたスプライトに代えて、町や場所のマップを歩くときに使います。
- `description`、`voice`、`lore`は、Experienceの新規ゲームごとに作るロアブック(_Experience名_: 人物)になります。最初のターンから有効です。人物ごとに名前で取り込むエントリー、`lore`ごとに独自のキーで取り込むエントリー、ファイル自身の`lore`の各エントリーを作ります。

#### Capability API 1.347: 仲間

人物は、パーティーが迎え入れられる仲間にもできます。回復、偵察、暗闇の灯りが足りないパーティーでも、ストーリーで必要なことを行えるようにするためです。

```json
{
  "person": "p3-4",
  "portrait": "people/hob.png",
  "companion": {
    "role": "Healing and herb lore",
    "sheets": {
      "5e-2014": {
        "v": 1,
        "level": ["level"],
        "builds": [
          { "at": 1, "build": { "abilities": { "wis": 16 }, "fields": { "level": 1, "class": "Cleric" } } },
          { "at": 3, "build": { "abilities": { "wis": 16 }, "fields": { "level": 3, "class": "Cleric" } } }
        ]
      }
    }
  }
}
```

- `sheets`には、仲間が参加できるゲームのルールセットごとのシートを、そのルールセットのIDで格納します。`v`はビルドの作成対象となったルールセットのシートバージョンです(古いものは保存済みシートと同じ方法で移行します)。
- `level`は、そのルールセットでキャラクターのレベルを保持するシートフィールドを指定し、その値を合計します(マルチクラスのシートはクラスごとに1つ持ちます)。各ビルドのレベルフィールドの合計は`at`と一致し、ビルドは昇順に並べます。
- 仲間は、パーティーの到達した最高レベルに対応するビルドで加入します(パーティーがすべてのビルドを下回る場合は最も低いもの)。各ターン後、パーティーが上位のビルドのレベルに達すると引き上げます。プレイヤーがビルドより先に引き上げたシートはそのままにし、引き下げることはありません。体力、プール、状態はビルドとは別に保持するため、引き上げても維持されます。仲間がプレイ可能であるべき各レベルのビルドを同梱してください。
- ストーリーは`recruit`と`dismiss`アクションで加入と離脱を行います。Game Masterには仲間が誰か、どこにいるか、何をもたらすかが伝えられ、その仲間だけを加入させられます(それ以外を指定する`[party_change]`は拒否されます)。プレイヤー自身のライブラリーのキャラクターは引き続き加入できます。
- 仲間はほかの加入者と同じように、パーティーの一覧に入り、カードとシートを持ち、戦術戦闘に参加します。対応するシートがないルールセットのゲームでは、空のシートで加入します。

仲間を含む人物ファイルには1.347、含まなければ1.346が必要です。誰かを加入または離脱させるストーリーには1.347が必要で、指定する各人物はパックの人物ファイルで仲間でなければなりません。

#### Capability API 1.350: 書き出し前のパック検査

制作アプリ(Pixelforge)は、パッケージを書き出す前に、インストールせずにEngineへマップパック全体の検査を依頼できます。インストール済みのパックを読む場合とまったく同じ検査です。

```
POST /api/game/experience/check
{ "mapPack": { ...the manifest's gameSurface.mapPack block },
  "files": { "map/valley.worldkit.json": { ...parsed JSON }, ... },
  "assets": [{ "path": "people/maud.png", "bytes": 48213 }, { "path": "music/valley.ogg", "bytes": 3100000 }] }
```

`files`には、ブロックが指定するすべてのJSONファイル(キット、世界、タイル、クリーチャーパック、人物)を解析済みの形で格納します。`assets`には、パッケージのほかのアセット(画像、音声)をパスとサイズで列挙します。応答は`{ "ok": true | false, "minor": <n>, "issues": [{ "path": "...", "message": "..." }] }`です。`minor`はパックが必要とするCapability APIのマイナーバージョン(1.`minor`)で、`issues`は各問題をブロックのキー(`mapPack.music.default`)かファイル名で示します。マニフェスト自身のルール(宣言済みアセット、曲ID、音声サイズ)の問題はすべて報告します。各ファイルの検査は、インストール時と同じく最初の問題で止まります。

#### Capability API 1.351: 季節の固定

世界のストーリーは、日付にかかわらず場所をある季節に固定でき(`seasons`と`season`アクション。[ストーリースクリプトの作成](writing-story-scripts.md#seasons)を参照)、世界の戦場にも季節を描けます(`seasons`行と`seasonKeys`)。いずれかを含むマップパックには1.351が必要です。オーバーワールドは、`GET /api/game/:chatId/overworld`から、これらの固定された季節を`seasons`(場所IDから季節への対応、`*`は世界全体)として返します。作られた戦場は、タイルの開始時の季節を、`"x,y"`をキーとする`seasons`で保持します。

<a id="capability-api-1355-ruleset-overlays"></a>

#### Capability API 1.355: ルールセットのオーバーレイ

Experienceのマップパックは、Experienceがオンの間、ゲームが使うルールセットに追加できます。ルールセットパッケージが提供するものではない、独自のクリーチャー、状態、アイテムです。

```json
"mapPack": { "kit": "...", "rulesets": [{ "ruleset": "5e-2014", "overlay": "rules/5e.overlay.json" },
                                        { "ruleset": "dnd5e", "overlay": "rules/dnd5e.overlay.json" }] }
```

各`.overlay.json`は、パックのほかのファイルと同様にアセットとして宣言し、IDで指定した1つのルールセットを対象にします。ファイル(`local/<id>`)やリポジトリー(`<owner>/<id>`)からインポートしたルールセットは、パックが完全なIDも指定していない限り、裸のIDに対応するオーバーレイを使います。

```json
{ "overlayVersion": 1,
  "creatureTags": [{ "id": "unreaped", "label": "Unreaped" }],
  "conditions": [{ "condition": "owed_frost_held", "effects": ["own-attacks-disadvantage"] }],
  "sheetConditions": [{ "id": "owed_frost_held", "label": "Held by the Frost" }],
  "creatures": [{ "id": "the-owed", "label": "The Owed", "creature": { ... } }],
  "catalogs": { "magic_items": [{ "id": "lantern-of-dusk", ... }] } }
```

`creatureTags`はルールセットの`combat.creatureTypes.tags`、`conditions`は`combat.conditions`、`sheetConditions`は`sheet.live.conditions`、`creatures`は`creatures`カタログへ加わり、`catalogs`の各リストはそのIDのカタログへ加わります。そのルールセットでExperienceがオンのゲームは、すべてを統合したルールセットで動きます(ストーリーの戦闘、`give`、Game Master自身の使用も含みます)。統合後のルールセット全体を再検証し、エントリーが合わないか、既存のIDを再利用するオーバーレイは全体を除外し、元のルールセットでプレイします。`POST /api/game/experience/check`は、各オーバーレイをインストール済みのルールセットへ統合し、合わないものを報告します。

Capability API 1.367以降、オーバーレイはシートのトラックも追加できます。`"tracks": [{ "id": "owing", "label":
"Owing", "min": 0, "max": 20, "default": 0 }]`はルールセットの`sheet.live.tracks`と同じ形で、そこへ加わります。オーバーレイが宣言するトラックはシートに表示され、シートコマンドで変更でき、ストーリーのHeld Groundや盤面の光ルールが付ける印を保持します。トラックを追加するオーバーレイを含むパックには1.367が必要です。

#### Capability API 1.357: ダンジョンの見た目と手作業のマップ用のGame Masterへの説明文

Experienceの手作業のマップは、ライブラリーの洞窟、地下墓地、神殿、ステーションのセットだけでなく、独自の見た目で描き、独自の言葉でGame Masterへ伝えられます。

```json
"mapPack": { "kit": "...", "dungeons": ["looks/corn-maze.tilepack.json", "looks/snowfield.tilepack.json"] }
```

それぞれ、ダンジョンセットの配置を持つ画像タイルパック(`tilePackVersion` 2)です。`dn_floor`、`dn_wall`、`dn_liquid`、`dn_prop0`から`dn_prop7`を使います(`dn_liquid`にはライブラリーのセットと同じように縁のパーツを持たせられます)。少なくとも`dn_floor`と`dn_wall`は描く必要があり、残りは単色へフォールバックします。手作業のマップ(`edits.maps`)の`pack`がこれらのIDのいずれかなら、同じIDのライブラリーのパックより先に使って描きます。同じIDを2つのパックで共有することはできません。

手作業のマップには、Game Masterへ伝える独自の言葉も持たせられます。

```json
"words": { "floor": "stubbled earth", "wall": "walls of standing corn", "liquid": "a ditch of rainwater",
           "props": ["a scarecrow", null, "a corn-dolly shrine"] }
```

`props`は小道具スロット0から7ごとのエントリーで、説明しないスロットは`null`です。Game Masterには、単に手作業で作られたと伝える代わりに、「手作業で作られた場所(刈り株の残る地面、立ったトウモロコシの壁)で、雨水のたまる溝があり、中にはかかし(2)、トウモロコシ人形の祠がある」と伝えます。どちらも1.357を宣言するExperienceが必要です。

<a id="capability-api-1359-items-that-cost-a-story-number"></a>

#### Capability API 1.359: ストーリーの数値を消費するアイテム

オーバーレイは、使用時にExperienceのストーリーの数値フラグの1つを消費(または加算)するアイテムを指定できます。

```json
{
  "overlayVersion": 1,
  "storyUses": [{ "item": "magic_items/jar-of-someone-elses-death", "flag": "debts_settled", "add": -2, "atLeast": 2 }]
}
```

`item`は統合済みルールセットの`catalog/entry`で(オーバーレイ自身のアイテムも含みます)、1回だけ指定します。戦闘では、そのアイテム(行動する戦闘参加者のシートのアイテム)を使おうとしても、未記録の消費を反映したフラグが`atLeast`未満なら拒否されます。「Jar of Someone Else's DeathにはDebts Settledが2必要ですが、パーティーは1しか持っていません」という形です。戦闘で実行した使用はゲームに保持し、次のストーリーのターンで、フラグの`min`と`max`の範囲内で1回だけ記録し(Engineによる`spend="<id>"`)、何を消費したかをGame Masterへ伝えます。各フラグは、パックのストーリーのいずれかの数値フラグでなければなりません。`storyUses`を含むマップパックには1.359が必要です。

#### Capability API 1.360: 6人を超えるパーティーと戦闘に参加しない仲間

ストーリーの戦闘のバリアントは、6人を超えるパーティー用や、上限なし(`"party": { "min": 7 }`)にできます。ストーリーの条件もパーティーの人数を判定できます(`{ "partySize": { "is": ">=", "value": 7 } }`。[ストーリースクリプトの作成](writing-story-scripts.md#conditions)を参照)。

人物ファイルの仲間は、戦闘に一切参加しない設定にもできます。

```json
{ "person": "p3-7", "companion": { "role": "Keeps the ledger", "noncombatant": true, "sheets": { ... } } }
```

パーティーと同行し、Game Masterには戦わない仲間として伝えられますが、パーティーの人数(戦闘のバリアントと`partySize`条件用)には数えられず、戦闘にも配置されません。このような仲間を含む人物ファイルには1.360が必要です。

### Capability API 1.372: GM設定値

`contributions.gameSurface.setup.defaults`は、GameウィザードでExperienceを選ぶと入力される値を設定します。PixelforgeのExperienceタブが書き込みます。すべてのキーは任意で、プレイヤーは各値を引き続き変更できます。

```json
"setup": {
  "defaults": {
    "name": "The Held Autumn",
    "genre": ["Fantasy"],
    "setting": "Sallowmarch, a valley where nothing has died for forty years.",
    "tone": ["Whimsical", "Dark"],
    "difficulty": "Normal",
    "rating": "sfw",
    "language": "English",
    "combatStyle": "tactical",
    "playerGoals": "Find out why the year will not turn.",
    "preferences": "Quiet dread over gore.",
    "gameSpecialInstructions": "Keep the valley's names.",
    "artStylePrompt": "Muted autumn watercolour.",
    "intro": { "mode": "defined", "text": "The leaves have not fallen in nine years.", "locked": true }
  }
}
```

- `name`: 最大100文字です。
- `genre`と`tone`: それぞれ1から12個の名前で、各60文字まで、カンマは使えません。結合した各リストは200文字以内に収めます。
- `difficulty`: `Casual`、`Normal`、`Hard`、`Brutal`です。
- `rating`: `sfw`か`nsfw`です。
- `combatStyle`: `classic`、`tactical`、`narrated`(1.878)のいずれかです。
- テキストの上限: `setting`は4,000文字、`language`は100文字、`playerGoals`と`preferences`は2,000文字、`gameSpecialInstructions`は2,000文字、`artStylePrompt`は500文字です。

`intro`はGame Masterの導入メッセージ(1.339)で、ストーリースクリプトの`intro`と同じルールです([ストーリースクリプトの作成](writing-story-scripts.md#the-intro-message)を参照)。固定されるのはこの値だけです。固定された導入はウィザードで読み取り専用になり、設定から何が送られてもその内容でゲームが始まります。ゲームは開始時の導入を保持します(`chat.metadata.gameExperienceIntro`)。ストーリー自身の`intro`より優先されます。設定ファイルをインポートした場合は、そのファイル自身の値を保ちます。Experienceをオフにしても、入力された値はそのままです。

### Capability API 1.373: Experienceファイル

画像、音楽、データだけを含むExperienceは、パッケージのzipの代わりに、1つの`<id>.experience.json`ファイルで配布できます。プレイヤーはGameウィザードのExperiencesセクションの**Import an experience file**(Experienceファイルをインポート)から読み込めます。エージェントカタログは不要です。

マニフェストの`kind`は`"kind": ["experience"]`だけで、`capabilityApi` 1.373以降が必要です。コードは含めません。`entrypoints`は`{}`、`permissions`は空で、`restartRequired`も`prepareBeforeStart`もなく、`contributions.slots`は正確に`["game-surface"]`です。`files`のすべてのファイルは`.png`、`.jpg`、`.jpeg`、`.gif`、`.webp`、`.ogg`、`.mp3`、`.wav`、`.json`のいずれかです。ゲーム画面は独自のものを描画せず、Experienceは`gameSurface`の提供機能(設定、マップ、世界、クリーチャーパック、音楽)を通して動作します。

ファイルはJSONで、キーを次の順序で並べます。

```json
{"format":"marinara-experience","version":1,
"manifest":{ ... },
"files":{
"art/portrait.png":"iVBORw0KGgo...",
"music/theme.ogg":"T2dnUwAC..."
}}
```

- `manifest`は上記のパッケージマニフェストで、最大1 MBです。すべてのファイルより前に置きます。
- `files`は、マニフェストの`files`内の各パスを、標準base64のバイト列へ対応付けます(パディングは末尾だけで、内部に空白や改行は使えません)。列挙した各ファイルを正確に1回ずつ含め、それ以外は含めません。
- パスはエスケープなしで書きます。そのため、引用符、バックスラッシュ、制御文字、単独のサロゲートを含むパスは拒否されます。

何かを送信する前に、ウィザードはファイルの先頭からマニフェストの終わりまでだけを読み、確認画面を表示します。名前、バージョン、説明、インポートのサイズと画像・音楽・データの内訳、**Import**(インポート)と**Don't import**(インポートしない)を示します。インポートはファイルを`POST /api/capability-packages/experience-file`へ送ります(コンテンツタイプは`application/vnd.marinara.experience+json`)。サーバーは届いたデータを順に読み、各ファイルを一時フォルダーへ書き、サイズと`sha256`をマニフェストと照合します。不一致、欠落、余分なファイル、途中で切れたファイル、インストール済みより古いバージョンは拒否し、書き込んだものは何も残しません。

続いて、各ファイルは名前どおりの内容でなければなりません。画像はキャラクターカードのインポートと同じシグネチャ検査(`isAllowedImageBuffer`)を通し、拡張子が示す種類である必要があります。そのため、`.png`という名前のページやSVGは拒否されます。メタデータを除いて保存します。PNGは描画に使うチャンクだけを残します(`tEXt`、`zTXt`、`iTXt`、`eXIf`、`iCCP`は除去)。JPEGはJFIFとAdobe以外のAPPセグメントおよびコメントを削除します(そのためEXIFの向き情報は保持されません)。GIFはループ回数以外のアプリケーション拡張、コメント、プレーンテキストを削除し、WebPはEXIF、XMP、ICCチャンクを削除します。音楽は正しい形式のOgg VorbisかOpus(各ページのチェックサムを検査し、コメントとカバーアートをその場で空にする)、MP3(ID3とAPEタグを除去)、WAV(`fmt `、`fact`、`data`チャンクだけを保持)のいずれかでなければなりません。データファイルはUTF-8のJSONでなければなりません。画像や音声の終端より後のものはすべて削除します。インストール済みのマニフェストは、保存されたファイルのサイズとハッシュを記録します。カタログの更新と同じく、新しいバージョンはインストール済みのものを置き換えます。Experienceファイルは、同じIDの別の種類のパッケージを置き換えられません。

Experienceはパッケージのzipとしては一切受け付けません。エージェントカタログに載せるには、アーティファクトURLの末尾が`.experience.json`である必要があります。Engineは同じ読み取り、検査、除去処理でそのファイルをインストールし、マニフェストがカタログの記載と一致しなければ拒否します。Experienceのカタログエントリー(`kind`が`experience`、または`game-surface`スロット)でそれ以外のアーティファクトを使うものは、何もダウンロードする前に拒否し、初回起動時のカタログインストールではExperienceをスキップします。インストール済みのExperienceは引き続き動作します。

Pixelforge 0.45.0はExperienceをこのファイル形式で書き出し、開くのもExperienceファイルだけです。

### Capability API 1.18: Gameウィザード内でのExperience設定

`game-surface`パッケージは、スキーマバージョン2とCapability API 1.18で`contributions.gameSurface.setup`を宣言できます。Engineは、**Party**(パーティー)、目標、モデル、ロアブックを含む通常の7つの設定ステップを維持します。Experiencesを選べるのは新規ゲームだけです。既存ゲームの設定を開き直した場合、そのExperienceとパッケージ設定は保持されます。この宣言がないパッケージは、従来の設定ダイアログを引き続き使用します。

```json
{
  "setup": {
    "seed": { "key": "seed", "label": "World seed" },
    "config": { "generate": true, "packWanted": true },
    "requires": { "enableCustomWidgets": false }
  }
}
```

3つのフィールドはすべて任意です。宣言されたシードは、選択したExperienceの下に**Randomize**(ランダム化)ボタンとともに表示されます。シードは0から4294967295までの符号なし整数です。空、小数、負の数、指数表記、16進数の入力では**Start**(開始)がブロックされます。ホストは数値シードと宣言された定数を`experienceConfig`に書き込みます。`config`にはシードのキーを含められません。定数はシリアライズ後に8,000文字以内に収まる必要があります。シードのラベルはパッケージ作者が用意する表示テキストです。省略するとEngineのローカライズ済みラベルを使用します。

宣言されたウィジェット要件は、Experienceが有効な間は強制されます。ホストはコントロールを宣言された値に設定してロックし、どのExperienceが設定したかを説明します。設定ファイルのインポートで宣言された値を上書きすることはできません。プレイヤーが以前に選んでいた値はそのまま保持され、Experienceをオフにするとすぐに元に戻ります。これらのExperiencesでは空間マップの設定コントロールが非表示になり、別のマップ下書き、テンプレート、ビルダーは起動しません。

**Lorebooks**(ロアブック)ステップでは、未接続のブック内のものも含め、有効なエントリーを個別に最大100件選べます。無効なブック、エントリー、チャットの除外指定は尊重されます。これらのIDは`GameSetupConfig.activeLorebookEntryIds`で渡されます。`/game/setup`では、追加の強制エントリーとして確率判定を省略しますが、通常のトークン上限は維持します。グローバル、キャラクターに紐づくもの、接続済みのロアは、引き続き通常のスキャンに参加します。パッケージも設定から同じ選択済みIDを読み取り、独自のワールド生成リクエストに使用できます。インポートしたエントリーIDのうち、この環境に存在しないものは報告したうえでスキップします。

設定ファイルのインポートでは、インストール済みで互換性のあるExperienceとその有効な数値シードを復元しますが、任意のパッケージ設定は破棄します。定数は現在のマニフェストから改めて取得します。使用できるExperienceのシードを含まないファイルでは、あらかじめ入力されたランダムなシードはそのまま残ります。既存ゲームでは、理由を説明したうえでExperienceのインポートをスキップします。作成時のスナップショットには、設定の要約用にExperience名とシードを保持します。

最初のターンより前にワールドを準備する必要がある場合は、既存の起動準備完了の宣言を独立して使用してください。パッケージの最低要件としてAPI 1.18を宣言します。古いホストはこの設定宣言を解釈できません。

### Capability API 1.71: エージェントと同じようにメッセージを読む

Roleplayでは、メッセージに`content`には含まれないささやきが付いていることがあります。Engineが実行するエージェントはすべてそれを読みます。チャットを自分で読むパッケージも、同じテキストを読めるようになりました。`persistence.listMessages(chatId)`の各レコードに`agentContent`が加わります。これは、Engineのエージェントが読むとおりのメッセージです。各ささやきは元の位置に`[Private whisper to <name>: …]`という印付きで置かれ、ささやきだけのメッセージはそのささやきとして読まれます。マスクした言葉は`[mask: show="…" truth="…"]`として入り、プレイヤーが読むのは`show`だけです。手紙など、キャラクターが手渡す文書はメッセージの後に続きます。プレイヤーの非公開メモは含まれません。

`agentContent`があるのはRoleplayのチャットだけです。ほかのモードや、エージェントが書く内容を全員が見る、ホストしているマルチプレイヤーのルームにはありません。`content`は変わらず、引き続き公開テキストです。`extra`も変わりません。これはメッセージの保存データで、どのモードでもすべてのささやきを含みます。そこから組み立てたテキストを、ささやきの宛先ではないプレイヤーやキャラクターに見せないでください。マスクの真実は誰にも見せないでください。

```ts
const messages = await api.runtime.persistence.listMessages(chatId);
const history = messages.map((message) => message.agentContent ?? message.content);
```

古いEngineはこのフィールドを省くため、`agentContent ?? content`を読むパッケージは1.71を宣言する必要はありません。`listMessages`と同じく、`chat-read`権限が必要です。ささやきは非公開です。パッケージがささやきをもとに書いたもの(メモや記憶など)は、そのささやきの宛先ではないキャラクターに届く可能性があります。

### Capability API 1.68: 検索クエリーをクエリーとして埋め込む

`embeddings.embed(texts, signal?, inputType?)`は3つ目の引数を受け取ります。記憶の呼び出しに使うクエリーのような検索用のテキストには`"query"`を渡してください。テキストのデフォルトは`"document"`です。埋め込みモデルの中には、クエリーに接頭辞を付ける前提のものや、文書にも接頭辞を付けるものがあります。e5とnomic-embed-textはクエリーと文書のそれぞれに接頭辞を使い、Snowflake Arctic Embed v2はクエリーにだけ接頭辞を付けます。適切な接頭辞はEngineが付けます。クエリーを文書として埋め込むと、検索で関連する内容が見つかりにくくなります。組み込みのMiniLMを含むほかのモデルには、どちらの場合も接頭辞は付きません。入力の種類によって`spaceId`は変わらないため、保存済みのベクトルは引き続き比較でき、再埋め込みは必要ありません。

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const [queryVector] = (await embeddings.embed([query], signal, "query")) ?? [];
const memoryVectors = await embeddings.embed(memoryTexts, signal); // documents
```

古いEngineは3つ目の引数を無視するため、パッケージは常にこの引数を渡してよく、1.68を宣言する必要はありません。入力の種類は必ず3つ目の引数として渡し、オプションオブジェクトには入れないでください。古いEngineは2つ目の引数を中断シグナルとしてそのままプロバイダーに渡すためです。

### Capability API 1.67: キャラクターをエディターで開く

ブラウザービューは`openCharacter(characterId, { tab })`を受け取ります。キャラクターエディターを開き、指定されたタブがあればそのタブを表示するため、パッケージは自身が読み取るカードの項目へユーザーを案内できます。古いEngineにはこの関数がありません。リンクを表示する前に`openCharacter`があることを確認してください。

#9191以降、`tab`にはタブ内のセクションも指定できます。`character-sheet`、`image-instructions`、`sprites`、`gallery`はいずれも**Images**タブにあります。`sprites`と`gallery`は以前のタブ名で、既存のリンクは引き続き使えます。自撮り写真の指示(`conversationImageInstructions`)は`convo`から`image-instructions`に移りました。#9191より前のEngineはこのIDを認識せず、エディターの先頭を開きます。

```ts
if (typeof props.openCharacter === "function") props.openCharacter(characterId, { tab: "image-instructions" });
```

### Capability API 1.66: パッケージのスレッドから始めるシーン

Roleplayのシーンは通常、Conversationから枝分かれします(`/scene`)。新しい`scenes`権限を持つパッケージは、ダイレクトメッセージのスレッドなど、自身のスレッドを代わりの起点にできます。シーンは通常のシーンチャットです。同じプランナー、プロンプト設定ダイアログ、シーン固有の指示、End scene、Discard、Convertの操作を使い、終了時には同じようにキャラクターの記憶が保存されます。スレッド側はパッケージが担当します。プランナーが読む内容、シーンの進行中のロック、要約の扱いです。

```ts
export async function activate({ api }) {
  api.registerSceneOrigin({
    // Planning context, or null when the thread no longer exists.
    getContext: async (threadId) => ({
      characterIds: [creatorCharacterId],
      personaId,
      connectionId: null, // the Engine's default connection
      transcript: [{ speaker: "Mina", content: "Come to my shoot tonight?" }],
      notes: "Stage persona, limits and anything else the scene writer must respect.",
    }),
    // Lock the thread. Return false when it already has an active scene.
    claim: async (threadId, { sceneChatId, characterIds }) => lockThread(threadId, sceneChatId),
    // Unlock and receive the outcome.
    release: async (threadId, end) => {
      if (!(await holdsLock(threadId, end.sceneChatId))) return;
      if (end.kind === "concluded") await saveRecap(threadId, end.summary);
      await unlockThread(threadId);
    },
  });
}
```

ブラウザービュー(`home-browser-tab`)は次のPropsを受け取ります。

- `startScene({ originId, prompt?, planHint?, plan?, data?, initiatorCharacterId?, initiatorName? })`は、シーンのプロンプト設定ダイアログを開き、シーンを計画・作成して、そのチャットを開きます。シーンを自分で書く場合は`plan`(`SceneFullPlan`: 名前、説明、隠しシナリオ、最初のメッセージ、シーンのシステムプロンプト、レーティング、関係の経緯、参加ガイド、背景、登場キャラクター)を渡してください。ダイアログとEngineのプランナーは省略され、シーンは計画どおりに作成されます。結果は`{ chatId }`で、ユーザーがキャンセルした場合や作成に失敗した場合は`null`になります(ユーザーには理由が表示されます)。このヘルパーは常にパッケージ自身のIDを使います。このヘルパーは利便性のためのもので、セキュリティの境界ではありません。シーンのルートは任意のパッケージIDを受け付けるため、`getContext`は、そのスレッドでプレイヤーがもともと見られる内容だけを返す必要があります。
- `openChat(chatId)`はチャットに移動します。ロックされたスレッドの「Go to scene」ボタンに使います。
- `focusSceneOriginId`は、ユーザーがシーンから戻ったとき(Back、End scene、Discard)に表示するスレッドです。表示したら`onFocusSceneOriginHandled()`を一度呼んでください。

知っておくべきルールは次のとおりです。

- `data`はこのシーン独自の設定で、最大4,000文字の通常のJSONオブジェクトです。Engineはこれをシーンとともに保持し、`claim(originId, { sceneChatId, characterIds, data })`と、`release`の`end.data`に渡します。そのため、シーンごとに扱いを決められます。`claim`はロックせずにシーンを受け入れることができ(`true`を返して何も保存しない)、`release`は要約を受け取らずにロックを解除することも、シーンが求めた範囲で要約を受け取ることもできます。
- 必須なのは`getContext`だけです。シーンを始めたいだけのパッケージは`claim`と`release`を省略します。その場合は何もロックされず、同じ起点から任意の数のシーンを実行でき、終了時にも何も届きません(**Back**(戻る)では引き続きパッケージに戻ります)。結果を受け取らずにロックだけしたい場合は`release`だけを、ロックせずに結果だけを受け取りたい場合は`claim`だけを省略してください。
- プロバイダーはパッケージごとに1つです。もう一度登録すると置き換わり、無効化すると削除されます。
- `characterIds`はEngineのキャラクターでなければなりません。不明なIDは除外され、既知のキャラクターが1人もいないコンテキストは拒否されます。不明な`personaId`は指定なしとして扱います。`notes`はプランナーに渡されるほか、トランスクリプトとともに隠しコンテキストとしてシーンの書き手にも渡されます。固定の長さの上限はなく、短縮されるのはモデルのコンテキストウィンドウに収まらない場合だけです。
- `claim`はシーンチャットが作成された後に実行されます。`false`を返すと409で、例外を投げると503でシーンチャットを破棄します。`getContext`、`claim`、`release`の制限時間はそれぞれ8秒です。`getContext`や`claim`が遅れると失敗とみなされ(503、シーンチャットは削除されます)、`release`が遅れるとログに記録して破棄されます。
- `release`は`concluded`(`summary`、`description`、`scenario`、`rating`と登場キャラクター付き)、`abandoned`、`deleted`、`converted`のいずれかを受け取ります。冪等である必要があり、ロックを持たないシーンは無視しなければなりません。例外を投げた`release`や、パッケージが非アクティブな間に届いた`release`はログに記録して破棄されます。いずれにしてもシーンチャットは終了したままなので、残ったロックは`chat-read`でシーンチャットを読んで整合させてください。そのメタデータには`sceneStatus`があり、終了したシーンには`sceneSummary`もあります。
- Engineは、パッケージを起点とするシーンについてConversationに何も書き込みません。キャラクターの記憶は、Conversationのシーンと同じように終了時に保存されます。

1.66より古い`capabilityApi`を宣言したマニフェストでは`scenes`を拒否します。

<a id="capability-api-1376-home-browser-fullscreen"></a>

### Capability API 1.376: Homeブラウザーの全画面表示

`home-browser-tab`ビューは`capabilityProps.browserFullscreen`を受け取ります。

- `active`: 現在このパッケージがHomeブラウザーのコンテンツ領域全体に表示されているか。
- `setActive(boolean)`: このアクティブなパッケージの全画面表示を開始または終了します。
- `enterLabel`と`exitLabel`: 切り替えボタン用のローカライズされたアクセシブルなラベル。

これはアプリ内の全画面表示です。Homeのタブ、アドレスバー、ブックマークは非表示になりますが、Engineのトップバーは使えます。ブラウザーのFullscreen APIは呼び出さず、ブラウザーの全画面対応も必要ありません。状態は一時的で、パッケージまたはHomeから移動するとリセットされます。パッケージのすべての画面に終了ボタンを用意し、`aria-pressed`で`active`を示してください。プロパティー更新では、入力途中のフォームを置き換えずにボタンを更新する必要があります。この操作に依存するパッケージはCapability API 1.376以降を宣言します。古いパッケージは既存のレイアウトを維持できます。

<a id="capability-api-1814-cache-the-stable-part-of-a-package-prompt"></a>

### Capability API 1.814: パッケージのプロンプトのうち変わらない部分をキャッシュする

`api.runtime.languageModels`で文章を生成するパッケージは、プロンプトのうち毎回の呼び出しで同じになる部分がどこで終わるかを示せます。`chatComplete`に渡すメッセージに`cacheBreakpoint: true`を設定してください。そのメッセージまで(そのメッセージを含む)のプロンプトがキャッシュされるため、同じテキストで始まる以降の呼び出しでは、その部分の料金が安くなります。指示、キャラクターシート、これまでの物語を先頭に置いて呼び出しごとにバイト単位で同一に保ち、変化する内容は印を付けたメッセージの後に置いてください。

この呼び出しは、その接続でのほかの呼び出しと同じように、接続の**Enable prompt caching**(プロンプトキャッシュを有効にする)に従います(1.840)。オフの場合、Engineはキャッシュを要求せず、印も無視します。ただし、独自にキャッシュするプロバイダーは、Claude (Subscription)も含めて、それでもキャッシュします。オンの場合は次のとおりです。

- Anthropic: Engineは印を付けた各メッセージ(システムメッセージを含む)にキャッシュのブレークポイントを置き、独自のブレークポイントは追加しません。印を付けたメッセージのない呼び出しは、接続がキャッシュする位置でキャッシュされます。つまり、最後のシステムメッセージと、**Cache depth**(キャッシュの深さ)の位置にあるメッセージです。キャッシュは5分間、または1時間保持されます(1.815を参照)。キャッシュの書き込みには一度だけ入力料金より高い料金がかかり、読み取りはその数分の一の料金です。正確な料金はモデルによって異なるため、Anthropicのモデル料金を参照してください。Anthropicが受け付けるブレークポイントは最大4つです。印を付けたメッセージがそれより多い場合は、最後の4つが有効になります。テキストのないメッセージに印を付けると、代わりにその前のメッセージに印が付きます。モデルの最小長より短いプレフィックスはキャッシュされず、通常どおりの料金がかかります。
- OpenAI、Gemini、xAI、DeepSeekは同一のプレフィックスを独自にキャッシュするため、印を付けても何も変わりません。
- OpenRouterはこの印に対応していません。呼び出しは、接続がキャッシュする位置でキャッシュされます。カスタムのOpenAI互換エンドポイントは印を無視します。
- Claude (Subscription): Agent SDKが独自にキャッシュし、印は送られません。

プロバイダーが報告する場合、`usage`は`cachedPromptTokens`(キャッシュから読み取った分)と`cacheWritePromptTokens`(キャッシュに書き込んだ分)を報告します。`promptTokens`は引き続きプロバイダーの方式で数えます。AnthropicとClaude (Subscription)では、これはキャッシュから読み取りも書き込みもされなかった入力だけです。そのためプロンプト全体は`promptTokens + cachedPromptTokens + cacheWritePromptTokens`となり、呼び出しがキャッシュされると、`promptTokens`はキャッシュされない末尾部分だけに減ります。OpenAI互換の経路(OpenRouterを含む)とGeminiは、キャッシュされたトークンをすでに`promptTokens`に含めているため、それらをさらに加えると二重に数えることになります。

古いEngineはこのフィールドを無視するため、パッケージはいつでも設定できます。キャッシュやキャッシュの使用量に依存するパッケージは、1.814を宣言してください。

```ts
const model = await api.runtime.languageModels.resolveForRequest({ connectionId });
const result = await model.chatComplete([
  // Marking the instructions too keeps them read from the cache when the story so far changes.
  { role: "system", content: instructions, cacheBreakpoint: true },
  { role: "system", content: storySoFar, cacheBreakpoint: true },
  { role: "user", content: nextTurn },
]);
const cacheRead = result.usage?.cachedPromptTokens ?? 0;
```

<a id="capability-api-1815-choose-how-long-a-package-prompt-stays-cached"></a>

### Capability API 1.815: パッケージのプロンプトをキャッシュに残す時間を選ぶ

`chatComplete`は`cacheTtl: "5m" | "1h"`を受け取ります。これは、その呼び出しのプロンプトが、AnthropicとOpenRouter経由のClaudeでキャッシュに残る時間です。接続の**Extended token caching (1 hour)**(トークンキャッシュの延長(1時間))がオンの場合、呼び出しが何を要求しても、キャッシュは1時間保持されます(1.840)。オフの場合、`"1h"`を指定すると1時間のキャッシュを要求し、`"5m"`を指定するか省略すると5分間になります。同じプレフィックスが5分を超える間隔を空けて再び使われる場合、たとえばプレイヤーが読んでいる間に各シーンが再利用する物語のコンテキストでは、`"1h"`を指定してください。1時間のキャッシュの書き込みは5分のものより高いため、その1時間のうちにプレフィックスが再び読まれる場合にだけ元が取れます。

**Enable prompt caching**(プロンプトキャッシュを有効にする)がオフの接続では、何もキャッシュされないため、このオプションは何も変えません。独自にキャッシュするプロバイダー(OpenAI、Gemini、xAI、DeepSeek)は、このオプションを無視します。Claude (Subscription)はどちらの場合もキャッシュします。`"1h"`を指定するか、接続の1時間のキャッシュがオンの場合は、Agent SDKに1時間のキャッシュを要求し、`"5m"`を指定すると5分間を要求します。`cacheTtl`がない場合は、Claude (Subscription)のチャットと同じように、そのアカウントでのClaudeのデフォルトが適用されます。

古いEngineはこのオプションを無視するため、パッケージはいつでも渡せます。このオプションに依存するパッケージは、1.815を宣言してください。

<a id="capability-api-1851-help-icon"></a>

### Capability API 1.851: ヘルプアイコン

`__MARINARA_HOST__.components.HelpTooltip`はEngine共通の`?`ヘルプアイコンです。`text`(および任意で`label`、`ariaLabel`、`side`、`wide`、または`icon: "info"`)を渡してください。ホバーまたはタップで表示され、1つを開くと開いていたほかのヘルプは閉じます。機能の有無を確認して使ってください。権限は不要です。

<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>

### Capability API 1.859: 右クリックのコンテキストメニュー

`__MARINARA_HOST__.components.ContextMenu`は、指定した位置に表示するEngine共通の右クリックメニューです。`x`、`y`、`items`(各項目は`{ label, onSelect, icon?, disabled?, destructive?, hint?, checked?, toggle?, dividerBefore? }`)、`onClose`を渡します。任意で`align`、`side`、`autoFocus`、`destructiveTone`、`zIndex`、`catchOutside`、またはポップアウトしたウィンドウ用の`targetDocument`も指定できます。使う前に機能の有無を確認してください。権限は不要です。

### Capability API 1.850: 実行時のロアブック配置とグループ化

`api.registerLorebookProvider(handler, { timeoutMs })`を使うと、パッケージからロアブックのエントリーを返してEngineに配置させられます。オプション引数は任意です。利用には`prompt-context`と`chat-read`の権限(ハンドラーが`scanMessages`でメッセージ本文を受け取るため)と、現在のチャットに対する`registerLorebookClaims`の担当宣言が必要です。任意のメソッドの有無を確認して使うか、パッケージで必須の場合はCapability API 1.850を宣言してください。登録するとクリーンアップ関数が返ります。無効化するとプロバイダーは削除され、終了した有効化からの登録は拒否されます。

ハンドラーは`(request, context)`を受け取り、`{ entries, handledLorebookIds?, diagnostics? }`を返します。`request`には`chatId`、`chatMeta`、`characterIds`、`personaId`、`activeLorebookIds`、`excludedLorebookIds`、`scanMessages`、`presetOutletNames`、`previewOnly`、`generationTriggers`が入ります。ここでの除外一覧にはユーザーとホストの除外だけが含まれ、パッケージの担当宣言は含まれません。`presetOutletNames`には、有効なプリセットのセクションにある`{{outlet::name}}`マクロから前後の空白を取り除いた重複のない名前が並び、無効なセクションやグループは省かれます。名前は大文字と小文字を区別します。`context`はパッケージとバージョンを識別し、呼び出し元の機能コンテキストを運びます。各プロバイダーは配列や`chatMeta`を含めて独自の`request`のコピーを受け取るため、書き換えてもEngineのスキャンやほかのプロバイダーには影響しません。担当宣言の一覧やほかのホストのスキャン状態は含まれません。`request.mode`が正となるチャットモードであり、`chatMeta.chatMode`や`chatMeta.mode`より優先されます。`regenerateMessageId`はスワイプで置き換えられるメッセージを示し、該当するメッセージがない場合(新しい返信や、プリセットエディターのプレビューのように返信自体がないスキャン)は`undefined`ではなく常に`null`になります。`currentLocation`は現在のモードが所有するマップがなければnullになり、ある場合は解決されたWorld Mapsの場所から`{ locationId, path, lorebookEntryIds }`が入ります。プレビューも同じプロバイダーを`previewOnly: true`で実行するため、ハンドラーは状態を記録せずに選択結果を返してください。プロバイダーは、ホストしているマルチプレイヤーのルームや、プレイヤーが厳密に指定したエントリー一覧に対しては実行されません。ConversationチャットのPeek promptはロアブックプロバイダーを実行しないため(プロバイダースキャンを渡さないため)、プロバイダーのロアは生成時には入りますがそこには表示されません。

すべての提供エントリーには`lorebookId`が必須で、返す側のパッケージが担当宣言しているロアブックでなければなりません。Engineは担当宣言されていない提供エントリーを警告して破棄します。`entryId`がある場合は、有効な保存済みエントリーを解決し、そのロアブックに属することを確認します。無効なロアブック、エントリー、上位フォルダー、除外されたソースエージェント、ユーザーの除外設定は引き続き優先されます。`entryId`がない場合は`content`を指定してください。`id`と`name`は任意で、EngineはインラインIDにパッケージ別の名前空間を付けます。インラインの提供エントリーにも、存在して有効かつ担当宣言されたロアブックが必要で、ユーザーとソースの除外設定に従います。すべての提供エントリーはロアブックのチャットスコープに従います。元のメッセージのスワイプが存在しないか非アクティブな保存済みエントリーは除外されます。

| エントリーのフィールド | 動作 |
| --- | --- |
| `content` | インラインまたは保存済みエントリーの元のテンプレートを上書きします。省略すると保存済みの内容を使います。Engineは配置前にincludeを展開し、マクロを解決します。 |
| `position` | `before`、`after`、`depth`、`outlet`のいずれかです。デフォルトは保存済みの位置、インラインエントリーでは`before`です。 |
| `depth`, `role` | デフォルトは保存済みの値、または深さ`4`と役割`system`です。役割は`system`、`user`、`assistant`です。 |
| `outletName` | 名前付きOutletの対象です。デフォルトは保存済みの名前です。名前のないOutletには注入先がありません。 |
| `order` | 同じ配置先でネイティブのエントリーと順序どおりに混ざります。デフォルトは保存済みの順序または`100`です。 |
| `groupTag` | 前後の空白を取り除いた空でないタグを共有する隣接する可視エントリーを、プリセットの`xml`、`markdown`、`none`形式で1つのラッパーにまとめます。Before、After、各名前付きOutletの枠はそれぞれ別々にグループ化され、depthのグループでは同じ深さと役割も必要です。マクロ展開後に空になった内容は破棄されるため、空のグループは何も出力しません。 |
| `score`, `source` | スキャン結果に保持される任意の起動メタデータです。 |

プロバイダーのエントリーはエントリーIDで重複排除され、プロバイダー側の配置が優先され、保存済みの画像も保持されます。画像のみの保存済みエントリーは、解決後のテキストが空でも有効のまま残ります。保存済みのプロバイダーエントリーはチャットごとのEphemeral(回数制限)の上書きを使い、実際のターンに含まれたときに回数を1つ消費します。プレビューでは残り回数を変えません。インラインエントリーには永続的な残り回数はありません。プロバイダーはネイティブのSticky、Cooldown、Delayの状態を進めず、対象ロアブックのエントリーが持つ既存の状態を維持します。プロバイダーのエントリーはEngineのロアブックのトークン予算には計上されません。選んだのはパッケージ側であり、取得量の予算管理もパッケージ自身が行うためです。

プロバイダーはプロンプトコンテキストと同じデフォルトの2秒の期限を共有します。登録時の`timeoutMs`で最大5秒まで延長でき、呼び出し元の明示的なタイムアウト指定があれば同じ上限の範囲でそちらが優先されます。例外の発生、タイムアウト、配列でない不正な`entries`、あるいは出番の前やハンドラー実行中のプロバイダーの解除や置き換え(古い結果は破棄されます)が起きると、そのパッケージが担当宣言したロアブックだけがネイティブスキャンに戻されます。プロバイダーは、そのスキャン自体が除外した担当宣言を処理します。担当宣言のリゾルバーを再び呼び出すことはありません。ネイティブへの返却には1つ例外があります。プロバイダーを持たないパッケージも担当宣言しているロアブックは、そのパッケージのプロンプトコンテキストの提供元(失敗時はその担当ロアブックのフォールバック)に残るため、失敗したプロバイダーが同じ内容をプロンプトへ二重に入れることはありません。プリセットのプレビューでは提供元もフォールバックも実行されないため、除外とディスパッチの両方に使うプロバイダー持ちパッケージの担当宣言を1回だけ選択します。プロバイダーを持たないパッケージが担当宣言したロアブックはネイティブスキャンに残り、選択後に登録されたプロバイダーはこのスキャンでは実行されず、選択後に解除されたプロバイダーはそのロアブックを返却します。ユーザーとホストの除外設定はそのまま有効です。成功した`{ entries: [] }`はフォールバックスキャンなしで担当ロアブックを処理済みとします。`handledLorebookIds`のデフォルトはそのパッケージのすべての担当宣言であり、一部のサブセットを明示すると残りの担当ロアブックがネイティブスキャンに回ります。API 1.849のプロンプトコンテキストの提供元では、既存の担当ロアブック再スキャンが維持されます。

<a id="capability-api-1849-lorebook-management-for-packages"></a>

### Capability API 1.849: パッケージ向けのロアブック管理

Lorebook Managerのように、ロアブックを独自に管理するパッケージ(グラフ、検索、ターン後の更新機能など)向けです。

`api.runtime.resources`上の**エントリーの読み書き**(すべて任意のため、機能の有無を確認して使ってください):

- `listLorebookSummaries(lorebookIds?)`は、ロアブックとそのエントリーの要約(`name`、`description`、`tag`、`keys`、`secondaryKeys`、`enabled`、`constant`、`locked`、`relationships`、`updatedAt`)を本文なしで返します。ルーティングやグラフ、多数のエントリーに対する軽量なモデル処理に使ってください。
- `createLorebookEntry(lorebookId, entry)`はエントリーを1件作成し、IDを含めて返します。
- `updateLorebookEntry(entryId, patch)`はパッチで指定されたフィールドだけを変更し、更新後のエントリーを返します。不明なIDには`null`を返します。ロックされたエントリーは、パッチがロック解除だけを行う場合を除き拒否されます。
- どちらの書き込みもロアブックエディターのスキーマで検証され(不正なフィールドは例外を投げ、不明なフィールドは破棄されます)、エディターでの保存と同じようにキャラクターの埋め込みロアブックとも同期を保ちます。

**ロアブックの担当宣言。** `api.registerLorebookClaims(resolver)`には`prompt-context`権限が必要です。スキャンのたびにEngineは`resolver({ chatId, chatMode, chatMeta })`を呼び出し、返されたロアブックIDはそのチャットにおけるEngine自身のスキャンから除外されます。担当宣言されたロアブックは、どのように紐付けられていても(チャット、キャラクター、ペルソナ、グローバル)除外され、そのWorld Mapsの`current_location`エントリーも同様に除外されます。パッケージ自身がプロンプトコンテキストの提供元を通じてそれらのロアブックを注入する場合に使い、二重注入を防いでください。

- リゾルバーは同期的で軽量である必要があるため、パッケージがメモリー上に保持している状態(チャットの紐付けなど)から応答してください。例外を投げたりPromiseを返したりするリゾルバーは何も担当宣言しません。
- チャットには何も書き込まれません。パッケージを無効化またはアンインストールすると担当宣言は終了し、パッケージのコンテキストが動作しない、ホストしているマルチプレイヤーのルームでは適用されません。
- 担当宣言はプロンプトを組み立てるスキャン(生成、チャットのPeek prompt、再試行、ロアブックのテストスキャン)と、そこでエージェントが読むロアブックコンテキストに適用されます。プリセットエディター自身のプレビューはプロンプトを直接組み立ててパッケージのコンテキストを実行しないため、担当宣言されたロアブックもネイティブスキャンに残ります。Advanced memoryをオンにしたRoleplayチャットは例外で、プレビューがドライランを経由するためパッケージのコンテキストが実行され、担当宣言も適用されます。所属確認、`{{include::}}`、エージェントのロアブックトリガー、ユーザーが明示的に選んだエントリー(Gameの設定、Gameのロア選択)からはロアブックを隠しません。
- スキャンは提供元より先に実行されるため、担当宣言されたロアブックはパッケージだけが注入します。提供元が例外を投げたり、タイムアウトしたり、ターン実行時に未登録だったりすると、Engineはそのパッケージの担当ロアブックを、担当宣言がなかった場合と同じ方法(キーワード、常時有効、現在地のエントリー。埋め込みと判定文は除く)で、そのターンのスキャンで残ったロアブックのトークン予算の範囲内で再スキャンし、パッケージのテキストが入るはずだった位置に配置するため、ロアが失われません。そのターンに別の担当宣言元が提供したロアブックや、1.850のロアブックプロバイダーがスキャンで処理したロアブック(配置したもの、またはネイティブスキャンへ返却したもの)は再スキャンされません。復元されたエントリーはそのターン自身のものとして扱われ、Individualグループのターンではほかのキャラクター限定のエントリーが引き続き除外され、画像も含まれます。例外が1つあり、応答者ごとにロアブックをスキャンするIndividualグループ会話では、そのターンの再スキャンは行われません。任意のモデル呼び出しが失敗した場合でもローカルの結果を返してください。フォールバックは安全網であり、本来の動作ではありません。
- チャットのLorebooksセクションでは、担当宣言されたロアブックに「Handled by <package name>」と表示されます。`GET /api/chats/:id/lorebook-claims`は`{ claims: [{ packageId, packageName, lorebookIds }] }`を返します。

**提供元の期限延長。** `api.registerPromptContext(contributor, { timeoutMs })`は、候補に対してモデルを1回呼び出す提供元向けに、デフォルトの2秒から5秒までの期限を要求できます。1秒増えるごとに返信が遅れるため、呼び出しが長引いた場合はローカルのフォールバックを返し、必要最小限の時間だけを要求してください。

**EntityRef。** `LorebookEntry.relationships`のキーは素のエントリーID、またはほかの対象を指す型付き`<kind>:<id>`参照(`char:`、`persona:`、`book:`、`loc:`、`npc:`、`item:`、`itemdef:`、`lore:`)です。`@marinara-engine/shared`は`parseEntityRef`、`formatEntityRef`、`toRelationshipKey`(エントリーは素のまま、それ以外は型付きで保存し、`loc:5`や`lore:abc`のように別の種別として読み戻されてしまうエントリーIDには明示的な`lore:`プレフィックスを付けます)、`remapEntryRelationships`をエクスポートします。ロアブックを複製すると、そのロアブック自身のエントリー間のリンクが張り直され、そのほかのすべてのリンクは維持されます。1.849より前は、カード、ペルソナ、別ロアブックへのリンクが失われていました。

<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>

### Capability API 1.848: ホストのピッカー、フローティングウィンドウ、エディターのディープリンク

`__MARINARA_HOST__.components`に、共通の検索付きピッカー(`CharacterSelect`、`LorebookPickerField`、`LorebookListField`、`LorebookPickerWindow`、`PickerField`、`PickerListField`、`PickerListWindow`)と`FloatingWindow`が追加されます。エージェント詳細ビューに描画されるパッケージには、`onOpenLorebook(lorebookId, entryId?)`と並んで`onOpenCharacter(characterId)`と`onOpenPersona(personaId)`も渡されます。`entryId`を渡すと、そのロアブックのエントリーへ直接移動して展開します。権限は不要です。

<a id="capability-api-1847-switched-off-lorebook-folders"></a>

### Capability API 1.847: オフになっているロアブックフォルダー

`runtime.resources.listLorebooks()`が返す各レコードには`disabledFolderIds`が含まれます。ここにはオフになっているフォルダーと、その中にあるすべてのフォルダーのIDが入っています。プレイ中は、エントリー自身の`enabled`がどうなっていても、`folderId`がこのリストに含まれるエントリーはスキップされるため、ロアブックのエントリーからプロンプトを組み立てるパッケージも同様にスキップする必要があります。古いEngineにはこのフィールドがありません。リストがない場合はオフのフォルダーがないものとして扱うか、1.847を宣言してください。

```ts
const books = await api.runtime.resources.listLorebooks(ids);
for (const book of books) {
  const off = new Set(book.disabledFolderIds ?? []);
  const entries = book.entries.filter((entry) => !off.has((entry as { folderId?: string | null }).folderId ?? ""));
}
```

### Capability API 1.853: ワードローブのアイテムの追加と変更

パッケージはキャラクターカードやペルソナカードに衣装や姿を追加し、アイテムを1つ変更できます。どちらも`character-write`が必要です。同じカードをエディターで保存する処理とは順番に実行され、呼び出し時にカードのバージョンは指定しません。古いEngineにはメソッドがないので、呼び出す前に確認してください。チャットがアイテムIDを保存するため、削除はできません。

- `wardrobe.addItem(ownerId, { name, kind, summary?, description?, tags?, triggerTags?, default? })`は末尾にアイテムを追加し、`list`と同じ形式で新しいID付きのアイテムを返します。`kind`は`"outfit"`か`"form"`です。
- `wardrobe.updateItem(ownerId, itemId, changes)`は指定したフィールドを変更し、アイテムを返します。`null`で`summary`、`description`、`tags`、`triggerTags`を消去できます。IDは変わりません。`itemId`には名前ではなくIDを指定します。
- `list`にも`summary`が加わりました。Character TrackerとPersona Statsが衣装を選ぶときに読む1行の説明です。空なら`description`の冒頭を読みます。120文字で切り詰められます。
- `default: true`(衣装のみ)は、既存のデフォルトに代えてそのアイテムをデフォルトの衣装にします。`false`でデフォルトから外します。`setTags`と同じく、`tags`に含まれない`triggerTags`の項目は破棄されます。
- 画像やスプライトフォルダーには書き込めません。パッケージに公開されていないフィールドや、呼び出しの対象外のアイテムは保存されているままです。
- 不明な所有者やアイテム、不明または不正なフィールド、名前や種類の未指定(`addItem`)、姿をデフォルトに指定した場合、またはワードローブが満杯の場合は、両方のメソッドが例外を投げます。何も保存されません。

### Capability API 1.846: エージェントページからパッケージのガイドを開く

インストール済みパッケージの詳細ビュー(`view="detail"`)はすべて、`capabilityProps`内で`onOpenDocs?: (guideId?: string) => void`を受け取ります。`onOpenDocs()`を呼ぶと、パッケージのドキュメントモーダルで概要を開きます。登録済みのトピックIDを渡すと(たとえば`onOpenDocs("setup")`)、そのトピックを直接開きます。スラッグがない場合や無効な場合は`"overview"`に戻ります。古いEngineでは`onOpenDocs`が未定義なので、呼び出す前に`props.onOpenDocs?.(...)`で確認するか、`1.846`を宣言してください。

`"header": "engine"`を使うパッケージでは、ヘッダーの**Manage package**(パッケージを管理)の隣に、Engineの**Read how this agent works**(このエージェントの仕組みを読む)という本のボタンも自動で表示されます。

### Capability API 1.845: 姿とデフォルトの衣装、姿のキーワード

- キャラクターがAppearanceを置き換える説明を持つ姿を着用している場合、カードのデフォルトの衣装を外します。その場合、`wardrobe.active(ownerId, { chatId })`は、チャットでその姿に重ねる衣装を選んでいなければ、`outfit: null`を返し、`outfitIsDefault`は含めません。文章のない姿はデフォルトを残します。もともとデフォルトを着る状態でその衣装を選んだ場合は、`outfitIsDefault: true`を返します。
- 姿もキーワードタグを使えます。`wardrobe.list`は姿にも`triggerTags`を返し、`wardrobe.setTags`はそれを保ちます。古いEngineは姿のキーワードを除きます。

### Capability API 1.844: チャットのプレイヤー

チャットのプレイヤーには、Personasのカードか、Charactersから演じるカードを使えます。カードはチャットを保ったまま2つのライブラリーの間を移動できます。`getChat`と`listChats`は、各チャットに`player`を返すようになりました。カードの`id`と現在属する`library`で、チャットにプレイヤーがいないか、そのカードがもう存在しない場合は`null`です。

`personaId`は、保存されたPersonas用のフィールドのままです。Charactersのカードを演じている場合は空で、ペルソナをCharactersへ移動した後もそのIDを保持します。そのため、誰を演じているかは`player`で確認してください。古いEngineは`player`を含めないので、その場合は`personaId`にフォールバックしてください。

```ts
const chat = await api.runtime.persistence.getChat(chatId);
const playerId = chat?.player !== undefined ? (chat.player?.id ?? null) : (chat?.personaId ?? null);
```

### Capability API 1.843: キーワードタグ

衣装のタグはキーワードとして使えます(1.845以降は姿のタグも同様です)。直近2件のメッセージのどちらかにキーワードが出ると(単語全体が一致し、大文字と小文字は区別しません)、`<current_wardrobe>`が、その持ち主にその衣装や姿があることをナレーターに知らせます。1人につき各ターン最大3件です。タグ自体はモデルに送られません。

- `wardrobe.list(ownerId)`は各アイテムに`triggerTags`を返します。キーワードになっているタグで、`tags`の部分集合です。なければ空です(1.845より前の姿でも空です)。古いEngineはこのフィールドを含めません。
- `wardrobe.setTags(ownerId, itemId, tags, { triggerTags })`は、どのタグをキーワードにするかを設定します。`tags`にないものは除かれます。姿では1.845以降に使えます。`triggerTags`を渡さなければ、保存済みのキーワードは対応するタグが残る限り保たれるため、タグを削除するとキーワードも消えます。呼び出しは引き続き保存されたタグを返すので、キーワードは`list`で読んでください。古いEngineはオプションを無視します。

```ts
const { wardrobe } = context.api.runtime;
// Make "party" bring up the club outfit when the chat mentions it.
await wardrobe?.setTags(villagerId, "club", ["party", "night"], { triggerTags: ["party"] });
```

### Capability API 1.842: デフォルトの衣装

カードは、衣装を選んでいないチャットで着るデフォルトの衣装を1つ指定できます。プロンプト、画像、スプライトでは選んだ衣装と同じように働きますが、履歴の後にリマインダーを追加しません。

- `wardrobe.list(ownerId)`はそのアイテムに`default: true`を付けます。ほかのアイテムや古いEngineでは、このフィールドを含めません。
- `wardrobe.active(ownerId, { chatId })`は、チャットで衣装を選んでいない場合、デフォルトを`outfit`として、`outfitIsDefault: true`とともに返します。チャットでデフォルトも含めて衣装を外した場合は、`outfit`が`null`で、`outfitOff: true`になります。
- `wardrobe.setActive(ownerId, { chatId, outfitId: null })`は選択を解除し、デフォルトを着直します。`setActive(ownerId, { chatId, outfitOff: true })`はデフォルトも含めて衣装を外します。`outfitOff`と`outfitId`を両方渡すと例外になります。古いEngineは`outfitOff`を無視するので、それが問題になる場合は先に`capabilityApi`を確認してください。

```ts
const { wardrobe } = context.api.runtime;
const now = await wardrobe?.active(villagerId, { chatId });
// Swimming: take everything off, even the usual clothes, until the scene puts something on.
if (now?.outfit) await wardrobe?.setActive(villagerId, { chatId, outfitOff: true });
```

### Capability API 1.841: ワードローブのタグ

ワードローブのアイテムには、`date`、`formal`、`sportswear`などのタグを付けられます。利用者がカードエディターで衣装のラベルとして追加します。モデルには送られないので、パッケージはモデルを呼び出さずにタグで衣装を選んだり並べ替えたりできます。

- `wardrobe.list(ownerId)`のアイテムには`tags`があります。文字列の配列で、タグがないアイテムでは空です。古いEngineはこのフィールドを含めません。
- `wardrobe.setTags(ownerId, itemId, tags)`は、1つのアイテムのタグを置き換え、カードのほかの部分はそのままにします。保存された状態のタグを返します。前後の空白を取り除き、各40文字、アイテムごとに20個までで、大文字と小文字を区別せずに重複を除きます(最初の表記が残ります)。`[]`で消去します。同じカードのエディターの保存と順番に処理され、カードのバージョンは指定しません。`character-write`が必要で、持ち主やアイテムが不明なら例外になります。古いEngineにはないので、存在を確認してください。

パッケージからカードへのほかの書き込みと同じように、タグ変更前に開いていたカードの下書きを利用者が保存すると、タグの変更が上書きされることがあります。エディターはワードローブ全体を送るためです。タグには`resources.updateCharacterExtensions`ではなく`setTags`を使ってください。前者は`wardrobe`の値全体を置き換えるので、パッケージが送り返さなかったアイテムはすべて失われます。

たとえば、アプリエージェントが2人の村人にそれぞれの`date`の衣装の1つを着せてデートに送り出し、管理パッケージがタグのないワードローブに一度だけタグを付けます。

```ts
const { wardrobe } = context.api.runtime;
const items = (await wardrobe?.list(villagerId)) ?? [];
// Tags keep the spelling the user typed, so compare without case.
const dateOutfits = items.filter(
  (item) => item.kind === "outfit" && item.tags?.some((tag) => tag.toLowerCase() === "date"),
);
const outfit = dateOutfits[Math.floor(Math.random() * dateOutfits.length)];
if (outfit) save.villagers[villagerId].outfitId = outfit.id;

// A manager with character-write: one model run suggests tags, then each item is written alone.
for (const [itemId, tags] of Object.entries(suggestedTags)) {
  await wardrobe?.setTags?.(villagerId, itemId, tags);
}
```

<a id="capability-api-1840-package-calls-follow-the-connections-prompt-caching"></a>

### Capability API 1.840: パッケージの呼び出しが接続のプロンプトキャッシュ設定に従う

`api.runtime.languageModels`を通じた`chatComplete`の呼び出しは、その接続でのほかの呼び出しと同じように、接続の**Enable prompt caching**(プロンプトキャッシュを有効にする)、**Cache depth**(キャッシュの深さ)、**Extended token caching (1 hour)**(1時間の拡張トークンキャッシュ)に従います。各設定がパッケージの呼び出しにどう作用するかは、1.814と1.815のセクションで説明しています。

1.840より前は、Anthropicは接続のキャッシュがオフでも印を付けた呼び出しをキャッシュしましたが、印のない呼び出しは一切キャッシュしませんでした。OpenRouterでは、パッケージの呼び出しに`cache_control`が付きませんでした。Claude (Subscription)が接続の1時間のキャッシュを使うのは印を付けた呼び出しだけで、`"5m"`は反映されませんでした。また、`cacheTtl`が接続の1時間のキャッシュより優先されていました。パッケージを変更する必要はありません。この動作に依存する場合にだけ、1.840を宣言してください。

### Capability API 1.839: ワードローブ

`api.runtime.wardrobe`は、キャラクターやペルソナのカードに書かれたワードローブを読みます。`wardrobe`がなければ古いEngineです。アプリエージェントは、チャットの選択を変えずに、衣装の選択を独自のセーブに保存できます。

- `list(ownerId)`は`{ id, name, kind, description, spriteFolder, pictures }`のアイテムを返します。`kind`は`"outfit"`か`"form"`、`description`はアイテムの文章、`spriteFolder`は結び付いたフォルダーの名前で、未接続または削除済みならnullです。画像には`index`と、保存済みのキャプションから取った任意の`label`があり、ストレージのパスは含みません。持ち主が不明なら空の一覧を返します。
- `readPicture(ownerId, itemId, index)`は`{ base64, mimeType }`を、画像がなければnullを返します。これらの読み取りには権限は不要です。
- `active(ownerId, { chatId })`は、`chat-read`でチャットの`{ outfit, form }`を読みます。チャットがない場合やアイテムIDが古い場合は、対応する枠がnullになります。
- `setActive(ownerId, { chatId, outfitId?, formId? })`は、`chat-write`でチャットの選択を変更します。省略した枠はそのままで、nullは枠を解除します。各IDは、種類が一致する既存のアイテムを指す必要があります。ナレーター、Illustrator、スプライトは、次の返信から新しい選択に従います。開いているチャットには、返信のたびに行うチャットの再読み込み後に表示されます。そのため、ターン中に行った変更(トラッカーエージェントなど)はその返信とともに、待機中に行った変更は次の返信で表示されます。

`sprites.resolve`は、アイテムのIDである`wardrobeItem`も受け取ります。有効なフォルダーは`outfit`より優先されます。アイテムが不明だったりフォルダーが削除済みだったりする場合は、通常の衣装の一致判定がそのまま使われます。チャットと同じフォルダーのルールに従います。衣装は欠けている表情の代わりを使えますが、姿では、そのフォルダーに含まれるスプライトの種類についてはフォルダー内だけを使います。クライアントの`/api/sprites/:ownerId/match`ルートも同じパラメーターを受け取ります。

たとえば、アプリエージェントが独自のセーブ内で村人に「Rain gear」を着せ、その衣装のうれしい表情のスプライトを表示します。保存済みの一致するスプライトがなければ、ワードローブの画像を画像生成の参照画像として読みます。

```ts
const { wardrobe, sprites } = context.api.runtime;
const item = (await wardrobe?.list(villagerId))?.find((entry) => entry.name === "Rain gear");
if (item) {
  save.villagers[villagerId].outfitId = item.id;
  const picture = await sprites?.resolve(villagerId, {
    kind: "expression", expression: "happy", wardrobeItem: item.id,
  });
  if (picture?.source === "selected" || picture?.source === "library") return picture.sprite.url;
  const references = (await Promise.all(item.pictures.map(({ index }) =>
    wardrobe!.readPicture(villagerId, item.id, index),
  ))).filter((image) => image !== null).map((image) => image.base64);
  // Pass `referenceImages: references` when generating the missing happy picture.
}
```

<a id="capability-api-1838-persona-records-carry-the-card"></a>

### Capability API 1.838: ペルソナのレコードがカードを持つ

`runtime.resources.listPersonas()`と`createPersona()`は、`listCharacters()`がキャラクターを返すのと同じ形でペルソナを返します。

- `data`は、ペルソナの作成済みカード(CharacterDataオブジェクト)です。名前、説明、性格、シナリオ、会話例、タグは最上位にあり、バックストーリー、外見、About me、色、画像用の外見、ステータスバー(`personaStats`)は`data.extensions`にあります。
- `comment`、`avatarPath`、`isActive`(保存されるテキスト`"true"` / `"false"`)、`createdAt`、`updatedAt`はレコード上にあります。
- `data.avatarPath`はレコードの`avatarPath`を繰り返したものです。これにより、まだフラットな行を読んでいるパッケージでも、実際のポートレートのパスを得られます。これは互換用のコピーでありカードの一部ではないため、`avatarPath`はレコードから読んでください。

1.838より前は、`data`はフラットなペルソナの行でした(`data.appearance`、JSONテキストの`data.tags`)。レコードのフィールドと`data.extensions.<key>`を優先して両方の形を読めば、パッケージの1つのバージョンが古いEngineでも新しいEngineでも動きます。書き込み(`createPersona`、`updatePersona`)が受け取るフィールドは、これまでと同じです。

<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>

### Capability API 1.858: Speakと同じ方法で読み上げ用のテキストを整える

`services.tts.ttsService.cleanSpeechText(text)`は、ユーザーが保存した音声合成の設定でテキストを整えたあとに、その行が読み上げるべきテキストを返します。Speakと自動再生はすべての行を同じクリーンアップに通すため、`speak`または`speakSequence`で自分の行を読み上げるパッケージも、これを使えば、ユーザーがそこで省略すると選んだもの(角括弧内のテキスト、タグの中身、コードブロックなど)を省略し、Markdownとシーンタグを取り除けます。読み上げるものが何も残らない場合は`""`を返すので、その行は飛ばしてください。

- 同期的に動作します。Speakが読み込み済みの設定を読み取り、サーバーを呼び出すことはありません。設定が読み込まれるまでは、デフォルトの設定が適用されます。
- 結果は、音声合成に渡すための1行のプレーンテキストです。表示には引き続き元のテキストを使ってください。
- 整えるのはテキストだけです。**Only read dialogues**(せりふだけを読み上げる)のためにせりふを抜き出すことも、返信を話者ごとに分けることも、声を選ぶこともしません。それらはSpeakが別に行います。**Only read dialogues**がオンでも、`cleanSpeechText('She walks. "Hello."')`は地の語りもそのまま返します。そのため、地の語りを読み上げるパッケージは、それを飛ばすかどうかを自分で決めます。
- 整えたテキストは、`prepareAudio`と、あとで呼び出す`speak`または`speakSequence`の両方に渡してください。キャッシュは`cacheKey`だけでクリップを探すため、整える前のテキストから用意したクリップが、整えた行の代わりに再生されてしまいます。

権限は必要ありません。古いEngineにはこのメソッドがないため、`typeof ttsService.cleanSpeechText === "function"`を確認し、独自のクリーンアップをフォールバックとして残してください。パッケージがこれなしでは動かない場合にだけ、1.858を宣言してください。

<a id="capability-api-1835-prepare-voice-clips-ahead"></a>

### Capability API 1.835: 音声クリップを先に用意する

`services.tts.ttsService.prepareAudio(text, options?)`は、行のクリップを再生せずに共有の音声キャッシュへ作ります。あとで`speak`または`speakSequence`が使うものと同じテキストとオプション(`cacheKey`、`cacheAliases`、`voice`、`speaker`、`tone`、`audioConnectionId`)で呼び出してください。その呼び出しは、2回目の合成なしですぐに再生を始めます。

- キャッシュ済みのクリップや、ほかの呼び出しが作成中のクリップは、もう一度作られません。
- 再生を止めたり変えたりすることはないため、1行を再生している間に次の行を用意できます。
- テキストや`cacheKey`がない行は、そのクリップを見つける手段がないため飛ばされます。
- `options.signal`が止めるのは待機だけです。`abortCacheGenerationOnAbort`を設定しない限り、送信済みの合成は続き、キャッシュされます。

権限は必要ありません。古いEngineにはこのメソッドがないため、`typeof ttsService.prepareAudio === "function"`を確認し、行が表示されたときに読み上げる方法も残してください。パッケージがこれなしでは動かない場合にだけ、1.835を宣言してください。

### Capability API 1.834: 保存済みスプライトと画像選択のルール

`api.runtime.sprites`はキャラクターやペルソナの保存済みスプライトを読み取ります。パッケージは新しい画像を描く前に、ユーザーがすでに持っている画像を使えます。権限は不要です。古いEngineにはないため、存在を確認してください。

- `list(ownerId)`: すべての保存済みスプライトを`{ handle, kind, name, label, folder, url, mimeType }`として返します。`kind`は`"expression"`(顔)または`"full-body"`です。`folder`はスプライトが入っているフォルダーで、ユーザーはよく衣装の名前を付けます。SVGスプライトは、読み取れる画像モデルがないため除外されます。
- `resolve(ownerId, { kind, expression?, outfit?, selected?, maxReferences? })`: 次の順序で画像選択のルールを適用します。
  1. `selected`: 装備中の衣装の画像など、ユーザーが選んだ保存済みスプライトのハンドルです。そのスプライトが存在する限り優先されます。`{ source: "selected", sprite }`。
  2. 要求された内容がすでに描かれている保存済みスプライトです。`{ source: "library", sprite, match }`。表情(全身の場合はポーズ)は名前で一致する必要があり、衣装はフォルダー名か名前の一部分で一致する必要があります(`happy_winter_coat`。[名前のバリエーション](../characters/sprites.md#name-variants)を参照)。表情の指定がない場合は、その衣装の通常の画像(neutral、idle、default)が一致します。表情が合っていても、別の衣装なら一致とはみなしません。
  3. 描くときの参照元にする保存済みスプライトです。`{ source: "reference", references }`。最大`maxReferences`枚(1から4、デフォルトは4)を、適したものから順に返します。その衣装の画像、別の衣装で同じ表情の画像、通常の顔、通常の全身の順です。`read`で読み取り、`integrations.images.generate`に`referenceImages`として渡してください。
  4. `{ source: "none" }`: キャラクターの説明から描きます。
- `read(ownerId, handle)`: `{ base64, mimeType, transparent }`を返します。スプライトがなくなっている場合はnullを返します。`transparent`は画像の背景がすでに透明であることを示します。そのまま保ち、背景除去には通さないでください。

Otome Hearthの衣装やLife Simの季節の服装など、明示的な選択用にパッケージ自身が保持する画像は、このすべてよりも優先され、呼び出しは不要です。クライアントのビューでは、`GET /api/sprites/:ownerId/match?kind=expression&expression=happy&outfit=winter%20coat`で同じ結果を取得できます。

```ts
const sprites = context.api.runtime.sprites;
const pick = sprites ? await sprites.resolve(characterId, { kind: "full-body", expression: "wave", outfit }) : null;
if (pick?.source === "selected" || pick?.source === "library") return pick.sprite.url;
const references =
  pick?.source === "reference"
    ? (await Promise.all(pick.references.map((entry) => sprites!.read(characterId, entry.handle))))
        .filter((picture) => picture !== null)
        .map((picture) => picture.base64)
    : [];
// Generate with `referenceImages: references`, and ask for a transparent picture only on a connection that can
// make one (its Transparent backgrounds setting).
```

<a id="capability-api-1816-animated-gif-images"></a>

### Capability API 1.816: アニメーションGIF画像

`images.generate`はリクエストで`animation: { frameCount?, frameDurationMs? }`を受け取り、ループするGIFを1つ返します。結果は`mimeType: "image/gif"`、`ext: "gif"`で、`images.save`はこれを`.gif`ファイルとして保存します。`{}`を渡すと、Engineのデフォルトである200 msのフレーム9枚を使います。Engineは`frameCount`を2から12の範囲に、`frameDurationMs`を20から2000の範囲で10刻みに収め、フレームサイズは自分で決めます。選ばれるのは`width`と`height`の形に合う有効なフレームのうち最小のもので、たとえば正方形なら816x816、9:16なら608x1088です。このサイズのフレーム12枚は、OpenAIがドキュメントに記載している8,294,400ピクセルに収まります。

GIFを作れるのは、OpenAIの接続で使うGPT Image 2.6 FlareまたはSunburst(`gpt-image-2.6-flare`、`gpt-image-2.6-sunburst`)だけです。GIFはプロンプトだけから描かれます。OpenAIがGIFを作るのは`/v1/images/generations`だけで、このエンドポイントは画像を受け取らないためです。Engineは次の場合、キューの枠を取ったり料金のかかる呼び出しをしたりする前にリクエストを拒否し、`code`が`"animation-unsupported"`のエラーを返します。

- GIFを作れない接続(ChatGPT (Codex login)、OpenRouter、NanoGPT、ToAPIs、その他のサービスやモデル): 「This image connection can't make GIFs. Use GPT Image 2.6 Flare or Sunburst on an OpenAI connection.」
- 画像(空でない`referenceImage`または`referenceImages`の項目、あるいは`referenceIsCanvas: true`): 「A GIF is drawn from the prompt alone, so it can't start from a picture.」

空の`referenceImages`配列や空文字列は、画像として扱いません。`POST /api/characters/avatar-generation`はリクエスト本文で同じ`animation`を受け取り、これらの拒否には400で`{ error, code: "animation-unsupported" }`を返します。それ以外の場合、応答の`image`は`data:image/gif;base64,…`のURLです。

GIFのリクエストにサービスが静止画を返すと、リクエストは「The image service sent back a still picture instead of a GIF.」で失敗します。その応答にはすでに料金がかかっているため、失敗した試行として数えます。リクエストのフォールバック接続は、GIFを作れる場合に1回だけ試します。GIFを作れないフォールバック接続はスキップします。接続のカスタムパラメーターでは、静止画と同じように`complexity`などのオプションを追加したり、`quality`を設定したりできます。ただし、モデル、サイズ、フレームは変更できず、`background`、`output_compression`、`stream`、`partial_images`、`response_format`、`prompt_rewriter`も追加できません。GIFのリクエストが`quality`を送るのは、値が`low`、`medium`、`high`、`xhigh`、`max`のいずれかの場合だけです。デフォルト(Auto)ではこのフィールドを省くため、OpenAIのデフォルトが適用されます。

古いEngineは`animation`を無視して静止画を生成するため、画像1枚分の料金がかかります。古いEngineで求めていない静止画に料金がかからないよう、リクエストする前にEngineを確認してください。

- クライアントバンドルは`__MARINARA_HOST__.capabilityApi`を読みます。
- サーバーパッケージは、1.816で追加された`api.runtime.capabilityApi`を読みます。古いEngineはこの値を省くため、値がなければ古いEngineです。

```ts
const host = context.api.runtime.capabilityApi;
const makesGifs = !!host && (host.major > 1 || (host.major === 1 && host.minor >= 816));
const result = await context.api.runtime.integrations!.images.generate(source, baseUrl, apiKey, serviceHint, {
  prompt,
  width: 1024,
  height: 1024,
  ...(makesGifs ? { animation: {} } : {}),
});
const isGif = result.mimeType === "image/gif";
```

1.816のEngineでは、`code === "animation-unsupported"`を捕捉し、代わりに静止画を生成してください。1.816を宣言するのは、GIFなしではパッケージが動作しない場合だけにしてください。権限は不要です。

<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>

### Capability API 1.817: チャットの分岐が作られたことをパッケージに伝える

`long-term-memory:runtime`サービスには、省略可能な`chatBranched({ chatId, parentChatId })`メソッドを追加できます。チャットの分岐が作られると、Engineはこのメソッドを1回呼び出して完了を待ちます。呼び出すのは、分岐のルートがコピー(メッセージ、メタデータ、スナップショット)を終えた後で、新しいチャットを返す前です。そのため、呼び出しの中では、分岐のメッセージと`branchParentChatId`のメタデータをすでに読み取れます。パッケージはこれを使って、誰かが読む前にコピーを修正できます。

エラーになった呼び出しと、数秒を超えてかかる呼び出しはログに記録して無視します。どちらの場合も分岐は返されます。このメソッドがなければ、何も変わりません。古いEngineはこのメソッドを呼び出さないため、呼び出しがない場合にもパッケージが対応できるようにしておく必要があります。権限は不要です。

### Capability API 1.818: パッケージが選んだ接続からの埋め込み

`api.runtime.embeddingsFor(connectionId)`は、`resolveEmbeddings()`が使うエージェントの接続ではなく、パッケージ自身の設定で指定したソースから埋め込みを解決します。`resolveEmbeddings()`とは異なり、アプリ全体の**埋め込み**のデフォルトへフォールバックすることはありません。

| `connectionId` | 解決先 |
| --- | --- |
| `null` | 組み込みのローカルMiniLM埋め込みモデル。 |
| 接続ID | その接続自身の埋め込みソース。**Embedding provider**(埋め込みプロバイダー)、**埋め込みのエンドポイントURL**、埋め込みモデルを、**Test embedding**(埋め込みをテスト)と同じ方法で解決します。 |
| 接続が存在しないID、または使用できる埋め込みソースのない接続 | `null`。ログに記録して処理を完了し、例外は投げません。 |

返されるホストは`resolveEmbeddings()`と同じ形で、`spaceId`、`label`、`embed(texts, signal?, inputType?)`を持ちます。制限(128テキスト、合計200,000文字)と1.68の入力の種類も同じです。呼び出しが失敗すると、`embed`は`null`を返します。ソースごとに独自の`spaceId`があるため、設定を変更したら保存済みのベクトルを再埋め込みしてください。

```ts
const runtime = api.runtime;
const chosen = settings.embeddingConnectionId ?? null; // null: the built-in local model
const embeddings =
  typeof runtime.embeddingsFor === "function"
    ? ((await runtime.embeddingsFor(chosen)) ?? (await runtime.embeddingsFor(null)))
    : await runtime.resolveEmbeddings();
const [queryVector] = (await embeddings?.embed([query], signal, "query")) ?? [];
```

古いEngineにはこのメソッドがないため、呼び出す前に存在を確認し、例のようにフォールバックしてください。1.818を宣言するのは、この機能なしではパッケージが動作しない場合だけにしてください。権限は不要です。

<a id="capability-api-1820-showing-a-package-in-agent-activity"></a>

### Capability API 1.820: Agent activityへのパッケージの表示

`chat-activity`スロットは、チャットドロワーとTracker panelでAgent activity(エージェントの動作状況)アイコンから開くパネルに、独自のカードを配置します。`contributions.slots`で宣言し、`activity`ビューを登録してください。Engineは、クライアントのエントリーポイントを持ち、そのチャットで実行されるアクティブなパッケージ(チャットの有効なエージェントにIDが含まれるパッケージ)ごとに要素を1つマウントします。エージェントの状態と出力の後、カスタムエージェントの保存済み出力の前に配置されます。

```json
{ "contributions": { "slots": ["chat-activity"] } }
```

要素には、`chatId`と、パッケージ自身のエージェントページを開く`onOpenAgentSettings()`に加え、通常の機能識別情報とローカライズのPropsが渡されます。Engineは外枠のUIを付けません。独自のカードを描画し、表示するものがない場合は何も描画しないでください。クライアントコードが読み込まれた後は、空の要素は場所を取りません。パッケージのカードが1つでもマウントされている間、パネルは「No agent activity yet」を表示しないため、待機中の表示が必要なら自分で描画してください。

これはバージョンの宣言が必要です。1.820より古いEngineはこのマニフェストを拒否するため、`chat-activity`を宣言するパッケージは1.820を宣言します。

#### パッケージの処理中や確認が必要な状態の表示

`__MARINARA_HOST__.stores.agent.getState().setPackageActivity(packageId, chatId, { busy?, alert? })`は、そのチャットのAgent activityアイコンを点灯させます(`packageId`はマニフェストの`id`です)。チャットドロワー、その独立ウィンドウ、Tracker panelのどこにあるアイコンにも反映されます。どれかのパッケージが`busy: true`を報告している間は、チャット自身のエージェントと同じようにアイコンが回転します。`alert: true`はドットを表示します。省略したフィールドは値を保持し、両方がfalseになったエントリーは削除されます。通知はチャットごとに保持されるため、チャットを切り替えると、そのチャットの通知だけが表示されます。

```ts
const agent = globalThis.__MARINARA_HOST__?.stores.agent?.getState();
agent?.setPackageActivity?.(id, chatId, { busy: true });
try {
  await doWork();
} finally {
  agent?.setPackageActivity?.(id, chatId, { busy: false });
}
```

Engineが自分で通知を消去することはなく、`activity`要素がアンマウントされても消えません(アイコンが特に役立つのはパネルを閉じているときです)。消去はパッケージ側が担当します。再読み込みまたは`reset()`ではすべて消去されます。チャットを切り替えても残ります。処理中または確認が必要なパッケージも動作状況として数えるため、パネルは「No agent activity yet」を表示しません。パネルに表示するものがあるよう、通知と`activity`カードを組み合わせてください。古いEngineにはこのメソッドがないため、上の例のように存在を確認してください。1.820を宣言するのは、この機能なしではパッケージが動作しない場合だけにしてください。権限は不要です。

### Capability API 1.833: チャットのWorld Stateスナップショットの一覧取得

`persistence.getGameState(chatId)`は、確定済みの最新のWorld Stateだけを返します。`persistence.listGameStates(chatId)`は、各メッセージのアクティブなスワイプに対応する確定済みスナップショットを、メッセージ順に返します。各レコードの構造は`getGameState`と同じです。パッケージは、モデルにテキストから日付を探させる代わりに、任意のメッセージについてトラッカーが保存した物語内の日付を読み取れます。

確定済みスナップショットのないメッセージ、ユーザーが残していないスワイプ用のスナップショット、メッセージが削除されたスナップショット、メッセージに紐付いていないスナップショットは除外されるため、最後のエントリーが`getGameState`と異なる場合があります。`getGameState`と同じく`chat-read`権限が必要で、読み取り専用です。古いEngineにはこのメソッドがないため、上の例のように存在を確認してください。1.833を宣言するのは、この機能なしではパッケージが動作しない場合だけにしてください。

```ts
const states = (await api.runtime.persistence.listGameStates?.(chatId)) ?? [];
```

<a id="capability-api-1391-advanced-memory-scene-summaries-and-the-memory-block"></a>

### Capability API 1.391: Advanced memoryのシーン要約と記憶ブロック

`persistence.listChatSummaries(chatId)`は`advancedMemory`も返します。これは、そのチャットで有効になっている、完成済みのAdvanced memoryのシーン要約で、書き込まれた順に並びます。再要約されたシーンは末尾に移動するため、物語順に並べるには`startMessageId`を使ってください。各要約には`id`、`sceneId`、`kind`(`"scene"`)、`title`、`content`、`timeline`、`startMessageId`、`endMessageId`、`audienceCharacterIds`、`sourceFingerprint`、`updatedAt`、`memory`があります。古いチャットには、同じ`sceneId`を持つ同一シーンのコピーが複数含まれることがあります。常時、一時、抜粋、回想のレコードはリストに含まれません。

`long-term-memory:runtime`サービスには、省略可能な`summaryMemoryInstruction()`メソッドを追加できます。このメソッドは単一の段落、または`null`を返します。チャットのアクティブなエージェントのリストにLong-Term Memoryが含まれている場合、Engineはシーン要約の初回処理の各リクエスト(シーンを複数に分割した場合はその各部分)にその段落を追加し、同じJSONの返信に`"memory"`文字列を含めるよう要求します。その文字列は変更せずに保存し、`memory`として返します。Engineは解析しないため、形式はパッケージが管理します。シーンを複数の部分に分けて要約した場合は、各部分のブロックを空行で連結したものになります。結合用のリクエストにはブロックが渡されることはありません。段落の文字数の上限は、4,000文字です。

返信にブロックがなかった場合、ユーザーが要約を手動で編集した後、および、1.391より前に書き込まれたレコードでは、`memory`は`null`です。このメソッドがない場合や、チャットのリストにLong-Term Memoryが含まれていない場合は、要約リクエストは変わりません。

ブロックは、一部の参加者が見ていないメッセージも含め、シーン全体から作成される階層のない単一の文字列です。あらすじとは異なり、読み手ごとのセクションはありません。キャラクターに記憶を見せるパッケージは、`audienceCharacterIds`に基づいてレコードを自ら絞り込む必要があります。

古いEngineは`advancedMemory`を返しません。存在するかどうかを確認するか、1.391を宣言してください。

```ts
const scenes = (await api.runtime.persistence.listChatSummaries?.(chatId))?.advancedMemory ?? [];
```

### Capability API 1.390: Engineがエージェントページのヘッダーを描画

`contributions.agentDetail`を持つパッケージは`"header": "engine"`を設定できます。するとEngineは、ほかのすべてのエージェントページと同じヘッダーを描画します。戻るボタン、ストアのバナーとロゴ、名前、開いているチャット用のActiveトグル、**Read how this agent works**(このエージェントの仕組みを読む)という本のボタン(1.846以降)、パッケージの管理ボタンが含まれます。`detail`ビューには2つのプロップが追加されます。`engineHeader: true`と、ヘッダーのアクション内にある要素`headerSlot`です。`engineHeader`が設定されている場合は独自のヘッダーを隠し、追加のヘッダーボタン(例:「記憶を追加」やヘルプ)はReactポータルまたは`appendChild`で`headerSlot`に描画してください。最初のレンダーでは`headerSlot`は`null`なので、次のプロップ更新を待ってください。このフラグがなければ、パッケージはこれまでどおりページ全体を保持します。設定する場合はCapability API 1.390を宣言してください。

<a id="capability-api-1389-hide-or-show-messages-from-the-ai"></a>

### Capability API 1.389: メッセージをAIから隠す、または再び見せる

`persistence.setMessagesHiddenFromAI(chatId, messageIds, hidden)`は、Engineの要約が**Hide summarised messages**(要約済みのメッセージを隠す)で行うのと同じように、1つのチャットのメッセージをAIから隠したり、再び表示したりします。`chat-write`権限が必要で、メッセージとそのすべてのスワイプを変更します。チャットが見つからない場合は拒否します。

- このチャットのメッセージではないIDは無視します。
- ユーザーが手動で表示状態を設定したメッセージは、変更しません。
- この呼び出しでフラグを変更したメッセージのIDを返します。すでに隠されていたメッセージ(たとえば要約によって隠されたもの)は返さないため、返されたIDを記録し、あとで再び表示するときはそのメッセージだけを対象にしてください。

古いEngineにはこのメソッドがないため、存在を確認するか、1.389を宣言してください。

```ts
const hidden = (await api.runtime.persistence.setMessagesHiddenFromAI?.(chatId, messageIds, true)) ?? [];
```

<a id="capability-api-1388-a-service-only-the-engine-can-read"></a>

### Capability API 1.388: Engineだけが読み取れるサービス

パッケージが登録するサービスは、ほかのすべてのパッケージが`runtime.services.get(key)`を通じて読み取れます。生成中にEngineが呼び出すランタイムなど、Engine専用のサービスには、第3引数を渡します。

```ts
api.registerService("my-package:runtime", service, { hostOnly: true });
```

Engine自身が検索すると、そのサービスは引き続き返されます。`runtime.services.get`は、登録したパッケージも含め、どのパッケージにも`null`を返します。サービスを解放するとフラグも消えるため、同じキーをフラグなしで再登録できます。1.388より古いEngineはこの引数を無視するため、その環境では引き続き読み取れます。古いEngineでは、サービスを非公開にするために`hostOnly`を頼りにしないでください。

<a id="capability-api-1387-read-a-chats-summaries"></a>

### Capability API 1.387: チャットの要約の読み取り

`persistence.listChatSummaries(chatId)`は、Engineがチャット用に保持している要約を返します。パッケージ側でチャットのメタデータから要約を取り出す必要はありません。`listMessages`と同じく`chat-read`権限が必要で、コピーを返します。

- `day`と`week`: 日付別のConversationの要約です(`"DD.MM.YYYY"`、週はその月曜日の日付)。それぞれ`{ summary, keyDetails }`の形式です。
- `rolling`: ローリング要約のエントリーをチャット内の順序で返します。無効なものも含まれます(`enabled`を確認してください)。古い単一の要約しかないチャットでは、それを`origin: "legacy"`の1件のエントリーとして読み取り、チャットの最終更新日時を日付に使います。
- `gameSessions`: Gameの過去の各セッションの要約です。すべてのエントリーは完全な形になります。欠けているテキストフィールドは`""`、リストは`[]`として読み取り、古い`revelations`リストは`keyDiscoveries`に統合します。`sessionNumber`がない場合はエントリーの位置(1から)を使い、日付がない場合はチャットの最終更新日時を使います。

要約がないチャットや、見つからないチャットには空の値を返します。古いEngineにはこのメソッドがないため、存在を確認するか、1.387を宣言してください。

```ts
const { day, week, rolling, gameSessions } = (await api.runtime.persistence.listChatSummaries?.(chatId)) ?? {};
```

<a id="capability-api-1386-open-a-connection-and-raw-generation-for-packages"></a>

### Capability API 1.386: 接続の編集とパッケージからの生のテキスト生成

ブラウザービューには`openConnection(connectionId)`が渡されます。指定した保存済み接続のエディターを開くため、接続を選べるパッケージは独自のプロバイダー設定の代わりに**Edit connection**(接続を編集)を用意できます。エディターを閉じると、Homeはパッケージのタブに戻ります。チャットを開くなど、別の方法で離れた場合は戻りません。デスクトップではエディターを開いている間、Homeとパッケージビューがアンマウントされるため、入力内容を先に保存してください。古いEngineにはこの関数がないので、ボタンの表示前に`openConnection`の存在を確認します。

```ts
if (typeof props.openConnection === "function") props.openConnection(connectionId);
```

ブラウザーパッケージは、独自のサーバー部分を持たずに保存済み接続でテキストを生成することもできます。ホストのAPIクライアント経由で`POST /api/generate/raw`を呼び出すと、CSRFと管理者のヘッダーが付与されます。

- `connectionId`: 保存済み接続です。保存されたパラメーターが適用され、`parameters`(`temperature`、`maxTokens`、`maxContext`、`topP`、`topK`、`minP`、`frequencyPenalty`、`presencePenalty`、`reasoningEffort`、`verbosity`、`serviceTier`、`customParameters`、`enabledParameters`)で項目ごとに上書きできます。
- `messages`: `{ role: "system" | "user" | "assistant", content }`形式のメッセージを1から200件渡します。同じロールが続く場合は結合され、Engine自身の生成と同様にモデルのコンテキストに収まるようプロンプトが調整されます。
- `streaming`: `true`ではサーバー送信イベントで応答します。それ以外では`{ content, runId }`または`{ aborted: true, runId }`を返します。
- `runId`: 実行を識別するIDです。`{ runId }`を指定した`POST /api/generate/raw/abort`で停止でき、リクエストを閉じても停止します。
- `debugMode`(1.386): ブラウザービューの`debugMode`を渡します。trueの場合、またはサーバーを`DEBUG_AGENTS`付きで実行している場合、プロバイダーに送った最終メッセージと応答がログに記録されます。リクエスト本文は厳密に検証され、古いEngineはこのフィールドを拒否します。1.386を宣言したパッケージから、trueの場合にだけ送ってください。

イベントは`raw_started`(`{ runId }`)、`token`(次のテキスト断片)、`result`(`{ content }`、全文)、`aborted`、`error`(メッセージ)、Engineの代替接続が応答した場合の`fallback_used`、そして必ず最後の`done`です。

<a id="capability-api-150-professor-mari-actions"></a>

### Capability API 1.50: Professor Mariのアクション

新しい権限`mari-actions`を持つパッケージは、名前付きアクションをProfessor Mariに提供できます。自身のIDでサービスを1つ登録し、Mariの`package_service`ツールがアクションを一覧表示して、ユーザーの依頼で実行します。

```ts
export async function activate({ api }) {
  api.registerService("mari-actions:my-package", {
    list: () => [
      {
        name: "add-idea",
        summary: "Give a Creator an idea for a post.",
        inputs: { accountId: "The Creator.", text: "The idea." },
      },
    ],
    run: async (name, input, { signal }) => {
      const parsed = schemas[name]?.safeParse(input);
      if (!parsed?.success) return { ok: false, status: 400, error: "Invalid input." };
      return { ok: true, value: await doIt(name, parsed.data, signal) };
    },
  });
}
```

知っておくべきルールは次のとおりです。

- キーは登録するパッケージの`mari-actions:<package-id>`でなければなりません。権限がない場合や別パッケージのIDでの登録は例外になるため、Mariの実行対象は常に名指しされたパッケージに属します。
- `list()`は`{ name, summary?, inputs? }`の項目を返します。名前は1～80文字の英字、数字、`.`、`_`、`-`で、それ以外の項目は表示しません。Mariが読む`summary`と`inputs`は分かりやすく書いてください。表示・実行できるのは先頭50アクションだけです。Mariが読む入力は各アクション最大40個で、入力名は80文字、各本文は300文字で切り詰めます。`list()`が5秒以内に応答しなければ、そのパッケージのアクションを省略します。
- `run(name, input, { signal })`は一覧にある名前と最大64,000文字の通常のJSONオブジェクトでのみ呼ばれます。モデル由来の入力なので、処理前に自分のスキーマで検証してください。`{ ok: true, value }`または`{ ok: false, status?, error }`を返します。Mariが読むエラー本文は先頭2,000文字です。ユーザーがMariを停止するか5分経つと`signal`が中断され、Engineは待機をやめるので、処理も停止してください。
- EngineはMariが読む前に`value`のデータURLを省き、長い応答を切り詰めます。ファイルではなくIDと短い本文を返してください。
- 一覧取得は読み取り専用です。実行はすべてMariのPermissions modeで変更と数えます。Planは拒否し、Manualはユーザーが承認するまで待ちます。Engineはパッケージのアクションをプレビュー・取り消しできないため、**Undo**(元に戻す)ボタンのある変更カードは出ません。戻しにくい変更には独自の取り消しアクションを用意してください。このため、Planは読み取りだけのアクションも拒否します。
- パッケージを無効化・削除するとアクションも消えます。

1.50より古い`capabilityApi`を宣言したマニフェストでは`mari-actions`を拒否します。

### Capability API 1.36: パッケージの実績

新しい`achievements`権限を持つパッケージは、ホームの**Achievements**(実績)パネルにバッジを追加し、解除済みかどうかを読み取り、解除できます。パネルではEngine自身のバッジの後に、パッケージ名を見出しにしたセクションで表示されます。

```ts
export async function activate({ api }) {
  api.registerAchievements([
    { id: "first_run", title: "First Run", description: "Ran the package once.", iconPath: "art/first-run.png" },
    {
      id: "ten_runs",
      title: "Regular",
      description: "Ran the package ten times.",
      target: 10,
      readProgress: () => runs,
    },
  ]);
  // Later, when the package decides a badge is earned:
  if (await api.runtime.achievements.unlock("first_run")) celebrate();
}
```

知っておくべきルールは次のとおりです。

- IDには`<packageId>.<id>`という名前空間が付きます。組み込みのIDにはドットがないため、両者は衝突しません。ホストはローカルIDと名前空間付きIDのどちらも受け付けますが、パッケージ自身が登録していないIDは拒否します。
- `unlock(id)`が`true`を返すのは、そのバッジを実際に解除した呼び出しだけです。`isUnlocked(id)`と`list()`は状態を読み取ります。`list()`はパッケージ自身のバッジを進捗付きで返します。
- 計数はパッケージが担当します。段階のあるバッジには`target`と`readProgress`コールバックを両方設定するか、両方とも省略します。数が目標に達すると、Engine自身の段階のあるバッジと同じ確認処理で解除します。カウンターは永続化ホストに保持してください。コールバックが例外を投げるか、**2秒**以内に完了しない場合は、0として報告され、ログに記録されます。ツールと同様、この制限が対象とするのは非同期の待機だけです。イベントループをブロックする同期処理は中断できません。
- `iconPath`はパッケージのアセットルート内のパスで、パッケージのアセット配信ルートから提供されます。未解除のカードには引き続き鍵のアイコンが表示されます。画像を読み込めない場合は、`icon`(デフォルトは`trophy`)にフォールバックします。
- `title`と`description`は表示テキストです。言語パックは`capabilityAchievements.<packageId>.<id>.title`と`.description`で上書きできます。
- 上限は**パッケージごとに32個のバッジ**です。バッチ内に無効な項目が1つでもあれば、何も登録しません。
- パッケージを非アクティブにするか削除すると、そのバッジは表示されなくなります。Engine自身のバッジと同様に解除の記録は残り、パッケージが戻ると再び表示されます。

`api.registerAchievements`と`api.runtime.achievements`が存在するのは、このAPIに対応した新しいEngineだけです。そのため、これらを使用するパッケージは`capabilityApi` 1.36を宣言します。

<a id="capability-api-135-agent-home-widgets"></a>

### Capability API 1.35: エージェントのHomeウィジェット

エージェントパッケージはHomeウィジェットのグリッドへ最大3枚のカードを提供できます。Engineが自動で配置することはありません。ユーザーが**Home widgets**(ホームのウィジェット)ウィンドウで追加、非表示、復元を行い、カードはそこでエージェントの下にまとめられます。並べ替えはHomeでドラッグして行います。Engineはグリッド、枠、配置を担当し、パッケージはカードの中身を担当します。

`home-widget`スロットとウィジェット定義は一緒に宣言します。

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 35 },
  "kind": ["agent"],
  "permissions": ["ui"],
  "entrypoints": { "client": "client.js" },
  "contributions": {
    "slots": ["home-widget"],
    "homeWidgets": [
      {
        "id": "latest",
        "label": "Latest Posts",
        "description": "The newest posts from the feed.",
        "size": "large",
        "iconPath": "art/widget.png",
        "accent": "violet",
        "surface": "solid",
        "header": "banner"
      }
    ]
  }
}
```

- `id`は小文字のkebab-caseで最大64文字、パッケージ内で一意です。
- `label`(1～80文字)は**Home widgets**ウィンドウの表示文で、`description`(最大200文字)はカードに渡されます。言語パックは`localizations.<locale>.homeWidgets.<id>.label`と`.description`で上書きできます。
- `size`は`compact`か`large`です。大きいウィジェットはグリッド内でより多くの場所を使います。
- `icon`はEngineのアイコン名(`activity`、`bell`、`calendar`、`chart`、`circle`、`clock`、`file`、`flame`、`heart`、`image`、`list`、`message`、`sparkles`、`star`、`zap`)です。`iconPath`はパッケージの画像(`gif`、`jpg`、`jpeg`、`png`、`webp`)で、`files[]`への登録が必要です。
- `accent`、`surface`、`header`はEngineの表示プリセットを選びます。

パッケージが`ui`権限とクライアントエントリーポイントを持つ`agent`でない、スロットと`homeWidgets`を一緒に宣言していない、IDが重複する、または`capabilityApi`が1.35より古い場合はインストールを拒否します。

Engineはパッケージのクライアント要素を`view="widget"`でマウントします。通常の`packageId`、`packageVersion`、`localization`に加え、`capabilityProps`は次を持ちます。

- `widgetId`、`widgetLabel`、`widgetDescription`、`widgetIcon`、`widgetIconPath`、`widgetAccent`、`widgetSurface`、`widgetHeader`: 描画するカードの定義です。1つのバンドルで宣言済みの全ウィジェットを描画できます。
- `active`: Homeを表示し、カードも見えるときだけ`true`です。`false`ではポーリングとアニメーションを停止してください。
- `onOpenNoodle()`: パッケージ自身のHomeブラウザータブを開きます。名前にかかわらず、`home-browser-tab`スロットを宣言したすべてのパッケージで使えます。そのタブがなければ、この関数も`onOpenPost`も何もしません。
- `onOpenPost(id)`: 自身のHomeブラウザータブで項目を開きます。`id`は最大128文字の文字列で、それ以外は無視します。タブの`view="browser"`要素に`focusPostId: id`を渡します。表示後に`onFocusPostHandled()`を呼び、フォーカスの再適用を防いでください。別タブへ切り替えると保留中のフォーカスは破棄されます。

ウィジェットはエージェントの小さな表示であり、2つ目のコピーではありません。小さく保ち、大きな操作はブラウザータブへ案内してください。

### Capability API 1.34: 独自のキャラクターシートを持つクリーチャー

図鑑のクリーチャーは、ルールセット自身のフィールドを使うキャラクターシート`sheet`を持てます。必要な部分だけのシートでも構いません。戦闘は仲間とまったく同じ方法で構築するため、体力、防御、セーヴ、イニシアチブ、速度、リストの能力はルールセット自身の宣言から決まり、能力のコストをクリーチャー自身のプールから支払います。この場合シートと並んで`health`、`defense`、`initiativeModifier`、`speed`、`abilities`、`saves`を指定せず、独自のブロック行動を持つことはできません。

```json
{
  "capabilityApi": { "major": 1, "minor": 34 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/creatures.json"] } }
}
```

インストール時の検査では1.27と同じく、ルールセットとインストール内のすべてのカタログファイルのバイト列を読みます。クリーチャーのシート行は、そのリストへ供給するカタログの項目を`_catalog: "<catalog>/<entry>"`で指定できます。Engineは図鑑とともにそのカタログも戦闘用に読み込みます。1.20～1.33と同じ理由でバージョンの宣言が必要です。キーを読めないEngineは厳密なカタログファイル全体を拒否するため、同梱するパッケージは1.34を宣言します。権限は不要です。

### Capability API 1.33: リアクションのトリガー

カタログ項目の`mechanics.reaction`は`true`だけでなくオブジェクトにできます。`on`はリアクションのきっかけとなるイベント、`at`はリアクションの対象を指定し、`cancels`は保留中の行動そのものを取り消します。

```json
{
  "capabilityApi": { "major": 1, "minor": 33 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

`on`は所持者に効果が当たる前の`aimed`、または被害を受けたあとの`harmed`で、`on`を設定すると、そのイベントのリアクションメニューに項目が追加されます。`at`はそのイベントを引き起こした相手を自動指定する`source`か、項目本来の対象を保つ`chosen`です。すでに起きたことは取り消せないため、`cancel`できるのは`aimed`だけです。取り消した行動のコストは、リアクションを行うか誰かに尋ねる前に支払い済みなので消費されたままです。

`"reaction": true`のままの項目は、自分のターンで使わないと指定するだけで、選択肢として提供するには不十分です。どのメニューにも出ず、新しいバージョンも必要ありません。オブジェクト形式には、1.20～1.32と同じ理由でバージョンの宣言が必要です。オブジェクトを読めないEngineは厳密なカタログファイル全体を拒否するため、同梱するパッケージは1.33を宣言します。権限は不要です。

### Capability API 1.32: 独自に攻撃数を制限する武器

攻撃ソースは自身のリストの真偽値列`strikesCappedBy`を宣言できます。その列が有効な行は、リストの`strikes`が何回でも1回の攻撃だけを得ます。そのため、ターンに1回撃つ武器は1発のまま、リストのほかの武器はシートどおりの回数を振れます。SRD 5.1のLoading特性の「通常の攻撃回数に関係なく、アクション、ボーナスアクション、リアクションで射撃する際に撃てる弾薬は1つだけ」という規則のために存在します。

```json
{
  "capabilityApi": { "major": 1, "minor": 32 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

`strikes`の併記が必要で、なければ拒否します。1消費で1回のリストなら、もともと全行が1回に制限されているためです。1.20～1.31と同じ理由でバージョンの宣言が必要です。キーを読めないEngineはルールセット全体を拒否するため、同梱するパッケージは1.32を宣言します。権限は不要です。

### Capability API 1.31: ホストの生成サービスとの統合

サーバーパッケージは`api.runtime.integrations`で現在のEngineのLLM、画像、動画サービスを使えます。マニフェストにCapability API 1.31を宣言し、有効化時に統合ホストの利用可否を確認してください。古いEngineは有効化前に新しいAPI要件を拒否します。プロバイダー操作には`network`、メディアの保存、一時配置、削除には`storage`権限が必要です。

- `llm.createProvider(...)`はカスタム要求パラメーターやヘッダーを含め、Engineのプロバイダーファクトリーと同じ接続設定を受け付けます。返すプロバイダーは`chat`、`chatComplete`、`embed`、`maxContextValue`、`maxTokensOverrideValue`をサポートし、認証情報のプロパティは公開しません。
- `llm.localSidecar()`は同じファサードでホストのローカルサイドカープロバイダーを返します。
- `llm.withFallback(...)`は同じパッケージホストで作ったプロバイダーを包み、Engineの受付制御、フォールバック通知、プロバイダー選択動作を維持します。
- `images.generate(...)`と`videos.generate(...)`はキャンセル、要求ログ、ネットワーク検査、メディアキューを含むEngineの実装を使います。呼び出し元の`signal`とUIの`debugMode`があれば転送してください。1.816以降では、画像リクエストの`animation`でループするGIFを要求します([Capability API 1.816](#capability-api-1816-animated-gif-images)を参照してください)。
- `images.save`、`images.remove`、`images.stage`、`images.sweepStaged`はギャラリーの安全な書き込みと一時ファイルのライフサイクルを再利用します。`videos.save`と`videos.remove`は動画の保存経路を再利用します。`images.resolveNovelAiRequestSize`はホストのNovelAIサイズ正規化を使います。動画時間と公開参照アップロードの正規化も、`videos.resolveDuration`と`videos.resolveReferenceUpload`で利用できます。
- `speech.transcribe(audio, { filename, mimeType, signal })`は、録音した音声をユーザーが**Connections**(接続)の**Jobs**(役割)ボックスにある**Dictation**(音声入力)の設定で設定した音声認識サーバーへ送り、文字起こしの結果を返します。そのサーバーがオフのあいだは`null`を返すので、パッケージは自前の文字起こしを使い続けます。ホストのURLポリシー(`STT_LOCAL_URLS_ENABLED`)とサイズ・時間の制限を適用し、保存されたキーは公開しません。`speech`は任意で、新しいCapability APIを宣言する必要はありません。`typeof api.runtime.integrations?.speech?.transcribe === "function"`を確認し、古いEngineではフォールバックしてください。

共有の要求・結果型は`@marinara-engine/shared`からエクスポートされます。パッケージ固有のプロンプト構築と処理の調整はパッケージに置き、プロバイダーI/OにはEngineのサービス実装をコピーせず、これらのホスト入口を呼んでください。純粋なヘルパーや型は引き続きバンドルできます。

<a id="capability-api-1881-what-a-video-connection-makes"></a>

### Capability API 1.881: 動画用の接続で作れるもの

保存済みのGlobal galleryの画像を`api.runtime.integrations.videos.animateGalleryImage`で動かすパッケージは、プロンプトを自分で書きます。`api.runtime.integrations.videos.describe(connectionId)`を使うと、何に合わせて書けばよいかがわかります。保存済みの動画用の接続のIDを受け取り、次の値を返します。

- `minSeconds`と`maxSeconds`: 最も短いクリップと最も長いクリップの長さ(秒単位の整数)です。`animateGalleryImage`で1秒と60秒をそれぞれ要求したときに、実際に使われる長さです。その間の長さを指定しても、モデルが対応する最も近い長さに変わることがあります。サービスが画像から1種類の長さのクリップしか作らない場合、両方の値は同じになります。
- `promptMaxLength`: プロンプトのうち、サービスに届く最大文字数です。これより長いプロンプトはEngineが短くします。`animateGalleryImage`は、20,000文字を超えるプロンプトを受け付けません。
- `startsFromPicture`: クリップがその画像から始まらない場合は`false`です。モデルが画像を受け取らないか参照としてしか使わない場合や、ComfyUIまたはSwarmUIのワークフローに画像を入れる場所がない場合があります。そのときは、シーン全体をプロンプトで説明してください。
- `instructions`: ユーザーがその接続に設定した**Video prompting instructions**(動画プロンプトの指示)です。なければ`""`です。プロンプトを書くモデルに向けた指示なので、そのモデルに渡し、プロンプトにそのまま写さないでください。

必要な権限は`network`だけです。画像は開きませんが、モデルが何を受け付けるかをOpenRouterやAtlas Cloudに問い合わせることがあります。存在しない接続や動画用ではない接続を指定すると、`animateGalleryImage`と同じくエラーになります。キー、アドレス、モデルはEngine内にとどまります。

NanoGPTなど、作れるクリップの長さをEngineに知らせないサービスもあります。その場合、`maxSeconds`はEngineが要求する最大の長さである60になり、実際のクリップはそれより短くなることがあります。

ユーザーはいつでも接続を変更できるので、プロンプトを書く前に毎回呼び出してください。古いEngineにはこのメソッドがないため、`typeof api.runtime.integrations?.videos.describe === "function"`を確認し、ない場合は長さを自分で決めてください。パッケージが1.881を宣言する必要はありません。

<a id="package-audio"></a>

### パッケージの音声

Capability API **1.381**以降では、`__MARINARA_HOST__.services.audio`がEngineの再生機能と
アセット選択を提供します。パッケージのマニフェストにこのマイナーバージョンを宣言し、パッケージと一緒にEngineもアップデートしてください。
読み上げは引き続き`services.tts`を使い、音楽と効果音には`services.audio`を使います。
`services.tts.ttsService.speakSequence(requests, id?, options?)`は、1.381以降で`options.audioConnectionId`を受け付けます。
指定した読み上げ用接続をすべてのチャンクに適用し、各リクエストの声は維持します。
通常のデフォルトを使う場合は未定義のままにし、従来のTTS設定を明示的に使う場合は`""`を渡してください。
不明、削除済み、隔離中、または読み上げ用でない`audioConnectionId`は無視され、通常の読み上げ用接続の解決に進みます。
保存済みの読み上げ用の選択、デフォルト/フォールバック接続、従来の設定の順に解決します。
保存済みの選択自体が使えない場合は、ほかの接続を使わずに再生を拒否します。
特定の接続を必要とするパッケージは、再生前に保存済みのIDを検証してください。

行の再生前に音声クリップを作るには、[Capability API 1.835](#capability-api-1835-prepare-voice-clips-ahead)を参照してください。

読み上げる前に行のテキストをSpeakと同じ方法で整えるには、[Capability API 1.858](#capability-api-1858-clean-speech-text-the-way-speak-does)を参照してください。

- `createPlayer()`は、`unlock()`、`playMusic(tag, assets?)`、
  `stopMusic(immediate?)`、`playSfx(tag, assets?, loopCount?)`、`setVolumes({ music, sfx })`、
  `setMuted(boolean)`、`dispose()`を持つ独立したプレイヤーを返します。音量は0から1です。`assets`はタグをキーとするレコードで、
  各エントリーは`{ path: string, url?: string }`を持ちます。パスには既存のGameアセットサーバーを使い、
  `url`にはパッケージ独自のアセットを指定できます。再生には、Engineのクロスフェード、自動再生の再試行、
  効果音プールを再利用します。音声を開始するときは、ユーザー操作の中で直接`unlock()`を呼び出してください。ブラウザーの自動再生ルールは引き続き適用されます。
- マウント中のパッケージ画面に1つのプレイヤーを保持し、アンマウント時に`dispose()`を呼び出してください。破棄すると、
  そのプレイヤーの音声が完全に停止し、コンテキストとユーザー操作のリスナーが解放され、以降の呼び出しは何もしなくなります。
  Gameやほかのパッケージのプレイヤーは停止しません。画面を再度マウントするときは、新しいプレイヤーを作成してください。
- `getAssetManifest()`は、EngineのAPIクライアント経由で`/api/game-assets/manifest`を取得し、
  `{ scannedAt, count, assets, byCategory }`を返します。各アセットは`tag`、`category`、`subcategory`、`name`、
  `path`、`ext`を持ちます。再生には`manifest.assets`を渡してください。生成アセットを追加したあとは、必要に応じて再取得してください。
- `selectDefaultMusic(cue, manifest, { currentTag?, genre? }?)`は、既存の音楽タグまたは`null`を返します。
  キューは`home`、`combat`、`boss`、`happy`、`tense`、`sad`、`bond`です。Gameの音楽スコアリングを再利用し、
  状態に基づくライブラリーだけを使います。ほかのGameのエリアや段階ごとのトラック、および生成されたパッケージのコンテキストトラックは
  除外されます。合う音楽を維持するには、現在のタグを渡してください。音量が変わったときではなく、キューが
  変わったときに再選択してください。組み込みのキューが同じトラックを使うこともあります。このヘルパーは音楽を生成せず、
  雰囲気ごとに別の曲があることも保証しません。

Capability API **1.857**以降では、`registerMusicSource(packageId, source)`を使うと、パッケージはクリップを再生するだけでなく、
音楽プレイヤーそのものとして動作できます。Engineはこのソースを音楽ソースのピッカーに`package:<id>`として表示します。
この`<id>`は、Music DJエージェントの設定にある、そのパッケージ用のMusic DJプロンプトテンプレートの名前でもあります。
このときMusic DJはSpotifyやYouTubeのツールを使わずに動き、`local_music_control`のインテントを1つずつ
`source.play(intent)`に渡します。Game modeでは、シーンが変わるたびにEngineが`source.setScene({ state, tier })`を呼び出します。
ソースは`{ id, label, play(intent), stop() }`を持ち、任意で`setVolume(v)`、`setMuted(m)`、`setActive(active, chatId?)`、
`setScene(scene)`も持てます。音声とプレイヤーの状態はパッケージが保持し、Engineは共有のミニプレイヤーを表示して
ユーザーの選択を転送するだけです。`registerMusicSource`は登録を解除する関数を返します。同じパッケージから同じIDを
もう一度登録すると置き換わり、別のパッケージが同じIDを登録しようとすると拒否されます。ユーザーがプレイヤーをオフにするか
別のソースを選ぶと、Engineは`setActive(false)`を呼び出してから`stop()`を呼び出します。ソースのメソッドが投げた例外は
ログに記録され、呼び出し元には渡されません。古いEngineに備えて、この関数の有無を確認してから使ってください。

Engineが返した生成結果`{ tag, path }`は、
`player.playMusic(tag, { [tag]: { path } })`で再生してください。生成とプロバイダー選択はサーバー側にとどめます。パッケージは
プロバイダーリクエストを複製したり、保存済み認証情報にアクセスしたりしてはいけません。明示的にオンにした音楽や効果音の生成には、Engineの生成エンドポイントを
使ってください。生成用のコンテキストキーは、パッケージのワールドとキューごとに
分けてください。生成に失敗したトラックや使えないトラックは、`selectDefaultMusic`にフォールバックできます。

### Capability API 1.341: ホストのランタイムサービスと共有サーバーライブラリー

パッケージのサーバーがEngineサービスのコピーをバンドルすると、そのサービスの2つ目のインスタンスが動き、それぞれが独自の状態を持ちます。Intiface接続、接続の受付制御、チャットメタデータのキュー、サービスレジストリーが、それぞれ別になります。Capability API 1.341は、代わりにEngineで動いているインスタンスにアクセスする`api.runtime`のメンバーを追加し、パッケージのサーバーがいくつかのライブラリーをバンドルせずにEngineから使えるようにします。新しいメンバーはすべて`CapabilityRuntimeHost`では任意なので、使う前に存在を確認してください。

- `runtime.services.get(key)`は、パッケージが`api.registerService`で登録したサービスを返します。サービスが存在しない場合や共有ルームでの生成中は`null`を返します。Engine自身のレジストリーを読むので、すべてのパッケージから同じサービスが見えます。`agent-runtime:`と`mari-actions:`のキーは常に`null`を返します。これらを読むのはEngineだけです。`hostOnly`(Capability API 1.388)で登録したサービスも、登録したパッケージを含むすべてのパッケージに`null`を返します。
- `runtime.commands.parse(content)`、`strip(content)`、`instructions()`は、Engineの文法とすべてのパッケージが登録したタグを使ってConversationのコマンドを読み取ります。
- `runtime.logger.isLevelEnabled(level)`は、Engineのロガーが現在そのレベルのログを書き込むかどうかを返します。
- `runtime.persistence.patchChatMetadata(chatId, patch, { touchUpdatedAt })`は、Engineのキューを使うメタデータのパッチです。キューはチャットごとに1つで、Engine自身の書き込み処理と共有し、共有ルームのガードと書き込み順序番号を使います。パッチに含まれるキーはそのキーを置き換え、ほかのキーはすべて残ります。`patch`には、現在のメタデータを引数に取る関数も渡せます。同じチャットの`withChatLock`内では、そのロック内で実行します。その中のパッチは1つずつ実行され、それぞれ直前のパッチの結果を読み取ります。すべてが完了するとロックが解除されます。実行中のパッチの関数が待機するパッチ(たとえば`await wardrobe.setActive(...)`)は、その関数自身の書き込みより先に書き込まれるため、変更したキーだけを返してください。その中で`await`なしに開始したパッチは、その書き込みとの順序が保証されないので、awaitで待ってください。`updateChatMetadata`と同様に、すでに存在しないGlobal galleryの画像への新しい参照は拒否します。
- `runtime.persistence.appendMessages(chatId, messages)`は、各メッセージを最初のスワイプとともに一括で追加し、追加したメッセージを返します。`createChatNote`と`createChatInfluence`は、Conversationから接続先のRoleplayへ、ノートまたは1回限りの影響を追加します。この4つの永続化メンバーには`chat-write`が必要です。
- `runtime.persistence.updateCharacterStatus(chatId, characterId, { status, activity, duration })`は、Conversationの返信後にEngineが行う処理と同じ方法で`[schedule_update]`を適用します。キャラクターカードに一時的なステータスを設定し、期限が切れるまで全チャットでそのキャラクターに表示します。`status`は`online`、`idle`、`dnd`、`offline`のいずれかで、`activity`は500文字までです。この2つのうち少なくとも一方が必要です。`duration`はコマンドと同じ形式で指定します(`2h`、`30m`)。省略した場合や読み取れない場合は60分間続き、最長でも1週間です。`{ status, activity, expiresAt }`を返し、何も変わらなければ`null`を返します。ユーザーが手動で設定したステータスを保持し、共有ルームではそのルームのルーチンを維持します。無効な更新、Conversationではないチャット、チャットに参加していないキャラクターへの更新は拒否され、`chat-write`が必要です。1.341対応を報告する最初のEngineがリリースされた後にCapability API 1.341へ追加されたため、`typeof api.runtime.persistence.updateCharacterStatus === "function"`を確認し、存在しない場合はステータスの変更をスキップしてください。
- `runtime.integrations.admission`はEngineの接続の受付制御なので、パッケージのバックグラウンド処理は、同じ接続でのユーザー自身の要求を待ちます。`withProvider(provider, connectionId, mode)`は、同じパッケージの統合機能で作ったプロバイダーを包みます。`run(connectionId, mode, operation)`は1回の試行を実行し、`tryBackground(connectionId)`は接続が使われていないときにバックグラウンド枠を取得します。`isFailure(error)`はEngineのビジー状態や拒否のエラーを識別します。枠を予約するだけなので、権限は必要ありません。
- `runtime.integrations.haptics`(`status`、`connect`、`executeCommand`)は、Engineの1つのIntiface Central接続を使います。`network`が必要です。
- `runtime.integrations.spotify`(`commandsAvailable`、`playSong`)はMusic DJエージェントのSpotifyアカウントを使います。`playSong`は`ConversationSpotifyCommandError`で拒否します。コード`spotify_unavailable`と`missing_playback_scope`はSpotifyが設定されていないことを示すので、何も表示せずにそのコマンドを破棄してください。`network`が必要です。
- `runtime.integrations.speech.transcribeLocal(wav)`は、**Connections**(接続)でダウンロードしたLocal Whisperモデルを使ってPCM WAV録音を文字起こしします。モデルがダウンロードされていない場合は、Engineのメッセージで拒否します。`network`が必要です。
- `runtime.integrations.images.addToChatGallery(input)`は、`images.save`で保存した画像をチャットのギャラリーに載せます。`images.persistToEntityGalleries(input)`は、Engineが生成した画像と同じように、画像に登場するキャラクターとペルソナのギャラリーに載せます。どちらも`storage`が必要です。

**バンドルしたコピーは使いません。** これらのメンバーがない場合、パッケージはその機能に新しいMarinara Engineが必要だと報告します。プロバイダーレジストリー、ローカルサイドカー、接続の受付制御、ハプティクス、Spotify、ロガー、レジストリー、ストレージのキューなど、状態を持つEngineサービスのバンドル済みコピーには決してフォールバックしません。2つ目のコピーがあると、Engineが1か所で管理する状態が分かれてしまうからです。純粋なヘルパーや型は引き続きバンドルできます。

**共有サーバーライブラリー。** パッケージのサーバーは、`zod`、`adm-zip`、`dotenv`、`nanoid`、`jsonrepair`をバンドルから外し、名前でインポートできます。これは、すでに利用できる`@huggingface/transformers`、`onnxruntime-node`、`onnxruntime-web`、`sharp`、`pino`、`pino-pretty`、`undici`と同じです。Engineは、サーバーが宣言した依存関係をNodeのパッケージリゾルバーで解決し、各パッケージのホスト管理下のランタイムコピー内に管理されたリンクを作成します。直接の依存関係、ホイストされた依存関係、一部だけホイストされた依存関係に対応し、`DATA_DIR`がEngineのチェックアウトの外にある場合も動作します。Zodは互換性のための例外です。パッケージの`zod`インポートは完全な`zod-v3`依存関係に解決され、デフォルト、名前付き、CommonJS、サブパスのエクスポートがすべて含まれます。ほかのライブラリーはEngineとまったく同じモジュールインスタンスを使います。Engine自身の`zod`インポートは、引き続きネイティブのZod 4に解決されます。上記の名前は、引き続き`packages/server`の直接の本番依存関係です。管理されたスナップショットは、宣言された依存関係にリンクします。`ws`のような、宣言されていない依存先の依存関係は、共有ライブラリーの契約には含まれません。存在しない任意のライブラリーはスキップし、インストール済みの開発ツールは引き続き利用できます。Zod 3のエイリアスがない場合や互換性がない場合は、パッケージが黙ってネイティブのZod 4を読み込むのではなく、有効化を明示的に失敗させます。ホストの依存関係の設定に失敗しても、要求されたパッケージのバージョンとロールバック用メタデータは保持します。Engineの依存関係を修復したあとは、パッケージを再インストールせずに有効化を再試行できます。Windowsではこれらのリンクにジャンクションを使います。ソースとランチャーからのインストール、AndroidとTermux、両方のDockerイメージは、同じ依存関係の解決契約を使います。サーバーの依存関係の実体があるフォルダーを利用できる場合は、従来の共有データリンクを更新します。リンクではない既存のフォルダーはそのまま残し、新しいランタイムコピーはその従来のデータリンクに依存せずに依存関係を解決します。パッケージ自身が宣言してバンドルした依存関係のツリーは、そのまま維持されます。

起動時には、既知のZod移行エラーによって無効になった従来のAPI-1パッケージを、通常の互換性とファイルの整合性の検査を通して再試行します。これにより、修復したEngineは、マップやほかのパッケージデータを削除せずに、すでに失敗したインストールを復旧できます。ほかのエラーメッセージで無効になったパッケージは、そのまま無効にしておきます。過去のレジストリーのエントリーにはエラーメッセージしか記録されていないため、復旧では従来の`innerType`とネストした`curve`のエラーに厳密に一致するものを識別します。

**宣言。** これらを使うパッケージは、`schemaVersion: 2`、`capabilityApi: { major: 1, minor: 341 }`、`builtAgainst`を宣言し、`engine`の範囲は維持します。`schemaVersion: 1`のマニフェストは機能APIに対して検査されないので、バージョン2に変更してください。判定の基準はEngineのバージョンではなく機能APIです。これらのメンバーがないEngineはインストールやアップデートを拒否し(「Package requires capability API 1.341; this Engine supports ...」)、そのパッケージをアップデートの一覧から外し、インストール済みバージョンの実行を続けます。
