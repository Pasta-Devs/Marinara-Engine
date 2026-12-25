# 지원하는 AI 제공자

이 페이지는 Marinara Engine이 연결할 수 있는 주요 서비스의 참고 자료입니다. 서비스마다 API 키를 받는 곳, 기본 주소, 특이점을 정리했습니다. 계정을 단계별로 추가하려면 먼저 [AI 제공자에 연결하기](connecting-to-a-provider.md)를 읽으세요.

서비스는 **Add account**(계정 추가) 창에서 그 서비스가 하는 일에 맞는 섹션 아래에서 고릅니다. 섹션은 **Chat**(채팅), **Images & video**(이미지 및 동영상), **Voice**(음성), **Decisions**(판단)입니다. 타일에는 아래에 적힌 이름이 표시됩니다. 주소는 Marinara가 요청을 보내는 웹 주소입니다. 계정 편집기에서는 **Address**(주소), 모델 편집기에서는 **Base URL**(기본 URL)이라고 부릅니다. 알려진 서비스라면 Marinara가 주소를 채워 줍니다. 프록시나 직접 실행하는 서버를 쓸 때만 바꾸세요.

모델은 자주 바뀌므로 이 페이지에는 목록을 싣지 않았습니다. 연결하면 선택 창에 모델 목록을 불러옵니다. 다시 불러오려면 선택 창에서 **Refresh model list**(모델 목록 새로고침)를 클릭하세요.

## 채팅 서비스

이 서비스들은 API 키를 사용합니다. 단, 구독형 서비스 3곳은 내 컴퓨터의 로그인을 사용합니다.

| 서비스 | 키를 받는 곳 |
| --- | --- |
| LinkAPI | `linkapi.ai` |
| OpenAI | `platform.openai.com/api-keys` |
| Anthropic | `console.anthropic.com/settings/keys` |
| Google Gemini | `aistudio.google.com/apikey` |
| Google Vertex AI | `cloud.google.com/vertex-ai/docs/authentication`(자격 증명 안내) |
| Mistral | `console.mistral.ai/api-keys` |
| Cohere | `dashboard.cohere.com/api-keys` |
| OpenRouter | `openrouter.ai/keys` |
| NanoGPT | `nano-gpt.com/api` |
| xAI / Grok | `console.x.ai` |
| Arli AI | `www.arliai.com/account` |
| Z.AI | `z.ai/manage-apikey/apikey-list` |
| DeepSeek | `platform.deepseek.com/api_keys` |
| AI Horde | `aihorde.net/register`(선택 사항, [AI Horde](#ai-horde) 참고) |
| BeaverNet | `net.beaverai.org/account` |
| OpenAI-compatible, Claude (Subscription), OpenAI (ChatGPT), Grok CLI (Subscription) | 키 페이지가 없습니다. 아래 참고 사항을 확인하세요. |

기본 주소는 다음과 같으며, Marinara가 대신 채워 줍니다.

- LinkAPI: `https://linkapi.ai/v1`(자체 키를 쓰는 OpenAI 호환 게이트웨이)
- OpenAI: `https://api.openai.com/v1`
- Anthropic: `https://api.anthropic.com/v1`
- Google Gemini: `https://generativelanguage.googleapis.com/v1beta`
- Google Vertex AI:
  `https://us-central1-aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/us-central1`
- Mistral: `https://api.mistral.ai/v1`
- Cohere: `https://api.cohere.ai/compatibility/v1`
- OpenRouter: `https://openrouter.ai/api/v1`
- NanoGPT: `https://nano-gpt.com/api/v1`
- xAI / Grok: `https://api.x.ai/v1`
- Arli AI: `https://api.arliai.com/v1`
- Z.AI: `https://api.z.ai/api/paas/v4`
- DeepSeek: `https://api.deepseek.com/v1`
- AI Horde: `https://oai.aihorde.net/v1`
- BeaverNet: `https://net.beaverai.org/v1`
- OpenAI-compatible과 구독형 서비스: 없음. 주소를 직접 입력하거나, 주소가 필요하지 않습니다.

모든 키 페이지 주소는 `https://`로 시작합니다.

구독형 서비스 3곳에서는 **API key**(API 키)와 주소 입력란이 표시되지 않습니다. 임베딩도 제공하지 않습니다. 설치와 로그인 절차는 [Claude, ChatGPT, Grok 구독 연결](subscription-clis.md)에서 설명하며, 이 가이드는 플랜 사용량도 다룹니다.

중계 서비스는 키 하나로 여러 회사의 모델을 쓸 수 있는 서비스입니다. OpenRouter와 NanoGPT가 중계 서비스입니다. 게이트웨이는 직접 실행하거나 빌려 쓰는 프록시에 같은 개념을 적용한 것입니다.

## 서비스별 참고 사항

### OpenAI

**OpenAI**는 GPT 모델을 운영합니다. DALL-E 이미지를 만들려면 **OpenAI**를 추가하고 같은 계정에서 **Image**(이미지) 모델을 고르세요. 같은 키로 이미지를 만드는 다른 서비스도 마찬가지입니다.

### Anthropic

**Anthropic**은 Claude 모델을 운영합니다. 프롬프트 캐싱을 쓰면 서비스가 프롬프트의 앞부분을 재사용하므로 긴 채팅의 비용을 낮출 수 있습니다. 모델 편집기의 **Enable prompt caching**(프롬프트 캐싱 활성화)으로 켜세요. **Anthropic**은 임베딩을 제공하지 않습니다([임베딩](#embeddings) 참고).

### Google Gemini와 Google Vertex AI

**Google Gemini**는 Google AI Studio를 통해 Gemini 모델을 제공합니다. Google 계열 선택지 중 더 간단한 쪽입니다. Marinara는 Google 계열 두 선택지 모두에서 Google의 조정 가능한 안전 필터를 끕니다. 단, **Custom Parameters**(사용자 지정 매개변수)에서 직접 설정한 카테고리는 예외입니다. 아동 안전 같은 Google의 핵심 보호 장치는 계속 적용됩니다.

**Google Vertex AI**는 Google Cloud 프로젝트를 통해 Gemini를 제공하며, 설정할 것이 더 많습니다. 주소를 수정해 `YOUR_PROJECT_ID`를 내 프로젝트 ID로 바꾸세요. 리전이 `us-central1`이 아니라면 리전도 바꾸세요. **API key** 입력란에는 다음 중 아무것이나 넣을 수 있으며, 어떤 것을 붙여넣었는지는 Marinara가 판별합니다.

1. 서비스 계정 JSON 키(Google Cloud가 발급하는, 서비스 계정을 지정한 파일).
2. OAuth 접근 토큰. 예를 들어 `gcloud auth print-access-token`으로 얻은 토큰입니다.
3. Vertex API 키.

Google 문서를 따른 Marinara 코드의 주석에 따르면, **Gemini 4 Argon**, **Gemini 4 Carbon**, **Gemini 4 Neon**은 `us-central1` 같은 단일 리전이 아닌 `global`, `us`, `eu` 위치에서만 실행됩니다. 이 중 하나를 사용하려면 주소를 `https://aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/global`로 설정하세요. 다른 위치를 쓰면 Google이 오류를 돌려주고 Marinara가 그 오류를 표시합니다.

### Cohere

**Cohere**는 OpenAI 호환 엔드포인트를 사용합니다. 예전 Cohere v2 주소를 붙여넣으면 Marinara가 호환 엔드포인트로 바꿔 줍니다.

### OpenRouter

**OpenRouter**는 중계 서비스이며, 모델 편집기에 옵션 두 개가 추가됩니다.

- **Preferred provider**(선호 제공자)는 요청을 지정한 백엔드 한 곳으로만 보냅니다. 이름은 OpenRouter 모델 페이지에 표시된 것과 같아야 합니다. 비워 두면 자동으로 배분합니다.
- **Enable prompt caching**은 다음 메시지에서 모델이 재사용할 수 있는 프롬프트 부분을 표시하여 긴 채팅의 비용을 낮춥니다. OpenRouter 계정에 모델을 추가할 때마다 기본으로 켜집니다. 표시하는 부분은 모델에 따라 다릅니다.

| 모델 | 캐시되는 내용 | 유지 시간 |
| --- | --- | --- |
| Claude | 시스템 프롬프트, **Cache depth**(캐시 깊이)까지의 채팅 기록, 최신 메시지 | 5분, **Extended token caching (1 hour)**(확장 토큰 캐싱, 1시간)를 켜면 1시간 |
| Qwen | 시스템 프롬프트와 **Cache depth**까지의 채팅 기록 | 5분 |
| Gemini | 시스템 프롬프트 | 5분 |
| GPT-5.6 이상 | 시스템 프롬프트, 10개 메시지마다 정해진 지점 중 **Cache depth** 이상 거슬러 올라간 지점까지의 채팅 기록, 최신 메시지 | 30분 |
| 이전 GPT, DeepSeek, Grok, Kimi 등 | 스위치와 관계없이 서비스가 자체적으로 캐시합니다. | 서비스가 정함 |

Marinara는 이전 메시지의 캐시가 남아 있도록 OpenRouter에 각 채팅을 같은 백엔드에 유지해 달라고 요청합니다. 스위치가 꺼져 있어도 작동합니다. **Preferred provider**를 설정하면 그 백엔드로 고정됩니다.
OpenAI가 직접 GPT-5.6 이상을 실행하면 채팅 기록이 캐시에 유지됩니다. Google Vertex가 실행하면 새 메시지는 캐시에서 시스템 프롬프트만 읽고, 프롬프트 전체를 캐시에서 읽는 것은 바뀌지 않은 채 다시 보낸 프롬프트뿐입니다. Azure와 Amazon Bedrock처럼 OpenRouter가 GPT를 보내는 다른 서비스는 테스트되지 않았습니다. OpenRouter가 OpenAI를 먼저 시도하게 하려면 모델의 **Preferred provider**를 `openai`로 설정하세요. OpenAI가 요청을 받을 수 없으면 OpenRouter가 다른 서비스로 보낼 수 있으며, 그 메시지는 캐시 없이 채팅 기록을 다시 읽습니다.


메시지 사이에 프롬프트 앞부분이 그대로 유지될 때 캐싱으로 가장 많이 절약할 수 있습니다. [프롬프트 캐싱](../prompts/conditional-prompts.md#prompt-caching)을 참고하세요.

> **참고:** 캐시에 쓰는 비용은 일반 입력보다 높습니다. 예를 들어 Claude의 5분 캐시는 1.25배, 1시간 캐시는 2배입니다. 캐시에서 읽는 비용은 훨씬 낮습니다. OpenRouter의 [프롬프트 캐싱 가이드](https://openrouter.ai/docs/guides/best-practices/prompt-caching)를 참고하세요.

### NanoGPT

**NanoGPT**는 내장 모델 목록이 없는 중계 서비스입니다. 연결하면 선택 창에 계정에서 쓸 수 있는 모델을 불러옵니다. 선택 창은 NanoGPT의 상세 카탈로그를 읽고, 구독에 포함된 모델을 표시합니다.

| 배지 | 의미 |
| --- | --- |
| 초록색 `1x` | 구독에 포함되며 일반 비율로 소비합니다. |
| `2x` 같은 더 큰 값 | 구독에 포함되지만, 입력 토큰 하나가 할당량에서 그 배수만큼의 토큰을 소비합니다. |
| **Paid**(유료) | 구독에 포함되지 않습니다. 사용료는 유료 잔액에서 청구됩니다. |
| 배지 없음 | NanoGPT에 해당 모델의 구독 정보가 없었습니다. |

#### 구독 사용량

NanoGPT 구독이 있다면 계정에서 현재 할당량을 확인할 수 있습니다.

1. 계정 행의 **⋯**을 클릭하고 **Edit account**(계정 편집)를 고른 다음 **Usage and balance**(사용량 및 잔액)를 여세요.
2. 외부 조회가 꺼져 있으면 **Turn on**(켜기)을 클릭하세요. 관리 키를 추가하려면 **Add a usage-only key**(사용량 전용 키 추가)를 클릭하고 키를 붙여넣은 다음 **Show usage**(사용량 표시)를 클릭하세요.
3. **Show the usage meter on the card**(카드에 사용량 미터 표시)를 켜고 저장하세요.

미터는 주간 및 일일 입력 토큰 할당량을, 남은 양과 각각 초기화되는 시점과 함께 표시합니다. 예를 들면 `42M remaining · resets in 4d`입니다. NanoGPT가 보고할 수 없는 할당량은 미사용이 아닌 알 수 없음으로 표시됩니다. 비활성 구독은 할당량이 가득 찬 것처럼 그리지 않고 비활성 상태임을 알립니다. 새로고침 버튼을 누르면 다시 읽어 옵니다.

사용량은 두 가지 인증 정보로 읽을 수 있습니다.

- **관리 키**(권장). `https://nano-gpt.com/settings#management-api-tokens`에서 사용량 조회 전용으로 만드세요. 할당량은 읽을 수 있지만 모델을 실행하거나 잔액을 쓸 수는 없습니다. Marinara는 이 키를 암호화해 저장하고 NanoGPT 관리 엔드포인트에만 보냅니다.
- **내 API 키**. 관리 키가 저장되어 있지 않을 때 사용합니다. 작동은 하지만, 이때는 잔액을 쓸 수 있는 키로 할당량을 읽게 됩니다.

같은 미터가 채팅 연결 선택기의 컨텍스트 막대 아래와 채팅의 **Connection**(연결) 설정에도 표시됩니다. 채팅의 모델이 미터를 켠 NanoGPT 모델일 때만 표시되며, **Shuffle**(셔플)에는 표시되지 않습니다.

### xAI / Grok

**xAI / Grok**은 Grok 모델을 운영합니다. Grok 4.6과 4.7은 500,000토큰 컨텍스트 창과 **Extra high**(매우 높음)까지의 추론을 제공합니다. **Web Search**(웹 검색)를 비롯한 채팅 도구를 지원하므로 검색 결과를 최종 답변에 활용할 수 있습니다.

### Arli AI

**Arli AI**는 내장 모델 목록이 없는 호스팅 채팅 서비스입니다. 연결하면 선택 창에 모델을 불러옵니다. Arli AI로 이미지를 만들려면 **Arli AI**를 추가하고 같은 계정에서 **Image** 모델을 고르세요.

### Z.AI

**Z.AI**는 자체 API로 GLM 모델(GLM 5.4, GLM 5.3, GLM 5.3 Flash와 이전 모델)을 제공합니다. GLM 5.2, 5.3, 5.4 모델은 **Maximum**(최대) 추론 단계를 지원합니다. 기본 주소는 사용량에 따라 과금되는 엔드포인트입니다. Z.AI의 Coding Plan은 다른 엔드포인트를 사용하므로 Coding Plan 키는 여기서 작동하지 않을 수 있습니다.

GLM 5.4는 GLM Coding Plan에서만 쓸 수 있습니다. 사용하려면 계정의 **Address**를 `https://api.z.ai/api/coding/paas/v4`로 설정하세요. GLM 5.4는 항상 사고 기능을 사용하므로 **Reasoning Effort**(추론 강도)에는 **Low**(낮음), **High**(높음), **Max**(최대)만 있고 **Off**(꺼짐)는 없습니다.

### DeepSeek

**DeepSeek**는 `deepseek-flash`와 `deepseek-v4-pro`를 제공합니다. DeepSeek는 기본적으로 사고 기능을 사용합니다. **Reasoning Effort**는 DeepSeek 자체 단계를 사용하며, **Off**를 고르면 해당 요청에서 사고 기능을 끕니다. DeepSeek는 중간 단계 요청을 High로 처리합니다. 사고 내용은 평소와 같은 생각 과정 표시로 답변에 나타납니다.

일부 파라미터는 적용되지 않으므로 패널에 표시되지 않습니다. **Verbosity**(상세도), **Top K**, 페널티 설정은 지원이 종료되어 무시됩니다. **Temperature**(온도)와 **Top P**는 한 쌍입니다. DeepSeek는 한 번에 둘 중 하나만 사용하기 때문입니다. 사고 기능이 꺼져 있으면 **Temperature**가, 켜져 있으면 **Top P**가 표시됩니다.

DeepSeek에 연결할 때는 **OpenAI**에 DeepSeek의 주소를 지정하지 말고 전용 타일을 사용하세요. OpenAI 서비스는 OpenAI 모델을 전제로 하므로, DeepSeek 모델에서는 생성 설정 항목을 숨기고 지정한 설정을 거의 보내지 않습니다.

### AI Horde

**AI Horde**는 자원봉사자들이 자기 컴퓨터에서 모델을 실행하는 무료 네트워크입니다. 이 타일은 AI Horde의 주소로 **OpenAI-compatible**(OpenAI 호환) 계정을 설정합니다.

**API key** 입력란에는 처음부터 익명 키 `0000000000`이 들어 있으며, 계정 없이도 작동합니다. 익명 요청은 대기열에서 가장 오래 기다립니다. `aihorde.net/register`에서 받은 무료 키를 쓰면 덜 기다리며, 내 컴퓨터를 네트워크에 공유하면 kudos(요청을 대기열 앞쪽으로 올려 주는 Horde 포인트)를 얻습니다.

모델 목록에는 지금 자원봉사자들이 실행하고 있는 모델이 표시되므로 목록이 자주 바뀝니다. 답변에 걸리는 시간은 대기열에 따라 몇 초에서 몇 분까지 달라집니다. 답변이 시간 초과되면 다른 모델을 써 보거나 서버의 시간 제한을 늘리세요([타임아웃](#timeouts) 참고).

### BeaverNet

**BeaverNet**은 무료 커뮤니티 네트워크입니다. 남는 그래픽 카드가 있는 사람들이 모델을 실행하고, 다른 사람들은 그 모델을 씁니다. 이 타일은 BeaverNet의 주소로 **OpenAI-compatible** 계정을 설정합니다. `net.beaverai.org/account`에서 무료 키를 만드세요.

### OpenAI-compatible

**OpenAI-compatible**은 Ollama, LM Studio, KoboldCpp처럼 OpenAI 요청 형식을 받는 서버나 프록시를 연결합니다. **Add account** 창에서는 **OpenAI-compatible address**(OpenAI 호환 주소)로 표시됩니다. 로컬 서버는 대부분 키를 비워 두어도 됩니다. 주소는 직접 입력하며, 서버의 `/v1` 주소나 `/chat/completions`로 끝나는 전체 채팅 주소를 쓸 수 있습니다. [로컬 모델 또는 자체 호스팅 모델 연결하기](local-self-hosted.md)를 참고하세요. Marinara가 직접 실행하는 소형 모델은 [내장 모델 설정](local-model.md)을 참고하세요.

## 이미지와 동영상

**Images & video** 아래의 타일은 저마다 주소가 다르고, 키가 필요한지도 타일마다 다릅니다. 타일은 Stability AI, Together AI, NovelAI, Venice.ai, Atlas Cloud, fal.ai, SpicyAPI, Pollinations, Stable Horde, Seedance 2.0과 로컬 서버인 ComfyUI, SD Web UI (AUTOMATIC1111 / Forge), SwarmUI, RunPod Serverless (ComfyUI), Draw Things, Block Entropy입니다. Draw Things, ComfyUI, SwarmUI, SD Web UI, RunPod에는 **Self-hosted**(자체 호스팅) 태그가 붙어 있습니다.

OpenAI, OpenRouter, xAI, NanoGPT, Arli AI, Z.AI, Google의 이미지 및 동영상 모델은 해당 서비스의 채팅 계정에서 가져옵니다. 채팅 계정을 추가한 다음 그 계정에서 **Image**나 **Video**(비디오) 모델을 고르세요.

[이미지 생성 제공자와 설정](../media/image-providers.md)과 [장면 동영상 생성](../media/scene-video.md)을 참고하세요.

## Decision

**Decisions** 아래의 타일은 **TypeSafe**(기본 주소 `https://api.typesafe.ai`), **Own decision server**(자체 판단 서버), **Built-in model (decisions)**(결정 사이드카, 실험적)입니다. **Add**(추가)의 **Decision**(판단) 유형에는 이 항목들과 자체 판단 모델을 제공하는 **NanoGPT**, **OpenRouter**, **Google Gemini**가 표시됩니다. [NanoGPT로 연결하기](decision-models.md#through-nanogpt)와 [OpenRouter 또는 Google Gemini로 연결하기](decision-models.md#through-openrouter-or-google-gemini)를 참고하세요. 다른 OpenAI 채팅 형식을 쓰는 채팅 서비스도 판정을 할 수 있지만, 로그 확률(가능한 답마다 매기는 점수)을 반환하는 모델에서만 가능합니다. Decision 모델은 채팅에 관한 예/아니요 질문에 답합니다. [Decision 모델](decision-models.md)을 참고하세요.

## Audio

**Voice** 아래의 오디오 서비스는 캐릭터 목소리와 내레이션을 읽어 줍니다. **Audio source**(오디오 소스)를 고르세요.

| 소스 | 설명 |
| --- | --- |
| ElevenLabs | 캐릭터 목소리와 내레이션을 제공합니다. |
| OpenAI-compatible | OpenAI, 또는 OpenAI의 음성 형식을 그대로 따르는 서버입니다. `/audio/speech`로 끝나는 전체 음성 URL을 주소로 쓸 수도 있습니다. |
| PocketTTS | 내 컴퓨터에서 직접 실행하는 무료 음성 서버입니다. |
| xAI Voice | xAI의 음성 서비스입니다. |

**Add**의 **Voice** 유형 칩에는 **ElevenLabs**, **PocketTTS**, **Own speech server**(자체 음성 서버), 내 컴퓨터에서 실행할 수 있을 때의 **Built-in model (TTS)**(내장 모델, TTS), 그리고 키로 음성도 이용할 수 있는 채팅 서비스인 OpenAI, xAI, NanoGPT가 표시됩니다. **Own speech server**는 Kokoro나 AllTalk처럼 직접 운영하는 OpenAI 호환 음성 서버로, **Server address**(서버 주소)와 선택 사항인 키를 씁니다. [직접 운영하는 음성 서버](../media/tts-setup.md#your-own-speech-server)를 참고하세요.

소스마다 기본 주소와 모델이 채워집니다. **Default voice**(기본 음성)는 캐릭터별 음성처럼 더 구체적인 설정이 없을 때 쓰는 음성입니다. **Request timeout (seconds)**(요청 제한 시간, 초)는 Marinara가 음성 대사 한 줄을 기다리는 시간입니다. 음성 서버가 느리다면 값을 올리세요.

Marinara가 기본으로 쓸 음성 계정을 고르려면 **Jobs**(작업) 페이지에서 **Voice**(음성)를 클릭하세요. 계정으로 메시지를 소리 내어 읽으려면 **Voice**에 쓸 모델로 그 계정의 모델을 고르세요. [Text to Speech(TTS) 설정](../media/tts-setup.md)과 [오디오 연결 사용하기](../media/tts-setup.md#use-a-voice-model-from-an-account)를 참고하세요.

<a id="music--sound-effects"></a>

## Music & Sound Effects

이 계정 유형은 음성과 별개로 연주곡과 효과음을 만듭니다. 계정을 추가하려면 **Add account**에서 **Music**(음악)을 클릭한 다음 **ElevenLabs**, **SunoAPI**, **Own music server**(자체 음악 서버) 중 하나를 클릭하세요. [Music & Sound Effects 계정 추가하기](connecting-to-a-provider.md#adding-a-music--sound-effects-account)를 참고하세요. 업그레이드(아래 참고)나 가져오기로도 계정이 생길 수 있습니다. 계정은 **Edit model**(모델 편집)에서 편집하며, 여기서 서비스를 고르고 **Music generation**(음악 생성), **Sound-effect generation**(효과음 생성) 또는 둘 다 켭니다. Game 설정에서는 **Music & Sound Effects account**(음악 및 효과음 연결)에서 계정을 고르며, 기본 선택은 **Use the default Music & Sound Effects account**(기본 음악 및 효과음 연결 사용)입니다.

서비스는 다음과 같습니다.

- **ElevenLabs**: 기본 주소는 `https://api.elevenlabs.io`입니다. ElevenLabs 키가 필요합니다. 음악과 효과음의 모델 입력란이 따로 있습니다.
- **SunoAPI**: 기본 주소는 `https://apibox.erweima.ai`입니다. [sunoapi.org](https://sunoapi.org/)의 키가 필요하며, 음악을 켜면 공개 HTTPS **SunoAPI music callback URL**(SunoAPI 음악 콜백 URL)도 필요합니다. Suno 구독 로그인이 아닌 SunoAPI 자체 서비스입니다.
- **Custom compatible server**(사용자 지정 호환 서버): **Add account**에서는 **Own music server**로 표시됩니다. 내 서버의 주소입니다. 명시적인 음악 또는 효과음 엔드포인트 경로와 지원하는 요청 형식이 필요합니다. [호환 오디오 규약](../media/tts-setup.md#game-music-and-sound-effects-on-a-compatible-audio-server)을 참고하세요.

참고 사항:

- Marinara가 완성된 트랙을 직접 확인하지만, SunoAPI에는 그래도 콜백 주소가 필요합니다. 주소는 직접 제공해야 합니다. Marinara가 만들어 주지 않습니다.
- 음악 스타일 프롬프트는 최대 1,000자, 효과음 프롬프트는 최대 500자입니다.
- 요청마다 제공자 요금이 발생할 수 있습니다. [음악 API](https://docs.sunoapi.org/suno-api/generate-music)와 [효과음 API](https://docs.sunoapi.org/suno-api/generate-sounds)를 참고하세요. SunoAPI 효과음은 아직 유료 계정으로 검증하지 않았습니다.

업그레이드하면 생성 기능이 켜진 각 Audio 계정에 별도의 Music & Sound Effects 계정이 추가됩니다. 예전에 따로 저장한 ElevenLabs Game 설정도 자체 계정을 만들 수 있으므로 계정이 여러 개 보일 수 있습니다. 음성 계정과 목소리 지정은 그대로이며, 저장된 Game 계정 ID도 바뀌지 않습니다. 생성은 해당하는 이전된 계정을 사용할 수 있고 그 계정에서 음악 또는 효과음 옵션이 켜져 있을 때만 작동합니다. 그렇지 않으면 적합한 다른 계정을 고르세요. 이전된 계정을 삭제해도 재시작할 때 다시 만들어지지 않습니다. 프로필에서 복원한 엔드포인트는 로컬에서 검토하고 저장하기 전까지 사용할 수 없습니다.

Game마다 오디오 생성을 켜거나, Roleplay의 명령 설정에서 **Sound effects**(효과음)를 켜서 `[sound: description]`을 사용하세요. Gacha Forge에는 별도의 오디오 생성 설정이 있습니다. 생성을 꺼도 기본 제공 Game 오디오는 계속 사용할 수 있습니다.

<a id="embeddings"></a>

## 임베딩

임베딩은 텍스트를 숫자 목록으로 바꿔 Marinara가 관련 텍스트를 찾을 수 있게 합니다. 로어북 시맨틱 검색과 Memory Recall(기억 회상)이 임베딩을 사용합니다. 대부분의 채팅 서비스는 모델의 **Edit model**(모델 편집) 창에서 **More**(더보기) → **Semantic search (embeddings)**(시맨틱 검색)를 열어 임베딩 모델과 선택 사항인 **Embedding endpoint URL**을 설정할 수 있습니다.

**Anthropic**, **Claude (Subscription)**, **OpenAI (ChatGPT)**, **Grok CLI (Subscription)**은 임베딩을 만들 수 없습니다. 이런 서비스에서는 **Embedding provider**(임베딩 연결) 드롭다운으로 다른 계정을 빌려 쓰세요. OpenAI 호환 계정, **Google Gemini**, **Built-in model**(내장 모델) 등을 쓸 수 있습니다.

자체 임베딩 설정이 없는 모든 계정에 임베딩 소스 하나를 쓰려면 **Jobs** 페이지에서 **Embeddings**(임베딩)를 클릭하세요. **Marinara's own search**(없음, 내장 로컬 모델)는 내장 임베딩 모델을 계속 사용합니다. 계정에 직접 설정한 임베딩 모델이나 **Embedding provider**가 여전히 우선합니다. 이 값을 바꾼 뒤에는 로어북과 기억을 다시 벡터화하세요. [로어북 시맨틱 검색](../lorebooks/semantic-search.md)을 참고하세요.

<a id="built-in-embedding-model"></a>

### 내장 임베딩 모델

Marinara는 계정 없이 내 컴퓨터에서 임베딩 모델을 실행할 수 있습니다. **Connections**(연결)를 열고 **Built-in**(내장) 탭으로 이동한 뒤 **Built-in model**을 여세요. **Built-in model (embeddings)**(내장 모델, 임베딩)까지 스크롤하고 **Model**(모델)에서 모델을 골라 다운로드하세요. **Use for Embeddings**(임베딩에 사용)를 누르면 해당 모델이 **Embeddings** 작업에 지정됩니다.

| 모델 | 다운로드 | 적합한 용도 |
| -------------------------------------- | -------- | -------------------------------- |
| Qwen3-Embedding-0.6B (**Recommended**(권장)) | 0.64 GB | 가장 좋은 텍스트 검색 결과, 긴 텍스트 |
| EmbeddingGemma-300M | 0.33 GB | 성능이 낮은 컴퓨터, 짧은 텍스트 |
| Nemotron-3.5-Embed-1B | 2.06 GB | 텍스트와 이미지 |

Nemotron-3.5-Embed-1B는 이미지도 읽습니다. 이 모델을 **Embeddings** 모델로 쓰면 [Knowledge Retrieval](../agents/knowledge-sources.md#search-files-by-page)은 PDF 페이지에 보이는 내용으로 페이지를 찾고, [의미로 에셋 찾기](../game/game-assets.md#match-assets-by-meaning)는 배경 이미지를 살펴보며, [배경 재사용](../media/illustrator-agent.md#check-pictures-with-a-decision-model)은 라이브러리 이미지를 살펴봅니다. 메모리가 더 많이 필요하며(작동 중 약 3.6 GB), 프로세서에서는 이미지 한 장을 읽는 데 약 10~15초가 걸리고 그래픽 카드에서는 더 빠릅니다. 다운로드할 때 판단 모델이 사용하는 더 새로운 llama.cpp 프로그램이 컴퓨터에 아직 없으면 함께 다운로드합니다. 폴란드어는 지원하지 않습니다.

모델을 바꿔도 안전합니다. Marinara는 두 모델의 벡터를 섞지 않고 새 모델로 다시 만듭니다.

<a id="timeouts"></a>

## 타임아웃

느린 모델은 채팅 답변과 에이전트 호출에 대한 서버의 타임아웃에 걸릴 수 있습니다. 관련 서버 설정은 [서버 설정 참고 문서](../CONFIGURATION.md)에 있습니다.

## 관련 가이드

- [AI 제공자에 연결하기](connecting-to-a-provider.md)
- [Claude, ChatGPT, Grok 구독 연결](subscription-clis.md)
- [로컬 모델 또는 자체 호스팅 모델 연결하기](local-self-hosted.md)
- [이미지 생성 제공자와 설정](../media/image-providers.md)
- [장면 동영상 생성](../media/scene-video.md)
- [Decision 모델](decision-models.md)
- [Text to Speech(TTS) 설정](../media/tts-setup.md)
