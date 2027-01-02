import { DOCUMENT_TITLE_API_PATH } from "@api/fetch/api/v1/workspaces/[workspaceId]/documents/[documentId]/title";
import { documentDetailsResponse } from "@api/mock/responses/document";
import { resetTitleMockState } from "@api/mock/state/title";
import type { Meta, StoryObj } from "@storybook/react-webpack5";
import { delay, http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router";

import RenameDocument from ".";

const WORKSPACE_ID = 1;
const TITLE_REQUEST = `*${DOCUMENT_TITLE_API_PATH(WORKSPACE_ID, documentDetailsResponse[0].id)}`;

// 응답을 바꾸는 스토리는 문서 페이지에서 따로 그려 각자의 응답을 받게 해요
const ISOLATED_DOCS = { story: { inline: false, iframeHeight: 420 } };

/**
 * 문서 보기의 제목 바로 옆에 있는 연필 버튼과 「문서 제목 고치기」 창이에요. 워크스페이스 멤버 누구나 고칠 수 있고, 문서 본문과 확인 기록은 바뀌지 않아요.
 *
 * **동작 규칙**
 * - 창을 열면 지금 제목이 채워져 있고 모두 선택돼 있어요. 바로 새 제목을 쓸 수 있어요.
 * - 제목은 1~100자예요. 앞뒤 공백은 빼고 줄바꿈과 이어진 공백은 한 칸으로 바꿔 저장해요.
 * - 저장하면 창이 닫히고 새 제목이 바로 보여요. 저장하는 동안에는 창을 닫거나 다시 저장할 수 없어요.
 * - 저장하지 못하면 기존 제목과 입력한 제목을 그대로 두고 알려요. 바로 다시 저장할 수 있어요.
 * - 취소하거나 제목을 바꾸지 않고 저장하면 아무것도 바뀌지 않아요.
 */
const meta = {
  title: "Document/RenameDocument",
  component: RenameDocument,
  args: {
    workspaceId: WORKSPACE_ID,
    documentId: documentDetailsResponse[0].id,
    title: documentDetailsResponse[0].title,
    isInitiallyOpen: true,
  },
  loaders: [
    () => {
      resetTitleMockState();
      return {};
    },
  ],
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div style={{ minHeight: 360, padding: 32 }}>
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof RenameDocument>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 연필 버튼을 눌러 연 기본 창이에요 */
export const Default: Story = { parameters: { docs: ISOLATED_DOCS } };

/** 100자가 넘는 제목이에요. 길이를 줄이기 전에는 저장할 수 없어요 */
export const TooLong: Story = {
  args: { title: "주간 회의 ".repeat(20) },
  parameters: { docs: ISOLATED_DOCS },
};

/** 새 제목을 쓰고 저장을 누르면 응답을 기다리는 모습을 볼 수 있어요 */
export const Saving: Story = {
  parameters: {
    docs: ISOLATED_DOCS,
    msw: {
      handlers: {
        rename: http.patch(TITLE_REQUEST, () => delay("infinite")),
      },
    },
  },
};

/** 새 제목을 쓰고 저장을 누르면 저장하지 못했다는 안내를 볼 수 있어요. 입력한 제목은 남아요 */
export const SaveFailed: Story = {
  parameters: {
    docs: ISOLATED_DOCS,
    msw: {
      handlers: {
        rename: http.patch(
          TITLE_REQUEST,
          () => new HttpResponse(null, { status: 503 }),
        ),
      },
    },
  },
};
