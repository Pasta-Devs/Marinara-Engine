# 캐릭터 만들기와 편집

캐릭터 카드는 AI 캐릭터를 정의하는 파일입니다. 그 캐릭터가 누구인지, 어떻게 말하는지, 어떤 모습인지, 채팅이 어떻게 시작되는지가 여기에 담깁니다. 카드는 Character editor(캐릭터 편집기)에서 작성합니다. AI는 답변할 때마다 카드 필드를 읽으므로, 명확하고 구체적으로 쓸수록 캐릭터가 일관되게 유지됩니다.

## 캐릭터 만들기

1. 상단 바에서 **Characters**(캐릭터)를 클릭하세요. 보이지 않으면 먼저 **More**(더보기)를 여세요.
2. **Add**(추가)를 클릭하세요. **Create character**(캐릭터 만들기) 창이 열립니다.
3. **Name \***(이름) 입력란에 이름을 입력하세요. 이름은 필수입니다.
4. 동그란 아바타 자리를 클릭해 그림을 추가하세요. 이 단계는 선택입니다.
5. **Create character**를 클릭하세요.

카드가 빈 필드로 저장되고 Character editor가 열립니다.

6. **Personality & story**(성격과 이야기) 섹션을 열고 캐릭터가 누구인지 **Description**(설명)에 적으세요. 그런 다음 **Greetings & dialogue**(인사말과 대화)를 열고 **First message**(첫 메시지)를 추가하세요. 첫 메시지는 Roleplay(롤플레이) 채팅이 시작되는 방식입니다.
7. 헤더의 **Save**(저장)를 클릭하세요.

이미 카드 파일이 있다면 대신 **Import / Export**(가져오기 / 내보내기)를 클릭하세요. [캐릭터 카드 가져오기와 내보내기](import-export.md)를 참고하세요.

### 내 캐릭터와 채팅 시작하기

채팅을 시작할 때 그 캐릭터를 고르세요. [Roleplay mode: 시작하기](../roleplay/getting-started.md) 또는 [Conversation mode: 시작하기](../conversation/getting-started.md)를 참고하세요.

<a id="the-character-editor-at-a-glance"></a>

## Character editor 한눈에 보기

Character editor는 채팅 영역을 전체 화면 작업 공간으로 바꿉니다. 옆 패널에는 섹션이 다섯 그룹으로 나열됩니다. 모든 섹션은 스크롤하는 한 페이지에 있으며, 목록에서 섹션을 클릭하면 그 위치로 이동합니다. 목록의 각 섹션에는 **Needs a name**(이름 필요)이나 **3 of 4**(4개 중 3개) 같은 짧은 상태가 표시됩니다. 목록 위의 **Find a setting**(설정 찾기)에 입력하면 원하는 필드가 있는 섹션을 찾을 수 있습니다. 화면이 좁으면 목록이 서랍 형태로 접히며, 양식 위의 섹션 이름을 눌러 열 수 있습니다.

| 그룹 | 섹션 |
| --- | --- |
| **Who they are**(캐릭터 소개) | **Basics**(기본 정보), **Personality & story** |
| **How they look**(외모) | **Appearance**(모양), **Colors**(색상), **Images**(이미지) |
| **How they talk**(말하는 방식) | **Greetings & dialogue**, **Player setup**(플레이어 설정), **Conversation**, **Voice**(음성) |
| **Their world**(캐릭터의 세계) | **Lorebook**(로어북), **Game stats**(게임 능력치) |
| **Behind the scenes**(무대 뒤) | **Prompts & scripts**(프롬프트와 스크립트), **Card details**(카드 세부 정보) |

헤더에는 자주 쓰는 조작 버튼이 모여 있습니다.

- **Back**(뒤로) 화살표, 아바타 타일, 이름 입력란, 그리고 `Modern AU version`처럼 짧은 꼬리표를 다는 제목 또는 코멘트 입력란. 그 아래 줄에는 제작자와 버전이 표시됩니다.
- **Save**. 무언가 바꾸기 전까지는 꺼져 있습니다. 작업하는 동안에는 아바타를 업로드하는 중이면 **Uploading…**(업로드 중…), 로어북을 카드에 추가하는 중이면 **Embedding…**(임베딩 중…), 그 밖에는 **Saving…**(저장 중…)이 표시됩니다.
- **Favorite**(즐겨찾기) 별.
- **…**(**More actions**(추가 작업)) 메뉴에는 다음 항목이 있습니다.
  - **Ask Professor Mari**(Mari 교수님에게 묻기). 이 카드에 관해 Professor Mari에게 질문합니다.
  - **Export character**(캐릭터 내보내기). [캐릭터 카드 가져오기와 내보내기](import-export.md)를 참고하세요.
  - **Update from card file…**(카드 파일로 업데이트…)와, Card browser에서 가져온 카드의 **Check for update**(업데이트 확인). [기존 캐릭터 업데이트하기](import-export.md#update-a-character-you-already-have)를 참고하세요.
  - **Move to Personas**(페르소나로 이동). 같은 카드를 페르소나 라이브러리에 넣습니다. [Characters와 Personas 사이에서 카드 옮기기](personas.md#move-a-card-between-characters-and-personas)를 참고하세요.
  - **Import character as persona**(캐릭터를 페르소나로 가져오기). 이 카드를 새 페르소나로 복사합니다. [페르소나](personas.md)를 참고하세요.
  - **Duplicate character**(캐릭터 복제).
  - **Delete character**(캐릭터 삭제).

편집기를 나가면 먼저 변경 내용이 저장됩니다. 저장에 실패하면 초안을 유지한 채 편집기가 열린 상태로 남으므로 다시 시도할 수 있습니다.

별도 가이드가 있는 섹션은 다음과 같습니다.

| 섹션 | 가이드 |
| --- | --- |
| **Appearance**(**Wardrobe**(옷장) 부분) | [옷장: 의상과 변신](wardrobe.md) |
| **Colors**와 **Game stats** | [캐릭터 색상과 롤플레이 스탯](colors-and-stats.md) |
| **Images** | [캐릭터 스프라이트](sprites.md)와 [캐릭터와 페르소나 갤러리](galleries.md). 아래의 [이미지](#images)를 참고하세요. |
| **Player setup** | [Player setup](interactive-onboarding.md) |
| **Conversation** | [Conversation mode 프로필](../conversation/profiles.md) |
| **Lorebook** | [로어북을 캐릭터와 페르소나에 연결하기](../lorebooks/linking-to-characters.md) |

아래에서는 나머지 섹션과 아바타, 버전 히스토리를 설명합니다.

<a id="metadata-tab"></a>

<a id="basics"></a>

## 기본 정보

**Basics** 섹션에는 아바타와 카드의 이름 및 분류에 필요한 정보가 들어갑니다. 대부분은 AI에 전달되지 않습니다.

- 아바타와 자르기 도구입니다. [아바타 추가하기](#add-an-avatar)를 참고하세요.
- **Name**(이름). 화면에 표시되는 이름입니다. 프롬프트에서는 `{{char}}`로 쓰입니다. `{{char}}`는 Marinara가 캐릭터 이름으로 바꿔 넣는 자리 표시자입니다.
- **Creator**(제작자). 카드를 만든 사람입니다. 공유할 때 제작자를 밝히는 데 씁니다.
- **Title / comment**(제목 / 설명). `Modern AU version`처럼 이름 아래에 표시되는 짧은 꼬리표입니다.
- **Other names**(다른 이름). `Clark Kent, Kal-El, Mr. Kent`처럼 캐릭터가 쓰는 별명, 전체 이름, 호칭을 입력합니다. 여러 이름을 쉼표로 구분하고 <kbd>Enter</kbd>를 누르거나 **Add**를 클릭하세요. Roleplay 채팅에서는 이 이름에도 이름 색상을 적용할 수 있습니다. Character Tracker는 이 이름 중 하나로 추적하는 캐릭터를 카드에 연결합니다. [캐릭터 색상](colors-and-stats.md#the-three-colors)을 참고하세요.
- **Tags**(태그). 태그 추가 입력란에 태그를 입력하고 <kbd>Enter</kbd>를 누르거나 **Add**를 클릭하세요. 여러 태그는 쉼표로 구분하세요. 입력란은 라이브러리에서 이미 쓰고 있는 태그를 많이 쓰인 순서대로 추천합니다. 태그 하나는 옆의 X로 지우고, 전부 지울 때는 **Remove all**(전체 삭제)을 클릭하세요.
- **Talkativeness**(수다스러움). 0에서 100퍼센트까지의 슬라이더입니다. 그룹 채팅에서 이 캐릭터가 얼마나 자주 말할지 정합니다. 기본값은 50퍼센트입니다.

<a id="card-tab"></a>

<a id="personality--story"></a>

## 성격과 이야기

**Personality & story** 섹션에는 모델이 캐릭터를 어떻게 이해하고 연기할지 정하는 필드가 있습니다. 필드마다 예상 크기가 토큰(모델이 읽는 작은 텍스트 조각) 단위로 표시됩니다.

| 필드 | 쓸 내용 | AI에 전달 |
| --- | --- | --- |
| **Description** | 캐릭터의 전반적인 정체성과 역할입니다. | 모든 프롬프트 |
| **Personality**(성격) | 기질, 말버릇, 행동 양식입니다. | 예 |
| **Backstory**(배경 이야기) | 지나온 이력, 출신, 중요한 인간관계입니다. | 예 |
| **Scenario**(시나리오) | 이 캐릭터로 새 채팅을 시작할 때 쓰는 기본 상황입니다. | 예 |
| **Public face** | 카드에서 비공개 내용을 뺀 정보입니다. | 매크로나 설정으로 요청한 곳에서만 전송 |

**Public face**에는 다른 등장인물이 이 캐릭터에 대해 보거나 알 수 있는 내용을 적습니다. 외모, 태도, 역할, 평판, 공개된 관계 등이 해당합니다. 비밀, 속마음, 비공개 과거와 캐릭터를 연기하는 방법에 관한 지침은 빼세요. 이 필드는 캐릭터 카드의 일부로 전송되지 않습니다. 프롬프트는 `{{publicFace}}` 매크로를 넣은 곳에서만 이를 읽으며, 내 페르소나에는 `{{personaPublicFace}}`를 씁니다. [프롬프트 매크로](../prompts/macros.md#identity-character-and-persona-macros)를 참고하세요. Individual Roleplay 그룹 채팅에서 **Others' public faces**를 켜면 다른 캐릭터의 턴에 이 필드를 보냅니다. [추가 Individual 설정](../chats/group-chats.md#more-individual-settings)을 참고하세요. **Characters**(캐릭터) 또는 **Persona**(페르소나) 소스가 **Public face**인 에이전트는 카드 대신 이 필드를 읽습니다. [그 밖의 설정](../agents/custom-agents.md#other-settings)을 참고하세요. **Send public faces**를 켜면 Roleplay에서 Impersonate도 카드 대신 이 필드를 읽습니다. [Impersonate 설정](../chats/guided-and-impersonate.md#the-impersonate-settings)을 참고하세요. 내 페르소나의 경우 Roleplay 채팅의 **Send public face**(Public face 전송)를 켜면 페르소나 카드의 나머지 내용 대신 이 필드를 보냅니다. [Public face만 전송](choosing-your-persona.md#send-only-your-public-face)을 참고하세요.

<a id="appearance"></a>

## 외모

**Appearance** 섹션에는 **Appearance** 필드(외모, 옷차림, 시각적 특징)와 [옷장](#dress-a-character-with-the-wardrobe)이 있습니다. 이 필드는 AI에 전달되며 AI 아바타 프롬프트를 채우는 데도 쓰입니다.

**Appearance**에는 **Prose**(서술문)와 **Image tags**(이미지 태그) 탭이 있습니다. **Prose**는 외모를 설명하는 본문입니다. **Image tags**에는 LoRA 트리거 단어(사용자 지정 이미지 스타일을 켜는 키워드)처럼 이미지 프롬프트에 쓸 짧은 태그를 적습니다. 태그를 입력하면 **Use for image prompts**(이미지 프롬프트에 사용)가 체크되고, 탭에 점이 표시되어 사용 중임을 알립니다. 체크된 상태에서 태그가 채워져 있으면 이미지 프롬프트는 태그를 적힌 그대로 쓰고, 서술문은 배경 정보로만 포함됩니다. 태그를 보관만 하고 쓰지 않으려면 체크를 해제하세요. 그러면 이미지 프롬프트는 **Prose**를 사용합니다. AI 아바타 프롬프트도 태그를 바탕으로 채워집니다. 내레이터는 항상 **Prose**의 내용을 봅니다. **Images** 섹션의 **Go to Appearance**(외모로 이동)로 이곳에 올 수 있습니다. **Image tags** 탭에는 자체 마법봉이 있습니다. [마법봉으로 이미지 태그 만들기](#image-tags-from-the-wand)를 참고하세요.

태그 아래의 **Negative tags**(네거티브 태그)에는 캐릭터를 절대 그리면 안 되는 요소를 적습니다. 예를 들어 긴 머리 캐릭터에 계속 앞머리가 생긴다면 `bangs`를 넣습니다. 이 칸도 **Use for image prompts**를 함께 쓰므로, 입력하면 그 체크도 켜집니다. 위쪽 태그가 비어 있어도 이미지 프롬프트는 **Prose**에 네거티브 태그를 더해 사용합니다. 어디에 들어가는지는 그림에 따라 다릅니다.

- **캐릭터별 프롬프트를 쓰는 NovelAI**: 이 캐릭터 자신의 부정 프롬프트에 들어가므로, 다른 캐릭터는 앞머리를 그대로 유지합니다.
- **그림에 이 캐릭터만 나오는 경우**(일러스트, 셀카, 아바타, 트래커 초상화): 그림의 부정 프롬프트에 들어갑니다.
- **다른 이미지 모델에서 캐릭터가 여러 명 나오는 경우**: 모두에게 영향을 주는 공용 부정 프롬프트에는 넣지 않습니다. 그래도 Illustrator는 그 특징이 그림에 들어가지 않도록 합니다.

Illustrator에서는 이 태그가 **Attach card appearance**(카드 외형 첨부)를 따릅니다. [Illustrator 에이전트](../media/illustrator-agent.md)를 참고하세요.

<a id="images-tab"></a>

<a id="images"></a>

## 이미지

**Images** 섹션에서는 이미지 속 캐릭터의 모습을 설정합니다. 상단의 버튼을 눌러 각 구역으로 이동하세요.

- **Character sheet**(캐릭터 시트). 캐릭터의 참조 이미지입니다. **Manage**(관리)를 클릭해 시트를 만들거나 업로드하거나 고르세요. 시트 아래의 **Use as reference for illustrations**(일러스트 참조로 사용)를 켜면 일러스트, 셀카, 클립에 아바타 대신 시트를 보냅니다. [Character sheet](sprites.md#character-sheet)를 참고하세요.
- **Selfie instructions**(셀카 지침). 카메라 스타일이나 표정 등 캐릭터의 Conversation 셀카에 넣는 선택 사항입니다. Noodle과 Slurp에서도 각 설정에서 켜면 사용할 수 있습니다. [셀카](../conversation/selfies.md)를 참고하세요.
- **Sprites**(스프라이트). 표정, 전신 스프라이트, 통화 클립입니다. [캐릭터 스프라이트](sprites.md)를 참고하세요.
- **Gallery**(갤러리). 캐릭터에 연결해 보관하는 이미지와 동영상입니다. [캐릭터와 페르소나 갤러리](galleries.md)를 참고하세요.

페르소나의 **Images** 섹션에도 **Selfie instructions**를 제외한 같은 항목이 있습니다.

## 인사말과 대화

**Greetings & dialogue** 섹션에서는 채팅이 어떻게 시작되고 캐릭터가 어떤 말투를 쓰는지 정합니다.

- **First message**. 새 Roleplay 채팅의 첫 메시지입니다. Conversation(대화)과 Game(게임) 채팅은 인사말로 시작하지 않습니다.
- **Alternate greetings**(대체 인사말). 추가로 준비하는 첫 메시지입니다. Roleplay 채팅을 시작할 때 어느 것을 쓸지 고를 수 있습니다. 위아래 컨트롤로 순서를 바꾸고, X로 하나를 지우세요.
- **Example dialogue**(예시 대화). 캐릭터의 말투를 알려 주는 대화 예시입니다. 예시는 `<START>`로 구분하고, 자리 표시자로 `{{user}}`와 `{{char}}`를 쓰세요.

```text
<START>
{{user}}: Hello!
{{char}}: *waves excitedly* Hey there!
```

인사말과 예시 메시지에는 캐릭터의 Gallery 이미지를 표시할 수 있습니다. [갤러리 이미지를 메시지와 인사말에서 다시 사용하기](galleries.md#reuse-a-gallery-image-in-messages-and-greetings)를 참고하세요. 인사말에 다른 웹사이트의 이미지가 표시되면 **Save images locally**(이미지를 로컬에 저장)로 Gallery에 사본을 보관할 수 있습니다. [인사말의 웹 이미지 저장하기](galleries.md#save-web-images-from-greetings)를 참고하세요.

<a id="write-a-card-field-with-the-wand"></a>

## 마법봉으로 카드 필드 작성하기

**Summary**, **Description**, **Personality**, **Backstory**, **Appearance**(두 탭 모두), **Scenario**, **Public face**, **Example dialogue**, **First message**와 각 **Alternate greeting** 필드 위에는 아이콘만 있는 마법봉 버튼이 있습니다. 툴팁에 그 버튼이 작성할 필드가 표시됩니다.

시작하기 전에: 작동하는 텍스트 연결을 설정하세요. [AI 제공자에 연결하기](../connections/connecting-to-a-provider.md)를 참고하세요.

1. 필드에 `smart, scientist, handsome`처럼 유지할 아이디어를 적거나 비워 두세요.
2. AI가 참고할 다른 카드 필드를 채우세요. 먼저 저장할 필요는 없습니다.
3. 해당 필드의 마법봉을 클릭하세요. Marinara는 입력한 텍스트를 시작 정보로 삼아 그 필드를 작성합니다. 길이는 입력한 텍스트와 카드에 내용이 얼마나 있는지에 따라 달라집니다. 필드가 글머리 기호나 항목 이름이 붙은 줄 같은 형식으로 되어 있거나 텍스트에서 형식을 요청하면, 마법봉은 그 형식을 지킵니다.
4. 결과를 수정한 다음 **Save**를 클릭하세요. 이전 텍스트로 되돌리려면 마법봉이 작성을 마쳤을 때 나타나는 메시지에서 **Undo**(되돌리기)를 클릭하세요.

다음 필드의 마법봉은 다른 내용을 작성합니다.

| 필드 | 마법봉이 작성하는 내용 |
| --- | --- |
| **Summary** | 카드의 이름, **Description**, **Personality**, **Backstory**, **Scenario**를 바탕으로 한 한두 문장입니다. 필드에 있던 텍스트를 대체합니다. |
| **Example dialogue** | 짧은 대화 예시 두세 개입니다. |
| **First message**와 **Alternate greeting** | 사용자의 답변 여지를 남겨 두는 1~3문단 길이의 첫 메시지 하나입니다. 비어 있는 **Alternate greeting**에서는 다른 인사말과는 다른 상황으로 시작합니다. |
| **Public face** | 카드의 나머지 내용에서 비공개 부분을 뺀 글입니다. |
| **Appearance**의 **Image tags** | 이미지 태그 한 줄입니다. [마법봉으로 이미지 태그 만들기](#image-tags-from-the-wand)를 참고하세요. |

마법봉은 **Connections**(연결)에서 **Agents**(에이전트) 작업을 맡은 모델을 사용하고, 없으면 **Main**(메인) 모델을 사용합니다. 그 모델이 실패하면 **If it fails**(실패할 경우)에서 설정한 모델이 대신합니다.

마법봉은 저장하지 않은 초안에서 선택한 필드만 바꿉니다. 생성에 실패하면 입력한 텍스트가 그대로 남습니다. 기다리는 동안 그 필드를 수정하거나 다른 카드로 바꾸면, 늦게 도착한 결과가 작업한 내용을 덮어쓰지 않습니다. 마법봉이 작성한 뒤 직접 고친 필드는 **Undo**를 눌러도 그대로 남습니다. 마법봉을 쓰는 데 Professor Mari는 필요하지 않습니다.

<a id="image-tags-from-the-wand"></a>

### 마법봉으로 이미지 태그 만들기

**Appearance**의 **Image tags** 탭에 있는 마법봉은 카드의 외모 설명, 주로 **Appearance** 자체를 바탕으로 태그를 작성합니다. **Use for image prompts**도 체크합니다.

- 상자에 이미 있는 태그 중 외모 설명에 나오지 않는 태그(예: LoRA 트리거 단어)는 작성한 그대로 줄 맨 앞에 유지됩니다.
- 그 뒤에 새 태그가 들어갑니다. `1girl`, `1boy`, `1other` 중 하나에 이어 체형, 머리카락, 눈, 피부, 얼굴, 무늬 같은 지속적인 특징이 나옵니다. 유지할 태그가 없으면 `1girl`, `1boy`, `1other` 중 하나로 시작합니다.
- 새 태그는 이미지 모델이 익숙하게 사용하는 Danbooru(많은 모델이 태그를 학습한 애니메이션 이미지 사이트) 스타일의 영어 소문자로 작성되며 쉼표로 구분됩니다.
- 새 태그에는 카드에 명시된 특징만 사용합니다. 옷차림, 표정, 자세, 장소는 장면마다 바뀌므로 제외합니다.

태그는 실제 Danbooru 태그 목록이 아니라 모델이 만들어 내므로, 이미지 모델이 모르는 표현으로 작성될 수 있습니다. 저장하기 전에 태그 줄을 확인하고 수정하세요.

<a id="add-an-avatar"></a>

## 아바타 추가하기

아바타는 채팅과 라이브러리에서 캐릭터를 나타내는 그림입니다.

### 그림 업로드하기

1. 편집기 헤더의 아바타 타일을 클릭하세요.
2. 이미지 파일을 고르세요. 새 그림이 바로 나타납니다.

**Basics** 섹션에서도 아바타를 업로드, 생성, 편집, 제거할 수 있습니다. 아바타를 자르려면 그곳의 그림을 클릭하고 정사각형이나 그 모서리를 드래그한 다음 **Done**(완료)을 클릭하세요.

### AI로 아바타 생성하기

시작하기 전에: 이미지 생성 연결을 추가하세요. AI 아바타 버튼은 이미지 생성 연결이 있을 때만 나타납니다. [AI 제공자에 연결하기](../connections/connecting-to-a-provider.md)를 참고하세요.

1. 아바타 타일 위에 마우스를 올리고 마법봉 버튼을 클릭하세요. **Generate character avatar**(캐릭터 아바타 생성) 창이 열립니다.
2. **Image generation connection**(이미지 생성 연결)을 고르세요.
3. **Avatar prompt**(아바타 프롬프트)를 확인하거나 고치세요. **Use for image prompts**가 체크되어 있고 **Appearance**의 **Image tags**가 채워져 있으면 그 태그로 시작합니다. 그렇지 않으면 **Appearance**, **Description**, **Personality** 중 먼저 텍스트가 있는 것을 씁니다.
4. 카드에 이미 아바타가 있으면 **Use current avatar as a reference**(현재 아바타를 참조로 사용)를 체크할 수 있습니다. [Character sheet](sprites.md#character-sheet)가 있으면 **Use the character sheet as a reference**(캐릭터 시트를 참조로 사용)를 체크하고 프롬프트를 비워 둘 수 있습니다.
5. **Generate**(생성)를 클릭하세요. 다시 시도하려면 **Regenerate**(재생성)를 클릭하세요.
6. 결과가 마음에 들면 **Use avatar**(아바타 사용)를 클릭하세요.

그림 크기는 이미지 생성 설정의 **Portraits**(초상화) 이미지 크기를 따르며, 기본값은 1024 x 1024입니다. **Review image and video prompts**(전송 전에 미디어 프롬프트 표시)가 켜져 있으면 요청할 때마다 먼저 프롬프트 검토 단계가 나타납니다.

<a id="voice-tab"></a>

## 음성

**Voice** 섹션에서는 Text to speech(음성 합성)가 이 캐릭터의 메시지를 소리 내어 읽을 때 어떤 목소리로 들릴지 정합니다.

- **Voice**. 이 캐릭터의 목소리입니다. 바꾸면 **Save**를 누르지 않아도 바로 저장됩니다. **Connections**의 **Voice** 작업 설정에 있는 이 캐릭터의 행과 같은 설정입니다. 비워 두면 기본 목소리를 씁니다. 이 카드가 다른 세계관(AU) 사본인 경우처럼 이름이 같은 다른 카드에 목소리가 있으면, 이 카드도 그 목소리를 쓰기 때문에 빈 입력란에 그 목소리 이름이 표시됩니다.
- **Preview**(미리 듣기). 그 목소리로 짧은 문장을 재생합니다. 문장에는 캐릭터 이름이 들어가고, **Phonetic name**(발음 표기 이름)을 설정했다면 그 이름이 들어갑니다.
- **Phonetic name**. 발음을 바로잡을 때만 쓰는 선택 항목입니다. 카드의 일부이므로 유지하려면 **Save**를 클릭하세요.

Text to speech가 꺼져 있거나 모든 캐릭터가 한 목소리를 함께 쓰면 **Voice** 입력란 대신 짧은 안내 문구가 표시됩니다. 한 목소리를 함께 쓰는 경우에는 안내 문구에 **Use a voice per character**(캐릭터별 음성 사용)가 함께 나옵니다. **Open Text to speech settings**(TTS 설정 열기)를 누르면 **Connections**에서 **Voice** 작업 설정이 열립니다. [Text to speech(TTS) 설정](../media/tts-setup.md)을 참고하세요.

<a id="advanced-tab"></a>

## 프롬프트와 스크립트

**Prompts & scripts** 섹션에는 프롬프트 제어 항목이 있습니다. 평범한 캐릭터라면 비워 두세요. 이 항목은 Conversation, Roleplay, Game 모드에서 적용됩니다. Conversation이나 Game 프리셋은 둘러싼 프롬프트를 바꾸지만, 캐릭터의 Post-history instructions나 Depth prompt를 끄지는 않습니다.

- **System prompt**(시스템 프롬프트). 캐릭터별 지시문입니다. 현재 프리셋의 캐릭터 블록, Conversation의 캐릭터 컨텍스트, Game의 캐릭터 카드를 통해 들어갑니다. 채팅의 주 시스템 프롬프트를 대체하지는 않습니다.
- **Post-history instructions**(대화 이후 지시사항). 채팅 기록 뒤, AI가 글을 쓰기 직전에 놓이는 텍스트입니다. "Stay in character" 같은 문구가 그 예입니다.
- **Depth prompt**(깊이 주입 프롬프트). 채팅 기록 안에 주입되는 텍스트입니다. **Depth**(깊이)는 몇 개 메시지 앞에 넣을지 정하며, 0은 가장 최근 메시지 바로 뒤입니다. 기본값은 4입니다. **Role**(역할)은 **System**(시스템), **User**(유저), **Assistant**(어시스턴트) 중 하나이며, 기본값은 System입니다.

**Regex scripts**(정규식 스크립트) 구역에는 이 캐릭터에만 적용되는 찾아 바꾸기 스크립트가 들어갑니다. [정규식 스크립트](../extending/regex-scripts.md)를 참고하세요.

<a id="use-an-alternative-field-in-selected-chats"></a>

## 선택한 채팅에서 대체 필드 사용하기

대체 필드를 쓰면 같은 캐릭터라도 고른 채팅에서는 설명, 외모, 배경 이야기 같은 내용을 다르게 쓰고, 나머지 채팅은 원본을 그대로 유지합니다. **Description**, **Personality**, **Backstory**, **Scenario**, **Public face**, **Appearance**, **Example dialogue** 아래에는 각각 **Add alternative field**(대체 필드 추가)가 있습니다.

1. 바꾸려는 필드 아래의 **Add alternative field**를 클릭하세요. Marinara가 그 필드의 텍스트를 새 대체 필드에 복사합니다.
2. 선택 사항: **Backstory alternative 1**(배경 이야기 대체 필드 1)처럼 대체 필드의 제목을 클릭하고 `Young` 같은 이름을 입력하세요. 이름은 최대 60자입니다. 이름을 비워 두면 번호가 붙은 제목이 유지됩니다.
3. 대체 필드를 수정하세요. 대체 필드에는 전용 마법봉이 있습니다. 이 마법봉은 대체 필드의 텍스트와 이름을 시작 정보로 쓰며 원본 필드는 바꾸지 않습니다. 텍스트도 이름도 없으면 원본이나 다른 대체 필드와는 다른 내용을 작성합니다.
4. **Active in 0 chats**(0개 채팅에서 활성)를 열고 이 대체 필드를 쓸 채팅을 체크하세요. 이 캐릭터가 포함된 채팅만 표시됩니다.
5. **Save**를 클릭하세요.

채팅 안에서도 고를 수 있습니다. **Chat settings**(채팅 설정)를 열고 **Card field alternatives**(카드 대체 필드)를 펼치세요. 이 섹션에는 채팅의 페르소나와 채팅에서 대체 필드를 가진 각 캐릭터가 필드마다 메뉴 하나와 함께 표시됩니다. **Original**(원본)을 고르거나 이름으로 대체 필드를 고르세요. 카드는 바로 저장되며, 선택은 다음 답변부터 적용됩니다. 채팅에 대체 필드가 있는 항목이 하나도 없으면 이 섹션은 표시되지 않습니다.

규칙은 다음과 같습니다.

- 한 채팅은 필드마다 대체 필드를 하나만 쓸 수 있습니다. 다른 대체 필드에서 그 채팅을 체크하거나 Chat settings에서 다른 대체 필드를 고르면 그쪽으로 옮겨 갑니다.
- 체크한 채팅이 없으면 대체 필드는 나중에 쓰도록 비활성 상태로 남습니다.
- 비어 있는 대체 필드는 해당 채팅에서 그 필드를 비웁니다.
- **Appearance** 대체 필드에는 자체 **Prose**와 **Image tags** 탭이 있고, 자체 **Negative tags**도 있습니다. 해당 채팅에서는 이 태그와 네거티브 태그가 카드의 태그와 네거티브 태그를 대신합니다. 태그가 비어 있거나 체크가 해제되어 있으면 이미지 프롬프트는 대체 필드의 서술문을 사용하며, 카드의 태그는 사용하지 않습니다. 새 대체 필드를 만들면 카드의 태그도 복사됩니다. 대체 필드의 **Image tags** 탭에는 자체 마법봉이 있으며, 대체 필드의 서술문과 태그를 읽습니다.
- 채팅별 시나리오와 이미지 외형 덮어쓰기 설정은 계속 우선 적용됩니다.
- **Summary**에는 대체 필드가 없습니다. 이전 버전에서 만든 대체 필드는 카드와 내보낸 파일에 남지만, 어디에도 쓰이지 않습니다.
- 캐릭터가 채팅에서 빠지면 그 할당은 일시 중지되며, 캐릭터를 다시 추가하면 재개됩니다.
- 카드 내보내기, 가져오기, 복제, 캐릭터와 페르소나 간 변환에서는 대체 텍스트를 유지하지만 채팅 체크는 지웁니다. 전체 프로필 백업은 체크도 유지합니다.

대체 필드를 삭제하려면 휴지통 버튼을 클릭하고 **Delete**(삭제)로 확인한 다음 **Save**를 클릭하세요. 그 대체 필드를 쓰던 채팅은 원본 필드로 돌아갑니다. 대체 필드를 삭제해도 원본 필드는 삭제되지 않습니다.

<a id="dress-a-character-with-the-wardrobe"></a>

## 옷장으로 캐릭터 입히기

**Wardrobe**는 **Appearance** 섹션의 **Appearance** 필드 아래에 있습니다. 외모에 덧붙이는 의상과 외모를 대체하는 변신을 보관하므로, 카드 전체를 복사하지 않고도 채팅에서 캐릭터의 모습을 바꿀 수 있습니다. **Chat settings → Wardrobe**(채팅 설정 → 옷장)에서 캐릭터가 착용할 항목을 고르세요. [옷장: 의상과 변신](wardrobe.md)을 참고하세요.

## 카드 세부 정보

**Card details** 섹션에는 카드를 추적하고 공유하는 데 필요한 정보가 있습니다. 어느 것도 채팅에서 AI에 전달되지 않습니다.

- **Character ID**(캐릭터 ID). 읽기 전용이며 카드를 저장한 뒤에 나타납니다. **Copy**(복사)를 클릭하면 복사됩니다.
- **Version**(버전). `1.0`처럼 직접 정하는 버전 번호입니다. 옆의 **Automatic versioning**(자동 버전 관리) 스위치를 켜면 이전 버전을 보관하고, 카드가 바뀔 때 이 번호를 올립니다. 일반 저장은 이 스위치가 켜져 있을 때만 버전 히스토리에 스냅샷을 추가합니다.
- **Split description into fields**(설명을 필드별로 분할). 라벨이 붙은 텍스트(성격, 외모, 배경 이야기, 시나리오, 규칙, 예시 대화)를 **Description**에서 꺼내 각자의 필드로 옮기는 버튼입니다. 먼저 짧은 요약이 표시되며, 적용하면 카드가 새 버전으로 저장됩니다. **Description**이 비어 있으면 이 버튼은 꺼져 있습니다.
- **Summary**(요약). 캐릭터를 한두 문장으로 정리한, 나를 위한 글입니다. 홈 화면, 카드 미리보기, 검색 결과에 표시됩니다. 전용 마법봉이 카드 내용을 바탕으로 작성해 줍니다. [마법봉으로 카드 필드 작성하기](#write-a-card-field-with-the-wand)를 참고하세요.
- **Creator notes**(제작자 노트). 사용 팁 등 카드에 관한 메모입니다. AI에 절대 전달되지 않습니다.
- **Version history**(버전 히스토리) 패널입니다. [버전 히스토리](#version-history)를 참고하세요.

<a id="version-history"></a>

## 버전 히스토리

**Automatic versioning**이 켜져 있으면 저장할 때마다 **Card details** 섹션의 **Version history**에 스냅샷이 추가될 수 있습니다. 그 전까지는 `Previous card states will appear here after the next edit.`이 표시됩니다. 저장된 스냅샷 수는 카운터로 확인할 수 있습니다. 더 새로운 카드로 캐릭터를 업데이트할 때는 스위치가 꺼져 있어도 항상 먼저 스냅샷을 저장합니다. [이미 있는 캐릭터 업데이트하기](import-export.md#update-a-character-you-already-have)를 참고하세요.

저장된 버전과 현재 카드를 비교하려면 다음과 같이 하세요.

1. **Card details** 섹션을 여세요.
2. **Version history**에서 저장된 버전을 클릭하세요. 비교 창이 열리고 카드 필드를 나란히 보여 주며, 달라진 필드마다 표시해 줍니다.

이전 버전으로 되돌리려면 다음과 같이 하세요.

1. 그 버전의 비교 창을 열거나, 목록에서 그 버전의 복원 아이콘을 클릭하세요.
2. **Restore this version**(이 버전 복원)을 클릭한 다음 확인하세요.

Marinara는 먼저 현재 카드를 버전 히스토리에 저장합니다(이미 그 버전과 같으면 저장하지 않습니다). 그래서 나중에 다시 되돌릴 수 있습니다.

패널의 다른 컨트롤은 다음과 같습니다.

- 연필 아이콘은 복원하지 않고 스냅샷의 카드 버전 번호를 바꿉니다.
- 휴지통 아이콘은 스냅샷을 지웁니다. 현재 카드는 바뀌지 않습니다.
- **Reset**(초기화)은 저장된 스냅샷을 모두 지우고 카드 버전을 1.0으로 되돌립니다. Marinara가 확인을 요청하며, 이 작업은 되돌릴 수 없습니다. 저장하지 않은 편집 내용이 있으면 **Reset**은 꺼져 있습니다.

## 에이전트가 제안한 카드 수정 검토하기

Roleplay 채팅에서는 선택 사항인 에이전트가 장면을 바탕으로 카드 필드의 작은 수정을 제안할 수 있습니다. 이때 **Review character card updates**(캐릭터 카드 업데이트 검토) 창이 열리므로 무엇을 남길지 직접 정합니다. 제안된 수정마다 다음 중 하나를 고르세요.

- **Approve**(승인)는 수정을 적용하고, 버전 번호를 올리고, 버전 히스토리 항목을 추가합니다.
- **Regenerate**는 에이전트에게 다시 시도하도록 요청합니다.
- **Reject**(거부)는 제안을 버립니다.

제안이 만들어진 뒤 텍스트가 바뀌었다면, 앱이 먼저 경고한 다음에야 강제로 적용할 수 있게 합니다. 이런 에이전트를 켜고 끄는 방법은 [에이전트: 채팅을 도와주는 AI](../agents/agents-overview.md)를 참고하세요.

## 작동하지 않는 경우

- **마법봉이 아무 반응이 없거나 실패합니다.** 작동하는 텍스트 연결이 있는지 확인하세요. 실패해도 초안은 절대 덮어쓰이지 않습니다.
- **AI 아바타 버튼이 없습니다.** 먼저 이미지 생성 연결을 추가하세요.
- **Professor Mari를 삭제할 수 없습니다.** Professor Mari는 Marinara가 시작할 때마다 초기화하는 기본 캐릭터입니다. [Professor Mari, 앱 안의 어시스턴트](../home/professor-mari.md)를 참고하세요.

## 관련 가이드

- [페르소나](personas.md)
- [옷장: 의상과 변신](wardrobe.md)
- [캐릭터 카드 가져오기와 내보내기](import-export.md)
- [캐릭터 라이브러리 정리하기](library-organization.md)
