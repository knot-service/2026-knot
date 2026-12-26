import { SEARCH_MARKDOWN_ANSWER } from "@api/mock/responses/search";
import type { Meta, StoryObj } from "@storybook/react-webpack5";

import ChatMarkdown from ".";

// 여러 줄 본문을 줄 배열로 적어 읽기 쉽게 해요
const lines = (...rows: string[]) => rows.join("\n");

/**
 * AI 답변의 Markdown을 대화에 맞는 모양으로 그려요. 탐색 대화의 답변 자리에 써요.
 *
 * - 제목, 문단과 줄바꿈, 순서가 있는 목록과 없는 목록, 인용, 구분선, 굵은 글, 기울인 글, 인라인 코드, 코드 블록, 링크를 그려요.
 * - 대화는 문서보다 좁고 짧아, 제목은 본문보다 조금만 크게 그려요.
 * - `**영어 준비 부담:**은`처럼 굵은 글 바로 뒤에 조사가 붙어도 기호가 남지 않아요.
 * - 답변을 받는 중(`isStreaming`)이면 아직 닫히지 않은 기호를 미리 닫아 그려요. `**`가 보였다가 사라지는 깜빡임이 없어요.
 * - HTML 태그는 실행하지 않고 글자로 보여줘요. 링크는 웹 주소와 메일 주소만 누를 수 있고 새 탭에서 열려요.
 * - 표는 아직 그리지 않고 글자 그대로 보여줘요.
 */
const meta = {
  title: "Shared/ChatMarkdown",
  component: ChatMarkdown,
  args: { content: SEARCH_MARKDOWN_ANSWER },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: "47.5rem" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChatMarkdown>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 끝까지 받은 답변이에요. 그릴 수 있는 문법이 모두 들어 있어요. */
export const Default: Story = {};

/** 답변을 받는 중이에요. 굵은 글을 닫는 기호가 아직 오지 않았지만 이미 굵게 보여요. */
export const Streaming: Story = {
  args: {
    isStreaming: true,
    content: lines("지난주에 정한 것이에요.", "", "- **영어 준비 부"),
  },
};

/** 답변에 HTML이나 위험한 링크가 섞여 있어도 실행하지 않고 글자로 보여줘요. */
export const UnsafeContent: Story = {
  args: {
    content: lines(
      "<b>HTML 태그</b>는 글자로 보여요.",
      "",
      "[스크립트 링크](javascript:alert(1))는 누를 수 없어요.",
    ),
  },
};
