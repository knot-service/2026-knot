import { AUTH_LOGOUT_API_PATH } from "@api/fetch/api/v1/auth/logout";
import { clickButton, defineDraft } from "@arche/draft";
import { DialogProvider } from "@provider/context/dialogContext";
import { ToastProvider } from "@provider/context/toastContext";
import { getRouterPath, PATH_ROUTE } from "@routes/PATH_ROUTE";
import { useRecordingStore } from "@store/recordingStore";
import { delay, http, HttpResponse } from "msw";
import { MemoryRouter, Route, Routes } from "react-router";

import MemberProfileAvatar from ".";

const HOME_PATH = getRouterPath({
  routeKey: "WORKSPACE_HOME",
  params: { workspaceId: "1" },
});

/** 기본 mock은 다른 탭에서 녹음 중이라, 확인 없이 로그아웃되는 상태는 녹음이 없다고 답해요 */
const respondNoRecording = http.get(
  "*/api/v1/workspaces/:workspaceId/recordings/current",
  () => new HttpResponse(null, { status: 204 }),
);

const openMenu = () => clickButton("내 프로필");

const pressLogout = async () => {
  await openMenu();
  await clickButton("로그아웃");
};

/**
 * 프로필 메뉴와 로그아웃 시안이에요. 스토리(index.stories.tsx)와 같은 상태를
 * 실제 컴포넌트로 나란히 그려, 요구사항 AUTH-R17부터 AUTH-R22까지를 한 화면에서 봐요.
 */
export default defineDraft({
  id: "logout",
  title: "프로필 메뉴와 로그아웃",
  sourcePath:
    "src/modules/features/member/MemberProfileAvatar/logout.draft.tsx",
  requirements: [
    {
      id: "AUTH-R17",
      summary: "프로필 사진을 누르면 메뉴가 열리고 「로그아웃」 하나만 보여요",
    },
    {
      id: "AUTH-R18",
      summary: "「로그아웃」을 누르면 확인 없이 로그인 화면으로 가요",
    },
    {
      id: "AUTH-R19",
      summary:
        "처리 중에는 다시 누를 수 없고, 실패하면 토스트와 함께 그대로예요",
    },
    {
      id: "AUTH-R20",
      summary: "다른 계정으로 들어오면 앞 계정의 초안과 대화가 보이지 않아요",
    },
    {
      id: "AUTH-R21",
      summary: "로그아웃 뒤의 인증 오류는 로그인 만료로 남기지 않아요",
    },
    {
      id: "AUTH-R22",
      summary: "이 탭에서 녹음 중이면 끝낼지 먼저 물어요",
    },
  ],
  frame: { width: 1280, height: 560 },
  wrap: (children) => (
    <DialogProvider>
      <MemoryRouter initialEntries={[HOME_PATH]}>
        <ToastProvider>
          <Routes>
            <Route
              path={PATH_ROUTE.WORKSPACE_HOME}
              element={
                // GNB 오른쪽 끝 자리예요. 메뉴가 프로필 사진에 오른쪽 끝을 맞춰 열려요
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    alignItems: "center",
                    height: "3.5rem",
                    padding: "0 1.25rem",
                  }}
                >
                  {children}
                </div>
              }
            />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </DialogProvider>
  ),
  render: () => <MemberProfileAvatar />,
  states: [
    {
      id: "Default",
      name: "기본",
      description: "GNB 오른쪽 끝의 프로필 사진이에요.",
    },
    {
      id: "MenuOpen",
      name: "메뉴 열림",
      description:
        "프로필 사진을 누른 모습이에요. 메뉴에는 「로그아웃」 하나만 있어요.",
      act: openMenu,
    },
    {
      id: "LoggingOut",
      name: "처리 중",
      description: "서버 응답을 기다려요. 다시 누르거나 메뉴를 닫을 수 없어요.",
      handlers: [
        respondNoRecording,
        http.post(`*${AUTH_LOGOUT_API_PATH}`, async () => {
          await delay("infinite");

          return new HttpResponse(null);
        }),
      ],
      act: pressLogout,
    },
    {
      id: "LogoutFailed",
      name: "실패",
      description:
        "오류 토스트가 뜨고 메뉴는 열린 채 바로 다시 누를 수 있어요.",
      handlers: [
        respondNoRecording,
        http.post(
          `*${AUTH_LOGOUT_API_PATH}`,
          () => new HttpResponse(null, { status: 500 }),
        ),
      ],
      act: pressLogout,
    },
    {
      id: "RecordingConfirm",
      name: "녹음 중 확인",
      description: "이 탭에서 녹음 중이면 끝내고 로그아웃할지 먼저 물어요.",
      setup: () => {
        useRecordingStore.setState({
          status: "recording",
          accumulatedMs: 768_000,
          resumedAt: Date.now(),
        });
      },
      act: pressLogout,
    },
    {
      id: "RecordingElsewhere",
      name: "다른 곳에서 녹음 중",
      description: "다른 탭이나 기기에서 녹음 중이면 알려요.",
      act: pressLogout,
    },
  ],
  journey: {
    scenarioId: "AUTH-QA-019",
    title: "프로필 메뉴에서 로그아웃",
    steps: [
      { stateId: "Default", caption: "프로필" },
      { stateId: "MenuOpen", caption: "메뉴" },
      { stateId: "LoggingOut", caption: "처리 중" },
      { stateId: "LogoutFailed", caption: "실패" },
      { stateId: "RecordingConfirm", caption: "녹음 확인" },
      { stateId: "RecordingElsewhere", caption: "다른 곳 녹음" },
    ],
  },
});
