import { CURRENT_RECORDING_API_PATH } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/current";
import { TEAMMATE_RECORDINGS_API_PATH } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/teammatesInProgress";
import WorkspaceLayout from "@pages/_layout/WorkspaceLayout";
import { DialogProvider } from "@provider/context/dialogContext";
import { ToastProvider } from "@provider/context/toastContext";
import { getRouterPath, PATH_ROUTE } from "@routes/PATH_ROUTE";
import { useRecordingFileUploadStore } from "@store/recordingFileUploadStore";
import { clickButton, defineDraft } from "@vlmbuyd/arche/draft";
import RecordingFileUploadCard from "@widgets/recording/RecordingFileUploadCard";
import { http, HttpResponse } from "msw";
import { MemoryRouter, Route, Routes } from "react-router";

import WorkspaceHomePage from ".";

const WORKSPACE_ID = 1;
const HOME_PATH = getRouterPath({
  routeKey: "WORKSPACE_HOME",
  params: { workspaceId: String(WORKSPACE_ID) },
});

const respondNoRecording = [
  http.get(
    `*${CURRENT_RECORDING_API_PATH(WORKSPACE_ID)}`,
    () => new HttpResponse(null, { status: 204 }),
  ),
  http.get(`*${TEAMMATE_RECORDINGS_API_PATH(WORKSPACE_ID)}`, () =>
    HttpResponse.json({ items: [] }),
  ),
];

/** 파일을 고른 직후처럼 저장소를 채우고 이번 시도의 컨트롤러를 돌려줘요 */
const beginUpload = () =>
  useRecordingFileUploadStore.getState().begin({
    workspaceId: WORKSPACE_ID,
    file: new File([], "11월 셋째 주 제품팀 주간 회의 녹음.mp3"),
  }) as AbortController;

/** 새 소식 패널과 탐색 튜토리얼이 화면을 가리지 않게, 이미 본 사용자로 시작해요 */
const skipFirstVisitGuides = () => {
  localStorage.setItem("knot.releaseNote.lastSeenId", "arche");
  localStorage.setItem("knot.searchTutorial.1", '{"state":"done"}');
};

skipFirstVisitGuides();

/**
 * 녹음 파일 올리기 시안이에요. 홈 화면 위에 실제 버튼과 카드를 그려, 요구사항 STT-R56부터 STT-R59까지를 한 화면에서 봐요.
 */
export default defineDraft({
  id: "recording-file-upload",
  title: "녹음 파일 올리기",
  sourcePath: "src/pages/workspace/[workspaceId]/recordingFileUpload.draft.tsx",
  requirements: [
    {
      id: "STT-R56",
      summary:
        "「녹음 기록」 카드 머리의 「파일 올리기」로 파일 하나를 올리고, 내가 녹음 중이면 누를 수 없어요",
    },
    {
      id: "STT-R58",
      summary: "올릴 수 없는 파일은 이유를 알리고 다시 고를 수 있어요",
    },
    {
      id: "STT-R59",
      summary:
        "진행 정도를 보며 취소할 수 있고, 실패하면 어느 화면에서나 다시 시도해요",
    },
  ],
  frame: { width: 1440, height: 900 },
  wrap: (children) => (
    <DialogProvider>
      <MemoryRouter initialEntries={[HOME_PATH]}>
        <ToastProvider hasDock>
          <Routes>
            <Route element={<WorkspaceLayout />}>
              <Route path={PATH_ROUTE.WORKSPACE_HOME} element={children} />
            </Route>
          </Routes>
          <RecordingFileUploadCard />
        </ToastProvider>
      </MemoryRouter>
    </DialogProvider>
  ),
  render: () => <WorkspaceHomePage />,
  states: [
    {
      id: "Default",
      name: "기본",
      description: "「녹음 기록」 카드 머리 오른쪽에 버튼이 있어요.",
      handlers: respondNoRecording,
    },
    {
      id: "DisabledWhileRecording",
      name: "녹음 중",
      description: "내가 녹음 중이거나 일시정지 중이면 누를 수 없어요.",
    },
    {
      id: "Uploading",
      name: "올리는 중",
      description: "파일 이름과 올린 비율을 보여 주고 취소할 수 있어요.",
      handlers: respondNoRecording,
      setup: () => {
        useRecordingFileUploadStore
          .getState()
          .update(beginUpload(), { percent: 42 });
      },
    },
    {
      id: "Confirming",
      name: "확인 중",
      description: "다 올린 파일을 서버가 확인하고 있어요.",
      handlers: respondNoRecording,
      setup: () => {
        useRecordingFileUploadStore.getState().confirm(beginUpload());
      },
    },
    {
      id: "Failed",
      name: "실패",
      description: "파일을 다시 고르지 않고 다시 시도해요.",
      handlers: respondNoRecording,
      setup: () => {
        useRecordingFileUploadStore.getState().fail(beginUpload(), {
          failReason: "network",
          retryFrom: "sameStep",
        });
      },
    },
    {
      id: "Rejected",
      name: "올릴 수 없는 파일",
      description: "형식, 크기, 길이, 읽을 수 없음 중 이유를 알려요.",
      handlers: respondNoRecording,
      setup: () => {
        useRecordingFileUploadStore
          .getState()
          .reject(beginUpload(), "unsupportedFormat");
      },
    },
    {
      id: "LogoutConfirm",
      name: "로그아웃 확인",
      description: "올리는 중에 로그아웃하면 중단된다고 먼저 물어요.",
      handlers: respondNoRecording,
      setup: () => {
        useRecordingFileUploadStore
          .getState()
          .update(beginUpload(), { percent: 42 });
      },
      act: async () => {
        await clickButton("내 프로필");
        await clickButton("로그아웃");
      },
    },
  ],
  journey: {
    scenarioId: "STT-QA-FILE-UPLOAD",
    title: "녹음해 둔 파일을 올려 문서로 정리",
    steps: [
      { stateId: "Default", caption: "버튼" },
      { stateId: "Uploading", caption: "올리는 중" },
      { stateId: "Confirming", caption: "확인 중" },
      { stateId: "Failed", caption: "실패" },
      { stateId: "Rejected", caption: "올릴 수 없는 파일" },
      { stateId: "LogoutConfirm", caption: "로그아웃 확인" },
    ],
  },
});
