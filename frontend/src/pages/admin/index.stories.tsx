import type { Meta, StoryObj } from "@storybook/react-webpack5";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router";

import AdminPage from ".";

const LATEST_RECORDING = "2026-12-10T00:15:00Z";
const WORKSPACE = {
  workspaceId: 9,
  name: "Knot 제품팀",
  memberCount: 2,
  latestRecordingSavedAt: LATEST_RECORDING,
};

const meta = {
  title: "Pages/관리자 페이지",
  component: AdminPage,
  decorators: [
    (Story, { parameters }) => (
      <MemoryRouter initialEntries={[parameters.adminPath ?? "/admin"]}>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: {
    docs: { story: { inline: false, iframeHeight: 460 } },
  },
} satisfies Meta<typeof AdminPage>;
export default meta;

/** 이름, 녹음 수, 워크스페이스 수, 최근 녹음 저장 시각으로 목록을 정렬해요. */
export const Members: StoryObj<typeof meta> = {
  parameters: {
    msw: {
      handlers: [
        http.get("*/api/v1/admin/members", ({ request }) => {
          const { searchParams } = new URL(request.url);
          const sort = searchParams.get("sort");
          const nameOrder = sort === null || sort === "name";
          const descending = searchParams.get("direction") === "desc";
          const members = [
            {
              memberId: 1,
              nickname: "민서",
              recordingCount: 3,
              workspaceCount: 2,
              latestRecordingSavedAt: LATEST_RECORDING,
            },
            {
              memberId: 2,
              nickname: "지우",
              recordingCount: 1,
              workspaceCount: 4,
              latestRecordingSavedAt: "2026-12-09T08:30:00Z",
            },
          ];
          return HttpResponse.json({
            items:
              (nameOrder || sort === "workspaceCount") === descending
                ? [...members].reverse()
                : members,
            hasNext: false,
          });
        }),
        http.get("*/api/v1/admin/workspaces", () =>
          HttpResponse.json({ items: [WORKSPACE], hasNext: false }),
        ),
      ],
    },
  },
};

/** 워크스페이스의 현재 멤버와 오너 역할을 확인해요. */
export const WorkspaceMembers: StoryObj<typeof meta> = {
  parameters: {
    adminPath: "/admin/workspaces/9",
    msw: {
      handlers: [
        http.get("*/api/v1/admin/workspaces/9", () =>
          HttpResponse.json(WORKSPACE),
        ),
        http.get("*/api/v1/admin/workspaces/9/members", () =>
          HttpResponse.json({
            items: [
              { memberId: 1, nickname: "민서", role: "OWNER" },
              { memberId: 2, nickname: "지우", role: "MEMBER" },
            ],
            hasNext: false,
          }),
        ),
      ],
    },
  },
};

/** 원본 음성을 사용할 수 없어도 요약이나 문서는 각각 펼쳐서 읽어요. */
export const RecordingWithoutAudio: StoryObj<typeof meta> = {
  parameters: {
    adminPath: "/admin/recordings/4",
    msw: {
      handlers: [
        http.get("*/api/v1/admin/recordings/4", () =>
          HttpResponse.json({
            recordingId: 4,
            memberId: 1,
            nickname: "민서",
            workspaceId: 9,
            workspaceName: "Knot 제품팀",
            title: "제품팀 주간 회의",
            startedAt: "2026-12-10T00:02:00Z",
            status: "ENDED",
            documentStatus: "COMPLETED",
            documents: [
              {
                documentId: 1,
                title: "결정 사항",
                content: "녹음 목록은 시작 시각으로 정렬합니다.",
              },
            ],
            summary: {
              status: "SUCCEEDED",
              content: "관리자 목록과 워크스페이스 멤버 화면을 점검했습니다.",
            },
            audioStatus: "NO_AUDIO",
          }),
        ),
      ],
    },
  },
};
