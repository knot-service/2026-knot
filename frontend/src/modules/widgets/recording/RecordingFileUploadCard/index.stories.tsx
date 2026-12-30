import { ToastProvider } from "@provider/context/toastContext";
import { getRouterPath, PATH_ROUTE } from "@routes/PATH_ROUTE";
import { useRecordingFileUploadStore } from "@store/recordingFileUploadStore";
import type { Meta, StoryObj } from "@storybook/react-webpack5";
import { MemoryRouter, Route, Routes } from "react-router";

import type { RecordingFileRejectReason } from "@/shared/types/recordingFileUpload";

import RecordingFileUploadCard from ".";

const HOME_PATH = getRouterPath({
  routeKey: "WORKSPACE_HOME",
  params: { workspaceId: "1" },
});
const FILE = new File([], "11월 셋째 주 제품팀 주간 회의 녹음.mp3");

/** 파일을 고른 직후처럼 저장소를 채우고 이번 시도의 컨트롤러를 돌려줘요 */
const beginUpload = () => {
  const { discard, begin } = useRecordingFileUploadStore.getState();
  discard();

  return begin({ workspaceId: 1, file: FILE }) as AbortController;
};

const rejectWith = (reason: RecordingFileRejectReason) => () => {
  useRecordingFileUploadStore.getState().reject(beginUpload(), reason);
};

/**
 * 올리는 녹음 파일의 진행, 실패, 거절을 어느 화면에서나 보여 주는 떠 있는 카드예요. 「파일 올리기」로 파일을 고르면 나타나요.
 *
 * **동작 규칙**
 * - 화면이나 워크스페이스를 옮겨도 카드와 업로드가 그대로 이어져요.
 * - 「취소」를 누르면 전송을 바로 멈추고 카드가 사라져요.
 * - 실패하면 파일을 다시 고르지 않고 「다시 시도」할 수 있어요. 다 올린 뒤 확인만 실패했으면 확인부터 다시 해요.
 * - 올릴 수 없는 파일은 이유를 알리고 「확인」으로 닫아요.
 * - 올리는 동안 새로고침하거나 탭을 닫으려 하면 브라우저 확인 창이 떠요.
 * - 끝나면 카드가 사라지고 문서 정리 중 화면으로 가요. 그사이 다른 화면으로 옮겼으면 보던 화면에 토스트로만 알려요.
 * - 데스크톱에서는 오른쪽 아래, 독과 겹치는 폭에서는 독 위, 모바일에서는 상단바 아래에 떠요.
 */
const meta = {
  title: "Recording/RecordingFileUploadCard",
  component: RecordingFileUploadCard,
  parameters: {
    layout: "fullscreen",
    // 화면에 고정되고 전역 저장소를 써서, 문서 페이지에서는 스토리마다 따로 그려요
    docs: { story: { inline: false, iframeHeight: 320 } },
  },
  decorators: [
    (Story) => (
      <MemoryRouter initialEntries={[HOME_PATH]}>
        <ToastProvider>
          <Routes>
            <Route path={PATH_ROUTE.WORKSPACE_HOME} element={<Story />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof RecordingFileUploadCard>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 파일을 올리는 중이에요. 파일 이름이 길면 말줄임하고 올린 비율을 보여 줘요. */
export const Uploading: Story = {
  beforeEach: () => {
    useRecordingFileUploadStore
      .getState()
      .update(beginUpload(), { percent: 42 });
  },
};

/** 다 올린 파일을 서버가 확인하는 중이에요. 큰 파일은 수십 초 걸릴 수 있어요. */
export const Confirming: Story = {
  beforeEach: () => {
    useRecordingFileUploadStore.getState().confirm(beginUpload());
  },
};

/** 올리다 실패해 다시 시도를 기다려요. 예: 연결 끊김 */
export const Failed: Story = {
  beforeEach: () => {
    useRecordingFileUploadStore
      .getState()
      .fail(beginUpload(), { failReason: "network", retryFrom: "sameStep" });
  },
};

/** 받지 않는 형식의 파일을 골랐어요. 예: PDF, 영상 파일 */
export const UnsupportedFormat: Story = {
  beforeEach: rejectWith("unsupportedFormat"),
};

/** 500MB를 넘는 파일을 골랐어요. */
export const TooLarge: Story = { beforeEach: rejectWith("tooLarge") };

/** 2시간을 넘는 파일을 골랐어요. */
export const TooLong: Story = { beforeEach: rejectWith("tooLong") };

/** 비었거나 깨진 파일이에요. 예: 이름만 mp3로 바꾼 파일 */
export const Unreadable: Story = { beforeEach: rejectWith("unreadable") };
