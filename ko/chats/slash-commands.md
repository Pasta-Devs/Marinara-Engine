# 슬래시 명령어 참조

슬래시 명령어는 메시지 입력란에 `/`로 시작해 입력하는 단축 명령으로, 원하는 동작을 빠르게 실행합니다. 화면을 곧바로 바꾸는 명령어도 있고, 모델에게 글을 쓰게 하는 명령어도 있습니다.

## 슬래시 명령어 사용법

1. 채팅 아래쪽 메시지 입력란에 명령어를 입력하세요.
2. **Send**(전송)를 클릭하세요. 사용 중인 채팅 모드에 **Send on Enter**(엔터 키로 전송)가 켜져 있으면 <kbd>Enter</kbd>를 눌러도 됩니다. [메시지 보내기와 스트리밍](sending-and-streaming.md#send-on-enter)을 참고하세요.

이름의 철자가 틀린 경우처럼 명령어를 실행할 수 없으면 Marinara가 이유를 알려 주고, 입력한 내용을 첨부 파일과 함께 입력란에 되돌려 놓습니다. 고친 다음 다시 보내세요.

`/`를 입력하는 순간 입력란 위에 일치하는 명령어 목록이 나타납니다. 각 줄에는 명령어 형식과 짧은 설명이 표시됩니다. 줄을 클릭해 입력란에 채우고, 필요한 텍스트를 덧붙인 다음 보내세요. 명령어 이름 뒤에 공백을 입력해도 줄이 남아 형식을 계속 볼 수 있습니다. 이때 처음 누르는 <kbd>Enter</kbd>는 메뉴만 닫습니다. 입력란의 안내 문구에도 명령어가 나옵니다. Roleplay(롤플레이)에서는 **Write your response, / for commands**(응답을 입력, / 입력 시 명령어), Conversation(대화)에서는 "Message @Alice, / for commands"입니다. 입력란 옆의 더하기 메뉴에는 자주 쓰는 명령어가 있고, 대부분의 줄은 명령어를 채워 주는 양식을 엽니다. [더하기 메뉴](sending-and-streaming.md#the-plus-menu)를 참고하세요. 두 모드에서는 `/hide`, `/unhide`, `/goto`, `/scene`, `/prompt`를 쓸 수 있습니다. Roleplay에서는 `/as`, `/dm`, `/html`과 `/impersonate` 명령어도 쓸 수 있습니다.

표에는 명령어마다 형식이 해당 줄에 적혀 있습니다. `[name]`이나 `[range]`처럼 대괄호로 묶인 이름은 실제 값으로 바꾸고, 대괄호는 입력하지 마세요. `(optional)`로 표시된 입력은 생략할 수 있습니다. `|`는 선택지를 구분합니다. 명령어 상당수에는 `/continue`의 `/cont`처럼 더 짧은 별칭이 있습니다. 앱의 모든 명령어를 보려면 다음을 입력하세요.

```text
/help
```

일부 명령어는 브라우저에서 실행되며 비용이 들지 않습니다. 다른 명령어는 모델에게 글을 쓰게 하므로 내 계정을 사용하며, 토큰(서비스가 세고 요금을 매기는 단위)을 쓸 수 있습니다.

슬래시 명령어는 Conversation과 Roleplay 메시지 입력란에서 동작합니다. Game에서는 범위나 프롬프트 없이 입력한 `/illustrate`(또는 `/ill`)만 동작하며, 이것도 Game 일러스트가 이미지 계정으로 설정되어 있을 때만 동작합니다. 그 밖에 슬래시로 시작하는 입력은 모두 일반 텍스트로 전송됩니다. Roleplay와 Conversation에서 `/photo`, `/illustrate`, `/selfie`, `/video` 명령어는 Illustrator 에이전트가 필요하며, 이 에이전트를 설치했을 때만 나타납니다.

여러 명령어가 메시지 번호를 사용합니다. Marinara는 채팅의 첫 메시지를 1번으로 셉니다. `/goto`, `/hide`, `/unhide`가 이 번호를 사용합니다. **Show message numbers**(메시지 번호 표시)로 번호를 표시할 수 있습니다. [메시지 조작](messages.md#message-display-toggles)을 참고하세요.

## 채팅 및 메시지 명령어

이 명령어들은 Conversation과 Roleplay에서 동작합니다.

| 명령어 | 동작 |
|---|---|
| `/help` | 모든 슬래시 명령어를 보여 줍니다. |
| `/send` | 답변을 요청하지 않고 페르소나로 메시지를 게시합니다. **Send**와 마찬가지로 매크로가 채워집니다. 형식은 `/send [message]`입니다. |
| `/continue` | 새 메시지 없이 마지막 AI 답변에 글을 더 붙입니다. 별칭은 `/cont`입니다. **Settings → General → Responses → Add a new line before /continue text**(설정 → 일반 → 응답 → /continue 텍스트 앞에 새 줄 추가)는 이어 쓴 글이 빈 줄 다음에서 시작할지, 끊긴 지점에서 바로 시작할지 정합니다. |
| `/goto` | 채팅을 지정한 번호의 메시지로 스크롤합니다. 별칭은 `/jump`, `/scroll`입니다. 형식은 `/goto [number]`입니다. |
| `/hide` | 이후 턴에서 모델이 메시지를 보지 못하게 숨깁니다. 형식은 `/hide [range] [name (optional)]`입니다. |
| `/unhide` | 숨긴 메시지를 모델에 다시 보냅니다. 형식은 `/unhide [range] [name (optional)]`입니다. |
| `/sys` | 시스템 메시지를 추가합니다. 채팅에 표시되어 모델을 이끌지만, 어떤 캐릭터도 이 메시지를 말하지 않습니다. 별칭은 `/system`입니다. 형식은 `/sys [message]`입니다. |
| `/prompt` | 메시지를 보내지 않고 이 채팅의 프롬프트 미리 보기를 엽니다. `{{prompt}}`를 입력해도 같은 동작을 합니다. [Peek prompt](peek-prompt.md)를 참고하세요. |
| `/macros` | `{{user}}`, `{{char}}` 같은 프롬프트 매크로를 보여 줍니다. 별칭은 `/macro`입니다. |
| `/photo` | **Generate a picture**를 열어 그림을 만들고 다음 메시지에 첨부합니다. 명령어 뒤에 입력한 내용이 그림 설명이 됩니다. Illustrator 에이전트가 필요합니다. [그림 생성하기](sending-and-streaming.md#generate-a-picture)를 참고하세요. 형식: `/photo [what it shows (optional)]`. |
| `/remind` | 타이머를 설정한 다음 채팅에 알림을 게시합니다. 별칭은 `/reminder`, `/timer`입니다. 형식은 `/remind [time] [message]`입니다. |

예시:

```text
/goto 27
/hide 3-8
/remind 30m check the oven
```

`/hide`와 `/unhide`에는 번호 하나, 범위, 또는 둘을 섞은 형태를 쓸 수 있습니다. `/hide 5`, `/hide 3-8`, `/hide 2-5,9,12`처럼 쓰세요. 숨긴 메시지는 채팅에 남지만 모델은 읽지 않습니다.

Roleplay에서는 범위 뒤에 캐릭터 이름을 붙이면 그 캐릭터에게만 메시지를 숨기거나 그 숨김을 되돌립니다. 다른 캐릭터가 볼 수 있는 메시지는 바뀌지 않습니다.

```text
/hide 3-8 Maukie
/hide 2-5,9 "Powers That Be"
/unhide 3-8 Maukie
```

이름 없이 쓰면 `/unhide`는 모두에게서 숨긴 메시지만 되돌립니다. 이름을 붙이면 그런 메시지는 건너뜁니다.

공백이 있는 이름은 따옴표로 감싸세요. `/hide Maukie 3-8`처럼 이름을 먼저 쓰는 예전 형식도 계속 동작합니다. 이름이 여러 캐릭터와 일치하면 전체 이름을 쓰세요. 숫자로 된 이름은 `/hide 1 "123"`처럼 따옴표로 감싸 메시지 번호와 구분하세요. 메시지가 누구에게서 숨겨져 있는지 보려면, Roleplay 그룹 채팅에서 그 메시지의 **Hide from AI**(AI에게서 숨기기) 아바타 선택기를 여세요.

`/remind`는 `h`(시간), `m`(분), `s`(초)로 적은 시간을 먼저 받고, 그다음 메시지를 받습니다. 알림은 브라우저 세션에만 저장되므로, 알림이 뜰 때까지 탭을 열어 두세요.

## 스토리 및 롤플레이 명령어

| 명령어 | 동작 |
|---|---|
| `/guided` | 다음 답변을 이끕니다. 별칭은 `/narrator`, `/narrate`, `/nar`입니다. 형식은 `/guided [direction]`입니다. |
| `/as` | 캐릭터로 메시지를 게시하거나, 그 캐릭터에게 답변을 요청합니다. 입력란에 첨부한 파일은 캐릭터의 메시지와 함께 전송됩니다. 별칭은 `/respond`입니다. 형식은 `/as [name] [message (optional)]`입니다. |
| `/dm` | Roleplay 전용입니다. 이야기 속 캐릭터에게 문자를 보냅니다. 연결된 Conversation으로 보내며, `private`을 쓰면 그 캐릭터와의 비공개 채팅으로 보냅니다. `group`을 쓰면 캐릭터를 고르지 않고 연결된 Conversation의 모두에게 갑니다. 캐릭터는 그곳에서 답변하고, Roleplay는 답변하지 않습니다. 별칭은 `/text`입니다. [이야기에서 캐릭터에게 문자 보내기](connected-chats.md#text-a-character-from-the-story)를 참고하세요. 형식은 `/dm [name] [message]`, `/dm private [name] [message]`, `/dm group [message]`(이름 없음)입니다. |
| `/emote` | 스프라이트 표정을 나열하거나 바꿉니다. 별칭은 `/emotion`, `/sprite`입니다. 형식은 `/emote [expression]`입니다. |
| `/roll` | 주사위를 굴리고 결과를 게시합니다. 별칭은 `/r`, `/dice`입니다. 형식은 `/roll [dice (optional)]`입니다. |
| `/random` | 모델에게 뜻밖의 사건을 넣도록 요청합니다. 별칭은 `/rand`, `/event`입니다. |
| `/scene` | 채팅에서 갈라져 나오는 Roleplay 장면을 시작합니다. Conversation과 Roleplay에서 작동합니다. 별칭은 `/rp`입니다. 형식은 `/scene [description (optional)]`입니다. |
| `/illustrate` | Roleplay 전용입니다. 갤러리 이미지를 생성합니다. Illustrator 에이전트가 필요합니다. 별칭은 `/ill`입니다. 형식은 `/illustrate [range=N-M] [characters="Name, Name"] [template=name] [prompt]`입니다. |
| `/html` | Roleplay 전용입니다. 최근 답변 끝에 `a spellbook page` 같은 이야기 속 아티팩트를 하나 만듭니다. 형식은 `/html [what you want]`입니다. |
| `/video` | Roleplay 전용입니다. 최근 답변이나 직접 설명한 내용으로 짧은 클립을 만들어 그 답변 아래에 둡니다. Illustrator의 **First frame**(첫 프레임) 설정을 따릅니다. Illustrator가 필요합니다. 형식은 `/video [description]`입니다. |
| `/impersonate` | 페르소나로 답변을 작성합니다. 게시하거나, Chat settings의 **Result goes to**(결과 위치)가 **Message draft**(메시지 초안)이면 메시지 입력란에 초안을 작성합니다. `/imp`도 가능합니다. 형식: `/impersonate [direction (optional)]`. |
| `/impersonate_draft` | 보내기 전에 수정할 수 있도록 페르소나의 답변을 입력창에 작성합니다. 아무것도 게시하지 않습니다. `/impd`, `/imp_draft`도 가능합니다. 형식: `/impersonate_draft [direction (optional)]`. |
| `/impersonate_post` | **Result goes to**와 관계없이 페르소나의 답변을 즉시 작성하고 게시합니다. `/impp`, `/imp_post`도 가능합니다. 형식: `/impersonate_post [direction (optional)]`. |
| `/impersonate_prompt` | 이 채팅에서 `/impersonate`가 쓰는 지시문을 설정합니다. 별칭은 `/imp_prompt`입니다. 형식은 `/impersonate_prompt [prompt or reset]`입니다. |

대부분 Roleplay에서 가장 잘 동작합니다. `/impersonate` 계열 명령은 Conversation에서 쓸 수 없습니다.

### 답변 이끌기

```text
/guided make him confess he is lying
/guided respond as "Powers That Be" describe the approaching storm
```

`respond as` 대신 `reply as`와 `respond for`도 쓸 수 있습니다. [지침 기반 생성과 Impersonate](guided-and-impersonate.md)를 참고하세요.

### 캐릭터로 게시하기

메시지를 생략하면 모델이 그 캐릭터의 다음 응답을 씁니다. 입력란에 첨부한 파일은 그 캐릭터가 보낸 것처럼 캐릭터의 메시지와 함께 게시됩니다. 파일만 있고 메시지가 없으면 파일만 따로 게시됩니다. 답장할 메시지를 골랐다면 캐릭터의 메시지가 그 메시지에 대한 답장이 됩니다.

```text
/as Dottore "The experiment begins."
/as Dottore
```

### 주사위 굴리기

`/roll 2d6`은 6면체 주사위 2개를 굴립니다. `/roll 1d20+5`처럼 보정값을 더할 수 있습니다. 뒤에 아무것도 적지 않으면 `/roll`은 `1d20`을 굴립니다. 주사위 일부만 남기려면 `kh`(높은 값 남기기)나 `kl`(낮은 값 남기기) 뒤에 개수를 붙이세요. `/roll 4d6kh3`은 가장 높은 3개를 더하고, `/roll 2d20kl1`은 2개 중 낮은 쪽을 남깁니다. `dl`과 `dh`는 대신 가장 낮거나 높은 주사위를 뺍니다. 예를 들면 `/roll 4d6dl1`입니다. 합계에 포함되지 않는 주사위도 흐리게 표시됩니다.

### 스프라이트 바꾸기

스프라이트는 표정을 보여 주는 캐릭터 그림입니다. 사용할 수 있는 표정을 보려면 `/emote`만 입력하고, 바꾸려면 표정 이름을 적으세요.

```text
/emote joy
/emote "Powers That Be" joy
```

이름만 적고 표정을 적지 않으면 그 캐릭터의 표정 목록을 보여 줍니다. 스프라이트를 업로드한 Roleplay 채팅이 필요합니다. [캐릭터 스프라이트](../characters/sprites.md)를 참고하세요.

<a id="illustrate-and-make-artifacts"></a>

### 일러스트와 아티팩트 만들기

`/illustrate range=12`는 12번 메시지를 그림으로 만듭니다. `/illustrate range=12-18`은 12번부터 18번까지의 메시지를 Illustrator에 보냅니다. `/goto`와 같은 메시지 번호를 오름차순으로 쓰며, 최대 200개까지입니다. 숨긴 메시지는 제외됩니다. 이미지는 범위에서 마지막으로 보이는 메시지에 첨부됩니다. Advanced memory를 켜 두면 이전 메시지도 계속 쓸 수 있습니다. `range=`가 없으면 명령어는 현재 장면을 대상으로 합니다. `template=`을 생략하면 직접 입력한 프롬프트를 적은 그대로 사용합니다.

`template=`은 Illustrator의 **Prompt mode**(프롬프트 모드) 선택기에 있는 다른 그림체로 그림 한 장을 그립니다. 채팅은 자체 **Prompt mode**를 그대로 유지합니다. 그림체 이름은 대소문자와 관계없이 선택기에 표시된 대로 입력하세요. 공백, `-`, `_`는 같은 문자로 취급됩니다. 공백이 있는 이름은 따옴표로 감싸세요. `template=default`는 **Illustration**입니다.

```text
/illustrate template=comic-page
/illustrate range=17 template="Comic Page" Aster holds the gate open and looks back
```

`template=`을 쓰면 직접 입력한 텍스트(최대 2,000자)가 프롬프트 작성 모델에게 무엇을 보여 줄지 알려 주고, 그림체는 여전히 모드에서 정해집니다. **Attach card appearance**(카드 외형 첨부)와 **Send avatar references**(아바타 참조 전송)는 Gallery(갤러리)의 **Illustrate**(이미지 생성) 버튼에서와 같은 방식으로 동작합니다. `range=`와 `template=`은 순서에 상관없이 텍스트 앞에 넣으세요. 어떤 그림체와도 일치하지 않는 이름을 입력하면 사용할 수 있는 그림체 목록이 표시됩니다. 두 그림체의 이름이 같으면 메시지에 괄호로 표시되는 ID를 입력하세요.

`characters=`에는 그림에 나올 인물의 이름을 쉼표로 구분해서 적습니다. 채팅에서 쓰는 이름이나 성 없이 이름만을 적고, 내 페르소나는 `me`로 지정하세요. 내 페르소나와 이름이 같은 캐릭터가 있으면 `me`를 사용할 수 없습니다. 그 캐릭터를 이름으로 지정하거나 선택에서 빼세요. 프롬프트 작성 모델에는 지정한 인물의 외형과 참조 그림만 전달되며, NovelAI에서는 캐릭터별 설명도 전달됩니다. `characters=`를 생략하면 장면에 따라 누가 나올지 정해집니다. `characters=`와 텍스트를 함께 지정하면, 텍스트를 그대로 쓰는 대신 최대 2,000자까지 프롬프트 작성 모델에 지시로 전달합니다. 이름은 최대 12개까지 적을 수 있습니다.

```text
/illustrate characters="Raven, Beast Boy"
/illustrate range=12-18 characters="Raven, me" The two of them on the rooftop
```

`/html a terminal readout`은 에이전트가 필요 없으며, **HTML artifacts**(HTML 아티팩트)가 켜져 있든 꺼져 있든 동작합니다. **Chat settings → Agents → Commands**(채팅 설정 → 에이전트 → 명령어)에서 **HTML artifacts**를 켜 두면 내레이터도 `[html: prompt="..."]`로 같은 것을 요청할 수 있습니다. [요청형 아티팩트](../roleplay/commands.md#artifacts-on-demand)를 참고하세요.

### 내 답변 쓰기

`/impersonate ask about the weather`는 페르소나의 말투로 답변을 씁니다. [Impersonate로 내 답변 쓰기](guided-and-impersonate.md#write-your-reply-with-impersonate)를 참고하세요.

## Conversation 모드 명령어

이 명령어들은 Conversation 채팅에서만 동작합니다.

| 명령어 | 동작 |
|---|---|
| `/games` | 설치된 게임 선택기를 엽니다. `/game`과 `/play`도 같은 동작을 합니다. |
| `/selfie` | Illustrator 에이전트로 캐릭터의 셀카를 보내거나 `me`로 내 페르소나의 셀카를 보냅니다. 사진에 무엇이 나올지도 적을 수 있습니다. [직접 셀카 요청하기](../conversation/selfies.md#ask-for-a-selfie-by-hand)를 참고하세요. 단체 셀카를 찍으려면 `with="Name, Name"`을 추가하세요. 형식은 `/selfie [name or me] [with="Name, Name"] [what it should show]`입니다. |
| `/video` | 채팅의 **Video messages**(동영상 메시지) 설정에 따라 캐릭터가 짧은 동영상 메시지를 보내게 합니다. [동영상 메시지](../conversation/selfies.md#video-messages)를 참고하세요. 형식은 `/video [name (optional)]`입니다. |
| `/lastcard` | 채팅에 있는 캐릭터들과 Last Card를 시작합니다. |
| `/chess` | 캐릭터 한 명과 일대일 체스 게임을 시작합니다. |
| `/poker` | 캐릭터들과 텍사스 홀덤을 시작합니다. |
| `/8ball` | 캐릭터 한 명과 일대일 에잇볼 당구를 시작합니다. `/pool`도 같은 동작을 합니다. |
| `/status` | 캐릭터의 접속 상태를 지정하거나 해제합니다. 형식은 `/status [online, idle, dnd, offline or clear] [name]`입니다. |

게임 명령어는 해당 게임의 설정 화면을 열며, 각 명령어는 그 게임 에이전트를 설치했을 때만 나타납니다. 한 채팅에서는 한 번에 한 게임만 할 수 있습니다. [테이블 게임](../conversation/table-games.md)을 참고하세요.

`/status`는 캐릭터의 접속 상태를 덮어씁니다. 상태는 `online`, `idle`, `dnd`(방해 금지), `offline` 중 하나입니다. `clear`는 덮어쓴 상태를 지웁니다. 캐릭터가 여럿인 채팅에서는 맨 뒤에 이름을 붙이세요.

```text
/status idle
/status online Alice
```

## 관련 가이드

- [Guided Generation과 Impersonate](guided-and-impersonate.md): `/guided`, `/impersonate`와 빠른 답변.
- [메시지 보내기와 스트리밍](sending-and-streaming.md#the-plus-menu): 자주 쓰는 명령어를 대신 실행하는 더하기 메뉴.
- [메시지 동작: 편집, 삭제, 스와이프, 재생성](messages.md): `/continue`, `/hide`, `/goto`의 사용 맥락.
- [프롬프트 매크로](../prompts/macros.md): 메시지에서 쓸 수 있는 이중 중괄호 매크로.
