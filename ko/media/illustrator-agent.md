# Illustrator 에이전트

**Illustrator**는 채팅하는 동안 장면을 그림으로 그려 주는 다운로드 가능한 에이전트입니다. 이 가이드에서는 Illustrator를 켜고, 그림체와 이미지 모델을 고르고, 클립을 만드는 방법을 설명합니다. 에이전트는 채팅 하나에서 자동으로 실행되는 작은 AI 도우미입니다.

## Illustrator가 하는 일

Illustrator는 후처리 에이전트이므로 AI가 답변을 마칠 때마다 그 뒤에 실행됩니다. 최신 답변을 읽고 그림으로 남길 만한 순간인지 판단합니다. 그럴 만하다면 이미지 프롬프트(이미지 모델에 무엇을 그릴지 알려 주는 텍스트)를 써서 이미지 서비스에 보냅니다. 만든 이미지는 모두 채팅 **Gallery**(갤러리)에 저장됩니다.

모든 메시지를 그리지는 않습니다. 이미지를 하나 만든 뒤에는 기본적으로 수락된 사용자 메시지와 어시스턴트 메시지가 5개 쌓일 때까지 기다려야 다음 이미지를 만들 수 있습니다. Roleplay 채팅마다 이 수를 바꿀 수 있습니다. 답변을 스와이프하거나 재생성해도 이 수는 늘어나지 않습니다. 그림으로 남길 만한 순간이 아니라고 판단하면 건너뜁니다.

Roleplay(롤플레이)와 Game mode(게임 모드) 채팅에서 동작합니다. 설치하면 Conversation(대화) 셀카와 [동영상 메시지](../conversation/selfies.md#video-messages)도 함께 추가됩니다. 이 가이드의 설정은 Roleplay 기준입니다. Game mode에는 자체 스위치와 옵션이 있습니다([Game mode](#game-mode-the-game-illustrator-toggle) 참고).

## 시작하기 전에

Illustrator는 프롬프트를 쓰지만, 그림은 별도의 이미지 모델이 그립니다. 이미지 모델이 하나 필요합니다. [이미지 생성 제공자와 설정](image-providers.md)을 참고하세요.

이미지 모델을 지정하는 방법은 다음과 같습니다.

1. **Connections**(연결) 패널의 **Jobs**(작업) 탭에서 **Images**(이미지) 작업을 설정하세요.
2. 또는 Illustrator의 **Open setup**(설정 열기) 화면에서 Illustrator 전용 이미지 모델을 지정하세요.
3. 또는 **Chat settings**의 Illustrator 카드에 있는 **Image model**(이미지 모델)에서 이 채팅에만 쓸 모델을 고르세요.

이미지 모델을 찾을 수 없으면 그림 생성이 실패하고 앱이 모델을 고르라고 요청합니다.

## Illustrator 켜기

시작하기 전에 **Agent organizer**에서 **Illustrator**를 설치하세요. [에이전트: 채팅을 도와주는 AI](../agents/agents-overview.md)를 참고하세요.

1. 그림을 넣을 Roleplay 채팅을 여세요.
2. **Chat settings**(채팅 설정)를 열고 **Agents**(에이전트)를 찾으세요.
3. **Enable agents**(에이전트 활성화)를 켜세요.
4. **Misc agents**(기타 에이전트) 그룹에서 **Illustrator**를 찾아 더하기 버튼으로 추가하세요.

자체 옵션이 있는 **Illustrator** 카드가 나타납니다. 에이전트는 토큰을 더 쓰며 턴마다 모델 호출을 늘릴 수 있습니다. 토큰 추정치에는 에이전트 지시문만 포함됩니다.

<a id="game-mode-the-game-illustrator-toggle"></a>

### Game mode: Game Illustrator 토글

Game mode에는 **Prompt mode**(프롬프트 모드) 목록이 없습니다. 게임의 **Chat settings**를 열고 **Agents**(에이전트) 아래에서 **Illustrator**를 찾아 **Game Illustrator**(게임 Illustrator)를 켜세요. 플레이하는 동안 장면 일러스트, 캐릭터 초상화, 장소 배경을 만듭니다. 켜면 그 아래에 **Automatic visuals**(자동 비주얼), **Prompt model**(프롬프트 모델) 같은 나머지 옵션이 나타납니다.

## 그림체 고르기

**Prompt mode** 선택기(카드에는 **Prompt**로 표시됨)는 Illustrator가 쓰는 모든 프롬프트의 그림체를 정합니다. 새 Illustrator는 **Illustration**으로 시작합니다.

| 그림체 | 그리는 것 |
| --- | --- |
| **Illustration** | 완성도 높은 장면 그림 한 장입니다. 무난한 범용 그림체입니다. |
| **Comic page** | 칸, 말풍선, 캡션, 효과음이 들어간 만화 페이지입니다. |
| **Colored manga** | 양식화된 말풍선과 효과음이 들어간 컬러 만화 장면입니다. |
| **B&W manga** | 펜선과 스크린톤 음영으로 그린 흑백 만화 페이지입니다. |
| **Background** | 캐릭터가 없는 장소 그림 또는 상황 설정 컷입니다. |
| **Selfie** | 캐릭터가 직접 찍은 셀카나 가벼운 인물 사진입니다. |

최종 결과물의 느낌은 스타일 프로필에도 좌우됩니다. [이미지 스타일 프로필](style-profiles.md)을 참고하세요.

채팅에서 고른 그림체를 바꾸지 않고 다른 그림체로 그림 한 장을 그리려면 `/illustrate template="Comic Page"`처럼 `/illustrate template=` 뒤에 그림체 이름을 입력하세요. [슬래시 명령어](../chats/slash-commands.md#illustrate-and-make-artifacts)를 참고하세요.

## 프롬프트 모델 고르기

**Prompt model**은 이미지 프롬프트를 쓰는 텍스트 모델입니다. 그림을 그리지는 않습니다. 카드의 **Prompt model** 목록에서 고르세요. 기본값은 **Agent default**(에이전트 기본값)이며, Illustrator에 따로 지정한 모델이 있으면 그 모델을, 없으면 Agents 모델을, 그것도 없으면 채팅의 모델을 씁니다. 게임 장면 이미지는 장면 모델, 채팅의 모델, Agents 모델 순으로 씁니다. 이 필드에는 실제로 쓰일 모델이 표시되며, 셀카와 동영상, 메시지 입력란에서 만드는 그림도 같은 모델을 씁니다. 다른 모델에 프롬프트 작성을 맡기고 싶다면 다른 텍스트 모델을 고르세요.

그림을 그리는 이미지 모델은 **시작하기 전에**에서 지정한 모델입니다.

## 캐릭터를 일관되게 유지하기

카드의 설정 두 개가 그림마다 캐릭터가 같은 모습으로 보이도록 돕습니다. 둘 다 처음에는 꺼져 있습니다.

**Attach card appearance**(카드 외형 첨부)는 보이는 캐릭터마다 저장된 외형 텍스트를 이미지 프롬프트에 덧붙입니다. Roleplay 채팅에서는 선택지가 네 개인 목록입니다.

- **Off**(꺼짐)
- **Images only**(이미지만): 평소 동작입니다.
- **Videos only**(동영상만): 클립에 등장하는 캐릭터의 외형 텍스트를 클립이 받습니다. 그림이 없는 **Prompt only** 클립에서 특히 중요합니다.
- **Images and videos**(이미지와 동영상): 둘 다 적용합니다.

켜져 있을 때 **Image tags**(이미지 태그)를 사용 중인 카드나 페르소나는 **Appearance** 서술문 대신 그 태그를 보냅니다. 서술문이 내레이터용으로 쓰여 이미지 모델이 잘 이해하지 못할 때 사용하세요. 전체 설명은 **Appearance**의 **Prose**(서술문) 탭에 두고, 짧은 태그 형식의 내용은 **Image tags** 탭에 넣은 뒤 **Use for image prompts**(이미지 프롬프트에 사용)를 체크하세요. 태그의 체크가 해제되어 있거나 비어 있으면 이미지 프롬프트는 서술문을 사용합니다. 내레이터는 항상 서술문을 봅니다. 채팅에서 활성화된 Appearance 대체 필드는 자체 태그나 서술문을 사용합니다.

카드나 페르소나의 **Negative tags**(네거티브 태그)도 같은 방식으로 프롬프트 작성 모델에 전달됩니다. 작성 모델은 태그가 장면과 직접 충돌하지 않는 한, NovelAI에서는 해당 캐릭터 자신의 부정 프롬프트에, 캐릭터가 그림에 혼자 있으면 그림의 부정 프롬프트에 복사합니다. 다른 이미지 모델에서 캐릭터가 여러 명이면 모두에게 영향을 주게 되므로 부정 프롬프트에는 넣지 않습니다. Marinara는 그 위에 아무것도 덧붙이지 않으므로, **Prompt grammar**(프롬프트 문법)를 **Off**로 두어도 두 번 전송되지 않습니다([이미지 스타일 프로필](style-profiles.md#prompt-grammar-modes) 참고).

**Send avatar references**(아바타 참조 전송)는 캐릭터와 페르소나의 아바타나 스프라이트를 참조 이미지로 이미지 서비스에 보내, 모델이 얼굴이나 복장을 따라 그릴 수 있게 합니다. 참조 이미지를 받지 않는 서비스도 있습니다. Roleplay 채팅에서는 **Attach card appearance**와 같은 목록입니다. 동영상을 포함하면 **First frame**(첫 프레임)이 **Prompt only**인 클립은 캐릭터의 아바타나 스프라이트에서 시작하며, 선택지는 **Prompt only (avatar from Send avatar references)**로 표시됩니다.

[Character sheet](../characters/sprites.md#character-sheet) 아래의 **Use as reference for illustrations**(일러스트 참조로 사용)를 켠 캐릭터나 페르소나는 아바타 대신 그 시트를 보냅니다. 시트는 **Send avatar references**가 꺼져 있어도 일러스트에 보냅니다. 이때는 시트만 보내고 아바타나 스프라이트는 보내지 않습니다. NovelAI V4.5와 V5, GPT Image, Gemini처럼 이미지를 보고 캐릭터를 따라 그리는 이미지 서비스로 시트를 보낼 때는 이런 카드에 **Appearance** 텍스트가 필요 없습니다. 프롬프트 작성 모델이 외모는 시트에 맡깁니다.

**Reference pictures go to**에서 시트를 포함한 참조 이미지를 받을 대상을 고릅니다.

- **Automatic**(자동): 기본값입니다. 이미지 모델의 연결이 참조 이미지를 받거나 참조 이미지를 받는 다른 연결에 넘기면 이미지 모델로, 그렇지 않으면 프롬프트 작성 모델로 보냅니다.
- **Image model**(이미지 모델): 이미지 모델에만 보냅니다. 연결이 참조 이미지를 받을 수 없으면 아무것도 보내지 않습니다.
- **Prompt writer**: Illustrator의 프롬프트 작성 모델에만 보냅니다. 이 모델이 이미지를 보고 그 내용을 이미지 프롬프트에 묘사합니다.
- **Both**: 이미지 모델과 프롬프트 작성 모델 모두에 보냅니다.

Pollinations나 V4.5 이전의 NovelAI 모델처럼 참조 이미지를 받지 못하는 이미지 연결에는 프롬프트 작성 모델 옵션을 사용하세요. 이미지를 읽는 작성 모델이 필요합니다. 작성 모델이 이미지를 거부하면 이미지를 빼고 요청을 다시 보내며, 서버를 재시작할 때까지 해당 작성 모델에는 이미지를 보내지 않습니다. 연결에 이미지를 읽지 못한다고 표시된 작성 모델에도 보내지 않습니다. 작성 모델에 이미지를 보내면 실행할 때마다 토큰을 사용합니다. 이미지는 최대 4개를 보냅니다. `[illustrate: characters="…"]`에 이름이 나온 카드의 이미지, 또는 지정하지 않았다면 채팅의 활성 캐릭터와 페르소나의 이미지가 먼저 오고, 착용한 [옷장](../characters/wardrobe.md#reference-pictures) 항목의 이미지, 활성 로어북 항목의 이미지가 차례로 이어집니다. **What to carry over from the pictures**에는 그림체가 아닌 캐릭터의 외모만처럼, 작성 모델이 복사할 내용을 적습니다. Roleplay 채팅은 **Send avatar references** 아래에서 자체 **Reference pictures go to**를 설정할 수 있습니다.

참조 이미지를 받지 않는 이미지 모델을 계속 쓰면서, 참조 이미지가 있는 그림만 두 번째 모델이 그리게 할 수도 있습니다. [참조 이미지가 있을 때 다른 모델 사용하기](image-providers.md#use-another-model-for-pictures-with-references)를 참고하세요.

Roleplay 채팅에서는 로어북 항목이 답변에 활성화되어 있으면 그 항목의 **Reference images**(참조 이미지)에 있는 그림도 이미지 모델로 갑니다. 그림이 맞춰야 할 의상, 소품, 방에 활용하세요. 따로 켜는 설정은 없습니다. 참조 이미지를 받는 이미지 서비스만 이 그림을 받습니다. Arli AI, SD Web UI, Draw Things에는 보내지 않습니다. 이 서비스들은 항목의 그림에서 그림을 시작해 버리기 때문입니다. **Send avatar references**를 켜면 이 그림도 아바타처럼 **Reference pictures go to**를 따릅니다. **Prompt writer**는 대신 등장인물의 그림 뒤에 이 그림을 붙여 작성 모델로 보냅니다. 이 그림은 [World Maps](../agents/hierarchical-maps.md)의 **Location reference image**와 아바타 다음에 오며, 그림은 모두 합쳐 6장을 넘지 않습니다. **Position**(위치)을 **Outlet**(아웃렛)으로 설정한 항목은 그 Outlet이 쓰일 때만 그림을 보내며, Gallery의 **Illustrate**(이미지 생성) 버튼에서는 보내지 않습니다.

<a id="control-how-often-it-draws"></a>

## 그리는 빈도 조절하기

Illustrator 카드에는 전체 설정 화면을 여는 **Open setup** 버튼이 있습니다. 여기에서 기본 실행 간격을 정하고 전용 이미지 모델을 지정합니다.

Roleplay 채팅마다 **Chat settings**의 카드에 자체 **Image run interval**(이미지 실행 간격)이 있습니다("Messages between automatic images in this chat. 0 means only when you ask."). 값을 정하지 않은 채팅은 설정 화면의 값을 쓰며, 기본값은 **5**입니다. 카드에는 **Using agent default**(에이전트 기본값 사용 중) 또는 **Chat override**(채팅 재정의)가 표시됩니다. 되돌리려면 **Use agent default**(에이전트 기본값 사용)를 누르세요. 채팅에 Illustrator를 추가할 때 추가 창에도 같은 필드가 나오며, 값은 그 채팅에만 저장됩니다.

수동 전용 모드로 쓰려면 **Image run interval**을 **0**으로 설정하세요. 자동 장면 배경을 포함한 자동 실행이 멈추지만, 에이전트는 Gallery 작업에 계속 쓸 수 있습니다. 다시 시작하려면 양수를 설정하세요.

지금 바로 그림을 만들려면 **Chat settings**를 열고 **Gallery**를 펼친 다음 **Illustrate**를 클릭하세요. Illustrator가 즉시 한 번 실행되고, 버튼에 **Generating...**(생성 중...)이 표시됩니다.

## 클립 만들기

Roleplay 채팅의 **Chat settings → Agents → Illustrator**에는 **Illustrator makes**(Illustrator 생성물) 설정이 있습니다.

- **Pictures**(이미지): 기본값입니다. 그림만 만듭니다.
- **Pictures and clips**(이미지 및 클립): 액션, 추격, 무언가 부서지는 장면처럼 동작이 중요할 때 Illustrator가 새 그림을 짧은 클립으로 바꿀 수도 있습니다. 이야기를 서술하는 모델이 `[illustrate]`로 요청한 그림도 포함됩니다. 동작 설명은 Illustrator가 동영상 모델의 **Video prompting instructions**(동영상 프롬프트 지시문)에 따라 작성합니다. 그림이 먼저 나타나고, 클립이 준비되면 Marinara가 같은 메시지에 추가합니다.
- **Clips only**(클립만): Illustrator가 그림을 보여 줄 자리마다 짧은 클립을 보여 줍니다. Illustrator가 그린 그림은 클립의 첫 프레임이 되고, 답변이 아니라 Gallery로 갑니다. 클립이 실패하면 그림이 표시됩니다.

클립은 **Scene videos**(장면 비디오)의 동영상 모델을 쓰며, 클립마다 동영상 요청이 하나씩 발생합니다. 작동하는 동영상 모델이 없으면 **Clips only**에서도 Illustrator는 그림을 만듭니다. 이미지를 만드는 사용자 지정 에이전트도 같은 설정을 따릅니다. [장면 동영상 생성](scene-video.md)을 참고하세요.

**Video run interval**(동영상 실행 간격)은 Illustrator가 클립을 만들도록 설정하면 나타납니다. 클립이 나온 뒤 다음 클립까지 지나야 하는 사용자 메시지와 어시스턴트 메시지 수이며, **Image run interval**과는 별개입니다.

- **Clips only**에서는 모든 실행이 클립이 되고, **Video run interval**이 Illustrator의 실행 빈도를 정하며, **Image run interval**은 숨겨집니다.
- 값이 없는 채팅은 **Open setup** 화면의 **Video run interval**을 쓰고, 거기에도 없으면 5를 씁니다.
- **0**: Illustrator가 자동으로 클립을 만들지 않습니다. `[illustrate]` 요청도 마찬가지이며, 대신 그림이 나옵니다.
- 답변 하나가 받는 클립은 최대 **Max videos per reply**(응답당 동영상 수)개입니다. 이 값은 **Settings → Images & video → Video generation**(설정 → 이미지 및 동영상 → 동영상 생성)에 있습니다.
- Gallery에서 그림을 애니메이션으로 만드는 기능은 계속 쓸 수 있습니다. **Clips only**에서는 메시지의 **Illustrate** 버튼이 클립을 만듭니다.
- 클립을 받은 답변을 스와이프하면 새 답변으로 계산되어 자체 클립을 받을 수 있습니다. 이전 스와이프는 기존 클립을 유지합니다.

같은 섹션의 **First frame**은 모든 Roleplay 클립이 무엇에서 시작할지 정합니다. Illustrator의 클립, `/video`, Gallery의 **Video**(비디오) 버튼에 적용됩니다. 선택지는 새 Illustrator 그림, 이름이 나온 캐릭터의 아바타나 스프라이트, 그림을 쓰되 없으면 아바타로 대체하는 방식, 그림 없음입니다. Conversation 동영상 메시지도 같은 설정을 씁니다.

- 아바타나 그림 없음을 고른 **Clips only**: 그림을 그리지 않습니다. 클립은 Illustrator가 작성한 장면과 동작으로 만들어집니다.
- **Pictures and clips**: 그림은 계속 표시되며, 클립만 아바타에서 시작하거나 아무것도 없이 시작합니다.
- 첫 프레임을 고르지 않음: 클립만을 위해 그림을 그리는 일은 없습니다. **Pictures and clips**는 Illustrator가 방금 만든 그림을 애니메이션으로 바꿉니다. **Clips only**, `/video`, **Video**는 장면만으로 클립을 만듭니다.

자체 그림이 없는 클립은 페르소나를 포함해 이름이 나온 모든 인물을 묘사합니다. 아바타 첫 프레임은 처음 이름이 나온 인물에서 시작합니다.

메시지의 **Illustrate** 버튼으로 Illustrator를 다시 실행해도 **Illustrator makes**와 **First frame**을 따릅니다.

<a id="backgrounds-and-weather"></a>

## 배경과 날씨

Illustrator는 배경도 그립니다. **Chat settings → Agents**(채팅 설정 → 에이전트)의 Illustrator 카드에서 설정하세요.

- **장면 배경 생성**은 이야기가 새로운 장소로 이동하면 배경을 그립니다. 그 장소의 그림이 이미 있으면 그리지 않습니다.
- **배경의 날씨별 버전**은 현재 배경을 이야기 속 날씨에 맞춰 다시 그립니다. 움직이는 비나 눈은 방의 창문에만 표시합니다.
- **배경 시간대 버전**은 이야기의 시간대가 바뀌면 배경을 새벽, 낮, 일몰, 밤으로 다시 그립니다.
- **결정 모델 확인**은 답변마다 판단 모델로 새 장소, 날씨, 시간대를 확인하여 배경이 실행 주기를 기다리지 않게 합니다.

모두 기본값은 꺼짐입니다. [배경의 날씨 버전](../roleplay/backgrounds.md#weather-versions-of-backgrounds)을 참고하세요.

<a id="check-pictures-with-a-decision-model"></a>

## 판단 모델로 이미지 확인하기

이미지를 읽는 내장 [판단 모델](../connections/decision-models.md#features-that-look-at-pictures)(Liquid d1, Valen 또는 Winnow)이 있으면 Illustrator 카드에 설정 세 가지가 더 생깁니다. 모두 기본적으로 꺼져 있으며, 이런 모델이 없으면 비활성화되고 ⓘ가 표시됩니다.

- **이미지 확인**은 새 그림, 날씨 버전, 셀카마다 요청한 내용이 그려졌는지 확인합니다. 셀카는 캐릭터의 아바타와도 비교합니다. **일치하지 않으면 다시 생성**은 확인을 통과하지 못하면 그림을 한 번 더 그립니다. **항상 2개를 만들고 더 나은 이미지 유지**는 두 장을 그려 더 나은 그림을 남깁니다. 그림을 추가할 때마다 이미지 생성이 한 번 더 필요합니다.
- **Also check**(추가 확인 사항)는 **Picture check** 아래에 있으며, `Kaelen has short red hair`처럼 직접 정한 확인 사항을 한 줄에 하나씩, 최대 6개 추가합니다. `not: The picture has writing or a watermark`처럼 그림에 나오면 안 되는 내용은 줄 앞에 `not:`를 붙이세요.
- **Skip a picture the newest one already shows**(최신 이미지에 이미 나온 내용은 생성 건너뛰기)는 채팅의 최신 이미지와 그리려는 내용을 비교해, 최신 이미지를 반복하게 되면 새 그림을 그리지 않습니다. 직접 요청한 그림은 항상 만듭니다.
- **Reuse a library background that looks like the place**(장소와 비슷한 라이브러리 배경 재사용)는 **Generate scene backgrounds**(장면 배경 생성) 기능을 돕습니다. 라이브러리에 새 장소의 이름으로 된 배경이 없으면 판단 모델이 장소와 같은 단어가 들어간 라이브러리 배경을 최대 4개까지 보고, 일치하는 라이브러리 배경이 있으면 새로 그리는 대신 그 배경을 표시합니다. 내장 Nemotron-3.5-Embed-1B처럼 **Embeddings**(임베딩) 모델이 이미지를 읽으면, 같은 단어가 없어도 판단 모델이 장소와 가장 비슷하게 보이는 배경 2개를 먼저 살펴봅니다([내장 임베딩 모델](../connections/providers-reference.md#built-in-embedding-model) 참고).

Conversation 채팅에서는 셀카용 **Picture check**가 Illustrator 카드에 있습니다.

실행할 수 없는 확인은 통과로 처리하므로 그림이 그대로 유지됩니다.

## NovelAI의 여러 캐릭터 장면

Illustrator의 이미지 모델이 V4, V4.5 또는 V5 모델을 쓰는 NovelAI이면, 프롬프트 작성 모델이 보이는 캐릭터마다 캐릭터별 설명을 하나씩 추가합니다. 보이는 캐릭터가 한 명뿐이어도 마찬가지입니다. 각 설명에는 그 캐릭터의 외모, 의상, 표정, 자세가 담깁니다. 장면 배치가 분명할 때만 설명에 화면 안의 대략적인 위치가 들어가고, 그렇지 않으면 NovelAI가 캐릭터를 알아서 배치합니다. Marinara는 설명을 장면의 캐릭터 목록과 대조해 일치하지 않는 설명은 버리고, 나머지를 메인 프롬프트와 함께 NovelAI 고유의 캐릭터 프롬프트로 보냅니다. 이렇게 하면 머리카락, 옷 등의 특징이 캐릭터끼리 섞이지 않습니다. **Illustrate**로 만든 이미지와 캐릭터의 `[illustrate]` 명령으로 만든 이미지에도 같은 설명이 붙습니다.

V5는 최대 22명, V4와 V4.5는 최대 6명을 받습니다. 보이는 캐릭터가 더 많으면 가장 중요한 캐릭터를 남기고 나머지는 이름 없는 배경 인물이 됩니다.

고정된 특징은 **Appearance** 필드에서 가져옵니다. 이미 Danbooru 태그로 되어 있으면 그대로 복사하고, 일반 문장이면 작성 모델이 태그로 바꿉니다. 옷은 캐릭터 트래커가 실행될 때 트래커의 현재 의상에서 가져오며, 역시 태그로 바꿉니다.

**Attach card appearance**를 켜면 작성 모델은 채팅에 있는 모든 카드와 페르소나의 Appearance 전문도 받으므로, 긴 카드와 여러 캐릭터를 담은 카드(캐릭터 여러 명을 설명하는 카드)의 텍스트가 잘리지 않습니다. 여러 캐릭터를 `[NAME] tags | [NAME] tags` 형식으로 설명한 카드는 캐릭터별로 나뉘어 나열됩니다. 작성 모델은 고정된 특징을 해당 캐릭터의 설명에 복사하고, 카드의 의상 태그는 트래커나 장면이 덮어쓰는 기본값으로 취급하며, 장면에 없는 캐릭터는 무시합니다. 설명이 돌아오면 Marinara는 작성 모델이 설명을 붙이지 않은 보이는 캐릭터에 대해서만 외형 줄을 메인 프롬프트에 추가합니다. 작성 모델이 설명을 아예 건너뛰면, Marinara는 보이는 캐릭터로 나열된 캐릭터에 대해서만 이 줄을 추가하고, 태그가 이미 메인 프롬프트에 있는 캐릭터는 뺍니다.

별도 설정은 필요 없습니다. 캐릭터별 설명은 NovelAI 자체 호스트를 쓸 때만 나타나므로 프록시나 다른 서비스는 영향을 받지 않습니다. **Review image and video prompts**(전송 전에 미디어 프롬프트 표시)를 켜면 검토 창이 메인 프롬프트 아래에 설명을 읽기 전용으로 나열합니다. 메인 프롬프트는 평소처럼 편집하세요.

## 갤러리 저장과 프롬프트 확인

**Settings → Images & video → Overall generations**(설정 → 이미지 및 동영상 → 전체 생성)의 **Save generated images to character galleries**(생성한 이미지를 캐릭터 갤러리에 저장)는 기본적으로 켜져 있습니다. 끄면 채팅 일러스트와 셀카가 이미지에 나온 캐릭터와 페르소나의 갤러리에 더 이상 추가되지 않습니다. 이미지는 대화와 채팅 Gallery에 계속 표시되며, 갤러리에 직접 저장하는 기능도 계속 동작합니다. 기존 항목은 바뀌지 않습니다. 갤러리는 이미지 파일을 공유하므로 이 설정은 어느 갤러리에 이미지가 나열되는지만 정합니다. 파일은 삭제하지 않습니다.

새 NovelAI 일러스트의 경우 이미지 검사기에 장면 및 스타일 프롬프트가 표시되고, 그 뒤에 캐릭터별 긍정 설명이 ` | `로 구분되어 이어집니다. 갤러리에 저장되는 프롬프트도 같습니다.

답변을 재생성하지 않고 프롬프트를 바꿔 일러스트를 다시 그리려면 일러스트를 열고 **Regenerate image**(이미지 재생성)를 사용하세요. [이미지 다시 만들기](scene-backgrounds.md#regenerating-an-image)를 참고하세요.

Roleplay의 이전 메시지나 범위를 그림으로 만들려면 `/illustrate range=12` 또는 `/illustrate range=12-18`을 사용하세요. [슬래시 명령어](../chats/slash-commands.md)를 참고하세요.

## 관련 가이드

- [이미지 생성 제공자와 설정](image-providers.md)
- [이미지 스타일 프로필](style-profiles.md)
- [장면 배경과 Gallery](scene-backgrounds.md)
- [에이전트: 채팅을 도와주는 AI](../agents/agents-overview.md)
- [AI 제공자에 연결하기](../connections/connecting-to-a-provider.md)
