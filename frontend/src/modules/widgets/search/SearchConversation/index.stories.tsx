import {
  SEARCH_MARKDOWN_ANSWER,
  searchMessagesResponse,
} from "@api/mock/responses/search";
import { ToastProvider } from "@provider/context/toastContext";
import { PATH_ROUTE, getRouterPath } from "@routes/PATH_ROUTE";
import type { Meta, StoryObj } from "@storybook/react-webpack5";
import { useSearchAnswerStore } from "@store/searchAnswerStore";
import { useSearchTutorialStore } from "@store/searchTutorialStore";
import { delay, http, HttpResponse } from "msw";
import { MemoryRouter, Route, Routes } from "react-router";
import { spyOn, userEvent, within } from "storybook/test";

import type { SearchAnswer } from "@/shared/types/searchAnswer";

import SearchConversation from ".";

const WORKSPACE_ID = "1";
const CHAT_PATH = getRouterPath({
  routeKey: "CHAT",
  params: { workspaceId: WORKSPACE_ID },
});
const CONVERSATION_PATH = getRouterPath({
  routeKey: "CHAT_SESSION",
  params: { workspaceId: WORKSPACE_ID, sessionId: "10" },
});
/** mock 대화에서 근거가 2개인 첫 답변의 ID */
const FIRST_ANSWER_ID = 2;
const MESSAGES_URL =
  "*/api/v1/workspaces/:workspaceId/search/conversations/:conversationId/messages";

// 보낸 질문은 전역 저장소에 하나뿐이라, 문서 페이지에서 따로 그려야 다른 스토리와 섞이지 않아요
const ISOLATED_DOCS = { story: { inline: false, iframeHeight: 720 } };

/** 이 대화에서 방금 보내 서버가 문서를 찾고 있는 질문이에요. 스토리마다 달라지는 값만 덮어요 */
const LIVE_ANSWER: Partial<SearchAnswer> = {
  status: "STREAMING",
  question: "이번 주에 정한 것과 남은 것을 정리해 줘",
  conversationId: 10,
  questionMessageId: 1003,
  answerMessageId: 1004,
  text: "",
  evidences: [],
  stage: "SEARCHING",
  failedCode: null,
  isRetry: false,
};

/**
 * 탐색 화면 가운데의 대화 칸이에요. 지금 대화가 어떤 상태인지에 따라 칸에 무엇을 그릴지 정해요.
 *
 * **동작 규칙**
 * - 질문이 아직 없는 빈 대화에서는 「무엇을 찾고 있나요?」 안내를 칸 가운데에 띄우고, 할 수 있는 일과 할 수 없는 일을 함께 적어요.
 * - 안내 아래에는 누르면 바로 보내는 추천 질문을 둬요. 정해 둔 질문 3개와, 이미 불러온 최근 문서로 만든 질문 2개까지예요. 문서가 없거나 받지 못했으면 정해 둔 질문만 보여줘요.
 * - 빈 대화는 저장하지 않고, 첫 질문을 받은 뒤에야 대화가 돼요.
 * - 대화가 있으면 질문은 오른쪽 말풍선, 답변은 왼쪽 글로 위에서부터 차례로 그려요. 답변은 Markdown으로 그려 제목, 목록, 굵은 글이 기호 없이 보여요.
 * - 근거가 있는 답변 아래에만 「기록 N개에서 찾았어요」 버튼이 있어요. 누르면 그 답변의 찾은 기록이 화면 오른쪽 패널에 열려요.
 * - 끝난 답변 아래에는 「복사」 버튼이 있어요. 누르면 잠시 「복사됨」으로 바뀌어요.
 * - 새 질문을 보내면 그 질문이 화면 위쪽에 놓이고 답변이 그 아래로 펼쳐져요. 읽던 자리가 밀리지 않도록 답변이 늘어나도 화면을 저절로 내리지 않아요.
 * - 마지막 답변의 끝이 화면 아래에 있을 때만 「최신 답변으로 이동」 버튼이 떠요. 답변을 받는 중에 누르면 끝을 따라가고, 위로 스크롤하면 멈춰요.
 * - 저장된 질문·답변 뒤에는 이 대화에서 독으로 보내 지금 받고 있는 질문과 답변을 이어 그려요. 답변 글이 오기 전에는 「관련 기록을 찾고 있어요」, 「근거를 정리해 답변을 쓰고 있어요」처럼 지금 하는 일을 알리고, 글은 도착하는 대로 늘어나요.
 * - 답변이 끝나 대화를 다시 불러와도 같은 답변이 두 번 보이지 않아요.
 * - 실패한 답변은 미검증 글자 대신 이유에 맞는 안내와 할 수 있는 일을 보여줘요. 새 질문으로 대화를 이어갈 수도 있어요.
 *   - 답변을 만들지 못했으면 「다시 시도」와 「질문 고쳐서 다시 묻기」를 둬요.
 *   - 다시 시도한 답변이 또 실패하면 같은 버튼을 다시 권하지 않고 질문을 고치게 해요.
 *   - 연결만 끊겼으면 서버에 답변이 남아 있을 수 있어, 새로 만들지 않고 「답변 다시 불러오기」로 이어 받아요.
 *   - 볼 권한이 없으면 다시 해도 실패하므로 버튼을 두지 않아요.
 * - 중지한 답변은 그때까지 받은 글 아래에 「답변을 중지했어요」라고 알려요.
 * - 지난 대화의 메시지를 받는 동안에는 시작 전 안내를 띄우지 않아요. 보던 대화에서 옮겨 왔으면 응답이 올 때까지 보던 대화를 누를 수 없게 둔 채 보여주고, 보여 줄 대화가 없으면 스켈레톤을 그려요(SEARCH-15).
 * - 메시지를 받지 못하면 칸 안에 불러오기 실패 안내와 `다시 시도`를 둬요.
 * - 빈 대화 아래 「탐색 사용법 보기」를 누르면 탐색 튜토리얼을 다시 볼 수 있어요. 튜토리얼이 떠 있는 동안은 숨겨요.
 * - 탐색 튜토리얼 3단계에는 서버 대화 대신 예시 대화(목 데이터)를 그려요. 근거 문서 카드는 예시라 누를 수 없어요.
 * - 대화는 메시지 조회 mock 응답으로 그려요. 근거가 2개·3개·없는 답변이 한 턴씩 있어요.
 */
const meta = {
  title: "Search/SearchConversation",
  component: SearchConversation,
  parameters: {
    layout: "fullscreen",
    initialPath: CHAT_PATH,
    design: [
      { name: "기존 오류 표시 참고", type: "figma", url: "https://www.figma.com/design/jyDFCKX5AIztZessq4H7nQ/knot?node-id=2072-26749" },
      {
        name: "탐색/시작 전",
        type: "figma",
        url: "https://www.figma.com/design/jyDFCKX5AIztZessq4H7nQ/knot?node-id=2098-29235",
      },
      {
        name: "Search/Answer",
        type: "figma",
        url: "https://www.figma.com/design/jyDFCKX5AIztZessq4H7nQ/knot?node-id=2017-36200",
      },
      {
        name: "탐색/시작 전 (탐색 사용법 보기)",
        type: "figma",
        url: "https://www.figma.com/design/jyDFCKX5AIztZessq4H7nQ/knot?node-id=1917-18392",
      },
    ],
  },
  // 보낸 질문은 전역 저장소에 남아 스토리끼리 이어지므로 비우고 시작해요
  beforeEach: () => {
    useSearchAnswerStore.getState().abort();
  },
  decorators: [
    (Story, { parameters }) => (
      <MemoryRouter initialEntries={[parameters.initialPath]}>
        <Routes>
          {[PATH_ROUTE.CHAT, PATH_ROUTE.CHAT_SESSION].map((path) => (
            <Route
              key={path}
              path={path}
              element={
                <ToastProvider>
                  {/* 대화 칸은 화면 높이를 채우고 독과 같은 폭(760px)에 놓이므로 탐색 화면과 비슷하게 줘요 */}
                  <div
                    style={{
                      height: "40rem",
                      maxWidth: "47.5rem",
                      margin: "0 auto",
                    }}
                  >
                    <Story />
                  </div>
                </ToastProvider>
              }
            />
          ))}
        </Routes>
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof SearchConversation>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 새 채팅을 눌러 질문 없이 탐색 화면에 들어온 상태예요. 추천 질문을 누르면 바로 보내요. */
export const Default: Story = {};

/** 질문과 답변이 오간 대화예요. 찾은 기록은 닫혀 있어요. */
export const Conversation: Story = {
  parameters: {
    initialPath: CONVERSATION_PATH,
    design: {
      type: "figma",
      url: "https://www.figma.com/design/jyDFCKX5AIztZessq4H7nQ/knot?node-id=2106-28969",
    },
  },
};

/** 첫 답변의 「기록 2개에서 찾았어요」를 눌러 그 답변의 찾은 기록을 연 상태예요. 그 버튼만 채워진 모양이에요. */
export const EvidenceOpen: Story = {
  parameters: {
    initialPath: `${CONVERSATION_PATH}?messageId=${FIRST_ANSWER_ID}`,
    design: {
      type: "figma",
      url: "https://www.figma.com/design/jyDFCKX5AIztZessq4H7nQ/knot?node-id=2106-28974",
    },
  },
};

/** 질문이 접수돼 서버가 문서를 찾고 있어요. 답변 글이 오기 전까지 지금 하는 일을 알려요. */
export const Searching: Story = {
  parameters: { initialPath: CONVERSATION_PATH, docs: ISOLATED_DOCS },
  beforeEach: () => {
    useSearchAnswerStore.setState(LIVE_ANSWER);
  },
};

/** 답변 글이 도착하는 중이에요. 굵은 글을 닫는 기호가 아직 오지 않았지만 이미 굵게 보여요. */
export const Streaming: Story = {
  parameters: { initialPath: CONVERSATION_PATH, docs: ISOLATED_DOCS },
  beforeEach: () => {
    useSearchAnswerStore.setState({
      ...LIVE_ANSWER,
      stage: "GENERATING",
      text: SEARCH_MARKDOWN_ANSWER.slice(
        0,
        SEARCH_MARKDOWN_ANSWER.indexOf("부담:**"),
      ),
    });
  },
};

/** 끝난 답변을 「복사」로 복사한 직후예요. 잠시 뒤 다시 「복사」로 돌아와요. */
export const Copied: Story = {
  parameters: { initialPath: CONVERSATION_PATH },
  // 클립보드 권한이 없는 브라우저에서도 복사한 모양을 보여주고, 보는 사람의 클립보드를 바꾸지 않아요
  beforeEach: () => {
    const spy = spyOn(navigator.clipboard, "writeText").mockResolvedValue();

    return () => spy.mockRestore();
  },
  play: async ({ canvasElement }) => {
    const [firstCopyButton] = await within(canvasElement).findAllByRole(
      "button",
      { name: "복사" },
    );
    await userEvent.click(firstCopyButton);
  },
};

/** 답변을 받다가 독에서 중지한 상태예요. 받은 글은 그대로 두고 중지했다고 알려요. */
export const Stopped: Story = {
  parameters: { initialPath: CONVERSATION_PATH, docs: ISOLATED_DOCS },
  beforeEach: () => {
    useSearchAnswerStore.setState({
      ...LIVE_ANSWER,
      status: "STOPPED",
      text: "지난주 기획 회의에서 정한 것과 남은 것을 정리했어요.",
    });
  },
};

/** 다시 시도한 답변이 또 실패했어요. 같은 버튼을 다시 누르게 하지 않고 질문을 고치게 해요. */
export const RetryFailed: Story = {
  parameters: { initialPath: CONVERSATION_PATH, docs: ISOLATED_DOCS },
  beforeEach: () => {
    useSearchAnswerStore.setState({
      ...LIVE_ANSWER,
      status: "FAILED",
      failedCode: "ANSWER_GENERATION_FAILED",
      isRetry: true,
    });
  },
};

/** 답변을 받다가 연결이 끊겼어요. 서버에 남은 답변을 이어 받도록 「답변 다시 불러오기」를 둬요. */
export const Disconnected: Story = {
  parameters: { initialPath: CONVERSATION_PATH, docs: ISOLATED_DOCS },
  beforeEach: () => {
    useSearchAnswerStore.setState({ ...LIVE_ANSWER, status: "FAILED" });
  },
};

/**
 * 이전에 실패해 저장된 답변이에요. 저장된 미검증 글자는 표시하지 않고 안내와 할 수 있는 일을 보여줘요.
 */
export const AnswerGuidance: Story = {
  parameters: {
    initialPath: CONVERSATION_PATH,
    docs: { story: { inline: false, iframeHeight: 640 } },
    msw: {
      handlers: {
        messages: http.get(MESSAGES_URL, ({ params }) => {
          const [question, answer, ...rest] = searchMessagesResponse.items;

          return HttpResponse.json({
            ...searchMessagesResponse,
            conversationId: Number(params.conversationId),
            items: [
              question,
              {
                ...answer,
                content: "댓글이 달린 게시글은",
                status: "FAILED",
                evidences: [],
              },
              ...rest,
            ],
          });
        }),
      },
    },
  },
};

/**
 * 새로고침이나 주소로 지난 대화에 들어와, 보여 줄 대화 없이 메시지를 받는 중이에요.
 * 보던 대화에서 옮겨 온 경우에는 이 화면 대신 보던 대화를 그대로 둬요.
 */
export const Loading: Story = {
  parameters: {
    initialPath: CONVERSATION_PATH,
    design: {
      type: "figma",
      url: "https://www.figma.com/design/jyDFCKX5AIztZessq4H7nQ/knot?node-id=3818-39781",
    },
    msw: {
      handlers: {
        messages: http.get(MESSAGES_URL, async () => {
          await delay("infinite");
          return HttpResponse.json(searchMessagesResponse);
        }),
      },
    },
  },
};

/** 지난 대화의 메시지를 받지 못한 상태예요. 피그마 시안이 아직 없어요. */
export const LoadFailed: Story = {
  parameters: {
    initialPath: CONVERSATION_PATH,
    msw: {
      handlers: {
        messages: http.get(MESSAGES_URL, () =>
          HttpResponse.json(null, { status: 500 }),
        ),
      },
    },
  },
};

/** 탐색 튜토리얼 3단계예요. 서버 대신 예시 대화를 그리고, 답변을 한 글자씩 쓴 뒤 근거 문서 카드를 보여 줘요. */
export const TutorialExample: Story = {
  parameters: {
    design: {
      type: "figma",
      url: "https://www.figma.com/design/jyDFCKX5AIztZessq4H7nQ/knot?node-id=6342-4909",
    },
  },
  decorators: [
    (Story) => {
      if (useSearchTutorialStore.getState().step !== 3) {
        useSearchTutorialStore.setState({ step: 3, variant: "default", source: "search", draft: null, isAnswerShown: false });
      }

      return <Story />;
    },
  ],
};
