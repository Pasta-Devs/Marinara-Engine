# 메시지 보내기와 스트리밍

메시지를 입력해 보내면 답변이 나타납니다. 파일을 첨부하고, 답변을 멈추거나 다시 시도하고, 오류가 나타나면 내용을 읽어 보세요.

## 메시지 보내기

시작하기 전에: 채팅에 모델이 지정되어 있어야 합니다. [AI 제공자에 연결하기](../connections/connecting-to-a-provider.md)를 참고하세요.

1. 채팅 아래쪽의 입력 막대에 글을 입력하세요.
2. **Send**(전송)를 클릭하거나, 해당 채팅 모드에서 **Send on Enter**(엔터 키로 전송)가 켜져 있다면 <kbd>Enter</kbd>를 누르세요.

보낸 메시지가 나타나고, 이어서 답변이 스트리밍됩니다. 한 채팅에서 동시에 생성할 수 있는 답변은 하나뿐입니다. 답변이 스트리밍되는 동안 **Send**는 정지 버튼으로 바뀝니다.

작동하지 않는 경우: 채팅에 모델이 설정되어 있지 않으면 답변이 바로 실패하고, 설정된 연결이 없다는 메시지가 나타납니다. [채팅 설정](chat-settings.md)에서 모델을 고르세요.

### Send on Enter

**Settings → General → Input & Editing**(설정 → 일반 → 입력 및 편집)에 있습니다. 채팅 모드마다 토글이 하나씩 있습니다. 토글은 설정한 기기에 저장되므로 휴대폰과 컴퓨터에서 서로 다르게 설정할 수 있습니다.

| 채팅 모드 | 기본값 | 꺼져 있을 때 |
| --- | --- | --- |
| Roleplay | 꺼짐 | <kbd>Ctrl</kbd>+<kbd>Enter</kbd>(Mac에서는 <kbd>Cmd</kbd>+<kbd>Enter</kbd>)로 보냅니다. |
| Conversations | 켜짐 | <kbd>Ctrl</kbd>+<kbd>Enter</kbd>(Mac에서는 <kbd>Cmd</kbd>+<kbd>Enter</kbd>)로 보냅니다. |
| Game | 켜짐 | <kbd>Ctrl</kbd>+<kbd>Enter</kbd>(Mac에서는 <kbd>Cmd</kbd>+<kbd>Enter</kbd>)로 보냅니다. |

Roleplay(롤플레이)는 메시지가 길고 줄바꿈이 자주 필요해서 기본값이 꺼짐입니다. Professor Mari에게는 별도의 토글인 **Enter sends to Professor Mari**(Enter로 Professor Mari에게 전송)가 **Settings → General → Search and Professor Mari settings**(설정 → 일반 → 검색 및 Professor Mari 설정)에 있습니다.

## 이미지와 파일 첨부

1. 입력 막대의 더하기 버튼을 탭하세요. 컴퓨터에서는 버튼 위에, 휴대폰에서는 화면 아래에서 올라오는 시트에 메뉴가 열립니다.
2. **Attach files or photos**(파일 또는 사진 첨부)를 선택하고 파일을 고르세요. 입력란 위에 작은 칩으로 표시됩니다.
3. 평소처럼 보내세요.

메뉴를 열지 않고도 그림이나 파일을 메시지 입력란에 붙여 넣거나 끌어다 놓을 수 있습니다.

Marinara는 이미지, PDF 파일, 일반 텍스트 파일(`.txt`, `.md`, `.markdown`, `.json`, `.jsonl`, `.csv`, `.log`, `.xml`, `.yaml`, `.yml`)을 받습니다. 파일 하나의 크기는 20 MB 이하여야 합니다. 이보다 큰 파일이나 지원하지 않는 형식은 안내와 함께 거부됩니다.

보낼 그림을 직접 만들려면 [그림 생성하기](#generate-a-picture)를 참고하세요.

모델이 비전 기능을 지원해야만 이미지를 볼 수 있습니다. 텍스트만 처리하는 모델이라면 **Chat Settings → Advanced Parameters**(채팅 설정 → 고급 매개변수)에서 **Image captioning**(이미지 캡셔닝)을 켜세요. 기본값은 꺼짐입니다. 그러면 Marinara가 직접 고른 모델로 각 이미지를 글로 설명하고, 이미지 대신 그 설명을 보냅니다.

<a id="generate-a-picture"></a>

## 그림 생성하기

더하기 메뉴의 **Attach** 구역에 있는 **Generate a picture**는 내 이미지 연결로 그림을 만들어 다음 메시지에 첨부합니다. `/photo`를 입력해도 열리며, 명령어 뒤에 입력한 내용이 그림 설명으로 들어갑니다.

1. **What it shows**에 그림을 설명하세요. 입력한 내용에 채팅의 스타일 프로필과 아트 스타일을 더해 이미지 모델에 그대로 보냅니다.
2. 선택 사항: **Who's in the picture**(그림에 나올 캐릭터)에서 그림에 넣을 캐릭터와 내 페르소나인 **Me**에 체크하세요. 고른 인물의 외모가 설명에 더해집니다.
3. 선택 사항: **Write the prompt for me**를 켜세요. 그러면 입력한 문구를 그대로 보내는 대신 채팅의 Prompt Model이 그림 설명과 고른 인물의 외모를 이미지 프롬프트로 바꿉니다. 모델은 그 두 가지 정보만 읽으며 채팅은 읽지 않습니다. 스위치 상태는 모든 채팅에서 기억합니다. 채팅에 Prompt Model이 없거나 모델이 실패하면 양식에 이유가 표시되고 그림은 생성되지 않습니다.
4. **Shape**를 **Square**, **Wide**, **Tall** 중에서 고르세요. **Settings → Images & Video → Canvases**(설정 → 이미지 및 동영상 → 캔버스)의 **Portraits**, **Backgrounds**, **Illustrations** 크기를 사용하며 고른 모양이 유지됩니다.
5. **Generate**를 선택하세요. 그림을 만드는 데 1분 정도 걸릴 수 있습니다. **Settings → Images & Video → Overall Generations**(설정 → 이미지 및 동영상 → 전체 생성)에서 **Review image and video prompts**(전송 전에 미디어 프롬프트 표시)를 켜 두면 먼저 프롬프트를 보고 편집할 수 있습니다.
6. **How it's sent**(보내는 방식)에서 모델이 그림을 어떻게 읽을지 선택하세요. **Sent in the chat**(채팅에 보냄)을 고르면 모델은 내가 이 그림을 채팅에 보냈다고 읽습니다. **Reference for the narrator**(내레이터용 참조 이미지)를 고르면 모델은 이야기 속 그림이 아닌, 내가 제공한 참고 그림으로 읽습니다. 양식을 열 때마다 Conversation은 **Sent in the chat**, Roleplay는 **Reference for the narrator**가 기본으로 선택됩니다. 모델이 읽는 그림 설명은 내가 적은 내용입니다.
7. **Attach**를 선택하세요. 그림이 첨부 파일과 같이 입력란 위에 칩으로 표시되고 다음 메시지와 함께 전송됩니다.

첨부하기 전에 **Edit**를 누르면 전체 이미지 뷰어에서 그림이 열립니다. 여기서 프롬프트를 바꾸어 다시 생성하거나, 연결에서 지원하는 경우 영역을 칠해 편집할 수 있습니다. **Attach**는 뷰어에서 마지막으로 본 그림을 사용합니다. **Change description**을 누르면 첫 단계로 돌아갑니다.

양식을 닫으면 첨부하지 않은 그림을 모두 삭제합니다. 채팅을 바꾸거나 페이지를 새로고침해도 마찬가지라서 시도한 그림이 채팅 갤러리에 쌓이지 않습니다. 첨부한 그림은 갤러리에 남습니다.

NovelAI 이미지 모델을 쓰면 고른 인물 중 이미지 태그가 있는 사람의 캐릭터별 설명이 이미지 프롬프트에 따로 포함됩니다. **Write the prompt for me**가 켜져 있으면 Prompt Model이 이 설명도 씁니다. 검토 화면에서 볼 수 있으며 확인한 프롬프트와 함께 전송됩니다.

인물의 아바타를 참고 이미지로 이미지 모델에 보낼지는 채팅 자체 설정을 따릅니다. Conversation에서는 셀피 설정, Roleplay에서는 Illustrator 설정, Game에서는 Game 설정을 사용합니다. **Use as reference for illustrations**(일러스트 참조로 사용)를 켠 [Character Sheet](../characters/sprites.md#character-sheet)는 그 설정이 꺼져 있어도 보냅니다. 아바타나 시트를 참고 이미지로 보냈다면 그림 아래 줄에 표시됩니다.

첨부한 그림은 갤러리 링크를 유지합니다. 전송한 메시지에서 그림을 클릭하면 이미지 뷰어가 열려 **Regenerate**를 사용할 수 있고 프롬프트도 보입니다. 새 버전은 메시지의 그림을 대체하며, 갤러리에서 삭제하면 메시지에서도 사라집니다.

Conversation은 셀피와 같이 채팅의 이미지 연결을 사용합니다. Roleplay는 Illustrator 에이전트의 이미지 연결을 사용합니다. 연결이 없으면 Marinara가 기본 이미지 연결을 사용합니다.

<a id="the-plus-menu"></a>

## 더하기 메뉴

더하기 메뉴에는 **Attach files or photos**와 **Generate a picture** 외에도 자주 쓰는 [슬래시 명령어](slash-commands.md)가 줄마다 있어 외울 필요가 없습니다.

| 구역 | Conversation | Roleplay |
| --- | --- | --- |
| **Attach** | **Attach files or photos**, **Generate a picture** | **Attach files or photos**, **Generate a picture** |
| **Fun** | **Selfie**, **Video message**, **Games**, **Roll dice** | **Illustrate**, **Video clip**, **Roll dice**, **Random event**, **HTML panel** |
| **Reference** | **Link with @** | 없음 |
| **Chat** | **Status**, **Remind me**, **New scene**, **Messages**, **Peek prompt**, **Help** | **Guide the reply**, **Impersonate**, **Speak as**, **Text a character**, **New scene**, **Messages**, **Peek prompt**, **Help** |

- **Games**, **Random event**, **Peek prompt**, **Help**는 각각 `/games`, `/random`, `/prompt`, `/help`를 입력한 것처럼 즉시 실행됩니다. 이미 입력한 텍스트는 그대로 남습니다. **Peek prompt**는 [프롬프트 미리 보기](peek-prompt.md)를 엽니다.
- 다른 명령어 줄은 양식을 엽니다. 컴퓨터에서는 창으로, 휴대폰에서는 화면 아래에서 올라오는 시트로 열립니다. 양식에 세부 내용을 입력하면 **Same as typing** 아래에 실행할 명령어가 표시됩니다. 주 버튼은 직접 입력한 것처럼 그 명령어를 실행하며, 이미 입력한 텍스트는 남아 있습니다.
  - **Video message**는 누가 보낼지 묻습니다. **Selfie**는 누가 찍히는지 묻습니다. 채팅의 캐릭터와 내 페르소나인 **Me** 중에서 원하는 만큼 고르세요. 처음 고른 인물이 셀카를 보내고, 나머지는 사진에 함께 나옵니다. 사진에 무엇을 담을지도 묻습니다.
  - **Guide the reply**는 답할 인물 또는 **Anyone**과 이야기를 어떻게 이끌지 묻습니다.
  - **Status**는 상태를 묻고, 채팅에 여러 캐릭터가 있으면 대상 캐릭터도 묻습니다.
  - **Roll dice**는 `1d20`에서 시작하며 d4에서 d100까지 버튼이 있습니다. `2d6+3` 같은 어떤 주사위 식이든 입력할 수 있습니다.
  - **Remind me**는 기다릴 시간을 시와 분 또는 **15 min** 같은 버튼으로 정하고 무엇을 알려 줄지 묻습니다.
  - **Impersonate**(Roleplay)는 [하위 메뉴](#submenus-and-more)입니다. **Write it as a draft**는 먼저 고칠 수 있도록 입력란에 답변을 작성합니다. **Post**(게시)는 답변을 작성해 바로 보냅니다. 두 옵션 모두 원한다면 어떤 방향으로 쓸지 정할 수 있습니다. **Impersonate prompt**에서는 이 채팅에서 대리 답변에 쓰는 지시를 확인하고 고칠 수 있으며, **Reset to default**로 되돌릴 수도 있습니다. [유도 생성과 Impersonate](guided-and-impersonate.md)를 참고하세요.
  - **Speak as**(Roleplay)는 말할 인물과 메시지 내용을 묻습니다. 입력란에 첨부한 파일은 `/as`처럼 그 캐릭터의 메시지와 함께 전송됩니다. 메시지를 비우고 첨부한 파일도 없으면 그 캐릭터가 직접 답변을 씁니다.
  - **Text a character**(Roleplay)는 누구에게 문자를 보낼지, 문자 내용, 그리고 Conversation이 연결되어 있으면 연결된 채팅으로 보낼지 비공개 채팅으로 보낼지를 묻습니다. [이야기에서 캐릭터에게 문자 보내기](connected-chats.md#text-a-character-from-the-story)를 참고하세요.
  - **New scene**은 다음에 무슨 일이 일어날지 묻습니다. 비우면 지금까지의 대화에서 이어집니다. `/scene`처럼 채팅에서 Roleplay 장면을 분기합니다.
  - **HTML panel**(Roleplay)은 패널에 무엇을 보여 줄지 묻습니다. **Map**, **Letter**, **Notice board**, **Character sheet**를 출발점으로 삼을 수 있습니다. 패널은 스크립트 없는 정적인 그림으로 표시되므로 상호 작용할 수 없습니다.
  - **Messages**는 **Hide messages**, **Unhide messages**, **Go to message**가 있는 하위 메뉴입니다. 앞의 두 옵션에는 메시지 하나의 번호나 범위의 처음과 끝 번호를 입력합니다. 채팅의 첫 메시지부터 셉니다. Roleplay에서는 둘 다 특정 캐릭터 한 명에게만 적용할 수 있습니다. **Go to message**는 번호 하나를 입력하면 그 메시지로 스크롤합니다.
  - **Illustrate**에는 그림에 참고할 메시지 범위(예: 4번부터 9번까지), 그림에 나올 인물, 그릴 내용을 지정할 수 있습니다. 채팅의 캐릭터와 내 페르소나인 **Me** 중에서 원하는 만큼 고르세요. 아무도 고르지 않으면 장면에 따라 정해집니다. 범위를 비우면 최근 메시지를 사용합니다.
  - 알림 메시지처럼 필요한 내용이 빠져 있으면 해당 입력란 옆에 표시하고 명령어를 실행하지 않습니다.
  - 양식을 닫아도 실행하기 전까지는 그 채팅에 입력한 내용이 남습니다.
  - 답변이 생성되는 동안에는 답변이 끝날 때까지 양식의 버튼을 사용할 수 없습니다.
  - 명령어로 구분할 수 없으므로 이름이 같은 캐릭터는 어느 쪽도 고를 수 없습니다. **Selfie**에서 Me라는 이름의 캐릭터처럼 명령어가 다른 인물로 해석할 이름도 마찬가지입니다. **Illustrate**는 인물을 목록으로 기록하므로 쉼표나 따옴표가 든 이름은 고를 수 없습니다. 캐릭터 이름이 내 페르소나의 이름과 같으면 **Me**도 고를 수 없습니다. **Selfie**에서 이름에 쉼표나 따옴표가 든 캐릭터는 셀카를 보낼 수 있지만 함께 찍힐 인물 목록에는 넣을 수 없습니다. 양식에 이 제한과 해당 캐릭터를 먼저 고르라는 안내가 표시됩니다. **Illustrate**에서는 100자를 넘는 이름도 사용할 수 없습니다.
- **Link with @**는 입력란에 `@`를 넣습니다. 직접 `@`를 입력했을 때처럼 채팅의 캐릭터 목록이 열립니다.

<a id="submenus-and-more"></a>

### 하위 메뉴와 More

**Impersonate** 또는 **Messages**처럼 화살표가 있는 줄은 메뉴 안에 선택지를 표시합니다. 메뉴는 열린 상태로 유지되며, 맨 위의 뒤로 가기 줄에 현재 하위 메뉴 이름이 표시됩니다. <kbd>Right arrow</kbd>로 하위 메뉴를 열고 <kbd>Left arrow</kbd> 또는 <kbd>Escape</kbd>로 돌아가세요. 최상위에서 <kbd>Escape</kbd>를 누르면 메뉴가 닫힙니다.

마지막 줄 **More**를 열면 핀이 달린 모든 명령어 줄이 표시됩니다. 처음에는 모든 줄이 고정되어 최상위에 표시됩니다. 줄의 핀(**Move … to More**)을 누르면 최상위에서 빠집니다. 해당 줄은 **More**에 남으며, **Keep … in the menu**로 다시 고정할 수 있습니다. 순서를 바꾸려면 줄의 손잡이를 끌거나, 손잡이에 포커스를 두고 <kbd>Alt</kbd> + <kbd>Up</kbd> 또는 <kbd>Down</kbd>을 누르세요.

Roleplay와 Conversation은 고정 상태를 따로 관리합니다. 설정에 저장되므로 어떤 기기에서든 같은 메뉴가 표시됩니다.

채팅에서 해당 명령어를 쓸 수 있을 때만 줄이 표시됩니다. **Generate a picture**, **Selfie**, **Video message**, **Illustrate**, **Video clip**에는 Illustrator 에이전트가 필요합니다.

화살표 키로 메뉴 안을 이동하고 <kbd>Enter</kbd>로 선택하세요. <kbd>Escape</kbd>로 닫습니다. 휴대폰에서는 시트를 아래로 끌거나 바깥을 탭하면 닫힙니다.

## 메시지 안에 갤러리 이미지 표시하기

첨부 파일은 모델이 보는 용도입니다. 갤러리 링크는 메시지 본문 안에 이미지를 표시해 직접 볼 수 있게 합니다. 메시지는 Markdown 이미지 문법을 지원하며, Marinara는 `card://` 링크를 갤러리 파일로 해석합니다.

```text
![a caption](card://characters/<character-id>/gallery/<filename>.png)
```

Conversation과 Roleplay에서는 채팅의 **Gallery**(갤러리)가 링크를 대신 넣어 줄 수 있습니다. 검색창에 입력하고 결과에서 이미지를 클릭하세요. 메시지, 인사말, 예시 대화에 직접 붙여 넣어도 됩니다.

캐릭터 자신의 갤러리에는 휴대 가능한 `card://self/gallery/<filename>` 형식을 쓰세요. 캐릭터를 내보냈다가 가져온 뒤에도 계속 작동합니다. 갤러리의 **Copy image reference**(이미지 참조 복사) 버튼이 이 형식을 만듭니다. [캐릭터 갤러리](../characters/galleries.md#reuse-a-gallery-image-in-messages-and-greetings)를 참고하세요.

## 답변 스트리밍

스트리밍은 답변을 한꺼번에 보여 주지 않고 단어 단위로 보여 줍니다. 이 설정은 **Settings → General → Responses**(설정 → 일반 → 응답)에 있습니다.

| 설정 | 기본값 | 하는 일 |
| --- | --- | --- |
| **Enable streaming**(스트리밍 활성화) | 켜짐 | 답변을 쓰이는 대로 보여 줍니다. 끄면 모델이 다 쓴 뒤에 답변 전체가 나타납니다. |
| **Streaming speed**(스트리밍 속도) | 50 | 1에서 100까지의 슬라이더입니다. 값이 낮을수록 타자기 효과가 느려집니다. 모델이 글을 쓰는 속도는 바뀌지 않습니다. |
| **Trim incomplete sentences from the response**(응답에서 완성되지 않은 문장 제거) | 꺼짐 | 답변을 저장하기 전에 끝의 미완성 문장을 지웁니다. 온전히 끝난 답변과 명령문 형태의 마무리는 그대로 둡니다. |

## 입력 중 표시와 진행 표시

첫 단어가 도착하기 전에는 캐릭터 이름과 함께 움직이는 점 세 개가 보입니다. 그룹 채팅에서는 답변하는 모든 캐릭터의 이름이 표시됩니다. 서버가 프롬프트를 준비하는 동안에는 진행 문구가 아래 라벨을 차례로 보여 줍니다. 일부 단계는 채팅에서 해당 기능을 쓸 때만 실행되므로, 모든 문구가 보이지는 않을 수 있습니다.

- **Preparing context...**
- **Building prompt...**
- **Scanning lorebooks...**
- **Recalling memories...**
- **Running agents...**
- **Retrieving knowledge...**
- **Generating...**

캐릭터의 상태가 바쁨이나 자리 비움이면 점 대신 대기 표시가 나타납니다. 캐릭터가 응답할 수 있게 되면 답변이 시작됩니다.

짧은 시간에 요청을 너무 많이 보내면 서비스가 요청을 거부할 수 있습니다. 그러면 Marinara는 기다렸다가 최대 6번까지 다시 시도합니다. 기다리는 동안 점 옆의 줄이 남은 초를 세고 다음 시도가 몇 번째인지 알려 줍니다. 예를 들어 **Rate limited. Retrying in 12s (3/6)…**처럼 표시됩니다. 계정에 **Requests per minute**(분당 요청 수) 제한이 있으면 **Pacing requests. Continuing in 4s…**가 표시될 수도 있습니다. 기다리는 동안에도 답변을 멈출 수 있습니다.

## 모델의 생각 보기

일부 모델은 "thinking"이라고 부르는 숨은 추론 과정을 함께 돌려줍니다. 답변에 추론이 있으면 메시지에 뇌 모양 아이콘인 **View model thoughts**(모델의 생각 보기)가 나타납니다. 클릭하면 추론 내용을 읽을 수 있습니다.

이 기능이 작동하려면 모델이 추론 내용을 돌려줘야 합니다. 일부 모델은 추론을 평범한 텍스트 태그로 감쌉니다. 그런 모델이라면 생성 설정에서 **Thinking Tags**(추론 태그)를 지정해 Marinara가 추론과 답변을 나눌 수 있게 하세요. [생성 파라미터](../prompts/generation-parameters.md)를 참고하세요.

## 답변 멈추기

정지 버튼을 클릭하세요. 답변이 스트리밍되는 동안에는 **Send** 버튼이 정지 버튼입니다. 이미 들어온 텍스트는 대개 남습니다. 직접 멈춘 경우에는 오류가 표시되지 않습니다.

<a id="retry-without-retyping"></a>

## 다시 입력하지 않고 재시도하기

마지막 메시지가 내가 보낸 것이고 AI가 답하지 않았다면, 입력란을 비워 둔 채 **Send**를 클릭하세요(또는 <kbd>Enter</kbd>를 누르세요). Marinara는 같은 메시지를 다시 올리지 않고 새 답변을 시작합니다. Conversation(대화)에서는 이 상태일 때 버튼에 원형 화살표가 표시됩니다. 입력란에 쓰다 만 글이 있으면 **Send**는 그 글을 보냅니다.

Roleplay에서는 AI가 이미 답한 뒤에도 빈 **Send**로 완전히 새로운 답변을 시작합니다. 앞 답변에 덧붙이지는 않습니다. 앞 답변을 늘리려면 `/continue`를 쓰세요. [메시지 조작](messages.md)을 참고하세요.

## 생성 오류가 떴을 때

답변이 실패하면 화면 위쪽에 토스트(짧은 팝업 메시지)가 약 15초 동안 표시됩니다. 내용은 복사할 수 있습니다. 일부 오류는 Marinara가 다음에 할 일로 바꿔서 알려 줍니다.

| 원인 | 토스트가 알려 주는 내용 |
| --- | --- |
| 모델이 지원하지 않는 파라미터를 거부함 | **Chat Settings → Advanced Parameters**를 열고 그 파라미터의 **Send**를 끄세요. |
| 모델이 요구하는 파라미터가 꺼져 있음 | 같은 곳에서 **Send**를 다시 켜세요. |
| 답변이 비어 있는 채로 돌아옴 | 메시지를 다시 보내세요. |
| 이미 답변을 생성하고 있음 | 기다리거나 정지 버튼으로 멈추세요. |
| 설정된 연결이 없음 | 채팅에 연결을 설정하세요. |

오류가 계속되면 [문제 해결](../TROUBLESHOOTING.md)을 참고하세요.

## 느린 연결과 모바일 탭

긴 답변은 시간이 걸릴 수 있습니다. 언제든 멈출 수 있습니다. 휴대폰에서는 다른 곳으로 전환하면 브라우저가 채팅 탭을 잠시 멈출 수 있습니다. 그때 답변이 스트리밍 중이었다면 Marinara는 **Finishing in background...**를 표시한 뒤 서버에서 답변이 끝났는지 확인합니다. 답변이 나타나지 않으면 잠시 뒤에 채팅을 새로 고치세요. 자리를 비운 사이에 답변이 실패했다면 오류에 그 이유가 표시됩니다.

## 관련 가이드

- [메시지 동작: 편집, 삭제, 스와이프, 재생성](messages.md): 보낸 메시지로 할 수 있는 일.
- [슬래시 명령어 참고 문서](slash-commands.md): 더하기 메뉴가 실행하는 모든 명령어와 그 밖의 명령어.
- [캐릭터와 페르소나 갤러리](../characters/galleries.md): 메시지 안에 표시할 수 있는 이미지.
- [Marinara Engine 문제 해결](../TROUBLESHOOTING.md): 반복되는 오류 해결 방법.
