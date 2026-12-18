# arche

arche는 knot의 설계 도구예요. 시안을 피그마에 따로 그리지 않고, 실제 knot 컴포넌트로 상태별 화면을 띄워 코드가 곧 시안이 되게 해요.
이름은 그리스어로 "만물의 근원"이에요. 모든 화면은 하나의 코드에서 나온다는 뜻을 담았어요.

## 실행

```bash
cd frontend
pnpm arche          # http://localhost:3600
```

포트를 바꾸려면 `ARCHE_PORT=3700 pnpm arche`로 실행해요. 주소 끝에 `?viewport=mobile`이나 `?viewport=tablet`을 붙이면 그 폭으로 열려요.

| 키        | 하는 일                       |
| --------- | ----------------------------- |
| `V`       | 고르기 켜고 끄기              |
| `Esc`     | 고르기 끄기, 고른 요소 지우기 |
| `0`       | 모든 상태가 보이게 맞추기     |
| `1` ~ `9` | 그 순서의 상태로 이동         |

캔버스는 휠로 옮기고, `Ctrl`이나 `Cmd`를 누른 채 휠을 굴리면 확대해요.

## 구조

```
arche/
  protocol/   shell과 frame이 주고받는 메시지 타입. 양쪽이 아는 유일한 약속이에요
  draft/      시안 파일이 쓰는 defineDraft와 상태 재현 도구
  frame/      iframe 안에서 실제 knot 컴포넌트를 그려요. knot의 webpack 규칙과 경로를 그대로 써요
  shell/      캔버스, 패널, 검사 카드. knot 코드를 전혀 가져오지 않아요
  build/      shell과 frame을 함께 띄우는 webpack 설정
  __tests__/  경계, protocol, 배치 테스트
```

shell은 knot을 모르고 frame과 `postMessage`로만 이야기해요. 그래서 knot 스타일이 shell로 새지 않고, 나중에 arche를 knot 밖으로 옮겨도 shell은 그대로 쓸 수 있어요. 이 경계는 `__tests__/boundary.test.ts`가 지켜요.

각 상태는 자기 iframe에서 따로 그려져요. 상태마다 msw 워커, QueryClient, 스토어가 따로라서 한 상태가 다른 상태에 영향을 주지 않아요.

## 시안 쓰기

시안은 컴포넌트 옆에 `*.draft.tsx`로 둬요. arche가 `src` 아래의 이 파일을 모두 찾아요.

```tsx
export default defineDraft({
  id: "logout",
  title: "프로필 메뉴와 로그아웃",
  sourcePath:
    "src/modules/features/member/MemberProfileAvatar/logout.draft.tsx",
  requirements: [{ id: "AUTH-R17", summary: "..." }],
  frame: { width: 1280, height: 560 },
  wrap: (children) => <Providers>{children}</Providers>,
  render: () => <MemberProfileAvatar />,
  states: [
    { id: "Default", name: "기본", description: "..." },
    {
      id: "MenuOpen",
      name: "메뉴 열림",
      description: "...",
      act: () => clickButton("내 프로필"),
    },
    {
      id: "LogoutFailed",
      name: "실패",
      description: "...",
      handlers: [
        http.post(LOGOUT_PATH, () => new HttpResponse(null, { status: 500 })),
      ],
      act: pressLogout,
    },
  ],
  journey: {
    scenarioId: "...",
    title: "...",
    steps: [{ stateId: "Default", caption: "프로필" }],
  },
});
```

- `handlers`: 그 상태에서만 쓰는 msw 응답이에요. 기본 응답보다 먼저 맞춰 봐요.
- `setup`: 그리기 전에 스토어 값 등을 맞춰요.
- `act`: 그린 뒤에 버튼을 눌러 상태를 만들어요. 사용자가 실제로 하는 행동으로만 상태를 만들어요.
- `journey`: 상태를 이어 한 사람이 겪는 흐름으로 보여요. 캔버스 아래 줄에 나와요.

## 고르기와 검사

고르기를 켜고 프레임 위 요소를 누르면, 그 요소를 그린 코드의 파일과 줄, styled 정의, 실제로 그려진 색과 테마 이름이 나와요. 위치는 개발 모드의 `@locator/babel-jsx`가 붙인 정보를 읽어요.

## 배포

arche는 서비스 번들에 들어가지 않아요. `frontend/arche/**`만 바뀐 커밋은 dev와 prod 배포 워크플로가 돌지 않게 제외했어요.
