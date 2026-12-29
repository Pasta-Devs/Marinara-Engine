# 장면 배경과 Gallery

AI가 생성하는 장면 배경은 Marinara Engine이 **Gallery**(갤러리)에서 현재 장면에 맞춰 만드는 배경 이미지입니다. 채팅에 새 장소를 보여 줄 그림이 없을 때 만드세요. Gallery에서는 모든 채팅 이미지를 다시 그리거나 검토할 수도 있습니다. 직접 골라 쓰는 업로드 라이브러리는 [채팅 배경](../appearance/chat-backgrounds.md)을, 턴마다 배경을 골라 주는 에이전트는 [Roleplay 배경](../roleplay/backgrounds.md)을 참고하세요.

## 장면 배경을 쓸 수 있는 곳

장면 배경은 Roleplay(롤플레이)와 Game Mode(게임 모드)에서 쓸 수 있습니다. Conversation(대화)에서는 쓸 수 없으므로 그 Gallery에는 **Background** 버튼이 없습니다.

시작하기 전에: 이미지 모델이 필요합니다. 아직 없다면 먼저 설정하세요. [이미지 생성 제공자와 설정](image-providers.md)을 참고하세요.

<a id="generating-and-applying-a-background-from-the-gallery"></a>

## Gallery에서 배경 생성하고 적용하기

**Gallery**에는 채팅의 이미지와 동영상이 모여 있습니다. **Chat Settings**(채팅 설정)의 한 섹션입니다. 컴퓨터에서는 별도 창으로 꺼낼 수 있습니다([섹션을 별도 창으로 꺼내기](../chats/windows-and-layouts.md#pop-a-section-out-into-its-own-window) 참고). **Background**(배경) 버튼은 현재 장면에 맞는 배경 그림을 만듭니다.

Roleplay에서는 **Illustrator** 에이전트를 설치하기만 하면 **Background** 버튼이 나타납니다. Illustrator를 채팅에 추가하거나 에이전트를 켤 필요는 없습니다. **Illustrate**(이미지 생성)와 마찬가지로 **Background** 버튼은 Illustrator를 한 번 실행하며 자동 실행을 시작하지 않습니다.

배경을 생성하는 방법은 다음과 같습니다.

1. **Chat Settings**의 **Gallery** 섹션을 여세요.
2. **Background** 버튼을 클릭하세요.
3. 이미지를 만드는 동안 버튼 이름이 **Generating...**으로 바뀝니다.
4. "Illustrator is generating a background image for this scene."라는 상태 메시지가 표시됩니다.
5. 생성이 끝나면 새 이미지가 배경 라이브러리에 추가되고 현재 장면에 곧바로 적용됩니다.

배경은 현재 장면을 바탕으로 만듭니다. 게임에서는 장르, 설정, 장소, 날씨, 시간대까지 반영합니다. 생성한 배경에는 **Backgrounds** 캔버스 크기가 적용되며, 기본값은 1280 x 720 픽셀입니다. 이 크기는 **Settings**(설정) → **Images & Video**(이미지 및 동영상) → **Canvases**(캔버스)에서 바꿀 수 있습니다.

작동하지 않는 경우: Marinara가 사용할 이미지 모델을 찾지 못하면 Roleplay에서는 이 단계가 실패하고 다음 메시지가 표시됩니다.

```
No image model is set for Illustrator or as the Images default in the Connections sidebar.
```

Marinara는 채팅 자체의 **Image model**(이미지 모델)을 먼저 쓰고, 그다음 **Illustrator** 에이전트의 모델, 그다음 **Images**(이미지) 작업을 씁니다. 해결하려면 **Connections**(연결) 패널의 **Jobs**(작업) 탭에서 **Images** 작업을 지정하거나, **Illustrator** 에이전트에 이미지 모델을 따로 지정하세요. 게임은 여기서 **Images** 작업을 쓰지 않습니다. 게임의 **Chat Settings**에서 **Game Illustrator**를 켜고 그 **Image model**을 고르세요.

<a id="the-gallery-section"></a>

## Gallery 섹션

**Gallery**에는 **Images**와 **Videos**(동영상) 두 개의 탭이 있습니다. 각 탭에는 담긴 항목 수가 함께 표시됩니다. **Videos** 탭에는 Roleplay와 Game 채팅의 장면 동영상, Conversation 채팅의 동영상 메시지가 담깁니다.

이 채팅 Gallery는 캐릭터나 페르소나 카드에 그림을 계속 보관하는 카드 Gallery와 다릅니다. [캐릭터와 페르소나 갤러리](../characters/galleries.md)를 참고하세요.

섹션 위쪽의 동작 버튼은 그 기능을 현재 채팅에서 쓸 수 있을 때만 나타납니다.

- **Illustrate**: Illustrator 에이전트를 실행해 장면 이미지를 한 장 만듭니다. [Illustrator 에이전트](illustrator-agent.md)를 참고하세요.
- **Selfie**(셀카): Conversation에서 캐릭터의 셀카를 생성합니다.
- **Background**: 위에서 설명한 대로 장면 배경을 생성하고 적용합니다.
- **Video**(비디오): 가장 최근 삽화로 장면 동영상을 만듭니다. Conversation에서는 대신 캐릭터의 동영상 메시지를 보냅니다. [동영상 메시지](../conversation/selfies.md#video-messages)를 참고하세요.
- **Create storyboard**(스토리보드 만들기): Storyboard가 켜져 있을 때 가장 최근 Game Mode 턴이나 완료된 Roleplay 에피소드의 키프레임을 생성합니다.
- **View storyboard**(스토리보드 보기): 가장 최근 Game Mode 스토리보드를 엽니다.

버튼 아래에는 채팅, 캐릭터, 페르소나, 스프라이트의 이미지를 찾는 검색란이 있습니다. 결과를 클릭하면 메시지에 추가됩니다. **Images**(이미지) 탭에는 **Upload Images**(이미지 업로드) 드롭존이 있습니다. 여기에 이미지를 끌어다 놓으면 직접 준비한 그림을 이 채팅의 Gallery에 추가할 수 있습니다.

### 이미지별 동작

**Images** 탭에서 이미지 위에 포인터를 올리거나, 모바일에서는 이미지를 탭하면 사용할 수 있는 동작이 나타납니다.

- 이미지를 원래 크기로 열기(**Open gallery image**).
- **Pin to chat**(채팅에 고정): 이미지를 떠 있는 그림으로 채팅에 고정합니다. 끌어서 옮기고 모서리 핸들로 크기를 바꿀 수 있습니다. 이 브라우저에서 페이지를 다시 불러와도 고정한 그림의 위치와 크기가 유지됩니다. 닫기 버튼 옆의 잠금 버튼을 누르면 잠금을 풀 때까지 그림을 옮기거나 크기를 바꿀 수 없습니다.
- **Download image**(이미지 다운로드): 이미지를 기기에 저장합니다.
- **Animate illustration**(삽화 애니메이션 만들기): 그 이미지를 장면 동영상으로 만듭니다.
- **Copy prompt**(프롬프트 복사): 저장된 이미지 프롬프트를 복사합니다. 저장된 프롬프트가 없으면 **No prompt saved**로 표시되고 사용할 수 없습니다.
- **Delete gallery image**(갤러리 이미지 삭제): 확인을 거친 뒤 이미지를 삭제합니다.

<a id="regenerating-an-image"></a>

### 이미지 다시 만들기

생성된 이미지를, 그 이미지가 속한 응답을 재생성하지 않고 다시 만들 수 있습니다. 삽화, 셀카, 스토리보드 프레임처럼 프롬프트가 저장되어 있는, 채팅 Gallery의 이미지에서 쓸 수 있습니다.

1. Gallery나 이미지가 들어 있는 메시지에서 이미지를 원래 크기로 여세요.
2. **Regenerate image**(이미지 재생성)를 클릭하세요(그림 오른쪽 위의 원형 화살표 버튼).
3. 그림 아래 입력란에서 바꾸고 싶은 내용을 바꾸세요. **Prompt**(프롬프트), **Negative prompt**(부정 프롬프트), 이미지에 캐릭터 프롬프트가 있었다면 **Character prompts**(캐릭터 프롬프트) 아래의 캐릭터별 입력란, 그리고 이미지 모델이 있습니다.
4. **Generate image**(이미지 생성)를 클릭하세요. 이미지를 그대로 두려면 **Cancel**(취소)을 클릭하세요.

새 이미지가 메시지에서 선택된 버전이 됩니다. 이전 결과는 Gallery 타일 하나에 함께 모이며 버전 수가 표시됩니다. 각 버전에는 저장된 프롬프트, 부정 프롬프트와 그 밖의 저장된 생성 세부 정보가 유지됩니다. 참조 그림은 캐릭터의 현재 아바타로 다시 보내고, 그 뒤에 이미지를 처음 그릴 때 쓴 로어북 항목 그림을 보냅니다. Stability AI, Arli AI, SD Web UI, Draw Things에는 항목 그림을 보내지 않습니다. 일부 예전 이미지는 부정 프롬프트와 캐릭터 프롬프트를 저장하지 않았으며, 그런 경우 편집기에 그 사실이 표시됩니다.

### 이미지 버전

묶음으로 표시된 이미지를 열어 버전을 고르세요. Gallery에서는 좌우 화살표 버튼, 방향키, 가로 스와이프로 타일 사이를 이동합니다. 채팅 메시지에서 연 이미지는 그 이미지의 묶음 안에서만 이동합니다. 위아래 조작 버튼, 방향키, 그림 위에서의 세로 스와이프로 현재 묶음 안의 버전 사이를 이동합니다. 이동하기 전에 확대된 그림을 축소하세요. 프롬프트를 스크롤해도 버전은 바뀌지 않습니다.

위아래 방향키로 버전을 바꾸려면 그림, 프롬프트 머리글 또는 접기 버튼을 클릭하세요. 위아래 방향키로 스크롤하려면 프롬프트 본문이나 복사 버튼을 클릭하세요. 재생성하거나 편집하는 동안에도 버전 조작 버튼은 계속 표시됩니다. 버전을 바꾸기 전에 칠한 마스크를 적용하거나 지우세요. 생성이 진행되는 동안에는 조작 버튼을 사용할 수 없습니다.

선택한 버전은 저장되어 채팅에 표시되며, 새로 불러온 뒤에도 유지됩니다. 이전 버전을 재생성하거나 편집하면 같은 묶음에 새 결과가 추가되며, 그 이후의 버전도 유지됩니다. 분기한 채팅은 선택한 버전을 따로 저장합니다.

**Save generated images to character galleries**(생성한 이미지를 캐릭터 갤러리에 저장)를 켜 두면 재생성하거나 편집한 결과도 원본 이미지가 저장되던 캐릭터와 페르소나 갤러리로 그대로 저장됩니다. 그 갤러리에서도 버전이 묶여 표시됩니다. 갤러리마다 선택한 버전을 따로 저장하므로, 갤러리에서 둘러봐도 채팅에서 선택한 그림은 바뀌지 않습니다. 갤러리 항목은 저장된 이미지 파일을 공유하며 따로 사본을 만들지 않습니다. 갤러리를 열면, 원래 갤러리 항목이 아직 원본 채팅과 연결되어 있는 경우 예전 채팅 묶음에서 빠진 버전도 복원됩니다. 이미 묶인 갤러리에서 삭제한 버전은 삭제된 상태로 남습니다.

채팅 Gallery에서는 타일의 **Delete gallery image**나 뷰어의 삭제 버튼을 사용해 삭제할 대상을 고르세요.

- **Delete this version**(이 버전 삭제)은 표시된 버전을 삭제합니다. 선택된 버전이었다면 남은 버전 중 가장 최신 버전이 표시됩니다.
- **Delete other versions**(다른 버전 삭제)는 표시된 버전만 남기고 나머지를 삭제합니다.
- **Delete entire stack**(전체 묶음 삭제)은 모든 버전과 해당 이미지 첨부 파일을 채팅에서 삭제합니다.

이 선택지는 저장된 버전을 영구적으로 삭제합니다. **Cancel**을 선택하면 모두 유지됩니다.

## 전송 전에 프롬프트 확인하기

Marinara가 이미지 서비스에 배경 요청을 보내기 전에 프롬프트를 확인하고 고칠 수 있습니다.

1. **Settings** → **Images & Video** → **Overall Generations**(전체 생성)를 여세요.
2. **Review image and video prompts**(이미지 및 동영상 프롬프트 검토)를 켜세요.

이 설정을 켜면 요청을 보내기 전에 **Review Image Prompt** 창이 열립니다. 창의 안내 문구는 "Edit the prompt below before Marinara sends the image request to your provider."입니다.

이 창에서는 다음을 할 수 있습니다.

- 프롬프트 본문과 네거티브 프롬프트를 수정합니다.
- 이미지 종류와 크기, 그리고 실시간 글자 수를 확인합니다.
- **Cancel**을 클릭해 중단하거나 **Generate**(생성)를 클릭해 전송합니다.

프롬프트 입력란이 하나라도 비어 있으면 **Generate**를 누를 수 없고 "Every image request needs a prompt." 안내가 나타납니다. 입력한 글은 적은 그대로 전송됩니다.

## 저장한 배경 관리하기

생성한 장면 배경은 모두 배경 라이브러리에 저장됩니다. 같은 라이브러리에 직접 준비한 이미지를 추가할 수도 있습니다. 업로드하는 배경은 JPG, PNG, GIF, WebP, AVIF 형식을 지원하며 파일당 최대 20 MB입니다.

직접 추가한 배경에는 태그를 달거나 이름을 바꾸거나 삭제할 수 있습니다. 태그는 소문자로 저장되고 영문자, 숫자, 공백, 하이픈, 밑줄을 쓸 수 있으며 하나당 최대 40자입니다. 기본 제공 게임 에셋 배경도 함께 표시되지만, 이름 변경과 태그 지정, 삭제는 할 수 없습니다.

이 라이브러리를 관리하고 채팅별 배경이나 기본 배경을 지정하는 일은 모양 설정에서 합니다. 라이브러리 전체와 선택 화면, **Background Blur**(배경 흐림)는 [채팅 배경](../appearance/chat-backgrounds.md)에서 확인하세요.

## 관련 가이드

- [채팅 배경](../appearance/chat-backgrounds.md): 직접 골라 쓰는 업로드 라이브러리입니다.
- [Roleplay 배경](../roleplay/backgrounds.md): 턴마다 배경을 자동으로 골라 주는 에이전트입니다.
- [Illustrator 에이전트](illustrator-agent.md): Roleplay와 Game Mode의 장면 삽화입니다.
- [이미지 생성 제공자와 설정](image-providers.md): 이미지 모델을 설정합니다.
- [장면 동영상 생성](scene-video.md): Gallery의 이미지를 동영상으로 만듭니다.
