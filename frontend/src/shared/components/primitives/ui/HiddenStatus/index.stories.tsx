import type { Meta, StoryObj } from "@storybook/react-webpack5";

import HiddenStatus from ".";

/**
 * 화면에는 보이지 않고 스크린리더에만 상태를 알리는 문구예요. 화면이 바뀐 것을 눈으로만 알 수 있는 곳에 함께 둬요.
 * 예: 탐색에서 답변이 도착했을 때, 답변을 복사했을 때
 *
 * - 문구가 바뀌면 스크린리더가 하던 말을 마친 뒤 읽어요. 급하게 끼어들지 않아요.
 * - 빈 문구로 미리 두고 문구만 바꿔요. 알릴 일이 생겼을 때 새로 그리면 읽지 않는 스크린리더가 있어요.
 * - 글이 계속 길어지는 본문은 넣지 않아요. 바뀔 때마다 다시 읽어요.
 */
const meta = {
  title: "Shared/HiddenStatus",
  component: HiddenStatus,
  args: { message: "답변이 도착했어요" },
} satisfies Meta<typeof HiddenStatus>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 화면은 비어 있어요. 개발자 도구의 접근성 트리에서 문구를 확인할 수 있어요. */
export const Default: Story = {};
