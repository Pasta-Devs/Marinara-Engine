# 사용자 지정 에이전트 만들기

사용자 지정 에이전트는 직접 작성하는 도우미입니다. 지시 내용, 실행 시점, 바꿀 수 있는 대상을 모두 직접 정합니다. [다운로드 가능한 에이전트](built-in-agents.md) 중에 원하는 일을 하는 것이 없을 때 만드세요. 설치된 에이전트 중 비슷한 것이 있다면 **Agents**(에이전트) 패널에서 그 카드에 마우스를 올리고 **Copy agent**(에이전트 복사)를 클릭해 편집할 수 있는 사본을 만드세요.

시작하기 전에 [에이전트: 채팅을 도와주는 AI](agents-overview.md)를 읽어 보세요. 에이전트를 만들기만 해서는 실행되지 않습니다. 만든 뒤 채팅에 추가해야 합니다. 사용자 지정 에이전트는 모든 채팅 모드에서 동작합니다.

## 사용자 지정 에이전트 새로 만들기

1. **Agents** 패널을 여세요.
2. 위쪽에 있는 **Add**(추가) 버튼(더하기 아이콘)을 클릭하세요. 전체 화면 에이전트 편집기가 열립니다.
3. 제목 입력란에 이름을 입력하세요. 예를 들면 `Weather Reporter`입니다.
4. **Description**(설명)과 **Author**(작성자)를 채우세요.
5. **Pipeline phase**(파이프라인 단계)를 고르세요([Pipeline phase](#pipeline-phase) 참고).
6. **Custom agent abilities**(커스텀 에이전트 능력)에서 필요한 능력을 켜세요.
7. 에이전트가 만들어 낼 결과에 맞는 **Result type**(결과 유형)을 고르세요. 잘 모르겠다면 **Context injection**을 고르세요. 능력도, 엄격한 출력 형식도 필요 없습니다.
8. **Prompt template**(프롬프트 템플릿)에 에이전트 지시를 작성하세요.
9. 위쪽 막대에서 **Save**(저장)를 클릭하세요. 초록색 **Saved**(저장됨) 배지가 나타납니다.

이제 에이전트가 **Agents** 패널의 **Custom agents**(커스텀 에이전트) 섹션에 나타납니다. 사용하려면 채팅을 열고 **Chat settings**(채팅 설정)로 이동해 **Enable agents**(에이전트 활성화)를 켠 다음 **Custom agents**에서 에이전트를 추가하세요.

## Pipeline phase

**Pipeline phase**는 에이전트가 실행되는 시점을 정합니다.

- **Pre-generation**: 답변 전에 실행됩니다. 컨텍스트를 더하거나 프롬프트를 바꿀 수 있습니다.
- **Parallel**: 답변과 동시에 실행됩니다. 완성된 답변은 볼 수 없습니다.
- **Post-processing**: 답변 뒤에 실행됩니다. 답변을 읽을 수 있고, 일부 결과 유형에서는 답변을 고칠 수도 있습니다.

일부 결과 유형은 단계를 강제로 정합니다. **Text rewrite**는 단계를 **Post-processing**으로 바꿉니다. **Prompt patch**와 **Character activity**는 **Pre-generation**으로 바꿉니다.

Post-processing 에이전트에는 **Turn data access**(턴 데이터 접근) 섹션도 생깁니다. 여기에는 **Pre-generation injections**(생성 전 주입)와 **Parallel agent results**(병렬 에이전트 결과) 토글 2개가 있습니다. 이 토글을 켜면 같은 턴에 다른 에이전트가 만든 결과를 에이전트가 읽을 수 있습니다.

## Custom agent abilities

능력은 직접 켜야 쓸 수 있는 권한입니다. 토글을 켜기 전까지 각 능력은 차단됩니다.

- **Create lorebooks**(로어북 만들기): 로어 출력에 대상이 없으면 에이전트가 만든 로어북을 새로 생성합니다.
- **Edit lorebooks**(로어북 편집): 로어북 항목을 쓰거나 로어북 갱신 결과를 반환합니다.
- **Edit chat messages**(채팅 메시지 편집): 생성된 메시지 텍스트를 바꾸거나, 메시지에 이어 갈 선택지를 붙입니다.
- **Edit trackers**(트래커 편집): 게임, 캐릭터, 페르소나, 사용자 지정 트래커의 상태를 갱신합니다.
- **Change frontend styling**(프런트엔드 스타일 변경): 생성 중에 일시적인 시각 스타일을 적용합니다.
- **Change chat backgrounds**(채팅 배경 변경): 채팅 배경을 바꾸고 저장합니다.
- **Change character sprites**(캐릭터 스프라이트 변경): 채팅에 표시되는 캐릭터와 페르소나의 표정을 바꿉니다.
- **Control media playback**(미디어 재생 제어): Spotify, YouTube, 로컬 음악을 제어합니다.
- **Control haptic devices**(햅틱 기기 제어): 연결된 햅틱 기기에 정해진 범위 안의 명령을 보냅니다.
- **Edit about me details**(자기소개 상세 정보 편집): 채팅별 About me 텍스트를 바꿉니다. 공개 카드를 바꾸려면 여전히 승인이 필요합니다.
- **Trigger image generation**(이미지 생성 실행): 이미지 생성기에 이미지 프롬프트를 보냅니다.
- **Access vectors and embeddings**(벡터 및 임베딩 접근): 벡터 컨텍스트를 사용합니다. 벡터를 쓰면 Marinara가 의미로 텍스트를 검색할 수 있습니다.
- **Edit the main prompt**(메인 프롬프트 편집): 메인 모델에 보내는 프롬프트를 고칩니다.
- **Create character cards**(캐릭터 카드 생성): 새 캐릭터 카드를 제안합니다. 직접 검토하고 수락한 뒤에만 저장됩니다.
- **Choose active chat characters**(활성 채팅 캐릭터 선택): 현재 Conversation(대화)이나 Roleplay(롤플레이) 답변에 쓸 캐릭터를 채팅에 추가된 캐릭터 중에서 고릅니다.

**Edit lorebooks**를 켜면 **Lorebook writer**(로어북 작성) 섹션이 나타납니다. **Allow lorebook entry writes**(로어북 항목 쓰기 허용)를 켜고 **Target lorebook**(대상 로어북)에서 로어북 하나를 고르세요. 에이전트는 그 로어북에만 쓸 수 있습니다.

## Result type

**Result type**은 에이전트의 답을 Marinara가 어떻게 읽을지 정합니다. 대부분의 유형은 JSON을 기대합니다. JSON은 중괄호와 큰따옴표로 쓰는 텍스트 형식입니다. 필요한 능력을 켜기 전까지 유형은 흐리게 표시됩니다.

능력이 필요 없는 유형은 다음과 같습니다.

- **Context injection**: 생성 전에 텍스트를 더하거나, 생성 후에 메모를 기록합니다. 가장 쉽게 시작할 수 있는 유형입니다.

**Edit chat messages**가 필요한 유형은 다음과 같습니다.

- **Text rewrite**: 답변 뒤에 메시지 텍스트를 바꿉니다.
- **Interactive choices**: 메시지에 이어 갈 선택지를 붙입니다.

**Edit trackers**가 필요한 유형은 다음과 같습니다(정확한 형식은 [트래커 에이전트가 반환할 수 있는 내용](#what-a-tracker-agent-may-return) 참고).

- **Character Tracker**: 현재 등장한 캐릭터를 갱신합니다.
- **Persona Stats**: 페르소나의 상태 막대와 상태 문구를 갱신합니다.
- **Custom Tracker**: 사용자 지정 트래커 필드를 변경된 부분만으로, 또는 새 목록 전체로 갱신합니다.
- **Inventory Tracker**: 화폐, 착용 중인 장비, 지니고 다니는 물품을 갱신합니다.
- **Game state**: 세계 상태 형태의 게임 데이터를 갱신합니다.

그 밖의 유형에는 각각 필요한 능력이 따로 있습니다.

- **Lorebook update** (Edit lorebooks 또는 Create lorebooks): 로어북 항목을 만들거나 갱신합니다.
- **Image prompt** (Trigger image generation): 이미지 생성기에 장면을 그리도록 요청합니다.
- **Prompt patch** (Edit the main prompt): 프롬프트 섹션을 더하거나, 앞에 붙이거나, 교체합니다.
- **Frontend style** (Change frontend styling): 일시적인 스타일 효과를 적용합니다.
- **Background change** (Change chat backgrounds): 사용할 수 있는 배경을 골라 저장합니다.
- **Sprite change** (Change character sprites): 채팅에 표시되는 표정을 바꿉니다.
- **Spotify control**, **YouTube control**, **Local music control** (Control media playback): 재생을 제어합니다.
- **Haptic command** (Control haptic devices): 햅틱 기기에 정해진 범위 안의 명령을 보냅니다.
- **About me update** (Edit about me details): 채팅별 About me 텍스트를 갱신하고 공개 수정안을 제안합니다.
- **Character card creation** (Create character cards): 직접 승인할 수 있도록 편집 가능한 캐릭터 카드 하나를 제안합니다.
- **Character activity** (Choose active chat characters): 현재 답변에 쓸 캐릭터 카드를 고릅니다. 답변 전에 실행되며, 채팅에 추가된 캐릭터를 하나 이상 골라야 합니다.

<a id="what-a-tracker-agent-may-return"></a>

### 트래커 에이전트가 반환할 수 있는 내용

트래커를 수정하는 에이전트는 바뀐 내용만 반환할 수도 있고, 새 목록 전체를 반환할 수도 있습니다. 바뀐 내용만 반환하면 더 짧고, 에이전트가 필드를 빠뜨려도 삭제되지 않습니다. 아래 예시는 **Custom Tracker**용입니다. 처음에는 필드가 3개 있습니다. `Coins`는 12, `Torches`는 3, `Reputation`은 중립입니다.

바뀐 내용을 반환하려면 변경된 필드와 새 필드를 `updates`에, 삭제할 이름을 `removed`에 넣으세요. 둘 중 하나만 써도 됩니다. 이 답은 `Coins`를 바꾸고, `Rations`를 추가하고, `Torches`를 삭제하고, `Reputation`은 그대로 둡니다.

```json
{
  "fields": {
    "updates": [
      { "name": "Coins", "value": "10" },
      { "name": "Rations", "value": "4" }
    ],
    "removed": ["Torches"]
  }
}
```

짧은 형식은 `fields`를 생략하며 결과는 같습니다.

```json
{
  "updates": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ],
  "removed": ["Torches"]
}
```

모든 필드를 교체하려면 목록을 반환하세요. 이 답 뒤에는 `Coins`와 `Rations`만 남습니다. 빈 목록은 모든 필드를 삭제합니다.

```json
{
  "fields": [
    { "name": "Coins", "value": "10" },
    { "name": "Rations", "value": "4" }
  ]
}
```

바뀐 것이 없으면 에이전트는 `{}`를 반환할 수 있습니다.

- **이름**: Marinara는 필드를 이름으로 찾습니다. 대소문자와 불필요한 공백은 상관없습니다. 이름이 없는 필드는 무시됩니다. 목록 전체를 반환하면 잠금이 있는 필드를 빼고는 이름이 에이전트가 쓴 그대로 저장되므로, 정확한 이름을 쓰라고 지시하세요.
- **값**: 텍스트는 큰따옴표로 감싸세요. 숫자는 따옴표가 있어도 되고 없어도 됩니다. Marinara는 `10`을 텍스트 `"10"`으로 저장합니다.
- **잠금**: [잠긴](../roleplay/hud-and-trackers.md#lock-mode) 값은 그대로 유지됩니다. `removed`로도, 그 필드가 없는 목록으로도 삭제되지 않습니다. 이 점은 모든 트래커 결과 유형이 같습니다.
- **단계**: **Parallel**이나 **Post-processing**을 고르세요. **Pre-generation** 에이전트의 트래커 결과는 저장되지 않으며, 둘을 함께 고르면 편집기에 안내 문구가 표시됩니다.
- **표시되는 곳**: Roleplay에서는 에이전트가 저장한 내용이 [HUD](../roleplay/hud-and-trackers.md#the-hud-widgets)에 표시되고 메인 프롬프트에도 들어갑니다. 해당하는 다운로드 가능한 트래커는 필요 없습니다. HUD에서 값을 편집하고 잠글 수 있습니다. **Persona Stats**에서는 다운로드 가능한 **Persona Stats**가 꺼져 있는 동안 무엇을 표시할지 에이전트 자체의 **Persona fields** 토글이 정합니다.

다른 유형도 같은 방식으로 동작하며, 다음과 같은 차이가 있습니다.

- **Character Tracker**: 키는 `presentCharacters`입니다. Marinara는 캐릭터를 `characterId`로 찾고, 에이전트가 ID를 쓰지 않으면 `name`으로 찾습니다. `updates`에서 생략한 세부 정보는 유지됩니다. 목록 전체를 반환하면 목록에 없는 캐릭터가 제거됩니다. 나머지 캐릭터는 목록에 적힌 세부 정보와 사용자 지정 필드, 능력치만 유지됩니다. 빈 목록은 아무것도 바꾸지 않습니다.
- **Persona Stats**: 키는 상태 막대용 `stats`와 상태 문구용 `status`입니다. 에이전트는 페르소나에 있는 막대의 값만 바꿀 수 있습니다. 목록은 `updates`처럼 동작하므로 생략한 막대는 유지됩니다. 새 막대와 `removed`는 무시됩니다. 막대의 최대 값을 넘는 값은 최대 값으로 낮춰지고, 최소 값(페르소나 카드에서 따로 정하지 않으면 0)보다 작은 값은 최소 값으로 올려집니다. `pools`, `outfit`, `customFields`는 **Persona fields**에서 해당 토글이 켜져 있을 때 동작합니다.
- **Inventory Tracker**: 키는 `currencies`, `equipped`, `inventory`입니다. 각 키에는 바뀐 내용이나 목록 전체를 넣을 수 있고, 생략한 키의 물품은 유지됩니다. `equipped`에 추가한 물품은 `inventory`에서 빠집니다. 짧은 형식은 이미 트래커에 있는 물품에만 동작합니다. 이름이 없거나 `qty`가 1보다 작은 물품이 하나라도 있으면 Marinara는 답 전체를 거부합니다.
- **Game state**: 키는 `date`, `time`, `location`, `weather`, `temperature`, `worldCustomFields`입니다. 생략하거나 `null`로 둔 키는 그대로 유지됩니다. `worldCustomFields`에서는 목록에 없는 필드도 유지되므로, `removed`로만 필드를 삭제할 수 있습니다. 짧은 형식은 여기서 아무 효과가 없습니다.

### 트래커 에이전트가 현재 값을 읽게 하기

새 사용자 지정 에이전트에는 트래커가 보이지 않습니다. **Context sources**(컨텍스트 소스)에서 **Tracker data**(트래커 데이터)를 **All**(전체)로 설정하거나, **Pick**(선택)으로 설정하고 **Custom fields**(사용자 정의 필드) 같은 섹션을 고르세요. 그러면 에이전트는 답변 전의 값을 `<current_game_state>` 안의 JSON으로 받습니다. **Custom fields**를 고르면 다음과 같습니다.

```json
{
  "playerStats": {
    "customTrackerFields": [
      { "name": "Coins", "value": "12" },
      { "name": "Torches", "value": "3" }
    ]
  },
  "fieldLocks": { "player.custom.name:Torches.value": true }
}
```

`fieldLocks`에는 잠긴 값이 나열됩니다. 이 이름들을 **Prompt template**에서 쓸 수 있습니다. 예를 들면 "`customTrackerFields`에서 바뀐 필드를 갱신하세요. 정확한 이름을 쓰세요."입니다.

### 이미지 에이전트의 채팅별 제어

**Trigger image generation** 능력이 있는 에이전트에는 **Chat settings → Agents → Custom agents**에 제어 항목 2개가 더 생깁니다.

- **Image model**(이미지 연결): 이 채팅에서만 이 에이전트의 이미지 연결을 재정의합니다. 에이전트 자체 설정을 유지하려면 **Agent default**(에이전트 기본값)로 두세요. 채팅의 **Image style**(이미지 스타일)도 사용자 지정 에이전트 이미지에 적용됩니다.
- **Camera button**: 활성화 키워드를 기다리지 않고 지금 바로 이미지를 만듭니다. 에이전트 템플릿이 프롬프트를 작성하지 않으면 이미지 대신 오류 토스트가 표시됩니다.

## Activation keywords

기본적으로 에이전트는 평소 주기(얼마나 자주 실행되는지)대로 실행됩니다. **Activation keywords**(활성화 키워드)를 쓰면 장면과 관련이 없을 때 에이전트를 건너뛰므로 토큰이 절약됩니다.

1. **Activation keywords**에 키워드나 문구를 한 줄에 하나씩 입력하세요. 예를 들면 `tavern`이나 `secret door`입니다.
2. **Scan depth**(깊이 스캔)에 검색할 최근 메시지 개수를 지정하세요. 기본값은 5이고 최대는 200입니다.

그러면 해당 메시지에 키워드가 나타날 때만 에이전트가 실행됩니다. 입력란을 비우면 필터가 꺼집니다. 주기와 활성화 질문은 계속 적용됩니다.

다운로드 가능한 에이전트에도 같은 섹션이 있습니다. [Activation keywords와 활성화 질문](built-in-agents.md#activation-keywords-and-questions)을 참고하세요.

## 도구 연결하기

에이전트는 도구를 호출할 수 있습니다. 도구는 AI가 무언가를 가져오거나 바꾸기 위해 실행한 뒤 그 결과를 다시 읽는 함수입니다. 이 방식을 function calling이라고도 합니다.

1. 에이전트 편집기에서 **Tools / Function calling**(도구 / 기능 호출)을 열고 원하는 도구를 하나씩 켜세요. 목록에는 기본 제공 도구와 직접 만든 도구가 있습니다. 도구를 만드는 방법은 [사용자 지정 도구](../extending/custom-tools.md)를 참고하세요.
2. **Chat settings**에서 **Function calling**(기능 호출)을 열고 **Enable tool use**(도구 사용 활성화)를 켜세요. 이 설정을 켜지 않으면 에이전트 도구는 꺼진 상태로 남습니다.

가져온 에이전트는 도구 접근 권한을 받지 않습니다. 가져온 에이전트를 검토한 뒤 사용할 도구를 직접 선택하세요.

에이전트는 한 번 실행할 때 도구 호출을 최대 16라운드까지 할 수 있으며(서버의 `MAX_TOOL_ROUNDS`가 더 낮으면 그보다 적습니다), 그 뒤에는 그때까지 얻은 내용으로 답합니다. 한 번에 도구 하나만 호출하는 모델은 호출할 때마다 한 라운드를 쓰므로, 항목을 많이 저장하는 에이전트는 한 응답에서 여러 번 호출해야 합니다. 로어북 백필 실행은 최대 64라운드까지 할 수 있습니다.

## Named prompt options

에이전트 하나에 프롬프트 변형을 여러 개 담아 둘 수 있으므로, 에이전트를 고치지 않고도 채팅마다 하나를 고를 수 있습니다.

1. **Prompt template** 아래에서 **Named prompt options**(이름이 지정된 프롬프트 옵션)를 찾으세요.
2. **Add option**(옵션 추가)을 클릭하세요.
3. 옵션 이름과 짧은 설명을 입력한 다음 전체 프롬프트를 작성하세요.

누군가 이 에이전트를 채팅에 추가하면 **Prompt mode**(프롬프트 모드) 드롭다운에 옵션이 나열됩니다. 옵션이 없으면 기본 프롬프트만 표시됩니다.

<a id="other-settings"></a>

## 그 밖의 설정

- **Model override**(연결 재정의): 이 에이전트에 다른 모델을 씁니다. 예를 들어 더 저렴한 모델을 쓸 수 있습니다. 비워 두면 **Agents** 작업에 지정된 모델을 쓰고, 없으면 채팅의 모델을 씁니다. 에이전트는 해당 연결에 저장된 생성 파라미터를 전송합니다. [에이전트용 파라미터](../prompts/generation-parameters.md#parameters-for-agents)를 참고하세요.
- **Agent budget**(에이전트 예산): **Context size**(컨텍스트 크기)는 에이전트가 읽는 최근 메시지 개수입니다(기본값 5). 에이전트는 각 메시지를 전부 읽습니다. 모든 메시지가 모델의 컨텍스트에 들어가지 않으면 가장 오래된 것부터 제외됩니다. **Max output tokens**(최대 출력 토큰)는 에이전트의 답변용으로 확보하는 토큰 수입니다(기본값 4096, 128에서 32768까지).
- **Add as prompt section**(프롬프트 섹션으로 추가): 에이전트의 최신 출력을 프롬프트 프리셋에 배치할 수 있는 섹션으로 제공합니다.
- **Context sources**(컨텍스트 소스): 지침 외에 에이전트가 읽을 정보입니다. **Characters**(캐릭터)와 **Persona**(페르소나)에는 각각 **Off**(꺼짐), **Full card**, **Public face**의 세 가지 선택지가 있습니다. **Public face**는 이름과 카드의 **Public face** 필드만 보냅니다. 이 필드가 비어 있으면 이름만 보냅니다. 작성 방법은 [성격과 이야기](../characters/creating-and-editing-characters.md#personality--story)을 참고하세요. 여러 에이전트가 요청 하나를 공유하면 각 소스는 그중 가장 넓은 범위의 선택지를 사용합니다. **Full card**, **Public face**, **Off** 순입니다.
- **Previous output**(이전 출력)(**Context sources** 아래): 에이전트가 마지막으로 성공한 자신의 출력을 읽습니다. **JSON context output**(JSON 컨텍스트 출력)을 사용하면 `{"text":"main prompt content","agent-context":"private continuation context"}`를 반환하세요. `text`만 메인 프롬프트에 들어갑니다. **Hide output as spoilers**(출력을 스포일러로 숨기기)는 저장된 출력을 접어 둡니다. 재생성할 때는 교체되는 턴을 제외하며, 삭제된 메시지나 비활성 스와이프는 컨텍스트를 제공할 수 없습니다.

`{{user}}`, `{{char}}` 같은 매크로는 **Prompt template**에서 동작합니다. [매크로](../prompts/macros.md)를 참고하세요.

## 완성 예제

이 에이전트는 모든 답변을 영국식 영어로 다시 씁니다.

1. 이름을 `British English Editor`로 지정하세요.
2. **Custom agent abilities**에서 **Edit chat messages**를 켜세요.
3. **Result type**에서 **Text rewrite**를 고르세요. 단계가 **Post-processing**으로 바뀝니다.
4. 다음 내용을 **Prompt template**에 붙여 넣으세요.

   ```text
   You are a copy editor. Rewrite the latest reply into British English.
   Change spelling and vocabulary only. Do not change the meaning, tone, or events.
   Return JSON with an "editedText" field holding the full rewritten reply,
   and a "changes" array of short notes describing what you changed.
   ```

5. **Save**를 클릭하세요.
6. Roleplay 채팅을 열고 **Chat settings**에서 **Enable agents**를 켠 다음 **Custom agents**에서 에이전트를 추가하세요.

답변이 끝날 때마다 에이전트가 다음과 같은 JSON을 반환합니다.

```json
{"editedText":"The colour of the harbour caught her eye.","changes":[{"description":"color to colour, harbor to harbour"}]}
```

Marinara는 `editedText`를 답변에 갈아 끼웁니다. `changes`에 담긴 메모는 짧은 요약으로 표시됩니다.

<a id="import-and-export-agents"></a>

## 에이전트 가져오기와 내보내기

에이전트 하나를 내보내려면 편집기 위쪽 막대에서 **Export agent**(에이전트 내보내기) 버튼(업로드 아이콘)을 클릭하세요. 파일에는 에이전트의 프롬프트와 설정이 들어 있으며, 사용자 지정 도구 정의는 절대 들어가지 않습니다. 여러 에이전트를 내보내려면 **Agents** 패널의 **⋯** 메뉴에서 **Select agents**(에이전트 선택)를 사용해 에이전트를 고른 다음 내보내세요.

외부 가져오기는 기본적으로 잠겨 있습니다.

1. **Settings → Advanced → Danger zone**(설정 → 고급 → 위험 구역)을 열고 **Allow custom agent imports**(사용자 지정 에이전트 가져오기 허용)를 켜세요. `.env` 수정은 필요 없습니다.
2. **Agents** 패널에서 **Import / Export**(가져오기 / 내보내기)를 클릭한 다음 **Import**(가져오기)를 클릭하고 에이전트 파일이나 폴더를 고르세요. 대신 저장소에서 에이전트를 동기화하려면 [사용자 지정 에이전트 저장소 추가하기](agent-repositories.md#add-a-custom-agent-repository)를 참고하세요.
3. Marinara가 보여 주는 권한 목록을 검토하세요. 에이전트에 필요한 것만 승인하세요. 체크하지 않은 기능은 계속 차단됩니다.

이 잠금은 파일, 폴더, 사용자 지정 저장소에서 들어온 에이전트에만 적용됩니다. 직접 만든 에이전트와 **Agent organizer**의 공식 에이전트는 평소대로 동작합니다. 가져온 파일마다 새로운 사용자 지정 식별자가 부여되므로 공식 에이전트를 대체할 수 없습니다.

안전을 위해 Marinara는 패키지에 딸려 온 함수를 무시하고, 도구 선택을 지우고, 임시 CSS를 정리하며, 가져온 에이전트가 메시지, 트래커, 로어북, 배경, 스프라이트, 미디어, 햅틱, About me 데이터, 프롬프트, 이미지를 바꾸기 전에 승인된 기능인지 확인합니다. 믿을 수 있는 함수는 따로 가져와 검토한 뒤 직접 에이전트에 연결하세요. **Danger zone** 토글을 끄면 가져온 에이전트는 실행되지 않습니다.

<a id="activation-questions"></a>

## 활성화 질문

활성화 질문은 최근 장면에 에이전트가 필요한지 묻습니다. 키워드가 놓치는 다른 표현도 잡아냅니다. 활성화 질문에는 **Decision model**(결정 모델)이 필요합니다. 예/아니요 질문에 답하는 작은 모델입니다. Connections 패널에서 고르세요. [Decision 모델](../connections/decision-models.md)을 참고하세요. **Decision model**이 기본값인 **None**(없음)으로 설정되어 있으면 질문 필드는 비활성 상태로 남고, 질문이 있는 에이전트도 질문이 없는 것처럼 실행됩니다.

1. 사용자 지정 에이전트를 여세요.
2. 최대 500자의 **Question**(질문)을 입력하세요. 여기에서도 `{{user}}`와 `{{char}}` 매크로를 쓸 수 있습니다.
3. **Run when probability is at least**(실행할 최소 확률)를 이 에이전트의 임계값으로 설정하세요. "예"일 확률이 이 값 이상이면 에이전트가 실행되므로, 값이 높을수록 더 자주 건너뜁니다. 편집기는 모델에 맞는 권장값을 보여 줍니다. 로컬 채팅 모델과 Decision 계정은 0.5, 대부분의 내장 판단 모델은 0.3 또는 0.5, 내장 Open-Jev 모델은 0.1입니다. 모델을 바꾼 뒤에는 직접 쓰는 채팅으로 확인하세요. [임계값](../connections/decision-models.md#thresholds)을 참고하세요.
4. 선택 사항: **Show the decision model**(결정 모델에 보여줄 항목)에서 질문에 사용할 **Pictures**(이미지)나 **Clips**(클립)를 고르고(이미지는 최신 1~3개), **Ask only when a picture or clip is in**(이미지나 클립이 있을 때만 질문할 메시지 범위)에서 최근 메시지 범위를 정하세요. 이를 읽는 내장 판단 모델(Liquid d1, Valen 또는 Winnow, 클립은 Valen 정식 릴리스)이 필요하며, 없으면 비활성화됩니다. 범위를 설정하면 그 안에 이미지나 클립이 없는 턴에는 에이전트를 건너뜁니다. 이미지나 클립마다 질문 처리 시간이 늘어납니다. [이미지와 클립](../connections/decision-models.md#pictures-and-clips)을 참고하세요.
5. 선택 사항: **Bypass the question after this many messages without a successful run**(성공적인 실행 없이 이 수만큼 메시지가 지나면 질문 건너뛰기)을 설정하세요. 그만큼 메시지가 지나면 질문을 건너뛰므로, 계속 "아니요"라고 답하는 모델 때문에 에이전트가 영영 실행되지 않는 일을 막을 수 있습니다. 키워드와 주기는 계속 적용됩니다.

질문은 최신 메시지에 관한 진술로 작성하세요. 예를 들면 `The latest message moves the scene to a new place.`입니다. 작은 모델은 `Did the scene change?`보다 이 문장에 더 안정적으로 답했습니다. [판정문 작성하기](../prompts/conditional-prompts.md#writing-statements)를 참고하세요.

실행 방식은 다음과 같습니다.

- 키워드와 주기를 먼저 확인하므로, 건너뛴 에이전트는 판정 요청을 만들지 않습니다. 스캔 깊이가 같은 질문은 단계별로 묶어서 처리합니다.
- **Scan depth**는 키워드와 질문이 함께 사용할 메시지를 정합니다.
- 생성 전 에이전트와 병렬 에이전트는 답변 전의 채팅을 사용합니다. 후처리 에이전트는 완성된 답변도 봅니다.
- 시간 초과, 사용할 수 없는 모델, 잘못된 답이 있으면 에이전트는 평소대로 실행됩니다. 시간 제한은 모델 유형과 모델이 먼저 추론해야 하는지에 따라 다릅니다. [시간 제한](../connections/decision-models.md#time-limits)을 참고하세요.
- 활성화 질문이나 판정문이 있는 에이전트를 가져오면 Decision 모델 가이드로 연결되는 알림이 표시됩니다. Decision 모델이 없으면 에이전트는 키워드와 **Trigger cadence**(실행 주기)가 허용할 때마다 실행되고, 프롬프트 판정문은 아니요로 읽힙니다.

[Activation keywords와 활성화 질문](built-in-agents.md#activation-keywords-and-questions)에 나열된 예외를 제외하면, 다운로드 가능한 에이전트에도 활성화 질문이 같은 방식으로 적용됩니다.

<a id="decision-statements-in-the-agents-prompt"></a>

## 에이전트 프롬프트의 판정문

활성화 질문은 에이전트를 실행할지 결정합니다. **Prompt template**의 판정문은 실행 중인 에이전트가 어떤 지시를 받을지 결정합니다. 구문은 [조건부 프롬프트](../prompts/conditional-prompts.md#asking-the-decision-model)에 있습니다.

```text
{{#if decision:"In the latest message, the characters move to a different location"}}
Update the location field.
{{else}}
Leave the location as it is.
{{/if}}
```

판정문을 쓰면 조용한 턴에 더 작은 프롬프트를 보낼 수 있습니다. 트래커는 위치가 바뀌었을 때만 위치를 갱신할 수 있습니다. 이미지 에이전트는 장면이 바뀌었을 때만 새 그림을 설명할 수 있습니다. 음악 에이전트는 분위기가 달라졌을 때만 곡을 바꿀 수 있습니다. 여러 지침 집합 중 하나를 고르려면 `{{#if decision_choice:"The kind of scene in the latest message" == "combat"}}`, 그다음 `{{else if decision_choice:"The kind of scene in the latest message" == "dialogue"}}`처럼 이어 가세요. [조건부 프롬프트](../prompts/conditional-prompts.md#asking-the-decision-model)를 참고하세요.

- 생성 전 에이전트와 병렬 에이전트는 답변 전의 채팅을 읽고 메인 프롬프트와 답을 공유합니다. 후처리 에이전트는 완성된 답변을 읽으며, 그 답변을 포함해 판정문을 다시 묻습니다.
- 에이전트를 다시 실행하면 같은 턴, 모델, 판정문에 대해 캐시에 남아 있는 성공한 답을 재사용합니다. [답 재사용](../prompts/conditional-prompts.md#answer-reuse)을 참고하세요.
- 에이전트 프롬프트의 `{{char}}` 매크로는 채팅의 모든 캐릭터 이름으로 바뀝니다. 따라서 그룹에서 `{{char}} is angry`는 "Kaelen, Alyssa is angry"가 됩니다. 캐릭터 이름을 쓰거나 "한 캐릭터"라고 쓰세요.
- 답이 없으면 판정문은 아니요로 읽힙니다. Decision 모델이 없는 사용자가 많으므로 `{{else}}` 분기도 합리적으로 작성하세요.

Marinara-Agents에서 설치한 에이전트도 같은 방식으로 프롬프트를 렌더링합니다.

## 관련 가이드

- [에이전트: 채팅을 도와주는 AI](agents-overview.md)
- [에이전트 저장소와 외부 확장](agent-repositories.md)
- [Decision 모델](../connections/decision-models.md)
- [다운로드 가능한 에이전트 레퍼런스](built-in-agents.md)
- [사용자 지정 도구](../extending/custom-tools.md)
- [매크로](../prompts/macros.md)
