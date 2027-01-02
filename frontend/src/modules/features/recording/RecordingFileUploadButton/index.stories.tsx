import { getRouterPath, PATH_ROUTE } from "@routes/PATH_ROUTE";
import { useRecordingFileUploadStore } from "@store/recordingFileUploadStore";
import type { Meta, StoryObj } from "@storybook/react-webpack5";
import { MemoryRouter, Route, Routes } from "react-router";

import RecordingFileUploadButton from ".";

const HOME_PATH = getRouterPath({
  routeKey: "WORKSPACE_HOME",
  params: { workspaceId: "1" },
});

/**
 * 워크스페이스 홈 「녹음 기록」 카드 머리의 버튼이에요. 이미 녹음해 둔 파일 하나를 골라 지금 워크스페이스에 올려요.
 *
 * **동작 규칙**
 * - 누르면 기기의 파일 고르기 창이 열리고, 고르면 바로 올리기 시작해요. 진행과 실패는 `RecordingFileUploadCard`가 보여 줘요.
 * - 내가 녹음 중이거나 일시정지 중이면 누를 수 없어요.
 * - 한 번에 하나만 올려서, 올리는 동안에도 누를 수 없어요.
 * - 누를 수 없는 이유는 마우스를 올리면 브라우저 툴팁으로 보여 줘요.
 */
const meta = {
  title: "Recording/RecordingFileUploadButton",
  component: RecordingFileUploadButton,
  parameters: { layout: "centered" },
  args: { isRecording: false },
  beforeEach: () => {
    // 업로드는 전역 저장소에 있어 스토리끼리 이어지지 않게 비워요
    useRecordingFileUploadStore.getState().discard();
  },
  decorators: [
    (Story) => (
      <MemoryRouter initialEntries={[HOME_PATH]}>
        <Routes>
          <Route path={PATH_ROUTE.WORKSPACE_HOME} element={<Story />} />
        </Routes>
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof RecordingFileUploadButton>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 진행 중인 녹음도 올리는 파일도 없을 때예요. */
export const Default: Story = {};

/** 내가 녹음 중이거나 일시정지 중일 때예요. 다른 탭이나 기기의 내 녹음도 같아요. */
export const DisabledWhileRecording: Story = { args: { isRecording: true } };
