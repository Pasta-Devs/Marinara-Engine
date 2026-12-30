# 기능 스위치

일부 서버 동작은 선택 사항입니다. **Settings → Advanced → Features**(설정 → 고급 → 기능)에서 켭니다. 모든 스위치는 처음에 꺼져 있습니다.

변경은 즉시 적용됩니다. 서버 재시작이나 페이지 새로고침은 필요 없습니다.

<a id="overview"></a>

## 스위치 한눈에 보기

| 스위치 | 설정 키 | 기본값 | 환경 변수 |
| --- | --- | --- | --- |
| **Reuse lorebook group picks**(안정적인 로어북 선택) | `stableLorebookGroupPicks` | 꺼짐 | `LOREBOOK_STABLE_GROUP_WINNERS` |
| **Retry provider connection errors**(실패한 프로바이더 호출 재시도) | `providerRetry` | 꺼짐 | `PROVIDER_RETRY_TRANSIENT_ERRORS` |
| **Lorebook and tool stats**(로어북 및 도구 통계) | `usageAndActivationStats` | 꺼짐 | 없음 |
| **Keep deleted Conversation messages**(삭제된 채팅 메시지 복구) | `messageTrash` | 꺼짐 | 없음 |
| **Vectors on for new lorebooks**(새 로어북의 벡터 켜기) | `newLorebookVectors` | 꺼짐 | `LOREBOOK_NEW_BOOK_VECTORS` |
| **Weighted shuffle**(가중치 셔플) | `weightedShuffle` | 꺼짐 | 없음 |

설정에서 `features`를 검색하면 해당 섹션으로 이동합니다.

<a id="switches"></a>

## 스위치

<a id="stable-lorebook-picks"></a>

### 로어북 그룹 선택 재사용하기

설정 키: `stableLorebookGroupPicks`. 환경 변수: `LOREBOOK_STABLE_GROUP_WINNERS`.

켜짐: 로어북 포함 그룹은 일치하는 후보가 같은 동안 해당 채팅에서 같은 승자를 유지합니다. 다른 채팅이나 후보 집합은 다르게 선택할 수 있습니다.

꺼짐: 생성할 때마다 승자를 다시 추첨합니다.

<a id="retry-failed-provider-calls"></a>

### 제공자 연결 오류 재시도하기

설정 키: `providerRetry`. 환경 변수: `PROVIDER_RETRY_TRANSIENT_ERRORS`.

켜짐: 거부되거나 도달 불가능한 연결, 또는 게이트웨이 502/503을 짧은 무작위 대기 시간 후 최대 두 번 재시도합니다. 텍스트가 도착하기 전만 해당됩니다. 504나 끊어진 연결은 재시도하지 않습니다. 연결에 폴백이 있으면 Marinara는 재시도하지 않고 즉시 폴백을 사용합니다.

꺼짐: 속도 제한만 재시도합니다.

<a id="lorebook-and-tool-stats"></a>

### 로어북 및 도구 통계

설정 키: `usageAndActivationStats`. 환경 변수는 없습니다.

켜짐: 응답이 정상적으로 저장되면 Marinara가 어떤 로어북 항목이 활성화되었는지 기록하므로, 로어북 편집기에서 사용 빈도에 따라 항목을 정렬하고 필터링할 수 있습니다. **Continue**(계속하기)로 추가한 텍스트는 활성화 기록을 남기지 않습니다.

Marinara는 사용자 지정 도구마다 호출된 횟수와 호출이 실패한 횟수도 셉니다. 도구 편집기에는 이 횟수와 최근 오류 5개가 표시됩니다. [채팅에서 도구가 잘 작동하는지 확인하기](../extending/custom-tools.md#see-how-a-tool-does-in-your-chats)를 참고하세요.

꺼짐: 아무것도 기록하지 않으며, 로어북 편집기와 도구 편집기는 통계를 숨깁니다.

<a id="recover-deleted-chat-messages"></a>

### 삭제된 Conversation 메시지 보관하기

설정 키: `messageTrash`. 환경 변수는 없습니다.

이름과 달리 이 스위치는 Conversation과 Roleplay 채팅에 모두 적용됩니다.

켜짐: 삭제한 채팅 메시지는 채팅 검색의 **Trash**(휴지통) 탭으로 갑니다. 30일 안에 그곳에서 **Restore**(복원)를 사용하세요. 그 뒤에는 완전히 삭제됩니다. Game 메시지와 롤백으로 인한 삭제는 여전히 영구적입니다.

꺼짐: 삭제한 메시지는 바로 제거됩니다.

### 새 로어북의 벡터 켜기

설정 키: `newLorebookVectors`. 환경 변수: `LOREBOOK_NEW_BOOK_VECTORS`.

켜짐: 새 로어북은 **Vectors**(벡터)가 켜진 상태로 시작하므로 항목을 바로 벡터화하고 의미로 찾을 수 있습니다.

꺼짐: 새 로어북은 **Vectors**가 꺼진 상태로 시작합니다. 키워드는 계속 작동하며, 나중에 로어북에서 **Vectors**를 켤 수 있습니다.

이 스위치는 자체 **Vectors** 값 없이 만드는 로어북의 시작값만 정합니다. **Create lorebook**(로어북 만들기)(스위치가 표시되어 해당 로어북의 값을 바꿀 수 있음), 파일에 자체 설정이 없는 가져오기, Game mode나 Lorebook Keeper가 만드는 로어북이 해당됩니다. 기존 로어북은 자체 설정을 유지합니다. Professor Mari가 만드는 로어북은 이미 **Vectors**가 켜진 상태로 시작합니다.

<a id="weighted-shuffle"></a>

### 가중치 셔플

설정 키: `weightedShuffle`. 환경 변수는 없습니다.

켜짐: Shuffle 풀의 각 모델에 가중치가 있으며, 가중치가 높은 모델일수록 더 자주 선택됩니다. 가중치 입력란은 채팅 모델 선택 창의 Shuffle 목록에서 각 모델 옆에 표시됩니다. [일부 모델을 더 자주 고르기](../connections/organizing-connections.md#pick-some-models-more-often)를 참고하세요.

꺼짐: 풀의 모든 모델이 같은 확률로 선택됩니다. 저장된 가중치는 유지됩니다.

<a id="precedence"></a>

## 우선순위

1. **환경 변수.** 스위치의 환경 변수가 설정되어 있으면 기능을 켜든 끄든 저장된 스위치보다 우선합니다. Settings는 변수 이름과 함께 잠긴 스위치로 표시합니다. 빈 값은 미설정으로 봅니다.
2. **저장된 스위치.** **Settings → Advanced → Features**에 저장한 값입니다.
3. **기본값.** 꺼짐입니다.

| 변수 | 제어 대상 | 값 |
| --- | --- | --- |
| `LOREBOOK_STABLE_GROUP_WINNERS` | 로어북 그룹 선택 재사용 | `true`, `1`, `yes`, `on`은 켭니다. 다른 값은 끕니다. |
| `PROVIDER_RETRY_TRANSIENT_ERRORS` | 제공자 연결 오류 재시도 | `true`, `1`, `yes`, `on`은 켭니다. 다른 값은 끕니다. |
| `LOREBOOK_NEW_BOOK_VECTORS` | 새 로어북의 벡터 켜기 | `true`, `1`, `yes`, `on`이면 켜집니다. 그 밖의 값이면 꺼집니다. |

환경 변수는 확인할 때마다 읽으므로 `.env` 변경은 재시작 없이 적용됩니다.

<a id="for-developers"></a>

## 개발자용

<a id="where-the-settings-are-stored"></a>

모든 스위치는 앱 설정 `features`에 불리언 JSON 객체 하나로 함께 저장합니다. 기본값과 다른 값만 저장합니다. 누락된 키, 빈 객체, 읽을 수 없는 값은 모두 기본값, 즉 전체 꺼짐을 뜻합니다. 서버는 메모리에 사본을 유지하며, `features` 행에 쓰면 사본이 즉시 갱신됩니다. API는 `GET`과 `PUT /api/app-settings/features`입니다. `PUT`은 전체 객체를 대체하며 알 수 없는 키와 불리언이 아닌 값을 거부합니다.

레지스트리는 스위치 이름과 기본값을 담은 `packages/shared/src/schemas/feature-settings.schema.ts`입니다. `FEATURE_SWITCH_NAMES`, `FEATURE_SWITCH_DEFAULTS`, `featureSettingsSchema`에 스위치를 추가하고 영어 카탈로그의 `settings.features.<key>`(또는 `FeatureSwitchesSettings.tsx`의 `TEXT_KEYS`에 적은 다른 이름)에 레이블과 도움말을 작성하세요. `packages/client/src/components/panels/settings/FeatureSwitchesSettings.tsx`의 `SERVER_SWITCHES`에 넣으면 Settings에 표시됩니다. 서버는 `packages/server/src/services/features/feature-settings.ts`의 `isFeatureEnabled("<key>")`로 확인합니다. 클라이언트는 `packages/client/src/hooks/use-feature-settings.ts`의 `useFeatureEnabled("<key>")`를 사용합니다.

## 관련 가이드

- [설정 개요](settings-overview.md)
- [서버 설정 참고 자료](../CONFIGURATION.md#feature-switches)
- [메시지 작업](../chats/messages.md)
