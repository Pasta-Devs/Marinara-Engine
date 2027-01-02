# 에이전트 저장소와 외부 확장

Marinara는 신뢰하는 카탈로그에서 공식 에이전트를 설치합니다. 이 가이드에서는 다른 출처를 다룹니다. 다른 사람이 만든 에이전트 파일, 에이전트와 Game mode 규칙 집합을 담은 GitHub 저장소, 서드파티 확장입니다. 검토되지 않은 프롬프트나 코드를 실행하므로, 직접 허용하기 전까지 모두 꺼져 있습니다.

<a id="how-installed-agent-packages-are-kept"></a>

## 설치한 에이전트 패키지 보관 방식

선택적으로 사용할 공식 에이전트는 앱의 **Agents → Agent organizer**(에이전트 → Agent organizer)에서 설치하세요. Marinara는 자체 메이저 버전과 맞는 [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) 카탈로그를 고릅니다.

- **업데이트:** Marinara는 설치된 패키지의 새 버전을 다운로드하기 전에 확인을 요청합니다. **Not now**(나중에)를 고르면 현재 버전을 유지하며, 나중에 Agent organizer에서 **Update**(업데이트)를 클릭할 수 있습니다. 새로 설치한 Marinara에는 패키지가 없습니다.
- **패키지 저장 위치:** `DATA_DIR/capability-packages`입니다. Docker 볼륨, 사용자 지정 데이터 폴더, 백업, 일반 업데이트에서도 유지됩니다. 데스크톱, Docker, Termux에 모두 적용됩니다. iPhone의 Safari처럼 다른 기기의 브라우저는 그 브라우저가 연 Marinara의 패키지를 사용합니다. [iPhone 및 iPad 앱](../installation/iphone-app.md)이 직접 Marinara를 실행할 때는 공식 카탈로그에서 그 기기에 다운로드한 패키지만 실행합니다.
- **디스크 사용량:** Marinara는 각 패키지의 현재 버전과 이전 버전을 유지하며, 그보다 오래된 버전과 `DATA_DIR/capability-runtime-snapshots`의 임시 사본은 삭제합니다. 패키지 데이터는 삭제하지 않습니다.
- **오프라인:** GitHub에 접속할 수 없거나 업데이트를 거절하거나 검증에 실패해도 설치된 패키지는 현재 버전으로 계속 작동합니다.

에이전트를 설치하기 전에 **Content packs**(콘텐츠 팩)에서 필수 팩을, **Size**(크기)에서 전체 다운로드 크기를 확인하세요. 나중에 선택 팩을 추가하려면 에이전트 페이지에서 **Download pack**(팩 다운로드)를 누르세요. 다운로드가 멈추면 다시 시도하세요. Marinara는 이미 검증한 파일을 다시 사용합니다. **Remove pack**(팩 삭제)를 누르면 이 엔진을 사용하는 모든 사람의 팩이 삭제됩니다. 저장 데이터는 유지됩니다.

<a id="allow-custom-agent-imports"></a>

## 사용자 지정 에이전트 가져오기 허용하기

외부 에이전트 파일, 폴더, 저장소는 잠겨 있습니다. 허용하려면 **Settings → Advanced → Danger zone**(설정 → 고급 → 위험 구역)에서 **Allow custom agent imports**(사용자 지정 에이전트 가져오기 허용)를 켜세요. 환경 변수는 필요 없습니다. 켜기 전까지 가져오기 컨트롤은 회색으로 표시됩니다.

가져올 때마다 에이전트가 요청하는 기능을 먼저 보여 주며, 각 권한을 직접 승인해야 합니다. 스위치를 끄면 가져온 에이전트가 중지됩니다. Marinara에서 만든 에이전트와 공식 패키지는 영향을 받지 않습니다. 가져오는 단계와 Marinara가 가져온 에이전트에서 제거하는 내용은 [에이전트 가져오기와 내보내기](custom-agents.md#import-and-export-agents)를 참고하세요.

<a id="add-a-custom-agent-repository"></a>

## 사용자 지정 에이전트 저장소 추가하기

저장소의 프롬프트와 도구는 검토되지 않았으므로 기본적으로 꺼져 있습니다.

1. Marinara를 실행하는 컴퓨터에서 `.env`에 `ENABLE_CUSTOM_AGENT_REPOS=true`를 설정하세요. [.env 파일 편집하기](../CONFIGURATION.md#edit-the-env-file)를 참고하세요.
2. **Settings → Advanced → Danger zone**에서 **Allow custom agent imports**를 켜세요.
3. **Agents → Agent organizer → Custom sources**(에이전트 → Agent organizer → 사용자 지정 소스)를 열고 공개 GitHub 저장소의 주소를 입력하세요. 저장소 루트를 가리키는 GitHub URL만 허용됩니다.
4. 미리보기를 확인하고 확정하여 소스를 추가하세요.

동기화는 수동입니다. Marinara는 백그라운드에서 저장소를 복제하거나 주기적으로 확인하지 않습니다. 이후 소스의 변경 내용을 적용할 때도 확인이 필요합니다.

### 저장소에 담을 수 있는 내용

저장소에는 에이전트, Game mode 규칙 집합 또는 둘 다를 담을 수 있습니다. 루트에는 다음 항목을 둡니다.

- `agents.json`은 다운로드용 에이전트 형식의 배열입니다.

  ```json
  [
    {
      "id": "continuity-helper",
      "name": "Continuity Helper",
      "description": "Checks recent turns for contradictions.",
      "phase": "post_processing",
      "enabledByDefault": false,
      "category": "writer",
      "defaultPromptTemplate": "Check {{messages}} for continuity errors."
    }
  ]
  ```

- `rulesets`에는 `.json` 파일 하나당 규칙 집합 하나를 넣으며, 파일당 512 KB로 최대 32개까지 담을 수 있습니다. 바로 아래에 있는 파일만 읽습니다. 미리보기에는 각 규칙 집합의 이름, 버전, 다루는 범위가 나옵니다. 규칙 집합의 Game Master 텍스트는 이를 사용하는 모든 게임에서 모델에 전송되므로 신뢰하는 사람의 것만 설치하세요.

가져온 규칙 집합에는 `alice/my-5e`처럼 저장소 소유자의 이름이 붙으므로 공식 이름을 차지하지 않습니다. 모든 버전이 보관되며, 게임은 시작할 때의 정확한 버전을 계속 사용합니다. 같은 버전이 다른 내용으로 들어오면 Marinara는 설치된 버전을 유지하고 제작자에게 버전 번호를 올리도록 요청하라고 안내합니다. 읽을 수 없는 파일은 이유와 함께 목록에 표시하고 건너뜁니다.

### 동기화로 바뀌는 내용

동기화하면 원격 프롬프트, 설정, 도구 값이 미리보기에 표시된 저장소 관리 값을 대체합니다. 계정과 그림 선택은 로컬에 유지됩니다. 원본 저장소에서 에이전트가 사라지면 저장소 연결만 해제되고 일반 로컬 에이전트로 남습니다. 소스를 제거해도 같은 방식으로 처리되며, 해당 규칙 집합은 설치된 상태로 남습니다.

## 에이전트가 자신의 마지막 출력 읽기

사용자 지정 에이전트는 **Context sources**(컨텍스트 소스) 아래의 **Previous output**(이전 출력)을 켜서 비공개 JSON 컨텍스트 필드를 포함한 자신의 마지막 성공 출력을 읽을 수 있습니다. [기타 설정](custom-agents.md#other-settings)을 참고하세요.

<a id="allow-external-extensions"></a>

## 외부 확장 허용하기

서드파티 확장을 가져오려면 두 곳에서 허용해야 합니다. `.env`의 `ENABLE_EXTERNAL_EXTENSIONS=true`는 호스트 운영자의 허가이고, **Settings → Advanced → Danger zone** 아래의 **Allow third-party extension imports**(서드파티 확장 가져오기 허용)는 사용자의 동의입니다. 그러면 **Settings → Addons**(설정 → 애드온) 아래에 **External extensions**(외부 확장) 섹션이 나타납니다. 단계별 방법, 파일 형식, **Full page access**(전체 페이지 접근)의 위험은 [서드파티 가져오기 허용하기](../extending/personal-extensions.md#allow-third-party-imports)를 참고하세요.

## 관련 가이드

- [에이전트: 채팅을 돕는 AI 도우미](agents-overview.md)
- [사용자 지정 에이전트 만들기](custom-agents.md)
- [개인 확장](../extending/personal-extensions.md)
- [서버 설정 참고 문서](../CONFIGURATION.md#privileged-apis-admin_secret)
