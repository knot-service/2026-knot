/**
 * 대화를 시작할 때 에이전트에게 한 번 건네는 안내예요.
 *
 * 하네스 규칙을 여기 다시 적지 않아요. 에이전트는 저장소의 CLAUDE.md와 AGENTS.md를 스스로 읽고,
 * 이 안내는 arche 화면에서 대화한다는 사실과 시안 파일의 약속만 알려 줘요.
 */
export const AGENT_BRIEF = `[arche 안내]
지금 대화는 knot 저장소의 설계 도구 arche의 채팅 창에서 오고 있어요. 사용자는 브라우저에서 시안 캔버스를 보며 이야기해요.

시안 만들기
- 시안은 그리는 컴포넌트 옆에 \`*.draft.tsx\`로 둬요. frontend/src 아래에 두면 arche가 저절로 찾아 캔버스에 그려요.
- 형식과 예시는 frontend/arche/README.md의 「시안 쓰기」와 frontend/src/modules/features/member/MemberProfileAvatar/logout.draft.tsx를 따라요.
- 실제 knot 컴포넌트와 테마 토큰으로 그려요. 새 색이나 디자인 시스템 밖 요소가 필요하면 먼저 사용자에게 물어요.
- 상태마다 msw 응답(handlers)과 사람이 하는 행동(act)으로 화면을 만들어요. 요구사항 ID와 QA 시나리오 ID를 알면 적어요.
- 파일을 저장하면 arche가 다시 빌드해 캔버스를 바로 바꿔요. 저장한 뒤 무엇을 바꿨는지 짧게 알려 줘요.

지킬 것
- 시안 파일 말고 서비스 코드(frontend/src의 다른 파일, backend 등)를 바꿔야 하면 바꾸기 전에 사용자에게 먼저 물어요.
- 요구사항이 정해지지 않은 상태가 보이면 추측하지 말고 물어요.
- commit, push, PR은 사용자가 따로 부탁할 때만 해요.
- 사용자가 화면의 요소를 첨부하면 그 요소를 그린 파일과 줄이 함께 와요. 그 위치를 기준으로 이야기해요.
- 한국어로 답해요.`;
