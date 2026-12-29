# 이미지와 동영상을 위한 Prompt Overrides

Marinara가 그림이나 동영상 클립을 만들 때는 템플릿을 바탕으로 이미지나 동영상 모델에 보낼 프롬프트를 작성합니다. Prompt Overrides에서는 이 템플릿을 편집해 초상화, 셀카, 스프라이트, 장면 그림, 스토리보드, 동영상 클립을 모델에 설명하는 방식을 바꿀 수 있습니다.

이 템플릿은 이미지와 동영상에만 영향을 줍니다. 예외는 **Noodle Timeline** 템플릿 두 개로, Noodle 게시물을 쓰는 방식을 바꿉니다. 채팅 모델에 보내는 내용을 바꾸려면 프리셋을 편집하세요. [Preset Editor와 프롬프트 관리](../prompts/presets.md)를 참고하세요.

스프라이트는 표정이나 포즈 같은 캐릭터 그림 조각입니다. 스토리보드는 Game Mode(게임 모드)의 한 턴이나 완결된 Roleplay(롤플레이) 에피소드에서 만든 삽화 프레임 묶음입니다.

시작하기 전에: Prompt Overrides는 이미지나 동영상을 생성하는 기능에서만 의미가 있으며, 그런 기능을 쓰려면 먼저 이미지 생성 또는 동영상 생성 계정이 있어야 합니다. 계정이 없으면 템플릿은 쓰이지 않습니다. [이미지 생성 제공자와 설정](image-providers.md)과 [장면 동영상 생성](scene-video.md)을 참고하세요.

## 편집기 찾기

**Settings → Images & Video → Prompt Overrides**(설정 → 이미지와 동영상 → 프롬프트 재정의)를 여세요. 편집기 제목을 클릭하면 펼쳐집니다.

| 편집기 | 다루는 템플릿 |
| --- | --- |
| **Video prompt templates**(동영상 프롬프트 템플릿) | Game과 Gallery(갤러리)의 장면 동영상, Conversation(대화) 동영상 메시지, Conversation의 Call(통화) 캐릭터 클립, 움직이는 Expression(표정) 초상화. |
| **Image prompt templates**(이미지 프롬프트 템플릿) | Conversation의 셀카, Game의 NPC 초상화, 장면 그림, 스토리보드 프롬프트, **Noodle Post Image** 템플릿, 편집기의 **Generate with AI**(AI로 생성)로 만드는 그림, 그 밖의 이미지 빌더. |

## 템플릿 고치기

1. 편집기 하나를 펼치세요.
2. **Prompt to customize**(사용자 지정할 프롬프트)에서 템플릿을 고르세요. 목록은 편집기에 따라 다릅니다.
3. 옆의 상태 표시를 확인하고, 드롭다운 아래의 짧은 설명을 읽으세요.
4. **Available variables**(사용 가능한 변수) 아래의 변수 칩을 클릭하면 템플릿에 삽입됩니다. 변수는 `${charName}`처럼 생겼습니다.
5. **Template**(템플릿) 상자의 글을 고치세요.
6. **Preview with example values**(예시 값으로 미리보기)에서 Marinara가 템플릿을 어떻게 채우는지 확인하세요.
7. **Unknown variables**(알 수 없는 변수) 경고가 있으면 고치세요. **Available variables** 목록에 없는 이름은 값이 채워지지 않습니다.
8. **Save**(저장)를 클릭하세요.

"Prompt override saved" 메시지가 뜨고, 상태 표시가 **Custom active**로 바뀝니다.

| 상태 표시 | 의미 |
| --- | --- |
| **Default** | 저장된 사용자 지정 템플릿이 없습니다. |
| **Custom active** | 저장한 템플릿이 쓰이고 있습니다. |
| **Custom paused** | 템플릿은 저장되어 있지만 꺼져 있습니다. |

## 저장만 해 두고 쓰지 않기

미리보기 아래의 **Use custom template**(사용자 지정 템플릿 사용)을 끈 다음 **Save**를 클릭하세요. Marinara는 내장 템플릿을 쓰고, 수정한 내용은 그대로 두며, **Custom paused**를 표시합니다.

## 내장 템플릿으로 되돌리기

**Reset to Default**(기본값으로 초기화)를 클릭하세요. 재정의가 저장되어 있으면 Marinara가 확인을 요청합니다. 상태 표시는 **Default**로 돌아갑니다.

## 편집기의 Generate with AI 버튼용 템플릿

캐릭터, 페르소나, 옷장, 스프라이트, 로어북 편집기의 **Generate with AI** 버튼은 각각 **Image prompt templates**에 있는 템플릿을 사용합니다.

| 버튼 | 템플릿 |
| --- | --- |
| 아바타 → **Generate with AI** | **Character Avatar Portrait** |
| **Wardrobe**(옷장) → 항목의 **Images**(이미지) → **Generate with AI** | **Wardrobe Outfit Picture** |
| **Character Sheet**(캐릭터 시트) → **Generate with AI** 또는 **Gallery**(갤러리) → **Generate with AI** → **Character sheet** | **Character Reference Sheet** |
| **Gallery** → **Generate with AI** → **Background**(배경) | **Character Gallery Background** |
| **Gallery** → **Generate with AI** → **Sticker sheet** | **Character Sticker Sheet** |
| **Gallery** → **Generate with AI** → **Emoji sheet** | **Character Emoji Sheet** |
| 로어북 편집기 → 표지 → **Generate with AI** | **Lorebook Cover** |
| **Sprites**(스프라이트) → **Full-body**(전신) → **Generate Sprites**(스프라이트 생성) | **Full-Body Sprite Framing**. 전신 스프라이트 템플릿 뒤에 덧붙습니다 |

**Character Avatar Portrait**와 **Wardrobe Outfit Picture**는 스타일 프로필의 태그가 덧붙는 그림 프롬프트입니다. `${appearance}`는 **Generate with AI** 창에 입력한 외모입니다. 옷장 항목이라면 그 항목을 입은 캐릭터입니다. Marinara는 템플릿에 `${appearance}`가 있을 때만 외모를 전달합니다. 내장 텍스트는 이미지 스타일 프로필의 **Prompt grammar**(프롬프트 문법)에 따라 달라집니다. **Natural language**나 **Hybrid**에서, 그리고 **Off**(꺼짐) 스타일 프로필에서는 문장이 됩니다. **Tags**(태그)나 **Danbooru tags**에서는 태그가 됩니다. 프로필에 이미 자체 아바타 태그가 있으면, 태그 문법용 내장 아바타 템플릿에는 `${appearance}`만 들어갑니다. 직접 저장한 템플릿은 문법과 관계없이 쓴 그대로 전달됩니다. `upper body`처럼 스타일 프로필이 이미 덧붙이는 태그는 두 번 전달되지 않습니다. [이미지 스타일 프로필](style-profiles.md)을 참고하세요.

**Full-Body Sprite Framing**은 비워 둔 채 저장할 수 있습니다. 프레이밍이 비어 있으면 Marinara는 스프라이트 프롬프트 뒤에 프레이밍 텍스트를 덧붙이지 않습니다. `cropped legs` 같은 전신 부정 태그는 그대로 남습니다.

## 관련 가이드

- [이미지 생성 제공자와 설정](image-providers.md)
- [장면 동영상 생성](scene-video.md)
- [이미지 스타일 프로필](style-profiles.md)
- [Noodle 설정과 채팅 반영](../agents/noodle-settings.md)
- [Preset Editor와 프롬프트 관리](../prompts/presets.md)
- [생성 파라미터](../prompts/generation-parameters.md)
