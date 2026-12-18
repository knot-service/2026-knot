# arche

arche는 knot의 설계 도구예요. 시안을 피그마에 따로 그리지 않고, 실제 knot 컴포넌트로 상태별 화면을 띄워 코드가 곧 시안이 되게 해요.
이름은 그리스어로 "만물의 근원"이에요. 모든 화면은 하나의 코드에서 나온다는 뜻을 담았어요.

## 실행

```bash
cd frontend
pnpm arche          # http://localhost:3600
```

Node 22.18 이상이 필요해요. arche 서버가 TypeScript를 그대로 실행하기 때문이에요. 그보다 낮은 Node로 열면 채팅 없이 시안만 보여요.

포트를 바꾸려면 `ARCHE_PORT=3700 pnpm arche`로 실행해요. 주소 끝에 `?viewport=mobile`이나 `?viewport=tablet`을 붙이면 그 폭으로 열려요.

| 키        | 하는 일                       |
| --------- | ----------------------------- |
| `V`       | 고르기 켜고 끄기              |
| `Esc`     | 고르기 끄기, 고른 요소 지우기 |
| `0`       | 모든 상태가 보이게 맞추기     |
| `1` ~ `9` | 그 순서의 상태로 이동         |

캔버스는 휠로 옮기고, `Ctrl`이나 `Cmd`를 누른 채 휠을 굴리면 확대해요.

## 채팅으로 시안 만들기

왼쪽 패널의 「채팅」에서 내 에이전트에게 말로 기획을 구체화하면, 에이전트가 시안 코드를 고치고 캔버스가 바로 다시 그려져요. arche는 AI를 직접 부르지 않아요. 팀원 각자가 쓰는 에이전트를 [ACP](https://agentclientprotocol.com)로 띄우고, 그 대화를 화면에 보여 줄 뿐이에요.

- 처음 메시지를 보낼 때 에이전트를 띄워요. 기본은 Claude Code의 ACP 어댑터(`npx -y @agentclientprotocol/claude-agent-acp`)예요. 먼저 터미널에서 Claude Code에 로그인해 두세요.
- 다른 에이전트를 쓰려면 ACP를 말하는 명령을 `ARCHE_AGENT`에 적어요. 예: `ARCHE_AGENT="내 에이전트 명령" pnpm arche`
- 에이전트는 저장소 뿌리에서 일해요. 첫 메시지에는 시안을 어디에 어떻게 쓰는지, 서비스 코드는 묻고 바꾼다는 안내가 함께 가요.
- 캔버스에서 요소를 고른 뒤 검사 카드의 「채팅에 붙이기」를 누르면, 그 요소의 파일과 줄을 메시지에 붙여 보내요.
- 에이전트가 파일을 바꾸거나 명령을 실행하려고 허락을 구하면 채팅에 선택지가 떠요.
- 대화는 개발 서버에만 있고 저장하지 않아요. 서버를 끄면 사라지고, 바뀐 코드는 저장소에 남아요.

시안 코드가 바뀌면 프레임만 새로 그리고, shell 코드가 바뀌면 화면을 다시 불러요. 어느 쪽이든 대화는 남아요. 빌드가 깨지면 캔버스는 마지막 화면을 둔 채 오류를 위에 보여 줘요.

에이전트는 파일을 바꾸고 명령을 실행할 수 있어요. 그래서 arche 서버는 `localhost`에서만 열리고, 같은 주소의 arche 화면에서 보낸 요청만 받아요. 다른 사이트가 브라우저를 거쳐 에이전트를 움직이지 못하게 하려는 거예요.

## 구조

```
arche/
  protocol/   shell과 frame, shell과 서버가 주고받는 약속이에요
  draft/      시안 파일이 쓰는 defineDraft와 상태 재현 도구
  frame/      iframe 안에서 실제 knot 컴포넌트를 그려요. knot의 webpack 규칙과 경로를 그대로 써요
  shell/      캔버스, 패널, 검사 카드. knot 코드를 전혀 가져오지 않아요
  server/     개발 서버 안에서 에이전트를 ACP로 띄우고 대화를 shell로 흘려보내요
  build/      shell과 frame을 함께 띄우는 webpack 설정
  __tests__/  경계, protocol, 배치, 서버, 채팅 테스트
```

shell은 knot을 모르고 frame과 `postMessage`로만 이야기해요. 그래서 knot 스타일이 shell로 새지 않고, 나중에 arche를 knot 밖으로 옮겨도 shell은 그대로 쓸 수 있어요. 서버는 Node에서만 돌고 shell은 서버를 `fetch`와 Server-Sent Events로만 만나요. 이 경계는 `__tests__/boundary.test.ts`가 지켜요.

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
