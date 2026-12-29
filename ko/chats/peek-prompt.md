# Peek prompt: AI가 받은 내용 확인하기

Peek prompt는 Marinara Engine이 답변을 받으려고 모델에 보낸 텍스트를 그대로 보여 주거나, 다음 답변에 쓸 프롬프트를 실시간으로 미리 보여 줍니다. 답변이 예상과 달라서 모델이 무엇을 보았는지 알고 싶을 때 쓰세요.

프롬프트는 Marinara가 모아서 보내는 지시 내용과 채팅 기록 전체입니다. 모델은 이를 읽고 답변을 씁니다.

## Peek prompt 열기

**Assembled prompt**(프롬프트 구성) 창을 여는 방법은 두 가지입니다.

메시지에서 열기:

1. 가장 최근 AI 메시지를 탭해 동작 막대를 표시하세요.
2. **Peek prompt**(프롬프트 미리보기)를 클릭하세요. 돋보기 아이콘입니다.

이 버튼은 마지막 AI 메시지에만 나타납니다. 그보다 앞선 메시지에는 표시되지 않습니다.

AI 답변이 아직 없어도 더하기 메뉴나 입력란에서 열 수 있습니다.

- 더하기 버튼을 클릭한 다음 **Peek prompt**를 선택하세요. [더하기 메뉴](sending-and-streaming.md#the-plus-menu)를 참고하세요.
- 메시지 입력란에 `/prompt`를 입력하고 보내세요.
- 또는 다음 텍스트를 그대로 입력하고 보내세요. `{{prompt}}`

Marinara는 메시지를 전송하지 않고 입력란을 비운 뒤 창을 엽니다. `{{prompt_preview}}`와 `{{preview_prompt}}`도 `{{prompt}}`와 같은 동작을 합니다.

## 창에 표시되는 내용

제목 옆의 배지는 지금 읽고 있는 프롬프트가 어떤 버전인지 알려 줍니다.

| 배지 | 의미 |
| --- | --- |
| **Exact text model request** | 모델에 실제로 보낸 요청 그대로입니다. |
| **Live preview** | 지금 이 자리에서 만든 미리보기입니다. |
| **Raw messages** | 가공하지 않은 메시지 목록입니다. |
| **Prompt preview** | 일반적인 미리보기입니다. |
| **Decision test preview**(결정 테스트 미리보기) | Decision 테스트의 답으로 만든 프롬프트입니다. 채팅 모델에는 보내지 않았습니다. |

그 아래 정보 패널에는 서비스와 모델, 예상 토큰 수, 답변이 끝난 뒤의 실제 프롬프트 토큰 수가 표시될 수 있습니다. 토큰은 모델이 단어 대신 세는 작은 텍스트 조각입니다. 패널에는 **Temperature**(온도), **Max output tokens**(최대 출력 토큰), **Thinking**, **Reasoning**(추론), **Verbosity**(상세도), **Service tier**(서비스 티어), **Assistant prefill**(어시스턴트 프리필)처럼 이번에 쓰인 값의 태그와, **Top P**, **Top K**, **Min P** 같은 샘플링 값도 표시됩니다. **Service tier**와 **Assistant prefill** 같은 태그와 샘플링 값은 고급 모델 설정입니다. 처음에는 신경 쓰지 않아도 됩니다. 첫 번째 모델이 실패해 대체 모델이 답변을 썼다면, 패널에 실패한 모델과 "key rejected"나 "rate limited" 같은 짧은 이유가 표시됩니다.

나머지 부분은 접었다 펼 수 있는 섹션으로 나뉜 프롬프트이며, 섹션마다 대략적인 토큰 추정치가 따로 붙습니다. 채팅 메시지는 **Chat history**(채팅 히스토리) 아래에 모여 있습니다. 저장된 요청을 그대로 보는 경우 서비스가 여러 채팅 턴을 블록 하나로 합쳤을 수 있으므로, 각 블록을 펼쳐 텍스트를 모두 확인하세요. 섹션 헤더를 클릭하면 열리고 닫힙니다.

일부 텍스트는 채팅의 특정 깊이에 추가됩니다. **Author's note**(작가노트), **@Depth**로 설정된 World Info 항목, 캐릭터의 **Depth prompt**(깊이 주입 프롬프트)가 해당됩니다. **Post-processing messages**(메시지 후처리)가 **Apply**(적용)(기본값)이면 모델은 이 텍스트를 가까운 사용자 메시지 안에서 받으므로 **You**(나) 메시지에 표시됩니다. Peek는 그 안에 **Author's note · sent inside your message**(작가노트 · 내 메시지 안에 포함하여 전송)나 **World info @depth 4 · sent inside your message**(월드 정보 @depth 4 · 내 메시지 안에 포함하여 전송), **Character depth prompt @depth 4 · sent inside this message** 같은 별도의 제목을 붙여 표시합니다. **Don't apply**(적용 안 함)이면 대신 별도의 **System**(시스템) 메시지로 전송됩니다. 캐릭터의 깊이 프롬프트는 카드에 설정한 역할로 추가됩니다. 역할이 어시스턴트이면 텍스트가 어시스턴트 메시지의 일부가 되거나 새 어시스턴트 메시지가 됩니다.

**Exact text model request**는 그 답변을 위해 보낸 요청 그대로입니다. 자동 요약이나 메시지 숨기기처럼 답변 뒤에 실행된 작업보다 먼저 저장되었으므로, 다음 답변에는 들어가지 않을 메시지가 포함되어 있을 수 있습니다. 지금 상태의 채팅으로 프롬프트를 보내지 않고 만들려면 **Show current context**(현재 컨텍스트 표시)를 클릭하세요. 돌아가려면 **Show sent request**(전송된 요청 표시)를 클릭하세요.

Individual 모드의 그룹 Roleplay 채팅에서 **Others' public faces**(다른 캐릭터의 Public face)가 켜져 있고 활성 캐릭터가 둘 이상이면, 실시간 미리보기는 다음 답변에서 Public face가 들어가는 위치에 모든 활성 캐릭터의 Public face를 보여 주고 그 사실을 알리는 안내도 표시합니다. 각 캐릭터의 턴에서는 그 캐릭터 자신의 Public face가 빠지므로, 그 캐릭터가 실제로 받은 내용을 정확히 보려면 가장 최근 답변에서 Peek prompt를 여세요. Advanced memory가 켜져 있으면 미리보기는 대신 첫 번째 활성 캐릭터의 턴을 그 캐릭터 자신의 Public face 없이 보여 줍니다. [그룹 채팅과 여럿이 나누는 대화](group-chats.md)를 참고하세요.

### 프롬프트 복사하기

닫기 버튼 옆의 복사 버튼을 클릭하세요. 닫힌 섹션까지 포함해 모든 섹션과 메시지를 보낸 순서대로 일반 텍스트로 복사합니다. 각 메시지는 `[system]`, `[user]`, `[assistant]`처럼 역할을 나타내는 줄로 시작합니다. 저장된 요청을 그대로 보는 경우에는 요청을 보낸 그대로 복사합니다. 복사해도 아무것도 보내지 않습니다.

### 프롬프트 안의 텍스트 찾기

위쪽의 **Find**(찾기) 필드를 쓰거나, 창 안에서 <kbd>Ctrl</kbd>+<kbd>F</kbd>를 누르세요(Mac에서는 <kbd>Cmd</kbd>+<kbd>F</kbd>). 찾기는 대소문자를 구분하지 않고, 닫힌 섹션과 채팅 기록을 포함한 프롬프트 전체를 검색합니다. 카운터에는 "2 of 5"처럼 현재 일치 항목이 표시됩니다. 위아래 버튼이나 <kbd>Enter</kbd>와 <kbd>Shift</kbd>+<kbd>Enter</kbd>로 일치 항목 사이를 이동하세요. 마지막 일치 항목에서는 첫 번째로, 첫 번째에서는 마지막으로 이동합니다. **Find**에 텍스트가 있는 동안에는 창에 메시지 전체 텍스트가 표시됩니다. 필드를 비우면 섹션 보기로 돌아갑니다.

## Reply checkup으로 답변 점검하기

Marinara가 답변이 좋지 않은 원인으로 보이는 것을 찾으면, 창의 프롬프트 위에 **Reply checkup**(응답 점검) 패널이 표시됩니다. 패널은 다음과 같은 내용을 알려 줄 수 있습니다.

- **Large character card**(큰 캐릭터 카드): 캐릭터 카드가 커서 프롬프트 예산을 많이 차지합니다.
- **Cut off**(잘림): 답변이 토큰 한도에 걸려 문장 중간에 멈췄습니다.
- **Empty reply**(빈 응답): 모델이 화면에 보이는 텍스트를 하나도 돌려주지 않았습니다.
- **N older messages not sent**(이전 메시지 N개 전송 안 됨): 프롬프트에 다 들어가지 않아 이전 메시지를 보내지 않았습니다.
- **N lorebook entries left out**(로어북 항목 N개 제외됨): 로어북 항목이 일치했지만 예산에 들어가지 못했습니다.
- **Reply limit cut**(응답 한도가 줄어듦): 프롬프트 공간을 확보하려고 답변 한도를 낮췄습니다.

도움이 되는 경우에는 **Max output tokens**(최대 출력 토큰)나 **Lorebook token budget**(로어북 토큰 예산)처럼 바꿔야 할 설정으로 바로 가는 링크가 표시됩니다.

## 예상과 다른 답변 진단하기

**Assembled prompt**를 열고 다음을 확인하세요.

- **빠진 정보.** 로어북 항목, 기억, 페르소나 정보가 어느 섹션에도 없다면 모델은 그 내용을 본 적이 없습니다.
- **파라미터 태그.** **Temperature**가 높으면 답변이 산만해질 수 있고, **Max output tokens**가 낮으면 답변이 짧게 잘릴 수 있습니다.
- **Chat history.** 있어야 할 메시지가 올바른 순서로 모두 있는지 확인하세요.
- **토큰 수.** 프롬프트가 크면 오래된 메시지가 모델의 한도 밖으로 밀려날 수 있습니다.

그런 다음 원인을 바로잡으세요. 캐릭터 카드를 고치거나, 로어북 항목을 손보거나, 생성 설정을 바꾸면 됩니다. [생성 파라미터](../prompts/generation-parameters.md)를 참고하세요.

방향을 잡아 준 답변의 지침을 보려면 메시지의 **Stored guidance**(저장된 지침)를 쓰세요. [지침 기반 생성과 Impersonate](guided-and-impersonate.md#read-stored-guidance)를 참고하세요.

<a id="testing-decision-statements"></a>
## Decision 문 테스트

[Decision 모델](../connections/decision-models.md)은 로어북 같은 기능을 위해 예/아니요 질문에 답합니다. Peek prompt 안의 **Decision diagnostics**(결정 진단)에서는 현재 채팅의 그런 질문을 살펴보고 테스트할 수 있습니다.

1. Peek prompt를 열고 **Decision diagnostics**를 찾으세요.
2. 패널을 열거나 **Preview inputs**(입력 미리보기)를 클릭하면 어떤 모델에도 묻지 않고 요청 본문을 준비합니다. **Prepared request bodies**(준비된 요청 본문)를 펼치면 최근 메시지, 해석된 문, 선택지, 요청 형식을 볼 수 있습니다.
3. **Test decisions**(결정 테스트)를 클릭하면 대상이 되는 질문을 Decision 모델에 묻습니다.

**Test decisions**는 실제 요청을 보내므로 호스팅 모델은 요금을 청구할 수 있습니다. 채팅 답변을 쓰거나, 에이전트를 실행하거나, 게임 상태를 바꾸거나, 답과 타이머를 채팅에 저장하지 않습니다. 뒤쪽 로어북 문은 앞선 문에 답이 나온 뒤에야 도달할 수 있습니다. 명시적인 테스트는 일반적인 답변 전 결정이 미뤄진 상태에서도 로컬 추론 모델을 기다릴 수 있습니다. 이 동작은 실제 답변에 쓰는 설정을 바꾸지 않습니다.

각 결과에는 점수가 있으면 점수, 예/아니요 문의 임계값, 그리고 답이 표시됩니다. "yes"나 "no"만 돌려주는 모델은 그렇게 표시되며, 그 답은 확률로 표시되지 않습니다. Choice 결과에는 선택된 옵션이 표시됩니다. 보류, 지연, 한도 초과, 사용 불가, 실패한 결정에는 각각 별도의 설명이 있습니다.

테스트 뒤에는 아래 프롬프트가 테스트의 답을 사용합니다. 처음 열었던 내용으로 돌아가려면 **Show original prompt**(원본 프롬프트 표시)를, 다시 전환하려면 **Show tested prompt**(테스트된 프롬프트 표시)를 클릭하세요. **Requests sent and results**(보낸 요청과 결과)는 실제 요청 본문과 결과를 보여 주며, 인증 헤더는 포함하지 않습니다.

작동하지 않는 경우: **Could not prepare the decision test. Check the chat connection and try again.** 이 메시지가 보이면 채팅에 작동하는 모델이 있는지 확인한 다음 다시 시도하세요.

이전 답변에서 Peek prompt를 열었더라도 테스트는 현재 채팅과 설정을 사용합니다. 원래 결정 요청을 다시 만들지 않습니다. 테스트 대상은 프롬프트 문과 로어북 결정이며, 에이전트 활성화나 답변 후 결정은 포함하지 않습니다.

Advanced memory(Marinara의 장기 기억 기능, [Advanced memory recall](../agents/advanced-memory.md) 참고)에서 **Use decision model**(판단 모델 사용)이 켜져 있으면 패널에 **Advanced memory activity**(고급 기억 활동)도 표시됩니다. 이 저장된 보고서는 최근 회상과 장면 종료 확인을 모델, 시간, 점수, 선택 결과, 대체 처리 상태와 함께 보여 줍니다. 현재 미리보기가 아니라 과거 호출을 설명하며, 프롬프트에 Decision 문이 없어도 나타날 수 있습니다. 호환되는 스와이프는 이전 회상 보고서를 다시 사용할 수 있습니다. 보고서마다 선택된 결과를 먼저 두어 최대 128개 결과를 보관하고, 나머지는 개수만 셉니다. 새 보고서는 다음 적격 Decision 모델 호출 뒤에 나타납니다. 보고서를 보는 것만으로는 모델 요청을 보내지 않습니다.

## 관련 가이드

- [생성 매개변수](../prompts/generation-parameters.md): 프롬프트와 함께 보내는 값.
- [로어북 토큰 예산과 재귀](../lorebooks/token-budgets.md): 항목이 제외된 이유.
- [Memory recall과 채팅 요약](../agents/memory.md): 프롬프트에 담을 수 있는 기억.
- [Marinara Engine 문제 해결](../TROUBLESHOOTING.md): 자주 발생하는 문제의 해결 방법.
