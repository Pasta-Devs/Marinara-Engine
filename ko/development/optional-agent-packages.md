# 선택 설치 에이전트 및 기능 패키지

상태: v2.3.0 개발 주기에 이슈 #3612로 구현되었습니다. 현재 Capability API는 `packages/shared/src/schemas/capability-package.schema.ts`의 `supportedCapabilityApi` 상수입니다(이 문장을 확인했을 때는 1.885). 아래 버전별 섹션은 번호순으로 정렬되어 있지 않습니다.

## 목표

Marinara Engine의 기본 배포본은 선택 설치 에이전트와 기능 구현을 함께 컴파일하거나 배포하지 않습니다. 새로 설치한 환경은 선택 설치 패키지가 하나도 없는 상태로 시작합니다. 업그레이드할 때는 이 패키지 체계가 도입되기 전부터 쓸 수 있던 기능이 그대로 유지됩니다.

공식 카탈로그, 패키지 소스, 재현 가능한 아티팩트, 검증 스크립트, 기여 워크플로는 [Pasta-Devs/Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents)에 있습니다. 설치된 아티팩트는 설정된 Marinara 데이터 폴더 아래에 저장하므로 앱을 업데이트해도 덮어쓰지 않습니다.

## 패키지 모델

에이전트 패키지 하나는 선언형 에이전트를 하나 이상 제공할 수 있고, 신뢰된 실행 코드 기능을 함께 담을 수도 있습니다:

- 라우트, 수명 주기 훅, 프롬프트 제공, 결과 처리, 저장소 마이그레이션을 담당하는 서버 진입점;
- 패널, 채팅 화면, 설정 섹션, 설정 마법사 선택지, 실행 중 표시, 전체 Game mode 화면을 담당하는 클라이언트 진입점;
- 공유 JSON 스키마와 안정적인 통신 규약;
- 패키지가 소유하는 리소스, 문서, Professor Mari 지식 조각.

패키지는 버전이 매겨진 Marinara Capability API를 대상으로 만듭니다. 엔진의 비공개 소스 경로를 가져다 쓰면 안 됩니다.

클라이언트 진입점은 엔진 페이지의 Content Security Policy(콘텐츠 보안 정책) 아래에서 실행됩니다. 이 정책은 WebAssembly를 컴파일하고 실행하는 것은 허용하지만 `eval()`과 `new Function()`은 거부합니다. WebAssembly를 쓰는 패키지는 Capability API 1.861을 선언합니다. 이전 엔진은 WebAssembly를 거부하기 때문입니다.

클라이언트 기능 요소는 `lang`, `dir` 속성과 `capabilityProps.localization` 객체를 통해 엔진이 선택한 UI
언어를 전달받습니다. 패키지가 소유한 인터페이스는 자체 언어 파일을 유지하고, 없으면 패키지에 포함된 영어로
대체합니다. 엔진은 패키지의 프롬프트나 패키지가 정한 기계용 값을 번역하지 않습니다. 언어를 바꿀 때는 기존
`marinara-capability-props` 이벤트를 그대로 재사용하므로, 설치된 인터페이스는 엔진을 다시 시작하지 않아도 다시 그려집니다.

### 공유 연결 선택기

클라이언트 기능 요소는 `capabilityProps.ui.pickConnection(options)`도 전달받습니다. 이 함수는 엔진의
검색 가능한 저장 모델 선택기를 열며, `chat`, `image`, `video`, `audio`, `decision`, `all` 중 하나로
걸러집니다. 모델은 계정별로 묶인 채 표시되고, 고를 수 없는 항목은 그 상태를 설명합니다.

결과는 명시적인 선택(`{ status: "selected", value }`, 여기서 `null`은 호출한 쪽이 물려받은 선택이나
기본 선택을 뜻합니다)과 취소(`{ status: "cancelled" }`)를 구분합니다. 선택기를 열거나 사용해도 패키지
설정이 저장되거나, 채팅이 바뀌거나, 전역 기본값이 바뀌지 않습니다. 선택한 뒤의 이런 작업은 패키지가
맡습니다. 이전 엔진에는 이 선택적 UI 메서드가 없을 수 있으므로 기능 감지로 확인하세요.

공개 TypeScript 타입, 필터의 의미, 수명 주기, 엔진 컴포넌트 사용법은
[공유 선택기 API와 패키지 예시](../../packages/shared/CONNECTION_PICKER.md)를 참고하세요. 패키지는 엔진의
비공개 React 컴포넌트를 가져다 쓰거나, 연결 목록을 보여 주려고 별도의 선택기를 만들면 안 됩니다.

### 전달 및 캐싱

설치된 패키지 파일은 매니페스트의 파일별 SHA-256 해시에서 파생된 강력한 검증자와 함께 제공됩니다. Engine은 읽을 때마다 같은 값으로 바이트를 다시 검증합니다. 클라이언트 번들(`/api/capability-packages/<id>/client`)과 모든 패키지 자산은 항상 재검증됩니다(`no-cache`와 `ETag`). 변경되지 않은 파일은 다시 다운로드하지 않고 `304 Not Modified`로 응답하며, 다시 게시된 파일은 즉시 반영됩니다. 어떤 항목도 `immutable`로 제공되지 않습니다. 설치 정책상 같은 버전을 다른 바이트로 다시 게시할 수 있으므로 패키지 URL은 콘텐츠 주소가 아닙니다.

Capability API 1.1에서는 서버 활성화 컨텍스트에 범용 런타임 파사드가
추가되었습니다. 패키지는 비공개 로거나 런타임 설정 모듈을 가져오지
않고도 에이전트 디버그 상태를 읽고 엔진의 Pino 로거로 기록할 수
있으며, 디버그 모드를 명시적으로 덮어쓸 수도 있습니다. 파사드는
엔진 내부 객체가 아니라 동작만 노출합니다.

Capability API 1.2에서는 트랜잭션 범위의 채팅/메시지 작업, 좁은 범위의
채팅 메타데이터 쓰기와 로어 항목 존재 확인 읽기, 공간 스냅샷 호환
저장소가 추가되었습니다. 패키지는 엔진 트랜잭션 안에서 도메인 변경을
검증하고, 데이터베이스 핸들이나 테이블 객체를 받지 않고도 소유자
메시지, 스와이프, 공간 스냅샷과 함께 메타데이터를 원자적으로 커밋할
수 있습니다. 롤백과 과거 저장 형식 호환은 엔진이 맡고, 검증과 도메인
정책은 패키지가 맡습니다. 같은 API로 정규화된 채팅 및 캐릭터 레코드,
조건에 맞는 로어 항목 선택, JSON 형태의 응답 파싱, 해석이 끝난 언어
모델 호출도 사용할 수 있습니다. 연결 자격 증명, 제공자 구현, 데이터베이스
핸들, 저장소 객체는 엔진 전용으로 남습니다.

### 호스트 클라이언트 네임스페이스

Engine은 자체 클라이언트 상태와 라이브러리를 소유하며, 에이전트 패키지 클라이언트는 사본을 번들에 넣지 않고 이를 그대로 사용합니다. 번들에 넣은 사본은 자기만의 상태를 따로 가집니다. UI 설정 스토어를 번들에 넣은 패키지 클라이언트는 불러올 때마다 그 스토어의 오래된 버전으로 Engine 설정을 덮어썼고(Pasta-Devs/Marinara-Agents#1478), 번들에 넣은 채팅 스토어는 저마다 페이지를 불러올 때 열려 있던 채팅을 계속 가리키고 있었습니다.

Engine은 첫 패키지 클라이언트를 가져오기 전에 전역 변수 하나를 정의합니다.

```ts
globalThis.__MARINARA_HOST__ = {
  version: 1,
  capabilityApi,
  stores,
  services,
  modules,
  queryClient,
  components,
  data,
  api,
};
```

이 속성은 쓰기도 재정의도 할 수 없으며, 네임스페이스와 그 안의 `stores`, `services`, `modules`, `components`, `data` 객체는 동결되어 있습니다. 패키지 로더(`useCapabilityClientModules`)는 패키지 클라이언트를 가져오기 전에 `import()`로 `lib/marinara-host.ts`를 불러오고 `ensureMarinaraHost()`를 기다리므로, 패키지 모듈이 평가될 때는 네임스페이스가 이미 완성되어 있습니다. 패키지 클라이언트가 없는 Engine은 이 파일을 아예 불러오지 않습니다. 이 파일을 불러오지 못하면(예: 업데이트 뒤에 남은 오래된 청크) 각 패키지는 기존의 로드 오류를 표시하고, Engine의 나머지 부분은 계속 동작합니다. TypeScript 타입은 `packages/client/src/lib/marinara-host-contract.ts`의 `MarinaraHostV1`이며, 이 페이지의 목록도 같은 파일에 함께 있습니다. 패키지 빌드는 Engine 소스를 가져오지 않고, 이에 맞는 구조적 타입을 직접 선언합니다.

| 멤버 | 값 |
| --- | --- |
| `version` | `1`. 네임스페이스가 기존 버전과 호환되지 않게 바뀔 때만 바뀝니다. |
| `capabilityApi` | Engine의 `supportedCapabilityApi`입니다. 예: `{ major: 1, minor: 341 }`. |
| `stores` | 실제로 동작 중인 zustand 스토어 `ui`, `chat`, `agent`, `sidecar`, `dialog`, `gallery`, `encounter`, `gameState`, `backfill`입니다. `chat`에는 대기 중인 공간 전환 슬라이스가 포함됩니다. |
| `services.tts` | `lib/tts-service.ts` 모듈(`ttsService`, `playWhenAvailable`, ...)입니다. |
| `services.audio` | Capability API 1.381부터 제공하는 `lib/audio-service.ts` 모듈입니다. 독립적인 음악/효과음 플레이어, 공유 에셋 매니페스트, 기본 음악 선택을 제공하며, 1.857부터는 패키지가 제공하는 음악 소스도 등록합니다. [패키지 오디오](#package-audio)를 참고하세요. |
| `services.dialogs` | `lib/app-dialogs.ts` 모듈(`showAlertDialog`, `showConfirmDialog`, `showPromptDialog`, `showChoiceDialog`)입니다. |
| `services.imageDownloads` | Capability API 1.385부터 갤러리의 기존 도우미 함수 `downloadUrlToDevice`, `shouldUseIosImageShare`, `prepareImageSave`, `savePreparedImageToDevice`를 제공합니다. |
| `modules` | 베어 지정자를 키로 하는 라이브러리 모듈입니다(아래 참고). |
| `queryClient` | Engine이 렌더링에 쓰는 단 하나의 React Query `QueryClient`입니다. |
| `components.Modal` | 오버레이 순서, Escape 키와 뒤로 가기 버튼 처리를 갖춘 Engine의 `Modal`입니다. |
| `components.Switch`, `components.Checkbox` | Capability API 1.830부터 Engine의 공용 스위치와 체크박스를 써서 패키지 모양을 호스트에 맞출 수 있습니다. |
| `components.Spinner` | Capability API 1.830부터 쓰는 Engine의 공용 로딩 링입니다. 스크린 리더에서 숨겨지며 `label`을 전달하면 상태 영역이 됩니다. |
| `components.Tabs` | Capability API 1.832부터 쓰는 Engine의 공용 탭 막대입니다. `variant="pill"`은 보기를 전환하는 분할 막대이고, `variant="underline"`은 시트나 대화 상자 안의 구역에 쓰는 텍스트 탭입니다. 방향키, Home, End로 탭 사이를 이동합니다. |
| `components.SearchInput` | Capability API 1.832부터 쓰는 Engine의 검색 필드입니다. `value`, `onChange`와 스크린 리더용 `label`을 전달하세요. 지우기 버튼이 있으며 Escape는 먼저 텍스트를 지웁니다. `resultCount`는 "4 found"를, `busy`는 스피너를 표시합니다. `size="compact"`는 공간이 좁은 도구 모음에 맞으며, `slashShortcut`을 쓰면 "/"로 필드에 포커스를 줄 수 있습니다. |
| `components.showConfirmDialog` | Capability API 1.830부터 쓰는 Engine의 확인 대화 상자입니다. `services.dialogs.showConfirmDialog`와 같은 함수입니다. |
| `components.Select` | Capability API 1.831부터 쓰는 Engine의 드롭다운입니다. `value`(문자열 또는 `null`), `options`(`{ value, label, description?, icon?, group?, disabledReason? }`), `onChange(next)` 및 `label`을 전달하세요. `placeholder`, `disabled`, `id`, `title`, `aria-describedby`, `className`, `searchable`과 `buttonRef`는 선택 사항입니다. 데스크톱에서는 팝오버, 휴대폰에서는 시트가 열리며, 선택지가 8개 이상이면 검색할 수 있습니다. 기본 `<select>` 대신 사용하세요. |
| `components.Popover` | Capability API 1.836부터 쓰는 Engine의 기준 요소에 연결된 레이어입니다. `open`, `onClose`, `anchorRef`와 내용을 전달하세요. `side`(`top` / `bottom`), `align`(`start` / `center` / `end`), `gap`, `matchAnchorWidth`, `role`, `className`, `dismiss`(예: `{ outsideClick: false }`)는 선택 사항입니다. 공간이 없으면 방향을 뒤집고 창 안에 머무릅니다. Escape, 바깥쪽 누르기, 뒤로 가기로 맨 위 레이어부터 닫히므로, 대화 상자 안의 팝오버는 대화 상자보다 먼저 닫힙니다. |
| `components.CharacterSelect` | Capability API 1.848부터 쓰는 Engine의 공용 캐릭터 및 페르소나 선택기입니다(`kind`: `"character"` 또는 `"persona"`, `multiple`, `variant`, `value`, `onChange`, `exclude`, `allowNone`. `variant: "controlled"`는 트리거가 없고 `open`, `onOpenChange`, `anchorRef`를 받습니다). 데스크톱에서는 검색 가능한 팝오버, 휴대폰에서는 하단 시트가 열리며 아바타와 칩이 표시됩니다. |
| `components.LorebookPickerField`, `components.LorebookListField`, `components.LorebookPickerWindow` | Capability API 1.848부터 쓰는 Engine의 공용 단일·다중 로어북 검색 선택기입니다(폴더 `"Add all"`과 저장된 로어북 세트를 지원합니다). |
| `components.PickerField`, `components.PickerListField`, `components.PickerListWindow` | Capability API 1.848부터 쓰는 `LorebookPickerField` / `LorebookListField` 아래의 범용 검색 선택기입니다. 폴더가 있거나 사용자 지정된 모든 항목 목록에 쓸 수 있습니다. |
| `components.FloatingWindow` | Capability API 1.848부터 쓰는 Engine의 공용 떠 있는 창입니다(`id`, `title`, `closeLabel`, `getDefaultLayout`, `children`). 이동, 크기 조절, 고정, 잠금, 최소화 버블, 팝아웃을 지원합니다. |
| `components.HelpTooltip` | Capability API 1.851부터 쓰는 Engine의 `?` 도움말 아이콘입니다(`text`, 선택 사항으로 `label`, `ariaLabel`, `side`, `wide`, `icon`). 마우스를 올리거나 탭하면 도움말이 표시되며 한 번에 하나만 열립니다. |
| `components.ContextMenu` | Capability API 1.859부터 쓰는 Engine의 공용 마우스 오른쪽 버튼 메뉴입니다(`x`, `y`, `items`, `onClose`, 선택 사항으로 `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside`, `targetDocument`). 뷰포트 안에 머물도록 위치를 조정하며 `dividerBefore` 섹션 구분선, 키보드 탐색, 모바일 하단 시트 레이아웃을 지원합니다. |
| `data.emojiCatalog` | `lib/emoji-catalog.generated.ts` 모듈입니다. |
| `api` | `lib/api-client.ts` 모듈(`api`, `ApiError`, `getApiErrorMessage`, ...)입니다. 이 모듈의 `api.post`는 턴제 게임에서 수를 두거나 기권해 결과가 저장되면 채팅의 메시지도 새로 고칩니다. |

패키지는 멤버를 확인한 뒤에만 읽습니다. 예를 들면
`const host = globalThis.__MARINARA_HOST__; if (host?.version === 1 && typeof host.stores?.ui?.getState === "function")`처럼 확인합니다.
이미지를 다운로드할 때는 `shouldUseIosImageShare()`로 갤러리와 같은 플랫폼 정책을 따르세요. iPhone에서는 저장 동작 전에 `prepareImageSave(url, filename)`로 이미지를 준비한 다음, 그 동작에서 직접 `savePreparedImageToDevice(prepared)`를 호출하세요. 공유 취소는 오류 표시 없이 처리하며, 공유 실패를 WebKit 다운로드 미리보기로 대체하지 않습니다. 다른 플랫폼은 `downloadUrlToDevice`를 사용합니다. 이 함수들은 Engine 서버가 Docker에서 실행되더라도 클라이언트 기기에 저장합니다.
네임스페이스에는 멤버가 추가되기만 합니다. 새 멤버는 새 Capability API 마이너 버전과 함께 추가되며, 그 멤버가 필요한 패키지는 해당 마이너 버전을 요구합니다. 네임스페이스에 맞춰 빌드한 패키지는 네임스페이스를 추가한 Capability API 버전을 요구하므로, 오래된 Engine은 이런 패키지를 설치하지 않고 이미 있는 버전을 유지합니다. 그래도 멤버가 없으면, 패키지는 상태를 가진 Engine 서비스의 번들 사본으로 절대 대체하지 않습니다. `ui`와 `chat` 스토어는 절대 쓰지 않는 읽기 전용 사본이 되고, 나머지 멤버는 모두 이 기능에 더 새로운 Marinara Engine이 필요하다고 알립니다.

**호스트 모듈.** `modules[specifier]`는 완전한 모듈 네임스페이스이며, 라이브러리에 `default`가 있으면 그것도 포함합니다. 클라이언트 계약의 `MARINARA_HOST_MODULE_IMPORTS`는 각 공개 슬롯을 해당 슬롯이 가져오는 의존성에 매핑합니다. 대부분은 같은 이름으로 매핑됩니다. 안정적인 `framer-motion` 슬롯은 `framer-motion-v13`(Motion 13.5.1을 정확히 지정한 npm 별칭)에 매핑되며, 선택적으로 사용하는 `motion/react` 슬롯은 Engine의 기본 `framer-motion` 14 의존성에 매핑됩니다. 패키지 도구는 내보내기 목록과 TypeScript 경로 모두에 이 매핑을 사용합니다. 공개 슬롯 이름이 실제 의존성 이름일 필요는 없습니다. 지정자는 `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `@tanstack/react-query`, `zustand`, `zustand/middleware`, `sonner`, `zod`, `i18next`, `react-i18next`, `framer-motion`, `motion/react`, `tailwind-merge`, `clsx`입니다. 패키지 빌드는 이 지정자를 네임스페이스를 읽는 shim으로 연결하므로, 패키지는 Engine의 단 하나뿐인 React로 렌더링하고 Engine의 React Query 캐시와 토스트를 공유합니다.

- 패키지는 `<Toaster>`를 렌더링하지 않고 `QueryClient`도 만들지 않습니다. `sonner`의 `toast`는 사용자가 정한 토스트 위치에 표시됩니다. 쿼리가 자체 옵션을 지정하지 않으면 Engine의 쿼리 기본값(30초 `staleTime`, 재시도 1회, 창 포커스 시 다시 가져오기 없음)이 적용되며, 패키지가 소유하는 새 쿼리 키는 패키지 ID로 시작합니다.
- 패키지는 `<I18nextProvider>` 안에서 `i18next.createInstance()`로 만든 자체 i18next 인스턴스를 유지합니다. Engine의 인스턴스를 바꿔 버리는 `initReactI18next`, `setI18n`, `setDefaults`는 절대 쓰지 않습니다. 호스트 컴포넌트는 그 안에서도 자체 라벨을 Engine의 인스턴스로 번역하며, 패키지가 자식으로 전달하는 요소는 패키지의 인스턴스를 유지합니다.
- `lucide-react`, `chess.js`, `scheduler`, `@marinara-engine/shared`는 호스트 모듈이 아닙니다. 패키지는 이 중 사용하는 부분을 번들에 넣습니다.
- 패키지는 다음 메이저 버전에 맞춰 빌드합니다. `react` 19, `react-dom` 19, `@tanstack/react-query` 5, `zustand` 5, `sonner` 2, `zod` 3, `i18next` 26, `react-i18next` 17, `framer-motion` 13, `motion` 14(`motion/react` 슬롯), `tailwind-merge` 3, `clsx` 2. 기존 공개 슬롯의 메이저 버전을 교체하려면 Capability API **메이저** 버전을 올려야 합니다. 별도의 슬롯을 추가하는 것은 추가적 변경입니다. Capability API 1.377은 `framer-motion`을 변경하지 않고 `motion/react`를 추가합니다. `scripts/regressions/marinara-host-namespace.regression.ts`는 각 슬롯에 매핑된 의존성과 메이저 버전을 고정합니다.
- Engine 자체 데이터는 네이티브 Zod 4로 검증합니다. 기존 패키지는 명시적인 호환성 의존성인 `zod-v3`를 통해 클라이언트의 `zod` 슬롯과 패키지 서버 가져오기 모두에서 Zod 3를 계속 사용합니다. 기존 레코드, 기본값, 모듈 내보내기를 보존하기 위한 것입니다. 이 별칭에는 컬렉션 처리 범위를 제한하는 검토된 보안 수정이 `patches/zod@3.25.76.patch`로 백포트되어 있으며, 수정되지 않은 Zod 3가 아닙니다. 기존 패키지의 검증기는 문서에 명시된 이 보안 수정을 제외하면 Zod 3의 동작을 유지합니다. 코어를 업그레이드해도 Zod 4의 다른 검증 변경 사항이 이 검증기들에 적용되지는 않습니다.
- 이미 설치된 패키지는 전체 Motion 13 네임스페이스를 유지하며 다시 빌드할 필요가 없습니다. Motion 14를 선택하는 패키지는 호스트 shim을 통해 `motion/react`를 가져오고 Capability API 1.377 이상을 선언합니다. 이전 호스트는 Motion 13으로 몰래 대체하는 대신 해당 선언을 거부합니다. 각 애니메이션 트리에서는 하나의 버전만 사용하세요. `AnimatePresence`, `MotionConfig`, `LayoutGroup`, Motion 값과 그 소비자는 같은 슬롯에서 가져와야 합니다. 두 버전의 컨텍스트는 서로 다르며 컨텍스트 브리지는 제공하지 않습니다. 패키지 뷰는 자체 React 루트를 마운트하고, 호스트의 `Modal`은 CSS 애니메이션을 사용합니다. 버전 경계를 넘어 레이아웃이나 프레즌스를 공유할 수 있다고 기대하지 마세요.

**패키지가 읽는 스토어 필드.** 현재 게시된 패키지는 다음 필드를 읽습니다. Engine은 이 필드를 모두 유지하며, 하나라도 없애거나 이름을 바꾸려면 Capability API 메이저 버전이 필요합니다(`MARINARA_HOST_STORE_FIELDS`가 `Pick<>`으로 고정합니다).

| 스토어 | 필드 |
| --- | --- |
| `ui` | `achievementsEnabled`, `debugMode`, `includeReasoningInExports`, `enableStreaming`, `userStatus`, `enterToSendConvo`, `conversationCallVoiceVolume`, `conversationCallVoiceMuted`, `setConversationCallVoiceVolume`, `setConversationCallVoiceMuted`, `conversationTimeZone`, `noodleNavigation`, `setNoodleNavigation`, `noodleSelectedPersonaId`, `setNoodleSelectedPersonaId`, `reviewImagePromptsBeforeSend`, `musicPlayerEnabled`, `musicPlayerSource`, `sidebarOpen`, `setSidebarOpen`, `chatBackground`, `setChatBackground`, `characterDetailId`, `lorebookDetailId`, `presetDetailId`, `connectionDetailId`, `agentDetailId`, `toolDetailId`, `personaDetailId`, `regexDetailId`, `characterLibraryOpen`, `botBrowserOpen`, `gameAssetsBrowserOpen`, `modal`, `rightPanelOpen`, `closeModal`, `closeRightPanel`, `closeBotBrowser`, `closeAllDetails` |
| `chat` | `activeChatId`, `activeChat`, `isStreaming`, `streamingChatId`, `abortControllers`, `reset`, `pendingSpatialTransitions`, `setPendingSpatialTransition`, `clearPendingSpatialTransition`, `setPendingSpatialTransitionStatus` |
| `agent` | `setYoutubePlay`, `setPackageActivity`, `reset` |
| `sidecar` | `modelDownloaded`, `modelDisplayName`, `fetchStatus` |
| `dialog` | `dialog`, `openDialog`, `closeDialog` |
| `gallery` | `pinImage`, `pinVideo` |
| `encounter` | `reset` |
| `gameState` | `current`, `setGameState`, `reset` |
| `backfill` | `resetBackfill` |

**Engine이 소유하는 브라우저 저장소.** 패키지는 다음 키를 읽을 수는 있지만 절대 쓰거나 지우지 않습니다. `marinara-engine-ui`, `marinara-engine-ui:host`, `marinara-active-chat-id`, `marinara-input-drafts`(로컬 저장소와 세션 저장소), `marinara-pending-spatial-transitions`, `marinara-pinned-gallery-images`, `marinara_sidecar_prompted`. IndexedDB 데이터베이스 `marinara-tts-audio-cache`도 절대 열지 않습니다. 설정을 바꾸려면 패키지는 스토어의 액션을 호출합니다. 예를 들어 `host.stores.ui.getState().setConversationCallVoiceMuted(true)`를 호출하면 Engine이 그 설정을 저장합니다.

**앱 대화 상자.** Engine은 알림, 확인, 입력, 선택 대화 상자를 가장 위의 레이어인 명령 바의 레이어에 렌더링합니다. 그래서 패키지가 연 대화 상자는 패키지 자체 오버레이 위에 표시되고 포커스를 가져갑니다.

**네임스페이스 이전의 패키지 빌드.** 이런 빌드는 버전 74인 UI 스토어 사본을 자체 번들에 넣고 있으며, 그 사본이 아는 설정만으로 `marinara-engine-ui`를 덮어씁니다. Engine은 쓸 때마다 호스트 전용 사본인 `marinara-engine-ui:host`에도 저장하고, 불러올 때 그 사본이 현재 버전이면 자기 버전보다 오래된 저장 데이터는 무시합니다. Engine은 클래식 JSX 런타임을 쓰는 설치된 번들을 위해 여전히 `globalThis.React`와 `globalThis.ReactDOM`을 설정합니다.

### Capability API 1.7의 채팅 분기

Capability API 1.7에서는 `CapabilityChatRecord`에 정규화된 분기 메타데이터가 추가되었습니다:

```ts
branch: {
  title: string | null;
  parentChatId: string | null;
  parentMessageId: string | null;
  childMessageId: string | null;
} | null;
```

`title`은 저장된 분기 이름에서 앞뒤 공백을 다듬은 값입니다. 루트 채팅은 `null`을
반환합니다. 엔진이 만든 것으로 확인되는 분기는 바로 위 부모 채팅, 분기의 기준이 된
메시지, 복사된 자식 메시지를 알려 줍니다. 비어 있는 분기는 메시지 앵커가 null입니다.
예전 방식의 분기, 형식이 깨진 메타데이터, 관계를 알 수 없는 상태로 가져온 그룹 형제
채팅은 계보 필드가 모두 null입니다. 엔진은 과거의 관계를 추론하지 않습니다. 범용
내보내기/가져오기에서는 부모 ID와 메시지 ID를 제외합니다. ID는 설치 환경마다 달라지기
때문입니다. 부모를 삭제해도 자식의 계보 정보는 그대로 남습니다.

### Capability API 1.8의 Game Experience

Capability API 1.8에서는 패키지가 제공하는 Game Experience, Game 턴별 프롬프트 컨텍스트, 리소스 쓰기가 추가됩니다.

패키지는 내장 Game mode의 부가 기능이 아니라 Game mode 전체를 제공할 수 있습니다. `game-surface` 슬롯을 선언하고 게임을 만들 때 설정 마법사의 Experiences 블록에서 선택합니다. 선택은 게임에 기록되어 전체 수명 동안 고정되므로 플레이 도중 Experience가 켜지거나 꺼지지 않습니다. 표면은 공용 내레이션 위에 자체 HUD, 메뉴, 전투를 그리고 어떤 내장 시스템을 대체하는지 선언합니다. 선언하지 않은 항목은 내장 상태를 유지하므로 Experience는 실제로 구현하는 항목만 제외합니다. 선택적 `contributions.gameSurface.surfaceClass`는 표면이 마운트된 동안 Engine이 게임 영역에 적용할 클래스를 지정합니다. 패키지 스타일시트는 이를 통해 자체 요소 밖에서 렌더링되는 공용 인터페이스도 꾸밀 수 있습니다.

`prompt-context` 권한이 있는 패키지는 생성된 각 Game 턴의 시스템 프롬프트에 텍스트를 추가합니다. 활성 상태를 소유한 패키지는 모델의 이해를 플레이어가 보는 내용과 일치시킬 수 있습니다. 기여 요소는 대체하는 내장 게임 시스템도 선언할 수 있으며, Engine은 모델에게 해당 시스템을 조작하라고 지시하지 않습니다. 기여 요소는 턴마다 수집되며 필수가 아닙니다. 아무것도 반환하지 않으면 건너뛰고, 오류가 발생하거나 기한 안에 끝나지 않으면 기록 후 건너뛰며 생성에는 영향을 주지 않습니다.

리소스 파사드는 읽기와 함께 쓰기를 제공하므로 패키지 설정 흐름에서 플레이어 Persona와 연결된 로어북을 찾거나 만들 수 있습니다. 저장소, 검증, ID는 Engine이 유지하고 도메인 콘텐츠는 패키지가 유지합니다.

### Capability API 1.10의 패키지 자산

Capability API 1.10에서는 패키지 소유 정적 자산의 일반 전달 기능이 추가됩니다. 매니페스트는 패키지에 포함된 이미지(`png`/`webp`/`gif`/`jpg`/`jpeg`), JSON, 그리고 1.345부터는 오디오(`ogg`/`mp3`/`wav`) 파일을 최대 256개까지 허용하는 `contributions.assets.paths`를 선언할 수 있습니다. Engine은 브라우저 탭 아이콘과 같은 검증 체인을 사용해 `/api/capability-packages/<id>/assets/<path>`에서 자산을 제공합니다. 경로 제한, `files[]` 해시 포함 여부, 수동적 콘텐츠 유형 허용 목록, 읽기마다 무결성 재검증을 거칩니다. 스키마는 능동 문서 유형(SVG, HTML, 스크립트)을 거부합니다. 선언한 모든 경로는 `files[]`에서 해시로 고정되어야 하며, 패키지 내부 `manifest.json`은 선언해도 제공할 수 없습니다. `contributions.assets`를 선언하려면 `schemaVersion` 2와 `capabilityApi` 1.10 이상인 매니페스트가 필요합니다. v1 매니페스트에서는 선언할 수 없습니다. 자산은 항상 재검증됩니다. 클라이언트 번들처럼 매니페스트 해시 기반의 강력한 `ETag`를 가지며, 변경되지 않은 재검증에는 본문 없이 `304 Not Modified`로 응답합니다. 타일셋은 실제 바이트가 바뀔 때만 다시 다운로드됩니다. 응답은 의도적으로 `immutable`이 아닙니다. 같은 버전을 다른 바이트로 다시 게시할 수 있으므로 버전이 있는 URL도 콘텐츠 주소가 아닙니다. 덕분에 `game-surface` Experience는 그림을 클라이언트 번들에 인라인하지 않고 실제 파일로 포함할 수 있습니다.

이 규칙을 어긴 매니페스트는 설치 중 다음 메시지 중 하나와 함께 거부됩니다. "A declared package asset must be listed in the package file manifest", "contributions.assets requires schemaVersion 2 and capabilityApi 1.10 or newer", 다른 종류의 파일 경로에 대한 스키마 확장자 오류, 또는 대소문자만 달라 대소문자를 구분하지 않는 파일 시스템에서 하나로 충돌하는 파일명의 아카이브에 대한 "Package contains duplicate file" / "Package manifest declares files that collide on case-insensitive filesystems"입니다.

각 기능 요소에는 이 목적을 위한 자체 ID가 제공됩니다. `capabilityProps.packageId`와 `capabilityProps.packageVersion`이 `localization`과 함께 전달되므로 번들은 자산 URL을 `/api/capability-packages/<packageId>/assets/<path>`로 만들 수 있습니다. 선택적으로 `?v=<packageVersion>`을 사용하면 버전 변경 시 중간 캐시를 무효화할 수 있습니다. 설치 목록을 다시 가져오거나 자체 가져오기 URL을 분석할 필요가 없습니다.

### Capability API 1.11의 Experience 전투 인터페이스

Capability API 1.11에서는 `game-surface` 기능 속성에 전투 제어 속성이 추가됩니다. `combatActive`는 내장 전투 UI가 마운트되는 즉시 true가 됩니다. GM의 서사 장면 상태인 `chatMeta.gameActiveState`는 전환보다 늦을 수 있고 조우가 없어도 "combat"을 나타낼 수 있지만 이 속성에는 그런 문제가 없습니다. `combatStyle`은 적용된 스타일(`classic`, `tactical` 또는 1.878부터 `narrated`)을 전달합니다. `narrated` 게임에는 전투 UI가 없으므로 `combatActive`는 계속 false이고, 전투가 진행 중인지는 GM의 장면 상태가 알려 줍니다. 이때 `requestCombat()`은 조우 없이 전투를 시작합니다. `requestCombat()`은 수동 Start combat 버튼과 같은 과정으로 Engine에 조우 생성을 요청하지만, Experience 자체 인터페이스가 이미 의도를 표현했으므로 확인 대화 상자는 생략합니다. 조우 내용은 여전히 Engine 생성 과정에서 결정합니다. 패키지가 전투원이나 전투 상태를 직접 제공하는 방법은 의도적으로 없습니다. 전투는 Engine이 소유합니다.

`requestCombat()`은 ID가 안정적이고 패키지 경로에서 알림을 표시하지 않으며 Experience가 자체 피드백을 렌더링할 코드를 반환합니다. 성공은 `"started"`, 거부는 `"combat-active"`, `"pending"`(이미 생성 중), `"no-turn"`(GM이 아직 턴을 작성하지 않음), `"unavailable"`(종료된 세션 또는 리플레이)입니다. `combatPending`과 `combatError`는 생성 진행과 실패를 반영하므로 생성 실패 후 패키지가 `combatActive`를 계속 기다리지 않습니다. 1.7과 1.8에서 추가된 속성과 마찬가지로, 이전 버전을 선언하면 쓸 수 없는 1.10의 `contributions.assets`와 달리 이 속성은 선언한 `capabilityApi`와 관계없이 모든 `game-surface` 패키지에 전달됩니다. 1.11이라는 숫자는 추가된 시점만 나타냅니다. 필요한 패키지는 1.11을 선언하고 이전 Engine은 해당 패키지를 명확히 거부합니다.

### Capability API 1.12: 소유 Experience를 위한 공간 이벤트

Capability API 1.12에서는 게임을 소유한 Experience 패키지에도 공간 기능 이벤트가 전달됩니다. 이전에는 `marinara-capability-server-event` 창 이벤트에서 `hierarchical-maps`에만 전달되던 `spatial_transition_committed`, `spatial_transition_rejected`, 형식 없는 `spatial_context_refresh` 알림이 이제 채팅의 `gameExperienceId`를 `packageId`로 설정해 함께 전달됩니다. 이벤트별 페이로드는 다릅니다. 커밋 이벤트에는 `{ chatId, commandId, currentLocationId, definitionRevision, travel? }`, 거부 이벤트에는 이동이 일어나지 않았으므로 위치 필드가 없는 `{ chatId, commandId, code?, message? }`, 새로 고침 알림에는 `data: null`이 들어갑니다. `sendMessage`의 `pendingSpatialTransition` 인수로 이동 명령을 보낸 Experience는 이후 상태 읽기에서 결과를 추측하지 않고 호스트가 결과를 아는 즉시 이동을 확인하거나 지울 수 있습니다. 1.12는 World Maps에도 영향을 주던 공백을 해소합니다. 생성 중 스트리밍 전 소유자 턴 커밋과 독립 REST 커밋이라는 두 무음 HTTP 경로에서 거부된 전환은 이전에 이벤트를 전혀 만들지 않았습니다. 이제 두 경로 모두 확정적 근거, 즉 `already_applied` 이외의 `spatial_*` 오류 코드가 있을 때만 `spatial_transition_rejected`를 생성합니다. 성공한 커밋의 응답이 유실되었을 수 있는 네트워크 오류처럼 결론을 낼 수 없는 실패에서는 형식 없는 `spatial_context_refresh` 알림을 보냅니다. 수신자는 추측한 결과 대신 서버 상태와 다시 동기화할 수 있습니다. 커밋 이벤트의 `travel.mode`가 `"step_by_step"`이고 `complete: false`이면 이동이 계속되는 중입니다. 완료 이벤트까지 보류 상태를 유지하세요. 1.11과 마찬가지로 선언한 `capabilityApi`와 관계없이 이벤트가 전달됩니다. 패키지에 필요할 때만 1.12를 선언하세요.

### Capability API 1.13: 일시적 내레이션 접기

Capability API 1.13에서는 `game-surface` 패키지가 `setExperienceChrome`에 전달하는 chrome 선언에 `requestsCollapsedNarration`이 추가됩니다. 플래그가 true인 동안 Game mode 내레이션 상자는 얇은 핸들까지 접히므로 Experience가 컷신이나 전체 화면 연출에 화면을 넓게 쓸 수 있습니다.

이 플래그는 요청이지 저장되는 환경 설정이 아닙니다. 플레이어가 선택한 접기 설정은 기록되지 않으며 Experience가 활성 화면인 동안에만 플래그가 적용됩니다. 플래그를 제거하거나 활성 화면이 아니게 되면 상자는 플레이어가 선택한 상태로 돌아갑니다. 이것이 나중에 항상 다시 열린다는 보장입니다. 패키지가 접힌 상태를 영구 저장하는 방법은 의도적으로 없습니다.

Engine 안전 규칙이 요청보다 우선합니다. 플레이어의 텍스트 입력이 화면에 보이면, 세그먼트가 생기기 전 장면 시작 시점까지 포함해 상자가 강제로 펼쳐집니다. 이 입력은 턴을 진행하는 유일한 방법이므로 패키지가 숨길 수 있다면 플레이어를 영구적으로 막을 수 있습니다. 세그먼트 진행 컨트롤 위에서는 상자를 접을 수 있습니다. 이때 핸들은 화면에 남아 있고, 아직 읽을 서술이 있거나 장면 분석, 생성 또는 전투 생성 재시도가 대기 중이면 주의 표시를 올립니다. 요청 중 플레이어가 상자를 직접 펼치면 요청이 사라질 때까지 열린 상태를 유지합니다. 1.11과 1.12처럼 선언한 `capabilityApi`와 관계없이 필드가 적용됩니다. 1.13이라는 숫자는 필드가 추가된 시점만 나타내므로 필요한 패키지는 1.13을 선언합니다.

### Capability API 1.14: 트래커 화면과 에이전트 수명 주기

Capability API 1.14는 클라이언트 진입점이 있으며 활성 상태이고 사용 설정된 Roleplay 에이전트 패키지에 `contributions.slots` 값 두 개를 추가합니다.

- `roleplay-tracker`는 Roleplay HUD에 패키지의 `toolbar` 뷰를 마운트합니다. 속성에는 `chatId`, `chatMode`, `mobileCompact`, 호스트의 `toolbarButtonClass`, `onRerunTracker`, `trackerRetryBusy`, `lockMode`, `onToggleLockMode`가 있습니다. 콜백은 선택 사항이므로 존재하는지 확인한 뒤 사용하세요.
- `chat-activity`(Capability API 1.820)는 채팅의 Agent activity 패널에 패키지의 `activity` 뷰를 마운트합니다. [Capability API 1.820](#capability-api-1820-showing-a-package-in-agent-activity)을 참고하세요.
- `tracker-panel`은 기존 Tracker panel 안에 패키지의 `tracker` 뷰를 마운트하고 `chatId`, `chatMode`, `detached`를 받습니다. 두 번째 패널을 열지 말고 호스트 화면을 재사용하세요. 두 슬롯 모두 일반 기능 식별 정보와 현지화 속성을 받습니다.

프롬프트 컨텍스트 기여는 여전히 `api.registerPromptContext`로 등록하고 `prompt-context` 권한이 필요합니다. 요청에는 이제 `targetCharacterIds`, `personaId`, `placedAgentTypes`(호환성을 위해 선택 사항)가 있습니다. `placedAgentTypes`는 프리셋이 이미 배치한 에이전트 데이터 섹션을 알려 컨텍스트 중복을 피하게 합니다. 호스트는 각 기여의 패키지 식별 정보를 `packageBlocks`에 보관해 해당 에이전트 섹션에 패키지 텍스트를 배치합니다. 대상별 텍스트를 반환하는 기여자는 주어진 대상 캐릭터 ID를 존중해야 합니다. Capability API 1.849부터 `api.registerPromptContext(contributor, { timeoutMs })`는 기본값인 2초보다 긴 최대 5초까지의 제한 시간을 요청할 수 있습니다([Capability API 1.849](#capability-api-1849-lorebook-management-for-packages) 참고). 1.849부터 요청은 재생성이나 스와이프 시 교체 대상 메시지인 `regenerateMessageId`도 함께 전달합니다. Engine 자체의 로어북 스캔은 이 메시지와 그 이후의 메시지를 모두 제외하므로, 채팅을 읽는 기여자도 마찬가지로 제외해야 합니다. 또한 World Maps가 채팅에 추가되어 있고 그 지도가 채팅의 모드에 속하면 `currentLocation`(`locationId`, 브레드크럼 `path`, 연결된 `lorebookEntryIds`)도 전달합니다. 로어북을 점유하는 패키지는 연결된 이 항목들도 직접 주입해야 합니다. 점유하면 Engine의 스캔에서도 그 항목들을 건너뛰기 때문입니다. Peek prompt의 실시간 미리보기와 드라이런도 `preview: true`를 붙여 기여자를 호출합니다. 같은 텍스트를 반환하되 아무것도 기록하지 마세요.

서버 진입점은 `api.registerService("agent-runtime:<package-id>", service)`로 자체 후처리 수명 주기 서비스를 등록할 수도 있습니다. `agent-runtime` 권한이 필요하며 다른 패키지 ID로 등록하면 거부됩니다. 선택적 훅은 다음과 같습니다.

```ts
const cleanup = api.registerService(`agent-runtime:${packageId}`, {
  prepareContext({ agent, context }) {
    // Return small, JSON-serializable context for this agent, or nothing.
    return { chatId: context.chatId };
  },
  finalizeResult({ agent, context, preparedContext, result }) {
    // Validate or enrich the result before the host publishes/applies it.
    return result;
  },
});
// Return cleanup from activate(), or include it in the activation cleanup.
```

`prepareContext`는 후처리 전에 실행됩니다. null이 아닌 결과는 해당 에이전트에 한정되고 직렬화된 런타임 컨텍스트로 프롬프트에 포함됩니다. `finalizeResult`는 그 값과 생성 결과를 받아 `AgentResult`를 반환합니다. 생성 및 수동 재시도 경로는 최종 처리가 끝날 때까지 결과 게시를 미룹니다. 비동기 훅의 기한은 각각 2초입니다. 준비 실패는 기록하고 건너뛰지만, 최종 처리 실패는 검증되지 않은 출력을 적용하지 않고 결과를 실패로 바꿉니다. 짧은 호스트 수명 주기 훅이므로 느린 모델 호출을 추가할 곳이 아닙니다.

이 추가 기능에는 필드별 1.14 버전 검사가 없습니다. 패키지는 선택적 속성을 감지하고 오래된 Engine에서 기능을 축소할 수 있지만, 슬롯, 배치 또는 수명 주기 동작이 필수라면 v2 매니페스트에 `capabilityApi: { major: 1, minor: 14 }`를 선언하여 오래된 Engine이 설치를 명확하게 거부하게 해야 합니다.

### Capability API 1.15: 현재 임베딩 설정

`api.runtime.resolveEmbeddings()`는 패키지의 현재 에이전트 연결 설정을 사용하는 새 `Promise<CapabilityEmbeddingHost>`를 반환합니다. 임베딩 작업을 시작할 때 호출하세요. `api.runtime.embeddings`는 활성화 시점의 스냅샷이므로 캐시하면 재활성화 전에는 이후 연결 변경을 따르지 않습니다.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const vectors = await embeddings.embed(texts, signal);
// Store/compare embeddings.spaceId with persisted vectors; do not mix embedding spaces.
```

반환한 호스트에는 `spaceId`, `label`, `embed(texts, signal?, inputType?)`가 있습니다. 입력 유형은 Capability API 1.68을 참고하세요. 설정된 임베딩 소스를 사용하며, 소스가 없거나 설정 해석이 실패하면 내장 로컬 MiniLM 임베더로 대체합니다. `embed`는 `null`을 반환할 수 있습니다. 빈 배치, 128개 초과 텍스트, 합계 200,000자 초과는 거부됩니다. 새 호스트가 기존 벡터를 다시 임베딩하지는 않으므로 패키지는 저장된 벡터와 비교하기 전에 `spaceId` 변경을 처리해야 합니다.

현재 Engine은 패키지가 선언한 API 버전과 관계없이 이 메서드를 공개합니다. 연결 변경 추적이 필수면 API 1.15를 선언하세요. 오래된 Engine을 의도적으로 지원하는 패키지는 `typeof api.runtime.resolveEmbeddings === "function"`을 확인하고, 활성화 시점에 고정된다는 한계를 받아들여 `api.runtime.embeddings`로 대체할 수 있습니다.

### Capability API 1.16: 패키지가 선언하는 Game Master 동사

Capability API 1.16은 Experience 패키지가 이름 붙은 Game Master 행동, 즉 동사의 짧고 닫힌 목록을 선언하게 합니다. Engine이 GM 형식 안내에 표시하고 완성된 서술에서 다시 읽어 패키지 대신 실행합니다. 이 과정에는 패키지 서버 코드가 전혀 실행되지 않으므로 `agents`와 `client` 진입점만 있는 `game-surface` Experience도 GM이 문장으로 세계를 바꾸게 할 수 있습니다.

스키마, 예약 이름과 키 소유권 규칙, 테이블 읽기, 프롬프트 표시, 실행기까지 모두 작동합니다. 테이블을 제공하고 `chat-write`를 가진 패키지는 연결된 채팅의 매 Game 턴 안내에 동사를 표시하며 GM이 쓰면 실행합니다. 패키지에 연결되지 않은 채팅이나 테이블을 선언하지 않은 패키지는 동사를 하나도 해석하지 않으며 턴은 이 기능 이전과 바이트 단위로 같습니다.

테이블은 `gm-verbs.json`으로 선언하고 다른 자산처럼 `contributions.assets.paths`에 넣어 `files[]`로 해시를 고정합니다. 예약 파일명으로 찾는 것은 새 규약입니다. Engine은 패키지 파이프라인의 다른 모든 파일을 매니페스트에 선언된 경로(`entrypoints`, 아이콘 경로, 에셋 경로)로 찾으며, 파일 내용으로 찾지는 않습니다. 테이블을 에셋으로 제공하면 두 가지 결과가 따릅니다. `files[]`에만 넣고 `contributions.assets.paths`에서 빠뜨리면 설치와 카탈로그 빌드 모두 조용히 통과하고 진단 없이 동사가 없는 패키지가 됩니다. 또한 자산 경로에는 특권 접근 검사가 없어 선언한 자산은 `/api/capability-packages/<id>/assets/gm-verbs.json`에서 보호 없이 제공되므로 민감한 내용을 담아서는 안 됩니다. 1.11~1.13처럼 버전 선언이 필수는 아닙니다. 오래된 Engine은 일반 JSON 에셋으로 보고 무시하므로 테이블을 제공하면서도 이전 Engine에 설치할 수 있습니다. 동사 실행이 필수일 때만 `capabilityApi` 1.16을 선언하세요. 선언하면 1.16보다 오래된 모든 Engine이 설치를 거부합니다.

문서는 `{ "schemaVersion": 1, "verbs": [ … ] }`이며 동사 1~16개를 담습니다. Engine은 동사를 엄격하게 검증하므로 알 수 없는 키가 있으면 그 키를 무시하는 대신 동사를 거부합니다. 다만 `schemaVersion`, `verbs` 옆의 알 수 없는 필드는 의도적으로 다르게 처리합니다. Engine의 읽기는 이를 제거하여 더 새 Engine용 테이블에서도 이해하는 동사는 얻습니다. 작성 도구가 검증할 공유 문서 스키마는 엄격하게 거부합니다. 따라서 작성 중 스키마 검증이 Engine 런타임보다 엄격하며, 테이블을 작성할 때 도움이 됩니다.

```json
{
  "schemaVersion": 1,
  "verbs": [
    {
      "name": "weather",
      "description": "Set the sky when the weather visibly changes.",
      "effect": "state",
      "metadataKey": "pixelforgeWeather",
      "args": [
        { "name": "word", "type": "string", "enum": ["fair", "overcast", "rain", "storm", "snow"] },
        { "name": "intensity", "type": "string", "enum": ["light", "heavy"], "optional": true }
      ]
    }
  ]
}
```

동사 이름은 최대 32자의 `[a-z][a-z0-9_]*`이며 Engine 자체 GM 대괄호 태그를 쓸 수 없습니다. 안내는 `[Note:`, `[Book:`처럼 대문자로 쓰지만 파싱 정규식은 대소문자를 구별하지 않아 소문자 `note`도 일지 태그를 대신하게 됩니다. 따라서 이 검사는 대소문자를 구별하지 않습니다. 예약 집합은 GM과 파티 안내의 모든 분기가 표시할 수 있는 태그와 완성된 턴에서 읽는 Engine의 다섯 서술 파서에서 도출합니다. 클라이언트 태그 파서와 서술 포매터, 서버 세그먼트 편집기, 사이드카 장면 분석기, 생성 경로의 대사 재작성기입니다. 파서는 안내에 표시되는 것보다 더 많은 태그를 인식하며 대사 토큰 `main`, `side`, `extra`, `action`, `thought`, `whisper`와 서술 포매터만 읽는 QTE 쌍 `qte_bonus` / `qte_result`도 포함합니다. 파서만 인식하는 이런 태그 때문에 회귀 테스트로 예약 집합을 고정합니다. `whisper` 동사가 있으면 저장 전에 대사의 `[whisper:Tam]`이 잘려 나가 그 줄이 영구히 대사로 인식되지 않습니다. 추출기를 포함해 회귀 검사로 고정합니다. 고유한 이름을 제공하는 파서, 즉 태그 파서의 `party-chat` / `party-turn`과 포매터의 QTE 쌍은 계속 제공해야 합니다. 소스가 조용히 스캔에서 빠지면 예약 집합을 줄이지 않고 빌드가 실패합니다. 고유 이름이 없는 나머지 셋도 새 태그를 먼저 도입할 때 잡도록 스캔합니다. 그러나 완전성을 보장하지는 않습니다. 스캔 대상 밖 파일에 추가되거나 추출기가 읽지 못하는 형태로 작성된 내장 태그는 놓칠 수 있습니다. 새 파서가 생길 때마다 스캔 대상 파일에 추가하세요. `action`, `state`, `status`, `note`도 내장 태그이므로 평범한 동사 이름이 거부되면 대개 오타가 아니라 이 규칙 때문입니다. `description`은 대괄호와 줄바꿈 없는 1~200자의 한 줄이며 안내의 `COMMANDS:` 블록에 그대로 들어갑니다. 줄바꿈에는 CR, LF 외에도 블록을 읽는 입장에서 줄을 끝내는 `U+0085`, `U+2028`, `U+2029`가 포함됩니다. C0 제어 문자와 DEL도 거부합니다. 특히 탭은 줄을 끝내지 않고도 블록 형태를 바꾸기 때문입니다. 단, 매크로 처리를 건너뛰지는 않습니다. 안내 전체를 보내기 전에 확장하므로 설명 속 `{{…}}`는 문자로 출력하지 않고 확장하며, `{{setvar::…}}`처럼 채팅 변수를 쓰는 매크로도 포함됩니다. `chat-write`가 이미 준 권한을 넘지는 않지만 실수하기 쉬우므로 의도하지 않았다면 설명에 매크로 중괄호를 쓰지 마세요. 동사는 최대 여섯 개의 `{ name, type, enum?, maxLength?, optional? }` 인수를 가지며 이름은 최대 32자의 `[a-z][a-zA-Z0-9_]*`입니다. 대괄호 태그가 아닌 JSON 키이므로 대문자를 금지하는 동사 이름보다 허용하는 문자 범위가 의도적으로 넓습니다. 문자열 인수만 `enum`을 가질 수 있으며 서로 다른 1~16개 값이어야 합니다. 반복 값은 집합에 의미를 더하지 않으므로 다른 중복과 마찬가지로 거부합니다. enum 없는 문자열은 `maxLength`(1~500)가 필수입니다. 실행기의 파서 자체에는 길이 제한이 없어 자유 텍스트의 길이를 제한하지 않으면 서술의 일부가 통째로 패키지에 전달될 수 있기 때문입니다. enum이 이미 값을 제한하므로 `enum`과 `maxLength`를 동시에 쓰면 거부합니다. 페이로드는 평평한 한 줄 JSON이며 중첩된 `}`는 태그 일치를 일찍 끝냅니다. 메시지당 동사 이름별 한 번만 파싱하므로 반복 동사는 한 번 적용됩니다.

이를 설명문에 모두 쓸 필요는 없습니다. 파싱한 테이블에서 개략 페이로드, 설명, 복사 가능한 예시 하나 순서로 안내 행을 만듭니다.

```
- [weather:{"word":"fair|overcast|rain|storm|snow","intensity"?:"light|heavy"}] — Set the sky when the weather visibly changes. Example: [weather:{"word":"fair"}]
```

GM에게 허용되는 값을 알려 주는 것은 개략 페이로드입니다. 모든 인수를 선언 순서로, 선택 항목은 JSON 문자열 밖에 `"name"?:`로, enum은 전체 선택지로, enum 없는 문자열은 최대 길이로 표시합니다. 숫자와 불리언은 따옴표 없이 표시합니다. 검증기는 숫자의 `"3"`을 변환하지 않고 거부하기 때문입니다. 예시는 구체적인 사례 하나로 enum 값 하나밖에 보여 줄 수 없어 GM에게 허용되는 값 전체를 알려 주지는 못합니다. `{"word":"fair"}`만 받은 GM은 "sunny"를 쓰고, 검증기는 알려 주지 않은 값을 거부합니다. 이 거부는 보이지 않습니다. 태그는 검증 성공이 아니라 이름 일치 시 제거되어 서술은 정상으로 보이지만 세계는 바뀌지 않기 때문입니다. 같은 파싱 테이블에서 둘을 만들면 불일치도 방지합니다. 값이 더 이상 설명문에 있지 않으므로 설명이 검증기가 거부하는 값을 약속하지 않습니다. 200자는 인수를 되풀이하지 말고 _언제_ 쓸지에 사용하세요.

사용할 수 없는 동사는 개별적으로 제외합니다. 새 `effect`, 표현하지 못하는 형태, 예약 이름이나 남의 키처럼 거부되는 선언은 해당 동사만 로그와 함께 버리고 이해하는 동사는 실행합니다. `parseCapabilityCatalogWithCompat`의 카탈로그 항목 규칙과 같습니다. 거부된 동사는 오류 표시 없이 실패하므로 선언한 동사가 나오지 않으면 로그를 읽으세요. 알 수 없는 `schemaVersion`, 빈 `verbs` 배열, 객체가 아닌 값처럼 문서 전체를 쓸 수 없으면 빈 테이블과 로그 한 줄이 나옵니다. 읽기 전 선언된 `files[].bytes`가 64 KB를 넘을 때도 거부합니다. `files[]`는 100 MB까지 허용하며 다른 사전 읽기 상한이 없기 때문입니다. 어떤 실패에서도 턴은 그대로 유지됩니다.

`metadataKey`를 선언한 동사는 **상태 동사**입니다. 인수 전체를 채팅 메타데이터 행의 해당 키에 쓰고, 패키지는 기존 속성으로 변경을 받습니다. `metadataKey`가 없으면 **이벤트 동사**로, 기능 클라이언트 이벤트로 패키지에 즉시 전달됩니다. 저장, 대기열 추가, 재전송, 수신 확인은 하지 않습니다. 이벤트 동사에는 쓰지도 않는 키를 차지하지 못하도록 `metadataKey`를 금지하고, 상태 동사에는 필수로 요구합니다.

상태 동사와 이벤트 동사는 동작이 다르므로 선택하기 전에 차이를 알아야 합니다. 상태 쓰기는 영구적이며 되돌리지 않습니다. 턴의 스와이프 전환, 편집, 삭제에도 값은 남고 마지막으로 _표시된_ 스와이프가 아니라 마지막으로 _생성된_ 스와이프의 값이 적용됩니다. 따라서 세션 중 서술과 세계가 어긋나도 이를 자동으로 맞추지 않습니다. 이벤트는 전혀 저장되지 않습니다. 한 프레임에서 한 번 동기적으로 전달됩니다. 턴 중단, 스트리밍 중 탭 닫기나 새로고침, 패키지 첫 마운트 전 전송, 다른 채팅으로 이동한 경우, 패키지가 아직 로딩 중일 때는 아무 메시지 없이 사라집니다. 재전송은 없습니다. 대신 패키지가 되감기로 복원되는 곳에 효과를 보관하면 이야기와 함께 되돌릴 수 있습니다. 채팅 메타데이터 행은 되감기지 않아 상태 동사는 불가능합니다. 이벤트가 현재 상태에 적용된 뒤에도 패키지가 다음에 저장하기 전에 강제 새로고침이 일어나면 흔적 없이 사라질 수 있습니다.

따라서 양쪽 모두 상대적 변경을 의도적으로 거부합니다. 상태 동사는 절대값 덮어쓰기라 "금 5 추가"를 구조적으로 표현할 수 없습니다. 상대 이벤트 동사도 규칙상 거부합니다. 턴을 재생성하면 새 스와이프 인덱스를 만들고 이전 표시를 계승하지 않아 생성한 스와이프마다 누적되기 때문입니다. `chatId:messageId:swipeIndex` 중복 제거는 이 채널이 애초에 하지 못하는 재전송만 막고 실제 가능한 재생성을 막지 못합니다. 동사를 두 번 적용해도 안전한 이유는 적용 내역을 기록하기 때문이 아니라 절대값을 설정하기 때문입니다. 상대적 변경이 필요하면 메시지마다 절대값을 설정하도록 다시 설계하세요.

두 종류가 함께 있는 턴에서는 상태 동사의 비동기 재조회가 끝나기 _전에_ 이벤트의 동기 전송이 패키지에 도착합니다. 이벤트 핸들러가 같은 턴 상태 동사의 효과를 읽고 새 값이라고 기대해서는 안 됩니다.

패키지가 동사를 거부할 때의 의미는 동사 종류마다 의도적으로 다릅니다. Engine은 인수 이름, 타입, enum 포함 여부, 문자열 길이 제한이라는 형태만 검증합니다. 값의 의미는 패키지만 알기 때문입니다. 채팅별로 세계를 생성하면 NPC 이름은 선언 시점에 열거할 수 없습니다. 상태 동사는 패키지가 볼 때 이미 메타데이터가 커밋되어 패키지의 거부는 권고에 불과합니다. 이벤트 동사는 Engine 쪽에 커밋된 것이 없어 같은 거부가 구속력을 가집니다. 알 수 없는 이름을 거부하면 실제로 거부한 것입니다.

상태 동사의 `metadataKey`는 세 규칙에 따라 선언 패키지 소유여야 합니다. 패키지 ID를 camel case로 정규화한 접두사(`hierarchical-maps` → `hierarchicalMaps`)로 시작하고, 대문자 경계로 시작하는 비어 있지 않은 접미사가 이어져 다른 패키지 이름 공간에 침범하지 못하게 합니다. 또한 정규화 ID와 키는 모두 Engine 소유 메타데이터 이름 공간과 같거나 그 대문자 경계 확장이면 안 됩니다. 이 목록은 모든 최상위 `ChatMetadata` 키, Engine의 메타데이터 키 상수, 인터페이스에 선언되지 않고 인덱스 시그니처로만 허용되는 키에서 도출합니다. 마지막에는 앞의 둘로는 못 보는 `encounterActive`, `internalAssistant`, `imageGenConnectionId` 등 미선언 메타데이터가 포함됩니다. 세 번째 부류는 일곱 소스가 필요합니다. `patchMetadata`/`updateMetadata`에 넘기는 객체, 그만큼 흔한 업데이터 콜백 반환 객체, `patchMetadata`를 전혀 거치지 않는 클라이언트 `useUpdateChatMetadata()`와 `onMetadataChange`, 그 훅도 건너뛰는 직접 `PATCH /chats/:id/metadata` 호출(Game 화면이 전투·장면·서술 키를 쓰는 방식), `chatMetadata.key`와 `chat.metadata.key` 속성 읽기, Engine에서 가장 흔하고 `scenario` 같은 키를 유일하게 보는 `parseChatMetadata(…)` 결과 읽기, 함수 경계를 통해서만 쓰고 읽는 키를 담는 수동 채팅 설정 프로필 메타데이터 목록입니다.

추출기를 포함한 모든 내용을 회귀 검사로 고정합니다. 의도적으로 스캔 밖인 것은 둘입니다. 변수나 헬퍼 반환값을 넘기는 쓰기(`patchMetadata(id, hydratedMeta)` 또는 메타데이터 경로의 같은 형태)는 정적 스캔이 키를 읽지 못합니다. 현재 20곳이며 그 수를 고정해 21번째는 사람이 읽을 때까지 빌드가 실패합니다. 헬퍼 내부에서 매개변수로 읽는 것도 함수 간 분석이라 읽기 스캔 범위 밖입니다. `spatialContext`는 이 저장소가 아니라 Agents 저장소에서 배포되는 `hierarchical-maps` 클라이언트가 메타데이터에 쓰고 여기서는 헬퍼와 파일 내부 파싱으로 읽습니다. 두 번째 틈은 수동 목록으로 메우므로 일곱 소스 중 하나가 도출물이 아닌 관리 목록입니다. 목록을 만드는 코드는 감지할 수 없는 대상을 명시합니다. 목록의 `persona`는 수동으로 추가되었으며 현재 어떤 소스에서도 나오지 않습니다. 세 번째 규칙은 일부 패키지의 모든 상태 키를 의도적으로 거부합니다. `conversation-calls`는 `conversationCalls`로 정규화되고 `conversationCalls` + `Enabled`가 기존 Engine 키라 자체 ID 밑에서도 메타데이터 키를 소유할 수 없습니다. `noodle`과 `background`도 같으며, `background`는 `background` 자체가 Engine 키이기 때문입니다. 이런 패키지도 키를 소유하지 않는 이벤트 동사는 선언할 수 있습니다. 키가 평평한 최상위인 이유는 기존 패키지 조정기가 읽는 형태이기 때문입니다.

패키지가 선언한 모델 명령은 패키지가 `chat-write`를 선언하고 설치되어 준비된 경우에만 실행됩니다. 이 권한은 메시지, 채팅 메타데이터, roleplay 이벤트, 공간 스냅샷을 비롯해 패키지 영속성 API를 통한 쓰기도 제어합니다. `chat-read`는 채팅, 메시지, 게임 상태, 공간 스냅샷 읽기를 제어합니다. 영속성 트랜잭션과 채팅 잠금 안에서도 같은 검사가 적용되며 쓰기 권한이 읽기 권한을 암묵적으로 부여하지 않습니다. 엔진 자체의 영속성 호출은 계속 신뢰됩니다.

설치 후 **Agent organizer** (에이전트 관리) 상세 화면은 설치된 버전이 선언한 권한을 보여 줍니다. 카탈로그 버전이 다른 권한을 요청하면 별도로 표시합니다. 코드 설치나 업데이트에는 정확한 버전과 체크섬에 연결된 기존 승인이 계속 필요하며 모델 명령은 턴마다 별도 승인을 요청하지 않습니다.

이는 API 검사이며 JavaScript 샌드박스가 아닙니다. 네트워크, 저장소, UI 권한은 접근 선언입니다. 패키지의 브라우저 및 서버 코드는 신뢰된 코드로 남아 호스트 환경에 접근할 수 있으므로 신뢰하는 패키지만 설치하세요. 파일 제공 가능 여부가 아니라 준비 상태를 검사하므로 업데이트 후 패키지가 `restart-required` 상태가 되면 엔진을 다시 시작할 때까지 해당 명령을 해석하지 않습니다.

### Capability API 1.17: 첫 턴 전에 Experience 준비

`game-surface` 패키지는 스키마 버전 2와 Capability API 1.17에서 `contributions.gameSurface.prepareBeforeStart: true`를 선언할 수 있습니다. Engine은 게임이 준비 상태가 되면 **Start game**(게임 시작)을 활성화하기 전에 해당 화면을 마운트합니다. 클래식 게임과 이 플래그가 없는 패키지는 기존 시작 흐름을 유지합니다.

이 옵션을 사용하는 기본 화면에는 두 가지 속성이 추가됩니다.

- `startup: boolean`은 플레이어가 **Continue**(계속)로 Engine 도입부를 마칠 때까지 true로 유지됩니다. 그동안 월드 시뮬레이션과 플레이어 행동을 일시 중지하세요.
- `setStartupReady(context: string | null): void`는 준비 상태를 알립니다. 로딩, 저장 또는 오류 복구 중에는 `null`을 보내세요. 실제 월드가 영구 저장되고 사용 가능한 상태가 된 뒤에만 문자열을 보내세요. 빈 문자열은 추가 컨텍스트 없이 시작하도록 허용합니다.

호스트는 준비 완료 문자열을 받을 때까지 **Start game**, 위젯 준비 확인, 첫 턴 재시도를 차단합니다. 차단된 동안에도 패키지 자체의 로딩 및 오류·재시도 화면은 표시됩니다. 준비가 끝나면 패키지는 일반 Engine 도입부 뒤에 숨겨집니다. **Continue**를 누르면 일반 화면이 열리며 다시 마운트될 수 있습니다. 월드 준비가 멱등성을 유지하도록 하고, 다시 생성하는 대신 저장된 상태를 복원하세요. 도입부를 이미 마친 게임으로 돌아오면 시작 준비를 반복하지 않습니다.

시작 컨텍스트는 **8,000자**로 제한됩니다. 유효하지 않거나 너무 긴 컨텍스트는 시작을 차단한 상태로 오류를 표시합니다. 호스트가 월드의 사실을 잘라 내지는 않습니다. 준비된 시작 위치와 실제로 그곳에 있는 캐릭터를 간결하게 설명하세요. Engine은 이 텍스트를 `game_start` 소스로 기존 첫 턴 `generationGuide`에 추가하므로 도입부가 실제로 존재하는 월드를 사용합니다. 이후 턴의 컨텍스트를 등록하는 것은 아닙니다. 이후에는 패키지의 일반 프롬프트 기여나 턴 생성 컨텍스트를 계속 사용하세요.

준비 콜백은 마운트된 채팅, 게임, 패키지에 속합니다. 다른 범위에서 늦게 도착한 콜백은 무시됩니다. 모듈이나 런타임에 오류가 발생하면 월드 컨텍스트 부재를 성공으로 처리하지 않고 시작을 차단합니다. 새로고침 후에는 패키지가 저장된 월드를 기준으로 준비 완료를 보고해야 합니다. 서버 프롬프트 컨텍스트 제공자는 계속 읽기 전용이며 짧은 제한 시간을 적용받습니다. 월드 생성이나 오래 걸리는 시작 대기 장벽으로 사용하지 마세요.

### Capability API 1.19: 패키지가 제공하는 도구

Capability API 1.16에서는 패키지가 모델이 _말한_ 내용에 따라 동작할 수 있습니다. Capability API 1.19에서는 모델이 _호출할_ 대상을 패키지가 제공할 수 있습니다. 새 `tools` 권한을 가진 패키지는 서버 진입점에서 이름이 있는 도구를 등록합니다. Engine은 호스팅한 멀티플레이어 방을 제외한 모든 채팅의 매 턴에 기본 도구와 함께 이를 제공하고, 패키지의 JSON Schema로 호출을 검증한 뒤 인수를 핸들러에 전달합니다.

```ts
export async function activate({ api }) {
  api.registerTool({
    name: "set_time",
    description: "Move the world clock forward or back.",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["advance", "rewind"] },
        minutes: { type: "integer", minimum: 0 },
      },
      required: ["action", "minutes"],
      additionalProperties: false,
    },
    handler: async (args, { chatId }) => {
      const clock = await moveClock(chatId, args.action, args.minutes);
      return { time: clock.label };
    },
  });
}
```

응답 형식 대신 도구 호출을 사용하는 것은 의도된 선택입니다. 응답 형식은 답변 전체의 형식을 정하므로 서술을 JSON 객체의 필드에 넣어야 하고 스트리밍할 수 없습니다. 도구 호출은 서술과 함께 도착하며 서술에 영향을 주지 않습니다. 모델은 평소처럼 턴을 작성하면서 동시에 도구를 호출합니다. 패키지는 완성된 서술에서 인수를 추출하거나 모델이 형식을 지키는 데 의존하는 대신, 제공자가 스키마에 맞도록 제한한 인수를 받습니다.

열거형에서 차이가 드러납니다. 패키지가 세계의 장소 12곳을 알고 있다면 그 이름을 스키마에 넣을 수 있습니다. 열세 번째 이름은 핸들러에 도착하기 전에 거부됩니다. Engine의 기존 인수 검증기는 허용되는 값을 알려 주므로 모델이 호출을 수정할 수 있습니다. 핸들러의 반환값은 도구 결과로 모델에 표시됩니다.

도구를 작성하기 전에 다음 규칙을 확인하세요.

- 이름은 `<packageId>_<name>` 형식의 이름 공간을 가지며 `-`는 `_`로 바뀝니다. 따라서 `world-clock`의 `set_time`은 `world_clock_set_time`으로 모델에 전달됩니다. 다른 패키지가 이미 사용 중인 전체 이름은 거부됩니다. 기본 도구와 활성화된 사용자 지정 도구는 충돌하는 이름의 소유권을 유지하며, 패키지 정의는 생략되고 기본 도구나 사용자 지정 도구의 핸들러가 실행됩니다. 전체 이름은 제공자 한도인 **64자** 이하여야 합니다. 모델에 보여 주는 정의와 실행부 모두 기본, 사용자 지정, 패키지 순서로 이름을 해석하므로, 호출은 항상 그 이름의 소유자가 실행합니다.
- 패키지가 활성 상태인 동안 도구는 항상 추가됩니다. 기본 도구와 달리 채팅별로 별도 스위치가 없습니다. 권한을 선언하고 도구를 등록하기만 하면 추가됩니다. 선택한 제공자는 네이티브 도구 호출을 지원해야 합니다.
- 매개변수 스키마는 등록할 때 복사하고 컴파일합니다. Engine이 컴파일할 수 없다면 턴 중간이 아니라 개발 중 확인할 수 있는 활성화 단계에서 실패합니다.
- 핸들러가 예외를 던지면 호출 실패를 모델에 알리고 기록하지만 예외 메시지는 전달하지 않습니다. **10초** 안에 완료되지 않아도 턴은 기다리기를 중단합니다. 핸들러는 계속 실행되지만 턴을 계속 막지는 않습니다.
- 결과는 최대 **64 KiB**로 직렬화할 수 있어야 합니다. 더 크거나 직렬화할 수 없는 결과는 모델의 컨텍스트를 가득 채우는 대신 호출을 실패시킵니다. 설명과 결과는 신뢰하는 패키지 콘텐츠입니다. 채팅별 데이터를 읽거나 변경하기 전에 `chatId`를 확인하세요.
- 각 정의는 매 턴 제공자 요청에 직렬화되며 컨텍스트 조정에 포함됩니다. 한도는 **패키지당 도구 16개**, **전체 패키지 합계 64개**, 설명 **512자**, 매개변수 스키마 **8 KiB**입니다. 한도를 넘으면 예외가 발생하여 활성화가 실패합니다. 패키지가 소유한 이름을 다시 등록하면 자리를 추가로 쓰지 않고 도구를 교체합니다.
- 활성화가 종료되면 해당 컨텍스트는 작동하지 않습니다. 패키지가 `api`를 보관하고 나중의 콜백에서 `registerTool`을 호출해도 거부됩니다. 종료된 런타임은 도구를 등록하거나 다시 활성화된 패키지의 도구를 교체할 수 없습니다.
- 패키지를 비활성화, 업데이트 또는 제거하면 도구도 해제됩니다. 응답할 패키지가 없는 도구는 모델에 제공되지 않습니다. 정리를 기다리기 전에 도구를 제거하며 각 정리 콜백에는 8초 제한이 있습니다.

이 시간 제한은 비동기 대기에만 적용됩니다. 패키지는 서버 프로세스 안에서 신뢰된 코드로 실행되므로 이벤트 루프를 막는 동기 작업은 타이머로 중단할 수 없습니다. 강제 취소에는 별도의 워커나 프로세스가 필요하며, 이 API는 그러한 격리를 제공하지 않습니다.

`api.registerTool`은 1.19를 지원하는 Engine에만 존재합니다. 필요한 패키지는 `capabilityApi` 1.19를 선언해야 하며 이전 버전에는 설치할 수 없습니다.

## Decision 문과 Decision 모델

사용자의 **Decision model**(Decision 모델)은 최근 채팅에 관한 예/아니요 문과 선택 문에 답합니다. 개념과 설정 방법은 [Decision 모델](../connections/decision-models.md)을 참고하세요.

패키지의 에이전트 프롬프트 템플릿은 사용자 지정 에이전트처럼 `{{#if decision:"..."}}`와 `{{#if decision_choice:"..." == "..."}}`를 쓸 수 있습니다. Engine은 템플릿에서 문을 찾고 에이전트 실행 전에, 후처리 에이전트라면 답변 후에 질문하여 답으로 템플릿을 해석합니다. Capability API 버전은 관여하지 않습니다. 구문과 문장 작성 요령은 [조건부 프롬프트](../prompts/conditional-prompts.md#asking-the-decision-model), 에이전트 단계별 처리 방식은 [사용자 지정 에이전트 만들기](../agents/custom-agents.md#decision-statements-in-the-agents-prompt)를 참고하세요.

패키지 서버 코드는 `api.runtime.decisions.evaluate(...)`로 사용자가 설정한 Decision 모델에 패키지가 제공하는 맥락에 관한 제한된 예/아니요 질문과 선택 질문을 할 수도 있습니다. 에이전트 활성화 질문 및 프롬프트 조건문과 같은 Decision 모델(관리형 로컬 모델 또는 Decision 연결)을 쓰며, 키나 Engine 내부는 노출하지 않습니다. `decisions`는 선택 사항이며 더 새로운 Capability API나 권한이 필요 없습니다. `typeof api.runtime.decisions?.evaluate === "function"`을 확인하고 오래된 Engine에서는 대체 동작을 쓰세요.

```ts
const result = await api.runtime.decisions?.evaluate({
  messages: [{ role: "user", content: "The tavern falls silent as the stranger draws a blade." }],
  questions: [
    { id: "danger", question: "Someone is about to be attacked." },
    { id: "mood", question: "The mood of the scene is", options: ["calm", "tense", "festive"] },
  ],
  // Optional: pass `signal` to cancel and `debugMode: true` to log the Decision prompt.
});
// null: no Decision model is configured, or it gave no answer (unreachable, timed out or cancelled).
if (result && (result.answers.danger ?? 0) >= result.threshold) {
  // ...
}
```

- `messages`는 패키지 자체의 맥락이며 오래된 것부터 순서대로 넣습니다(최대 200개 메시지와 200,000자이며, 메시지 `name`은 최대 100자). 모델에 맞추기 위해 가장 오래된 메시지부터 버려집니다.
- 각 `question`은 최대 500자이며 id는 고유해야 합니다. 선택 질문에는 `options`가 두 개 이상 있어야 하며, 답은 그중 하나이거나 `"none of these"`입니다.
- 요청 하나로 받을 수 있는 답의 수는 최대 사용자의 **Decision statements per turn**(턴당 판정문 수) 한도까지입니다. 선택 질문은 옵션 하나당 1로 세고 거기에 1을 더합니다. 잘못된 요청은 `TypeError`를 던집니다.
- `answers`에는 예/아니요 질문별로 예일 확률이 들어 있으며, 여기에 없는 질문은 답을 받지 못한 것입니다. `threshold`, 즉 모델 자신의 기준점과 비교하세요. 확률은 Decision 모델 사이에서 서로 비교할 수 없습니다.

모든 사용처는 Decision 모델이 없는 사용자를 고려해 설계하세요. 답이 없는 문은 아니요로 읽으므로 `{{else}}` 분기나 아무것도 없는 상태가 합리적인 기본값이어야 합니다. Jev를 필수로 요구하지 말고 일반적인 Decision 모델을 대상으로 작성하세요. 로컬 채팅 모델과 다른 지원 백엔드도 같은 구문을 쓰지만 답은 다를 수 있습니다. 특정 점수, 요청 횟수 또는 캐시된 답에 의존하기 전에 [임계값](../connections/decision-models.md#thresholds)과 [제한과 비용](../prompts/conditional-prompts.md#limits-and-cost)을 확인하세요.

### Game mode Experience 개발자를 위한 참고

Engine 전투는 일반 적의 행동을 자체 결정합니다. GM 쪽의 보스가 아닌 모든 적은 기술과 클래스에 따른 역할(bruiser, bulwark, skirmisher, marksman, spellcaster, supporter, controller), 직접 지정하지 않으면 레벨에 따른 숙련도(novice, trained, veteran, master), reckless, cautious, opportunistic, protective 같은 기질을 받습니다. 적 자체의 데이터나 GM의 힌트가 달리 지정하지 않으면 beast는 instinct로, 그 밖의 모든 적은 tactical로 행동합니다. Engine 코드는 모델 호출 없이 시드로 이를 선택하고 게임 난이도는 성향대로 행동하는 일관성을 바꿉니다. 작성된 보스는 GM이 모델 호출로 지휘합니다. 게임에서 해당 옵션을 켜면 이름 있는 적과 천재적인 적도, 규칙 집합이 요구하면 모든 적도 GM이 지휘합니다. [Game mode 전투 AI](game-combat-ai.md)를 참고하세요.

전투 처리에 Decision 모델을 넣기 전에 기본 Engine 전투가 이미 필요한 동작을 하는지 확인하세요. 특정 성격이 필요한 적은 우선 맞는 숙련도와 기질을 주세요. 적의 매 턴마다 Decision을 수행하면 모델 작업과 시간 제한이 추가되고, 호스팅 백엔드는 네트워크 요청과 비용도 추가합니다. 사용자가 설정하지 않았을 수 있는 모델의 답에 전투가 의존하므로, 답이 없을 때의 합리적인 대체 동작도 필요합니다.

## 최초 제공 패키지

- Engine에 기본 내장되어 있던 모든 에이전트;
- Roleplay와 Game의 계층형 공간 지도;
- Conversation의 음성 통화와 영상 통화;
- Last Card;
- Chess;
- Poker;
- 8-Ball Pool;
- Tic-Tac-Toe;
- Rock-Paper-Scissors.

기본 배포본에는 패키지 관리자, 카탈로그 클라이언트, 범용 에이전트 파이프라인 규약, 범용 턴제 게임 호스트 규약, 그리고 내용이 비어 있는 호스트 인터페이스만 남습니다. 실제 구현은 패키지 쪽에 있습니다.

## 신뢰와 설치

공식 카탈로그는 스키마로 검증하고 버전을 매긴 JSON 문서이며 HTTPS로 다운로드합니다. 릴리스 항목마다 변하지 않는 아티팩트 URL, SHA-256 다이제스트, 바이트 크기, 엔진 호환 정보, 권한, 실행에 다시 시작이 필요한지 여부가 들어 있습니다. 규칙 집합 항목은 `locales`에 언어별 언어 팩을 나열할 수도 있습니다(Capability API 1.811). 각 팩에는 자체 URL, SHA-256 다이제스트와 바이트 크기, 스토어 카드의 번역된 이름과 설명이 포함됩니다. Engine은 규칙 집합을 설치한 뒤 현재 언어의 팩만 가져오며, 언어가 바뀔 때마다 다시 가져옵니다(`POST /api/capability-packages/rulesets/language`, 페이지가 열릴 때와 변경될 때마다 페이지에서 전송). 해당 팩을 설치된 버전과 함께 보관하고 나머지 팩은 제거합니다. [규칙 집합 작성하기](../extending/writing-rulesets.md)를 참고하세요.

업데이트에는 사용자의 동의가 필요합니다. 업그레이드한 설치의 예전 내장 기능을 유지하는 일회성 마이그레이션([호환성 마이그레이션](#compatibility-migration) 참고)을 제외하면, 시작할 때 패키지를 다운로드하거나 설치하는 일은 없습니다. `GET /api/capability-packages/updates/pending`은 카탈로그 버전이 더 새롭고 실행 중인 엔진 및 Capability API와 호환되는 설치된 공식 패키지를 나열하되, 사용자가 이미 거절한 버전은 뺍니다. 클라이언트는 이를 **Agent updates available**(에이전트 업데이트 있음) 안내 하나로 보여 줍니다. 이 안내 창은 선택한 각 업데이트를 제시된 버전과 아티팩트 SHA-256에 고정해 일반 설치 파이프라인으로 설치합니다. 선택하지 않은 업데이트는 **Not now**와 같은 방식으로 거절됩니다. **Not now**(나중에)는 거절한 버전을 `DATA_DIR/capability-packages/update-decisions-v1.json`에 기록하므로(`POST /api/capability-packages/updates/decline`) 그 버전은 다시 제시되지 않지만, 더 새 버전은 제시됩니다. 어느 쪽이든 **Agent organizer (에이전트 관리)**의 **Update**는 계속 쓸 수 있습니다. 실패는 패키지 단위로 격리합니다. 카탈로그에 연결하지 못하거나 검증에 실패해도 이미 있는 파일과 레지스트리 상태는 그대로 쓸 수 있고, 서버 런타임 준비에 실패하면 이전 버전으로 되돌리는 경로를 탑니다.

릴리스 노트는 설명 대상인 `catalog.json` 옆에 `notes.json`으로 게시하며, 카탈로그 항목이나 매니페스트 안에는 절대 넣지 않습니다. 오래된 엔진은 모르는 키가 있는 카탈로그 항목을 버리기 때문입니다. 대기 중인 각 업데이트에는 설치된 버전 다음부터 제시된 버전까지 모든 버전의 노트가 최신순으로 `releaseNotes`에 담기며, 그중 하나라도 사용자가 알아챌 변경으로 표시되어 있으면 `releaseHighlight`가 true입니다. 노트는 일반 텍스트이며 Markdown이나 HTML로 렌더링하지 않습니다.

사용자 가이드는 카탈로그 채널마다 그 옆에 두는 별도의 선택적 `docs.json`을 씁니다. 패키지 작성자는 Markdown을 쓰고, Marinara-Agents의 `packages/<id>/documentation.json`에 개요와 주제를 등록한 다음, 그 저장소에서 `node scripts/build-documentation.mjs`를 실행합니다. Markdown, 작성자 인덱스, 생성된 사이드카 파일은 함께 커밋하세요. 이렇게 하면 실행 가능한 패키지 아카이브를 다시 빌드하지 않고도 문서를 바꿀 수 있습니다. 작성 형식은 [Marinara-Agents 기여 안내](https://github.com/Pasta-Devs/Marinara-Agents/blob/staging/CONTRIBUTING.md#package-user-documentation)를 참고하세요.

엔진은 `GET /api/capability-packages/:id/documentation?guide=overview`로 이 인덱스를 읽습니다. 응답에는 주제 목록과 가이드 하나가 그 원본, 제공 상태와 함께 들어 있습니다. 기존 문서 모달과 Professor Mari도 같은 읽기 서비스를 씁니다. Workspace Mari의 `agent.catalog.get`에는 길이가 제한된 개요가 들어 있고, `agent.documentation.get`은 등록된 주제를 선택적인 `heading`과 `maxChars`(1,000~16,000, 기본값 8,000)로 읽습니다. 가져온 글은 참고 자료일 뿐이며, 모델에 대한 지시도 아니고 저장된 사용자 상태가 바뀌었다는 증거도 아닙니다.

패키지 Markdown은 256 KiB로 제한되며, 게시된 바이트 수와 SHA-256이 일치해야 합니다. 원격 인덱스는 2 MiB로 제한됩니다. 원격 읽기의 기한은 5초(캐시된 사본이 대신 답할 수 있으면 750밀리초)이며 리디렉션을 따라가지 않습니다. 로컬 엔진 참조는 정식 영어 사용자 문서의 범위를 따릅니다. 검증된 읽기 결과는 5분 동안 최신으로 취급되고 오프라인에서는 7일 동안 쓸 수 있으며, `DATA_DIR/capability-packages/documentation-cache-v1` 아래에 최대 128개까지 캐시됩니다. 캐시 키는 카탈로그 소스, 채널, 패키지, 주제를 구분하며, 실행 중인 패키지 버전과 일치해야 합니다. 알려진 공식 패키지 README와 엔진 가이드 링크가 예전 방식의 대체 경로가 됩니다. 사용자 지정 외부 링크는 원래 출처를 유지하며, 도움말이 없어도 설치에는 영향이 없습니다.

설치 프로그램은 다음을 지켜야 합니다:

1. 권한 있는 루프백/관리자 접근을 요구합니다;
2. HTTPS, 다운로드 크기 제한, 시간 초과를 강제합니다;
3. 압축을 풀기 전에 카탈로그 신뢰성과 아티팩트 SHA-256을 검증합니다;
4. 절대 경로, 상위 경로 이동, 링크, 장치 파일, 매니페스트에 없는 파일을 거부합니다;
5. 매니페스트와 엔진 호환성을 검증합니다;
6. 임시로 만든 형제 폴더에 압축을 풉니다;
7. 검증에 성공한 뒤에만 원자적으로 활성화합니다;
8. 새 런타임이 정상적으로 시작될 때까지 이전 버전을 보관합니다;
9. 실패하면 활성화를 되돌립니다;
10. 설치, 업데이트, 제거 스크립트를 절대 실행하지 않습니다.

공식 카탈로그가 활성화하는 실행 코드 패키지는 프로젝트가 직접 만든 신뢰된 패키지뿐입니다. 나중에 서드파티 패키지를 허용하려면 신뢰 방식을 따로 명확하게 설계해야 합니다.

## 실행과 다시 시작 동작

설치된 패키지 레지스트리는 서버가 관리하며, 설치된 기능을 클라이언트에 알려 줍니다. 선언형 모듈과 다시 불러올 수 있는 모듈은 즉시 활성화됩니다. 활성화가 끝나면 UI가 카탈로그, 에이전트, 모드 기능, 현재 채팅 관련 조회를 무효화합니다.

매니페스트는 호스트가 해당 진입점을 안전하게 다시 불러올 수 없을 때만 `restartRequired`를 선언할 수 있습니다. 즉시 활성화에 성공하면 `Agent installed. It is ready to use.`라고 안내합니다. 다시 시작이 필요하면 `Agent installed. Restart Marinara Engine to finish setup.`이라고 안내합니다.

턴제 게임 패키지는 즉시 다시 불러올 수 있습니다. 설치하면 서버 엔진과 수동 슬래시 실행 명령어가 바로 등록되고, 제거하면 엔진을 다시 시작하지 않아도 런타임이 분리됩니다. 채팅별 **Conversation commands**(Conversation 명령어) 설정은 캐릭터가 패키지의 숨은 명령을 내보낼 수 있는지만 제어할 뿐, 직접 입력하는 슬래시 실행 명령어까지 막지는 않습니다. 현재 공식 턴제 게임 매니페스트는 2.3.2 이전 엔진과의 호환을 위해 예전의 다시 시작 표시를 보수적으로 그대로 두고 있습니다. 2.3.2부터 엔진은 `turn-game` 종류를 인식해 안전하게 즉시 활성화하고, 패키지를 바로 쓸 수 있는 활성 상태로 반환합니다.

컴퓨터에서는 서버가 먼저 요청을 받기 시작한 다음 설치된 패키지를 하나씩 활성화하며, `agent-runtime` 권한이 있는 패키지를 먼저 활성화합니다. 한 패키지가 3초보다 오래 걸리면 다음 패키지가 그와 나란히 시작합니다. 패키지가 준비되거나 실패할 때까지, `routes` 권한이 있는 패키지의 `/api/<package id>` 아래로 보낸 요청은 `CAPABILITY_PACKAGE_STARTING` 코드와 함께 503을 응답하고, 그 패키지를 사용하는 채팅의 메시지는 패키지를 기다립니다. 파일 확인부터 `selfCheck`가 끝날 때까지 활성화에는 15분까지 걸릴 수 있습니다. 그 뒤에는 다음 시작 때까지 패키지가 실패한 것으로 간주되며, 그 버전은 설치된 채로 남습니다. 긴 동기 작업은 Engine 전체가 응답하지 못하게 하므로, 작업을 여러 부분으로 나누고 그 사이에 await하세요.

### 디스크 사용량: 런타임 사본과 보관 버전

패키지 서버는 `DATA_DIR/capability-packages/versions/<id>/<version>`에서 직접 실행되지 않습니다. 활성화할 때마다 설치된 파일을 검증하고, `DATA_DIR/capability-runtime-snapshots` 아래의 새 폴더로 복사한 다음 그 사본을 가져옵니다. 사본은 해당 런타임이 멈출 때 삭제됩니다.

- **런타임 사본.** 사본에는 클라이언트 진입점과 휴대폰용 서버 파일(Capability API 1.877)을 제외한, 검증된 매니페스트 파일이 모두 들어 있습니다. 서버는 둘 다 불러오지 않으며, 브라우저는 클라이언트 진입점을 `versions/`에서 받아 갑니다. 자산은 남겨 두므로, Quartermaster가 `icons/`를 읽듯이 서버는 자기 `server.mjs` 옆의 파일을 읽을 수 있습니다. 복사한 파일은 읽기 전용입니다.
- **시작 시 정리.** 크래시나 강제 종료가 일어나면 사본 정리를 건너뜁니다. Engine은 시작할 때마다, 어떤 패키지도 활성화하기 전에 공유 `node_modules` 링크를 제외한 `capability-runtime-snapshots`의 모든 항목을 삭제합니다. 그중 어느 것도 새 프로세스가 쓰고 있을 수 없기 때문입니다. 먼저 읽기 전용 파일을 쓰기 가능하게 바꾸며(Windows에서 필요합니다), 링크는 절대 따라가지 않습니다. 저장소 쓰기 임대(writer lease)를 가진 프로세스만 이 단계에 도달하므로, 같은 데이터 폴더로 시작한 두 번째 Engine은 저장소를 열 때 멈추고 실행 중인 Engine의 사본을 절대 삭제하지 않습니다.
- **보관 버전.** `versions/<id>`는 현재 버전과, 새 서버 런타임이 시작에 실패할 때 롤백으로 복원하는 `previousVersion`을 보관합니다. 그보다 오래된 버전과, 업데이트에 실패해 롤백된 새 버전은 활성화나 업데이트가 성공한 뒤와 시작할 때 삭제됩니다. 업데이트가 다시 시작을 기다리는 패키지(`restart-required`)나 런타임이 아직 시작되지 않은 패키지(`readiness: "pending"`)는 시작될 때까지 모든 버전을 보관합니다.
- **절대 삭제하지 않는 것:** 패키지 데이터(`DATA_DIR/package-data/<id>`, `DATA_DIR/long-term-memory` 같은 폴더와 `storage` 안의 패키지 테이블), 채팅, 설정, `installed.json`, 업데이트 결정, `.install-*` 폴더, 레지스트리에 없는 ID의 `versions/` 폴더. 제거할 때도 여전히 패키지 코드만 지우고 데이터는 유지합니다.

<a id="capability-api-1866-package-files-and-web-routes"></a>

### Capability API 1.866: 패키지 파일과 웹 라우트

패키지의 서버 쪽은 `activate(context)`를 받습니다. 컨텍스트 멤버 가운데 세 개는 Fastify 서버와 데이터 폴더를 패키지에 넘깁니다. `context.app`은 패키지 전용 Fastify 인스턴스이며 그 라우트는 Engine이 제공하고, `context.dataDir`은 데이터 폴더의 경로이며, `context.api.registerPrivilegedRoutes(plugin, { prefix })`는 Fastify 플러그인을 받습니다. 이 멤버들은 계속 동작하며, 이전 패키지는 계속 써도 됩니다. 하지만 패키지를 Node와 Fastify에 묶어 두는데, 휴대폰 앱에는 둘 다 없습니다(#11270). 그래서 새 코드는 웹 표준 값만 받고 반환하는 다음 두 멤버를 사용합니다.

- `api.files`: 패키지 전용 폴더인 `DATA_DIR/package-data/<package id>`에 대한 접근.
- `api.registerRoutes(routes, { prefix })`: 표준 `Request`와 `Response`로 동작하는 라우트.

둘 다 사용하기 위해 버전을 선언할 필요는 없습니다. `typeof api.registerRoutes === "function"`과 `api.files`를 확인하고, 이 멤버 없이는 패키지가 동작하지 않을 때만 1.866를 선언하세요. Engine은 패키지가 번들에 넣은 Engine 유틸리티를 위해 계속 `process.env.DATA_DIR`을 설정합니다.

```js
export async function activate({ api }) {
  // Before the package reads or writes its files.
  await api.files.adoptLegacyFolder("my-package-data");
  await api.registerRoutes(
    [
      {
        method: "GET",
        path: "/clips/:name",
        handler: (request, { params }) =>
          api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
      },
      {
        method: "POST",
        path: "/notes",
        bodyLimit: 1024 * 1024,
        handler: async (request) => {
          const note = await request.json();
          await api.files.write(`notes/${note.id}.json`, JSON.stringify(note));
          return Response.json({ ok: true });
        },
      },
    ],
    { prefix: "/api/my-package" },
  );
}
```

<a id="package-files"></a>

#### 패키지 파일

`api.files`에는 `storage` 권한이 필요합니다. 경로는 패키지 폴더 기준의 상대 경로이며 폴더 사이에 `/`를 씁니다.

| 메서드 | 하는 일 |
| --- | --- |
| `read(path)` | 파일의 바이트를 `Uint8Array`로 반환하고, 파일이 없으면 `null`을 반환합니다. |
| `readText(path)` | 파일을 UTF-8 텍스트로 반환하고, 없으면 `null`을 반환합니다. |
| `write(path, data)` | 파일 전체를 문자열이나 `Uint8Array`로 한 번에 바꾸므로, 읽는 쪽은 이전 내용이나 새 내용 중 하나를 봅니다. 파일의 폴더도 만듭니다. |
| `append(path, data)` | 파일 끝에 덧붙이고, 필요하면 파일을 만듭니다. `write`와 달리 읽는 쪽이 덧붙인 내용의 일부를 볼 수 있으므로 로그에 쓰세요. |
| `move(from, to)` | 패키지 폴더 안에서 파일이나 폴더의 이름을 바꿉니다. |
| `remove(path)` | 파일이나 폴더 전체를 삭제합니다. 삭제할 것이 없었으면 `false`를 반환합니다. |
| `list(prefix)` | 경로가 `prefix`로 시작하는 모든 파일(생략하면 모든 파일)을 경로 순으로 반환하며, 각 항목에는 `path`, `kind`, `size`, `lastModified`(`File.lastModified`처럼 밀리초)가 있습니다. |
| `stat(path)` | 파일이나 폴더 하나에 대해 같은 필드를 반환하고, 없으면 `null`을 반환합니다. |
| `serve(path, request, options)` | 파일을 보내는 `Response`를 반환합니다. 바이트 범위와 `HEAD`, `304` 응답을 지원하고, 파일이 없으면 `404`입니다. `options.contentType`의 기본값은 `application/octet-stream`이고 `options.cacheControl`의 기본값은 `private, max-age=0`입니다. 응답이 스크립트를 금지하므로, 저장된 파일을 따로 열어도 Engine의 페이지로 실행되지 않습니다. |

경로가 절대 경로이거나, 빈 부분이나 `.`, `..`를 포함하거나, `\`나 `:`를 포함하거나, 대소문자와 관계없이 Engine이 자체 기록을 두는 `.marinara/`로 시작하면 메서드가 오류를 던집니다. 링크를 거치는 경로에서도 오류를 던지며, 목록은 링크를 건너뜁니다. 백업은 `package-data`를 복사하고, 패키지를 제거해도 그 폴더는 남습니다.

<a id="move-files-from-an-old-folder"></a>

#### 이전 폴더에서 파일 옮기기

`api.files.adoptLegacyFolder(folder, { into })`는 패키지가 1.866 이전에 파일을 두던 폴더를 패키지 전용 폴더로 한 번 복사합니다. `folder`는 데이터 폴더 기준의 상대 경로이며, 예를 들어 `long-term-memory`입니다. `into`는 패키지 폴더 안의 폴더이며, 생략하면 그 최상위입니다.

1. 매니페스트의 `legacyDataFolders`에 폴더를 적습니다(최대 8개, 이름은 `/`로 연결). 항목이 하나라도 있는 매니페스트는 Capability API 1.866를 선언합니다.
2. 패키지가 파일을 읽거나 쓰기 전에 `activate()`에서 `adoptLegacyFolder`를 호출하고, 패키지의 읽기와 쓰기를 `api.files`로 바꿉니다.

호출은 `{ status, files, bytes, skipped }`를 반환합니다.

- `copied`는 Engine이 복사를 마쳤다는 뜻입니다. 복사한 각 파일의 날짜를 유지하고 크기와 SHA-256을 원본과 대조했습니다. `files`와 `bytes`는 실제로 복사한 파일 수와 바이트 수만 집계합니다.
- `nothing-to-copy`는 이전 폴더가 없다는 뜻입니다.
- `already-done`은 이전 호출에서 작업을 마쳤다는 뜻입니다. Engine은 결과를 패키지 폴더에 보관합니다.

이전 파일을 삭제하기 전에 `skipped`를 확인하세요. 링크를 비롯해 Engine이 복사하지 않은 항목의 경로가 들어 있습니다. Engine은 이전 폴더를 그대로 둡니다.

일반적으로 `into`는 Engine의 기록을 제외하고 비어 있어야 합니다. 다른 설치 환경에서 패키지가 이미 폴더를 복사한 뒤 그 환경의 프로필을 가져왔다면, 다음 호출에서 대상 폴더에 없는 로컬 파일을 추가합니다. 대상 폴더에 이미 있는 파일과 다른 설치 환경의 이전 폴더에 남아 있던 사본 중 내용이 바뀌지 않은 파일은 건너뜁니다. 복사한 파일이 하나도 없어도 두 종류의 파일 모두 `skipped`에 표시됩니다. 나중에 다시 호출해도 같은 목록을 반환합니다.

읽기나 검증에 실패하면 호출에서 예외가 발생합니다. 원인을 해결한 뒤 다시 시도하세요. Engine은 복원된 파일을 유지하고 빠진 파일의 복사를 다시 시도합니다. `api.files`에서 쓸 수 없는 경로는 거부합니다. 이름에 `\` 또는 `:`가 들어가거나 패키지 폴더 최상위에 `.marinara` 폴더가 있는 경우가 여기에 해당합니다. 최상위 폴더의 이름 충돌을 피하려면 `into`에 하위 폴더를 지정하세요.

패키지는 다음 조건을 모두 만족할 때만 폴더를 넘겨받을 수 있습니다.

- 매니페스트의 `legacyDataFolders`에 그 폴더가 있습니다.
- 그 폴더가 Engine 데이터 폴더가 아니고, 그 안에 있지도 않고, 그것을 포함하지도 않습니다. 단, 바로 그 패키지가 그곳에 파일을 두었다고 Engine이 기록해 둔 경우는 예외입니다. Long-Term Memory의 `long-term-memory`, Conversation Calls의 `conversation-call-character-videos`, Quartermaster의 `gallery/quartermaster`, Slurp의 `gallery/slurp2-media`가 여기에 해당합니다. 패키지는 자신이 쓰던 폴더 안의 폴더도 넘겨받을 수 있습니다.
- `capability-package-data` 아래에서는 패키지 자신의 `capability-package-data/<package id>`입니다.
- 설치된 다른 패키지가 그 폴더, 그 안의 폴더, 그것을 포함하는 폴더 중 어느 것도 적지 않았습니다.

이 검사들은 Windows와 macOS처럼 대소문자를 구분하지 않으므로, `Gallery/quartermaster`는 `gallery/quartermaster`와 같은 것으로 봅니다.

패키지 서버는 신뢰된 코드로 실행되므로, 이 규칙은 실수를 잡기 위한 것입니다. 샌드박스가 아닙니다.

<a id="web-routes"></a>

#### 웹 라우트

`api.registerRoutes(routes, { prefix })`에는 `routes` 권한과 `/api/<package id>` 또는 그 아래 경로인 접두사가 필요합니다. `registerPrivilegedRoutes`와 같은 코드로 등록하므로, 이 라우트에도 로그인과 관리자 시크릿 확인, CSRF 확인, 본문 크기 제한, 오류 응답, `runInternalRoute` 호출, 재시작 규칙이 똑같이 적용됩니다. 1.869부터는 미디어 라우트에 대신 Engine 자체 미디어 파일과 같은 접근 권한이 적용됩니다([Capability API 1.869](#capability-api-1869-media-routes) 참고). 정리 함수의 Promise를 반환하며, Engine은 패키지가 멈출 때도 이 함수를 호출합니다. 각 라우트는 객체입니다.

| 필드 | 의미 |
| --- | --- |
| `method` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` 중 하나입니다. `GET` 라우트는 `HEAD`에도 응답합니다. |
| `path` | 접두사 아래의 경로이며 `:name` 매개변수를 쓸 수 있습니다. |
| `bodyLimit` | 요청 본문의 최대 바이트 수입니다. 생략하면 Engine 자체 제한이 적용됩니다. |
| `handler(request, { params })` | `Request`와 경로의 매개변수를 받아 `Response`나 그 Promise를 반환합니다. 응답을 보내기 전에 클라이언트가 떠나면 요청의 `signal`이 중단됩니다. |

요청 본문은 Engine이 자체 라우트에서 받는 형식이어야 합니다. JSON(JSON 텍스트로 전달되므로 `request.json()`과 `request.text()`가 동작합니다), 일반 텍스트, multipart 폼 데이터(`request.formData()`)이며, 폼 데이터는 스트림으로 들어오고 본문 크기 제한을 받습니다. 1.868 이전에는 그 밖의 콘텐츠 유형에 핸들러가 실행되기 전에 Engine의 `415` 응답이 갑니다([Capability API 1.868](#capability-api-1868-fastify-routes-on-web-routes) 참고). JSON 응답은 Engine 자체 응답처럼 압축됩니다. 그 밖의 본문은 스트림으로 보내므로, 큰 파일도 `ReadableStream`에서 보낼 수 있습니다. 핸들러가 오류를 던지면 Engine의 오류 응답이 갑니다.

<a id="capability-api-1867-engine-pictures-and-private-files"></a>

### Capability API 1.867: Engine 이미지와 비공개 파일

일부 패키지는 Engine이 보관하는 이미지(아바타, 갤러리 이미지, Professor Mari의 스프라이트)를 읽거나, 이미지를 채팅의 아바타 폴더에 저장해 페르소나의 아바타로 만들거나, 사용자 계정만 읽어야 하는 백업을 보관합니다. 1.867 이전에는 이를 위해 `node:fs`와 폴더 경로(`context.dataDir` 또는 앱 자체의 폴더)가 필요했습니다. 다음 두 가지 추가 기능이 이를 대신합니다.

- `api.media`: Engine이 제공하는 URL로 읽는 Engine의 이미지(읽기 전용)와, 패키지가 채팅의 아바타 폴더에 저장하는 이미지.
- `api.files.write`와 `api.files.append`: 소유자만 읽을 수 있는 파일을 위해 `{ private: true }`를 받습니다.

둘 다 사용하기 위해 버전을 선언할 필요는 없습니다. 사용하기 전에 `api.media`를 확인하고, 이 멤버 없이는 패키지가 동작하지 않을 때만 1.867을 선언하세요. 두 추가 기능 모두 새 권한이 필요하지 않습니다.

```js
export async function activate({ api }) {
  // Professor Mari's profile picture, which ships with the app.
  const mari = await api.media.read("/sprites/mari/Mari_profile.png");
  // A character's avatar, by the URL its card holds, when it is small enough to send.
  const info = await api.media.stat(character.avatarPath);
  const avatar = info && info.size <= 8 * 1024 * 1024 ? await api.media.read(character.avatarPath) : null;
  // An outfit picture, kept in this chat's avatar folder, as the persona's avatar in every chat.
  const avatarPath = await api.media.saveChatAvatar(chatId, portraitBytes);
  await api.runtime.resources.updatePersona(personaId, { avatarPath });
  // A checkpoint only the user's account can read.
  await api.files.write("checkpoints/latest.json", JSON.stringify(checkpoint), { private: true });
}
```

<a id="read-the-engines-pictures"></a>

#### Engine 이미지 읽기

`api.media.read(url)`은 카드, 채팅, 게시물에 이미 들어 있는 URL을 받아 `{ bytes, mimeType, size, lastModified }`를 반환하고, 그 위치에 이미지가 없으면 `null`을 반환합니다. `bytes`는 `Uint8Array`이고, `mimeType`은 바이트가 나타내는 형식이며, `lastModified`는 `File.lastModified`처럼 밀리초 단위입니다. `api.media.stat(url)`은 `bytes`를 뺀 같은 값을 반환하므로, 패키지는 읽기 전에 크기를 확인할 수 있습니다. `?v=2` 같은 쿼리는 무시됩니다.

| URL | 이미지 | 권한 |
| --- | --- | --- |
| `/api/avatars/file/<name>` | 캐릭터 또는 페르소나의 아바타 | 없음 |
| `/api/avatars/npc/<chat id>/<name>` | 채팅의 아바타: 그 채팅에 나오는 인물의 초상화 또는 `saveChatAvatar`로 저장한 이미지 | `chat-read` |
| `/api/gallery/file/<chat id>/<name>` | 채팅 갤러리의 이미지 | `chat-read` |
| `/api/characters/<id>/gallery/file/<name>` | 캐릭터 갤러리의 이미지 | 없음 |
| `/api/characters/personas/<id>/gallery/file/<name>` | 페르소나 갤러리의 이미지 | 없음 |
| `/api/global-gallery/file/<name>` | Global gallery의 이미지 | 없음 |
| `/sprites/<path>` | 앱과 함께 제공되는 스프라이트(예: `/sprites/mari/Mari_profile.png`) | 없음 |

이 호출은 Engine 자체 파일 라우트와 같은 확인을 합니다. 링크를 따라간 뒤에도 파일이 데이터 폴더(함께 제공되는 스프라이트라면 앱 자체의 폴더) 안에 있어야 하고, 바이트가 확장자와 맞는 PNG, JPEG, WebP, GIF, AVIF 이미지여야 합니다. 갤러리 이미지는 갤러리에 항목이 없더라도 소유자의 폴더나 갤러리의 공유 폴더에서 읽습니다. 완전한 `https://` 주소 같은 다른 URL은 `null`을 반환합니다. `chat-read`가 없으면 채팅의 이미지를 읽을 때 메시지를 읽을 때처럼 오류가 발생합니다. 카드나 Global gallery의 이미지는 `api.runtime.resources`, `api.runtime.sprites`처럼 권한이 필요하지 않습니다.

<a id="save-a-picture-as-a-chats-avatar"></a>

#### 이미지를 채팅 아바타로 저장하기

`api.media.saveChatAvatar(chatId, bytes)`는 이미지를 새 이름으로 채팅의 아바타 폴더 `DATA_DIR/avatars/npc/<chat id>`에 저장하고, `/api/avatars/npc/<chat id>/<package id>_<32 hex digits>.png` 같은 URL을 반환합니다. 이 URL을 `avatarPath`로 `api.runtime.resources.updatePersona`에 넘기면 그 이미지가 페르소나의 아바타가 됩니다. 이 호출은 페르소나 자체를 바꾸므로, 새 아바타는 파일이 저장된 폴더의 채팅뿐 아니라 모든 채팅에 표시됩니다. 이미지는 PNG, JPEG, WebP, GIF, AVIF 중 하나여야 하며, 확장자는 바이트에서 정해집니다. `/`, `\`, `..`가 들어간 채팅 ID에는 호출이 오류를 냅니다.

Engine은 패키지가 삭제할 때까지 이 이미지를 보관합니다. `api.media.removeChatAvatar(url)`은 패키지가 저장한 이미지를 삭제하고, 이미 없으면 `false`를 반환합니다. 다른 이미지에는 오류를 내므로, 패키지가 Engine의 초상화나 다른 패키지의 이미지를 삭제할 수 없습니다. 두 호출 모두 `api.runtime.integrations.images.save`처럼 `storage` 권한이 필요합니다.

<a id="private-files"></a>

#### 비공개 파일

`api.files.write(path, data, { private: true })`와 `api.files.append(path, data, { private: true })`는 Marinara를 실행하는 계정만 읽고 쓸 수 있는 파일(모드 `0600`)을 남기며, 백업과 체크포인트에 씁니다. `append`는 이미 있는 파일도 비공개로 만듭니다. 이런 모드가 없는 Windows에서는 파일이 데이터 폴더의 나머지 부분과 같은 접근 권한을 받습니다.

<a id="capability-api-1868-fastify-routes-on-web-routes"></a>

### Capability API 1.868: Fastify 라우트를 웹 라우트로

이전 방식인 `registerPrivilegedRoutes`로 추가한 라우트는 Fastify가 파싱한 본문과 쿼리를 읽고, Fastify가 JSON으로 보낼 객체를 반환하며, 백업 `.zip` 같은 본문을 위해 콘텐츠 유형 파서를 추가하기도 합니다. 1.868부터는 `api.registerRoutes`도 이 모든 일을 하며, Fastify 라우트의 나머지를 무엇으로 바꾸는지는 목록 뒤의 표에 있습니다.

- 핸들러의 두 번째 인수에는 `query`와 `body`도 들어 있습니다. `query`는 쿼리 문자열이며, Fastify의 `request.query`처럼 두 번 이상 나온 이름은 값의 배열이 됩니다. `body`는 파싱된 JSON 본문이나 `text/plain` 본문의 텍스트로, Fastify의 `request.body`와 같으며, 그 밖의 본문에서는 `undefined`입니다. 본문은 계속 `Request`에도 들어 있습니다.
- 핸들러는 `Response` 대신 어떤 값이든 반환할 수 있습니다. Engine은 그 값을 상태 200의 JSON으로 보내고, `undefined`는 빈 200 응답으로 보냅니다. 다른 상태나 헤더가 필요하면 `Response`를 반환하세요.
- Engine에 파서가 없는 유형의 본문(`application/zip`, `application/octet-stream` 등)은 `415` 응답을 받는 대신 읽히지 않은 채 핸들러에 도착합니다. `request.arrayBuffer()`로 읽거나 `request.body`에서 스트림으로 읽으세요. 이 본문에는 라우트의 `bodyLimit`이 적용됩니다. 한도를 넘어 읽으면 `413` 오류로 실패하며, 핸들러가 이 오류를 그대로 던지면 Engine이 그 응답을 보냅니다. 이전 방식으로 추가한 라우트는 이런 본문에 계속 `415` 응답을 보냅니다.

패키지는 버전을 확인하지 않고 이 기능을 사용할 수 없습니다. 1.868 이전의 Engine은 `query`와 `body`를 넘기지 않고, `Response` 이외의 값을 반환하는 핸들러를 실패시키며, 다른 유형의 본문을 거부합니다. 그래서 이 기능에 의존하는 패키지는 1.868을 선언하거나 `api.runtime.capabilityApi`를 확인합니다.

| Fastify 라우트 | `api.registerRoutes`용 라우트 |
| --- | --- |
| `request.body`, `request.query`, `request.params` | 두 번째 인수의 `body`, `query`, `params` |
| `request.headers["x-name"]` | `request.headers.get("x-name")` |
| 객체 반환 | 똑같이 반환 |
| `reply.code(404).send(body)` | `return Response.json(body, { status: 404 })` |
| `reply.header(name, value)` | 핸들러가 반환하는 `Response`의 `headers` |
| 라우트 옵션의 `{ bodyLimit }` | 라우트의 `bodyLimit` |
| 라우트 본문용 `addContentTypeParser` | 필요 없음: `Request`에서 본문을 읽음 |

```js
await api.registerRoutes(
  [
    {
      method: "POST",
      path: "/battle",
      handler: (_request, { body, query }) => startBattle(body.runId, query.timeZone),
    },
    {
      method: "POST",
      path: "/restore",
      bodyLimit: 512 * 1024 * 1024,
      handler: async (request) => {
        const archive = new Uint8Array(await request.arrayBuffer());
        if (archive.length === 0) return Response.json({ error: "Upload a backup archive." }, { status: 400 });
        return Response.json(await startRestore(archive), { status: 202 });
      },
    },
  ],
  { prefix: "/api/my-package" },
);
```

<a id="capability-api-1869-media-routes"></a>

### Capability API 1.869: 미디어 라우트

`api.registerRoutes`의 라우트에는 Marinara 로그인으로 로그인한 브라우저, 이 컴퓨터 또는 관리자 시크릿이 필요합니다. 페이지는 API 호출에 관리자 시크릿을 함께 보내지만, `<video>`, `<audio>`, `new Audio()`, `<img>`는 시크릿도, 기억된 관리자 접근에 필요한 CSRF 헤더도 보내지 않습니다. 그래서 관리자 시크릿만 입력한 기기나 로그인을 설정하지 않은 신뢰할 수 있는 네트워크에서는 이런 라우트가 보내는 파일에 `403` 응답이 가지만, Engine 자체의 아바타, 갤러리 이미지, 동영상은 그곳에서도 로드됩니다.

이런 파일을 보내는 `GET` 라우트에 `media: true`를 설정하세요. 그러면 라우트에 `/api/avatars/file/<name>` 같은 Engine 자체 미디어 파일 라우트와 같은 접근 권한이 적용됩니다. 앱을 열 수 있는 기기는 모두 이 라우트를 로드할 수 있고, 앱을 열 수 없는 기기는 이전처럼 거부됩니다. 이 라우트로 가는 `HEAD` 요청에도 같은 접근 권한이 적용됩니다.

```js
await api.registerRoutes(
  [
    {
      method: "GET",
      path: "/clips/:name",
      media: true,
      handler: (request, { params }) => api.files.serve(`clips/${params.name}`, request, { contentType: "video/mp4" }),
    },
  ],
  { prefix: "/api/my-package" },
);
```

- 페이지가 로드할 파일을 보내는 라우트에만 사용하세요. 기기에서 연 어떤 페이지든 이 라우트를 로드할 수 있으므로, 라우트는 아무것도 바꾸면 안 됩니다.
- 다른 메서드의 라우트에 `media: true`를 설정하면 `registerRoutes`가 오류를 던집니다.
- 같은 Engine 실행 중에 패키지가 처음 `registerPrivilegedRoutes`로 등록한 경로는 Fastify가 라우트의 첫 등록에 있던 훅을 유지하므로, Engine이 다시 시작될 때까지 관리자 확인이 유지됩니다.
- 패키지가 1.869를 선언할 필요는 없습니다. 1.869 이전의 Engine은 `media`를 무시하고 관리자 확인을 유지하므로, 파일은 패키지의 다른 라우트가 동작하는 곳에서만 로드됩니다.

<a id="capability-api-1885--agent-content-packs"></a>
### Capability API 1.885 – 에이전트 콘텐츠 팩

공식 에이전트 ZIP의 v2 매니페스트에서 `contributions.contentPacks`를 선언할 수 있습니다. 각 항목에는 `id`, `name`, `required`, `bytes`(인덱스와 파일의 합계)와 `sha256`(인덱스)가 들어갑니다. 일반 에이전트에서는 이 필드를 생략하세요. 팩을 사용하는 에이전트는 `capabilityApi`를 `{"major":1,"minor":885}` 또는 그보다 높은 1.x 버전으로 설정하세요. 엔진이 `contributions.contentPacks`를 인식하지 못하면 카탈로그에서 해당 에이전트 항목 전체를 건너뜁니다.

팩 ID는 1~48자로 지정하세요. ASCII 영문 소문자와 숫자로 이루어진 그룹 사이에 하이픈을 하나씩 넣으세요(`city-art-2`). 팩 이름은 비워 두지 말고 100자 이내로 한 줄에 작성하세요. SHA-256 해시는 64자리 16진수로 쓰고 영문자는 소문자로 입력하세요.

Marinara-Agents의 해당 브랜치에 `artifacts/content-packs/<agent>/<sha256>/index.json`와 파일을 함께 게시하세요. 인덱스의 `files`에는 각 파일의 상대 경로 `path`, 크기 `bytes`, `sha256`를 적습니다.

각 경로는 확장자를 포함해 160자 이내로 작성하세요. 폴더 이름과 확장자를 제외한 파일 이름에는 ASCII 영문자, 숫자, `_`, `-`만 사용할 수 있습니다. 폴더는 `/`로 구분하세요. 확장자는 소문자로 쓰고 바로 앞에 마침표를 하나만 붙이세요(`.json`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`).

루트의 `index.json`은 팩 인덱스용이므로 루트에 넣는 다른 파일에는 다른 이름을 지정하세요. 하위 폴더에서는 `cards/index.json` 같은 경로를 사용할 수 있습니다. 파일을 하나 이상 나열하고 각 파일의 바이트 수를 양수로 지정하세요. 각 `.json` 파일에는 유효한 JSON이 있어야 합니다. 이미지 확장자는 실제 형식과 일치해야 합니다. JPEG에는 `.jpg`와 `.jpeg`를 모두 사용할 수 있습니다.

에이전트는 합계 1 GiB까지 최대 32개 팩을 선언할 수 있습니다. 각 팩에는 파일당 최대 16 MiB인 파일을 1,024개까지 넣을 수 있습니다. 인덱스는 512 KiB, 인덱스를 포함한 팩 전체는 256 MiB를 넘지 않아야 합니다. 팩 ID와 인덱스 해시는 각각 달라야 합니다. 파일 경로는 대소문자를 구분하지 않아도 고유해야 합니다.

`GET /api/capability-packages/:id/content-packs/:packId/assets/*`로 설치된 파일을 읽으세요. 선택하지 않은 팩은 `404`를 반환합니다. 팩을 업데이트하려면 에이전트의 새 버전을 게시하세요. 사용자는 필수 팩과 이미 선택한 팩을 함께 확인합니다.

<a id="capability-api-1882-a-rulesets-choose-your-action-fights"></a>
### Capability API 1.883: 정해진 수의 파일에 저장하는 패키지 테이블

`context.app.db._fileStore.registerTables(tables, { groupRows: true })`는 지정한 각 테이블의 행을 행마다 파일 하나가 아니라 32개 파일에 보관하며, 큰 테이블은 이렇게 하면 훨씬 빨리 열립니다. 오래된 Engine은 두 번째 인수를 무시하고 행마다 파일 하나를 유지하므로 패키지에서 버전을 선언할 필요가 없습니다. `groupRows`를 사용하는 패키지는 컴퓨터에서도 Promise가 반환되므로 항상 `registerTables`를 `await`로 기다려야 합니다. 그러면 Engine은 행을 짧은 단계로 나누어 읽으며 그동안에도 요청에 계속 응답합니다.

Engine은 이 옵션과 함께 테이블을 등록할 때 기존 테이블을 백그라운드에서 변환하고 이전 행의 아카이브를 보관합니다. Engine이 실행 중일 때 업데이트된 패키지는 다음에 Engine을 시작할 때 변환됩니다. 변환된 테이블은 이후 패키지 버전에서 옵션을 빼도 변환된 상태로 남습니다. 저장 형식 14보다 오래된 Engine은 변환된 데이터로는 시작을 거부합니다. `docs/development/file-storage.md`를 참고하세요.

### Capability API 1.882: 규칙 집합의 Choose Your Action 전투

규칙 집합 정의에는 보드 없는 턴제 스타일인 Choose Your Action의 전투 방식을 정하는 `cya`를 넣을 수 있습니다. 누군가 행동을 고르면 그 대상이 대응할 수 있고, 규칙 집합 자체의 주사위를 굴린 뒤 파일에 정해진 결과를 적용합니다. `cya`가 있고 `combat`이 없는 규칙 집합은 이 스타일로 플레이하며, `combat`도 있으면 선택할 수 있는 스타일이 하나 늘어납니다. 필수 항목은 `actions`, `health`, `foes`뿐이며 어느 부분도 특정 시스템에 종속되지 않습니다.

- `order`, `turn`: 행동 순서(파티 먼저 또는 시트 수치 순)와 턴당 주 행동 및 보너스 행동 횟수입니다.
- `actions`: 할 수 있는 행동입니다. 각각 `check`, 허용하는 `answers`, `cost`, `extras`와 승리, 무승부, 패배 시의 결과를 담습니다. `answers`는 대상이 할 수 있는 대응(회피, 반격, 엄폐물로 뛰어들기)입니다.
- `compare`: 두 굴림을 결과 `bands`로 비교할지, `totals`로 비교할지 정합니다.
- `health`: `pool`에서 차감하는 피해(방어구, 중상과 죽어 가는 상태 포함), 후유증이 있는 `boxes`에 표시하는 피해, 또는 일정 수의 `steps`가 필요한 위험입니다.
- `weapons`, `range`, `crowded`, `best`: 시트의 무기 목록이 뜻하는 것, 거리가 사격을 어렵게 만드는 방식, 가장 큰 피해를 주는 구간입니다.
- `spends`, `invoke`, `pool`, `concede`: 주사위를 굴린 뒤 파티와 적이 지불하는 대가입니다.
- `dread`: 생물을 목격했을 때 치르는 대가와 무너지는 시점입니다. `breaks`는 한 번에 일정량을 잃는 경우이며, `limits`는 수치가 올라 다른 수치의 일정 비율에 도달하거나 내려서 특정 값에 도달하는 경우입니다. 둘 다 전투 밖에서 해당 내성 판정을 할 때도 적용되며, 그때의 발작은 Game Master에게 전달됩니다.
- `zones`, `chase`, `places`, `conditions`, `ends`: 서 있는 위치, 달리는 방식, 장소가 주는 이점, 상태가 굴림에 미치는 영향, 수치가 가득 차거나 비었을 때의 의미입니다.
- `foes`: 이야기에서 만들어 낸 사람과 사물에 적용할 `grades`, 그리고 파티원 한 명과 비교한 `threat`가 있는 `creatures`입니다.

시트의 수치는 `{ "skill": "dodge" }`로 씁니다(`save`, `ability`, `derived`, `field`, `track`, `pool`도 사용 가능). 적은 자체 `numbers`에서 같은 id를 읽으며, 여기서 `any`는 따로 이름을 적지 않은 모든 기술과 내성을 뜻합니다. 피해는 `1d10+db`나 `margin`처럼 주사위, 숫자와 단어의 합으로 쓰며, 단어의 뜻은 `amounts`에 정의합니다.

캐릭터는 시트에 있는 무기와, 가방에 든 무기 중 `weapons.known`에 이름이 있는 무기로 싸울 수 있습니다.

무기는 장전할 `ammo`를 지정할 수 있으며 탄약은 가방에서 가져옵니다. 전투를 시작할 때 파티가 해당 무기용으로 소지한 탄약 수만큼, 최대 `shots`까지 장전하므로 아무도 탄약을 가지고 있지 않은 총은 비어 있습니다. `weapons.take`는 쓰러진 동료의 무기를 줍는 행동이며, `weapons.crossfire`는 동료와 근접전을 벌이는 상대를 향한 사격을 더 어렵게 만듭니다.

1.882보다 오래된 버전을 선언한 정의에 `cya`가 있으면 설치 시 거부됩니다.

### Capability API 1.880: 시트의 값을 바꾸는 판정

주사위를 굴리는 데 대가가 따르는 시스템을 위해 규칙 집합에 넣을 수 있는 선택적 항목 세 가지입니다.

- `resolution.marks`: 굴림의 결과로, 굴린 캐릭터의 시트에 자동으로 기록되는 내용입니다. 각각 `on`(`always`, `success`, `failure`, `critical-success`, `critical-failure`, `complication`, `dark-highest`, `exact`)을 가지며, 특정 결과 구간(`bands`)이나 일부 `skills`, `saves`, `abilities`로 한정할 수 있습니다. `track`이나 `pool` 하나를 `amount`만큼 `up` 또는 `down` 방향으로 움직입니다. `amount`는 숫자, 주사위, 지정한 숫자에서 가장 높은 눈을 뺀 값(`{ "lessHighest": 6 }`) 또는 `"stakes"`입니다. `"stakes"`의 값은 Game Master가 판정에 `stakes="1/1d6"`(성공 시, 실패 시 순서) 형식으로 씁니다.
- `resolution.buys`: 플레이어가 트랙이나 풀에서 비용을 내고 살 수 있는 것입니다. `dice`는 풀을 던지는 판정 종류에서 굴리기 전에 삽니다. `bonus`는 실패한 굴림이 성공하는 데 필요한 횟수만큼, `most`를 한도로 더합니다. 그래도 성공할 수 없으면 비용이 들지 않습니다. `reroll`은 실패한 판정을 다시 굴립니다. Game Master는 판정에 `buy="id"`를 씁니다.
- 일반 트랙의 `atMax`와 `atMin`: 함께 움직일 다른 트랙, 설정할 실시간 상태, 트랙이 되돌아갈 값(`resets`), Game Master에게 전할 문구입니다.

이때 기록에는 `bought="…"`와 `marked="…"`가 남으며, Game Master는 둘 중 어느 것에 대해서도 시트 명령을 쓰지 않습니다. 이 중 하나라도 있는 정의는 1.880보다 오래된 선언에서는 설치 시 거부됩니다.

### Capability API 1.879: 빈손, 거리가 멀어지면 풀리는 붙잡기, 예산 하한

- `combat.contests`의 겨루기는 빈 아이템 슬롯(`freeSlot`)을 요구할 수 있습니다. 빈 슬롯이 없으면 그 겨루기는 제공되지 않습니다.
- 겨루기가 부여한 상태는 보유자가 승자에게서 정해진 거리보다 멀어지면 끝날 수 있습니다(`onWin.applies[].endsAway`).
- 인카운터 예산에는 전투의 가치가 최소한 도달해야 하는 예산의 비율인 `combat.threat.budget.floor`를 설정할 수 있습니다. 즉석에서 만든 상대의 등급을 한 번에 하나씩 올려 그 비율에 도달하게 합니다.
- 이 키들을 사용하려면 해당 버전이 필요합니다. 1.879 이전의 Engine은 이 키들이 있는 규칙 집합을 거부하므로, 하나라도 사용하는 규칙 집합은 1.879를 선언합니다. 권한은 필요하지 않습니다.

### Capability API 1.877: 휴대폰용 서버 파일

휴대폰 앱(#11270)은 Node 없이 자체 웹 뷰 안에서 Engine을 실행합니다. 그곳에서는 패키지의 `server.mjs`를 불러올 수 없습니다. 웹 뷰에는 `node_modules`가 없고, 웹 뷰 자체의 `await`를 쓰는 코드는 Engine이 추적하는 채팅 잠금과 저장소 트랜잭션을 잃기 때문입니다. 그래서 패키지는 같은 서버를 휴대폰용으로 한 번 더 빌드해 함께 담고, `entrypoints.phoneServer`에 그 이름을 적습니다:

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 877 },
  "entrypoints": { "server": "server.mjs", "phoneServer": "phone-server.js" }
}
```

- 휴대폰용 파일은 다른 파일과 마찬가지로 크기와 SHA-256과 함께 `files`에 적으며, `entrypoints.server`도 있어야 합니다.
- 컴퓨터나 Termux의 Node에서 실행되는 Engine은 이 파일을 검증하지만 불러오지는 않습니다. 휴대폰 앱도 모든 파일을 검증하고, `server` 대신 휴대폰용 파일을 실행합니다.
- 휴대폰 앱에서 `server`가 있고 `phoneServer`가 없는 패키지는 설치된 채로 꺼져 있습니다. 데이터와 버전은 그대로 유지됩니다.
- 이 키를 사용하려면 해당 버전을 선언해야 합니다. 1.877 이전의 Engine은 이 키가 있는 매니페스트를 거부하므로, 이 키가 있는 패키지는 1.877을 선언합니다.

#### 휴대폰용 파일 빌드하기

Engine 자체 도구로, 패키지가 설치된(`pnpm install`) Engine 체크아웃에서 빌드하세요. 명령으로 쓸 때:

```bash
node scripts/build-package-phone-server.mjs path/to/server.mjs --out path/to/phone-server.js
```

패키지의 빌드 스크립트에서 쓸 때는 `entry`를 제외한 모든 옵션이 esbuild로 전달됩니다:

```js
const { buildPackagePhoneServer } = await import(`${engineRoot}/scripts/build-package-phone-server.mjs`);
const { text } = await buildPackagePhoneServer({ entry: "src/server.ts" });
```

이 도구는 `zod`처럼 서버가 가져오는 것을 파일에 묶습니다. 휴대폰에서 실행할 수 없는 것을 찾으면 실패하며, 찾은 것을 그것이 들어 있는 파일과 함께 나열합니다:

- `node:net`처럼 휴대폰에 해당 버전이 없는 Node 모듈, 또는 `node:os`의 `cpus`처럼 휴대폰 버전에 없는 함수;
- `sharp`처럼 Node 자체가 필요한 패키지;
- 빌드가 볼 수 없는 것의 `import()`나 `require()`;
- 함수 밖의 `await`.

`require()`가 돌려주는 값에서 읽은 함수나, `__dirname`처럼 CommonJS 파일에만 있는 이름은 확인하지 않습니다. 이런 것은 패키지가 실행될 때 실패합니다.

#### 휴대폰에서 서버가 쓸 수 있는 것

- `activate(context)`는 컴퓨터에서와 같은 `api`를 받습니다. `context.app`은 Engine 자체 라우터로, Engine이 쓰는 Fastify 호출을 받아들이지만 Fastify 자체는 아닙니다. `context.dataDir`은 앱 저장소 안의 경로입니다.
- `async_hooks`, `crypto`, `fs`, `fs/promises`, `os`, `path`, `stream`, `stream/promises`, `string_decoder`, `url`, `util`, `zlib`에는 Engine이 휴대폰에서 쓰는 함수와 패키지만 부르는 몇 가지 함수가 들어 있습니다. `AsyncLocalStorage`에는 `run`, `exit`, `getStore`가, `AsyncResource`에는 `runInAsyncScope`와 `bind`가, `zlib`에는 `deflateSync`와 `inflateSync`가 있습니다.
- `node:os`의 `homedir()`은 `/`를 돌려줍니다. 이 폴더에는 앱의 파일이 없고 파일을 둘 수도 없습니다. 그곳에서 읽으면 컴퓨터에 없는 파일처럼 `ENOENT`로 실패하고, 쓰면 `EROFS`로 실패합니다.
- `import.meta.url`은 설치된 파일 중 `server`의 주소로 읽히므로, 여기서 만든 경로로 서버 옆의 파일을 찾을 수 있습니다.
- 채팅 잠금이나 `AsyncLocalStorage` 값처럼 서버가 한 번의 호출 동안 유지하는 것은 `await`, 프로미스, 타이머를 거쳐도 남아 있습니다. `ReadableStream`의 `pull`이나 이벤트 리스너처럼 웹 뷰가 직접 부르는 콜백에는 전달되지 않습니다. 그곳에서 같은 호출이 잠근 채팅의 작업을 기다리지 마세요. 둘이 서로를 계속 기다리게 됩니다.
- 파일은 `node:fs/promises`나 `api.files`로 읽으세요. 휴대폰은 저장소를 비동기로만 읽으므로 `readFileSync`는 오류를 던집니다.
- `fetch`는 컴퓨터에서처럼 `http://127.0.0.1`이나 `http://localhost`로 Engine 자체 API에 연결됩니다. 포트는 `process.env.PORT`의 값이고, 설정되어 있지 않으면 7860입니다. 앱이 요청에 직접 응답하고 컴퓨터와 똑같이 확인하므로 같은 헤더를 보내세요. 라우트가 받은 요청에서 포트를 가져오지 마세요. 휴대폰에서는 그것이 Engine이 응답하는 포트가 아닙니다.
- Engine은 시작을 마친 뒤에만 자기 주소에서 응답합니다. Engine이 시작하는 동안 `activate`에서 보낸 요청은 그곳에서 실패합니다.
- `fetch`는 그 밖의 모든 주소에 앱을 통해 연결됩니다.
- `context.app.db._fileStore.registerTables(tables)`는 `await`로 기다리세요. 휴대폰에서는 Promise를 반환하고 먼저 테이블의 파일을 읽으므로, Promise가 이행될 때까지 해당 테이블에 대한 쿼리는 실패합니다. 컴퓨터에서는 호출이 끝나기 전에 테이블을 등록합니다. 단, 패키지가 `groupRows`를 전달하는 경우는 예외입니다(Capability API 1.883 참고).
- `api.files.adoptLegacyFolder`는 컴퓨터의 프로필이나 백업과 함께 들어온 이전 폴더를 복사합니다. 휴대폰의 저장소는 파일 시간을 스스로 정하므로, 각 복사본에는 원본의 날짜가 아니라 복사한 시간이 기록됩니다.

<a id="compatibility-migration"></a>

## 호환성 마이그레이션

업그레이드 후 처음 실행할 때는 다음과 같이 동작합니다:

- 사용자 지정 에이전트는 그대로 둡니다;
- 해당 설치 환경에서 보이던 기존 내장 에이전트는 모두 설치된 것으로 기록합니다;
- 지도, Conversation 통화, Conversation 게임은 이전과 같은 상태로 계속 쓸 수 있습니다;
- 채팅별 설정, 스냅샷, 게임 상태, 통화 기록, 에이전트 기억은 그대로 남습니다;
- 마이그레이션은 여러 번 실행해도 결과가 같으며, 기존 기능 항목이 모두 안전하게 저장된 뒤에야 완료로 기록합니다.

예전 패키지 아티팩트는 마이그레이션 원본으로 공식 카탈로그에 계속 남아 있습니다. 새로 설치한 환경에서는 직접 설치하기 전까지 이 패키지들이 보이지도, 활성화되지도 않습니다.

## 제거

패키지를 제거하면 현재 채팅에서 선택된 목록에서 빠지고, 에이전트 설정과 다운로드한 실행 파일이 삭제되며, 필요하면 다시 시작할 때 런타임이 분리됩니다. 지난 채팅, 메시지, 지도 스냅샷, 통화 요약, 완료된 게임 기록은 계속 읽을 수 있어서 패키지를 지워도 지금까지 만든 결과가 사라지지 않습니다. 과거 도메인 데이터를 완전히 지우는 것은 별도의 명시적인 조작입니다.

제거할 때는 매번 확인을 거칩니다. 영향을 받는 채팅은 기록이 깨지지 않은 채 기본 화면으로 돌아갑니다.

## 카탈로그 화면

**Agents**(에이전트) 패널에는 Characters 패널과 Personas 패널에서 Card browser를 여는 `Download` 버튼에 대응하는 `Agent organizer` 컨트롤이 있습니다. 이 컨트롤을 누르면 전체 화면 라이브러리가 열리고, 검색, 패키지 종류, 호환 정보, 설치/업데이트 상태, 권한, 저장 공간 사용량, 문서, 제거 컨트롤을 화면 크기에 맞춰 보여 줍니다.

데스크톱에서는 스토어 페이지 옆의 사이드바에 검색, 모드 필터, 섹션을 보여 줍니다. 모바일에서는 페이지 위에 검색, 모드 필터, 섹션 칩을 보여 줍니다. 에이전트 페이지가 목록을 대신하며, 명확한 뒤로 가기와 손가락으로 누르기 쉬운 크기의 조작 버튼을 제공합니다. 비어 있음, 오프라인, 호환되지 않음, 다운로드 손상, 설치 중단, 업데이트, 롤백, 다시 시작 필요 상태도 모두 완전히 지원합니다.

## 분리 완료 기준

분리는 다음 조건을 모두 만족해야 끝난 것으로 봅니다. 기본 배포용 클라이언트와 서버 번들에 패키지 구현이 더 이상 들어 있지 않고, 새로 설치한 환경에서는 패키지를 다운로드하지 않으면 해당 기능을 활성화할 수 없으며, 업그레이드한 환경에서는 기능이 그대로 유지되고, 패키지 설치/업데이트/제거가 데스크톱, 모바일, Termux 호환 파일 시스템에서 모두 통과해야 합니다.

### Capability API 1.30: 부상 트랙, 판정 자원 소비, 부상 트랙을 사용하는 전투

규칙 집합의 `live.tracks` 항목이 `levels`와 `kinds`를 선언하면 범위가 있는 정수 대신 부상 트랙이 됩니다. 각 칸에 이름과 페널티가 있는 열에 캐릭터의 현재 부상을 표시합니다. `levels`는 좋은 상태부터 나쁜 상태 순서의 1~16단계이며 각각 `label`과 정수 `penalty`를 가집니다. `kinds`는 트랙에 표시할 피해 1~6종류이며 각각 `id`, 짧은 `label`, 서로 다른 `severity`를 가집니다. 둘은 함께 사용합니다. 표시할 곳이 없으므로 `levels` 없는 `kinds`는 거부합니다. `resolution.penaltyFrom`은 모든 굴림에 적용할 페널티의 트랙을 지정합니다. `dice-pool`에서는 그만큼 주사위를 빼되 `pool.min` 아래로 내리지 않고, `dice-sum`에서는 고정 수정치로 적용합니다.

1.30에서는 다음 기능도 추가되었으며, 하나라도 제공하는 패키지는 1.30을 선언합니다:

- `combat.health`는 풀 대신 부상 트랙을 지정할 수 있으며 이때 `combat.damageKinds`가 피해 타입별 표시를 정합니다. `default`, 선택적 `byType` 맵, `marks`로 구성됩니다. 마지막 값은 명중한 타격당 한 칸인 `per-blow` 또는 피해 굴림을 체력 단계로 세는 `per-point`입니다. 부상 트랙에는 `damageKinds`가 필수이며 풀에는 금지됩니다.
- `resolution.spend`(`dice-pool` 전용)는 판정에 소비할 풀, 한 번의 지불 비용, 얻는 것이 `successes`인지 `dice`인지, 한 굴림의 상한 `perCheck`를 정합니다.
- 카탈로그 항목의 `mechanics.check`는 캐릭터가 실제 선택한 항목이 판정에 주는 효과입니다. `reroll`(`upTo`와 `once` 또는 `until`), `dice`, `successes`, `threshold`가 있으며 이것도 풀 전용입니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 30 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

부상 트랙의 길이는 단계 수이므로 `min`은 0이고 `max`는 `levels.length`입니다. 다르게 선언한 파일은 조용히 고치지 않고 거부합니다. `resolution.penaltyFrom`이 가리키는 것은 부상 트랙이어야 합니다. 일반 트랙에는 적용할 페널티가 없습니다.

1.20~1.28과 같은 이유로 버전 선언이 필수입니다. `levels`, `kinds`, `penaltyFrom`, `damageKinds`, `resolution.spend`, `mechanics.check`를 읽지 못하는 Engine은 규칙 집합 파일 전체를 거부하므로, 설치는 검증된 `ruleset.json` 바이트를 읽어 오래된 버전을 선언한 패키지를 거부합니다. 트랙이 일반 숫자이고 체력이 풀이며 판정 소비를 선언하지 않은 규칙 집합은 변하지 않습니다.

### Capability API 1.29: 규칙 집합 전투의 한 턴이 할 수 있는 일

`combat` 블록과 전투가 읽는 카탈로그 항목에 선택적 기능 다섯 가지를 추가합니다.

- 한 번 명중하면 첫 피해 외에 최대 세 개의 추가 피해를 줄 수 있습니다. 카탈로그 항목의 `mechanics.plus`와 생물 행동의 `damage.plus`는 각각 `{ dice?, flat?, type?, save?: { save,
difficulty?, onSuccess: "none" | "half" } }`입니다. 각각 따로 굴리고 타입을 적용하며 치명타로 각각 두 배가 되고 대상이 각각 내성을 굴립니다. 그래도 타격 전체에 대한 집중 판정과 쓰러짐 판정은 각각 한 번입니다.
- `combat.attacks[].strikes`는 목록 예산 한 번을 소비해 얻는 공격 수를 지정하는 값 참조입니다. 남은 횟수는 턴 끝까지 보관하며 남아 있는 동안 해당 목록의 모든 행은 예산을 쓰지 않습니다.
- `mechanics.free`는 예산을 쓰지 않고, `mechanics.gives`는 이번 턴에만 예산을 돌려주며 각 예산의 최댓값을 넘지 않습니다. `mechanics.standard`는 소유자가 다른 예산으로 지정한 표준 행동을 사게 합니다. `gives` 또는 `standard`를 선언하는 `utility` 항목은 제외하지 않고 메뉴에 제공합니다.
- 새 항목 종류 `rider`와 생물 자체의 `riders`는 턴이나 라운드의 조건에 맞는 첫 명중에 추가 피해를 줍니다. 자동으로 적용되는 효과이며 메뉴에는 나오지 않습니다.
- 닫힌 상태 효과 목록에 `own-saves-advantage`, `own-saves-disadvantage`, `resist-all`, `cannot-target-source`, `cannot-approach-source`를 추가합니다. 상태는 `saves`로 대상 내성을 좁히고, `whileSourceInSight`로 원인이 시야에 있을 때만 적용하거나, `endsWhenSourceDown`으로 원인이 쓰러지면 끝낼 수 있습니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 29 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

1.20~1.28과 같은 이유로 버전 선언이 필수입니다. 이 키를 읽지 못하는 Engine은 규칙 집합 전체나 해당 키를 담은 카탈로그 파일 전체를 거부하므로, 설치는 `ruleset.json`과 선언된 모든 `catalogs/<id>.json`의 검증된 바이트를 읽어 오래된 버전 선언이면 둘 다 거부합니다. 권한이 필요 없으며 아무것도 선언하지 않은 규칙 집합은 변하지 않습니다.

### Capability API 1.28: 보드 위의 규칙 집합 전투

규칙 집합의 `combat` 블록은 전장 한 칸이 나타내는 거리를 정할 수 있습니다(`distance: { label, perCell }`). 이 키가 없으면 전투에서 위치를 사용할 수 없습니다. 이 블록은 다음 키도 선언할 수 있습니다. `ranged`는 일반 사거리 밖에서 사격하거나 적이 인접한 칸에 있을 때 사격하는 경우의 페널티를 정합니다. `cover`는 공격 굴림의 기준이 되는 방어에 엄폐가 더하는 값을 정합니다. `opportunity`는 멀어지는 상대를 공격할 때 소비하는 예산을 정합니다. 공격 목록은 `reach`와 `range`를 목록의 열에서 읽거나 모든 행에 공통값으로 쓸 수 있습니다. 생물 행동의 `range`는 단순 숫자 대신 `{ "normal": 30, "long": 120 }`일 수도 있습니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 28 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

`distance` 없이 `ranged`, `cover`, `opportunity` 또는 무기 근접 거리나 사거리를 선언하면 가져오기에서 거부합니다. 칸의 크기 없이는 의미가 없기 때문입니다. 보드는 전술 전투 자체의 생성기, 지형, 배치를 사용하므로 이 버전은 두 번째 전장 모델이나 권한을 추가하지 않습니다.

1.20~1.27과 같은 이유로 버전 선언이 필수입니다. 이 키를 읽지 못하는 Engine은 규칙 집합 전체 또는 사거리가 쌍인 생물을 담은 카탈로그 전체를 거부합니다. 따라서 설치는 `ruleset.json`과 선언된 모든 `catalogs/<id>.json`의 검증된 바이트를 읽고 오래된 선언이면 둘 다 거부합니다. 거리를 선언하지 않은 규칙 집합은 변하지 않습니다.

### Capability API 1.27: 규칙 집합 생물 도감

규칙 집합 카탈로그는 `"holds": "creatures"`를 선언해 시트 행 대신 생물 능력치 블록을 담을 수 있습니다. 생물은 `combat` 블록이 선언하는 숫자로 작성합니다. 체력은 숫자 또는 전투 시작 시 굴리는 주사위이며, 방어, 우선권 수정치, 시트 자체 ID로 된 능력치와 내성 수정치, 저항·취약·면역인 피해 타입, 면역인 상태, 위협 단계, GM이 보는 특성을 포함합니다. 행동은 명중, 내성 요구, 상태 적용, 사용 횟수 제한, 재충전 굴림, 한 예산으로 블록의 다른 행동을 순서대로 해결하거나 자체 특수 점수로 구매하는 형태일 수 있습니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 27 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/beasts.json"] } }
}
```

생물 카탈로그는 `feeds`를 선언하지 않으며 시트 편집기 선택기에 나오지 않습니다. 시트가 아니라 전투가 읽습니다. 전투 디렉터의 `ruleset` 스타일이 설치된 규칙 집합의 `combat` 블록과 도감을 그대로 쓰므로 별도의 Capability API 버전은 필요 없습니다.

1.20~1.26과 같은 이유로 버전 선언이 필수입니다. `holds`나 항목의 `creature`를 읽지 못하는 Engine은 규칙 집합 전체 또는 해당 카탈로그 전체를 거부하므로, 설치는 `ruleset.json`과 선언된 모든 `catalogs/<id>.json`의 검증된 바이트를 읽어 오래된 선언이면 둘 다 거부합니다. 권한이 필요 없으며 도감 없는 규칙 집합은 변하지 않습니다.

<a id="capability-api-126-ruleset-combat"></a>

### Capability API 1.26: 규칙 집합 전투

규칙 집합은 선택적 최상위 `combat` 블록으로 전투를 자체 숫자로 어떻게 판정하는지 정할 수 있습니다. 무엇을 무엇에 맞서 굴리는지, 행동 경제, 시트의 어느 목록이 공격이고 어느 목록이 능력인지, 상태가 어떤 효과를 내는지, 집중, 캐릭터가 0이 되면 어떻게 되는지, 어떤 피해 유형이 있는지, 상대를 고르는 위협 단계의 척도를 정합니다. 같은 릴리스에서 카탈로그 항목의 `mechanics`는 대상을 몇 명 고르는지, 항상 명중하는지, 어떤 상태를 적용하는지, 임시 점수를 얼마나 주는지, 시트에 따라 어떻게 커지는지, 어떤 예산을 소모하는지 정할 수 있습니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 26 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

`combat`을 선언한 규칙 집합 게임은 전투 디렉터가 켜져 있으면 전투 화면에서 이 블록으로 싸웁니다. 없는 규칙 집합은 이전처럼 `battle` 블록이나 플레이어의 Classic 또는 Tactical 설정을 사용합니다.

1.20~1.25와 같은 이유로 버전 선언이 필수입니다. `combat`이나 새 `mechanics` 키를 읽지 못하는 Engine은 규칙 집합 전체 또는 해당 키를 담은 카탈로그 전체를 거부하므로, 설치는 `ruleset.json`과 선언된 모든 `catalogs/<id>.json`의 검증된 바이트를 읽어 오래된 선언이면 둘 다 거부합니다. 권한은 필요 없으며 둘 다 없는 규칙 집합은 변하지 않습니다.

### Capability API 1.25: 레이어와 세계 지침

규칙 집합은 선택적 최상위 `layers` 배열로 Low magic, Hard winter 같은 이름 붙은 변형을 선언할 수 있습니다. 플레이어가 게임 생성 시 켜며 게임 전체 수명 동안 고정 정보에 보존합니다. 같은 릴리스는 기본 `gm` 블록에 선택적 `worldGuidance` 문자열을 추가합니다. 세계 생성이 설정 때 한 번 읽어 파티가 사용할 규칙에 세계관을 맞춥니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 25 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

레이어는 정해진 종류의 효과만 가질 수 있으며, 각 효과는 선택지를 제거하거나 텍스트를 덧붙입니다. 규칙 집합 지침 뒤에 안내를 추가하고, enum 필드에서 값을 제거하고, 같은 판정 종류의 난이도 단계로 교체하며, 시트 편집기 선택기에서 카탈로그 항목을 숨깁니다. 1.64부터는 규칙 집합의 화폐에서 동전을 뺄 수 있고, 1.813부터는 시장에서 판매자와 상품을 빼고 전리품 표를 교체할 수도 있습니다. 새 항목을 추가하지 않아 어떤 레이어를 골라도 시트를 읽을 수 있으며, 패키지 코드나 추가 모델 호출이 없습니다. 레이어는 규칙 집합 자체의 파일에서만 선언할 수 있습니다.

1.20~1.24와 같은 이유로 버전 선언이 필수입니다. `layers`나 `gm.worldGuidance`를 모르는 Engine은 규칙 집합 파일 전체를 거부하므로, 설치는 `ruleset.json`의 검증된 바이트를 읽어 오래된 선언이면 둘 다 거부합니다. 권한이 필요 없으며 둘 다 없는 규칙 집합은 변하지 않습니다.

### Capability API 1.24: 주사위 풀

규칙 집합의 `resolution`은 `"dice-sum"` 대신 `"kind": "dice-pool"`을 선언할 수 있습니다. 그러면 판정에서 캐릭터 시트에 적힌 수만큼 주사위를 던지고 목표값에 도달한 주사위를 셉니다. 선택적으로 두 배로 세는 면, 폭발하는 면, 상쇄하는 면, 대실패, 뛰어난 성공을 정할 수 있고, Game Master가 판정 하나에 더하거나 뺄 수 있는 상황별 주사위의 범위도 정할 수 있습니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 24 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

시트 형식은 바뀌지 않습니다. `dice-sum`에서 굴림에 더하는 값이 여기서는 주사위 수가 됩니다. 그래서 이 방식에는 새 시트 어휘도, 편집기 슬롯도, 패키지 코드도 없습니다.

1.20~1.23과 같은 이유로 버전 선언이 필수입니다. `dice-sum`만 아는 Engine은 규칙 집합 파일 전체를 거부하므로, 설치는 `ruleset.json`의 검증된 바이트를 읽어 오래된 선언 아래의 `dice-pool` 판정을 거부합니다. 권한은 필요 없으며 주사위를 합산하는 규칙 집합은 변하지 않습니다.

### Capability API 1.23: 연동되는 카탈로그 값

카탈로그 항목의 행은 선택적 `scaled` 맵을 담을 수 있습니다. 플레이어가 입력하는 대신 규칙 집합이 값을 계산하는, 그 행 자체의 숫자 열을 최대 4개까지 지정합니다. 각각은 선택적 단계 표가 붙은 일반 값 참조이므로, 형식에 새 산술 연산을 추가하지 않고도 직업 자원이 레벨을 따르고 기능의 사용 횟수가 능력치를 따르게 할 수 있습니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 23 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

값은 시트를 편집할 때 계산하며 읽을 때는 계산하지 않습니다. 따라서 라이브 상태, Game Master 프롬프트 블록과 전투 연결은 계속 저장된 숫자를 읽습니다.

연동 행은 `ruleset.json` 안이나 `catalogs/<id>.json` 자산에 놓을 수 있습니다. 매니페스트는 둘을 자산으로 선언하지만 내부 키를 보여 주지 못하므로 설치가 양쪽 검증된 바이트를 읽어 1.23보다 오래된 선언의 `scaled` 키를 거부합니다. 1.21의 `catalogs`, 1.22의 `battle`과 같은 방식입니다. 오래된 Engine의 엄격한 스키마도 파일 전체를 거부합니다. 권한은 필요 없으며 카탈로그에 `scaled` 값이 없는 규칙 집합은 변하지 않습니다.

같은 릴리스는 `[sheet: op="use" name="..."]` 명령도 추가합니다. 이 명령은 카탈로그 항목의 `mechanics.cost`와, 그 항목이 만든 모든 행 풀의 사용 횟수 1회를 지불합니다. 버전 선언은 필요 없습니다. Engine이 이미 제공하는 카탈로그를 읽기 때문입니다.

### Capability API 1.22: battle 블록

규칙 집합은 선택적 `battle` 블록을 담을 수 있습니다. 이 블록을 통해 전투에서 캐릭터 시트의 숫자를 사용할 수 있습니다. 체력이 되는 라이브 풀, MP가 되는 선택적 풀, 주문 슬롯이 되는 풀, 그리고 카탈로그 표시가 붙은 행이 Engine 자체의 `CombatSkill`이 되는 시트 목록을 지정합니다. 전투가 끝나면 소모한 체력, 기력, 슬롯을 플레이어 버튼이 쓰는 것과 같은 시트 작업으로 다시 기록합니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 22 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

이것은 전투 어댑터가 아닙니다. 피해 계산은 계속 Engine이 하며, 카탈로그 항목의 `attackRoll`, `save`, `concentration`, `perCostStep`은 이 블록에서 사용하지 않습니다. 규칙에 정확한 판정은 규칙 집합의 `combat` 블록이 맡습니다([Capability API 1.26](#capability-api-126-ruleset-combat)). `coverage.combat`는 독자적인 의미를 유지하며 이 연결은 그 값을 절대 읽지 않습니다.

블록은 매니페스트가 보여 줄 수 없는 `ruleset.json` 안에 있으므로, 설치는 검증된 바이트를 읽어 1.22보다 오래된 선언 아래의 `battle` 키를 거부합니다. 1.21 아래의 `catalogs`와 똑같은 방식입니다. 오래된 Engine의 엄격한 스키마도 어차피 규칙 집합 파일 전체를 거부합니다. 권한은 필요 없으며 `battle` 블록이 없는 규칙 집합은 변하지 않습니다.

### Capability API 1.21: 카탈로그

규칙 집합은 **카탈로그**를 담을 수 있습니다. 카탈로그는 미리 만들어 둔 항목(주문, 직업 능력, 장비)의 이름 붙은 모음으로, 시트 편집기가 선택기로 제공하므로 플레이어가 목록을 한 행씩 입력하지 않아도 됩니다. 헤더는 `ruleset.json`의 `catalogs` 아래에 두고, 항목은 그 헤더 안에 인라인으로 두거나 카탈로그마다 파일 하나씩인 전용 예약 자산에 둡니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 21 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } },
  "files": [
    { "path": "ruleset.json", "sha256": "<sha256>", "bytes": 25767 },
    { "path": "catalogs/spells.json", "sha256": "<sha256>", "bytes": 418204 }
  ]
}
```

`catalogs/<id>.json`은 예약 자산 계열입니다. 파일 이름이 카탈로그 자체의 ID이므로 Engine은 규칙 집합만 보고 파일을 찾을 수 있고, 어떤 카탈로그도 다른 카탈로그의 파일을 지정할 수 없습니다. 카탈로그 자산은 다른 선언 자산처럼 `files[]`에서 해시로 고정되고, 그것을 선언한 `ruleset.json` 옆에만 함께 배포되며, 선언 크기가 2 MB를 넘으면 읽기 전에 거부됩니다(Capability API 1.340 이전에는 1 MB이며, 1 MB를 넘는 카탈로그 파일이 있는 패키지는 1.340을 선언합니다). 내용은 인라인 항목과 같은 시트를 기준으로 같은 검사를 거치므로 카탈로그는 시트가 담을 수 없는 행을 절대 쓸 수 없습니다. 규칙 집합당 카탈로그는 최대 12개, 카탈로그당 항목은 최대 2000개입니다.

클라이언트는 선택기가 열릴 때만 `GET /api/capability-packages/rulesets/catalog?rulesetId=&catalogId=&version=`로 카탈로그를 가져옵니다. 설치된 규칙 집합 목록은 시트 편집기가 열릴 때마다 읽으므로 인라인 항목은 담지 않고 개수만 담습니다. 카탈로그 글은 프롬프트에 들어가지 않습니다. Game Master는 여전히 `gm.sheetSummary`가 지정한 내용만 보므로 카탈로그는 토큰을 쓰지 않습니다.

1.20과 마찬가지로 버전 선언이 필수이며, 카탈로그가 매니페스트가 아니라 규칙 집합 파일 안에 있으므로 검사도 두 부분으로 나뉩니다. `catalogs/<id>.json` 자산을 선언하려면 1.21이 필요하고, `catalogs` 키가 있는 `ruleset.json`은 매니페스트가 그보다 낮게 선언하면 설치 시 거부됩니다. 오래된 Engine의 엄격한 스키마도 어차피 규칙 집합 파일 전체를 거부하기 때문입니다. 이전처럼 권한은 필요 없습니다.

### Capability API 1.20: Game mode 규칙 집합

규칙 집합은 검증된 데이터로 표현한 게임 규칙입니다. Engine이 이미 구현한 판정 방식, 정해진 기본 요소 집합으로 선언한 캐릭터 시트, 휴식, Game Master 프롬프트용 지침으로 이루어집니다. 패키지는 이를 예약 파일명 자산 `ruleset.json`으로 배포하며, `gm-verbs.json`과 똑같이 관례로 찾습니다. `contributions.assets.paths`에 나열하고 `files[]`에서 해시로 고정합니다.

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 20 },
  "id": "ruleset-5e-2014",
  "kind": ["ruleset"],
  "permissions": [],
  "entrypoints": {},
  "contributions": { "assets": { "paths": ["ruleset.json"] } },
  "files": [{ "path": "ruleset.json", "sha256": "<sha256 of the file>", "bytes": 25767 }]
}
```

예시는 규칙 집합에 중요한 키만 보여 줍니다. 일반 매니페스트 필드(`name`, `version`, `description`, `engine`, `builtAgainst`)는 여전히 필수입니다.

규칙 집합 패키지에는 권한, 서버나 클라이언트 진입점, 에이전트가 필요 없습니다. 종류와 자산은 함께 갑니다. `ruleset` 종류의 패키지는 `ruleset.json`을 나열해야 하고, `ruleset.json`을 나열한 패키지는 그 종류를 선언해야 하므로, 규칙 집합이 다른 종류에 섞여 들어올 수 없습니다. 파일 안의 어떤 것도 실행되지 않습니다. 표현식 문자열이 없으며, 어떤 판정 방식으로도 표현할 수 없는 메커니즘은 규칙 집합이 할 수 있는 일이 아니라 새 판정 방식을 추가하는 Engine 변경입니다. 형식은 작성자 가이드인 [`writing-rulesets.md`](../extending/writing-rulesets.md)에, 이를 읽는 코드는 [Game mode 아키텍처](game-mode-architecture.md)에 문서화되어 있습니다.

버전 선언이 필수입니다. 규칙 집합 패키지는 그것을 읽지 못하는 Engine에서 아무 일도 하지 않으므로, `ruleset.json`을 나열한 매니페스트는 Capability API 1.20을 선언해야 하며 오래된 Engine은 설치를 명확하게 거부합니다.

Engine은 선언 크기가 512 KB를 넘는 자산을 읽기 전에 거부하고(Capability API 1.340 이전에는 256 KB이며, 규칙 집합이 256 KB를 넘는 패키지는 1.340을 선언합니다), 설치 시점의 해시로 다시 검증한 뒤, 엄격한 공용 스키마(`packages/shared/src/schemas/ruleset.schema.ts`)로 검증합니다. 쓸 수 없는 파일은 패키지 이름과 처음 몇 개의 `path: message` 문제를 적은 로그 한 줄과 함께 제외합니다. 같은 규칙 집합 ID를 선언한 패키지가 둘이면 패키지 ID 순서상 첫 번째로 정해지며, 나머지는 로그와 함께 제외합니다. `engine-legacy`와 `traditional`은 Engine이 소유한 ID라 파일이 사용할 수 없습니다.

게임은 만들 때 한 번 규칙 집합을 `chat.metadata.gameRuleset`으로 고정합니다. 고정이 없으면 이전과 똑같이 Engine 자체 규칙을 씁니다. 설치 환경이 지킬 수 없는 고정(패키지가 없거나 설치된 정의가 고정된 버전보다 오래됨)은 사용할 수 없음으로 보고되며 다른 규칙 집합으로 재해석하지 않습니다. 고정은 규칙 집합 ID와 그것을 제공한 패키지로 함께 대조하므로, 같은 ID를 주장하는 다른 패키지가 기존 게임을 가져가지 않습니다.

### Capability API 1.73: 아바타 에이전트

Engine은 두 아바타 에이전트 `2d-avatars`(PNGTuber 스프라이트와 메시 아바타)와 `3d-avatars`(VRM 모델)를 호스팅합니다. 패키지에는 아주 적은 내용만 담습니다. 각각 에이전트 정의 하나, 기본 프롬프트, 로케일, 카탈로그 항목만 담습니다. 나머지는 모두 Engine이 소유합니다. `DATA_DIR/avatar-models/` 아래의 소유자별 저장소, 가져오기, 지연 로드되는 렌더러, 각 에이전트의 에이전트 편집기 페이지에 있는 설정, 스트림 디렉터, 표정 분류기, 생성 라우트가 여기에 속합니다. 공유 계약은 `packages/shared/src/types/avatars.ts`(스키마는 `schemas/avatars.schema.ts`)이고, 클라이언트 쪽 절반은 `packages/client/src/features/avatars/contract.ts`입니다. 사용자 가이드는 [`docs/agents/avatars.md`](../agents/avatars.md)입니다.

새 매니페스트 필드는 없습니다. 아바타 패키지는 스키마 버전 2와 Capability API 1.73을 선언하므로, 이 화면이 없는 Engine은 아무것도 보여 주지 않는 에이전트를 목록에 올리는 대신 설치를 거부합니다. 두 패키지 모두 공식 카탈로그에 있습니다. 2D 에이전트의 생성 프롬프트는 `defaultSettings` 안의 `avatarGenerationTemplates` 프롬프트 템플릿 모음으로 제공되며, ID는 `AVATAR_PROMPT_TEMPLATE_IDS`에 있습니다. 에이전트 편집기는 다른 내장 템플릿 모음과 똑같이 이 템플릿을 병합하고 초기화합니다.

### Capability API 1.72: Experience의 지도 팩

Game 마법사로 설정하는 `game-surface` 패키지(`gameSurface.setup`, 1.18)는 스키마 버전 2와 Capability API 1.72로 지도 팩을 함께 배포할 수 있습니다. 지도 팩에는 자체 세계관 키트, 그 키트로 미리 만든 월드, 자체 타일 팩이 들어갑니다. 각각은 Game mode와 Pixelforge가 이미 읽고 쓰는 공유 파일(`.worldkit.json` 하나, `.world.json` 파일들, `.tilepack.json` 하나)이며, 동시에 선언되고 해시가 고정된 에셋입니다.

```json
{
  "gameSurface": {
    "setup": {},
    "mapPack": {
      "kit": "map/riverlands.worldkit.json",
      "worlds": ["map/upriver.world.json", "map/downriver.world.json"],
      "tiles": "map/riverlands.tilepack.json"
    }
  },
  "assets": {
    "paths": [
      "map/riverlands.worldkit.json",
      "map/upriver.world.json",
      "map/downriver.world.json",
      "map/riverlands.tilepack.json"
    ]
  }
}
```

`worlds`(최대 32개)와 `tiles`는 선택 사항입니다. 월드 파일에는 그 월드의 스토리 스크립트가 들어 있을 수 있으며, 스토리 스크립트는 지도의 일부로 함께 배포됩니다. 버전 2 월드 파일에는 월드를 만든 당시 모습인 `snapshot`도 들어 있습니다. 그 뒤로 월드 생성기가 바뀐 Engine도 이 스냅샷에서 월드를 만든 그대로 읽으므로, 팩은 Engine을 업데이트해도 계속 동작합니다. 파일은 게임이나 라이브러리 월드의 **Download**(또는 `GET /api/game/:chatId/world/file`)로 만드세요. 이렇게 만든 파일에는 스냅샷이 들어 있습니다. 팩 파일은 최대 8 MB로, Engine이 읽는 가장 큰 공유 파일 크기입니다(타일 팩은 자체적으로 더 작은 한도를 유지합니다). 따라서 파일이 그보다 큰 월드(아주 큰 월드의 스냅샷)는 팩에 넣어 배포할 수 없습니다. 스토리에서 `intro`를 설정하는 월드는 Capability API 1.339가 필요합니다([도입 메시지](writing-story-scripts.md#the-intro-message) 참고). `tiles`는 이미지 타일 팩(타일 팩 버전 2: 셀 격자 위의 PNG 시트이며, 여러 셀에 걸친 스프라이트를 포함할 수 있음)일 수도 있으며, 이 경우 Capability API 1.80이 필요합니다. Engine은 패키지 버전마다 한 번 시트를 디코딩하고 검사합니다. Experience를 켜면 새 게임은 팩의 키트로 고정됩니다. 팩에 월드가 있으면 플레이어는 그중 하나를(스토리 포함) 고르고 다른 월드는 만들 수 없습니다. Experience를 끄면 플레이어가 다시 직접 고를 수 있습니다. `POST /api/game/create`도 게임에 같은 고정을 적용합니다. 게임은 여느 게임처럼 키트와 월드를 보관하므로 패키지를 제거해도 계속 플레이할 수 있고, 패키지가 설치되어 있는 동안에는 오버월드와 마을을 팩의 타일로 그립니다.

Engine은 검증된 에셋 경로로 파일을 읽고(파일마다 선언 크기 최대 8 MB, 해시 재확인), 공유 파일을 검사하는 방식 그대로 검사합니다. 파일을 읽을 수 없거나, 월드가 다른 키트로 만들어졌거나 키트에 맞지 않거나, 바이트가 설치된 것과 다르면 팩 전체를 이유와 함께 거부합니다. 그러면 그 Experience로는 게임을 시작할 수 없습니다. 규칙 집합은 지도 팩에 절대 들어가지 않습니다. 자체 규칙이 필요한 Experience는 별도의 규칙 집합 패키지를 배포합니다.

#### Capability API 1.344: 생물 팩

`mapPack.creatures`는 `.creaturepack.json` 파일을 최대 8개 나열합니다(각각 선언된 에셋이며, 라이브러리가 생물 팩을 읽듯 읽고 검사합니다). 이 Experience의 게임에서는 모든 전투가 이 팩들을 나열된 순서대로 먼저 찾아 생물의 그림을 고르고, 그다음 라이브러리에서 선택한 생물 팩을 찾습니다.

#### Capability API 1.345: 음악

1.345부터 패키지 에셋에 오디오를 넣을 수 있습니다. `.ogg`, `.mp3`, `.wav`이며 파일마다 최대 16 MB입니다. `mapPack.music`은 Experience의 트랙과 재생 시점을 지정합니다.

```json
"music": {
  "tracks": [
    { "id": "valley", "path": "music/valley.ogg", "title": "The Held Valley" },
    { "id": "town", "path": "music/thrushwick.ogg" },
    { "id": "fight", "path": "music/fight.ogg" }
  ],
  "default": "valley",
  "combat": "fight",
  "places": [{ "place": "p3", "track": "town" }]
}
```

각 트랙도 선언된 에셋이며, 지정한 모든 트랙 ID는 `tracks` 중 하나여야 합니다. `places`의 장소는 팩의 월드 중 하나에 있는 장소를 ID로 지정합니다. 전투 밖에서는 해당 장소의 트랙, 없으면 파티가 속한 가장 가까운 상위 장소의 트랙, 그것도 없으면 `default`를 재생합니다. 전투 중에는 `combat`을 재생합니다. 스토리의 `music` 동작([Game mode 스토리 스크립트 작성하기](writing-story-scripts.md) 참고)은 이 모든 음악보다 우선해 트랙 하나를 재생하며, 동작이 끝날 때까지 유지됩니다. 해당 설정이 모두 없으면 Engine 자체 음악을 재생합니다. 플레이어가 직접 음악 소스(Music DJ, Spotify)를 골랐다면 그것을 듣습니다. 플레이어의 선택이 항상 우선합니다.

#### Capability API 1.346: 인물

`mapPack.people`은 팩의 월드에서 이름을 가진 인물의 그림과 상세 정보를 추가하는 `.people.json` 파일(선언된 에셋)입니다. 인물은 월드 자체에서 생성되어 이름을 얻거나 직접 편집(Pixelforge나 World 탭)으로 추가된 인물이므로 다른 인물처럼 자신의 장소에 서 있습니다. 이 파일은 인물이 누구인지 설명합니다.

```json
{
  "peopleVersion": 1,
  "people": [
    {
      "person": "p3-e1",
      "portrait": "people/maud.png",
      "expressions": { "happy": "people/maud-happy.png", "angry": "people/maud-angry.png" },
      "sprite": "maud-walk",
      "description": "Keeper of Thrushwick's bells, older than she lets on.",
      "voice": "Slow, warm, and fond of proverbs about weather.",
      "lore": [{ "keys": ["bells", "bell tower"], "content": "The bells have rung the year out for 200 years." }]
    }
  ],
  "lore": [{ "name": "The Held Autumn", "keys": ["autumn", "harvest"], "content": "The year has not turned." }]
}
```

- `person`은 팩의 월드 중 하나에 있는 인물 ID입니다(`<place id>-<n>`, 직접 추가한 인물은 `-e<n>`). 해당 인물은 그 월드에서 이름을 가지고 있어야 합니다.
- `portrait`와 `expressions`(`neutral`, `happy`, `sad`와 다른 내레이션 표정)는 패키지 에셋 중 그림입니다. 게임에서 인물을 만나면 초상화가 Journal에 표시되며, 그 인물의 대사에는 표정을 사용합니다.
- `sprite`는 팩 자체의 이미지 타일에 있는 캐릭터이며, 마을과 장소 지도를 걸을 때 자동으로 고른 스프라이트 대신 사용합니다.
- `description`, `voice`, `lore`는 이 Experience로 새 게임을 만들 때 함께 만드는 로어북(_Experience 이름_: 인물)이 되며 첫 턴부터 활성화됩니다. 인물마다 이름으로 불러오는 항목 하나, `lore` 항목마다 자체 키로 불러오는 항목 하나, 파일 자체의 `lore` 항목마다 하나씩 만듭니다.

#### Capability API 1.347: 동료

인물은 파티가 받아들일 수 있는 동료가 될 수 있습니다. 따라서 파티에 치유, 정찰, 어둠 속의 빛이 없다는 이유로 스토리가 요구하는 일을 할 수 없게 되지는 않습니다.

```json
{
  "person": "p3-4",
  "portrait": "people/hob.png",
  "companion": {
    "role": "Healing and herb lore",
    "sheets": {
      "5e-2014": {
        "v": 1,
        "level": ["level"],
        "builds": [
          { "at": 1, "build": { "abilities": { "wis": 16 }, "fields": { "level": 1, "class": "Cleric" } } },
          { "at": 3, "build": { "abilities": { "wis": 16 }, "fields": { "level": 3, "class": "Cleric" } } }
        ]
      }
    }
  }
}
```

- `sheets`는 동료가 합류할 수 있는 게임의 규칙 집합마다 해당 ID를 키로 시트를 담습니다. `v`는 빌드를 작성한 규칙 집합의 시트 버전입니다(이전 버전은 저장된 시트처럼 마이그레이션합니다).
- `level`은 그 규칙 집합에서 캐릭터 레벨을 담는 시트 필드를 지정하며, 값을 합산합니다(다중 클래스 시트는 클래스마다 하나씩 보관). 각 빌드의 레벨 필드 합계는 `at`와 같아야 하며 빌드는 오름차순입니다.
- 동료는 파티가 도달한 최고 레벨에 맞는 빌드로 합류하며(파티가 모든 빌드보다 낮으면 가장 낮은 것), 매 턴 뒤 파티가 더 높은 빌드의 레벨에 도달하면 그 빌드로 올라갑니다. 플레이어가 빌드보다 높게 올린 시트는 그대로 두며 어떤 경우에도 레벨을 낮추지 않습니다. 체력, 풀, 상태는 빌드와 따로 보관하므로 레벨이 올라도 유지됩니다. 동료가 플레이할 수 있어야 하는 레벨마다 빌드를 배포하세요.
- 스토리는 `recruit`와 `dismiss` 동작으로 동료를 받아들이고 내보냅니다. Game Master는 동료가 누구인지, 어디에 있고 무엇을 제공하는지 전달받으며 해당 인물만 영입할 수 있습니다(다른 인물을 지칭하는 `[party_change]`는 거부). 플레이어 자체 라이브러리의 캐릭터는 여전히 합류할 수 있습니다.
- 동료는 다른 영입 인물처럼 합류합니다. 파티 목록에 들어가고 카드와 시트를 가지며 전술 전투에 참여합니다. 해당 규칙 집합용 시트가 없는 게임에서는 빈 시트로 합류합니다.

동료가 있는 인물 파일에는 1.347이 필요하며, 없으면 1.346이 필요합니다. 누군가를 영입하거나 내보내는 스토리에는 1.347이 필요하며, 지정한 모든 인물은 팩의 인물 파일에서 동료여야 합니다.

#### Capability API 1.350: 내보내기 전 팩 검사

저작 앱(Pixelforge)은 패키지를 내보내기 전에 설치 없이 지도 팩 전체를 Engine으로 검사할 수 있습니다. 설치된 팩을 읽는 것과 정확히 같은 방식입니다.

```
POST /api/game/experience/check
{ "mapPack": { ...the manifest's gameSurface.mapPack block },
  "files": { "map/valley.worldkit.json": { ...parsed JSON }, ... },
  "assets": [{ "path": "people/maud.png", "bytes": 48213 }, { "path": "music/valley.ogg", "bytes": 3100000 }] }
```

`files`에는 해당 블록이 지정한 모든 JSON 파일(키트, 월드, 타일, 생물 팩, 인물)을 파싱한 결과를 담습니다. `assets`에는 패키지의 나머지 에셋(그림, 오디오)을 경로와 크기로 나열합니다. 응답은 `{ "ok": true | false, "minor": <n>, "issues": [{ "path": "...", "message": "..." }] }`입니다. `minor`는 팩에 필요한 Capability API 마이너 버전(1.`minor`)이며, `issues`는 각 문제를 블록의 키(`mapPack.music.default`)나 해당 파일로 지정합니다. 매니페스트 자체의 규칙(선언된 에셋, 트랙 ID, 오디오 크기)은 모두 보고하며, 파일 검사는 설치할 때처럼 첫 문제에서 멈춥니다.

#### Capability API 1.351: 계절 고정

월드의 스토리는 날짜와 무관하게 장소를 특정 계절로 고정할 수 있으며(`seasons`와 `season` 동작: [스토리 스크립트 작성하기](writing-story-scripts.md#seasons) 참고), 월드의 전장에도 계절을 칠할 수 있습니다(`seasons` 행과 `seasonKeys`). 어느 쪽이든 지도 팩에 있으면 1.351이 필요합니다. 오버월드는 `GET /api/game/:chatId/overworld`에서 고정된 계절을 `seasons`로 반환합니다(장소 ID에서 계절로의 매핑이며 월드 전체는 `*`). 만들어진 전장은 타일의 시작 계절을 `"x,y"`를 키로 하는 `seasons`에 담습니다.

<a id="capability-api-1355-ruleset-overlays"></a>

#### Capability API 1.355: 규칙 집합 오버레이

Experience의 지도 팩은 Experience가 켜져 있는 동안 게임이 사용하는 규칙 집합에 자체 생물, 상태, 아이템을 추가할 수 있습니다. 이는 규칙 집합 패키지가 배포할 내용이 아닙니다.

```json
"mapPack": { "kit": "...", "rulesets": [{ "ruleset": "5e-2014", "overlay": "rules/5e.overlay.json" },
                                        { "ruleset": "dnd5e", "overlay": "rules/dnd5e.overlay.json" }] }
```

각 `.overlay.json`(팩의 다른 파일처럼 에셋으로 선언)은 ID로 지정한 규칙 집합 하나에 대응합니다. 파일(`local/<id>`)이나 저장소(`<owner>/<id>`)에서 가져온 규칙 집합은, 팩에 정확한 전체 ID에 해당하는 오버레이도 있지 않은 한 접두사 없는 ID에 해당하는 오버레이로 플레이합니다.

```json
{ "overlayVersion": 1,
  "creatureTags": [{ "id": "unreaped", "label": "Unreaped" }],
  "conditions": [{ "condition": "owed_frost_held", "effects": ["own-attacks-disadvantage"] }],
  "sheetConditions": [{ "id": "owed_frost_held", "label": "Held by the Frost" }],
  "creatures": [{ "id": "the-owed", "label": "The Owed", "creature": { ... } }],
  "catalogs": { "magic_items": [{ "id": "lantern-of-dusk", ... }] } }
```

`creatureTags`는 규칙 집합의 `combat.creatureTypes.tags`에, `conditions`는 `combat.conditions`에, `sheetConditions`는 `sheet.live.conditions`에, `creatures`는 `creatures` 카탈로그에, `catalogs`의 각 목록은 해당 ID의 카탈로그에 합쳐집니다. Experience를 켠 해당 규칙 집합 게임은 모든 내용을 병합한 규칙 집합으로 플레이합니다(스토리 전투, `give`, Game Master 자체 사용). 병합된 규칙 집합 전체를 다시 검증하므로 맞지 않는 항목이 있거나 규칙 집합의 ID를 재사용하는 오버레이는 통째로 제외하고 원래 규칙 집합으로 플레이합니다. `POST /api/game/experience/check`는 각 오버레이를 설치된 규칙 집합에 병합하여 맞지 않는 것을 보고합니다.

Capability API 1.367부터 오버레이는 시트 트랙도 추가할 수 있습니다. `"tracks": [{ "id": "owing", "label":
"Owing", "min": 0, "max": 20, "default": 0 }]`처럼 규칙 집합의 `sheet.live.tracks`와 같은 형식으로 작성해 합칩니다. 오버레이가 선언한 트랙은 시트에 표시되고 시트 명령으로 변경할 수 있으며, 스토리의 Held Ground나 보드의 빛 규칙이 남기는 표식을 보관합니다. 트랙을 추가하는 오버레이가 있는 팩에는 1.367이 필요합니다.

#### Capability API 1.357: 던전 외형과 직접 만든 지도의 Game Master용 설명

Experience에서 직접 만든 지도는 라이브러리의 동굴, 지하 묘지, 사원, 정거장 세트뿐 아니라 Experience 자체의 던전 그림으로 그릴 수 있으며, 자체 표현으로 Game Master에게 설명할 수 있습니다.

```json
"mapPack": { "kit": "...", "dungeons": ["looks/corn-maze.tilepack.json", "looks/snowfield.tilepack.json"] }
```

각 파일은 던전 세트로 배치한 이미지 타일 팩(`tilePackVersion` 2)입니다. `dn_floor`, `dn_wall`, `dn_liquid`, `dn_prop0`~`dn_prop7`로 이루어지며(`dn_liquid`에는 라이브러리 세트처럼 가장자리 조각을 둘 수 있음), 적어도 `dn_floor`와 `dn_wall`은 그려야 합니다. 나머지는 단색으로 대체됩니다. 직접 만든 지도(`edits.maps`)의 `pack`이 이 팩의 ID 중 하나이면 같은 ID의 라이브러리 팩보다 먼저 사용합니다. 둘이 같은 ID를 가질 수는 없습니다.

직접 만든 지도에는 Game Master에게 전달할 자체 표현도 넣을 수 있습니다.

```json
"words": { "floor": "stubbled earth", "wall": "walls of standing corn", "liquid": "a ditch of rainwater",
           "props": ["a scarecrow", null, "a corn-dolly shrine"] }
```

`props`는 소품 슬롯 0~7마다 항목 하나입니다(표현하지 않는 슬롯은 `null`). 그러면 Game Master는 지도가 직접 만들어졌다는 말만 듣는 대신 "직접 만든 장소(그루터기가 남은 땅, 서 있는 옥수수로 된 벽)에 빗물이 고인 도랑이 있으며, 그 안에는 허수아비(2개), 옥수수 인형 제단이 있습니다"라는 설명을 받습니다. 두 기능 모두 Experience가 1.357을 선언해야 합니다.

<a id="capability-api-1359-items-that-cost-a-story-number"></a>

#### Capability API 1.359: 스토리 숫자를 소비하는 아이템

오버레이는 사용 시 Experience의 스토리 숫자 플래그 하나를 소비하거나 더하는 아이템을 지정할 수 있습니다.

```json
{
  "overlayVersion": 1,
  "storyUses": [{ "item": "magic_items/jar-of-someone-elses-death", "flag": "debts_settled", "add": -2, "atLeast": 2 }]
}
```

`item`은 병합된 규칙 집합의 `catalog/entry`이며(오버레이 자체 아이템 포함), 한 번만 지정합니다. 전투에서 이 아이템(행동하는 전투원의 시트 아이템)을 사용할 때 아직 기록되지 않은 소비까지 반영한 플래그 값이 `atLeast`보다 작으면 거부합니다. "다른 이의 죽음이 든 병에는 청산한 빚 2가 필요하지만 파티는 1을 가지고 있습니다"와 같은 이유를 표시합니다. 전투가 받아들인 사용은 게임과 함께 보관하고 다음 스토리 턴에서 플래그의 `min`과 `max` 안에서 한 번 기록하며(Engine이 `spend="<id>"`로 기록), 비용을 Game Master에게 알립니다. 각 플래그는 팩의 스토리 중 하나에 있는 숫자 플래그여야 합니다. `storyUses`가 있는 지도 팩에는 1.359가 필요합니다.

#### Capability API 1.360: 6명을 넘는 파티와 전투하지 않는 동료

스토리 전투의 변형은 6명을 넘는 파티용이거나 상한이 없을 수 있으며(`"party": { "min": 7 }`), 스토리 조건으로 파티 규모를 확인할 수 있습니다(`{ "partySize": { "is": ">=", "value": 7 } }`. [스토리 스크립트 작성하기](writing-story-scripts.md#conditions) 참고).

인물 파일의 동료를 전투에 전혀 참여하지 않게 할 수 있습니다.

```json
{ "person": "p3-7", "companion": { "role": "Keeps the ledger", "noncombatant": true, "sheets": { ... } } }
```

이 동료는 파티와 함께 이동하며 Game Master에게 전투하지 않는 인물로 전달됩니다. 하지만 파티 규모(전투 변형과 `partySize` 조건)에 세지 않고 전투에도 넣지 않습니다. 이런 동료가 있는 인물 파일에는 1.360이 필요합니다.

### Capability API 1.372: GM 설정 값

`contributions.gameSurface.setup.defaults`는 Game 마법사에서 Experience를 선택하면 채워지는 값을 정합니다. Pixelforge의 Experience 탭이 이를 기록합니다. 모든 키는 선택 사항이며 플레이어는 여전히 각 값을 바꿀 수 있습니다.

```json
"setup": {
  "defaults": {
    "name": "The Held Autumn",
    "genre": ["Fantasy"],
    "setting": "Sallowmarch, a valley where nothing has died for forty years.",
    "tone": ["Whimsical", "Dark"],
    "difficulty": "Normal",
    "rating": "sfw",
    "language": "English",
    "combatStyle": "tactical",
    "playerGoals": "Find out why the year will not turn.",
    "preferences": "Quiet dread over gore.",
    "gameSpecialInstructions": "Keep the valley's names.",
    "artStylePrompt": "Muted autumn watercolour.",
    "intro": { "mode": "defined", "text": "The leaves have not fallen in nine years.", "locked": true }
  }
}
```

- `name`: 최대 100자입니다.
- `genre`와 `tone`: 각각 이름 1~12개이며 이름마다 최대 60자이고 쉼표를 넣을 수 없습니다. 합쳤을 때 각 목록은 200자 이내여야 합니다.
- `difficulty`: `Casual`, `Normal`, `Hard`, `Brutal` 중 하나입니다.
- `rating`: `sfw` 또는 `nsfw`입니다.
- `combatStyle`: `classic`, `tactical` 또는 `narrated`(1.878)입니다.
- 텍스트 제한: `setting` 4,000자, `language` 100자, `playerGoals`와 `preferences` 2,000자, `gameSpecialInstructions` 2,000자, `artStylePrompt` 500자입니다.

`intro`는 Game Master의 도입 메시지(1.339)이며 스토리 스크립트의 `intro`와 같은 규칙을 따릅니다([스토리 스크립트 작성하기](writing-story-scripts.md#the-intro-message) 참고). 잠기는 값은 이것뿐입니다. 잠긴 도입 메시지는 마법사에서 읽기 전용으로 표시되고 설정에서 무엇을 보내든 이 메시지로 게임을 시작합니다. 게임은 시작 당시의 도입 메시지를 보관합니다(`chat.metadata.gameExperienceIntro`). 스토리 자체의 `intro`보다 우선합니다. 설정 파일을 가져오면 파일 자체의 값을 유지하고, Experience를 꺼도 채워진 값은 그대로 둡니다.

### Capability API 1.373: Experience 파일

그림, 음악, 데이터만 담는 Experience는 패키지 zip 대신 `<id>.experience.json` 파일 하나로 전달할 수 있습니다. 플레이어는 Game 마법사의 Experiences 구역에서 **Import an experience file**로 가져오며, 에이전트 카탈로그는 필요하지 않습니다.

매니페스트의 `kind`는 `"kind": ["experience"]`만 담고, `capabilityApi` 1.373 이상이 필요하며 코드를 담지 않습니다. `entrypoints`는 `{}`, `permissions`는 빈 값이고, `restartRequired`나 `prepareBeforeStart`는 없으며 `contributions.slots`는 정확히 `["game-surface"]`입니다. `files`의 모든 파일은 `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.ogg`, `.mp3`, `.wav`, `.json` 중 하나입니다. 패키지는 자체 게임 화면을 그리지 않으며, Experience는 `gameSurface` 기여(설정, 지도, 월드, 생물 팩, 음악)를 통해 동작합니다.

파일은 다음 순서의 키를 가진 JSON입니다.

```json
{"format":"marinara-experience","version":1,
"manifest":{ ... },
"files":{
"art/portrait.png":"iVBORw0KGgo...",
"music/theme.ogg":"T2dnUwAC..."
}}
```

- `manifest`는 위에서 설명한 패키지 매니페스트이며 최대 1 MB로, 모든 파일보다 앞에 옵니다.
- `files`는 매니페스트의 `files`에 있는 각 경로를 표준 base64로 인코딩한 바이트에 매핑합니다(패딩은 끝에만 있으며 안에 공백이나 줄바꿈은 없음). 나열된 모든 파일이 정확히 한 번씩 나타나고 그 밖의 파일은 없어야 합니다.
- 경로는 이스케이프 없이 쓰므로 따옴표, 역슬래시, 제어 문자, 짝이 없는 서로게이트가 있는 경로는 거부합니다.

무엇이든 보내기 전에 마법사는 파일 시작부터 매니페스트 끝까지만 읽고 검토 화면을 보여 줍니다. 이름, 버전, 설명, 가져오기 크기, 그중 그림·음악·데이터의 비중, Import와 Don't import가 표시됩니다. 가져오기는 파일을 `POST /api/capability-packages/experience-file`로 보냅니다(콘텐츠 타입 `application/vnd.marinara.experience+json`). 서버는 수신하면서 파일을 읽고 각 파일을 임시 폴더에 쓴 뒤 크기와 `sha256`을 매니페스트와 대조합니다. 일치하지 않는 파일, 누락되거나 추가된 파일, 중간에 잘린 파일, 설치된 것보다 이전 버전이면 거부하고 기록한 것은 아무것도 보관하지 않습니다.

각 파일의 내용은 확장자와 일치해야 합니다. 그림은 캐릭터 카드 가져오기에 사용하는 시그니처 검사(`isAllowedImageBuffer`)를 통과해야 하며 확장자가 나타내는 타입이어야 하므로, `.png`라는 이름의 페이지나 SVG는 거부합니다. 그림은 메타데이터를 제거하고 저장합니다. PNG는 그리는 데 필요한 청크만 남깁니다(`tEXt`, `zTXt`, `iTXt`, `eXIf`, `iCCP` 제외). JPEG는 JFIF와 Adobe를 제외한 APP 세그먼트 및 주석을 제거합니다(따라서 EXIF 방향은 유지하지 않음). GIF는 반복 횟수를 제외한 주석, 일반 텍스트, 애플리케이션 확장을 제거하고 WebP는 EXIF, XMP, ICC 청크를 제거합니다. 음악은 올바른 형식의 Ogg Vorbis나 Opus(모든 페이지의 체크섬 검사, 주석과 표지 그림은 제자리에서 비움), MP3(ID3와 APE 태그 제거), WAV(`fmt `, `fact`, `data` 청크만 유지)여야 합니다. 데이터 파일은 UTF-8 JSON이어야 합니다. 그림이나 소리의 끝 이후 내용은 제거합니다. 설치된 매니페스트에는 저장된 파일의 크기와 해시를 기록합니다. 카탈로그 업데이트처럼 새 버전이 설치된 버전을 교체합니다. Experience 파일은 ID가 같아도 다른 종류의 패키지를 교체할 수 없습니다.

Experience는 패키지 zip으로는 절대 받아들이지 않습니다. 에이전트 카탈로그에는 아티팩트 URL이 `.experience.json`으로 끝나는 경우에만 나열합니다. Engine은 같은 판독기, 검사, 제거 과정을 통해 파일을 설치하며, 매니페스트가 카탈로그에 나열된 것과 다르면 거부합니다. Experience인 카탈로그 항목(`kind`가 `experience`이거나 `game-surface` 슬롯)은 다른 형식의 아티팩트를 사용하면 다운로드 전에 거부하고, 첫 시작 시 카탈로그 설치는 Experience를 건너뜁니다. 이미 설치된 Experience는 계속 동작합니다.

Pixelforge 0.45.0은 Experience를 이 파일로 내보내며 Experience 파일만 엽니다.

### Capability API 1.18: Game 마법사 안에서 Experience 설정

`game-surface` 패키지는 스키마 버전 2와 Capability API 1.18에서 `contributions.gameSurface.setup`을 선언할 수 있습니다. Engine은 **Party**(파티), 목표, 모델, 로어북을 포함한 기존 7단계 설정을 유지합니다. 새 게임에서만 Experiences를 제공합니다. 기존 게임의 설정을 다시 열면 해당 Experience와 패키지 설정을 유지합니다. 이 선언이 없는 패키지는 기존 설정 대화상자를 사용합니다.

```json
{
  "setup": {
    "seed": { "key": "seed", "label": "World seed" },
    "config": { "generate": true, "packWanted": true },
    "requires": { "enableCustomWidgets": false }
  }
}
```

세 필드는 모두 선택 사항입니다. 선언한 시드는 선택한 Experience 아래에 **Randomize**(무작위 생성) 버튼과 함께 표시됩니다. 시드는 0부터 4294967295까지의 부호 없는 정수입니다. 비어 있거나, 소수, 음수, 지수, 16진수 입력은 **Start**(시작)를 차단합니다. 호스트는 숫자 시드와 선언된 상수를 `experienceConfig`에 씁니다. `config`에는 시드 키를 포함할 수 없습니다. 상수는 직렬화한 결과가 8,000자 이하여야 합니다. 시드 레이블은 패키지 작성자가 제공하는 표시 텍스트입니다. 생략하면 Engine의 현지화된 레이블을 사용합니다.

선언된 위젯 요구 사항은 Experience가 활성인 동안 강제로 적용됩니다. 호스트는 컨트롤을 선언된 값으로 설정해 잠그고, 어떤 Experience가 그렇게 설정했는지 설명합니다. 설정 파일을 가져와도 선언된 값을 바꿀 수 없습니다. 플레이어가 이전에 직접 고른 값은 건드리지 않고 보관했다가 Experience를 끄는 즉시 복원합니다. 이러한 Experiences에서는 공간 지도 설정 컨트롤을 숨기므로 별도의 지도 초안, 템플릿 또는 빌더를 실행하지 않습니다.

**Lorebooks**(로어북) 단계에서는 연결되지 않은 책의 항목을 포함해 활성화된 개별 항목을 최대 100개 선택할 수 있습니다. 비활성화된 책과 항목, 채팅 제외 설정을 준수합니다. 이 ID는 `GameSetupConfig.activeLorebookEntryIds`로 전달됩니다. `/game/setup`에서는 추가 강제 항목으로 확률 판정을 건너뛰지만 일반 토큰 제한은 유지합니다. 전역 로어, 캐릭터에 연결된 로어, 첨부된 로어는 계속 일반 스캔에 참여합니다. 패키지도 설정에서 동일한 선택 ID를 읽어 자체 월드 생성 요청에 사용할 수 있습니다. 이 기기에 없는 가져온 항목 ID는 알린 뒤 건너뜁니다.

설정 파일을 가져오면 설치된 호환 Experience와 유효한 숫자 시드를 복원하지만 임의의 패키지 설정은 버립니다. 현재 매니페스트가 상수를 다시 제공합니다. 쓸 수 있는 Experience 시드가 없는 파일은 미리 채워진 무작위 시드를 그대로 둡니다. 기존 게임은 이유를 설명하고 Experience 가져오기를 건너뜁니다. 생성 스냅샷은 설정 요약을 위해 Experience 이름과 시드를 보관합니다.

첫 턴 전에 월드를 준비해야 한다면 기존 시작 준비 선언을 별도로 사용하세요. 패키지의 최소 버전으로 API 1.18을 선언하세요. 이전 호스트는 이 설정 선언을 해석하지 못합니다.

### Capability API 1.71: 에이전트가 읽는 방식으로 메시지 읽기

Roleplay에서는 메시지에 `content`에 포함되지 않는 귓속말이 담길 수 있습니다. Engine이 실행하는 모든 에이전트는 이 귓속말을 읽으며, 이제 채팅을 직접 읽는 패키지도 같은 텍스트를 읽을 수 있습니다. `persistence.listMessages(chatId)`가 돌려주는 각 레코드에 `agentContent`가 추가됩니다. Engine 에이전트가 읽는 형태의 메시지입니다. 각 귓속말은 원래 자리에 `[Private whisper to <name>: …]` 표시와 함께 들어가며, 귓속말만 있는 메시지는 그 귓속말로 읽힙니다. 가려진 문구는 `[mask: show="…" truth="…"]`로 나타나며, 플레이어는 `show`만 읽습니다. 편지처럼 캐릭터가 건네는 문서는 메시지 뒤에 이어집니다. 플레이어의 비공개 메모는 빠집니다.

`agentContent`는 Roleplay 채팅에만 있습니다. 다른 모드와, 에이전트가 쓴 내용을 모두가 보는 호스팅한 멀티플레이어 방에서는 빠집니다. `content`는 바뀌지 않으며 여전히 공개 텍스트입니다. `extra`도 바뀌지 않습니다. 이 필드는 모든 모드에서 귓속말이 모두 들어 있는 메시지의 저장 데이터입니다. 이 필드로 만든 텍스트를 귓속말 대상이 아닌 플레이어나 캐릭터에게 절대 보여 주지 마세요. 가면의 진실도 절대 보여 주지 마세요.

```ts
const messages = await api.runtime.persistence.listMessages(chatId);
const history = messages.map((message) => message.agentContent ?? message.content);
```

오래된 Engine은 이 필드를 넣지 않으므로 `agentContent ?? content`를 읽는 패키지는 1.71을 선언할 필요가 없습니다. `listMessages`와 마찬가지로 `chat-read` 권한이 필요합니다. 귓속말은 비공개입니다. 패키지가 귓속말을 바탕으로 쓰는 메모나 기억 같은 내용은 귓속말 대상이 아닌 캐릭터에게 전달될 수 있습니다.

### Capability API 1.68: 검색 쿼리를 쿼리로 임베딩

`embeddings.embed(texts, signal?, inputType?)`는 세 번째 인수를 받습니다. 회상 쿼리처럼 검색에 쓰는 텍스트에는 `"query"`를 전달하세요. 텍스트의 기본값은 `"document"`입니다. 일부 임베딩 모델은 쿼리에 접두사를 기대하고, 일부는 문서에도 접두사를 기대합니다. e5와 nomic-embed-text는 쿼리와 문서에 각각 하나씩 붙이고, Snowflake Arctic Embed v2는 쿼리에만 접두사를 붙입니다. 알맞은 접두사는 Engine이 붙입니다. 쿼리를 문서로 임베딩하면 회상 성능이 떨어집니다. 내장 MiniLM 임베더를 포함한 다른 모델은 어느 쪽이든 접두사를 받지 않습니다. 입력 유형은 `spaceId`를 바꾸지 않으므로 저장된 벡터를 계속 비교할 수 있고 다시 임베딩할 필요도 없습니다.

```ts
const embeddings = await api.runtime.resolveEmbeddings();
const [queryVector] = (await embeddings.embed([query], signal, "query")) ?? [];
const memoryVectors = await embeddings.embed(memoryTexts, signal); // documents
```

오래된 Engine은 세 번째 인수를 무시하므로 패키지는 언제나 이 인수를 전달해도 되며 1.68을 선언할 필요가 없습니다. 입력 유형은 옵션 객체에 넣지 말고 반드시 세 번째 인수로 전달하세요. 오래된 Engine은 두 번째 인수를 중단 신호로 여겨 제공자에게 그대로 넘깁니다.

### Capability API 1.67: 편집기에서 캐릭터 열기

브라우저 뷰에 `openCharacter(characterId, { tab })`가 생깁니다. 캐릭터 편집기를 열고, 탭이 주어지면 해당 탭으로 이동하므로 패키지가 자신이 읽는 카드 필드로 사용자를 안내할 수 있습니다. 오래된 Engine에는 이 함수가 없습니다. 링크를 보여 주기 전에 `openCharacter`가 있는지 확인하세요.

#9191부터 `tab`에 탭 안의 섹션도 지정할 수 있습니다. `character-sheet`, `image-instructions`, `sprites`, `gallery`는 모두 **Images** 탭에 있습니다. `sprites`와 `gallery`는 이전에는 별도 탭이었으며 기존 링크는 계속 작동합니다. 캐릭터의 셀카 지침(`conversationImageInstructions`)은 `convo`에서 `image-instructions`로 옮겨졌습니다. #9191 이전의 Engine은 이 ID를 인식하지 못해 편집기의 맨 위를 엽니다.

```ts
if (typeof props.openCharacter === "function") props.openCharacter(characterId, { tab: "image-instructions" });
```

### Capability API 1.66: 패키지 스레드에서 시작하는 장면

Roleplay 장면은 보통 Conversation에서 분기합니다(`/scene`). 새 `scenes` 권한을 가진 패키지는 다이렉트 메시지 스레드 같은 자체 스레드를 대신 출발점으로 삼을 수 있습니다. 장면은 일반 장면 채팅입니다. 같은 플래너, 프롬프트 선호 대화 상자, 장면 지침, End scene, Discard, Convert 컨트롤을 쓰며, 결말이 나면 같은 캐릭터 기억을 남깁니다. 스레드 쪽은 패키지가 소유합니다. 플래너가 읽는 내용, 장면이 진행되는 동안의 잠금, 요약을 어떻게 처리할지를 패키지가 정합니다.

```ts
export async function activate({ api }) {
  api.registerSceneOrigin({
    // Planning context, or null when the thread no longer exists.
    getContext: async (threadId) => ({
      characterIds: [creatorCharacterId],
      personaId,
      connectionId: null, // the Engine's default connection
      transcript: [{ speaker: "Mina", content: "Come to my shoot tonight?" }],
      notes: "Stage persona, limits and anything else the scene writer must respect.",
    }),
    // Lock the thread. Return false when it already has an active scene.
    claim: async (threadId, { sceneChatId, characterIds }) => lockThread(threadId, sceneChatId),
    // Unlock and receive the outcome.
    release: async (threadId, end) => {
      if (!(await holdsLock(threadId, end.sceneChatId))) return;
      if (end.kind === "concluded") await saveRecap(threadId, end.summary);
      await unlockThread(threadId);
    },
  });
}
```

브라우저 뷰(`home-browser-tab`)는 다음 속성을 받습니다.

- `startScene({ originId, prompt?, planHint?, plan?, data?, initiatorCharacterId?, initiatorName? })`는 장면 프롬프트 선호 대화 상자를 열고, 장면을 계획해 만든 다음 그 채팅을 엽니다. 장면을 직접 작성하려면 `plan`(이름, 설명, 숨겨진 시나리오, 첫 메시지, 장면 시스템 프롬프트, 등급, 관계 이력, 참여 안내, 배경, 출연진을 담은 `SceneFullPlan`)을 넘기세요. 그러면 대화 상자와 Engine 플래너를 건너뛰고 계획한 그대로 장면을 만듭니다. 결과는 `{ chatId }`이며, 사용자가 취소하거나 생성에 실패하면 `null`입니다(사용자에게는 이유가 표시됩니다). 이 헬퍼는 항상 패키지 자체 ID를 씁니다. 편의 기능일 뿐 보안 경계가 아닙니다. 장면 라우트는 어떤 패키지 ID든 받으므로 `getContext`는 어차피 그 스레드에서 플레이어가 볼 수 있는 내용만 반환해야 합니다.
- `openChat(chatId)`는 채팅으로 이동합니다. 잠긴 스레드의 "Go to scene" 버튼에 씁니다.
- `focusSceneOriginId`는 사용자가 장면에서 돌아올 때(Back, End scene, Discard) 보여 줄 스레드입니다. 보여 준 뒤에는 `onFocusSceneOriginHandled()`를 호출하세요.

알아 두어야 할 규칙은 다음과 같습니다.

- `data`는 이 장면의 자체 설정이며, 최대 4,000자의 평범한 JSON 객체입니다. Engine은 이를 장면과 함께 보관하고 `claim(originId, { sceneChatId, characterIds, data })`와 `release`의 `end.data`로 전달합니다. 그래서 장면마다 스스로 결정할 수 있습니다. `claim`은 잠그지 않고 장면을 허용할 수 있고(`true`를 반환하고 아무것도 저장하지 않음), `release`는 요약을 받지 않고 잠금만 풀거나 장면이 요청한 범위로 요약을 받을 수 있습니다.
- 필수는 `getContext`뿐입니다. 장면을 시작하기만 하려는 패키지는 `claim`과 `release`를 생략합니다. 그러면 아무것도 잠기지 않고, 같은 출발점에서 장면을 몇 개든 실행할 수 있으며, 장면이 끝나도 아무것도 전달되지 않습니다(**Back**은 여전히 패키지로 돌아갑니다). 결과를 받지 않고 잠그기만 하려면 `release`만, 잠그지 않고 결과만 받으려면 `claim`만 생략하세요.
- 제공자는 패키지당 하나입니다. 다시 등록하면 교체되고, 비활성화하면 제거됩니다.
- `characterIds`는 Engine 캐릭터여야 합니다. 알 수 없는 ID는 버리며, 알려진 캐릭터가 하나도 없는 컨텍스트는 거부합니다. 알 수 없는 `personaId`는 없는 것으로 처리합니다. `notes`는 숨겨진 컨텍스트로 플래너에 전달되고 대화 기록과 함께 장면 작성자에게도 전달됩니다. 정해진 길이 제한은 없으며, 모델의 컨텍스트 창에 들어가지 않을 때만 줄입니다.
- `claim`은 장면 채팅이 만들어진 뒤에 실행됩니다. `false`를 반환하면 409로, 예외를 던지면 503으로 장면 채팅을 버립니다. `getContext`, `claim`, `release`에는 각각 8초가 주어집니다. 늦은 `getContext`나 `claim`은 실패로 처리하고(503, 장면 채팅 제거), 늦은 `release`는 기록한 뒤 버립니다.
- `release`는 `concluded`(`summary`, `description`, `scenario`, `rating`, 출연진 포함), `abandoned`, `deleted`, `converted` 중 하나를 받습니다. 멱등이어야 하며 잠금을 가지고 있지 않은 장면은 무시해야 합니다. 예외를 던지거나 패키지가 비활성 상태일 때 도착한 release는 기록한 뒤 버립니다. 어느 쪽이든 장면 채팅은 끝난 상태로 남으므로, 오래된 잠금은 `chat-read`로 장면 채팅을 읽어 맞추세요. 그 메타데이터에는 `sceneStatus`가 있고, 결말이 난 장면에는 `sceneSummary`도 있습니다.
- Engine은 패키지 출발점에 대해 Conversation에 아무것도 쓰지 않습니다. 캐릭터 기억은 결말이 날 때 Conversation 장면과 똑같이 저장됩니다.

`capabilityApi`를 1.66보다 오래된 버전으로 선언한 매니페스트에서는 `scenes`를 거부합니다.

<a id="capability-api-1376-home-browser-fullscreen"></a>

### Capability API 1.376: Home 브라우저 전체 화면

`home-browser-tab` 뷰는 `capabilityProps.browserFullscreen`을 받습니다.

- `active`: 현재 이 패키지가 Home 브라우저 콘텐츠 영역 전체를 채우는지 여부입니다.
- `setActive(boolean)`: 이 활성 패키지의 전체 화면을 켜거나 끕니다.
- `enterLabel`과 `exitLabel`: 토글에 사용할 현지화된 접근성 레이블입니다.

앱 내부 전체 화면입니다. Home의 탭, 주소 표시줄과 북마크는 숨겨지지만 Engine 상단 바는 계속 사용할 수 있습니다. 브라우저 Fullscreen API를 호출하지 않으며 브라우저의 전체 화면 지원도 필요하지 않습니다. 상태는 일시적이며 패키지나 Home을 벗어나면 초기화됩니다. 패키지의 모든 화면에 나가기 버튼을 제공하고 `aria-pressed`로 `active`를 나타내세요. 속성 업데이트 시 작성 중인 양식을 교체하지 않고 버튼만 업데이트해야 합니다. 이 컨트롤에 의존하는 패키지는 Capability API 1.376 이상을 선언하며, 이전 패키지는 기존 레이아웃을 유지할 수 있습니다.

<a id="capability-api-1814-cache-the-stable-part-of-a-package-prompt"></a>

### Capability API 1.814: 패키지 프롬프트에서 변하지 않는 부분 캐시하기

`api.runtime.languageModels`로 텍스트를 생성하는 패키지는 프롬프트에서 매 호출마다 같은 부분이 어디서 끝나는지 표시할 수 있습니다. `chatComplete`에 넘기는 메시지에 `cacheBreakpoint: true`를 설정하세요. 그 메시지를 포함해 그 메시지까지의 프롬프트가 캐시되므로, 같은 텍스트로 시작하는 이후 호출은 그 부분에 드는 비용이 줄어듭니다. 지침, 캐릭터 시트, 지금까지의 이야기를 앞에 두고 호출할 때마다 바이트 단위까지 똑같이 유지하세요. 바뀌는 내용은 표시한 메시지 뒤에 두세요.

이 호출은 연결의 다른 호출과 마찬가지로 그 연결의 **Enable prompt caching**(프롬프트 캐싱 활성화)을 따릅니다(1.840). 이 설정이 꺼져 있으면 Engine은 캐싱을 요청하지 않고 표시를 무시합니다. 다만 Claude (Subscription)를 비롯해 자체적으로 캐시하는 제공자는 그래도 캐시합니다. 켜져 있으면 다음과 같습니다.

- Anthropic: Engine은 표시된 각 메시지(시스템 메시지 포함)에 캐시 중단점을 두며, 자체 중단점은 추가하지 않습니다. 표시된 메시지가 없는 호출은 연결이 캐시하는 위치, 즉 마지막 시스템 메시지와 **Cache depth**(캐시 깊이) 위치의 메시지에서 캐시됩니다. 캐시는 5분 또는 1시간 동안 유지됩니다(1.815 참고). 캐시 쓰기는 입력 가격보다 비싸지만 한 번만 청구되고, 읽기는 입력 가격의 일부만 듭니다. 정확한 요율은 모델마다 다르므로 Anthropic의 모델 가격 정보를 확인하세요. Anthropic은 중단점을 최대 4개까지 받습니다. 표시된 메시지가 더 많으면 마지막 4개가 적용됩니다. 텍스트가 없는 메시지를 표시하면 그 앞 메시지가 대신 표시됩니다. 모델이 정한 최소 길이보다 짧은 앞부분은 캐시되지 않으며 평소처럼 비용이 듭니다.
- OpenAI, Gemini, xAI, DeepSeek는 동일한 앞부분을 자체적으로 캐시하므로 표시해도 달라지는 것이 없습니다.
- OpenRouter는 표시를 받지 않으며, 호출은 연결이 캐시하는 위치에서 캐시됩니다. 사용자 지정 OpenAI 호환 엔드포인트는 표시를 무시합니다.
- Claude (Subscription): Agent SDK가 자체적으로 캐시하며 표시는 전송되지 않습니다.

제공자가 보고하면 `usage`는 `cachedPromptTokens`(캐시에서 읽은 토큰)와 `cacheWritePromptTokens`(캐시에 쓴 토큰)를 보고합니다. `promptTokens`는 계속 제공자 방식으로 셉니다. Anthropic과 Claude (Subscription)에서는 캐시에서 읽지도 캐시에 쓰지도 않은 입력만 해당하므로, 전체 프롬프트는 `promptTokens + cachedPromptTokens + cacheWritePromptTokens`이고, 호출이 캐시되면 `promptTokens`는 캐시되지 않은 뒷부분으로 줄어듭니다. OpenAI 호환 경로(OpenRouter 포함)와 Gemini는 캐시된 토큰을 이미 `promptTokens`에 포함해 세므로, 다시 더하면 두 번 세게 됩니다.

이전 Engine은 이 필드를 무시하므로 패키지는 언제든 이 필드를 설정할 수 있습니다. 패키지가 캐싱이나 캐시 사용량에 의존한다면 1.814를 선언하세요.

```ts
const model = await api.runtime.languageModels.resolveForRequest({ connectionId });
const result = await model.chatComplete([
  // Marking the instructions too keeps them read from the cache when the story so far changes.
  { role: "system", content: instructions, cacheBreakpoint: true },
  { role: "system", content: storySoFar, cacheBreakpoint: true },
  { role: "user", content: nextTurn },
]);
const cacheRead = result.usage?.cachedPromptTokens ?? 0;
```

<a id="capability-api-1815-choose-how-long-a-package-prompt-stays-cached"></a>

### Capability API 1.815: 패키지 프롬프트의 캐시 유지 시간 고르기

`chatComplete`는 `cacheTtl: "5m" | "1h"`를 받습니다. Anthropic과, OpenRouter를 통해 사용하는 Claude에서 호출의 프롬프트가 얼마나 오래 캐시에 남는지 정합니다. 연결의 **Extended token caching (1 hour)**(확장 토큰 캐싱, 1시간)가 켜져 있으면 호출이 무엇을 요청하든 캐시는 1시간 동안 유지됩니다(1.840). 꺼져 있으면 `"1h"`는 1시간을 요청하고, `"5m"`을 넘기거나 생략하면 5분 동안 유지됩니다. 같은 앞부분이 5분보다 긴 간격을 두고 다시 쓰일 때는 `"1h"`를 요청하세요. 예를 들어 플레이어가 읽는 동안 장면마다 재사용하는 이야기의 컨텍스트가 그렇습니다. 1시간 캐시 쓰기는 5분 캐시 쓰기보다 비싸므로, 그 1시간 안에 앞부분을 다시 읽을 때만 이득입니다.

**Enable prompt caching**이 꺼진 연결에서는 아무것도 캐시되지 않으므로 이 옵션은 아무것도 바꾸지 않습니다. 자체적으로 캐시하는 제공자(OpenAI, Gemini, xAI, DeepSeek)는 이 옵션을 무시합니다. Claude (Subscription)는 프롬프트 캐싱이 켜져 있든 꺼져 있든 캐시합니다. `"1h"`나 연결의 1시간 캐시는 Agent SDK에 1시간을 요청하고, `"5m"`은 5분을 요청하며, `cacheTtl`이 없으면 이 연결의 채팅에서처럼 해당 계정의 Claude 기본값이 적용됩니다.

이전 Engine은 이 옵션을 무시하므로 패키지는 언제든 이 옵션을 넘길 수 있습니다. 패키지가 이 옵션에 의존한다면 1.815를 선언하세요.

<a id="capability-api-1851-help-icon"></a>

### Capability API 1.851: 도움말 아이콘

`__MARINARA_HOST__.components.HelpTooltip`은 Engine의 공용 `?` 도움말 아이콘입니다. `text`(그리고 선택 사항으로 `label`, `ariaLabel`, `side`, `wide` 또는 `icon: "info"`)를 전달하세요. 마우스를 올리거나 탭하면 표시되며, 하나를 열면 열려 있던 다른 도움말은 닫힙니다. 기능 지원 여부를 확인해 사용하세요. 권한은 필요 없습니다.

### Capability API 1.859: 마우스 오른쪽 버튼 메뉴

`__MARINARA_HOST__.components.ContextMenu`는 지정한 좌표를 기준으로 열리는 Engine의 공용 마우스 오른쪽 버튼 메뉴입니다. `x`, `y`, `items`(각 항목은 `{ label, onSelect, icon?, disabled?, destructive?, hint?, checked?, toggle?, dividerBefore? }`), `onClose`를 전달하세요. 선택 사항으로 `align`, `side`, `autoFocus`, `destructiveTone`, `zIndex`, `catchOutside`를 전달할 수 있으며, 별도 창에는 `targetDocument`도 전달할 수 있습니다. 사용 전에 지원 여부를 확인하세요. 권한은 필요 없습니다.

<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>

### Capability API 1.850: 런타임 로어북 배치와 그룹화

`api.registerLorebookProvider(handler, { timeoutMs })`를 쓰면 패키지가 로어북 항목을 반환해 Engine이 배치하도록 할 수 있습니다. 옵션 인수는 선택 사항입니다. `prompt-context`와 `chat-read` 권한(핸들러가 `scanMessages`로 메시지 텍스트를 받기 때문)과 현재 채팅에 대한 `registerLorebookClaims` 점유가 필요합니다. 선택적 메서드 지원 여부를 확인해 쓰거나, 패키지에 필수이면 Capability API 1.850을 선언하세요. 등록하면 정리 함수가 반환되며, 비활성화하면 제공자가 제거되고 종료된 활성화에서 시도한 등록은 거부됩니다.

핸들러는 `(request, context)`를 받아 `{ entries, handledLorebookIds?, diagnostics? }`를 반환합니다. `request`에는 `chatId`, `chatMeta`, `characterIds`, `personaId`, `activeLorebookIds`, `excludedLorebookIds`, `scanMessages`, `presetOutletNames`, `previewOnly`, `generationTriggers`가 들어 있습니다. 여기서의 제외 목록에는 사용자 제외와 호스트 제외만 들어가며 패키지 점유는 포함되지 않습니다. `presetOutletNames`에는 활성화된 프리셋 섹션의 `{{outlet::name}}` 매크로에서 앞뒤 공백을 제거한 고유한 이름이 나열되며, 비활성화된 섹션과 그룹은 빠집니다. 이름은 대소문자를 구분합니다. `context`는 패키지와 버전을 식별하고 호출자의 기능 컨텍스트를 전달합니다. 각 제공자는 배열과 `chatMeta`를 포함해 `request`의 고유한 사본을 받으므로, 이를 수정해도 Engine 스캔이나 다른 제공자에 영향을 주지 않습니다. 점유 목록과 그 밖의 호스트 스캔 상태는 여기에 포함되지 않습니다. `request.mode`는 `chatMeta.chatMode`와 `chatMeta.mode`보다 우선하는 공식 채팅 모드입니다. `regenerateMessageId`는 스와이프가 교체하는 메시지를 가리키며, 대상이 없을 때(새 답변이나 프리셋 편집기 미리보기처럼 답변 자체가 없는 스캔)는 `undefined`가 아니라 항상 `null`입니다. `currentLocation`은 현재 모드가 소유한 지도가 없으면 null이고, 있으면 해석된 World Maps 위치의 `{ locationId, path, lorebookEntryIds }`를 담습니다. 미리보기도 `previewOnly: true`로 같은 제공자를 실행하므로, 핸들러는 상태를 기록하지 않고 선택한 항목을 반환해야 합니다. 제공자는 호스팅한 멀티플레이어 방이나 플레이어가 정확히 고른 항목 목록에서는 실행되지 않습니다. Conversation 채팅의 Peek prompt는 로어북 제공자를 실행하지 않으므로(제공자 스캔을 넘기지 않음), 제공자 로어는 생성 시에는 포함되지만 거기서는 보이지 않습니다.

모든 기여에는 반환하는 패키지가 점유한 `lorebookId`가 반드시 있어야 합니다. Engine은 점유하지 않은 기여에 대해 경고를 남기고 버립니다. `entryId`가 있으면 Engine은 활성화된 저장 항목을 찾아 그 로어북에 속하는지 확인합니다. 비활성화된 로어북, 항목, 상위 폴더, 제외된 소스 에이전트, 사용자 제외는 여전히 우선합니다. `entryId`가 없으면 `content`를 제공하세요. `id`와 `name`은 선택 사항이며, Engine은 인라인 ID에 패키지별 네임스페이스를 붙입니다. 인라인 기여 역시 존재하고 활성화되어 있으며 점유된 로어북이 필요하고 사용자 제외와 소스 제외를 따릅니다. 모든 기여는 로어북의 채팅 범위를 따릅니다. 원본 메시지 스와이프가 없거나 비활성 상태인 저장 항목은 제외됩니다.

| 항목 필드 | 동작 |
| --- | --- |
| `content` | 인라인 항목이나 저장 항목의 원본 템플릿을 덮어씁니다. 생략하면 저장된 콘텐츠를 씁니다. Engine은 배치하기 전에 포함(include)을 펼치고 매크로를 해석합니다. |
| `position` | `before`, `after`, `depth` 또는 `outlet`입니다. 기본값은 저장된 위치이며, 인라인 항목은 `before`입니다. |
| `depth`, `role` | 기본값은 저장된 값이거나 깊이 `4`와 역할 `system`입니다. 역할은 `system`, `user`, `assistant`입니다. |
| `outletName` | 이름이 있는 아웃렛 대상입니다. 기본값은 저장된 이름입니다. 이름이 없는 아웃렛에는 주입 대상이 없습니다. |
| `order` | 같은 배치 위치의 기본 항목과 순서대로 섞입니다. 기본값은 저장된 순서 또는 `100`입니다. |
| `groupTag` | 앞뒤 공백을 제거했을 때 비어 있지 않은 같은 태그를 공유하는 인접한 표시 항목을 프리셋의 `xml`, `markdown`, `none` 형식의 래퍼 하나로 묶습니다. Before, After, 이름 있는 아웃렛 버킷은 각각 따로 그룹화되며, 깊이 그룹은 깊이와 역할도 같아야 합니다. 매크로 해석 뒤 비어 있는 콘텐츠는 버려지므로 빈 그룹은 아무것도 출력하지 않습니다. |
| `score`, `source` | 스캔 결과에 유지되는 선택적 활성화 메타데이터입니다. |

제공자 항목은 항목 ID를 기준으로 중복을 제거하며 제공자 배치가 우선하고 저장된 이미지를 유지합니다. 이미지만 있는 저장 항목은 해석된 텍스트가 비어 있어도 활성 상태를 유지합니다. 저장된 제공자 항목은 채팅별 자동 비활성화(Ephemeral) 재정의를 사용하며 실제 턴에 포함될 때 횟수를 1회 차감합니다. 미리보기는 남은 횟수를 바꾸지 않습니다. 인라인 항목에는 영구 저장되는 카운트다운이 없습니다. 제공자는 기본 유지(sticky), 쿨다운(cooldown), 딜레이(delay) 상태를 진행시키지 않으며 담당 로어북 항목의 기존 상태를 그대로 유지합니다. 제공자 항목은 Engine의 로어북 토큰 예산에 산입되지 않습니다. 패키지가 직접 항목을 골랐고 검색 예산도 스스로 관리하기 때문입니다.

제공자는 프롬프트 컨텍스트의 기본 제한 시간인 2초를 공유합니다. 등록 시 `timeoutMs`로 최대 5초까지 늘릴 수 있으며, 호출자가 명시한 제한 시간이 있으면 같은 한도 안에서 그 값이 우선합니다. 예외 발생, 시간 초과, 배열이 아닌 잘못된 `entries`, 또는 차례가 오기 전이나 핸들러 실행 중에 제공자가 해제되거나 교체되는 경우(오래된 결과는 버려집니다)에는 그 패키지가 점유한 로어북만 기본 스캔으로 되돌아갑니다. 제공자는 스캔 자체가 제외한 점유 목록을 처리하며, 점유 리졸버를 다시 호출하지 않습니다. 기본 스캔 복귀에는 예외가 하나 있습니다. 제공자가 없는 패키지도 함께 점유한 로어북은 그 패키지의 프롬프트 컨텍스트 기여자(그리고 실패 시 그 점유 로어북 대체 스캔)에 남으므로, 실패한 제공자가 같은 내용을 프롬프트에 두 번 넣지 않습니다. 프리셋 미리보기는 기여자와 대체 스캔을 실행하지 않으므로 제외와 호출 모두에 쓸 제공자 보유 패키지의 점유 목록을 한 번만 선택합니다. 제공자가 없는 패키지가 점유한 로어북은 기본 스캔에 남고, 선택 이후에 등록된 제공자는 이번 스캔에서 실행되지 않으며, 선택 이후에 해제된 제공자는 점유했던 로어북을 되돌려 줍니다. 사용자 제외와 호스트 제외는 그대로 유지됩니다. 성공적인 `{ entries: [] }`는 대체 스캔 없이 점유한 로어북을 처리한 것으로 봅니다. `handledLorebookIds`의 기본값은 그 패키지의 모든 점유이며, 일부만 명시하면 나머지 점유 로어북은 기본 스캔에 맡깁니다. API 1.849 프롬프트 컨텍스트 기여자는 기존의 점유 로어북 재스캔 동작을 유지합니다.

<a id="capability-api-1849-lorebook-management-for-packages"></a>

### Capability API 1.849: 패키지용 로어북 관리

Lorebook Manager처럼 그래프, 검색, 턴 후 업데이트 등 로어북을 직접 관리하는 패키지를 위한 API입니다.

`api.runtime.resources`의 **항목 읽기 및 쓰기**(모두 선택 사항이므로 지원 여부를 확인해 사용하세요):

- `listLorebookSummaries(lorebookIds?)`는 로어북과 그 항목의 요약(`name`, `description`, `tag`, `keys`, `secondaryKeys`, `enabled`, `constant`, `locked`, `relationships`, `updatedAt`)을 본문 없이 반환합니다. 라우팅, 그래프, 많은 항목을 대상으로 한 가벼운 모델 호출에 사용하세요.
- `createLorebookEntry(lorebookId, entry)`는 항목을 하나 만들고 ID를 포함해 반환합니다.
- `updateLorebookEntry(entryId, patch)`는 패치에 지정된 필드만 바꾸어 항목을 반환하며, 알 수 없는 ID에는 `null`을 반환합니다. 잠긴 항목은 패치가 잠금 해제만 수행하는 경우가 아니면 거부됩니다.
- 두 쓰기 작업 모두 로어북 편집기의 스키마로 검증되며(잘못된 필드는 예외를 던지고 알 수 없는 필드는 버립니다), 편집기의 저장과 마찬가지로 캐릭터에 내장된 로어북도 함께 동기화합니다.

**로어북 점유.** `api.registerLorebookClaims(resolver)`에는 `prompt-context` 권한이 필요합니다. 스캔할 때마다 Engine은 `resolver({ chatId, chatMode, chatMeta })`를 호출하며, 반환된 로어북 ID는 그 채팅에서 Engine 자체 스캔 대상에서 제외됩니다. 점유된 로어북은 어떤 방식으로 연결되어 있든(채팅, 캐릭터, 페르소나, 전역) 제외되며, 해당 로어북의 World Maps `current_location` 항목도 함께 제외됩니다. 패키지가 프롬프트 컨텍스트 기여자를 통해 해당 로어북을 직접 주입할 때 사용해 중복 주입을 막으세요.

- 리졸버는 동기식이고 가벼워야 하므로 패키지가 메모리에 유지하는 상태(예: 채팅 연결 정보)에서 응답하세요. 예외를 던지거나 프로미스를 반환하는 리졸버는 아무것도 점유하지 않습니다.
- 채팅에는 아무것도 기록되지 않습니다. 패키지를 비활성화하거나 제거하면 점유가 끝나며, 패키지 컨텍스트가 실행되지 않는 호스팅한 멀티플레이어 방에서는 적용되지 않습니다.
- 점유는 프롬프트를 구성하는 스캔(생성, 채팅의 Peek prompt, 재시도, 로어북 테스트 스캔)과 거기서 에이전트가 읽는 로어북 컨텍스트에 적용됩니다. 프리셋 편집기의 자체 미리보기는 프롬프트를 직접 구성하고 패키지 컨텍스트를 실행하지 않으므로 점유된 로어북을 기본 스캔에 그대로 둡니다. Advanced memory가 켜진 Roleplay 채팅은 예외입니다. 이 미리보기는 드라이런을 거치므로 패키지 컨텍스트가 실행되고 점유가 적용됩니다. 점유는 소속 여부 확인, `{{include::}}`, 에이전트 로어북 트리거, 사용자가 직접 고른 항목(Game 설정, Game 로어 선택)에서는 로어북을 숨기지 않습니다.
- 스캔은 기여자보다 먼저 실행되므로 점유된 로어북은 패키지만 주입합니다. 기여자가 예외를 던지거나, 시간 초과되거나, 턴이 실행될 때 등록되어 있지 않으면, Engine은 그 패키지가 점유한 로어북을 점유가 없었을 때와 같은 방식(키워드, 상시 항목, 현재 위치 항목. 임베딩과 판정문은 제외)으로 해당 턴 스캔의 남은 로어북 토큰 예산 안에서 다시 스캔해 패키지 텍스트가 들어갈 자리에 넣으므로 로어가 유실되지 않습니다. 그 턴에 다른 점유자가 전달한 로어북이나 1.850 로어북 제공자가 스캔에서 처리한 로어북(배치했거나 기본 스캔으로 되돌려 준 것)은 다시 스캔하지 않습니다. 복원된 항목은 그 턴의 항목으로 취급되어 Individual 그룹 턴에서는 다른 캐릭터로 제한된 항목을 여전히 제외하며 이미지도 포함됩니다. 예외가 하나 있습니다. 응답자마다 로어북을 스캔하는 Individual 그룹 대화에서는 그 턴에 재스캔하지 않습니다. 선택적 모델 호출이 실패해도 로컬 결과를 반환하세요. 대체 스캔은 안전망일 뿐입니다.
- 채팅의 Lorebooks 섹션에서는 점유된 로어북에 "Handled by <package name>"이 표시됩니다. `GET /api/chats/:id/lorebook-claims`는 `{ claims: [{ packageId, packageName, lorebookIds }] }`를 반환합니다.

**기여자 제한 시간 연장.** `api.registerPromptContext(contributor, { timeoutMs })`는 후보를 대상으로 모델 호출을 한 번 하는 기여자를 위해 기본 2초에서 최대 5초까지의 제한 시간을 요청할 수 있습니다. 1초 늘어날 때마다 답변이 지연되므로 호출이 길어지면 로컬 대체 결과를 반환하고 꼭 필요한 시간만 요청하세요.

**EntityRef.** `LorebookEntry.relationships`의 키는 접두사 없는 항목 ID이거나 다른 대상을 가리키는 형식화된 `<kind>:<id>` 참조(`char:`, `persona:`, `book:`, `loc:`, `npc:`, `item:`, `itemdef:`, `lore:`)입니다. `@marinara-engine/shared`는 `parseEntityRef`, `formatEntityRef`, `toRelationshipKey`(항목은 접두사 없이, 나머지는 형식화해 저장하며 `loc:5`나 `lore:abc`처럼 다른 대상으로 읽힐 수 있는 항목 ID는 명시적인 `lore:` 접두사를 유지합니다) 및 `remapEntryRelationships`를 내보냅니다. 로어북을 복제하면 내부 항목 사이의 링크는 다시 매핑하고 나머지 링크는 모두 유지합니다. 1.849 이전에는 카드, 페르소나, 다른 로어북으로 가는 링크가 사라졌습니다.

<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>

### Capability API 1.848: 호스트 선택기, 떠 있는 창과 편집기 딥링크

`__MARINARA_HOST__.components`에 공용 검색 선택기(`CharacterSelect`, `LorebookPickerField`, `LorebookListField`, `LorebookPickerWindow`, `PickerField`, `PickerListField`, `PickerListWindow`)와 `FloatingWindow`가 추가됩니다. 에이전트 상세 보기에 렌더링되는 패키지는 `onOpenLorebook(lorebookId, entryId?)`와 함께 `onOpenCharacter(characterId)` 및 `onOpenPersona(personaId)`도 받으며, `entryId`를 전달하면 해당 로어북 항목으로 바로 이동해 펼칩니다. 권한은 필요 없습니다.

<a id="capability-api-1847-switched-off-lorebook-folders"></a>

### Capability API 1.847: 꺼진 로어북 폴더

`runtime.resources.listLorebooks()`가 반환하는 각 레코드에는 `disabledFolderIds`가 들어 있습니다. 꺼져 있는 폴더와 그 안에 들어 있는 모든 폴더의 ID 목록입니다. 플레이 중에는 항목 자체의 `enabled` 값과 상관없이 `folderId`가 이 목록에 있는 항목을 건너뛰므로, 로어북 항목으로 프롬프트를 만드는 패키지도 마찬가지로 건너뛰어야 합니다. 이전 Engine은 이 필드를 빼고 반환합니다. 목록이 없으면 꺼진 폴더가 없는 것으로 처리하거나 1.847을 선언하세요.

```ts
const books = await api.runtime.resources.listLorebooks(ids);
for (const book of books) {
  const off = new Set(book.disabledFolderIds ?? []);
  const entries = book.entries.filter((entry) => !off.has((entry as { folderId?: string | null }).folderId ?? ""));
}
```

### Capability API 1.853: 옷장 항목 추가 및 변경

패키지는 캐릭터나 페르소나 카드에 의상 또는 모습을 추가하고 항목 하나를 변경할 수 있습니다. 둘 다 `character-write`가 필요합니다. 같은 카드에 대한 편집기 저장과 차례대로 처리하며, 호출할 때 카드 버전은 받지 않습니다. 이전 Engine에는 이 메서드가 없으므로 호출 전에 확인하세요. 채팅에서 항목 ID를 저장하므로 삭제는 지원하지 않습니다.

- `wardrobe.addItem(ownerId, { name, kind, summary?, description?, tags?, triggerTags?, default? })`는 항목을 끝에 추가하고, 새 ID를 붙여 `list`와 같은 형식으로 반환합니다. `kind`는 `"outfit"` 또는 `"form"`입니다.
- `wardrobe.updateItem(ownerId, itemId, changes)`는 지정한 필드를 바꾸고 항목을 반환합니다. `null`은 `summary`, `description`, `tags`, `triggerTags`를 지웁니다. ID는 바뀌지 않습니다. `itemId`에는 이름 대신 ID를 넣어야 합니다.
- `list`에도 `summary`가 추가되었습니다. Character Tracker와 Persona Stats가 의상을 고를 때 보는 한 줄 설명입니다. 없으면 비어 있으며 대신 `description`의 앞부분을 읽습니다. 120자에서 잘립니다.
- 의상에서만 `default: true`로 기존 기본 의상 대신 이 항목을 기본으로 지정할 수 있습니다. `false`는 기본 지정을 해제합니다. `setTags`와 마찬가지로 `tags`에 없는 `triggerTags` 항목은 제외됩니다.
- 그림과 스프라이트 폴더에는 쓸 수 없습니다. 패키지에 공개되지 않은 항목 필드나 호출이 건드리지 않은 항목은 저장된 대로 유지됩니다.
- 소유자나 항목을 찾을 수 없거나, 모르는 필드나 형식이 잘못된 필드가 있거나, 이름 또는 종류를 빠뜨렸거나(`addItem`), 모습을 기본값으로 지정했거나, 옷장이 가득 찬 경우 두 메서드 모두 예외를 던집니다. 아무것도 저장하지 않습니다.

### Capability API 1.846: 에이전트 페이지에서 패키지 가이드 열기

설치된 모든 패키지의 상세 보기(`view="detail"`)는 `capabilityProps`에서 `onOpenDocs?: (guideId?: string) => void`를 받습니다. `onOpenDocs()`를 호출하면 패키지 문서 창의 개요가 열리고, 등록된 주제 ID(예: `onOpenDocs("setup")`)를 전달하면 해당 주제가 바로 열립니다. 슬러그가 없거나 유효하지 않으면 `"overview"`로 대체됩니다. 이전 Engine은 `onOpenDocs`를 정의하지 않으므로 호출 전에 `props.onOpenDocs?.(...)`로 확인하거나 `1.846`을 선언하세요.

`"header": "engine"`을 사용하는 패키지는 헤더의 **Manage package**(패키지 관리) 옆에 Engine의 책 모양 **Read how this agent works**(이 에이전트의 동작 방식 읽기) 버튼도 자동으로 표시합니다.

### Capability API 1.845: 모습과 기본 의상, 모습 키워드

- 착용한 모습의 서술문이 Appearance를 대체하면 카드의 기본 의상을 벗습니다. 이때 `wardrobe.active(ownerId, { chatId })`는 채팅에서 모습 위에 입을 의상을 고르지 않은 한 `outfit: null`을 반환하고 `outfitIsDefault`는 포함하지 않습니다. 서술문이 없는 모습은 기본 의상을 유지합니다. 기본 의상을 원래 입고 있을 상황에서 직접 그 의상을 고르면 `outfitIsDefault: true`로 보고합니다.
- 모습에도 키워드 태그를 지정할 수 있습니다. `wardrobe.list`는 모습에 `triggerTags`를 제공하며 `wardrobe.setTags`는 이를 유지합니다. 이전 Engine은 모습의 키워드를 버립니다.

### Capability API 1.844: 채팅의 플레이어

채팅의 플레이어는 Personas의 카드나 Characters에서 플레이하는 카드일 수 있으며, 카드는 채팅을 떠나지 않고 두 라이브러리 사이를 이동할 수 있습니다. 이제 `getChat`과 `listChats`는 채팅마다 `player`를 제공합니다. 카드의 `id`와 현재 속한 `library`이며, 채팅에 플레이어가 없거나 카드가 더 이상 존재하지 않으면 `null`입니다.

`personaId`는 저장된 Personas 필드로 남습니다. 사용자가 Characters의 카드로 플레이하면 비어 있고, 페르소나가 Characters로 이동한 뒤에도 그 ID가 남으므로 사용자가 누구로 플레이하는지 알려면 `player`를 읽으세요. 이전 Engine은 `player`를 포함하지 않습니다. 그때는 `personaId`로 대체하세요.

```ts
const chat = await api.runtime.persistence.getChat(chatId);
const playerId = chat?.player !== undefined ? (chat.player?.id ?? null) : (chat?.personaId ?? null);
```

### Capability API 1.843: 키워드 태그

의상의 태그는 키워드로도 쓸 수 있습니다(1.845부터는 모습도 가능). 마지막 메시지 2개 중 하나에 키워드가 나오면(완전한 단어로 일치하며 대소문자 구분 없음), `<current_wardrobe>`가 소유자에게 그 의상이나 모습이 있음을 내레이터에게 상기시킵니다. 한 사람당 턴마다 최대 3개입니다. 태그 자체는 모델에 절대 보내지 않습니다.

- `wardrobe.list(ownerId)`는 각 항목에 `triggerTags`를 제공합니다. 키워드인 태그이며 `tags`의 부분집합입니다. 없으면 비어 있으며 1.845 이전의 모습에서도 비어 있습니다. 이전 Engine은 이 필드를 포함하지 않습니다.
- `wardrobe.setTags(ownerId, itemId, tags, { triggerTags })`는 어떤 태그가 키워드인지 설정합니다. `tags`에 없는 항목은 버립니다. 모습은 1.845부터 지원합니다. `triggerTags`가 없으면 해당 태그가 남아 있는 한 저장된 키워드를 유지하므로 태그를 지우면 키워드도 지워집니다. 호출은 여전히 저장된 태그를 반환합니다. 키워드는 `list`로 읽으세요. 이전 Engine은 옵션을 무시합니다.

```ts
const { wardrobe } = context.api.runtime;
// Make "party" bring up the club outfit when the chat mentions it.
await wardrobe?.setTags(villagerId, "club", ["party", "night"], { triggerTags: ["party"] });
```

### Capability API 1.842: 기본 의상

카드는 의상 하나를 기본값으로 지정할 수 있습니다. 채팅에서 의상을 고르지 않았을 때 입는 옷입니다. 프롬프트, 이미지, 스프라이트에서는 직접 고른 의상처럼 동작하지만 채팅 기록 뒤에 상기 문구를 추가하지 않습니다.

- `wardrobe.list(ownerId)`는 해당 항목에 `default: true`를 표시합니다. 다른 항목과 이전 Engine은 필드를 포함하지 않습니다.
- `wardrobe.active(ownerId, { chatId })`는 채팅에서 의상을 고르지 않았으면 기본 의상을 `outfit`으로 반환하고 `outfitIsDefault: true`를 함께 반환합니다. 채팅에서 기본 의상까지 벗었으면 `outfit`은 `null`이며 `outfitOff: true`입니다.
- `wardrobe.setActive(ownerId, { chatId, outfitId: null })`은 선택을 지워 기본 의상을 다시 입힙니다. `setActive(ownerId, { chatId, outfitOff: true })`는 기본 의상까지 벗깁니다. `outfitOff`와 `outfitId`를 둘 다 전달하면 예외가 발생합니다. 이전 Engine은 `outfitOff`를 무시하므로, 이 동작이 중요하면 먼저 `capabilityApi`를 확인하세요.

```ts
const { wardrobe } = context.api.runtime;
const now = await wardrobe?.active(villagerId, { chatId });
// Swimming: take everything off, even the usual clothes, until the scene puts something on.
if (now?.outfit) await wardrobe?.setActive(villagerId, { chatId, outfitOff: true });
```

### Capability API 1.841: 옷장 태그

옷장 항목에는 `date`, `formal`, `sportswear` 같은 태그를 붙일 수 있습니다. 사용자가 카드 편집기에서 의상을 분류하려고 추가하며 모델에는 절대 보내지 않으므로, 패키지는 모델 호출 없이 태그로 의상을 고르거나 정렬할 수 있습니다.

- `wardrobe.list(ownerId)` 항목에는 문자열 배열인 `tags`가 있으며 태그가 없으면 비어 있습니다. 이전 Engine은 필드를 포함하지 않습니다.
- `wardrobe.setTags(ownerId, itemId, tags)`는 항목 하나의 태그를 대체하고 카드의 나머지는 그대로 둡니다. 저장된 형태의 태그를 반환합니다. 앞뒤 공백을 제거하고 각각 최대 40자, 항목당 20개까지 허용하며, 대소문자를 무시하고 중복을 버립니다(첫 표기 유지). `[]`는 태그를 지웁니다. 해당 카드의 편집기 저장과 함께 순서를 기다리며 카드 버전은 필요하지 않습니다. `character-write`가 필요하며 소유자나 항목을 알 수 없으면 예외가 발생합니다. 이전 Engine에는 없으므로 먼저 확인하세요.

패키지의 다른 카드 쓰기와 마찬가지로, 태그를 바꾸기 전에 열어 둔 카드 편집기 초안을 사용자가 저장하면 태그 변경이 덮어써질 수 있습니다. 편집기는 옷장 전체를 보내기 때문입니다. 태그에는 `resources.updateCharacterExtensions` 대신 `setTags`를 사용하세요. 전자는 `wardrobe` 값 전체를 대체하므로 패키지가 다시 보내지 않은 항목은 사라집니다.

예를 들어 앱 에이전트가 마을 주민 2명에게 각자의 `date` 의상 중 하나를 입혀 데이트를 준비하고, 관리 패키지가 태그 없는 옷장에 한 번 태그를 붙일 수 있습니다.

```ts
const { wardrobe } = context.api.runtime;
const items = (await wardrobe?.list(villagerId)) ?? [];
// Tags keep the spelling the user typed, so compare without case.
const dateOutfits = items.filter(
  (item) => item.kind === "outfit" && item.tags?.some((tag) => tag.toLowerCase() === "date"),
);
const outfit = dateOutfits[Math.floor(Math.random() * dateOutfits.length)];
if (outfit) save.villagers[villagerId].outfitId = outfit.id;

// A manager with character-write: one model run suggests tags, then each item is written alone.
for (const [itemId, tags] of Object.entries(suggestedTags)) {
  await wardrobe?.setTags?.(villagerId, itemId, tags);
}
```

<a id="capability-api-1840-package-calls-follow-the-connections-prompt-caching"></a>

### Capability API 1.840: 연결의 프롬프트 캐싱을 따르는 패키지 호출

`api.runtime.languageModels`를 통한 `chatComplete` 호출은 연결의 다른 호출과 마찬가지로 그 연결의 **Enable prompt caching**, **Cache depth**, **Extended token caching (1 hour)**를 따릅니다. 각 설정이 패키지 호출에 어떤 영향을 주는지는 1.814와 1.815 섹션에서 설명합니다.

1.840 이전에는 연결의 캐싱이 꺼져 있어도 Anthropic이 표시된 호출을 캐시했지만, 표시되지 않은 호출은 전혀 캐시하지 않았습니다. OpenRouter는 패키지 호출에서 `cache_control`을 받지 못했고, Claude (Subscription)는 표시된 호출에서만 연결의 1시간 캐시를 따랐으며 `"5m"`은 전혀 받지 않았습니다. 또 `cacheTtl`이 연결의 1시간 캐시보다 우선했습니다. 패키지는 아무것도 바꿀 필요가 없습니다. 이 동작에 의존할 때만 1.840을 선언하세요.

### Capability API 1.839: 옷장

`api.runtime.wardrobe`는 캐릭터나 페르소나에 작성된 옷장을 읽습니다. `wardrobe`가 없으면 이전 Engine입니다. 앱 에이전트는 채팅의 선택을 바꾸지 않고 자체 저장 데이터에 옷차림 선택을 보관할 수 있습니다.

- `list(ownerId)`는 `{ id, name, kind, description, spriteFolder, pictures }` 항목을 반환합니다. `kind`는 `"outfit"` 또는 `"form"`이며, `description`은 항목의 서술문, `spriteFolder`는 연결된 폴더의 이름입니다. 연결되지 않았거나 삭제되었으면 null입니다. 그림에는 `index`와 저장된 설명에서 가져온 선택적 `label`이 있으며 저장소 경로는 절대 포함하지 않습니다. 알 수 없는 소유자는 빈 목록을 반환합니다.
- `readPicture(ownerId, itemId, index)`는 `{ base64, mimeType }`을 반환하며 그림이 사라졌으면 null을 반환합니다. 이 읽기에는 권한이 필요하지 않습니다.
- `active(ownerId, { chatId })`는 `chat-read`로 채팅의 `{ outfit, form }`을 읽습니다. 채팅이 없거나 항목 ID가 더 이상 유효하지 않으면 해당 슬롯은 null입니다.
- `setActive(ownerId, { chatId, outfitId?, formId? })`는 `chat-write`로 채팅의 선택을 바꿉니다. 생략한 슬롯은 유지하고 null은 슬롯을 지웁니다. 각 ID는 종류가 맞는 기존 항목이어야 합니다. 내레이터, Illustrator, 스프라이트는 다음 답변부터 새 선택을 따릅니다. 열린 채팅은 채팅을 다시 불러올 때 이를 표시하며 답변마다 다시 불러오므로, 턴 도중의 변경(트래커 에이전트 등)은 그 답변과 함께 나타나고 채팅이 대기 중일 때의 변경은 다음 답변에 나타납니다.

`sprites.resolve`는 항목의 ID인 `wardrobeItem`도 받습니다. 실제로 존재하는 연결 폴더가 `outfit`보다 우선하며, 알 수 없는 항목이나 삭제된 폴더이면 평소의 의상 일치 규칙을 유지합니다. 채팅과 같은 폴더 규칙을 사용합니다. 의상은 빠진 표정의 대체 스프라이트를 허용하지만, 모습은 폴더에 해당 스프라이트 종류가 있으면 그 폴더 안에서만 고릅니다. 클라이언트 `/api/sprites/:ownerId/match` 라우트도 같은 매개변수를 받습니다.

예를 들어 앱 에이전트가 자체 저장 데이터에서 마을 주민에게 "Rain gear"를 입히고 그 의상의 기쁜 스프라이트를 보여 줍니다. 일치하는 저장된 스프라이트가 없으면 옷장 그림을 읽어 이미지 생성의 참조로 사용합니다.

```ts
const { wardrobe, sprites } = context.api.runtime;
const item = (await wardrobe?.list(villagerId))?.find((entry) => entry.name === "Rain gear");
if (item) {
  save.villagers[villagerId].outfitId = item.id;
  const picture = await sprites?.resolve(villagerId, {
    kind: "expression", expression: "happy", wardrobeItem: item.id,
  });
  if (picture?.source === "selected" || picture?.source === "library") return picture.sprite.url;
  const references = (await Promise.all(item.pictures.map(({ index }) =>
    wardrobe!.readPicture(villagerId, item.id, index),
  ))).filter((image) => image !== null).map((image) => image.base64);
  // Pass `referenceImages: references` when generating the missing happy picture.
}
```

<a id="capability-api-1838-persona-records-carry-the-card"></a>

### Capability API 1.838: 페르소나 레코드에 카드 담기

`runtime.resources.listPersonas()`와 `createPersona()`는 `listCharacters()`가 캐릭터를 반환하는 것과 같은 방식으로 페르소나를 반환합니다.

- `data`는 페르소나의 작성된 카드(CharacterData 객체)입니다. 이름, 설명, 성격, 시나리오, 대화 예시, 태그는 최상위에 있고, 배경 이야기, 외형, About me, 색상, 이미지용 외형, 상태 바(`personaStats`)는 `data.extensions`에 있습니다.
- `comment`, `avatarPath`, `isActive`(저장된 텍스트 `"true"` / `"false"`), `createdAt`, `updatedAt`은 레코드에 있습니다.
- `data.avatarPath`는 레코드의 `avatarPath`를 그대로 복사한 값이라서, 아직 평면 행을 읽는 패키지도 실제 초상화 경로를 얻습니다. 이것은 카드의 일부가 아니라 호환성을 위한 복사본이므로, `avatarPath`는 레코드에서 읽으세요.

1.838 이전에는 `data`가 평면 페르소나 행이었습니다(`data.appearance`, JSON 텍스트인 `data.tags`). 레코드 필드와 `data.extensions.<key>`를 우선해 두 형태를 모두 읽으면, 패키지 버전 하나로 이전 Engine과 새 Engine 모두에서 동작합니다. 쓰기(`createPersona`, `updatePersona`)가 받는 필드는 이전과 같습니다.

<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>

### Capability API 1.858: Speak와 같은 방식으로 음성 텍스트 정리하기

`services.tts.ttsService.cleanSpeechText(text)`는 한 줄의 텍스트를 사용자가 저장한 TTS 설정으로 정리해, 그 줄에서 읽어야 할 텍스트를 반환합니다. Speak와 자동 재생은 모든 줄을 같은 정리 과정으로 처리하므로, `speak`나 `speakSequence`로 자기 줄을 직접 읽어 주는 패키지도 사용자가 그곳에서 건너뛰도록 고른 것(괄호 안의 텍스트, 태그 내용, 코드 블록 등)을 똑같이 건너뛰고 마크다운과 장면 태그를 뺍니다. 읽을 것이 남지 않으면 `""`를 반환하므로 그 줄은 건너뛰세요.

- 동기식입니다. Speak가 이미 불러온 설정을 읽으며 서버를 호출하지 않습니다. 설정을 불러오기 전에는 기본 설정이 적용됩니다.
- 결과는 합성을 위한 한 줄짜리 일반 텍스트입니다. 화면에는 원래 텍스트를 계속 표시하세요.
- 텍스트만 정리합니다. **Only read dialogues**(대사만)에 쓸 대사를 골라내지 않고, 답변을 화자별로 나누거나 목소리를 고르지도 않습니다. 이런 일은 Speak가 따로 합니다. **Only read dialogues**가 켜져 있어도 `cleanSpeechText('She walks. "Hello."')`는 서술을 그대로 반환하므로, 서술을 읽어 주는 패키지는 서술을 건너뛸지 직접 정합니다.
- 정리한 텍스트를 `prepareAudio`와 나중의 `speak`나 `speakSequence`에 모두 전달하세요. 캐시는 `cacheKey`만으로 클립을 찾으므로, 원본 텍스트로 클립을 준비하면 정리된 줄 대신 그 클립이 재생됩니다.

권한은 필요 없습니다. 이전 Engine에는 이 메서드가 없으므로 `typeof ttsService.cleanSpeechText === "function"`을 확인하고, 자체 정리 방식을 대체 수단으로 유지하세요. 패키지가 이 메서드 없이 동작할 수 없을 때만 1.858을 선언하세요.

<a id="capability-api-1835-prepare-voice-clips-ahead"></a>

### Capability API 1.835: 음성 클립 미리 준비하기

`services.tts.ttsService.prepareAudio(text, options?)`는 한 줄의 클립을 재생하지 않고 공유 오디오 캐시에 만듭니다. 나중에 `speak`나 `speakSequence`가 쓸 것과 같은 텍스트와 옵션(`cacheKey`, `cacheAliases`, `voice`, `speaker`, `tone`, `audioConnectionId`)으로 호출하세요. 그러면 그 호출은 두 번째 합성 없이 바로 재생을 시작합니다.

- 이미 캐시에 있거나 다른 호출이 만들고 있는 클립은 다시 만들지 않습니다.
- 재생을 멈추거나 바꾸지 않으므로, 한 줄이 재생되는 동안 패키지가 다음 줄을 준비할 수 있습니다.
- 텍스트나 `cacheKey`가 없는 줄은 그 클립을 찾을 방법이 없으므로 건너뜁니다.
- `options.signal`은 기다림만 멈춥니다. `abortCacheGenerationOnAbort`를 설정하지 않으면 이미 보낸 합성은 계속되고 캐시에 저장됩니다.

권한은 필요 없습니다. 이전 Engine에는 이 메서드가 없으므로 `typeof ttsService.prepareAudio === "function"`을 확인하고, 줄이 나타날 때 음성을 내는 방식도 유지하세요. 패키지가 이 메서드 없이 동작할 수 없을 때만 1.835를 선언하세요.

### Capability API 1.834: 저장된 스프라이트와 그림 선택 규칙

`api.runtime.sprites`는 캐릭터나 페르소나의 저장된 스프라이트를 읽으므로, 패키지가 새 그림을 그리기 전에 사용자가 이미 가진 그림을 사용할 수 있습니다. 권한은 필요 없습니다. 이전 Engine에는 없으므로 존재하는지 확인하세요.

- `list(ownerId)`: 저장된 모든 스프라이트를 `{ handle, kind, name, label, folder, url, mimeType }` 형태로 반환합니다. `kind`는 `"expression"`(얼굴) 또는 `"full-body"`입니다. `folder`는 스프라이트가 들어 있는 스프라이트 폴더이며, 사용자는 흔히 옷차림에 따라 폴더 이름을 짓습니다. SVG 스프라이트는 읽을 수 있는 이미지 모델이 없으므로 제외합니다.
- `resolve(ownerId, { kind, expression?, outfit?, selected?, maxReferences? })`: 다음 순서로 그림 선택 규칙을 적용합니다.
  1. `selected`: 사용자가 고른 저장된 스프라이트의 핸들입니다. 예를 들어 착용한 의상의 그림입니다. 해당 스프라이트가 존재하는 동안 우선합니다. `{ source: "selected", sprite }`를 반환합니다.
  2. 요청한 모습이 이미 담긴 저장된 스프라이트입니다. `{ source: "library", sprite, match }`를 반환합니다. 표정(전신이면 포즈)은 이름이 일치해야 하고, 옷차림은 폴더 이름이나 이름의 구성 요소가 일치해야 합니다(`happy_winter_coat`, [이름 변형](../characters/sprites.md#name-variants) 참고). 표정이 없으면 해당 옷차림의 기본 그림(neutral, idle, default)이 일치하는 것으로 봅니다. 표정이 맞아도 다른 옷차림이면 일치하지 않습니다.
  3. 그림을 그릴 때 참조할 저장된 스프라이트입니다. `{ source: "reference", references }`를 반환하며, `maxReferences`(1~4, 기본값 4)개까지 적합한 순서로 나열합니다. 해당 옷차림의 그림, 다른 옷차림의 해당 표정, 기본 표정과 기본 전신 그림 순서입니다. `read`로 읽고 `integrations.images.generate`에 `referenceImages`로 전달하세요.
  4. `{ source: "none" }`: 캐릭터 설명을 바탕으로 그립니다.
- `read(ownerId, handle)`: `{ base64, mimeType, transparent }`를 반환하며, 스프라이트가 사라졌으면 null을 반환합니다. `transparent`는 그림의 배경이 이미 투명하면 true이므로 그대로 유지하세요. 배경 제거를 적용하지 마세요.

Otome Hearth 의상이나 Life Sim 계절별 의상처럼 명시적인 선택을 위해 패키지가 자체 보관하는 그림은 이 모든 것보다 우선하며 호출도 필요 없습니다. 클라이언트 뷰는 `GET /api/sprites/:ownerId/match?kind=expression&expression=happy&outfit=winter%20coat`로 같은 답을 얻습니다.

```ts
const sprites = context.api.runtime.sprites;
const pick = sprites ? await sprites.resolve(characterId, { kind: "full-body", expression: "wave", outfit }) : null;
if (pick?.source === "selected" || pick?.source === "library") return pick.sprite.url;
const references =
  pick?.source === "reference"
    ? (await Promise.all(pick.references.map((entry) => sprites!.read(characterId, entry.handle))))
        .filter((picture) => picture !== null)
        .map((picture) => picture.base64)
    : [];
// Generate with `referenceImages: references`, and ask for a transparent picture only on a connection that can
// make one (its Transparent backgrounds setting).
```

<a id="capability-api-1816-animated-gif-images"></a>

### Capability API 1.816: 애니메이션 GIF 이미지

`images.generate`는 요청에서 `animation: { frameCount?, frameDurationMs? }`를 받으며, 그러면 반복 재생되는 GIF 하나를 반환합니다. 반환값은 `mimeType: "image/gif"`, `ext: "gif"`이고, `images.save`는 이를 `.gif` 파일로 저장합니다. `{}`는 Engine 기본값인 200 ms 프레임 9개를 씁니다. Engine은 `frameCount`를 2~12로, `frameDurationMs`를 20~2000 사이의 10 단위 값으로 제한하며, 프레임 크기는 직접 정합니다. `width`와 `height`의 비율을 따르는 유효한 프레임 가운데 가장 작은 크기로, 예를 들어 정사각형이면 816x816, 9:16이면 608x1088입니다. 이 크기의 프레임 12개는 OpenAI가 문서에 밝힌 8,294,400픽셀을 넘지 않습니다.

GIF를 만드는 것은 OpenAI 연결의 GPT Image 2.6 Flare 또는 Sunburst(`gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`)뿐입니다. GIF는 프롬프트만으로 그립니다. OpenAI는 그림을 받지 않는 `/v1/images/generations`에서만 GIF를 만들기 때문입니다. Engine은 큐 슬롯을 차지하거나 비용이 드는 호출을 보내기 전에 다음 요청을 거부하며, `code`가 `"animation-unsupported"`인 오류를 반환합니다.

- GIF를 만들 수 없는 연결(ChatGPT (Codex login), OpenRouter, NanoGPT, ToAPIs 또는 그 밖의 서비스나 모델): "This image connection can't make GIFs. Use GPT Image 2.6 Flare or Sunburst on an OpenAI connection."
- 그림(비어 있지 않은 `referenceImage`나 `referenceImages` 항목, 또는 `referenceIsCanvas: true`): "A GIF is drawn from the prompt alone, so it can't start from a picture."

빈 `referenceImages` 배열이나 빈 문자열은 그림으로 보지 않습니다. `POST /api/characters/avatar-generation`은 요청 본문에서 같은 `animation`을 받으며, 이런 거부에는 400 `{ error, code: "animation-unsupported" }`로 응답합니다. 그 밖의 경우 응답의 `image`는 `data:image/gif;base64,…` URL입니다.

서비스가 GIF 요청에 정지 이미지로 응답하면 요청은 "The image service sent back a still picture instead of a GIF."라는 오류로 실패합니다. 그 응답에는 이미 비용이 청구되었으므로 실패한 시도로 계산되며, 요청의 대체 연결이 GIF를 만들 수 있으면 그 연결을 한 번 시도합니다. GIF를 만들 수 없는 대체 연결은 건너뜁니다. 연결의 사용자 지정 매개변수로는 정지 이미지에서처럼 `complexity` 같은 옵션을 추가하고 `quality`를 설정할 수 있지만, 모델, 크기, 프레임을 바꾸거나 `background`, `output_compression`, `stream`, `partial_images`, `response_format`, `prompt_rewriter`를 추가할 수는 없습니다. GIF 요청은 `quality`가 `low`, `medium`, `high`, `xhigh`, `max` 중 하나일 때만 이 값을 보냅니다. 기본값(Auto)이면 이 필드를 빼므로 OpenAI의 기본값이 적용됩니다.

이전 Engine은 `animation`을 무시하고 정지 이미지를 그리므로 그 정지 이미지에도 비용이 듭니다. 이전 Engine에서 원하지 않은 정지 이미지에 비용이 들지 않도록, 요청하기 전에 Engine을 확인하세요.

- 클라이언트 번들은 `__MARINARA_HOST__.capabilityApi`를 읽습니다.
- 서버 패키지는 1.816에서 새로 추가된 `api.runtime.capabilityApi`를 읽습니다. 이전 Engine에는 이 값이 없으므로, 값이 없으면 이전 Engine입니다.

```ts
const host = context.api.runtime.capabilityApi;
const makesGifs = !!host && (host.major > 1 || (host.major === 1 && host.minor >= 816));
const result = await context.api.runtime.integrations!.images.generate(source, baseUrl, apiKey, serviceHint, {
  prompt,
  width: 1024,
  height: 1024,
  ...(makesGifs ? { animation: {} } : {}),
});
const isGif = result.mimeType === "image/gif";
```

1.816 Engine에서는 `code === "animation-unsupported"`인 오류를 잡아 대신 정지 이미지를 그리세요. 패키지가 GIF 없이 작동할 수 없을 때만 1.816을 선언하세요. 권한은 필요 없습니다.

<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>

### Capability API 1.817: 채팅 분기가 만들어졌음을 패키지에 알리기

`long-term-memory:runtime` 서비스에는 선택적 메서드 `chatBranched({ chatId, parentChatId })`를 추가할 수 있습니다. 채팅 분기가 만들어지면 Engine은 이 메서드를 한 번 호출하고 끝날 때까지 기다립니다. 호출 시점은 분기 라우트가 복사(메시지, 메타데이터, 스냅샷)를 마친 뒤, 새 채팅을 반환하기 전입니다. 따라서 호출 안에서 분기의 메시지와 `branchParentChatId` 메타데이터를 이미 읽을 수 있습니다. 패키지는 이를 이용해 누군가 읽기 전에 사본을 고칠 수 있습니다.

오류가 난 호출과 몇 초보다 오래 걸리는 호출은 로그에 기록하고 무시하며, 어느 경우든 분기는 반환됩니다. 이 메서드가 없으면 아무것도 바뀌지 않습니다. 이전 Engine은 이 메서드를 호출하지 않으므로, 패키지는 호출이 없을 때도 동작해야 합니다. 권한은 필요 없습니다.

### Capability API 1.818: 패키지가 고른 연결에서 임베딩 가져오기

`api.runtime.embeddingsFor(connectionId)`는 `resolveEmbeddings()`가 따르는 에이전트 연결 대신 패키지 자체 설정이 지정한 소스에서 임베딩을 가져옵니다. `resolveEmbeddings()`와 달리 앱 전체의 **Embeddings**(임베딩) 기본값으로 대체하지 않습니다.

| `connectionId` | 가져오는 대상 |
| --- | --- |
| `null` | 내장 로컬 MiniLM 임베더. |
| 연결 ID | 해당 연결 자체의 임베딩 소스입니다. **Test embedding**(임베딩 테스트)과 같은 방식으로 **Embedding provider**, **Embedding endpoint URL**(임베딩 엔드포인트 URL), 임베딩 모델을 확인합니다. |
| 연결이 없는 ID 또는 사용 가능한 임베딩 소스가 없는 연결 | `null`. 로그를 남기고 완료하며 예외를 던지지 않습니다. |

반환하는 호스트는 `resolveEmbeddings()`와 같은 형태입니다. `spaceId`, `label`, `embed(texts, signal?, inputType?)`를 제공하며 같은 한도(텍스트 128개, 합계 200,000자)와 1.68의 입력 유형을 사용합니다. 호출이 실패하면 `embed`는 `null`을 반환합니다. 소스마다 고유한 `spaceId`가 있으므로 설정이 바뀌면 저장된 벡터를 다시 임베딩하세요.

```ts
const runtime = api.runtime;
const chosen = settings.embeddingConnectionId ?? null; // null: the built-in local model
const embeddings =
  typeof runtime.embeddingsFor === "function"
    ? ((await runtime.embeddingsFor(chosen)) ?? (await runtime.embeddingsFor(null)))
    : await runtime.resolveEmbeddings();
const [queryVector] = (await embeddings?.embed([query], signal, "query")) ?? [];
```

이전 Engine에는 이 메서드가 없으므로 호출 전에 존재하는지 확인하고 예제처럼 대체 경로를 사용하세요. 이 메서드 없이는 패키지가 작동할 수 없을 때만 1.818을 선언하세요. 권한은 필요 없습니다.

<a id="capability-api-1820-showing-a-package-in-agent-activity"></a>

### Capability API 1.820: 에이전트 활동에 패키지 표시하기

`chat-activity` 슬롯은 채팅의 Agent activity(에이전트 활동) 패널에 자체 카드를 추가합니다. 채팅 서랍과 Tracker panel에서 Agent activity 아이콘으로 여는 패널입니다. `contributions.slots`에 슬롯을 선언하고 `activity` 뷰를 등록하세요. Engine은 클라이언트 진입점이 있고 해당 채팅에서 실행하는 활성 패키지마다 요소 하나를 마운트합니다(패키지 ID가 채팅의 활성화된 에이전트 목록에 있어야 합니다). 에이전트 상태와 출력 뒤, 사용자 지정 에이전트의 저장된 출력 앞에 표시됩니다.

```json
{ "contributions": { "slots": ["chat-activity"] } }
```

요소는 일반 기능 식별 정보와 현지화 속성에 더해 `chatId`와 패키지 자체 에이전트 페이지를 여는 `onOpenAgentSettings()`를 받습니다. Engine은 요소 주위에 프레임을 추가하지 않으므로 카드를 직접 그리세요. 보여 줄 내용이 없으면 아무것도 렌더링하지 마세요. 클라이언트 코드가 로드된 뒤에는 빈 요소가 공간을 차지하지 않습니다. 패키지 카드가 하나라도 마운트되어 있으면 패널에 "No agent activity yet"이 표시되지 않으므로 필요하면 자체 대기 문구를 그리세요.

버전 선언이 필수입니다. 1.820 이전의 Engine은 매니페스트를 거부하므로 `chat-activity`를 선언하는 패키지는 1.820을 선언합니다.

#### 패키지가 작업 중이거나 주의가 필요함을 표시하기

`__MARINARA_HOST__.stores.agent.getState().setPackageActivity(packageId, chatId, { busy?, alert? })`는 해당 채팅의 Agent activity 아이콘을 켭니다(`packageId`는 매니페스트의 `id`입니다). 채팅 서랍, 별도 창, Tracker panel 등 아이콘이 어디에 있든 적용됩니다. 패키지가 하나라도 `busy: true`를 보고하면 채팅 자체 에이전트가 작업할 때처럼 아이콘이 회전하며, `alert: true`는 점을 표시합니다. 생략한 필드는 기존 값을 유지하며 두 값이 모두 false인 항목은 제거됩니다. 신호는 채팅별로 보관되므로 채팅을 전환하면 해당 채팅의 신호만 표시됩니다.

```ts
const agent = globalThis.__MARINARA_HOST__?.stores.agent?.getState();
agent?.setPackageActivity?.(id, chatId, { busy: true });
try {
  await doWork();
} finally {
  agent?.setPackageActivity?.(id, chatId, { busy: false });
}
```

Engine은 신호를 스스로 지우지 않으며, `activity` 요소가 마운트 해제되어도 지우지 않습니다(아이콘은 패널이 닫혀 있을 때 가장 중요합니다). 신호 해제는 패키지가 맡습니다. 새로고침이나 `reset()`은 모든 신호를 지우며 채팅 전환은 그대로 둡니다. 작업 중이거나 알림을 보내는 패키지도 활동으로 간주하므로 패널에 "No agent activity yet"이 표시되지 않습니다. 패널에 보여 줄 내용이 있도록 신호와 `activity` 카드를 함께 사용하세요. 이전 Engine에는 메서드가 없습니다. 위 예제처럼 존재하는지 확인하세요. 이 메서드 없이는 패키지가 작동할 수 없을 때만 1.820을 선언하세요. 권한은 필요 없습니다.

### Capability API 1.833: 채팅의 World State 스냅샷 나열하기

`persistence.getGameState(chatId)`는 가장 최근에 커밋된 World State만 반환합니다. `persistence.listGameStates(chatId)`는
각 메시지의 활성 스와이프에 커밋된 스냅샷을 메시지 순서대로 반환하며, 각 레코드의 형태는
`getGameState`와 같습니다. 패키지는 모델에게 텍스트에서 날짜를 찾도록 요청하는 대신,
어떤 메시지에서든 트래커가 저장한 이야기 속 날짜를 읽을 수 있습니다.

커밋된 스냅샷이 없는 메시지, 사용자가 유지하지 않은 스와이프에 저장된 스냅샷, 메시지가 삭제된 스냅샷,
메시지에 연결되지 않은 스냅샷은 제외하므로 마지막 항목은 `getGameState`와 다를 수 있습니다.
`getGameState`처럼 `chat-read` 권한이 필요하며 읽기 전용입니다. 이전 Engine에는
메서드가 없습니다. 위 예제처럼 존재하는지 확인하세요. 이 메서드 없이는 패키지가 작동할 수 없을 때만 1.833을 선언하세요.

```ts
const states = (await api.runtime.persistence.listGameStates?.(chatId)) ?? [];
```

<a id="capability-api-1391-advanced-memory-scene-summaries-and-the-memory-block"></a>

### Capability API 1.391: Advanced memory 장면 요약과 기억 블록

`persistence.listChatSummaries(chatId)`는 `advancedMemory`도 반환합니다. 이는 채팅에서 활성화되어 있고 완료된 Advanced memory 장면 요약이며, 작성된 순서대로 정렬됩니다. 다시 요약한 장면은 끝으로 이동하므로 이야기 순서가 필요하면 `startMessageId`를 사용하세요. 각 요약에는 `id`, `sceneId`, `kind`(`"scene"`), `title`, `content`, `timeline`, `startMessageId`, `endMessageId`, `audienceCharacterIds`, `sourceFingerprint`, `updatedAt`, `memory`가 있습니다. 오래된 채팅에는 `sceneId`가 같은 한 장면의 복사본이 여러 개 있을 수 있습니다. 상시, 임시, 발췌 및 회고 레코드는 나열되지 않습니다.

`long-term-memory:runtime` 서비스에는 문단 하나 또는 `null`을 반환하는 선택적 메서드 `summaryMemoryInstruction()`를 추가할 수 있습니다. 채팅의 활성 에이전트 목록에 Long-Term Memory가 있으면 Engine은 장면 요약의 각 첫 단계 요청(여러 부분으로 나눈 장면은 각 부분의 요청)에 해당 문단을 덧붙이고, 같은 JSON 응답에 `"memory"` 문자열을 포함하도록 요청합니다. 이 문자열은 그대로 저장하고 `memory`로 반환합니다. Engine은 이를 파싱하지 않으므로 형식은 패키지가 정합니다. 여러 부분으로 요약한 장면은 각 부분의 블록을 빈 줄로 연결하여 받습니다. 요약을 합치는 요청에는 이 블록이 전달되지 않습니다. 문단은 최대 4,000자로 제한됩니다.

응답에 블록이 없었을 때, 사용자가 요약을 수동으로 편집한 뒤, 그리고 1.391 이전에 작성된 레코드에서는 `memory`가 `null`입니다. 이 메서드가 없거나 채팅의 목록에 Long-Term Memory가 없으면 요약 요청은 바뀌지 않습니다.

블록은 일부 참여자가 보지 못한 메시지까지 포함한 전체 장면을 바탕으로 작성한 단일 문자열이며, 줄거리 요약과 달리 읽는 사람별 구역이 없습니다. 캐릭터에게 기억을 보여 주는 패키지는 `audienceCharacterIds`를 기준으로 레코드의 제공 범위를 직접 제한해야 합니다.

이전 Engine은 `advancedMemory`를 반환하지 않습니다. 존재 여부를 확인하거나 1.391을 선언하세요.

```ts
const scenes = (await api.runtime.persistence.listChatSummaries?.(chatId))?.advancedMemory ?? [];
```

### Capability API 1.390: Engine이 에이전트 페이지 헤더를 그립니다

`contributions.agentDetail`이 있는 패키지는 `"header": "engine"`을 설정할 수 있습니다. 그러면 Engine이 다른 모든 에이전트 페이지와 같은 헤더를 그립니다. 뒤로 가기, 스토어 배너와 로고, 이름, 열린 채팅의 Active 토글, 책 모양 **Read how this agent works**(이 에이전트의 동작 방식 읽기) 버튼(1.846부터), 패키지 관리가 포함됩니다. `detail` 뷰는 두 가지 추가 프롭을 받습니다. `engineHeader: true`와 헤더 작업 영역의 요소인 `headerSlot`입니다. `engineHeader`가 설정되면 자체 헤더를 숨기고, 헤더의 추가 버튼(예: “기억 추가” 또는 도움말)은 React 포털이나 `appendChild`로 `headerSlot`에 렌더링하세요. 첫 렌더링에서 `headerSlot`은 `null`이므로 다음 프롭 업데이트를 기다리세요. 이 플래그가 없으면 패키지는 이전처럼 전체 페이지를 유지합니다. 설정할 때 Capability API 1.390을 선언하세요.

<a id="capability-api-1389-hide-or-show-messages-from-the-ai"></a>

### Capability API 1.389: AI에게서 메시지 숨기기와 다시 보이게 하기

`persistence.setMessagesHiddenFromAI(chatId, messageIds, hidden)`은 Engine의 요약 기능이 **Hide summarised messages**(요약된 메시지 숨기기)로 처리하는 것처럼, 한 채팅의 메시지를 AI에게서 숨기거나 다시 보이게 합니다. `chat-write` 권한이 필요하며 메시지와 모든 스와이프를 변경합니다. 채팅을 찾을 수 없으면 요청을 거부합니다.

- 이 채팅의 메시지가 아닌 ID는 무시합니다.
- 사용자가 표시 여부를 직접 설정한 메시지는 절대 변경하지 않습니다.
- 이 호출로 플래그가 바뀐 메시지의 ID를 반환합니다. 이미 숨겨진 메시지(예를 들어 요약 기능이 숨긴 메시지)는 반환하지 않으므로, 반환된 ID를 기록하고 나중에 그 메시지만 다시 보이게 하세요.

이전 Engine에는 이 메서드가 없으므로 존재 여부를 확인하거나 1.389를 선언하세요.

```ts
const hidden = (await api.runtime.persistence.setMessagesHiddenFromAI?.(chatId, messageIds, true)) ?? [];
```

<a id="capability-api-1388-a-service-only-the-engine-can-read"></a>

### Capability API 1.388: Engine만 읽을 수 있는 서비스

패키지가 등록한 모든 서비스는 다른 모든 패키지가 `runtime.services.get(key)`로 읽을 수 있습니다. 생성 중에 Engine이 호출하는 런타임처럼 Engine만 사용할 서비스는 세 번째 인자를 받습니다.

```ts
api.registerService("my-package:runtime", service, { hostOnly: true });
```

Engine 자체의 조회는 이 서비스를 계속 반환합니다. `runtime.services.get`은 소유자를 포함한 모든 패키지에 이 서비스 대신 `null`을 반환합니다. 서비스를 해제하면 플래그도 지워지므로 같은 키를 플래그 없이 다시 등록할 수 있습니다. 1.388보다 오래된 Engine은 이 인자를 무시하므로 서비스를 계속 읽을 수 있습니다. 이전 Engine에서 기밀성을 지키기 위해 `hostOnly`에 의존하지 마세요.

<a id="capability-api-1387-read-a-chats-summaries"></a>

### Capability API 1.387: 채팅 요약 읽기

`persistence.listChatSummaries(chatId)`는 Engine이 채팅에 보관하는 요약을 반환하므로, 패키지가 요약을 얻으려고 채팅 메타데이터를 파싱할 필요가 없습니다. `listMessages`와 마찬가지로 `chat-read` 권한이 필요하며 복사본을 반환합니다.

- `day`와 `week`: 날짜별 Conversation 요약입니다(`"DD.MM.YYYY"`, 주는 해당 주 월요일 기준). 각각 `{ summary, keyDetails }` 형식입니다.
- `rolling`: 채팅 순서대로 정렬된 누적 요약 항목이며, 비활성화된 항목도 포함됩니다(`enabled`를 확인하세요). 이전 방식의 단일 요약만 있는 채팅은 `origin: "legacy"`가 붙은 항목 하나로 읽히며, 날짜는 채팅의 마지막 업데이트 시각입니다.
- `gameSessions`: Game의 이전 세션별 요약입니다. 모든 항목이 완전한 형태로 반환됩니다. 누락된 텍스트 필드는 `""`, 누락된 목록은 `[]`로 읽히고, 이전 방식의 `revelations` 목록은 `keyDiscoveries`에 합쳐집니다. `sessionNumber`가 없으면 항목의 위치를 사용합니다(1부터 시작). 날짜가 없는 항목은 채팅의 마지막 업데이트 시각을 사용합니다.

요약이 없거나 찾을 수 없는 채팅에는 빈 값이 반환됩니다. 이전 Engine에는 이 메서드가 없으므로 존재 여부를 확인하거나 1.387을 선언하세요.

```ts
const { day, week, rolling, gameSessions } = (await api.runtime.persistence.listChatSummaries?.(chatId)) ?? {};
```

<a id="capability-api-1386-open-a-connection-and-raw-generation-for-packages"></a>

### Capability API 1.386: 연결 열기와 패키지의 원시 텍스트 생성

브라우저 뷰는 `openConnection(connectionId)`를 받습니다. 저장된 해당 연결의 편집기를 열므로, 연결 선택 기능이 있는 패키지는 자체 제공자 설정 대신 **Edit connection**(연결 편집)을 제공할 수 있습니다. 편집기를 닫으면 Home이 패키지 탭으로 돌아옵니다. 채팅 열기처럼 다른 경로로 나가면 돌아오지 않습니다. 데스크톱에서는 편집기가 열린 동안 Home과 패키지 뷰가 마운트 해제되므로 입력한 내용을 먼저 저장하세요. 이전 Engine에는 이 함수가 없으므로 버튼을 표시하기 전에 `openConnection`이 있는지 확인하세요.

```ts
if (typeof props.openConnection === "function") props.openConnection(connectionId);
```

브라우저 패키지는 별도의 서버 부분 없이도 저장된 연결로 텍스트를 생성할 수 있습니다. 호스트 API 클라이언트를 통해 `POST /api/generate/raw`를 호출하면 CSRF 및 관리자 헤더가 추가됩니다.

- `connectionId`: 저장된 연결입니다. 저장된 매개변수가 적용되며, `parameters`(`temperature`, `maxTokens`, `maxContext`, `topP`, `topK`, `minP`, `frequencyPenalty`, `presencePenalty`, `reasoningEffort`, `verbosity`, `serviceTier`, `customParameters`, `enabledParameters`)가 필드별로 덮어씁니다.
- `messages`: `{ role: "system" | "user" | "assistant", content }` 형식의 메시지 1~200개입니다. 같은 역할의 연속 메시지는 합쳐지며, Engine 자체 생성과 마찬가지로 프롬프트가 모델 컨텍스트에 맞게 조정됩니다.
- `streaming`: `true`이면 서버 전송 이벤트로 응답합니다. 그렇지 않으면 `{ content, runId }` 또는 `{ aborted: true, runId }`를 반환합니다.
- `runId`: 실행 식별자입니다. `{ runId }`를 포함한 `POST /api/generate/raw/abort`로 실행을 중단할 수 있으며, 요청을 닫아도 중단됩니다.
- `debugMode`(1.386): 브라우저 뷰의 `debugMode`를 전달하세요. 값이 true이거나 서버가 `DEBUG_AGENTS`로 실행되면 제공자에게 보낸 최종 메시지와 응답을 서버 로그에 기록합니다. 본문을 엄격하게 검증하므로 이전 Engine은 이 필드를 거부합니다. 1.386을 선언한 패키지에서 값이 true일 때만 보내세요.

이벤트는 `raw_started`(`{ runId }`), `token`(다음 텍스트 조각), `result`(`{ content }`, 전체 텍스트), `aborted`, `error`(메시지), Engine의 대체 연결이 응답했을 때의 `fallback_used`, 그리고 항상 마지막인 `done`입니다.

<a id="capability-api-150-professor-mari-actions"></a>

### Capability API 1.50: Professor Mari 동작

새 `mari-actions` 권한을 가진 패키지는 이름 있는 동작을 Professor Mari에게 제공할 수 있습니다. 자체 ID 아래 서비스 하나를 등록하면 Mari의 `package_service` 도구가 동작을 나열하고 사용자 요청에 따라 실행합니다.

```ts
export async function activate({ api }) {
  api.registerService("mari-actions:my-package", {
    list: () => [
      {
        name: "add-idea",
        summary: "Give a Creator an idea for a post.",
        inputs: { accountId: "The Creator.", text: "The idea." },
      },
    ],
    run: async (name, input, { signal }) => {
      const parsed = schemas[name]?.safeParse(input);
      if (!parsed?.success) return { ok: false, status: 400, error: "Invalid input." };
      return { ok: true, value: await doIt(name, parsed.data, signal) };
    },
  });
}
```

알아 두어야 할 규칙은 다음과 같습니다.

- 키는 등록 패키지의 `mari-actions:<package-id>`여야 합니다. 권한이 없거나 다른 패키지 ID로 등록하면 예외가 발생하므로 Mari가 실행하는 동작은 항상 명시된 패키지 소유입니다.
- `list()`는 `{ name, summary?, inputs? }` 항목을 반환합니다. 이름은 문자, 숫자, `.`, `_`, `-`로 된 1~80자이며 다른 항목은 표시하지 않습니다. Mari가 읽는 `summary`와 `inputs`는 쉬운 말로 작성하세요. 처음 50개 동작만 보거나 실행할 수 있습니다. Mari는 동작당 입력을 최대 40개 보고 입력 이름은 80자, 각 텍스트는 300자로 자릅니다. `list()`가 5초 내 응답하지 않으면 패키지 동작을 생략합니다.
- `run(name, input, { signal })`은 목록에 있는 이름과 최대 64,000자의 일반 JSON 객체로만 호출됩니다. 모델에서 온 입력이므로 작업 전에 자체 스키마로 검증하세요. `{ ok: true, value }` 또는 `{ ok: false, status?, error }`를 반환하며 Mari는 오류 텍스트 앞 2,000자를 봅니다. 사용자가 Mari를 중지하거나 5분이 지나면 `signal`이 취소됩니다. Engine도 기다리지 않으므로 작업을 중지하세요.
- Engine은 Mari가 읽기 전에 `value`의 데이터 URL을 생략하고 긴 응답을 자릅니다. 파일 대신 ID와 짧은 텍스트를 반환하세요.
- 목록 조회는 읽기 전용입니다. 모든 실행은 Mari Permissions mode에서 변경으로 셉니다. Plan은 거부하고 Manual은 사용자의 Accept를 기다립니다. Engine은 패키지 동작을 미리 보거나 되돌릴 수 없어 **Undo**(되돌리기) 버튼이 있는 변경 카드를 표시하지 않습니다. 되돌리기 어려운 변경에는 자체 취소 동작을 제공하세요. 이 때문에 Plan은 읽기만 하는 동작도 거부합니다.
- 패키지를 비활성화하거나 제거하면 동작도 제거됩니다.

매니페스트의 `capabilityApi`가 1.50보다 오래되면 `mari-actions`를 거부합니다.

### Capability API 1.36: 패키지 업적

새로운 `achievements` 권한이 있는 패키지는 홈의 **Achievements**(업적) 패널에 배지를 추가하고, 열렸는지 확인하고, 직접 열 수 있습니다. 패널에서는 Engine 자체 배지 뒤에 패키지 이름을 제목으로 한 섹션에 표시합니다.

```ts
export async function activate({ api }) {
  api.registerAchievements([
    { id: "first_run", title: "First Run", description: "Ran the package once.", iconPath: "art/first-run.png" },
    {
      id: "ten_runs",
      title: "Regular",
      description: "Ran the package ten times.",
      target: 10,
      readProgress: () => runs,
    },
  ]);
  // Later, when the package decides a badge is earned:
  if (await api.runtime.achievements.unlock("first_run")) celebrate();
}
```

알아 두어야 할 규칙은 다음과 같습니다.

- ID에는 `<packageId>.<id>` 네임스페이스가 붙습니다. 기본 제공 ID에는 점이 없으므로 서로 충돌하지 않습니다. 호스트는 로컬 ID와 네임스페이스가 붙은 ID를 모두 받으며, 패키지가 직접 등록하지 않은 ID는 거부합니다.
- `unlock(id)`는 배지를 실제로 연 호출에만 `true`를 반환합니다. `isUnlocked(id)`와 `list()`는 상태를 읽으며, `list()`는 패키지 자체 배지를 진행 상황과 함께 반환합니다.
- 개수 집계는 패키지가 담당합니다. 등급제 배지는 `target`과 `readProgress` 콜백을 둘 다 설정하거나 둘 다 생략합니다. 개수가 목표에 도달하면 Engine이 자체 등급제 배지를 확인하는 같은 처리 과정에서 업적을 엽니다. 카운터는 영속성 호스트에 보관하세요. 콜백이 예외를 던지거나 **2초** 안에 완료되지 않으면 0으로 보고하고 로그에 기록합니다. 도구와 마찬가지로 이 제한은 비동기 대기에만 적용됩니다. 이벤트 루프를 막는 동기 작업은 중단할 수 없습니다.
- `iconPath`는 패키지 자산 루트 안의 경로이며 패키지 자산 라우트에서 제공합니다. 잠긴 카드에는 계속 자물쇠가 표시됩니다. 이미지를 불러오지 못하면 `icon`으로 대체합니다(기본값은 `trophy`).
- `title`과 `description`은 표시할 텍스트입니다. 언어 팩에서 `capabilityAchievements.<packageId>.<id>.title`과 `.description`으로 덮어쓸 수 있습니다.
- **패키지당 배지는 최대 32개**입니다. 일괄 등록에 잘못된 항목이 하나라도 있으면 아무것도 등록하지 않습니다.
- 패키지를 비활성화하거나 제거하면 배지가 숨겨집니다. Engine 자체 배지처럼 업적을 연 기록은 유지되며, 패키지가 돌아오면 다시 표시됩니다.

`api.registerAchievements`와 `api.runtime.achievements`는 이 API를 지원하는 새로운 Engine에만 있으므로, 이를 사용하는 패키지는 `capabilityApi` 1.36을 선언합니다.

<a id="capability-api-135-agent-home-widgets"></a>

### Capability API 1.35: 에이전트 Home 위젯

에이전트 패키지는 Home 위젯 그리드에 최대 세 카드를 제공할 수 있습니다. Engine이 자동으로 배치하지는 않습니다. 사용자가 **Home widgets**(홈 위젯) 창에서 추가하고 숨기고 복원하며, 카드는 그곳에서 에이전트 아래에 묶여 표시됩니다. 순서는 Home에서 끌어서 바꿉니다. Engine은 그리드, 프레임, 레이아웃을 담당하고 패키지는 카드 내부를 담당합니다.

`home-widget` 슬롯과 위젯 정의를 함께 선언하세요.

```json
{
  "schemaVersion": 2,
  "capabilityApi": { "major": 1, "minor": 35 },
  "kind": ["agent"],
  "permissions": ["ui"],
  "entrypoints": { "client": "client.js" },
  "contributions": {
    "slots": ["home-widget"],
    "homeWidgets": [
      {
        "id": "latest",
        "label": "Latest Posts",
        "description": "The newest posts from the feed.",
        "size": "large",
        "iconPath": "art/widget.png",
        "accent": "violet",
        "surface": "solid",
        "header": "banner"
      }
    ]
  }
}
```

- `id`는 소문자 kebab-case이며 최대 64자, 패키지 안에서 고유해야 합니다.
- `label`(1~80자)은 **Home widgets** 창의 텍스트이고, `description`(최대 200자)은 카드에 전달됩니다. 언어 팩은 `localizations.<locale>.homeWidgets.<id>.label`과 `.description`으로 바꿀 수 있습니다.
- `size`는 `compact` 또는 `large`입니다. 큰 위젯은 그리드 공간을 더 차지합니다.
- `icon`은 Engine 아이콘 이름(`activity`, `bell`, `calendar`, `chart`, `circle`, `clock`, `file`, `flame`, `heart`, `image`, `list`, `message`, `sparkles`, `star`, `zap`)입니다. `iconPath`는 패키지 이미지(`gif`, `jpg`, `jpeg`, `png`, `webp`)이며 `files[]`에 등록해야 합니다.
- `accent`, `surface`, `header`는 Engine 표시 프리셋을 선택합니다.

패키지가 `ui` 권한과 클라이언트 진입점이 있는 `agent`가 아니거나, 슬롯과 `homeWidgets`를 함께 선언하지 않았거나, 두 위젯 ID가 같거나, `capabilityApi`가 1.35보다 오래되면 설치를 거부합니다.

Engine은 패키지 클라이언트 요소를 `view="widget"`으로 마운트합니다. 일반적인 `packageId`, `packageVersion`, `localization` 외에 `capabilityProps`에는 다음이 있습니다.

- `widgetId`, `widgetLabel`, `widgetDescription`, `widgetIcon`, `widgetIconPath`, `widgetAccent`, `widgetSurface`, `widgetHeader`: 그릴 카드 정의입니다. 한 번들로 선언된 모든 위젯을 그릴 수 있습니다.
- `active`: Home이 표시되고 카드가 보일 때만 `true`입니다. `false`이면 폴링과 애니메이션을 멈추세요.
- `onOpenNoodle()`: 패키지 자체 Home 브라우저 탭을 엽니다. 이름과 달리 `home-browser-tab` 슬롯을 선언한 모든 패키지에서 작동합니다. 탭이 없으면 이 함수와 `onOpenPost`는 아무것도 하지 않습니다.
- `onOpenPost(id)`: 자체 Home 탭의 항목을 엽니다. `id`는 최대 128자의 문자열이며 다른 값은 무시합니다. 탭의 `view="browser"` 요소가 `focusPostId: id`를 받습니다. 항목을 표시한 뒤 `onFocusPostHandled()`를 호출해 탭이 해당 항목에 다시 포커스를 주지 않게 하세요. 다른 탭으로 전환하면 대기 중인 포커스를 버립니다.

위젯은 에이전트의 작은 화면이지 두 번째 사본이 아닙니다. 작게 유지하고 큰 작업은 브라우저 탭으로 안내하세요.

### Capability API 1.34: 자체 캐릭터 시트가 있는 생물

도감 생물은 규칙 집합 자체 필드를 사용하는 캐릭터 시트인 `sheet`를 가질 수 있으며 필요한 부분만 채워도 됩니다. 전투에서는 생물을 파티원과 똑같이 구성하므로 체력, 방어, 내성, 우선권, 속도, 목록의 능력은 규칙 집합 선언에서 가져오고 생물 자체의 풀에서 능력 비용을 지불합니다. 이 경우 시트 옆에 `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`를 주지 않으며 자체 블록 행동은 생략할 수 있습니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 34 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/creatures.json"] } }
}
```

설치 검사는 1.27처럼 규칙 집합 자체 바이트와 설치에 있는 모든 카탈로그 파일을 읽습니다. 생물 시트의 행은 그 목록에 공급하는 카탈로그 항목을 `_catalog: "<catalog>/<entry>"`로 표시할 수 있고 Engine은 도감과 함께 해당 카탈로그도 전투에 불러옵니다. 1.20~1.33과 같은 이유로 버전 선언이 필수입니다. 키를 읽지 못하는 Engine은 엄격한 카탈로그 파일 전체를 거부하므로 제공 패키지는 1.34를 선언합니다. 권한은 필요 없습니다.

### Capability API 1.33: 반응 트리거

카탈로그 항목의 `mechanics.reaction`은 `true` 대신 객체일 수 있습니다. `on`은 반응을 일으키는 이벤트를, `at`은 반응의 대상을 지정하며, `cancels`는 대기 중인 행동이 아예 일어나지 않도록 취소합니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 33 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json", "catalogs/spells.json"] } }
}
```

`on`은 항목 소유자에게 명중하기 전인 `aimed` 또는 소유자가 피해를 받은 뒤인 `harmed`입니다. `on`을 설정해야 해당 이벤트의 반응 메뉴에 항목이 추가됩니다. `at`은 이벤트를 일으킨 대상을 지정하는 `source` 또는 항목 자체의 대상을 유지하는 `chosen`입니다. 이미 일어난 일은 취소할 수 없으므로 `aimed`만 `cancel`할 수 있습니다. 취소한 행동의 비용은 누구에게든 반응을 요청하기 전에 이미 지불했으므로 소비된 채로 남습니다.

`"reaction": true`만 있는 항목은 자기 턴에 쓰지 않는다는 뜻일 뿐 메뉴에 제공하기에는 부족하여 어디에도 나오지 않고 새 버전도 필요 없습니다. 객체 형식은 1.20~1.32와 같은 이유로 버전 선언이 필수입니다. 객체를 읽지 못하는 Engine은 엄격한 카탈로그 파일 전체를 거부하므로 제공 패키지는 1.33을 선언합니다. 권한은 필요 없습니다.

### Capability API 1.32: 공격 횟수를 자체 제한하는 무기

공격 소스는 자체 목록의 불리언 열인 `strikesCappedBy`를 선언할 수 있습니다. 그 열이 켜진 행은 목록의 `strikes`가 몇 회든 한 번의 공격만 얻습니다. 따라서 턴에 한 번 발사하는 무기는 한 발을 유지하고 다른 무기는 시트가 허용한 횟수만큼 공격합니다. SRD 5.1의 Loading 속성, 즉 "보통 가능한 공격 횟수와 무관하게 행동, 보너스 행동 또는 반응으로 발사할 때 탄약 한 발만 쓸 수 있다"는 규칙을 위해 존재합니다.

```json
{
  "capabilityApi": { "major": 1, "minor": 32 },
  "kind": ["ruleset"],
  "contributions": { "assets": { "paths": ["ruleset.json"] } }
}
```

함께 `strikes`가 필요하며 없으면 거부합니다. 한 번 소비해 한 번 공격하는 목록은 이미 모든 행을 한 번으로 제한하기 때문입니다. 1.20~1.31과 같은 이유로 버전 선언이 필수입니다. 키를 읽지 못하는 Engine은 규칙 집합 전체를 거부하므로 제공 패키지는 1.32를 선언합니다. 권한은 필요 없습니다.

### Capability API 1.31: 호스트 생성 서비스 통합

서버 패키지는 `api.runtime.integrations`로 현재 Engine의 LLM, 이미지, 영상 서비스를 사용할 수 있습니다. 매니페스트에 Capability API 1.31을 선언하고 활성화 중 통합 호스트가 있는지 확인하세요. 오래된 Engine은 패키지 활성화 전에 새 API 요구를 거부합니다. 제공자 작업에는 `network`, 미디어 저장·임시 배치·제거에는 `storage` 권한이 필요합니다.

- `llm.createProvider(...)`는 사용자 지정 요청 매개변수와 헤더를 포함해 Engine 제공자 팩터리와 같은 연결 설정을 받습니다. 반환 제공자는 `chat`, `chatComplete`, `embed`, `maxContextValue`, `maxTokensOverrideValue`를 지원하며 인증 정보 속성은 공개하지 않습니다.
- `llm.localSidecar()`는 같은 파사드로 호스트의 로컬 사이드카 제공자를 반환합니다.
- `llm.withFallback(...)`는 같은 패키지 호스트가 만든 제공자를 감싸며 Engine의 요청 수용, 대체 알림, 제공자 선택 동작을 유지합니다.
- `images.generate(...)`와 `videos.generate(...)`는 취소, 요청 로그, 네트워크 검사, 미디어 큐를 포함한 현재 Engine 구현을 사용합니다. 호출자의 `signal`과 UI `debugMode`가 있으면 전달하세요. 1.816부터 이미지 요청의 `animation`은 반복 재생되는 GIF를 요청합니다([Capability API 1.816](#capability-api-1816-animated-gif-images) 참고).
- `images.save`, `images.remove`, `images.stage`, `images.sweepStaged`는 갤러리의 안전한 쓰기와 임시 파일 수명 주기를 재사용합니다. `videos.save`와 `videos.remove`는 영상 저장 경로를 재사용합니다. `images.resolveNovelAiRequestSize`는 호스트의 NovelAI 크기 정규화를 재사용합니다. 영상 길이와 공개 참조 업로드 정규화도 `videos.resolveDuration`, `videos.resolveReferenceUpload`로 사용할 수 있습니다.
- `speech.transcribe(audio, { filename, mimeType, signal })`는 녹음한 오디오를 사용자가 **Connections**(연결)의 **Jobs**(작업) 상자에 있는 **Dictation**(받아쓰기) 작업 설정에서 설정한 음성 인식 서버로 보내고, 변환된 텍스트를 반환합니다. 그 서버가 꺼져 있으면 `null`을 반환하므로 패키지는 자체 음성 변환을 그대로 사용합니다. 호스트의 URL 정책(`STT_LOCAL_URLS_ENABLED`)과 크기, 시간 제한을 적용하며 저장된 키는 절대 노출하지 않습니다. `speech`는 선택적이며 더 새로운 Capability API를 요구하지 않습니다. `typeof api.runtime.integrations?.speech?.transcribe === "function"`을 확인하고, 오래된 Engine에서는 대체 경로를 사용하세요.

공유 요청·결과 타입은 `@marinara-engine/shared`에서 내보냅니다. 패키지별 프롬프트 구성과 작업 조정은 패키지에 두고, 제공자 입출력은 Engine 서비스 구현을 복사하지 말고 이 호스트 진입점을 호출하세요. 순수 헬퍼와 타입은 여전히 번들에 포함할 수 있습니다.

<a id="capability-api-1881-what-a-video-connection-makes"></a>

### Capability API 1.881: 동영상 연결로 만들 수 있는 것

Global gallery에 저장된 이미지를 `api.runtime.integrations.videos.animateGalleryImage`로 움직이게 만드는 패키지는 프롬프트를 직접 작성합니다. `api.runtime.integrations.videos.describe(connectionId)`는 무엇에 맞춰 작성해야 하는지 알려 줍니다. 저장된 동영상 연결의 ID를 받아 다음 값을 반환합니다.

- `minSeconds`와 `maxSeconds`: 가장 짧은 클립과 가장 긴 클립의 길이이며, 초 단위 정수입니다. `animateGalleryImage`로 1초와 60초를 각각 요청했을 때 실제로 적용되는 길이입니다. 그 사이의 길이도 모델이 지원하는 가장 가까운 길이로 바뀔 수 있습니다. 서비스가 이미지로 한 가지 길이의 클립만 만들면 두 값은 같습니다.
- `promptMaxLength`: 프롬프트에서 서비스에 전달되는 최대 글자 수입니다. 이보다 긴 프롬프트는 Engine이 줄이고, `animateGalleryImage`는 20,000자를 넘는 프롬프트를 거부합니다.
- `startsFromPicture`: 클립이 그 이미지로 시작하지 않으면 `false`입니다. 모델이 이미지를 받지 않거나 참조로만 쓸 수도 있고, ComfyUI나 SwarmUI 워크플로에 이미지를 넣을 자리가 없을 수도 있습니다. 이때는 프롬프트에 장면 전체를 묘사하세요.
- `instructions`: 사용자가 그 연결에 적어 둔 **Video prompting instructions**(동영상 프롬프트 지시문)이며, 없으면 `""`입니다. 프롬프트를 작성하는 모델을 위한 지시문이므로, 그 모델에 전달하고 프롬프트에 그대로 옮겨 쓰지 마세요.

`network` 권한만 필요합니다. 이미지는 열지 않으며, 모델이 무엇을 받는지 OpenRouter나 Atlas Cloud에 확인하는 경우가 있습니다. 없는 연결이나 동영상용이 아닌 연결을 지정하면 `animateGalleryImage`와 마찬가지로 오류가 발생합니다. 키, 주소, 모델은 Engine 안에 남습니다.

NanoGPT처럼 클립을 얼마나 길게 만들 수 있는지 Engine에 알려 주지 않는 서비스도 있습니다. 이때 `maxSeconds`는 Engine이 요청하는 최대 길이인 60이 되며, 실제 클립은 더 짧을 수 있습니다.

사용자가 언제든지 연결을 바꿀 수 있으므로 프롬프트를 작성하기 전에 매번 호출하세요. 오래된 Engine에는 이 메서드가 없으므로 `typeof api.runtime.integrations?.videos.describe === "function"`을 확인하고, 없으면 길이를 직접 정하세요. 패키지가 1.881을 선언할 필요는 없습니다.

<a id="package-audio"></a>

### 패키지 오디오

Capability API **1.381**부터 `__MARINARA_HOST__.services.audio`는 Engine이 관리하는 재생과
에셋 선택을 제공합니다. 패키지 매니페스트에 이 마이너 버전을 선언하고 패키지와 함께 Engine도 업데이트하세요.
음성은 계속 `services.tts`를 사용하며 음악과 효과음은 `services.audio`를 사용합니다.
`services.tts.ttsService.speakSequence(requests, id?, options?)`는 1.381부터 `options.audioConnectionId`를 받습니다.
선택한 음성 연결을 모든 청크에 적용하면서 각 요청의 목소리는
유지합니다. 일반 기본값을 쓰려면 정의하지 않은 채로 두고, 기존 TTS 설정을 명시적으로 사용하려면 `""`를 전달하세요.
알 수 없거나 삭제 또는 격리되었거나 음성용이 아닌 `audioConnectionId`는 무시하고 일반적인 음성 연결 결정 과정을 따릅니다.
저장된 음성 선택, 기본/대체 연결, 기존 설정 순으로 결정합니다.
저장된 음성 선택 자체를 사용할 수 없으면 다른 연결을 빌려 쓰지 않고 재생을 거부합니다.
특정 연결이 필요한 패키지는 재생 전에 저장된 ID를 검증하세요.

줄이 재생되기 전에 음성 클립을 만들려면 [Capability API 1.835](#capability-api-1835-prepare-voice-clips-ahead)를 참고하세요.

줄을 읽어 주기 전에 Speak와 같은 방식으로 텍스트를 정리하려면 [Capability API 1.858](#capability-api-1858-clean-speech-text-the-way-speak-does)을 참고하세요.

- `createPlayer()`는 `unlock()`, `playMusic(tag, assets?)`,
  `stopMusic(immediate?)`, `playSfx(tag, assets?, loopCount?)`, `setVolumes({ music, sfx })`,
  `setMuted(boolean)`, `dispose()`가 있는 독립 플레이어를 반환합니다. 음량 범위는 0부터 1입니다. `assets`는 태그를 키로 쓰는 레코드이며
  각 항목은 `{ path: string, url?: string }`를 가집니다. 경로는 기존 Game 에셋 서버를 사용하며
  `url`로는 패키지 자체 에셋을 지정할 수 있습니다. 재생에는 Engine의 크로스페이드, 자동 재생 재시도,
  효과음 풀을 재사용합니다. 오디오를 시작할 때 사용자 동작 안에서 직접 `unlock()`을 호출하세요. 브라우저의 자동 재생 규칙은 계속 적용됩니다.
- 마운트된 패키지 화면마다 플레이어 하나를 유지하고 언마운트할 때 `dispose()`를 호출하세요. 해제하면
  해당 플레이어의 오디오를 영구적으로 멈추고 컨텍스트와 사용자 동작 리스너를 해제하며 이후 호출은 아무 효과가 없습니다.
  Game이나 다른 패키지의 플레이어는 멈추지 않습니다. 화면을 다시 마운트할 때 새 플레이어를 만드세요.
- `getAssetManifest()`는 Engine API 클라이언트로 `/api/game-assets/manifest`를 가져오고
  `{ scannedAt, count, assets, byCategory }`를 반환합니다. 각 에셋에는 `tag`, `category`, `subcategory`, `name`,
  `path`, `ext`가 있습니다. 재생에 `manifest.assets`를 전달하세요. 생성 에셋을 추가한 뒤 필요하면 다시 가져오세요.
- `selectDefaultMusic(cue, manifest, { currentTag?, genre? }?)`은 기존 음악 태그나 `null`을 반환합니다.
  큐는 `home`, `combat`, `boss`, `happy`, `tense`, `sad`, `bond`입니다. Game 음악 평가를 재사용하며
  상태 기반 라이브러리만 사용합니다. 다른 Game의 지역/단계 트랙과 생성된 패키지 컨텍스트
  트랙은 제외합니다. 알맞은 음악을 안정적으로 유지하려면 현재 태그를 전달하세요. 음량이 바뀔 때가 아니라 큐가
  바뀔 때 다시 고르세요. 기본 제공 큐끼리는 같은 트랙을 공유할 수 있습니다. 이 도우미는 음악을 생성하거나
  분위기마다 다른 곡을 보장하지 않습니다.

Capability API **1.857**부터 `registerMusicSource(packageId, source)`를 쓰면 패키지가 클립 재생에 그치지 않고
음악 플레이어 자체가 될 수 있습니다. Engine은 이 소스를 음악 소스 선택기에 `package:<id>`로 표시하며,
`<id>`는 Music DJ 에이전트 설정에 있는 그 패키지의 Music DJ 프롬프트 템플릿 이름이기도 합니다.
그러면 Music DJ는 Spotify나 YouTube 도구 없이 실행되며 각 `local_music_control` 의도를 `source.play(intent)`에
넘깁니다. Game mode에서는 장면이 바뀔 때마다 Engine이 `source.setScene({ state, tier })`를 호출합니다.
소스는 `{ id, label, play(intent), stop() }`이며, 선택 사항으로 `setVolume(v)`, `setMuted(m)`,
`setActive(active, chatId?)`, `setScene(scene)`을 더할 수 있습니다. 오디오와 플레이어 상태는 패키지가 관리하며,
Engine은 공용 미니 플레이어를 표시하고 사용자가 고른 내용을 전달하기만 합니다. `registerMusicSource`는
등록 해제 함수를 반환합니다. 같은 패키지에서 같은 ID를 다시 등록하면 기존 소스를 교체하고, 다른 패키지가
그 ID를 등록하려 하면 거부합니다. 사용자가 플레이어를 끄거나 다른 소스를 고르면 Engine은 `setActive(false)`를
호출한 뒤 `stop()`을 호출합니다. 소스 메서드가 던진 예외는 전달하지 않고 로그에 기록합니다.
이전 Engine을 고려해 이 함수의 지원 여부를 확인해 사용하세요.

Engine이 반환한 생성 결과 `{ tag, path }`는
`player.playMusic(tag, { [tag]: { path } })`으로 재생하세요. 생성과 제공자 선택은 서버 측에서 처리합니다. 패키지는
제공자 요청을 복제하거나 저장된 인증 정보에 접근해서는 안 됩니다. 사용자가 켠 음악과 효과음 생성에는 Engine의 생성 엔드포인트를
사용하고, 생성 컨텍스트 키는 패키지 월드와 큐마다
분리하세요. 생성에 실패했거나 사용할 수 없는 트랙은 `selectDefaultMusic`으로 대체할 수 있습니다.

### Capability API 1.341: 호스트 런타임 서비스와 공유 서버 라이브러리

패키지 서버가 Engine 서비스의 사본을 번들에 넣으면, 그 서비스의 두 번째 인스턴스가 실행되며 자체 상태를 갖습니다. Intiface 연결, 연결 요청 수용, 채팅 메타데이터 큐, 서비스 레지스트리가 각각 별개가 됩니다. Capability API 1.341은 대신 Engine에서 실행 중인 인스턴스에 접근하는 `api.runtime` 멤버를 추가하고, 패키지 서버가 일부 라이브러리를 번들에 넣지 않고 Engine에서 가져다 쓸 수 있게 합니다. 새 멤버는 모두 `CapabilityRuntimeHost`에서 선택적이므로 사용하기 전에 존재하는지 확인하세요.

- `runtime.services.get(key)`는 패키지가 `api.registerService`로 등록한 서비스를 반환하고, 서비스가 없거나 공유방에서 생성하는 동안에는 `null`을 반환합니다. Engine 자체 레지스트리를 읽으므로 모든 패키지에서 같은 서비스를 봅니다. `agent-runtime:`과 `mari-actions:` 키는 항상 `null`을 반환합니다. 이 키는 Engine만 읽습니다. `hostOnly`로 등록한 서비스(Capability API 1.388)에 대해서도 소유자를 포함한 모든 패키지에 `null`을 반환합니다.
- `runtime.commands.parse(content)`, `strip(content)`, `instructions()`는 Engine의 문법과 모든 패키지가 등록한 태그로 Conversation 명령을 읽습니다.
- `runtime.logger.isLevelEnabled(level)`은 Engine 로거가 현재 그 수준의 로그를 기록하는지 알려 줍니다.
- `runtime.persistence.patchChatMetadata(chatId, patch, { touchUpdatedAt })`는 Engine의 큐를 거치는 메타데이터 패치입니다. 채팅마다 큐가 하나씩 있으며 Engine 자체 쓰기 작업과 공유하고, 공유방 가드와 쓰기 순번을 사용합니다. 패치에 포함된 키는 해당 키를 바꾸고 다른 키는 모두 유지합니다. `patch`는 현재 메타데이터를 인자로 받는 함수일 수도 있습니다. 같은 채팅의 `withChatLock` 안에서는 그 잠금 안에서 실행됩니다. 그 안에서 만든 패치는 한 번에 하나씩 실행되며 각 패치는 이전 패치의 결과를 읽습니다. 모든 패치가 끝나면 잠금이 해제됩니다. 실행 중인 패치 함수가 기다리는 패치(예: `await wardrobe.setActive(...)`)는 그 함수 자체의 쓰기보다 먼저 기록되므로 변경한 키만 반환하세요. 그 안에서 `await` 없이 시작한 패치는 해당 쓰기와의 순서가 보장되지 않으므로 반드시 기다리세요. `updateChatMetadata`처럼, 더는 존재하지 않는 Global gallery 이미지에 대한 새 참조를 거부합니다.
- `runtime.persistence.appendMessages(chatId, messages)`는 각 메시지를 첫 스와이프와 함께 한 번에 추가하고 반환합니다. `createChatNote`와 `createChatInfluence`는 Conversation에서 연결된 Roleplay에 노트나 일회성 영향을 추가합니다. 이 네 영속화 멤버에는 `chat-write`가 필요합니다.
- `runtime.persistence.updateCharacterStatus(chatId, characterId, { status, activity, duration })`는 Conversation
  답변 뒤에 Engine이 처리하는 방식으로 `[schedule_update]`를 적용합니다. 캐릭터 카드에 임시 상태를 설정해
  만료될 때까지 모든 채팅에서 그 캐릭터에 표시합니다. `status`는 `online`, `idle`, `dnd`, `offline` 중
  하나이고, `activity`는 최대 500자이며, 둘 중 하나 이상이 필요합니다. `duration`은 명령에서 쓰는 형식
  (`2h`, `30m`)으로 지정합니다. 생략하거나 읽을 수 없으면 상태가 60분 동안 유지되며, 최대 일주일을 넘지 않습니다.
  `{ status, activity, expiresAt }`를 반환하고, 아무것도 바뀌지 않으면 `null`을 반환합니다. 사용자가 직접
  설정한 상태는 유지되며, 공유 방은 자체 루틴을 유지합니다. 유효하지 않은 업데이트, Conversation이 아닌 채팅,
  채팅에 없는 캐릭터의 업데이트를 거부하며 `chat-write`가 필요합니다. 이 멤버는 1.341을 지원한다고 보고하는
  초기 Engine이 나온 뒤 Capability API 1.341에 추가되었으므로,
  `typeof api.runtime.persistence.updateCharacterStatus === "function"`인지 확인하고 없으면 상태 변경을 건너뛰세요.
- `runtime.integrations.admission`은 Engine의 연결 요청 수용을 사용하므로, 패키지의 백그라운드 작업은 같은 연결에서 사용자가 직접 보낸 요청이 끝나기를 기다립니다. `withProvider(provider, connectionId, mode)`는 같은 패키지의 통합 기능이 만든 제공자를 감쌉니다. `run(connectionId, mode, operation)`은 한 번의 시도를 실행하고, `tryBackground(connectionId)`는 연결이 유휴 상태일 때 백그라운드 슬롯을 차지하며, `isFailure(error)`는 Engine의 사용 중 오류와 거부 오류를 식별합니다. 슬롯을 예약하기만 하므로 권한은 필요 없습니다.
- `runtime.integrations.haptics`(`status`, `connect`, `executeCommand`)는 Engine의 단일 Intiface Central 연결을 사용합니다. `network`가 필요합니다.
- `runtime.integrations.spotify`(`commandsAvailable`, `playSong`)는 Music DJ 에이전트의 Spotify 계정을 사용합니다. `playSong`은 `ConversationSpotifyCommandError`로 거부합니다. 코드 `spotify_unavailable`과 `missing_playback_scope`는 Spotify가 설정되지 않았다는 뜻이므로, 알림 없이 명령을 버리세요. `network`가 필요합니다.
- `runtime.integrations.speech.transcribeLocal(wav)`는 **Connections**(연결)에서 다운로드한 Local Whisper 모델로 PCM WAV 녹음을 텍스트로 변환하고, 모델을 다운로드하지 않았으면 Engine의 메시지로 거부합니다. `network`가 필요합니다.
- `runtime.integrations.images.addToChatGallery(input)`은 `images.save`로 저장한 이미지를 채팅의 갤러리 목록에 추가합니다. `images.persistToEntityGalleries(input)`은 Engine이 생성한 이미지처럼 이미지에 등장하는 캐릭터와 페르소나의 갤러리 목록에 추가합니다. 둘 다 `storage`가 필요합니다.

**번들 사본은 사용하지 않습니다.** 이 멤버 중 하나가 없으면 패키지는 그 기능에 더 새로운 Marinara Engine이 필요하다고 알립니다. 제공자 레지스트리, 로컬 사이드카, 연결 요청 수용, 햅틱, Spotify, 로거, 레지스트리, 저장 큐처럼 상태를 가진 Engine 서비스의 번들 사본으로 대체하지 않습니다. 두 번째 사본은 Engine이 한곳에서 관리하는 상태를 나누기 때문입니다. 순수 헬퍼와 타입은 여전히 번들에 포함할 수 있습니다.

**공유 서버 라이브러리.** 패키지 서버는 `zod`, `adm-zip`, `dotenv`, `nanoid`, `jsonrepair`를 번들에서 빼고 이름으로 가져올 수 있습니다. 기존에 가능한 `@huggingface/transformers`, `onnxruntime-node`, `onnxruntime-web`, `sharp`, `pino`, `pino-pretty`, `undici`와 같습니다. Engine은 Node의 패키지 해석기로 Engine 서버가 선언한 의존성을 찾아, 호스트가 관리하는 각 패키지의 런타임 사본에 관리형 링크를 만듭니다. 직접 의존성, 호이스팅된 의존성, 부분적으로 호이스팅된 의존성에 모두 적용되며, `DATA_DIR`이 Engine 체크아웃 밖에 있어도 작동합니다. Zod는 호환성을 위한 예외입니다. 패키지의 `zod` 가져오기는 기본 내보내기, 이름 있는 내보내기, CommonJS 및 하위 경로 내보내기를 모두 포함하는 전체 `zod-v3` 의존성으로 연결됩니다. 다른 라이브러리는 Engine과 정확히 같은 모듈 인스턴스를 사용합니다. Engine 자체의 `zod` 가져오기는 계속 네이티브 Zod 4로 연결됩니다. 위 이름들은 `packages/server`의 직접 프로덕션 의존성으로 유지됩니다. 관리형 스냅샷은 선언된 의존성을 연결하며, `ws`처럼 선언하지 않은 전이 의존성은 공유 라이브러리 계약에 포함되지 않습니다. 없는 선택적 라이브러리는 건너뛰고, 설치된 개발 도구는 계속 사용할 수 있습니다. Zod 3 별칭이 없거나 호환되지 않으면 패키지가 알림 없이 네이티브 Zod 4를 읽는 대신 명시적으로 활성화에 실패합니다. 호스트 의존성 설정에 실패해도 요청한 패키지 버전과 롤백 메타데이터는 보존됩니다. Engine 의존성을 복구한 뒤 패키지를 다시 설치하지 않고 활성화를 재시도할 수 있습니다. Windows는 이 링크에 정션을 사용합니다. 소스 및 런처 설치, Android와 Termux, 두 Docker 이미지도 같은 의존성 해석 계약을 사용합니다. 실제 서버 의존성 디렉터리를 사용할 수 있으면 구형 공유 데이터 링크를 새로 고칩니다. 기존의 실제 디렉터리는 그대로 두고, 새 런타임 사본은 그 구형 데이터 링크와 별개로 의존성을 찾습니다. 패키지가 자체 선언한 번들 의존성 트리는 그대로 유지됩니다.

시작할 때 알려진 Zod 마이그레이션 오류로 비활성화된 구형 API-1 패키지는 일반 호환성 검사와 파일 무결성 검사를 거쳐 활성화를 다시 시도합니다. 따라서 Engine을 복구하면 지도나 다른 패키지 데이터를 삭제하지 않고도 이미 실패한 설치를 복구할 수 있습니다. 다른 오류 메시지로 비활성화된 패키지는 그대로 유지됩니다. 과거 레지스트리 항목에는 오류 메시지만 기록되어 있으므로, 복구 대상을 식별할 때는 구형 `innerType` 오류와 중첩된 `curve` 오류의 정확한 메시지를 사용합니다.

**선언.** 이 기능 중 하나라도 사용하는 패키지는 `schemaVersion: 2`, `capabilityApi: { major: 1, minor: 341 }`, `builtAgainst`를 선언하고 `engine` 범위를 유지합니다. `schemaVersion: 1` 매니페스트는 Capability API를 기준으로 검사하지 않으므로 버전 2로 옮깁니다. Engine은 Engine 버전이 아니라 Capability API를 확인합니다. 이 멤버가 없는 Engine은 설치나 업데이트를 거부하고("Package requires capability API 1.341; this Engine supports ..."), 그 패키지를 업데이트 목록에서 빼며 설치된 버전을 계속 실행합니다.
