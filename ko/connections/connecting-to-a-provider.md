# AI 제공자에 연결하기

채팅을 하려면 Marinara Engine에 AI 모델이 있어야 합니다. AI 서비스의 계정을 추가하고, 그 API 키를 붙여넣고, 모델을 고르면 됩니다. API 키는 서비스가 발급하는 비밀 문자열로, Marinara가 그 서비스의 내 계정을 쓸 수 있게 해 줍니다. 비밀번호처럼 다루세요. 키 없이 내 컴퓨터에서 돌아가는 작은 모델인 [내장 모델](local-model.md)을 쓸 수도 있습니다.

## 계정 추가하기

시작하기 전에 쓰려는 서비스에서 API 키를 받으세요. **Add account**(계정 추가) 창에는 서비스마다 **Where do I find my key?**(키는 어디서 찾나요?) 링크가 있습니다. 많이 쓰는 서비스에서 이 링크가 여는 페이지는 다음과 같습니다.

- OpenRouter(무료 모델 있음): `openrouter.ai/keys`
- NanoGPT: `nano-gpt.com/api`
- OpenAI: `platform.openai.com/api-keys`
- Anthropic: `console.anthropic.com/settings/keys`
- Google Gemini: `aistudio.google.com/apikey`

대부분의 서비스는 키를 쓰기 전에 가입을 요구하며, 크레딧 충전까지 요구하는 곳도 있습니다. 다른 서비스는 [지원하는 AI 제공자](providers-reference.md)를 참고하세요. 키 없이 내 컴퓨터에서 모델을 쓰려면 [내장 모델 설정](local-model.md)을 참고하세요.

1. 상단 바에서 **Connections**(연결)를 클릭하세요. 오른쪽에 패널이 열립니다. 아직 계정이 없으면 패널에 **Where do your models come from?**(모델을 어디서 가져오나요?)라는 질문과 몇 가지 서비스가 표시됩니다. **Built-in model**(내장 모델)이 아닌 서비스를 클릭하세요. **Add account** 창이 키 단계에서 열립니다. 4단계로 가세요.
2. **Add**(추가)를 클릭하세요. **Add account** 창이 열리고 서비스 목록 하나가 표시됩니다.
3. 원하는 서비스를 클릭하세요. **Search providers**(제공자 검색)에 입력해 찾거나 **Text**(텍스트), **Image**(이미지), **Video**(동영상), **Voice**(음성), **Decision**(결정), **Music**(음악)을 클릭해 해당 유형을 만드는 서비스만 표시하세요. 각 타일에는 서비스가 제공하는 유형이 표시됩니다.
4. **API key**(API 키)를 클릭하고 키를 붙여넣으세요. 눈 모양 버튼을 클릭해 키를 빠짐없이 붙여넣었는지 확인하세요.
5. **Connect**(연결)를 클릭하세요. Marinara가 키를 테스트합니다. 키가 작동하면 **Connected**(연결됨)와 함께 찾은 모델 수가 표시됩니다.
6. **Found in … — use it for:** 아래의 각 행은 **Main**이나 **Images** 같은 작업입니다. Marinara가 찾은 모델을 쓸 작업을 체크하세요. 서비스가 모델 목록을 제공하지 않으면 행에 모델 ID를 입력하세요. **Done**(완료)을 클릭하세요. 작업을 지정하지 않고 계정을 유지하려면 **Skip**을 클릭하세요.
7. 창이 닫힙니다. 이제 계정이 맡은 작업을 알려 주는 메시지가 표시되고, **Skip**을 클릭했다면 모델 수가 표시됩니다. 모델을 더 추가하려면 계정의 **⋯**을 클릭하고 **Add model**(모델 추가)을 고르세요.

다음 위치에서 Add를 열면 6단계가 다르게 보입니다.

- **새 채팅:** 창에 그 서비스의 모델이 표시됩니다. **Recommended**(권장) 모델이 맨 위에 있습니다. 모델을 클릭해 추가하거나 **Search or enter model ID…**(검색 또는 모델 ID 입력…)에 이름을 입력하세요. 무엇을 고를지 모르겠다면 **Recommended** 모델을 고르세요. 나중에 바꿀 수 있습니다. **Make … my Main model**(내 메인 모델로 설정)은 체크된 상태로 두세요. Main은 채팅 답변을 작성하는 작업입니다. 이미 Main 모델이 있다면 대신 **Set … as Main**(메인으로 설정) 버튼이 표시됩니다. 그다음 **Start chatting**(채팅 시작)을 클릭하세요.
- **작업 선택기:** 창에 같은 목록이 표시됩니다. 모델을 추가하고 **Done**을 클릭하세요. 그때부터 해당 작업이 이 모델을 씁니다. **Decision**과 **Voice**에서는 먼저 **Test decision**(판단 테스트)이나 **Test voice**(음성 테스트)를 클릭하세요. **Done**은 테스트를 통과한 뒤에만 나타납니다.

패널에 내 계정이 표시됩니다. 5단계의 **Connected**가 이미 키가 작동한다는 뜻입니다. 새 모델이 Main 모델이라면 채팅을 시작해 메시지를 보내 보세요. 답변이 오면 모두 정상입니다. 이미 Main 모델이 있었고 6단계에서 **Main**에 체크하지 않았다면 새 채팅은 계속 그 모델을 씁니다. 새 계정을 쓰려면 계정에 모델을 추가한 다음(**⋯** → **Add model**), 그 모델을 채팅이나 작업에 지정하세요([작업별 모델 고르기](#choosing-the-model-for-each-job) 참고).

작동하지 않는 경우:

- **The key was not accepted. Check that you copied all of it.**(키가 거부되었습니다. 키를 빠짐없이 복사했는지 확인하세요.) 키를 다시 붙여넣고 **Try again**(다시 시도)을 클릭하세요. 키는 고른 서비스에서 발급한 것이어야 합니다.
- **The service is busy, or your credit is used up.**(서비스가 바쁘거나 크레딧을 모두 썼습니다.) 서비스 웹사이트에서 크레딧을 충전하거나, 잠시 기다린 다음 다시 시도하세요.
- **Marinara could not reach**라는 메시지가 나옵니다. Marinara가 서비스에 접속하지 못했다는 뜻입니다. 인터넷 연결을 확인한 다음 **Try again**을 클릭하세요.

### 선택 사항인 계정 필드

키 단계에는 다음 필드도 있으며, 대부분 **More options**(추가 옵션) 아래에 있습니다. 필요할 때만 입력하고, 그 외에는 비워 두세요.

- **Name (optional)**(이름, 선택 사항): 패널에 표시되는 이름입니다. 비워 두면 서비스 이름을 씁니다. 같은 서비스의 두 번째 계정에는 `OpenAI · …a1b2`처럼 키의 마지막 4자가 붙습니다.
- **Address**(주소): Marinara가 요청을 보내는 곳입니다. 비워 두면 Marinara가 서비스 자체 주소를 씁니다. 프록시, 게이트웨이, 직접 운영하는 서버를 쓸 때만 입력하세요. 내 컴퓨터에서 로그인하는 서비스에는 이 필드가 표시되지 않습니다. OpenAI 채팅 형식을 쓰는 서비스라면 `/chat/completions`로 끝나는 전체 주소를 입력해도 됩니다. Marinara는 모든 요청에 그 앞부분을 씁니다.
- **Requests per minute**(분당 요청 수): Marinara가 이 계정에 매분 보내는 요청 수를 제한합니다. 비워 두면 제한이 없습니다. 1~600 사이의 값을 쓸 수 있습니다.
- **Parallel jobs**(병렬 작업 수): 동시에 실행되는 요청 수입니다. 비워 두면 제한이 없습니다. 다만 내 컴퓨터나 홈 네트워크에 있는 Custom 계정(또는 자체 호스팅으로 표시된 계정)은 비워 두면 한 번에 2개씩 실행합니다. 1~16 사이의 값을 쓸 수 있습니다. **Edit account**(계정 편집)에서는 같은 설정이 **Parallel requests**(병렬 요청 수)라는 이름으로 표시됩니다. 요청이 실행할 자리를 기다릴 때는 답변이 백그라운드 작업보다 먼저 처리됩니다. [작업 순서에 따른 요청 처리](local-self-hosted.md#requests-go-in-task-order)를 참고하세요.

키 대신 내 컴퓨터의 로그인을 쓰는 서비스도 있습니다. 이런 서비스에는 **Sign in**(로그인) 태그가 붙고 키 입력란이 없습니다. [Claude, ChatGPT, Grok 구독 연결](subscription-clis.md)을 참고하세요. 내 컴퓨터의 서버라면 [로컬 모델 또는 자체 호스팅 모델 연결하기](local-self-hosted.md)를 참고하세요. 테스트가 실패하면 **Continue anyway**(그래도 계속)가 나타납니다. 이 버튼은 테스트를 통과하지 않은 채로 계정을 저장합니다.

<a id="adding-a-music--sound-effects-account"></a>

### Music & Sound Effects 계정 추가하기

**Music & Sound Effects**(음악 및 효과음) 계정은 Game Mode(게임 모드), Roleplay(롤플레이)의 **Sound Cues**(사운드 큐), Gacha Forge 같은 에이전트에 쓸 음악을 작곡하고 효과음을 만듭니다. 메시지를 소리 내어 읽어 주는 음성 계정과는 별개입니다.

1. **Add account**에서 **Music**을 클릭하세요. 목록에 **ElevenLabs**, **SunoAPI**, **Own music server**(자체 음악 서버)가 표시됩니다.
2. 사용할 서비스를 클릭하세요.
3. 그 서비스의 API 키를 붙여넣으세요. **Own music server**라면 먼저 **Server address**(서버 주소)를 입력하세요. 이 서버의 키는 선택 사항입니다.
4. **Connect**를 클릭하세요. Marinara는 키를 테스트하지 않고 계정을 저장합니다. 효과음은 켜집니다. 음악은 **ElevenLabs**와 **Own music server**에서 켜집니다. SunoAPI 음악은 다음 단계에서 콜백 URL을 추가할 때까지 꺼져 있습니다. **ElevenLabs**라면 창이 닫히고 계정을 바로 쓸 수 있습니다.
5. **SunoAPI**나 **Own music server**라면 계정의 모델 편집기가 열립니다. SunoAPI라면 **SunoAPI music callback URL**(SunoAPI 음악 콜백 URL)을 입력하고 **Music generation**(음악 생성)을 켜세요. 직접 운영하는 서버라면 **Generation API format**(생성 API 형식)을 고르고 엔드포인트 경로를 입력하세요. 그런 다음 저장하세요.

처음 추가한 Music & Sound Effects 계정이 기본 계정이 되며, Game 설정의 **Use the default Music & Sound Effects account**(기본 음악 및 효과음 연결 사용)는 이 계정을 씁니다. 키를 확인하려면 **Edit model**(모델 편집)로 계정의 모델을 열고 **Generate test music**(테스트 음악 생성)을 클릭하세요. 테스트 트랙마다 서비스 요금이 발생할 수 있습니다. 서비스별 세부 사항은 [Music & Sound Effects](providers-reference.md#music--sound-effects)를 참고하세요.

### 계정 없이 채팅 시작하기

모델이 없는 상태에서 채팅을 시작하면 Marinara가 먼저 **Add account** 창을 엽니다. **Connect** 후에 모델을 클릭한 다음 **Start chatting**을 클릭하세요.

## Connections 패널

계정은 **Connections** 패널에서 관리합니다. 상단에는 탭 3개가 있습니다.

| 탭 | 표시되는 항목 |
| --- | --- |
| **Accounts**(계정) | 내 계정과 각 계정 아래에 저장된 모델입니다. [연결 정리하기](organizing-connections.md)를 참고하세요. |
| **Jobs**(작업) | 작업마다 어떤 모델이 맡는지 표시합니다. [작업별 모델 고르기](#choosing-the-model-for-each-job)를 참고하세요. 주의가 필요한 작업이 있으면 탭에 표시됩니다. |
| **Built-in**(내장) | **On this device** 아래에는 Marinara가 이 기기에서 실행하는 모델이 표시되며, 컴퓨터에서 발견한 모델 서버도 표시됩니다. [내장 모델 설정](local-model.md)을 참고하세요. 휴대폰에서는 표시할 항목이 있을 때만 탭이 나타납니다. |

**Accounts** 탭 상단에는 다음 컨트롤이 있습니다.

- **Add**는 **Add account** 창을 열고, **Import / Export**(가져오기 / 내보내기)는 **Import / Export Connections**(연결 가져오기 / 내보내기) 창을 엽니다. [내보내기와 가져오기](organizing-connections.md#export-and-import)를 참고하세요.
- 입력하는 대로 목록을 걸러 주는 **Search N models**(모델 N개 검색) 검색 상자.
- 검색 상자 옆의 **Sort accounts**와 **More actions**(추가 작업, 점 3개). **More actions**에는 **Select models**, **Export all accounts**(모든 계정 내보내기), 접기, 묶기, 배지 설정이 있습니다.
- **New Folder**(새 폴더). [폴더](organizing-connections.md#folders)를 참고하세요.

**계정**은 서비스 하나에 대해 저장한 키, 로그인 또는 주소 하나입니다. 같은 서비스의 키를 2개 쓴다면 계정도 2개입니다. **모델**은 계정에서 저장해 둔 AI 모델 하나입니다. 저장한 모델마다 자기 설정이 따로 있습니다.

<a id="choosing-the-model-for-each-job"></a>

## 작업별 모델 고르기

작업은 모델이 나 대신 하는 일입니다. **Main**(메인)은 채팅의 답변을 쓰고, **Agents**(에이전트)는 보조 에이전트를 실행합니다. 다른 작업은 그림을 만들거나, 말을 하거나, 에이전트를 위해 예/아니요 질문에 답합니다.

모든 작업을 보려면 **Connections** 패널에서 **Jobs** 탭을 클릭하세요. Main을 따르는 작업은 Main 모델을 씁니다. 계정이 꺼진 모델처럼 문제가 있는 작업은 자체 모델과 수정 버튼이 함께 표시됩니다. **Jobs** 탭에는 다음 순서로 작업이 나열됩니다.

| 부분 | 표시되는 항목 |
| --- | --- |
| **Main** | Main 모델, 그리고 **If it fails** 모델이 있으면 그 모델. |
| **Own model**(자체 모델) | 자체 모델이 있는 작업과 해결할 문제가 있는 작업. |
| **Follow Main**, **Follow Agents**(에이전트 따르기) | Main 모델이나 에이전트 모델을 쓰는 작업. 작은 버튼으로 표시됩니다. |
| **Off**(꺼짐) | 아직 모델이 없는 작업. 작은 버튼으로 표시됩니다. **Pick**(선택)은 내 계정에 그 작업에 쓸 모델이 있다는 뜻입니다. **Add**는 모델이 없다는 뜻이고, **Set up**은 먼저 무언가를 설치해야 하는 작업이라는 뜻입니다. |

이 페이지에는 Main, Agents, 미디어 작업 외에도 **Image reading**(이미지 읽기)과 **Schedules**(스케줄)가 있습니다. **Schedules**는 캐릭터 스케줄을 작성하는 모델입니다([스케줄](../conversation/schedules.md) 참고). 모델이 없으면 채팅 모델을 따르고, 그다음 Main을 따릅니다. 모든 작업은 페이지에 한 번씩만 나옵니다. 목록으로 돌아가려면 **Accounts** 탭을 클릭하세요.

작업의 모델을 바꾸려면 그 행이나 버튼을 클릭하세요. 세 행을 빼면 그 작업의 **Model for**(용도별 모델) 창이 열립니다. **Decision**(판단)과 **Embeddings**(임베딩)는 각자의 컨트롤을 엽니다([Decision 모델](decision-models.md)과 [지원하는 AI 제공자](providers-reference.md#embeddings) 참고). **Dictation**(받아쓰기, 음성 인식)은 음성 입력 설정을 엽니다. **Main**, **Agents**, **Decision**, **Voice**, **Dictation**, **Image reading**(이미지 읽기)의 슬라이더 아이콘을 클릭하면 각각의 설정 창이 열립니다. **Image reading** 설정 창에는 Marinara가 모델에 보내는 지시가 있습니다([이미지 캡셔닝](../prompts/generation-parameters.md#what-the-reading-model-is-asked) 참고). **Voice** 모델을 고르면 음성 합성이 켜집니다.

**Model for** 창에서는 다음과 같이 하세요.

1. 목록을 보세요.
2. 모델을 클릭하세요. 목록에서 그 모델이 **Now**(현재) 아래에 표시되고, 이어서 **Starred**(별표) 모델이, 그다음에 저장한 모델이 계정별로 표시됩니다. 계정을 클릭하면 그 계정의 모델이 표시됩니다. **Search all models or paste a model ID**(모든 모델 검색 또는 모델 ID 붙여넣기)에 입력하면 모든 계정을 한 번에 검색합니다. 먼저 모델을 저장할 필요는 없습니다.

창 위쪽의 **If it fails**(실패하면)는 첫 번째 모델이 실패했을 때 대신 답할 두 번째 모델을 고릅니다. 아래쪽의 **More actions**에는 **Add account**가 있으며, 계정 추가 창을 엽니다.

### 기능에 모델이 필요할 때

특정 종류의 모델 없이는 작동하지 않는 기능에는 **Needs an image model**(이미지 모델 필요) 라벨이 표시됩니다(동영상, 오디오, 판단, 채팅 모델도 마찬가지입니다). 이 라벨은 **Agents** 패널의 에이전트 카드, **Chat Settings**(채팅 설정), 에이전트 편집기, 이미지 창과 동영상 창에 나타납니다. 옆의 **Set up**(설정)을 클릭한 다음 모델을 고르거나, 아래쪽의 **More actions**를 열고 **Add account**를 클릭하세요. 작업에 모델이 정해지면 라벨이 사라집니다.

## 계정 테스트하기

**Connect**가 이미 키를 테스트합니다. 나중에 다시 테스트하려면 패널에서 계정의 **⋯** 메뉴를 열고 **Test**(테스트)를 클릭하세요. 계정 편집기(**Edit account**)에는 **Test account**(계정 테스트)가 있어서, 저장하기 전에 입력한 그대로의 키와 주소를 확인합니다.

<a id="choosing-a-model-for-one-chat"></a>

## 한 채팅에 쓸 모델 고르기

새 채팅은 **Main** 모델을 씁니다. 한 채팅에만 다른 모델을 쓰려면 채팅 입력란의 모델 버튼(현재 모델 이름이 붙은 링크 아이콘)을 클릭하거나, **Chat Settings → Connection**(채팅 설정 → 연결)의 **Model**(모델) 필드를 쓰세요. 둘 다 **Model for this chat**(이 채팅의 모델)을 엽니다.

- **Now**에는 채팅이 쓰는 모델이 표시됩니다. 전체 이름 옆에는 **Main** 같은 작업이, 그 아래에는 계정이 표시됩니다. 계정이나 **Starred**를 열어 둔 동안에도 계속 보입니다. 휴대폰에서는 화면 높이가 낮거나 글자가 크거나 키보드가 열려 있으면 **Chat Settings**에서 연 선택 창이 **Now**를 숨겨 더 많은 모델을 보여 줍니다. 목록에는 현재 모델이 계속 강조되어 있습니다.
- **Starred**에는 별표한 모델이 표시되고, 이어서 **Recent**(최근)에는 이 기기에서 마지막으로 고른 모델이 표시됩니다. **Edit order**(순서 편집)로 **Starred**의 순서를 정합니다([별표한 모델](organizing-connections.md#starred-models) 참고).
- **Search models or paste an ID…**(모델 검색 또는 ID 붙여넣기…)는 모든 계정을 검색합니다. 계정을 열어 둔 상태에서는 그 계정만 검색합니다. 다른 계정도 검색하려면 **Search all accounts**(모든 계정 검색)를 클릭하세요.
- 계정을 클릭하면 그 계정의 모델이 표시됩니다. **Starred**가 먼저 나오고, 이어서 **Saved**(저장됨), 그다음 나머지 모델이 나옵니다. **Saved**에는 내가 저장해 둔 모델이 자체 설정과 함께 있습니다. 목록이 길면 처음에는 **Browse all N models**(모델 N개 모두 찾아보기) 뒤에 접혀 있습니다. 이 버튼을 클릭하면 모든 모델이 표시됩니다.
- 계정 목록은 **Group by account**(계정별로 그룹화) / **Group by folder**(폴더별로 그룹화) 설정을 따릅니다. 폴더별로 묶으면 각 계정이 해당 폴더 아래에 표시됩니다.
- 선택 창은 이 기기에서 마지막으로 열어 둔 **Starred**, 계정 또는 폴더에서 열립니다.
- 목록이 길면 **Claude**, **GPT**, **DeepSeek** 같은 버튼으로 한 번에 한 모델 계열만 볼 수 있습니다. **All**(전체)을 클릭하면 다시 모든 모델이 표시됩니다. 검색 상자에는 이 버튼이 적용되지 않습니다.
- 맨 아래 행에는 **Follow Main**(메인 따르기), **Shuffle**(셔플), **More actions**가 있습니다. **Follow Main**은 채팅에 따로 고른 모델을 지우며, 채팅이 Main을 따르는 동안에는 눌린 모습으로 표시됩니다. **Shuffle**은 후보 모델 중 하나를 무작위로 고릅니다. **More actions**에는 **Add account**와 Connections 패널의 **⋯** 메뉴에 있는 보기 설정이 있습니다. **Show cost badges**(비용 배지 표시), **Prices, plan badges and balances**(가격, 요금제 배지 및 잔액), 그리고 계정 목록이 보일 때는 **Group by account** / **Group by folder**가 표시됩니다. 여기서 바꾸면 패널도 함께 바뀝니다.

여기서 고른 모델은 그 채팅에만 적용됩니다. 고른 뒤에 나오는 메시지에는 **Make it my Main model**(내 메인 모델로 설정)과 **Undo**(되돌리기)가 있습니다. 이 메시지가 나오지 않게 하려면 **Connections → Jobs**(연결 → 작업)를 열고 **Main**의 설정 버튼을 클릭한 다음 **Show model switch notice**(모델 전환 안내 표시)를 끄세요. Game Mode에서는 이 필드의 라벨이 **Game Master model**(GM / 파티 모델)입니다.

## 자주 나는 오류

테스트나 메시지 전송이 실패하면 다음부터 확인하세요.

- 키가 틀렸거나 만료된 경우. 계정의 **⋯**을 클릭하고 **Replace key**(키 교체)를 고른 다음 키를 다시 붙여넣으세요. 키가 없는 계정에는 **Needs key**(키 필요)가 표시됩니다.
- 계정이 꺼져 있는 경우. **Off**가 표시됩니다. 그 계정의 **⋯** 메뉴에서 **Turn on**(켜기)을 클릭하세요.
- 다른 서비스의 키를 넣은 경우. 서비스마다 자기 키가 따로 필요합니다.
- **Address**가 차단된 경우. 비워 두면 서비스 자체 주소를 씁니다.

더 많은 해결 방법은 [Marinara Engine 문제 해결](../TROUBLESHOOTING.md)을 참고하세요.

## 관련 가이드

- [연결 정리하기](organizing-connections.md)
- [지원하는 AI 제공자](providers-reference.md)
- [Claude, ChatGPT, Grok 구독 연결](subscription-clis.md)
- [로컬 모델 또는 자체 호스팅 모델 연결하기](local-self-hosted.md)
