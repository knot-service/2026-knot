import type { Meta, StoryObj } from "@storybook/react-webpack5";

import QuestionCard from ".";

/**
 * 누르면 그 질문을 바로 물어볼 수 있는 카드예요. 탐색의 빈 대화와 탐색 튜토리얼에서 세 장을 나란히 둬요.
 *
 * - 굵은 글이 실제로 보내는 질문이고, 아래 작은 글은 그 질문의 종류예요. 무엇을 물을 수 있는지 종류로 먼저 훑고 고르게 해요.
 * - 놓인 칸의 폭과 높이를 채워요. 나란히 두면 질문 길이가 달라도 카드 높이가 같아요.
 * - 질문은 두 줄까지 보여주고, 넘치면 끝을 줄여요.
 */
const meta = {
  title: "Shared/QuestionCard",
  component: QuestionCard,
  args: { question: "지난번에 정한 거 알려 줘", label: "결정 찾기" },
  decorators: [
    (Story) => (
      <div style={{ width: "15.5rem" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof QuestionCard>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 누를 수 있는 기본 모양이에요. 예: 탐색 빈 대화의 추천 질문 */
export const Default: Story = {};

/** 앞서 누른 질문을 보내고 있어 잠시 누를 수 없을 때 써요. */
export const Disabled: Story = {
  args: { disabled: true },
};

/** 질문이 두 줄을 넘으면 끝을 줄여요. */
export const LongQuestion: Story = {
  args: {
    question:
      "지난 스프린트 회고에서 다음 스프린트로 넘기기로 한 일과 담당자를 회의별로 나눠서 모두 정리해 줘",
  },
};
