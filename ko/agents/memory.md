# Memory recall과 채팅 요약

모든 AI 모델은 한 번에 정해진 분량의 글만 읽을 수 있습니다. 이 분량을 컨텍스트 창이라고 부릅니다. 채팅이 길어지면 가장 오래된 메시지부터 컨텍스트 창 밖으로 밀려나고, AI는 그 내용을 잊어버립니다. Marinara Engine(이하 Marinara)에는 그 기록을 되살리는 방법이 여러 가지 있습니다. 이 가이드에서는 각 기능을 켜는 방법과 제대로 작동하지 않을 때 고치는 방법을 설명합니다.

## 어떤 기억 기능을 써야 하나요?

**Memory recall**(기억 회상)부터 시작하세요. Marinara가 컴퓨터에서 실행되는 내장 임베딩 모델을 쓸 수 있으므로, 따로 설정하지 않아도 작동합니다. 채팅이 아주 길어지면 요약을 추가하세요.

| 기능 | 하는 일 | 작동하는 모드 |
| --- | --- | --- |
| **Memory recall** | 프롬프트에 더 이상 들어가지 않는 이전 메시지에서 방금 한 말과 관련된 부분을 찾아 추가합니다. | 모든 모드 |
| **Chat summary**(채팅 요약) | 오래된 메시지를 짧은 줄거리로 바꿔 넣습니다. | Roleplay |
| **Automatic summarization**(자동 요약) | 하루 단위로 요약한 다음, 한 주 단위로 요약합니다. 항상 켜져 있습니다. | Conversation |
| [**Advanced memory recall**(고급 기억 회상)](advanced-memory.md) | 현재 기록, 장면 요약, 회상된 발췌를 함께 관리합니다. 선택 기능입니다. | Roleplay와 Game mode |

Memory recall과 요약은 하는 일이 서로 달라서 함께 켜 둘 수 있습니다. Game mode에서는 Memory recall과, 선택 사항으로 Advanced memory recall을 쓸 수 있습니다([Game mode에서 사용하기](advanced-memory.md#in-game-mode) 참고). Game mode에는 자체 요약 기능이 없습니다.

다운로드할 수 있는 [Long-Term Memory](built-in-agents.md#long-term-memory)와 [Memory Nag](built-in-agents.md#memory-nag) 에이전트는 각자 기억 보관함을 가진 별도 패키지입니다.

## Memory recall

Memory recall은 임베딩을 사용합니다. 임베딩은 메시지의 의미를 숫자로 나타낸 지문 같은 것입니다. Marinara는 지난 메시지를 조각이라고 부르는 작은 묶음으로 저장합니다. 그리고 새 메시지의 지문을 저장해 둔 지문과 비교해 가장 가까운 조각을 프롬프트에 추가합니다.

### Memory recall 켜기

1. 채팅을 열고 **Chat settings**(채팅 설정)를 클릭하세요.
2. **Memory recall** 섹션을 찾으세요.
3. **Enable memory recall**(이전 기억 불러오기)을 켜세요.

이 설정은 채팅마다 따로 저장됩니다. Conversation 채팅과, 장면이 활성화되어 있는 Roleplay 또는 Game 채팅에서는 처음부터 켜져 있습니다. 그 밖의 채팅에서는 처음에 꺼져 있습니다.

Memory recall이 꺼져 있는 동안 Marinara는 이 채팅의 새 조각을 만들지 않습니다. 채팅의 사용자 지정 에이전트가 조각을 읽는 경우는 예외입니다. 이미 있는 조각은 그대로 유지됩니다. 켜면 Marinara가 꺼져 있던 동안 쓴 메시지로 백그라운드에서 조각을 만듭니다. 그동안 채팅을 계속할 수 있습니다. 긴 채팅에서는 시간이 조금 걸립니다. 임베딩에 계정을 사용하면 이 지난 메시지가 해당 서비스로 전송됩니다.

작동하지 않는 경우: Memory recall에는 임베딩 소스가 필요합니다(다음 섹션). 아무것도 설정하지 않으면 Marinara가 내장 모델을 사용하므로, 대부분은 그 섹션을 건너뛰어도 됩니다. **Memory recall**이 보이기는 하는지 확인하세요. Marinara Lite라고 부르는 일부 컨테이너 빌드에서는 이 기능이 완전히 꺼져 있습니다.

<a id="set-the-embedding-source-optional"></a>

### 임베딩 소스 설정하기(선택 사항)

Memory recall에는 지문을 만드는 모델이 필요합니다. 아무것도 설정하지 않으면 Marinara는 내장 임베딩 모델(아래 참고)을 사용하며, 대부분은 이것으로 충분합니다. 대신 서비스를 사용하려면 채팅 설정이 아니라 계정에서 설정하세요.

시작하기 전에: 임베딩을 제공하는 계정이 필요합니다. [AI 제공자에 연결하기](../connections/connecting-to-a-provider.md)를 참고하세요.

1. **Connections**(연결)를 열고 모델을 클릭해 **Edit model**(모델 편집)을 여세요.
2. **More**(더보기)를 클릭하고 **Semantic search (embeddings)**(시맨틱 검색)를 찾으세요.
3. 임베딩 모델 이름을 입력하세요. 예를 들면 `text-embedding-3-small`입니다.
4. 선택 사항: 주소를 바꾸려면 **Embedding endpoint URL**(임베딩 엔드포인트 URL)을 설정하세요.
5. 선택 사항: 다른 계정의 키와 주소를 빌려 쓰려면 **Embedding provider**(임베딩 연결)를 사용하세요. **Same as this provider**(이 연결과 동일)는 이 계정 자체의 키와 주소를 그대로 씁니다.

임베딩을 제공하지 않는 서비스도 있습니다. 그럴 때 Marinara는 OpenAI 호환 계정, Google, 내장 모델 같은 임베딩 전용 계정을 고르라고 안내합니다.

어디서나 소스 하나를 쓰려면 **Connections**의 **Jobs**(작업) 탭에서 **Embeddings**(임베딩) 작업에 지정하세요. 자체 임베딩 모델이 없는 계정은 그 소스를 사용합니다. 계정에 직접 설정한 값이 계속 우선합니다.

임베딩 계정도 **Embeddings** 기본값도 없으면 Marinara는 내장 임베딩 모델로 대체합니다. 이 모델은 한 번만 다운로드하며, API 키 없이 컴퓨터에서 실행됩니다. [내장 모델 설정](../connections/local-model.md)을 참고하세요.

같은 설정이 로어북 시맨틱 검색에도 쓰이므로, 한 번만 설정하면 두 기능에 모두 적용됩니다.

### 저장된 기억 보기와 관리하기

1. **Chat settings → Memory recall**을 여세요.
2. **Access memories for this chat**(이 채팅의 기억에 접근)을 클릭하세요. **Memories for this chat**(이 채팅의 기억) 창이 열립니다. Advanced memory가 켜져 있으면 뷰어가 **Chat settings**(채팅 설정) 서랍 안에 표시됩니다.

이 창에는 저장된 조각의 개수와 대략적인 토큰 수가 표시됩니다. 각 조각 카드에는 날짜 범위, 메시지 개수, 만들어진 시각, 상태가 나옵니다.

| 상태 | 의미 |
| --- | --- |
| **Vectorized** | 지문이 만들어져 검색할 준비가 끝났습니다. |
| **Waiting for vector** | 지문을 아직 만드는 중입니다. |
| **Embedding unavailable** | 지문을 만들 수 있는 임베딩 소스가 없습니다. |

도구 모음에는 기억을 내보내고, 가져오고, 재벡터화하고, 지우는 버튼이 있습니다.

- 조각의 휴지통 아이콘을 누르면 **Forget memory**(기억 잊기)가 열립니다. **Forget**(잊기)으로 확인하세요.
- 전체 삭제 아이콘을 누르면 **Clear memories**(기억 지우기)가 열립니다. **Clear**(지우기)로 확인하세요. 회상용 기억만 지워지고 채팅 메시지는 지워지지 않습니다.
- **Re-vectorize all**(전체 재벡터화)은 현재 메시지로 모든 조각을 다시 만듭니다. 임베딩 모델을 바꾼 뒤에 사용하세요.
- 내보내기는 `.marinara.json` 파일로 저장합니다. 가져오기는 `.json` 또는 `.marinara` 파일을 받아 기존 기억에 합칩니다.

<a id="what-memory-recall-adds"></a>

### Memory recall이 추가하는 내용

Memory recall은 프롬프트에 더 이상 없는 메시지만 다시 가져옵니다. 전체 채팅이 컨텍스트 창에 들어가는 동안에는 AI가 이미 모든 메시지를 읽으므로 아무것도 추가하지 않습니다. 프롬프트 크기를 맞추려고 이전 메시지를 제외하기 시작하면 그 메시지를 검색합니다.

- 조각 안의 메시지가 모두 프롬프트에 없을 때만 해당 조각을 회상합니다.
- 회상한 기억도 공간을 차지합니다. 기억을 추가할 때는 그 공간을 마련하려고 원래 들어갈 수 있었던 메시지 중 가장 오래된 것을 제외할 수 있습니다. 회상은 이 메시지도 다시 가져올 수 있습니다.
- **Context message limit**(컨텍스트 메시지 제한)으로 제외된 메시지도 프롬프트 밖에 있는 것으로 봅니다.
- 다른 채팅에서 가져온 기억은 언제든 회상할 수 있습니다.

이전 메시지 전체에서 회상하게 하려면 **Enable memory recall** 아래의 **Recall from the whole chat**(전체 채팅에서 회상)을 켜세요. 그러면 프롬프트에 이미 있는 메시지가 기억에 자주 반복됩니다. 반복된 내용도 토큰을 쓰며, 기억은 채팅 기록 앞에 놓이고 매 턴 바뀌므로 서비스의 프롬프트 캐시가 기록을 재사용할 수 없습니다.

회상한 기억은 채팅 기록 바로 앞에 들어갑니다. 직접 위치를 정하려면 채팅의 프리셋에 **Memory recall** 마커를 추가하세요. [프롬프트 캐싱을 위한 섹션 순서 정하기](../prompts/presets.md#order-sections-for-prompt-caching)를 참고하세요. Conversation 프롬프트에서는 `{{memories}}` 매크로로 위치를 정합니다.

[Peek prompt](../chats/peek-prompt.md)의 실시간 미리보기는 Memory recall을 실행하지 않습니다. 회상이 켜져 있으면 실제 답변에 들어가는 것보다 많은 기록이 표시될 수 있습니다.

### Memory recall의 동작 방식

- **Enable memory recall**이 켜져 있는 동안 Marinara는 답변이 끝날 때마다 백그라운드에서 조각을 만듭니다. 꺼져 있으면 **Access vectors and embeddings**(벡터 및 임베딩 접근)와 **Recalled memories**(회상된 기억) 소스를 모두 가진 [사용자 지정 에이전트](custom-agents.md)를 채팅에서 사용할 때만 만듭니다.
- 조각 하나가 만들어지려면 새 메시지가 5개 이상 있어야 합니다.
- 약하게 일치하는 조각은 건너뛰므로, 기억이 있어도 아무것도 불러오지 않을 수 있습니다. 회상된 기억은 컨텍스트 창의 최대 15%까지만 차지합니다.
- 임베딩 모델을 바꾸면 예전 조각은 더 이상 맞지 않습니다. 조각을 다시 만드세요.
- 채팅의 메시지를 삭제하면 해당 조각도 함께 삭제됩니다.

<a id="chat-summary-roleplay"></a>

## Chat summary(Roleplay)

Chat summary는 오래된 메시지를 요약 항목이라고 부르는 짧은 줄거리로 압축합니다. 각 항목은 AI가 쓸 수도 있고 직접 쓸 수도 있으며, 항목마다 켜고 끌 수 있습니다. Roleplay 채팅에서만 쓸 수 있습니다.

**Chat settings**를 열고 **Lorebooks**(로어북) 아래의 **Chat summary**를 펼치세요. 컴퓨터에서는 별도 창으로 꺼낼 수 있습니다. [섹션을 별도 창으로 꺼내기](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)를 참고하세요.

### 요약 항목 만들기

1. **Summary scope**(요약 범위)에서 최근 메시지는 **Last**(마지막)를, 메시지 구간은 **Range**(범위)를 고르세요.
2. AI에게 항목을 쓰게 하려면 **Generate**(생성)를 클릭하고, 직접 입력하려면 **Write**(작성)를 클릭하세요.

각 항목에는 제목, 출처 범위 또는 메시지 개수, 시간 범위가 있으면 그 범위, 예상 토큰 수가 표시됩니다. 시간 범위는 "3일 차, 저녁"처럼 이야기 속에서 해당 항목이 언제 일어나는지 알려 줍니다. 요약 프롬프트에서 시간 범위를 요청하면 AI가 채우며, 내장 프롬프트도 이를 요청합니다. **Edit**(편집)에서 직접 설정할 수도 있습니다. 항목을 켜거나 끄고, 펼치고, **Edit**로 고치거나 **Delete**(삭제)로 지울 수 있습니다. **Show inactive**(비활성 표시)와 **Hide inactive**(비활성 숨기기)는 목록에 표시할 항목을 바꿉니다. **Activate all**(전체 활성화)과 **Deactivate all**(전체 비활성화)은 모든 항목을 한 번에 전환합니다.

여러 항목을 바꾸려면 항목에 체크한 다음(컴퓨터에서는 Shift를 누른 채 클릭하면 범위를 선택할 수 있습니다) **Enable selected**(선택 항목 활성화)나 **Disable selected**(선택 항목 비활성화)를 사용하세요.

**Review agent outputs**(에이전트 출력 검토)가 켜져 있으면 AI 요약은 승인을 기다립니다. [에이전트 승인과 Agent suite](approvals-and-agent-suite.md)를 참고하세요.

### Automatic summaries

**Automatic summaries**(자동 요약) 패널은 채팅하는 동안 요약을 최신 상태로 유지합니다.

1. **Enabled**(활성화)를 켜세요.
2. **Every**(매)에 요약과 요약 사이에 지나갈 사용자와 AI의 메시지 수를 설정하세요. 기본값은 5이고, 1에서 200까지 지정할 수 있습니다.
3. **Read behind**(이전 내용 읽기)에 요약할 때 기다릴 최신 AI 응답 수를 설정하세요. 기본값은 1입니다. 최신 응답은 다음 응답이 도착한 뒤 요약되므로, 스와이프해도 이미 요약에 포함된 응답이 바뀌지 않습니다. 0이면 최신 응답도 포함합니다. 0에서 20까지 지정할 수 있습니다.
4. 선택 사항: 요약이 한 번도 없던 예전 채팅을 요약하려면 **Backfill summary**(요약 백필)를 클릭하세요. 진행 막대가 표시됩니다. 일찍 끝내려면 **Stop**(중지)을 클릭하세요.

각 자동 요약은 아직 어떤 요약에도 포함되지 않은 메시지만 다룹니다. 어떤 요약이든 포함한 가장 최근 메시지 다음부터 개수를 세므로, **Backfill**이나 직접 만든 요약 뒤에는 **Every**만큼 새 메시지가 쌓여야 다음 자동 요약이 생성됩니다. 요약이 없는 채팅에서는 첫 자동 요약이 최신 메시지만 다룹니다. 나머지 메시지에는 **Backfill summary**를 사용하세요.

### 요약 프롬프트, 제공자, 출력 크기

- **Summary prompt**(요약 프롬프트): 목록에서 저장된 프롬프트를 고르세요. **Edit**를 클릭하면 프롬프트가 열려 AI가 사용하는 지시를 바꾸거나, **New template**(새 템플릿)으로 추가하거나, 저장된 프롬프트를 복제, 편집, 삭제할 수 있습니다. 템플릿은 전역 설정입니다. 한 Roleplay 채팅에서 템플릿을 고르면 모든 Roleplay 채팅의 프롬프트가 바뀝니다.
- **Summary provider**(요약 연결): 요약을 쓰는 계정입니다. 기본 에이전트 계정을 먼저 쓰고, 그다음으로 채팅 자체의 계정을 씁니다.
- **Maximum output size**(최대 출력 크기): 요약의 최대 길이입니다. 기본값은 4096토큰이고, 1에서 32768까지 지정할 수 있습니다.

### 컨텍스트 소스

요약 모델이 프롬프트와 요약할 메시지 말고 무엇을 더 받을지 여기서 고르며, 에이전트의 컨텍스트 소스를 고르는 방식과 같습니다. 모든 요약 요청에는 현재 장면에 없는 캐릭터까지 포함해 채팅의 모든 캐릭터 이름도 함께 들어가므로, 요약이 올바른 이름을 씁니다. 이는 **Generate**, **Range**, **Backfill**, Automatic summaries에 적용되며, **Combine**에는 아무것도 전달되지 않습니다.

- **Characters**(캐릭터): 채팅에 있는 모든 캐릭터의 카드입니다. **Public face**는 각 캐릭터의 이름과 Public face만 보냅니다. 기본적으로 켜져 있으며 **Public face**로 설정되어 있습니다.
- **Persona**(페르소나): 페르소나의 카드이며, **Public face**나 **Full card**로 보냅니다. 기본적으로 켜져 있으며 **Public face**로 설정되어 있습니다.
- **Tracker data**: 요약하는 메시지 중 마지막 메시지 시점의 트래커, 또는 고른 섹션만 보냅니다. 그 메시지들 안에서 날짜, 시간, 위치가 바뀐 곳도 함께 보냅니다. 기본값은 꺼짐입니다.
- **Lorebook entries**: 항상 켜져 있는 항목과, 요약하는 메시지 어디에든 키워드가 나오는 항목입니다. 로어북의 스캔 깊이는 상관없습니다. 기본값은 꺼짐입니다.
- **Author notes**(작가노트): 채팅의 현재 작가노트입니다. 기본값은 꺼짐입니다.

아래 표시 옵션처럼 이 설정도 한 채팅에서 바꾸기 전까지 모든 Roleplay 채팅에 적용됩니다. 바꾼 뒤에는 **Save as default**(기본값으로 저장)로 해당 채팅의 선택을 기본값으로 만들고, **Reset**(초기화)으로 기본값으로 돌아갈 수 있습니다.

### 표시 옵션

- **Summary headers & present range**: 응답 프롬프트의 각 항목에 메시지, 시간 범위, 제목을 표시합니다. 예를 들면 `Messages #40–#55 · Day 3 — The harbor`이며, 프롬프트가 어떤 메시지를 원문 전체로 보내는지도 표시합니다. 이 줄은 메시지마다 바뀌므로 가장 최신 메시지 바로 앞의 `<context>` 블록에 트래커 데이터와 함께 들어갑니다. 기본값은 꺼짐입니다. 한 채팅에서 바꾸기 전까지 모든 Roleplay 채팅에 적용됩니다. 바꾼 뒤에는 **Save as default**로 해당 채팅의 선택을 기본값으로 만들고, **Reset**으로 기본값으로 돌아갈 수 있습니다.
- **Private notes**: 요약에 일부 캐릭터만 아는 사실을 남길 수 있게 합니다. 기본값은 꺼짐이며, **Save as default**와 **Reset**은 위와 같습니다. [Private notes](#private-notes)를 참고하세요.
- **Hide summarised messages**(요약된 메시지 숨기기): 요약이 포함한 원본 메시지를 숨깁니다. 기본값은 꺼짐입니다.
- **Recent message tail**(유지할 최근 메시지 수): 숨기기가 켜져 있어도 최신 메시지를 이 개수만큼 보이게 둡니다. 기본값은 10입니다. 0 이상의 정수라면 무엇이든 쓸 수 있습니다. 0으로 두면 요약된 묶음 전체를 숨깁니다. 값이 클수록 프롬프트가 커지고 비용도 늘어납니다.
- **Collapse hidden messages**(숨겨진 메시지 접기): 숨겨진 메시지가 채팅 기록에 어떻게 표시될지 바꿉니다.

유지할 최근 메시지 수는 요약된 메시지에 적용되는 제한입니다. 요약된 메시지가 유지할 최근 메시지보다 오래되었으면, 다음 요약이 숨기기 전이라도 바로 프롬프트에서 빠집니다. 아직 어떤 요약에도 포함되지 않은 오래된 메시지는 빼면 내용이 사라지므로 계속 전송됩니다. 이런 메시지가 있으면 Chat summary는 **Recent message tail** 아래에 그 개수를 표시합니다. 이 메시지를 요약하려면 **Backfill summary**를 클릭하세요.

**Drop old messages in steps**(오래된 메시지를 묶어서 제외)를 켜면(Chat settings → Advanced parameters), 유지할 최근 메시지 수는 최신 메시지가 아니라 요약에 포함된 가장 최근 메시지부터 거슬러 셉니다. 그러면 요약된 메시지는 새 요약이 저장되는 턴에만 프롬프트에서 빠지므로, 요약 사이에는 채팅 기록의 시작 부분이 그대로 유지되어 프롬프트 캐싱이 계속 재사용할 수 있습니다. [오래된 메시지를 묶어서 제외하기](../prompts/generation-parameters.md#drop-old-messages-in-steps)를 참고하세요.

<a id="private-notes"></a>

### Private notes

어떤 사실은 일부 캐릭터만 압니다. 비밀, 거짓말한 본인만 아는 거짓말, 다른 캐릭터가 자리에 없던 장면 같은 것입니다. **Private notes**를 켜면 요약 모델이 이런 사실을 비공개 노트로 항목에 추가할 수 있으며, 각 노트에는 그 사실을 아는 캐릭터가 지정됩니다. 노트는 캐릭터를 이름으로 지정합니다. 채팅의 어떤 캐릭터와도 일치하지 않는 이름은 제거되고, 알려진 이름이 하나도 없는 노트는 함께 제거됩니다.

응답 프롬프트에서 각 캐릭터는 자신을 지정한 노트만 보며, 노트는 공유 요약 텍스트 뒤에 캐릭터 조합마다 한 블록씩 들어갑니다. 예를 들면 `[Known only to Kaito: Kaito took the key from the desk.]`입니다. 병합된 그룹 채팅에서는 함께 답하는 캐릭터가 프롬프트 하나를 공유합니다. 각 블록은 한 번만 나오고 해당하는 캐릭터가 표시되며, 그 블록을 해당 캐릭터에게만 보여 주는 대신 모델에 누가 아는지 알려 줍니다. 노트는 캐릭터 이름 기준으로 적용되므로 이름이 같은 두 캐릭터는 노트를 공유합니다. 채팅 요약을 받는 에이전트, Advanced memory, 요약의 임베딩은 비공개 노트를 보지 못합니다. 응답 프롬프트를 편집하는 에이전트는 그 프롬프트를 노트까지 포함해 있는 그대로 읽습니다.

**Private notes**가 켜져 있는 동안 **Summary prompt** 카드에 **Private notes** 탭이 생깁니다. 이 프롬프트는 무엇을 비공개로 볼지, 노트를 어떻게 쓸지를 요약 모델에게 알려 줍니다. 내장 프롬프트는 사실을 3인칭으로 쓰고, 캐릭터가 실제로 한 짧은 말이 말투를 보여 준다면 나중에 말투를 맞출 수 있도록 함께 적어 달라고 요청합니다. 프롬프트를 그 자리에서 바꾸려면 **Edit**를 선택하세요. 예를 들어 각 캐릭터가 1인칭 회고를 남기게 할 수도 있으며, 캐릭터가 하나인 채팅에서도 됩니다. **Reset to default**(기본값으로 초기화)는 내장 프롬프트를 되돌립니다. 앱이 프롬프트 뒤에 응답 형식을 덧붙이므로, 프롬프트를 편집해도 노트가 읽히는 방식은 깨지지 않습니다. 이 프롬프트는 모든 채팅에 적용되며, Long-term memory import 프롬프트에는 적용되지 않습니다.

항목을 펼치면 노트를 읽을 수 있습니다. **Edit**에서 노트 텍스트를 바꾸고, 그 노트를 아는 캐릭터를 고르고, **Add private note**로 노트를 추가하거나 삭제할 수 있습니다. 항목에 노트만 있고 요약 텍스트가 없을 수도 있습니다.

항목을 결합하면 요약 텍스트만 짧아집니다. 노트는 그대로 이어지며, 각 노트에는 그 노트가 온 항목을 나타내는 라벨이 붙습니다. 예를 들면 `Messages #12–#20 — The harbor`입니다. 노트가 합쳐서 50개를 넘는 항목들은 결합할 수 없으니, 먼저 노트를 일부 삭제하세요.

**Private notes**를 끄면 새 노트는 더 이상 만들어지지 않습니다. 이미 저장된 노트는 항목에 남아 계속 해당 캐릭터에게 전달됩니다. 없애려면 **Edit**에서 삭제하세요. Advanced memory가 켜져 있으면 응답이 Advanced memory를 거쳐 요약을 받는데 Advanced memory는 요약의 공유 텍스트만 쓰므로, 비공개 노트는 누구에게도 전달되지 않습니다.

### Semantic retrieval

긴 채팅에는 요약이 많이 쌓입니다. **Semantic retrieval**을 켜면 응답에는 최신 요약이 그대로 들어가고, 오래된 요약은 지금 상황과 맞는 것만 회상합니다. 전부 보내지 않습니다. 임베딩 소스가 필요하며, Memory recall이 쓰는 것과 같은 소스입니다([임베딩 소스 설정하기](#set-the-embedding-source-optional) 참고). Advanced memory가 켜져 있으면 요약 회상은 Advanced memory가 맡으며 이 설정은 쓰이지 않습니다.

- **Recent summaries**는 항상 유지됩니다.
- **Older summaries**는 응답이 회상할 수 있는 오래된 요약의 개수를 정합니다.
- **Relevance threshold**는 회상된 요약 중 일치도가 너무 약한 것을 걸러 냅니다.

응답은 프리셋의 **Chat summary** 섹션에서 두 종류를 모두 받으며, 회상된 요약이 먼저 나옵니다. 회상된 요약을 다른 곳, 예를 들어 채팅 기록 뒤로 보내려면 프리셋에 **Older summaries** 마커를 추가하세요. [회상된 요약을 Older summaries로 옮기기](../prompts/presets.md#move-recalled-summaries-with-older-summaries)를 참고하세요.

요약을 대화와 비교하기 위해 Marinara는 각 요약을 벡터(임베딩)로 바꿔 채팅과 함께 저장합니다. Semantic retrieval이 켜져 있는 동안에는 요약을 직접 썼든, Automatic summary가 만들었든, 백필이나 결합으로 생겼든, 저장하거나 편집한 직후에 그 요약의 벡터가 만들어집니다. 슬라이더 아래에는 벡터가 있는 요약 수가 `12/15 summaries vectorized`처럼 표시되고, 어떤 임베딩 모델이 벡터를 만드는지도 표시됩니다.

- **Vectorize N missing**(누락된 N개 벡터화)은 빠진 벡터를 지금 만듭니다. 요약이 이미 있는 채팅에서 Semantic retrieval을 켠 뒤에 쓰세요.
- **Re-vectorize all**(모두 재벡터화)은 모든 벡터를 다시 만듭니다. 임베딩 모델을 바꾼 뒤에 쓰세요.

<a id="see-which-summaries-a-reply-used"></a>

### 응답에 쓰인 요약 확인하기

**Chat settings**의 **Active context**(활성 컨텍스트)는 최신 응답이 받은 요약을, 로어북 항목을 보여 줄 때와 같은 방식으로 **Chat summary** 아래에 나열합니다. 개수 줄에는 요약이 몇 개이고 대략 몇 토큰을 차지하는지 표시됩니다. 맨 위 목록에서 **Chat summary**를 선택하면 Chat summary 패널이 열립니다.

- **RECALLED**(회상됨)는 Semantic retrieval이 회상한 오래된 요약이며, 일치 점수가 함께 표시됩니다. 예: `Vector 0.312`.
- **RECENT**(최근)는 가장 최근 요약 중 하나로, Semantic retrieval이 항상 유지합니다.
- **ALWAYS**(항상)는 Semantic retrieval이 꺼져 있거나, 켜져 있어도 고르지 못해서(예: 임베딩 소스가 없을 때) 보낸 요약입니다.

회상된 요약이 먼저 나오고, 그다음에 최근 요약이 나옵니다. 각 행에는 그 요약이 다루는 메시지 범위(예: `#12–#40`)와, 비공개 노트가 지정한 캐릭터 조합마다 `Known only to …` 줄이 표시됩니다. 행을 선택하면 요약 텍스트와 노트를 읽을 수 있습니다. **Open**(열기)을 선택하면 Chat summary 패널의 해당 항목으로 이동합니다.

Marinara의 이전 버전이 작성한 응답에는 이런 기록이 없습니다. 다음 응답이 나올 때까지 Active context는 모든 응답이 받는 요약을 보여 주고 목록을 추정치로 표시합니다. 회상된 요약은 그 응답 이후에 나타납니다. Advanced memory가 켜져 있으면 응답마다 무엇을 받을지 Advanced memory가 정하므로, Active context는 행 대신 한 줄만 보여 줍니다.

<a id="when-messages-change"></a>

### 메시지가 바뀌었을 때

각 요약 항목은 자신이 다루는 메시지의 텍스트를 기억합니다. 그 메시지 중 하나를 편집하거나, 다른 버전으로 스와이프하거나, 삭제하면 항목에 **Messages changed**(메시지 변경됨) 표시가 나타납니다. 메시지를 숨기거나 다시 표시하는 것은 해당되지 않습니다. 이 기능이 추가되기 전에 작성된 항목은 Chat summary가 처음 확인하는 시점부터 추적이 시작되므로, 그 이전의 편집은 표시되지 않습니다.

표시가 붙은 항목에는 버튼이 두 개 나타나며, 하나를 고르기 전까지는 아무것도 바뀌지 않습니다.

- **Re-summarize**(다시 요약)는 항목이 숨겼던 메시지까지 포함해, 항목이 다루는 메시지로 항목을 다시 작성합니다. 현재 **Summary prompt**와 컨텍스트 소스를 사용합니다. 직접 AI에게서 숨긴 메시지는 제외되며, 항목은 그 메시지를 더 이상 다루지 않습니다. 항목은 목록에서의 위치, 켜짐 또는 꺼짐 상태, 숨겼던 메시지를 그대로 유지합니다. 항목을 직접 편집했다면 편집 내용이 대체되므로 Chat summary가 먼저 확인합니다. 추적이 시작되기 전에 작성된 항목도 편집되었는지 알 수 없으므로 먼저 확인합니다. **Private notes**가 켜져 있으면 새 노트가 기존 노트를 대체하고, 꺼져 있으면 항목이 기존 노트를 유지합니다. 메시지를 500개 넘게 다루는 항목은 다시 요약할 수 없습니다.
- **Keep as is**(그대로 유지)는 텍스트를 그대로 두고, 메시지가 다시 바뀔 때까지 표시를 지웁니다.

표시가 붙은 항목을 결합하면 결합된 항목에도 표시가 붙습니다. Advanced memory가 켜져 있으면 항목에는 표시가 붙지 않습니다. Advanced memory가 자체 요약을 최신 상태로 유지하기 때문입니다.

<a id="deleting-messages"></a>

### 메시지 삭제

메시지를 삭제하면 메시지가 **Trash**(휴지통) 탭으로 가는지 여부와 관계없이 요약 항목도 함께 갱신됩니다.

- 포함된 메시지가 모두 삭제된 항목은 함께 삭제됩니다.
- 채팅의 마지막 메시지들을 삭제하면 **Branch from here**(여기서 분기 생성)가 그런 항목을 빼는 것과 마찬가지로, 그중 하나라도 다루는 항목도 모두 삭제됩니다. **Last** 아래의 **Write**로 직접 입력한 항목은 다루는 메시지가 없으므로 그대로 남습니다.
- 메시지 일부가 삭제되고 다른 메시지가 남아 있는 항목은 그대로 유지되며 **Messages changed** 표시가 붙습니다. [메시지가 바뀌었을 때](#when-messages-change)를 참고하세요.

삭제된 항목이 숨기고 있던 남은 메시지는 항목을 직접 삭제했을 때처럼 다시 표시됩니다. **Trash** 탭에서 메시지를 복원해도 해당 요약 항목은 돌아오지 않습니다.

### 병합된 그룹 채팅

병합된 그룹 채팅에서는 답변 하나가 모든 캐릭터를 대신해 말합니다. `{{#if char == "Kaito"}}…{{/if}}`처럼 특정 캐릭터를 위해 쓴 항목의 일부는 그 부분이 적용되는 모든 캐릭터에게 유지되며, "known only to Kaito"처럼 누가 아는지 표시됩니다. Advanced memory의 **Narrator**(내레이터)만 받는 부분은 포함하지 않습니다. 캐릭터가 한 명씩 답하는 그룹 채팅과 캐릭터가 하나인 채팅에서는 각 캐릭터가 이전과 같이 항목을 읽으며, Narrator는 모든 부분을 읽습니다.

## Automatic summarization(Conversation)

Conversation 채팅은 날짜별로 하루를 요약한 다음, 끝난 주를 묶어 주간 요약을 만듭니다. 그러면 프롬프트에는 주간 요약, 이번 주의 일별 요약, 오늘 메시지만 담깁니다. 이 기능은 자동으로 실행되며 끌 수 없습니다.

### 요약 편집하기

1. Conversation 채팅을 열고 **Chat settings**를 클릭하세요.
2. **Automatic summarization**을 찾으세요.
3. **Edit summaries**(요약 편집)를 클릭하세요.

창에는 주간 항목이 먼저 나오고, 아직 주간으로 묶이지 않은 날짜가 그 뒤에 나옵니다. 항목을 펼치면 **Summary**(요약) 본문과 **Key details**(주요 내용) 행을 편집할 수 있습니다.

### 하루가 끝나는 시각 정하기

- **Day rollover hour**(하루 시작 시간 설정): 요약에서 새 하루가 시작되는 시각입니다. 기본값은 4 AM입니다. 12 AM부터 11 AM까지 아무 시각이나 고를 수 있습니다. 이 시각 이전의 메시지는 전날로 셉니다. 채팅하지 않는 시간대를 고르세요. 요약이 이미 있는 상태에서 바꾸면 Marinara가 예전 요약은 이전 시각을 기준으로 만들어졌다고 알려 줍니다.
- **Recent message tail**(유지할 최근 메시지 수): 요약된 뒤에도 오늘 메시지 중 최신 몇 개를 원문 그대로 남길지 정합니다. 기본값은 10입니다. 값이 클수록 프롬프트가 커지고 비용도 늘어납니다.

### 빠진 날짜 채우기

예전 채팅을 가져온 뒤처럼 어떤 날의 요약이 빠질 수 있습니다. 창의 **Missing summaries**(누락된 요약) 패널에 **Backfill**(백필) 버튼이 있습니다. 한 번에 최근 날짜를 최대 14일까지 다시 시도합니다. 요약 모델을 바꿔도 이미 있는 일별 항목과 주간 항목을 다시 쓰지는 않습니다.

<a id="advanced-memory-recall-roleplay-and-game-mode"></a>

## Advanced memory recall(Roleplay와 Game mode)

<a id="fixing-memory-problems"></a>
<a id="optional-decision-model"></a>
<a id="deciding-who-sees-new-messages"></a>
<a id="turn-it-on"></a>
<a id="settings"></a>
<a id="prepare-existing-history"></a>
<a id="re-scan-scenes"></a>
<a id="character-recollections"></a>
<a id="in-game-mode"></a>
<a id="advanced-memory-reference"></a>
<a id="how-scenes-are-detected-and-summarized"></a>
<a id="the-live-window-and-the-budget"></a>
<a id="what-recall-returns"></a>
<a id="access-memories-for-this-chat"></a>
<a id="who-can-read-a-scene"></a>
<a id="how-decision-recall-works"></a>
<a id="preset-placement"></a>
<a id="limits"></a>

Advanced memory recall은 현재 기록 창, 연속성 요약, 오래된 발췌를 함께 관리하는 선택 모드입니다. 채팅을 장면으로 나누고, 끝난 장면마다 요약하며, 응답마다 중요한 장면과 정확한 메시지를 회상합니다. Agents 스위치 없이 작동하며 다운로드 에이전트가 필요하지 않습니다. 설정 방법, 설정 항목, 참고 사항은 별도 가이드인 [Advanced memory recall](advanced-memory.md)에서 설명합니다. [기억 문제 해결하기](advanced-memory.md#fixing-memory-problems), [선택 사항인 Decision 모델](advanced-memory.md#optional-decision-model), [새 메시지를 볼 대상 정하기](advanced-memory.md#deciding-who-sees-new-messages)로 바로 이동할 수도 있습니다. 작동 방식은 [Advanced memory 참고 문서](advanced-memory.md#advanced-memory-reference)를 참고하세요.

<a id="troubleshooting"></a>

## 문제 해결

| 문제 | 해결 방법 |
| --- | --- |
| Memory recall이 아무것도 불러오지 않을 때 | 임베딩 소스가 설정되어 있는지 확인하세요. 조각이 **Embedding unavailable** 상태라면 **Semantic search (embeddings)** 모델을 설정하거나 내장 모델을 사용하세요. [내장 모델 설정](../connections/local-model.md)을 참고하세요. |
| 조각이 **Waiting for vector** 상태일 때 | 잠시 기다리세요. **Enable memory recall**이 켜져 있는 동안 지문은 응답이 끝난 뒤에 만들어집니다. |
| 관련된 내용이 없는 것 같을 때 | 회상은 관련이 깊은 기억만 추가합니다. 아무것도 추가하지 않는 것은 정상입니다. |
| 채팅이 짧을 때 Memory recall이 아무것도 추가하지 않음 | 정상입니다. 회상은 컨텍스트 창에 더 이상 들어가지 않는 메시지만 추가합니다. [Memory recall이 추가하는 내용](#what-memory-recall-adds)을 참고하세요. |
| 임베딩 모델을 바꾼 뒤 회상이 나빠졌을 때 | **Memories for this chat**에서 **Re-vectorize all**을 클릭하세요. |
| 요약이 생성되지 않을 때 | 채팅에 작동하는 텍스트 계정이 필요합니다. Chat summary는 **Summary provider**를 사용합니다. 쓸 수 있는 계정이 없으면 생성을 건너뜁니다. |
| AI 요약이 나타나지 않을 때 | **Review agent outputs**가 승인을 기다리고 있을 수 있습니다. |
| 요약이 멈춰 있을 때 | 실패한 요약은 잠시 뒤 다시 시도합니다. **Backfill summary**(Roleplay)나 **Backfill**(Conversation)을 실행하세요. |

다른 문제는 [Marinara Engine 문제 해결](../TROUBLESHOOTING.md)을 참고하세요.

## 관련 가이드

- [Advanced memory recall](advanced-memory.md)
- [내장 모델 설정](../connections/local-model.md)
- [AI 제공자에 연결하기](../connections/connecting-to-a-provider.md)
- [Conversation mode: 시작하기](../conversation/getting-started.md)
- [Roleplay mode: 시작하기](../roleplay/getting-started.md)
- [Marinara Engine 문제 해결](../TROUBLESHOOTING.md)
