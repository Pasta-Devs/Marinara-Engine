# Roleplay Mode: 시작하기

Roleplay(롤플레이)는 이야기를 위한 채팅 모드입니다. 메시지 뒤에 무대(배경과 캐릭터 스프라이트)를 두고, 이야기의 세부 정보를 보여 주는 HUD(heads-up display)를 더합니다. 에이전트는 답변과 나란히 실행되는 보조 기능입니다. 예를 들어 날씨를 기록하거나 스프라이트를 고르는 에이전트가 있습니다.

이야기 장면에는 Roleplay를 고르세요. 평범한 메시지 채팅에는 [Conversation](../conversation/getting-started.md)을, 파티와 전투, 주사위가 있는 짜임새 있는 게임에는 [Game Mode](../game/getting-started.md)를 고르세요. Roleplay는 이미지 생성 없이 텍스트 전용 채팅으로도 작동합니다. 스프라이트 자리는 비어 있고, 배경은 단색으로 표시되며, HUD는 그대로 이야기를 기록합니다.

## 롤플레이 시작하기

시작하기 전에: **Connections**(연결) 패널에서 계정을 추가하세요. [AI 제공자에 연결하기](../connections/connecting-to-a-provider.md)를 참고하세요.

1. 상단 바에서 **Chats**(채팅)를 클릭한 다음 **RP** 탭을 클릭하세요.
2. 채팅 목록 위쪽의 **Add**(추가, **+** 버튼)를 클릭하세요. 툴팁에는 **New Roleplay**(새 롤플레이)라고 표시됩니다.

채팅이 열리면서 **Chat Settings**(채팅 설정)와 5단계 설정 마법사가 나타납니다. 필수 항목은 계정뿐입니다. 모든 항목은 나중에 바꿀 수 있습니다.

1. **Name & Connection**(이름과 연결). 롤플레이 이름을 정하고(선택 사항) 답변을 담당할 연결을 고르세요.
2. **Pick a Preset**(프리셋 선택). 프리셋은 프롬프트 구조와 생성 값을 정합니다. 대부분의 채팅에는 기본값으로 충분합니다.
3. **Persona & Characters**(페르소나와 캐릭터). 내 페르소나와 장면에 등장할 캐릭터를 고르세요. 이 단계의 **Create your persona**(내 페르소나 만들기) 버튼은 몇 가지 질문으로 페르소나를 만들어 줍니다. [Player Setup](../characters/interactive-onboarding.md)을 참고하세요.
4. **Attach Lorebooks**(로어북 연결). 로어북은 키워드가 나올 때 AI가 읽는 세계 설정 묶음입니다. 선택 사항입니다.
5. **Enable Agents**(에이전트 활성화). 이 채팅에서 실행할 에이전트를 고르세요. 나중에 **Chat Settings → Agents**(채팅 설정 → 에이전트)에서 바꿀 수 있습니다.
   새로 설치한 앱에는 에이전트가 포함되어 있지 않습니다. 먼저 **Agents → Agent Organizer**(에이전트 → 에이전트 오거나이저)에서 **Background**, **Expression Engine**, **World State**, **Combat**(전투) 등 원하는 에이전트를 설치하세요. [에이전트: 채팅을 위한 AI 도우미](../agents/agents-overview.md)를 참고하세요.

마법사를 마치면 메시지 입력란이 있는 채팅이 보입니다. 첫 메시지를 입력해 보내세요.

## 무대: 배경, 스프라이트, HUD

- **Background**(배경): 메시지 뒤에 깔리는 장면 전체 이미지로, 바뀔 때 부드럽게 전환됩니다. **Background** 에이전트가 매 턴 하나를 고르게 하거나, 채팅마다 하나로 고정할 수 있습니다. [Roleplay 배경](backgrounds.md)을 참고하세요.
- **Sprites**(스프라이트): 무대에 표시되는 캐릭터 그림입니다. 스프라이트가 켜진 캐릭터는 모두 나타날 수 있습니다. 캐릭터 카드에 스프라이트를 업로드해야 합니다. 없으면 그 자리는 비어 있습니다. [캐릭터 스프라이트](../characters/sprites.md)를 참고하세요.
- **HUD**: 트래커(날짜, 시간, 날씨, 위치, 등장 캐릭터, 인벤토리, 퀘스트, 능력치)입니다. **Chat Settings → Agents**에서 켜세요. [Roleplay HUD와 트래커](hud-and-trackers.md)를 참고하세요.

### 스프라이트 표시 설정

**Chat Settings**(채팅 안의 슬라이더 버튼)를 열고 **Agents**로 이동한 다음 **Expression Engine** 카드를 찾으세요. 스프라이트 표정을 고르는 에이전트입니다. 이 설정은 스프라이트가 켜진 캐릭터가 하나 이상 있을 때 나타납니다.

| 설정 | 하는 일 |
| --- | --- |
| **Sprite Source**(스프라이트 소스) | **Expressions**, **Full-body** 또는 둘 다 고르세요. 하나는 켜 두어야 합니다. |
| **Expression Size**(표정 크기), **Full-body Size**(전신 크기) | 각 종류의 스프라이트 크기를 정합니다. |
| **Expression Opacity**(표정 불투명도), **Full-body Opacity**(전신 불투명도) | 각 종류가 얼마나 비쳐 보일지 정합니다. |
| **Default Side**(기본 위치) | **Left**(왼쪽) 또는 **Right**(오른쪽): 새 스프라이트가 처음 놓일 쪽입니다. |
| **Expression Avatars**(감정 아바타) | 켜면 메시지 아바타가 캐릭터의 현재 표정 스프라이트를 사용합니다. |

스프라이트의 크기, 불투명도, 좌우 방향, 위치는 지금 쓰는 브라우저에만 저장됩니다. 다른 기기로 동기화되지 않습니다.

스프라이트를 직접 옮기려면 다음과 같이 하세요.

1. **Expression Engine** 카드에서 **Arrange**(배치)를 클릭하세요. 버튼이 **Done**(완료)으로 바뀝니다.
2. 스프라이트를 원하는 곳으로 끌어 옮기세요. 손을 떼면 하나씩 저장됩니다.
3. 끝나면 **Done**이나 스프라이트 위의 작은 체크 표시를 클릭하세요. **Reset**(초기화)은 직접 지정한 배치를 모두 지웁니다.

입력으로 표정을 지정하려면 장면 전체에는 `/emote happy`를, 캐릭터 한 명에게는 `/emote "Aria" angry`를 보내세요. `/emote`만 보내면 각 캐릭터의 표정 목록이 나옵니다.

작동하지 않는 경우: 스프라이트가 보이려면 캐릭터에 스프라이트 라이브러리가 업로드되어 있어야 합니다. 없으면 표정 에이전트는 실행되어도 보여 줄 것이 없습니다.

## 채팅 도구

채팅 도구(검색, 분기, 요약, 활성 컨텍스트, Agent activity, Author's Notes, 갤러리)는 **Chat Settings**의 섹션입니다. 채팅 안의 슬라이더 버튼으로 여세요. 각 도구가 하는 일은 [채팅 설정](../chats/chat-settings.md)을, 섹션을 별도 창으로 꺼내는 방법은 [섹션을 별도 창으로 꺼내기](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window)를 참고하세요.

<a id="authors-notes"></a>

### Author's Notes

**Author's Notes**(작가노트)는 AI가 답변할 때마다 읽는 노트입니다. 말투 규칙이나 숨겨 둔 사실처럼 계속 유지할 지침에 쓰세요.

1. **Chat Settings**를 열고 **Agents** 아래의 **Author's Notes**를 펼치세요.
2. 노트를 입력하세요. 예: "분위기는 어둡고 긴장감 있게 유지할 것."
3. 잘 모르겠다면 **Injection Depth**(주입 깊이)는 그대로 두세요. 채팅에서 노트가 놓일 위치를 정하는 값입니다. 0은 가장 최근 메시지 뒤이고, 4는 끝에서 네 메시지 앞입니다.

노트가 길다면 컴퓨터에서 상자의 아래쪽 모서리를 끌어 늘리세요. Author's Notes는 Game Mode와 Conversation Mode에서도 똑같이 작동합니다.

<a id="agent-activity"></a>

## 에이전트 활동

**Agent activity**(에이전트 활동)는 채팅의 에이전트가 한 일을 보여 줍니다. 채팅에서 에이전트나 Advanced Memory를 사용하면 나타납니다. **Chat Settings**의 **Agents** 바로 아래에 전용 섹션이 있고, Tracker Panel 아래쪽과 컴퓨터의 Trackers 창 아래쪽에도 있습니다.

- **Activity**(활동) 탭: 에이전트가 저장한 출력으로, 생각 풍선이라고 부릅니다. 하나씩 닫거나 **Clear all**(전체 지우기)을 사용하세요. 사용자 지정 에이전트의 출력도 여기에 나타납니다.
- 에이전트가 작업하는 동안에는 아이콘이 스피너로 바뀝니다. 에이전트가 실패하면 열어 볼 때까지 아이콘에 점이 표시됩니다.
- 실패한 에이전트는 재시도 버튼과 함께 나열됩니다. 실행 중인 에이전트를 중지하고, 트래커를 다시 실행하고, **Clear Trackers**(트래커 비우기)를 사용할 수도 있습니다.
- **Injections** 탭: **Debug mode**(디버그 모드)가 켜져 있을 때만 나타납니다(**Settings → Advanced**(설정 → 고급)). **Knowledge Retrieval**, **Knowledge Router**, 사용자 지정 에이전트 같은 에이전트가 직전 답변의 프롬프트에 추가한 텍스트가 표시됩니다. 조각은 보고 고칠 수 있으며, 이 두 Knowledge 에이전트의 조각이 아니라면 다시 실행할 수도 있습니다. 고친 내용은 같은 답변을 재생성할 때 쓰이는 내용만 바꾸므로, 재생성 결과가 같은 조건으로 반복됩니다. 화면에 있는 답변은 바뀌지 않습니다.

모든 에이전트는 [에이전트: 채팅을 도와주는 AI](../agents/agents-overview.md)를 참고하세요. 이야기를 이끄는 에이전트는 [Narrative Director와 Secret Plot](narrative-director.md)을 참고하세요.

## 전투와 장면

- Roleplay에는 가벼운 전투 계층이 있습니다. Combat 에이전트를 설치하고 추가한 다음 채팅 입력란 위의 **Encounter**(전투)를 클릭하세요. [전투 인카운터(Roleplay)](combat-encounters.md)를 참고하세요.
- 장면은 회상이나 다른 장소를 다루는 곁가지입니다. [장면: Roleplay 분기하기](scenes.md)를 참고하세요.
- 이야기 흐름을 이끌려면 [Narrative Director와 Secret Plot](narrative-director.md)을 참고하세요.
- 주사위 판정과 캐릭터 시트가 있는 탁상용 규칙으로 플레이하려면 [Roleplay: 규칙 집합으로 플레이하기](rulesets.md)를 참고하세요.

## 모델 고르기

캐릭터의 문장은 채팅 연결이 씁니다. 더 강력한 모델을 쓰면 긴 장면에서도 캐릭터의 말투가 더 일관되게 유지됩니다. 에이전트 연결은 상태를 읽거나 표정을 고르는 것 같은 작고 정형화된 작업을 처리하는데, 작은 모델은 이런 작업을 틀릴 수 있습니다. 채팅은 강력한 모델로, 에이전트는 빠르고 저렴한 모델로 돌리는 경우가 많습니다. HUD 값이나 스프라이트가 자주 틀린다면 에이전트를 더 강력한 모델로 옮기세요. 샘플러 설정은 [생성 파라미터](../prompts/generation-parameters.md)를 참고하세요.

## 명령

<a id="turn-on-a-command"></a>
<a id="illustrations"></a>
<a id="sound-cues"></a>
<a id="artifacts-on-demand"></a>
<a id="whispers-and-secrets"></a>
<a id="notes-in-a-merged-group"></a>
<a id="your-private-notes"></a>
<a id="video-clips"></a>
<a id="character-interruptions"></a>

명령어는 캐릭터가 스스로 실행할 수 있는 선택 사항 동작으로, 답변 안에 `[illustrate: ...]` 같은 짧은 대괄호 텍스트로 작성됩니다. 캐릭터는 [일러스트](commands.md#illustrations)와 [동영상 클립](commands.md#video-clips)을 보여 주고, [효과음](commands.md#sound-cues)을 재생하고, [세계 속 아티팩트](commands.md#artifacts-on-demand)를 만들고, [비밀을 속삭이고](commands.md#whispers-and-secrets), [비공개 메모](commands.md#your-private-notes)를 남기고, 주사위를 굴리고, 전투를 시작하고, [말을 끊을](commands.md#character-interruptions) 수 있습니다. **Chat Settings → Agents → Commands**(채팅 설정 → 에이전트 → 명령어)에서 [켜세요](commands.md#turn-on-a-command). 각 명령어와 필요한 조건은 [Roleplay 명령어](commands.md)를 참고하세요.

## Echo Chamber

**Echo Chamber**는 장면에 반응하는 가상의 실시간 관객을 더하는 선택형 에이전트입니다. 일정 시간마다 새 반응을 올리는 스트리밍 채팅과 비슷합니다. **Chat Settings → Agents**의 **Echo Chamber** 카드에서 켜세요.

- 컴퓨터에서는 제목 표시줄을 끌어 옮기고 가장자리를 끌어 크기를 바꾸세요. 계속 열어 두려면 고정하세요. **X**를 누르면 창이 닫히고 이동 가능한 버튼으로 바뀝니다.
- 휴대폰에서는 메시지 위의 작은 창으로 시작합니다. 제목 표시줄을 끌어 옮기거나, 가장자리나 모서리를 끌어 크기를 바꾸세요. **Pin**(창 고정)은 다른 곳을 탭해도 창을 열어 두며, **Lock**(창 잠그기)은 실수로 창을 움직이지 못하게 합니다.
- **Settings → Appearance → App Style**(설정 → 모양 → 앱 스타일)의 **Chat widget style**(채팅 위젯 스타일)을 따릅니다. 채팅마다 배치를 기억합니다.

## CYOA 선택지

CYOA는 Choose Your Own Adventure의 약자입니다. CYOA Choices 에이전트는 기본적으로 꺼져 있으며 Roleplay에서만 작동합니다. 켜면 답변 뒤에 클릭할 수 있는 선택지 버튼이 붙고, 선택지를 클릭하면 그 내용이 다음 메시지로 전송됩니다. 새 선택지를 받으려면 **Re-roll**(리롤)을, 새 선택지가 무엇을 해야 하는지 입력하려면 **Guided**(가이드)를 클릭하세요. 선택지를 합치거나 먼저 고치려면 **Settings → General → Input & Editing**(설정 → 일반 → 입력 및 편집)에서 **Add CYOA choices to draft**(CYOA 선택지를 초안에 추가)를 켜세요. 그러면 선택지를 클릭했을 때 그 텍스트가 메시지 입력란에 추가됩니다.

## 문제 해결

| 증상 | 해결 방법 |
| --- | --- |
| HUD 값이 틀립니다. | 직접 고친 다음 잠가서 다음 실행에서 바뀌지 않게 하세요. [Roleplay HUD와 트래커](hud-and-trackers.md)를 참고하세요. 값이 자주 틀리면 더 강력한 에이전트 모델을 쓰세요. |
| 스프라이트가 바뀌지 않습니다. | 캐릭터에 스프라이트 라이브러리가 있는지 확인하세요. `/emote`를 쓸 수도 있습니다. |
| 배경이 전혀 바뀌지 않습니다. | **Background** 에이전트는 내 라이브러리에서 고르므로 배경을 더 추가하세요. [Roleplay 배경](backgrounds.md)을 참고하세요. |
| 재생성한 답변이 계속 엉뚱한 방향으로 갑니다. | **Debug mode**를 켜고 **Agent activity → Injections**를 연 다음, 재생성하기 전에 저장된 조각을 고치거나 다시 실행하세요. |

더 자세한 도움말은 [Marinara Engine 문제 해결](../TROUBLESHOOTING.md)을 참고하세요.

## 관련 가이드

- [Roleplay 명령어](commands.md)
- [Roleplay 배경](backgrounds.md)
- [Roleplay HUD와 트래커](hud-and-trackers.md)
- [전투 인카운터(Roleplay)](combat-encounters.md)
- [Narrative Director와 Secret Plot](narrative-director.md)
- [Roleplay: 규칙 집합으로 플레이하기](rulesets.md)
- [장면: Roleplay 분기하기](scenes.md)
- [캐릭터 스프라이트](../characters/sprites.md)
- [Conversation을 Roleplay나 Game에 연결하기](../chats/connected-chats.md)
- [매크로](../prompts/macros.md)
