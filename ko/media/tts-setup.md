# Text to speech(TTS) 설정

음성 합성(TTS)은 채팅 메시지와 게임 서술을 소리 내어 읽어 줍니다. 이 가이드에서는 TTS를 켜고, 음성 서비스와 목소리를 고르고, 자동 재생을 설정하고, 메시지별 조작을 쓰는 방법을 설명합니다.

## 빠른 시작

1. 상단 바에서 **Connections**, **Add**를 차례로 클릭하세요.
2. 유형 칩에서 **Voice**(음성)를 클릭하고 서비스를 고른 다음 **API key**(API 키)에 키를 붙여넣으세요. **Connect**(연결)를 클릭하세요.
3. **Found in … — use it for:** 아래의 **Voice**를 체크하고 **Done**(완료)을 클릭하세요. Voice 모델을 고르면 음성 합성이 켜집니다.
4. **Jobs**(작업) 탭에서 **Voice** 옆의 슬라이더 아이콘을 클릭하고 **Preview**(미리 듣기)를 클릭해 샘플을 들으세요. 채팅에서는 메시지 아래의 **More actions**(추가 작업)를 클릭한 다음 **Speak**(읽어 주기)를 클릭하세요.

## 음성 합성 켜기

**Voice** 작업에 모델을 고르면 음성 합성이 켜집니다. 켠다고 해서 Marinara가 저절로 무언가를 읽어 주지는 않습니다. 각 메시지의 **More actions** 메뉴에 **Speak**가 생기고 **Auto-play**(자동 재생) 옵션이 표시됩니다. 무엇을 언제 읽을지는 직접 고릅니다.

1. 상단 바에서 **Connections**를 클릭한 다음 **Jobs**(작업) 탭을 여세요. **Voice**를 찾으세요.
2. 행을 클릭하고 음성 모델이나 음성 서비스를 고르세요. 행에 선택한 항목이 표시됩니다.
3. 행의 슬라이더 아이콘을 클릭해 음성 설정을 여세요. 음성 계정이 없으면 행의 **Add**를 클릭하거나 빠른 시작 절차대로 추가하세요.
4. 음성 합성을 끄려면 행을 클릭하고 **Turn voice off**를 고르세요. 행에 **Off**(꺼짐)가 표시되며 소리 내어 읽지 않습니다.

음성 서비스는 오디오를 생성합니다. Marinara는 다음 서비스를 지원합니다.

- **OpenAI-compatible**: OpenAI의 TTS 형식을 그대로 따르는 서버입니다. 2027년 1월 6일까지는 OpenAI 자체도 쓸 수 있습니다.
- **OpenRouter**, **Mistral**, **NanoGPT**: 이미 채팅에 쓰고 있는 계정으로 메시지를 읽어 줄 수도 있습니다. 목소리는 서비스와 모델에 따라 다릅니다.
- **ElevenLabs**: ElevenLabs 음성 서비스입니다.
- **PocketTTS**: 내 컴퓨터에서 직접 실행하는 무료 음성 서버입니다.
- **xAI Voice**: xAI의 음성 서비스입니다.
- **Built-in model (TTS)**(내장 모델): 무료 음성 모델입니다. 감당할 수 있는 컴퓨터라면 Marinara가 직접 다운로드해 실행합니다.

Marinara는 목소리, 속도와 나머지 읽어 주기 설정을 계정별로 저장합니다. 계정이 필요 없는 **Local PocketTTS**(로컬 PocketTTS)와 **Built-in model (TTS)**의 설정도 각각 따로 저장합니다. 이전 서비스로 돌아가면 그 서비스에서 쓰던 설정이 되살아납니다. 아직 설정하지 않은 서비스는 기본값에서 시작합니다.

요청은 Marinara 자체 서버를 거칩니다. API 키는 서버에 암호화되어 저장됩니다. 키를 저장하고 나면 입력란에는 마지막 네 글자만 표시되고, 전체 키는 브라우저로 다시 돌아오지 않습니다.

<a id="use-an-audio-connection"></a> <a id="use-a-voice-model-from-an-account"></a>

### 계정의 Voice 모델 사용하기

이미 음성 모델이 있는 계정을 추가했다면([지원하는 AI 제공자](../connections/providers-reference.md#audio) 참고) 세부 정보를 다시 입력할 필요가 없습니다. 그 계정의 음성 모델이 **Voice** 선택기에 나타납니다.

1. **Jobs** 탭에서 **Voice**를 클릭하고 모델을 고르세요.
2. 행의 슬라이더 아이콘을 클릭하세요. 목소리와 나머지 설정을 고르세요.

Marinara는 계정의 주소, 키, 모델과 **Request timeout (seconds)**(요청 제한 시간, 초)를 쓰므로 음성 설정에 해당 필드가 표시되지 않습니다. 키는 계정에 남으며, 음성 설정에 복사하거나 브라우저로 보내지 않습니다. 새 키처럼 계정에 적용한 변경은 즉시 반영됩니다.

목소리, 속도와 나머지 읽어 주기 설정은 계정별로 저장됩니다. 같은 유형의 두 계정도 공유하지 않습니다.

고른 계정이 삭제되거나 사용할 수 없으면 행에 **The voice account is missing**이 표시되며 다른 음성 모델을 고를 때까지 읽어 주지 않습니다. Marinara가 자동으로 바꾸지는 않습니다.

<a id="set-the-address-key-and-model"></a>

## 주소, 키, 모델 설정하기

**Add account**(계정 추가) 창에서는 키나 주소만 묻습니다. 나중에 바꾸려면 **Connections**의 계정에서 **⋯**을 클릭한 뒤 **Edit account**(계정 편집)를 여세요.

1. **Address**(주소)를 확인하세요. 주소가 정해진 서비스에서는 **More options**(추가 옵션) 안에 있습니다. 서비스마다 아래 표의 기본값을 채웁니다. 프록시나 직접 운영하는 서버에만 값을 바꾸세요. **OpenAI-compatible**에서는 서버의 `/v1` 주소나 `/audio/speech`로 끝나는 전체 음성 URL을 주소로 쓸 수 있습니다.
2. **API key**를 확인하세요. 저장된 키는 마지막 네 글자가 표시됩니다. 바꾸려면 **Replace**(교체)를 클릭하고 새 키를 붙여넣으세요.
3. 모델을 고르거나 서비스가 지원하는 다른 모델 ID를 입력하세요.

| 음성 서비스 | 기본 주소 | 기본 모델 | 기본 목소리 |
| --- | --- | --- | --- |
| OpenAI-compatible | `https://api.openai.com/v1` | `tts-1` | `alloy` |
| ElevenLabs | `https://api.elevenlabs.io` | `eleven_multilingual_v2` | 없음, 직접 골라야 합니다 |
| PocketTTS | `http://localhost:8000` | `pocket-tts` | `alba` |
| xAI Voice | `https://api.x.ai/v1` | `grok-tts` | `eve` |

> **참고:** OpenAI는 2027년 1월 6일에 `tts-1`, `tts-1-hd`, `gpt-4o-mini-tts`의 제공을 종료하며, 이 형식으로 쓸 수 있는 다른 모델은 제공하지 않습니다. OpenAI를 직접 써서 메시지를 읽게 하고 있다면 그 전에 다른 음성 서비스를 고르세요. 직접 운영하는 서버는 영향을 받지 않으며 `tts-1`이라는 이름도 그대로 쓸 수 있습니다. [OpenAI의 제공 종료일](https://developers.openai.com/api/docs/deprecations)을 참고하세요.

**ElevenLabs**에서는 **Model** 목록이 내 계정에서 쓸 수 있는 음성 합성 모델을 불러옵니다. 일반 음성 합성 모델을 고르세요. 모델 ID에 `ttv`가 들어간 모델은 목소리 디자인용 모델이라 글을 읽지 못합니다. 이런 모델을 고르면 재생이 실패하고, 음성 합성 모델을 쓰라는 오류가 표시됩니다.

### PocketTTS

PocketTTS는 Marinara에 내장되어 있지 않습니다. [공식 PocketTTS 서버](https://github.com/kyutai-labs/pocket-tts)를 따로 설치하고 `uvx pocket-tts serve`로 시작하세요. Marinara가 대신 다운로드하거나 관리하지 않습니다. 공식 서버는 `http://localhost:8000`을 사용합니다. 호스트나 포트를 바꾸지 않았다면 **Address**를 그대로 두세요. Marinara는 공식 multipart `/tts` API를 감지합니다. [OpenAI 호환 PocketTTS 래퍼](https://github.com/teddybear082/pocket-tts-openai_streaming_server)용 사용자 지정 URL도 계속 작동합니다.

<a id="your-own-speech-server"></a>

### 직접 운영하는 음성 서버

Kokoro나 AllTalk처럼 OpenAI의 음성 형식을 받는 음성 서버를 직접 운영한다면 **Own speech server**(자체 음성 서버)를 쓰세요. Marinara가 서버를 설치하거나 시작해 주지는 않습니다.

1. 상단 바에서 **Connections**, **Add**를 차례로 클릭하세요.
2. 유형 칩에서 **Voice**를 클릭한 다음 **Own speech server**를 클릭하세요. 이 항목에는 **Self-hosted**(자체 호스팅) 태그가 붙어 있습니다.
3. **Server address**(서버 주소)에 주소를 입력하세요. `http://localhost:8880/v1`처럼 서버의 `/v1` 주소를 쓰거나 `/audio/speech`로 끝나는 전체 음성 URL을 쓸 수 있습니다.
4. 서버에 키가 필요하면 **API key (optional)**(API 키, 선택 사항)에 붙여넣으세요. **Connect**를 클릭하세요.
5. **Found in … — use it for:** 아래의 **Voice**를 체크하고 **Done**을 클릭하세요.

`/audio/speech`로 끝나는 주소는 입력한 그대로 음성 요청에 씁니다. 다른 주소에는 경로 끝에 `/audio/speech`가 붙습니다. `?api-version=2` 같은 쿼리 문자열은 모든 요청에 그대로 남습니다. 목소리 목록과 모델 목록도 같은 서버에서 가져옵니다.

작동하지 않는 경우: "TTS provider unreachable"이라는 오류는 Marinara가 서버에 접속하지 못했다는 뜻입니다. 서버가 실행 중인지, **Server address**의 호스트와 포트가 맞는지 확인하세요.

<a id="request-timeout"></a>

### 요청 타임아웃

Marinara는 읽어 줄 문장마다 최대 60초를 기다립니다. 컴퓨터, 특히 노트북에서 실행하는 음성 서버는 긴 문장에 시간이 더 걸릴 수 있습니다. **Voice settings**의 **More**(더보기)에서 **Request timeout (seconds)**(요청 제한 시간, 초)를 늘리세요. **Jobs** 탭에서 **Voice** 옆의 슬라이더 아이콘으로 이 설정을 엽니다. 범위는 10~3,600초입니다.

Audio 계정에는 별도의 **Request timeout (seconds)**가 있습니다. 모델의 **Edit model**(모델 편집) 창에서 **Default voice** 아래에 있으며 **Voice settings**에도 있습니다. **Voice** 작업에 지정한 계정을 포함해 Audio 계정으로 읽어 주는 채팅은 그 제한을 적용합니다. **Voice settings**의 제한은 **Preview** 등 해당 설정에서 생성하는 오디오에 적용됩니다. 너무 오래 걸리면 오류에 Marinara가 기다린 시간과 늘려야 할 설정이 표시됩니다.

## 목소리 고르기

캐릭터나 페르소나에 개별 목소리를 지정하기 전에는 모든 발언자가 **Shared voice**를 사용합니다. 두 옵션 모두 **Voice settings**의 **Who speaks** 구역에 있습니다.

<a id="one-voice-for-all"></a>

### 모두에게 한 목소리

**Shared voice**에서 목소리를 고르세요. 서비스의 실제 목소리 목록을 불러오려면 **Refresh voices from provider**(제공자에서 음성 새로고침) 버튼(원형 화살표 아이콘)을 클릭하세요. 연결하기 전에는 입력란이 비어 보이지 않도록 짧은 내장 목록이 표시됩니다. ElevenLabs에는 내장 목록이 없습니다. ElevenLabs, NanoGPT, OpenRouter, Mistral에서 오류가 나면 Marinara가 그 오류를 표시합니다.

Fish S3 Pro 같은 일부 OpenRouter 모델에는 목소리 목록이 없습니다. 그러면 Marinara는 목소리를 지정하지 않고 보내며, 모델은 자체 목소리로 읽습니다.

공식 PocketTTS 서버에는 목소리 목록 엔드포인트가 없으므로 Marinara가 내장 목소리를 보여 주고, 목록 옆에 다른 내장 이름이나 지원되는 음성 URL을 적을 입력란을 둡니다. 호환 래퍼 서버는 자체 목록을 돌려줄 수 있고 사용자 지정 ID나 경로도 받습니다.

**ElevenLabs**에서는 목소리를 반드시 골라야 합니다. Marinara는 개인, 워크스페이스, 저장된 목소리, 기본 목소리를 포함한 계정 라이브러리 전체를 불러옵니다. 선택 창에는 검색란과 불러온 목소리 개수가 있습니다. 선택 창은 "Select an ElevenLabs voice"(ElevenLabs 음성 선택) 상태에서 시작하며, 실제 목소리를 고르기 전까지는 재생이 막힙니다.

ElevenLabs 목소리를 하나도 불러오지 못하면 목소리를 고르는 모든 곳에 목록 대신 음성 ID 입력란이 표시됩니다. API 키가 없거나, 요청이 실패하거나, 계정에 목소리가 없을 때 그렇습니다. 음성 ID는 ElevenLabs가 목소리마다 붙이는 코드입니다. 음성 ID를 찾으려면 ElevenLabs 웹사이트에서 **My Voices**(내 음성)를 열고 목소리의 점 세 개를 클릭한 다음 **Copy voice ID**(음성 ID 복사)를 클릭하세요.

> **참고:** ElevenLabs의 기본 목소리(Default voices)는 2026년 12월 31일에 작동을 멈춥니다. 기본 목소리를 저장해 두었다면 그 전에 다른 목소리를 고르세요. Marinara는 저장된 목소리를 바꾸지 않습니다. 기본 목소리와 추천 대체 목소리 목록은 ElevenLabs의 [What are Default voices?](https://elevenlabs.io/docs/help-center/product/voices/my-voices/what-are-default-voices)에 있습니다.

### 캐릭터나 페르소나별로 지정

1. **Character and persona voices**에서 **Add voice**(음성 추가)를 클릭하세요.
2. 왼쪽 목록에서 캐릭터나 페르소나를 고르고 오른쪽에서 목소리를 고르세요.
3. 각 캐릭터나 페르소나에 대해 반복하세요.

캐릭터의 목소리는 **Character editor**(캐릭터 편집기)의 **Voice** 섹션에서도 정할 수 있습니다. 이 설정은 **Voice settings**와 같은 항목을 바꿉니다. 모든 캐릭터가 한 목소리를 쓰면 섹션에 **All characters share one voice right now.**가 표시됩니다. **Use a voice per character**(캐릭터별 음성 사용)를 클릭해 전환하고 목소리를 고르세요. **Open Text to speech settings**(TTS 설정 열기)를 클릭하면 **Voice settings**가 열립니다. **Character and persona voices**의 **Refresh**(새로고침)는 목소리 목록을 다시 불러옵니다. 캐릭터를 먼저 만드세요. 한 명도 없으면 버튼에 **Create character**(캐릭터 만들기)가 표시됩니다.

개인 목소리가 없는 캐릭터는 AU 사본의 원본처럼 이름이 일치하는 카드의 목소리를 씁니다. 그런 카드도 없으면 공용 목소리를 씁니다. [캐릭터 만들기와 편집](../characters/creating-and-editing-characters.md)을 참고하세요.

`Lilya: I was hoping you'd stop by!`처럼 채팅에 있는 캐릭터나 내 페르소나의 이름과 콜론으로 시작하는 줄은 그 캐릭터의 목소리로 읽으며, 이름과 콜론은 읽지 않습니다. 캐릭터의 **Convo display name**(대화(콘보) 표시 이름)도 같은 방식으로 작동합니다.

### 내레이터 목소리

서술은 어느 한 캐릭터가 말하는 것이 아닌 글입니다. 장면 묘사나 게임 마스터의 대사가 여기에 해당합니다.

1. **Narrator voice**(나레이터 음성)에서 **Use separate narrator voice**(별도 나레이터 음성 사용)를 켜세요.
2. **Narrator source**는 **Same as character voices**로 두거나, 서술에 쓸 다른 음성 모델을 고르세요.
3. 목소리를 고르세요.

이 목소리는 Roleplay(롤플레이)와 Conversation(대화) 메시지에서 어떤 줄의 화자가 Narrator, GM, Game Master, System일 때, **Roleplay speaker extractor**(롤플레이 화자 추출기)가 대사와 분리한 서술, 그리고 화자 이름이 없는 Game mode(게임 모드) 서술에 쓰입니다. ElevenLabs를 쓴다면 여기서 서술용 목소리를 고르세요. 비워 두면 전체 공용 목소리가 설정되어 있을 때만 서술이 그 목소리로 대체됩니다.

**Narrator source**에는 Audio 계정의 음성 모델과, **Voice** 선택기에 **This device**(이 기기)로 표시되는 음성 서비스가 나옵니다. **Local PocketTTS**(로컬 PocketTTS)와, 내장 음성 모델을 다운로드한 뒤에 나타나는 **Built-in model (TTS)**(내장 모델, TTS)가 그런 서비스입니다. 그러면 서술은 그 소스와 그 아래에서 고른 목소리로 읽히고, 캐릭터와 페르소나는 주 음성 모델을 그대로 씁니다. 예를 들어 서술은 내장 모델이 무료로 읽고 대사는 ElevenLabs가 읽게 할 수 있습니다. 목소리를 비워 두면 서술에는 그 소스의 기본 목소리가 쓰입니다. ElevenLabs에는 자체 기본 목소리가 없으므로, ElevenLabs라면 여기서 목소리를 고르거나 해당 모델에 **Default voice**를 설정하세요. 둘 다 없으면 서술은 캐릭터 목소리에 쓰는 모델로 돌아갑니다.

그 계정이 삭제되거나, 내장 모델을 제거한 뒤처럼 그 소스를 더 이상 고를 수 없게 되면 서술은 캐릭터 목소리에 쓰는 모델과 내레이터 목소리로 돌아갑니다. 다른 소스를 고를 때까지 **Voice settings**의 **Narrator source** 아래에 이 내용이 표시됩니다.

<a id="random-npc-voices"></a>

### 랜덤 NPC 목소리

이 기능은 Game mode가 추적하는 비중이 작은 게임 캐릭터에게 체크한 목소리 중 하나를 지정합니다. Conversation에서는 아무 효과가 없습니다. Roleplay에서는 **Roleplay speaker extractor**가 켜져 있을 때만, 지정된 목소리가 없는 화자에게 적용됩니다.

1. **Random NPC voices**(랜덤 NPC 음성)에서 **Choose voices for random NPCs**(랜덤 NPC에 사용할 음성 선택)를 켜세요. 남성이나 여성으로 확인된 목소리에는 Marinara가 체크해 둡니다.
2. **Voices for male NPCs**(남성 NPC 음성)와 **Voices for female NPCs**(여성 NPC 음성)에서 NPC(플레이어가 아닌 캐릭터)가 써도 되는 목소리에 모두 체크하세요. ElevenLabs 목소리를 불러오지 못하면 그곳에 음성 ID를 입력하고 **Add voice ID**(음성 ID 추가)를 클릭하세요.

각 목록에는 해당 성별로 확인된 목소리가 먼저 나옵니다. 성별을 알 수 없는 목소리는 그 뒤에 나오며, 처음에는 체크되어 있지 않습니다. 직접 복제하거나 디자인한 목소리가 여기에 속하는 경우가 많습니다. 이런 목소리는 두 목록 모두에서 체크해도 됩니다. 목록의 성별로 확인된 목소리가 하나도 없으면 그 목록에는 모든 목소리가 표시되고, 처음부터 전부 체크되어 있습니다.

개인 목소리가 없는 추적 대상 NPC는 해당 목록에서 일정하게 정해진 목소리를 받고, 세션 동안 그 목소리를 유지합니다. 목소리가 배정된 NPC는 그 목소리를 그대로 씁니다. 성별이 분명하지 않은 NPC의 목소리는 두 목록 모두에서 고릅니다.

NPC 한 명의 목소리를 직접 고르려면 Adventure journal에서 그 NPC의 행을 사용하세요. [NPC 목소리](../game/party-and-npcs.md#npc-voices)를 참고하세요.

## 오디오 형식과 속도

**Audio format**(오디오 포맷)은 **MP3**(기본값), **WAV**, **PCM (converted to WAV for playback)**(재생을 위해 WAV로 변환) 중 하나입니다. MP3를 만들지 못하는 로컬 서버라면 WAV나 PCM을 쓰세요. ElevenLabs는 항상 MP3를 쓰므로 이 컨트롤이 숨겨집니다. xAI Voice에서는 컨트롤이 보이지만 아무 효과가 없습니다. xAI는 항상 MP3를 돌려주기 때문입니다. 고른 형식을 OpenRouter나 Mistral 모델이 만들지 못하면 Marinara는 그 모델이 만들 수 있는 형식을 요청합니다.

**Speed** 슬라이더의 범위는 음성 서비스에 따라 다릅니다.

| 음성 서비스 | 범위 |
| --- | --- |
| OpenAI-compatible | 0.25배에서 4.0배 |
| PocketTTS | 호환 래퍼에서는 0.25에서 4.0. 공식 서버는 속도를 자체적으로 제어합니다. |
| ElevenLabs | 0.7배에서 1.2배. Eleven v3와 v4 모델에는 속도 설정이 없으므로 슬라이더가 꺼집니다. |
| xAI Voice | 0.7배에서 1.5배 |
| OpenRouter | 모델에 따라 다릅니다. 속도 설정이 없는 모델에서는 슬라이더가 아무 효과가 없습니다. |
| Mistral | Mistral에는 속도 설정이 없으므로 슬라이더가 아무 효과가 없습니다. |

저장된 속도가 범위를 벗어나면 허용되는 가장 가까운 값으로 맞춰집니다. ElevenLabs에는 컨트롤이 두 개 더 있습니다. **Language**(언어)는 언어를 강제로 지정하거나 **Auto detect** 상태로 둡니다. **Stability**(안정성)는 표현이 풍부한 쪽에서 일관된 쪽까지 조절합니다.

## 자동 재생

**Auto-play** 토글은 각각 한 종류의 새 메시지를 생성이 끝나는 대로 읽어 줍니다. **Voice** 작업에 모델이 필요합니다. 처음에는 모두 꺼져 있습니다.

- **Roleplay messages**(롤플레이 메시지): 새 Roleplay 답변을 읽습니다.
- **Conversation messages**(대화 메시지): 새 Conversation 답변을 읽습니다.
- **Game narration**(게임 나레이션): 새 Game mode 서술과 전투 줄을 읽습니다.
- **Progressive playback**(점진적 재생): 여러 줄짜리 답변 전체를 기다리지 않고 첫 줄부터 바로 재생합니다.
- **Only read dialogues**(대사만): 따옴표나 태그로 표시된 대사만 읽고 일반 서술은 건너뜁니다.

자동 재생은 가장 최근 답변이 완성될 때 그 답변에 한 번만 동작합니다. 채팅을 다시 열거나 스크롤해도 지난 메시지를 다시 읽지 않습니다.

Roleplay에서는 주 답변이 저장되는 즉시 음성 준비를 시작합니다. Prose Guardian처럼 켜 둔 에이전트가 답변을 다시 쓰면 Marinara는 최종 텍스트를 기다립니다.

### Roleplay 사운드 큐

자동 재생이나 **Speak**가 Roleplay 답변을 읽을 때, **Sound cues**(사운드 큐)의 각 소리는 캐릭터가 적은 위치, 곧 읽어 주는 두 줄 사이에서 재생됩니다. 중간에 소리가 있는 줄은 두 부분으로 나뉘어 읽히고, 그 사이에서 소리가 재생됩니다. 다음 줄은 소리가 끝나기를 기다리지 않습니다.

- 소리가 아직 만들어지는 중이면 읽기는 최대 20초까지 그 소리를 기다립니다. 소리를 만들지 못하면 소리 없이 계속 읽습니다.
- **Only read dialogues**가 켜져 있으면, 읽지 않는 서술 안의 소리는 다음에 읽는 줄 앞에서 재생됩니다.
- 이전 답변에는 소리의 위치가 저장되지 않았으므로 **Speak**는 그 답변을 소리 없이 읽습니다.

답변을 아무것도 읽지 않을 때는 각 소리가 준비되는 대로 바로 재생됩니다.

<a id="whispers-to-your-persona"></a>

### 내 페르소나에게 하는 귓속말

자동 재생이나 **Speak**가 Roleplay 답변을 읽을 때, 내 페르소나에게 하는 [귓속말](../roleplay/commands.md#whispers-and-secrets)은 캐릭터가 적은 위치에서 그 답변을 보낸 캐릭터의 목소리로 읽어 줍니다. 내 페르소나에게 하는 귓속말만 있는 답변도 읽어 줍니다.

- 목소리에 속삭이라는 지시를 보냅니다. 어떻게 들리는지는 음성 모델에 따라 다르며, 지시를 무시하는 모델도 있습니다.
- **Only read dialogues**가 켜져 있으면 따옴표가 없는 귓속말은 전체를 읽습니다.
- **Roleplay speaker extractor**는 귓속말을 받지 않습니다. 그래도 귓속말은 **Voice script & takes**(음성 대본 및 테이크)에 별도의 줄로 있으며, 거기에서 편집할 수 있습니다.
- 캐릭터에게 하는 귓속말은 **Reveal a secret**(비밀 드러내기)을 선택한 뒤에도 소리 내어 읽지 않습니다.

### 텍스트 필터와 감정 지시

이 필터는 Game 서술과 Roleplay 화자 추출을 포함해 수동 재생과 자동 재생에 모두 적용됩니다. 코드 블록, 이모지, 스티커는 기본적으로 건너뜁니다. 나머지 두 필터는 꺼진 상태로 시작합니다.

- **Skip text inside HTML and custom tags**(HTML 및 사용자 지정 태그 안의 텍스트 건너뛰기): 숨겨진 `<simulation>...</simulation>` 블록처럼 태그로 둘러싼 텍스트를 제거합니다. 목소리를 고르는 데 쓰는 화자 태그는 남습니다.
- **Skip fenced code blocks**(코드 블록 건너뛰기).
- **Skip text inside square brackets**(대괄호 안의 텍스트 건너뛰기).
- **Skip emojis and stickers**(이모지와 스티커 건너뛰기): 이모지, `:wave:` 같은 이모지 숏코드, 스티커를 뺍니다. 이모지나 스티커만 있는 메시지는 읽지 않습니다.

**Roleplay speaker extractor**를 켜면 **Enable emotion indicators**(감정 표시기 활성화)가 나타납니다. 이 옵션은 대사의 단어를 바꾸지 않고 목소리 지시를 더합니다. 감정 표시기를 켜면 **Skip text inside square brackets**가 켜져 있어도 대괄호 안의 텍스트가 음성 서비스로 갑니다. 여기에는 메모가 섞일 수 있습니다. 대괄호 안의 메모를 음성에서 빼려면 감정 표시기는 끄고 대괄호 건너뛰기는 켜 두세요. `[Low, steady voice, restrained urgency]` 같은 지시는 긴 대사를 나눌 때도 끊기지 않습니다. 앱이 아는 화자 표시와 장면 표시는 계속 제거됩니다. 각 지시를 어떻게 쓸지는 음성 모델이 정합니다. **Voice** 작업에 모델이 있고 **Game narration**, 감정 표시기가 모두 켜져 있으면 Game의 장면 대사, 파티 대사, 전투 대사에도 지시가 들어갈 수 있습니다.

## 메시지 하나 읽기

**Voice** 작업에 모델을 지정하면 각 캐릭터나 내레이터 메시지의 **More actions** 메뉴에 **Speak**가 스피커 아이콘으로 표시됩니다.

- **Speak**를 클릭하면 메시지를 읽습니다. 음성을 받아 오는 동안 버튼이 로딩 상태로 표시됩니다.
- **Roleplay speaker extractor**가 켜져 있으면 Roleplay 답변에서 **Speak**를 클릭할 때 먼저 추출기에 각 줄의 화자를 묻습니다. 자동 재생이 이미 물었다면 다시 묻지 않습니다. 요청이 한 번 더 들어가며, 기다리는 동안에는 버튼이 로딩 상태로 표시됩니다.
- 재생 중에 다시 클릭하면 멈춥니다. 툴팁에는 **Stop speaking**(말하기 중지)이라고 표시됩니다.
- 이미지만 있는 메시지나, **Skip emojis and stickers**가 켜져 있을 때 이모지와 스티커만 있는 메시지처럼 읽을 글이 없는 메시지에는 **No dialogue to speak**(말할 대사 없음)가 표시되고, 버튼은 비활성화된 채로 남습니다. **Roleplay speaker extractor**가 켜져 있으면 이모지나 스티커만 있는 Roleplay 답변에서 **Speak**가 활성화된 채로 남지만, 아무것도 읽지 않습니다.

Roleplay에서는 **More actions** 메뉴의 **Voice controls**(음성 컨트롤, 헤드폰 아이콘)에 버튼이 더 있습니다. 메시지를 읽는 동안에는 **Pause speaking**(말하기 일시 중지), **Resume speaking**(말하기 재개), **Restart speaking**(말하기 다시 시작)이 나타납니다. 0에서 100퍼센트(기본값 50) 범위의 **Line volume**(대사 음량) 슬라이더도 있습니다. 이 음량은 Game mode 믹서, Conversation 통화 음량과 별개입니다.

작동하지 않는다면 [문제 해결](#troubleshooting)을 참고하세요.

## 캐시된 클립

Marinara는 같은 줄을 두 번 생성하지 않도록 생성한 오디오를 브라우저에 저장합니다. **Voice settings**의 **Cached clips**(캐시된 클립) 구역에는 현재 개수와 전체 용량이 실시간으로 표시됩니다. **Export cached TTS clips**(캐시된 TTS 클립 내보내기) 버튼(다운로드 아이콘)을 클릭하면 캐시된 클립을 모두 별도의 오디오 파일로 저장합니다. 캐시는 가장 오래된 클립부터 알아서 정리합니다. Roleplay에서는 메시지의 **Voice controls**에 있는 **Clear cached voice**(캐시된 음성 삭제)로 그 메시지의 클립을 삭제할 수 있습니다. 캐시 전체를 비우는 버튼은 없습니다. 전체를 비우려면 브라우저 데이터를 삭제하세요.

## 채팅 모드별 TTS

- **Roleplay**는 **Roleplay messages** 토글과 **Speak** 조작을 사용합니다. [Roleplay mode: 시작하기](../roleplay/getting-started.md)를 참고하세요.
- **Conversation**은 **Conversation messages** 토글과 **Speak**를 사용합니다. **Voice controls**는 없습니다. 음성 통화는 [Conversation 음성 통화와 영상 통화](../conversation/calls.md)에서 다룹니다.
- **Game mode**는 **Game narration** 토글을 사용합니다. Game mode 믹서에는 **Master**(마스터), **Music**(음악), **Sound effects**(효과음), **Ambient**(앰비언트) 옆에 **TTS**(음성 합성) 채널이 있습니다. 이 채널은 게임 음성의 음량을 정하며 100퍼센트에서 시작합니다. [게임 컨트롤](../game/getting-started.md#the-games-controls)을 참고하세요.

### Phonetic name(통화 중 발음)

목소리가 캐릭터나 페르소나 이름을 잘못 발음하면 **Phonetic name**(발음 표기 이름)을 추가하고 어떻게 들려야 하는지 적으세요. **Character editor**에서는 **Voice** 섹션에 있습니다. **Persona editor**에서는 기본 정보 입력란과 함께 있습니다. 이 이름은 Conversation 음성 통화와 영상 통화, **Voice** 섹션의 **Preview**에서만 쓰입니다. **Speak**, 자동 재생, Game mode 서술은 이 이름을 무시합니다.

<a id="troubleshooting"></a>

## 문제 해결

- **아무것도 읽어 주지 않음**: **Jobs** 탭에서 **Voice**가 **Off** 아래에 있지 않은지 확인하세요. 알맞은 **Auto-play** 토글을 확인하거나 메시지에서 **Speak**를 쓰세요.
- **Voice 행에 The voice account is missing이 표시됨**: 음성 모델의 계정이 삭제되었거나 쓸 수 없습니다. 다른 음성 모델을 고르세요. [계정의 Voice 모델 사용하기](#use-a-voice-model-from-an-account)를 참고하세요.
- **목록에 목소리가 없음**: **Voice** 행에 모델과 올바른 키가 있는지 확인한 다음 **Refresh voices from provider**를 클릭하세요. 공식 PocketTTS 서버는 Marinara의 내장 목록을 씁니다. 호환 PocketTTS 래퍼의 경우 `<Address>/v1/voices`가 응답하는지 확인하세요. ElevenLabs에서는 대신 음성 ID를 입력할 수 있습니다. [모두에게 한 목소리](#one-voice-for-all)를 참고하세요.
- **ElevenLabs가 말하지 않을 때**: "Select an ElevenLabs voice" 플레이스홀더가 아니라 실제 목소리를 고르세요. **Model**이 ID에 `ttv`가 들어간 목소리 디자인 모델이 아니라 음성 합성 모델인지 확인하세요.
- **ElevenLabs 목소리를 더 이상 쓸 수 없거나 ID가 틀렸다는 오류가 표시될 때**: ElevenLabs에 그 목소리가 없습니다. 다른 목소리를 고르거나 입력한 ID를 확인하세요.
- **대사가 "No audio after 60 s"로 멈출 때**: 음성 서버에 시간이 더 필요합니다. 오류 메시지에 나온 곳에서 **Request timeout (seconds)**를 늘리세요. [요청 타임아웃](#request-timeout)을 참고하세요.
- **로컬 주소의 자체 호스팅 서버가 차단될 때**: `.env`에서 `TTS_LOCAL_URLS_ENABLED`를 켜세요. 이 설정을 켜면 Marinara가 ElevenLabs 방식 서버의 로컬 주소나 사설 주소에 접근할 수 있습니다. PocketTTS에도, **Own speech server** 같은 OpenAI-compatible 서버에도 필요 없습니다. [서버 설정 참고 문서](../CONFIGURATION.md)를 참고하세요.
- **빠르게 시험하기**: **Voice settings**에서 **Preview**를 클릭해 현재 설정으로 짧은 예시를 들어 보세요.

<a id="reference-music-sound-effects-and-gacha-forge"></a>
<a id="game-music-and-sound-effects-on-a-compatible-audio-server"></a>

## 음악과 효과음

음악과 효과음 생성에는 **Voice** 작업이 아닌 별도의 **Music & sound effects**(음악 및 효과음) 계정을 사용합니다. 자체 호환 오디오 서버를 포함한 설정 방법은 [음악과 효과음 생성하기](music.md#generate-music-and-sound-effects)를 참고하세요.

<a id="gacha-forge-dialogue-and-audio"></a>

### Gacha Forge 대화와 오디오

Gacha Forge는 **Voice** 작업에서 고른 계정과 캐릭터별 목소리 설정을 사용합니다.

- **Read character dialogue**(캐릭터 대사 읽기)를 켜면 목소리가 지정된 가져온 캐릭터의 대사를 읽습니다. 이 옵션은 새 월드의 **Lore**(배경 설정) 설정 단계에 있고, 기존 월드라면 Gacha Forge 자체의 월드 설정에 있습니다. Engine 캐릭터 ID가 없는 생성 유닛, NPC, 목소리가 없는 캐릭터는 월드 설정에서 이 옵션 옆에 있는 **Voice other characters**(다른 캐릭터도 읽기, 기본값: 꺼짐)까지 켜지 않으면 소리를 내지 않습니다. 켜면 [랜덤 NPC 목소리](#random-npc-voices)의 목소리를 씁니다. 내레이션과 생각은 읽지 않습니다. Gacha Forge는 이름이 같다는 이유만으로 유닛에 다른 캐릭터의 목소리를 지정하지 않습니다.
- **Voice** 작업이 **Off**가 아니면 선택한 Audio 계정을 쓸 수 있습니다.
- 기본 제공 Game 음악과 효과음에는 생성 계정이 필요 없습니다. 새 트랙을 작곡하려면 Gacha Forge에서 **Generate music and sound effects**(음악과 효과음 생성)를 켜고 **Audio connection**(오디오 연결)에서 Music & sound effects 계정을 고르세요. 이 항목은 생성을 켜면 나타납니다. 홈, 전투, 보스, 스토리 장면, 캐릭터 스토리 트랙은 처음 필요할 때 생성된 뒤 재사용됩니다. 이 요청은 내 서비스 계정을 사용합니다. [음악과 효과음 생성하기](music.md#generate-music-and-sound-effects)를 참고하세요.
- 오른쪽 위 음소거 버튼은 음악, 대사, 효과음을 함께 끕니다. Gacha Forge의 화면 설정에는 이 세 가지의 개별 음량 조절(0 포함)과 자동 재생 대기 시간(기본값 **3초**, 텍스트 표시와 음성 대사가 끝난 뒤 시작)이 있습니다. 선택지는 여전히 플레이어를 기다립니다. 장면을 떠나면 음성 대사가 취소됩니다. 월드를 떠나면 그 월드의 오디오가 멈춥니다.

## 관련 가이드

- [Conversation 음성 통화와 영상 통화](../conversation/calls.md)
- 2D와 3D 아바타를 위한 [음성 합성과 립싱크](../agents/avatars.md#lip-sync-with-text-to-speech)
- [Roleplay mode: 시작하기](../roleplay/getting-started.md)
- [Game mode: 시작하기](../game/getting-started.md)
- [지원하는 AI 제공자](../connections/providers-reference.md)
- [캐릭터 만들기와 편집](../characters/creating-and-editing-characters.md)
- [서버 설정 참고 문서](../CONFIGURATION.md)
