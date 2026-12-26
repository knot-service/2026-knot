import {
  GetSearchMessagesResponseDto,
  SearchStreamAcceptedDto,
  SearchStreamDeltaDto,
  SearchStreamFailedDto,
  SearchStreamProgressDto,
} from "@api/dto/search";
import { SearchAnswerFailedError } from "@api/fetch/api/v1/workspaces/[workspaceId]/search/conversations";
import { documentsResponse } from "@api/mock/responses/document";
import {
  searchAnswerEventsStreamResponse,
  searchAnswerRetryStreamResponse,
  searchMessagesResponse,
} from "@api/mock/responses/search";
import { mockServer } from "@api/mock/server";
import { SEARCH_TUTORIAL_MOCK_CONVERSATION, SEARCH_TUTORIAL_QUESTION_KINDS } from "@constants/searchTutorial";
import { TOAST_MESSAGES } from "@constants/toastMessages";
import { ThemeProvider } from "@emotion/react";
import { ToastProvider } from "@provider/context/toastContext";
import { theme } from "@provider/themeProvider";
import { getRouterPath, PATH_ROUTE } from "@routes/PATH_ROUTE";
import { useSearchAnswerStore } from "@store/searchAnswerStore";
import { useSearchDraftStore } from "@store/searchDraftStore";
import { useSearchTutorialStore } from "@store/searchTutorialStore";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import SearchConversation from ".";

const WORKSPACE_ID = "1";
const CONVERSATION_ID = "10";
const CHAT_PATH = getRouterPath({
  routeKey: "CHAT",
  params: { workspaceId: WORKSPACE_ID },
});
const CONVERSATION_PATH = getRouterPath({
  routeKey: "CHAT_SESSION",
  params: { workspaceId: WORKSPACE_ID, sessionId: CONVERSATION_ID },
});

const CONVERSATIONS_PATH = "*/api/v1/workspaces/:workspaceId/search/conversations";
const DOCUMENTS_PATH = "*/api/v1/workspaces/:workspaceId/documents";
const MESSAGES_PATH =
  "*/api/v1/workspaces/:workspaceId/search/conversations/:conversationId/messages";

const { items: messages } = new GetSearchMessagesResponseDto(
  searchMessagesResponse,
);
const questions = messages.filter(({ role }) => role === "USER");
const answers = messages.filter(({ role }) => role === "ASSISTANT");
const answersWithEvidence = answers.filter(
  ({ evidences }) => evidences.length > 0,
);

const SENDING_TEXT = "질문을 보내고 있어요";
const SEARCHING_TEXT = "관련 기록을 찾고 있어요";
const GENERATING_TEXT = "근거를 정리해 답변을 쓰고 있어요";
const EDIT_BUTTON = "질문 고쳐서 다시 묻기";
const JUMP_BUTTON = "최신 답변으로 이동";
const RETRY_PATH =
  "*/api/v1/workspaces/:workspaceId/search/conversations/:conversationId/questions/:questionId/retry";
const FAILED_TEXT = "지금은 답변을 정리하기 어려워요. 질문을 조금 더 구체적으로 이어서 해주시면 도와드릴게요.";
const PARTIAL_ANSWER = "끊기기 전까지 받은 답";

/** 이번 테스트에서만 첫 턴의 답변을 넘긴 값으로 바꿔 조회되게 해요 */
const respondWithFirstAnswer = (overrides: { content: string; status?: "FAILED" }) => {
  const [question, answer, ...rest] = searchMessagesResponse.items;
  mockServer.use(
    http.get(MESSAGES_PATH, ({ params }) =>
      HttpResponse.json({
        ...searchMessagesResponse,
        conversationId: Number(params.conversationId),
        items: [
          question,
          {
            ...answer,
            evidences: [],
            ...overrides,
          },
          ...rest,
        ],
      }),
    ),
  );
};

/** 이번 테스트에서만 첫 턴의 답변을 일부 글자만 받고 실패한 답변으로 조회되게 바꿔요 */
const respondWithFailedFirstAnswer = () =>
  respondWithFirstAnswer({ content: PARTIAL_ANSWER, status: "FAILED" });

const EMPTY_TITLE = "무엇을 찾고 있나요?";
const LOADING_LABEL = "대화를 불러오고 있어요";
const LOAD_FAILED_TEXT = "대화를 불러오지 못했어요. 다시 시도해 주세요.";
const OTHER_CONVERSATION_ID = "11";
const OTHER_CONVERSATION_PATH = getRouterPath({
  routeKey: "CHAT_SESSION",
  params: { workspaceId: WORKSPACE_ID, sessionId: OTHER_CONVERSATION_ID },
});
const OTHER_QUESTION = "옮겨 간 대화의 질문";

/**
 * 이번 테스트에서만 옮겨 갈 대화(11)의 메시지 응답을 `respond`를 부를 때까지 붙잡아 둬요.
 * 다른 대화는 기본 mock 응답 그대로예요.
 */
const holdOtherConversationMessages = () => {
  let respond = () => {};
  const responded = new Promise<void>((resolve) => {
    respond = resolve;
  });

  mockServer.use(
    http.get(MESSAGES_PATH, async ({ params }) => {
      if (params.conversationId !== OTHER_CONVERSATION_ID) {
        return HttpResponse.json(searchMessagesResponse);
      }

      await responded;
      return HttpResponse.json({
        ...searchMessagesResponse,
        conversationId: Number(OTHER_CONVERSATION_ID),
        items: [
          { ...searchMessagesResponse.items[0], content: OTHER_QUESTION },
        ],
      });
    }),
  );

  return { respond: () => act(async () => respond()) };
};

/** 질문의 물음표를 정규식 기호로 읽지 않게 해요 */
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const evidenceButtonName = (count: number) => `기록 ${count}개에서 찾았어요`;

const renderConversation = (initialPath = CONVERSATION_PATH) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      {
        element: (
          // 스크롤되는 본문은 레이아웃의 요소라, 같은 표식을 단 자리를 둬요
          <ToastProvider>
            <main data-analytics-scroll-root>
              <Outlet />
            </main>
          </ToastProvider>
        ),
        children: [
          { path: PATH_ROUTE.CHAT, element: <SearchConversation /> },
          { path: PATH_ROUTE.CHAT_SESSION, element: <SearchConversation /> },
        ],
      },
    ],
    { initialEntries: [initialPath] },
  );

  render(
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ThemeProvider>,
  );

  return { router };
};

/** 저장소에 질문을 시작하고, 넘긴 대화로 접수된 뒤 답변 조각 하나가 도착한 상태로 만들어요 */
const streamAnswer = ({
  conversationId,
  question,
  text,
}: {
  conversationId: number | null;
  question: string;
  text: string;
}) => {
  const store = useSearchAnswerStore.getState();
  const controller = store.start({ question, conversationId });
  if (!controller) throw new Error("질문을 시작하지 못했어요");

  return {
    accept: (acceptedConversationId: number) =>
      act(() => {
        store.applyEvent(controller, {
          event: "accepted",
          data: new SearchStreamAcceptedDto({
            conversationId: acceptedConversationId,
            questionMessageId: 1001,
            answerMessageId: 1002,
          }),
        });
        store.applyEvent(controller, {
          event: "delta",
          data: new SearchStreamDeltaDto({ answerMessageId: 1002, text }),
        });
      }),
  };
};

/** 저장소의 답변을 이 대화에서 접수된 상태로 만들어요. 끝내는 방식은 테스트가 정해요 */
const startAcceptedAnswer = ({
  retryOf,
}: { retryOf?: { questionMessageId: number; answerMessageId: number } } = {}) => {
  const store = useSearchAnswerStore.getState();
  const controller = store.start({
    question: "일반 질문",
    conversationId: Number(CONVERSATION_ID),
    retryOf,
  });
  if (!controller) throw new Error("질문을 시작하지 못했어요");
  store.applyEvent(controller, {
    event: "accepted",
    data: new SearchStreamAcceptedDto({
      conversationId: Number(CONVERSATION_ID),
      questionMessageId: 1001,
      answerMessageId: 1002,
    }),
  });

  return { store, controller };
};

describe("SearchConversation", () => {
  // 전역 저장소라 테스트끼리 답변이 새지 않게 비워요
  afterEach(() => {
    useSearchAnswerStore.getState().abort();
    useSearchDraftStore.getState().clear();
  });

  it("새 대화에서 보낸 첫 질문은 접수 전에도 질문만 있는 턴으로 보여준다 (SEARCH-R6)", () => {
    streamAnswer({
      conversationId: null,
      question: "방금 보낸 질문",
      text: "",
    });
    renderConversation(CHAT_PATH);

    const [turn] = screen.getAllByRole("article");

    expect(within(turn).getByText("방금 보낸 질문")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "무엇을 찾고 있나요?" }),
    ).not.toBeInTheDocument();
  });

  it("이 대화에서 보낸 질문과 흘러드는 답변은 저장된 턴 뒤에 이어 보여준다 (SEARCH-R1)", async () => {
    const { accept } = streamAnswer({
      conversationId: Number(CONVERSATION_ID),
      question: "이어서 보낸 질문",
      text: "흘러드는 답",
    });
    accept(Number(CONVERSATION_ID));
    renderConversation();

    await screen.findByText(questions[0].content);
    const turns = screen.getAllByRole("article");
    const lastTurn = turns[turns.length - 1];

    expect(turns).toHaveLength(questions.length + 1);
    expect(within(lastTurn).getByText("이어서 보낸 질문")).toBeInTheDocument();
    expect(within(lastTurn).getByText("흘러드는 답")).toBeInTheDocument();
  });

  it("접수 전에는 질문을 보내는 중이라고 알린다", () => {
    streamAnswer({
      conversationId: null,
      question: "방금 보낸 질문",
      text: "",
    });
    renderConversation(CHAT_PATH);

    expect(screen.getByText(SENDING_TEXT)).toBeInTheDocument();
  });

  it("접수된 뒤 답변 글이 오기 전에는 서버가 알린 단계에 맞는 문구를 보여준다 (SEARCH-R6, SEARCH-R38)", async () => {
    const { store, controller } = startAcceptedAnswer();
    renderConversation();
    await screen.findByText(questions[0].content);
    expect(screen.getByText(SEARCHING_TEXT)).toBeInTheDocument();

    act(() =>
      store.applyEvent(controller, {
        event: "progress",
        data: new SearchStreamProgressDto({ stage: "GENERATING" }),
      }),
    );

    expect(screen.getByText(GENERATING_TEXT)).toBeInTheDocument();
    expect(screen.queryByText(SEARCHING_TEXT)).not.toBeInTheDocument();
  });

  it("답변 텍스트가 도착하면 진행 문구를 숨긴다 (근거 없음)", async () => {
    const { accept } = streamAnswer({
      conversationId: Number(CONVERSATION_ID),
      question: "이어서 보낸 질문",
      text: "흘러드는 답",
    });
    accept(Number(CONVERSATION_ID));
    renderConversation();

    await screen.findByText("흘러드는 답");

    expect(screen.queryByText(SEARCHING_TEXT)).not.toBeInTheDocument();
  });

  it("다른 대화에서 보낸 질문은 이 대화에 보여주지 않는다 (근거 없음)", async () => {
    const { accept } = streamAnswer({
      conversationId: null,
      question: "다른 대화의 질문",
      text: "다른 대화의 답",
    });
    accept(Number(CONVERSATION_ID) + 1);
    renderConversation();

    await screen.findByText(questions[0].content);

    expect(screen.queryByText("다른 대화의 질문")).not.toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(questions.length);
  });
  // 도메인 규칙 7. 탐색 · 대화: 빈 대화는 저장하지 않고, 첫 질문을 받은 뒤 대화가 된다
  it("질문이 없는 새 대화에서는 '무엇을 찾고 있나요?' 제목과 설명을 보여준다 (근거 없음)", () => {
    renderConversation(CHAT_PATH);

    expect(
      screen.getByRole("heading", { name: "무엇을 찾고 있나요?" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/팀 문서와 회의 기록에서 찾아 근거와 함께 답해요/),
    ).toBeInTheDocument();
  });

  it("빈 대화의 추천 질문은 정해 둔 질문 3개와 최근 문서 2개로 만들고, 누르면 바로 보낸다", async () => {
    const [firstDocument, secondDocument] = documentsResponse.items;
    renderConversation(CHAT_PATH);

    const cards = within(screen.getByRole("list", { name: "이렇게 물어볼 수 있어요" }));
    SEARCH_TUTORIAL_QUESTION_KINDS.forEach(({ question }) =>
      expect(cards.getByRole("button", { name: new RegExp(escapeRegExp(question)) })).toBeEnabled(),
    );
    const chips = within(screen.getByRole("list", { name: "최근 문서로 물어보기" }));
    expect(
      (await chips.findAllByRole("button")).map(({ textContent }) => textContent),
    ).toEqual([
      `「${firstDocument.title}」 문서 요약해 줘`,
      `「${secondDocument.title}」 문서 요약해 줘`,
    ]);

    const [{ question }] = SEARCH_TUTORIAL_QUESTION_KINDS;
    fireEvent.click(cards.getByRole("button", { name: new RegExp(escapeRegExp(question)) }));

    expect(useSearchAnswerStore.getState()).toMatchObject({
      status: "SENDING",
      question,
      entry: "suggestion",
    });
    expect(screen.queryByRole("heading", { name: EMPTY_TITLE })).not.toBeInTheDocument();
  });

  it.each([
    ["문서가 없으면", () => HttpResponse.json({ ...documentsResponse, items: [] })],
    ["문서를 받지 못하면", () => HttpResponse.json(null, { status: 500 })],
  ])("%s 정해 둔 추천 질문만 보여준다", async (_, respond) => {
    mockServer.use(http.get(DOCUMENTS_PATH, respond));
    renderConversation(CHAT_PATH);

    await waitFor(() =>
      expect(
        screen.queryByRole("list", { name: "최근 문서로 물어보기" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      within(screen.getByRole("list", { name: "이렇게 물어볼 수 있어요" })).getAllByRole("button"),
    ).toHaveLength(SEARCH_TUTORIAL_QUESTION_KINDS.length);
  });

  it("추천 질문이 접수되지 않으면 질문을 입력창에 돌려주고 이유를 알린다 (SEARCH-R4)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockServer.use(
      http.post(CONVERSATIONS_PATH, () => HttpResponse.json(null, { status: 503 })),
    );
    renderConversation(CHAT_PATH);
    const [{ question }] = SEARCH_TUTORIAL_QUESTION_KINDS;
    fireEvent.click(screen.getByRole("button", { name: new RegExp(escapeRegExp(question)) }));

    expect(
      await screen.findByText(TOAST_MESSAGES.QUESTION_SEND_FAILED.message),
    ).toBeInTheDocument();
    expect(useSearchDraftStore.getState().draft).toBe(question);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
  });

  it("튜토리얼이 떠 있는 동안에는 같은 질문이 두 번 보이지 않게 추천 질문을 숨긴다", () => {
    useSearchTutorialStore.setState({ step: 4 });
    renderConversation(CHAT_PATH);

    expect(screen.queryByRole("list", { name: "이렇게 물어볼 수 있어요" })).not.toBeInTheDocument();
    act(() => useSearchTutorialStore.setState({ step: null }));
  });

  it("새 대화에서는 메시지를 조회하지 않는다 (근거 없음)", async () => {
    let requestCount = 0;
    mockServer.events.on("request:start", ({ request }) => {
      if (request.url.includes("/messages")) requestCount += 1;
    });
    renderConversation(CHAT_PATH);

    await act(async () => {});

    expect(requestCount).toBe(0);
    mockServer.events.removeAllListeners();
  });

  it("주소의 대화 메시지를 조회해 그 질문을 보여준다 (근거 없음)", async () => {
    const otherQuestion = "다른 대화의 질문";
    mockServer.use(
      http.get(MESSAGES_PATH, ({ params }) =>
        HttpResponse.json({
          ...searchMessagesResponse,
          items:
            params.conversationId === CONVERSATION_ID
              ? [{ ...searchMessagesResponse.items[0], content: otherQuestion }]
              : [],
        }),
      ),
    );
    renderConversation();

    expect(await screen.findByText(otherQuestion)).toBeInTheDocument();
  });

  it("보던 대화에서 다른 대화로 옮기면 응답이 올 때까지 보던 대화를 누를 수 없게 둔 채 보여준다 (SEARCH-15)", async () => {
    const { respond } = holdOtherConversationMessages();
    const { router } = renderConversation();
    await screen.findByText(questions[0].content);

    await act(async () => {
      router.navigate(OTHER_CONVERSATION_PATH);
    });

    const conversation = screen.getByRole("region", { name: "대화" });
    expect(screen.getByText(questions[0].content)).toBeInTheDocument();
    expect(conversation).toHaveAttribute("inert");
    expect(conversation).toHaveAttribute("aria-busy", "true");
    expect(
      screen.queryByRole("heading", { name: EMPTY_TITLE }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: LOADING_LABEL }),
    ).not.toBeInTheDocument();

    await respond();

    expect(await screen.findByText(OTHER_QUESTION)).toBeInTheDocument();
    expect(screen.queryByText(questions[0].content)).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "대화" })).not.toHaveAttribute(
      "inert",
    );
  });

  it("보여 줄 대화 없이 지난 대화를 열면 받는 동안 시작 전 안내 대신 스켈레톤을 보여준다 (SEARCH-15)", async () => {
    const { respond } = holdOtherConversationMessages();
    renderConversation(OTHER_CONVERSATION_PATH);

    expect(
      await screen.findByRole("status", { name: LOADING_LABEL }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: EMPTY_TITLE }),
    ).not.toBeInTheDocument();

    await respond();

    expect(await screen.findByText(OTHER_QUESTION)).toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: LOADING_LABEL }),
    ).not.toBeInTheDocument();
  });

  it("답변을 만드는 중인 대화는 메시지를 받는 동안에도 스켈레톤 대신 그 턴을 보여준다 (SEARCH-15, SEARCH-04)", async () => {
    holdOtherConversationMessages();
    const { accept } = streamAnswer({
      conversationId: null,
      question: "홈에서 보낸 질문",
      text: "흘러드는 답",
    });
    accept(Number(OTHER_CONVERSATION_ID));
    renderConversation(OTHER_CONVERSATION_PATH);

    expect(await screen.findByText("흘러드는 답")).toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: LOADING_LABEL }),
    ).not.toBeInTheDocument();
  });

  it("보던 대화에서 새 대화로 옮기면 보던 대화를 남기지 않고 시작 전 안내를 보여준다 (SEARCH-15)", async () => {
    const { router } = renderConversation();
    await screen.findByText(questions[0].content);

    await act(async () => {
      router.navigate(CHAT_PATH);
    });

    expect(
      screen.getByRole("heading", { name: EMPTY_TITLE }),
    ).toBeInTheDocument();
    expect(screen.queryByText(questions[0].content)).not.toBeInTheDocument();
  });

  it("메시지를 받지 못하면 불러오기 실패 안내를 보여주고, '다시 시도'로 그 대화를 다시 불러온다 (SEARCH-15)", async () => {
    let shouldFail = true;
    mockServer.use(
      http.get(MESSAGES_PATH, () =>
        shouldFail
          ? HttpResponse.json(null, { status: 500 })
          : HttpResponse.json(searchMessagesResponse),
      ),
    );
    renderConversation();

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(LOAD_FAILED_TEXT)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: EMPTY_TITLE }),
    ).not.toBeInTheDocument();

    shouldFail = false;
    await act(async () => {
      fireEvent.click(within(alert).getByRole("button", { name: "다시 시도" }));
    });

    expect(await screen.findByText(questions[0].content)).toBeInTheDocument();
    expect(screen.queryByText(LOAD_FAILED_TEXT)).not.toBeInTheDocument();
  });

  it("대화가 있으면 빈 화면 대신 질문을 순서대로 보여준다 (근거 없음)", async () => {
    renderConversation();

    const turns = await screen.findAllByRole("article");

    expect(
      screen.queryByRole("heading", { name: "무엇을 찾고 있나요?" }),
    ).not.toBeInTheDocument();

    expect(turns).toHaveLength(questions.length);
    turns.forEach((turn, index) => {
      expect(
        within(turn).getByText(questions[index].content),
      ).toBeInTheDocument();
    });
  });

  it("답변의 Markdown을 목록과 굵은 글로 그리고, 기호와 HTML을 그대로 드러내거나 실행하지 않는다", async () => {
    respondWithFirstAnswer({
      content:
        "이유를 정리했어요.\n\n- **영어 준비 부담:** 발표 때문이에요\n- [회의록](https://knot.team/doc)\n\n<img src=x onerror=alert(1)>",
    });
    renderConversation();

    const bold = await screen.findByText("영어 준비 부담:");
    const [turn] = screen.getAllByRole("article");

    expect(bold.tagName).toBe("STRONG");
    expect(within(turn).getAllByRole("listitem")).toHaveLength(2);
    expect(within(turn).queryByText(/\*\*/)).not.toBeInTheDocument();
    expect(within(turn).getByRole("link", { name: "회의록" })).toHaveAttribute("target", "_blank");
    expect(within(turn).getByRole("link", { name: "회의록" })).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
    expect(within(turn).getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(within(turn).queryByRole("img")).not.toBeInTheDocument();
  });

  it("받는 중에 닫는 기호가 아직 오지 않았어도 기호 대신 꾸민 글을 보여준다", async () => {
    const { accept } = streamAnswer({
      conversationId: Number(CONVERSATION_ID),
      question: "이어서 보낸 질문",
      text: "- **영어 준비",
    });
    accept(Number(CONVERSATION_ID));
    renderConversation();

    expect((await screen.findByText("영어 준비")).tagName).toBe("STRONG");
  });

  it("끝난 답변만 복사할 수 있고, 누르면 Markdown 그대로 복사한 뒤 「복사됨」으로 알린다", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    const { accept } = streamAnswer({
      conversationId: Number(CONVERSATION_ID),
      question: "이어서 보낸 질문",
      text: "흘러드는 답",
    });
    accept(Number(CONVERSATION_ID));
    renderConversation();
    await screen.findByText(questions[0].content);

    const copyButtons = screen.getAllByRole("button", { name: "복사" });
    // 받는 중인 마지막 턴에는 없어요
    expect(copyButtons).toHaveLength(answers.length);

    await act(async () => {
      fireEvent.click(copyButtons[0]);
    });

    expect(writeText).toHaveBeenCalledWith(answers[0].content);
    expect(screen.getByRole("button", { name: "복사됨" })).toBe(copyButtons[0]);
    // 버튼 글이 「복사」로 돌아올 때 다시 읽지 않도록, 버튼이 아니라 따로 둔 상태 문구로 알려요
    expect(screen.getByText("답변을 복사했어요")).toHaveAttribute("role", "status");
    expect(copyButtons[0].querySelector("[aria-live]")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("근거가 있는 답변 아래에만 '기록 N개에서 찾았어요' 버튼을 둔다 (SEARCH-R2)", async () => {
    renderConversation();

    const buttons = await screen.findAllByRole("button", {
      name: /에서 찾았어요$/,
    });

    expect(buttons.map((button) => button.textContent)).toEqual(
      answersWithEvidence.map(({ evidences }) =>
        evidenceButtonName(evidences.length),
      ),
    );
  });

  it("저장된 실패 답변은 미검증 글자 없이 안내와 할 수 있는 일을 보여주고, 낭독기에 새로 알리지 않는다 (SEARCH-R5)", async () => {
    respondWithFailedFirstAnswer();
    renderConversation();

    expect((await screen.findByText(FAILED_TEXT)).tagName).toBe("P");
    const [firstTurn] = screen.getAllByRole("article");
    expect(within(firstTurn).getByRole("button", { name: "다시 시도" })).toBeEnabled();
    expect(within(firstTurn).getByRole("button", { name: EDIT_BUTTON })).toBeEnabled();
    expect(within(firstTurn).queryByRole("button", { name: "복사" })).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(PARTIAL_ANSWER)).not.toBeInTheDocument();
  });

  it("다시 시도하면 그 자리에서 바로 진행 상태로 바뀌어 연달아 누를 수 없고, 받은 답변을 보여준다 (SEARCH-R5)", async () => {
    respondWithFailedFirstAnswer();
    const retries: string[] = [];
    mockServer.events.on("request:start", ({ request }) => {
      if (request.url.endsWith("/retry")) retries.push(request.url);
    });
    renderConversation();
    fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));

    expect(screen.queryByRole("button", { name: "다시 시도" })).not.toBeInTheDocument();
    const [firstTurn] = screen.getAllByRole("article");
    expect(
      await within(firstTurn).findByText(searchAnswerRetryStreamResponse.deltas.join("")),
    ).toBeInTheDocument();
    expect(retries).toHaveLength(1);
    mockServer.events.removeAllListeners();
  });

  it("다시 시도한 답변이 또 실패하면 다시 시도를 더 권하지 않고 질문을 고치게 한다", async () => {
    const { store, controller } = startAcceptedAnswer({
      retryOf: { questionMessageId: 1001, answerMessageId: 1002 },
    });
    store.fail(controller, new SearchAnswerFailedError(
        new SearchStreamFailedDto({
          answerMessageId: 1002,
          status: "FAILED",
          code: "ANSWER_GENERATION_FAILED",
        }),
      ));
    renderConversation();

    const alert = await screen.findByRole("alert");
    const turn = alert.closest("article")!;
    expect(within(turn).queryByRole("button", { name: "다시 시도" })).not.toBeInTheDocument();

    fireEvent.click(within(turn).getByRole("button", { name: EDIT_BUTTON }));
    expect(useSearchDraftStore.getState().draft).toBe("일반 질문");
  });

  it("다시 시도가 접수되지 않으면 이유를 토스트로 알리고 실패 안내로 돌아온다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    respondWithFailedFirstAnswer();
    mockServer.use(
      http.post(RETRY_PATH, () =>
        HttpResponse.json({ code: "ANSWER_ALREADY_IN_PROGRESS", message: "" }, { status: 409 }),
      ),
    );
    renderConversation();
    fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));

    expect(
      await screen.findByText(TOAST_MESSAGES.QUESTION_ANSWER_IN_PROGRESS.message),
    ).toBeInTheDocument();
    expect(screen.getByText(FAILED_TEXT)).toBeInTheDocument();
  });

  it("연결이 끊긴 답변은 새로 만들지 않고, 서버에 남은 답변에 다시 연결해 보여준다 (SEARCH-R8)", async () => {
    const { store, controller } = startAcceptedAnswer();
    store.applyEvent(controller, {
      event: "delta",
      data: new SearchStreamDeltaDto({ answerMessageId: 1002, text: PARTIAL_ANSWER }),
    });
    store.fail(controller, new Error("private-provider-error"));
    renderConversation();

    const alert = await screen.findByRole("alert");
    const turn = alert.closest("article")!;
    expect(alert).toHaveTextContent("연결이 끊겨");
    expect(screen.queryByText(PARTIAL_ANSWER)).not.toBeInTheDocument();
    expect(screen.queryByText("private-provider-error")).not.toBeInTheDocument();
    expect(within(turn).queryByRole("button", { name: "다시 시도" })).not.toBeInTheDocument();

    fireEvent.click(within(turn).getByRole("button", { name: "답변 다시 불러오기" }));

    const { content, deltas } = searchAnswerEventsStreamResponse;
    expect(await screen.findByText(content + deltas.join(""))).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("중지한 답변은 그때까지 받은 글과 중지했다는 안내를 보여준다 (SEARCH-R7)", async () => {
    const { store, controller } = startAcceptedAnswer();
    store.applyEvent(controller, {
      event: "delta",
      data: new SearchStreamDeltaDto({ answerMessageId: 1002, text: "중지 전 답" }),
    });
    store.settle(controller, "STOPPED");
    renderConversation();

    expect(await screen.findByText("중지 전 답")).toBeInTheDocument();
    expect(screen.getByText("답변을 중지했어요")).toBeInTheDocument();
  });

  it("새 질문을 보내면 그 질문을 화면 위쪽으로 올리고, 답변이 도착하는 동안에는 화면을 옮기지 않는다", async () => {
    const scrolled: { element: Element; block: unknown }[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element, options) {
      scrolled.push({ element: this, block: typeof options === "object" ? options.block : options });
    });
    renderConversation();
    await screen.findByText(questions[0].content);
    expect(scrolled).toEqual([]);

    let answer!: ReturnType<typeof streamAnswer>;
    act(() => {
      answer = streamAnswer({
        conversationId: Number(CONVERSATION_ID),
        question: "이어서 보낸 질문",
        text: "흘러드는 답",
      });
    });
    const turns = screen.getAllByRole("article");
    expect(scrolled).toEqual([{ element: turns[turns.length - 1], block: "start" }]);

    answer.accept(Number(CONVERSATION_ID));
    expect(screen.getByText("흘러드는 답")).toBeInTheDocument();
    expect(scrolled).toHaveLength(1);
  });

  it("마지막 답변의 끝이 화면 아래에 있을 때만 「최신 답변으로 이동」을 띄우고, 누르면 답변 끝으로 옮긴다", async () => {
    const callbacks: IntersectionObserverCallback[] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          callbacks.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
    /** 답변 끝이 화면 위 끝에서 `top`만큼 떨어져 있는 것으로 알려요. 보이는 높이는 600이에요 */
    const notifyEndAt = (top: number) =>
      act(() =>
        callbacks[callbacks.length - 1](
          [
            {
              isIntersecting: top >= 0 && top <= 600,
              boundingClientRect: { top },
              rootBounds: { bottom: 600 },
            } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        ),
      );
    renderConversation();
    await screen.findByText(questions[0].content);

    notifyEndAt(300);
    expect(screen.queryByRole("button", { name: JUMP_BUTTON })).not.toBeInTheDocument();

    notifyEndAt(900);
    fireEvent.click(screen.getByRole("button", { name: JUMP_BUTTON }));
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "end" }));

    notifyEndAt(500);
    expect(screen.queryByRole("button", { name: JUMP_BUTTON })).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("낭독기에는 답변 글이 아니라 머문 진행 단계와 도착만 알린다", async () => {
    const { store, controller } = startAcceptedAnswer();
    renderConversation();
    await screen.findByText(questions[0].content);
    /** 상태 문구가 읽어 준 순서 */
    const announced: string[] = [];
    const status = screen.getAllByRole("status").slice(-1)[0];
    const observer = new MutationObserver(() => {
      if (status.textContent) announced.push(status.textContent);
    });
    observer.observe(status, { childList: true, characterData: true, subtree: true });

    act(() =>
      store.applyEvent(controller, {
        event: "progress",
        data: new SearchStreamProgressDto({ stage: "GENERATING" }),
      }),
    );
    await waitFor(() => expect(status).toHaveTextContent(GENERATING_TEXT), { timeout: 2000 });

    act(() =>
      store.applyEvent(controller, {
        event: "delta",
        data: new SearchStreamDeltaDto({ answerMessageId: 1002, text: "흘러드는 답" }),
      }),
    );
    expect((await screen.findByText("흘러드는 답")).closest("[aria-live], [role='status']")).toBeNull();

    act(() => store.settle(controller, "COMPLETED"));
    await waitFor(() => expect(announced).toEqual([GENERATING_TEXT, "답변이 도착했어요"]));
    observer.disconnect();
  });

  it("다른 화면에 다녀와 이미 끝난 답변은 새로 도착한 것처럼 알리지 않는다", async () => {
    const { store, controller } = startAcceptedAnswer();
    store.settle(controller, "COMPLETED");
    renderConversation();
    await screen.findByText(questions[0].content);

    expect(screen.queryByText("답변이 도착했어요")).not.toBeInTheDocument();
  });

  it("튜토리얼 예시 답변도 쓰는 동안에는 낭독기에 읽어 주지 않고, 다 쓰면 도착만 알린다", async () => {
    renderConversation();
    act(() => useSearchTutorialStore.setState({ step: 3 }));
    const { answer } = SEARCH_TUTORIAL_MOCK_CONVERSATION;
    const status = screen.getByRole("status");

    expect(status).toBeEmptyDOMElement();
    const paragraph = await screen.findByText(
      answer,
      { normalizer: (text) => text },
      { timeout: 8000 },
    );
    expect(paragraph.closest("[aria-live], [role='status']")).toBeNull();
    expect(status).toHaveTextContent("답변이 도착했어요");
    act(() => useSearchTutorialStore.setState({ step: null }));
  }, 10_000);

  describe("답변 끝 따라가기", () => {
    /** 답변 끝이 화면 아래에 있는 채로 받는 중인 답변을 그리고, 이동 버튼을 눌러 따라가게 해요 */
    const followStreamingAnswer = async ({ pressWith }: { pressWith: "mouse" | "keyboard" }) => {
      vi.stubGlobal(
        "IntersectionObserver",
        class {
          constructor(private callback: IntersectionObserverCallback) {}
          observe() {
            this.callback(
              [
                {
                  isIntersecting: false,
                  boundingClientRect: { top: 900 },
                  rootBounds: { bottom: 600 },
                } as IntersectionObserverEntry,
              ],
              {} as IntersectionObserver,
            );
          }
          disconnect() {}
        },
      );
      const { store, controller } = startAcceptedAnswer();
      const sendText = (text: string) =>
        act(() =>
          store.applyEvent(controller, {
            event: "delta",
            data: new SearchStreamDeltaDto({ answerMessageId: 1002, text }),
          }),
        );
      sendText("받은 글");
      renderConversation();
      await screen.findByText(questions[0].content);
      await screen.findByText("받은 글");

      const button = await screen.findByRole("button", { name: JUMP_BUTTON });
      if (pressWith === "keyboard") button.focus();
      const isFocusMovable = fireEvent.mouseDown(button);
      fireEvent.click(button);

      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
      const root = screen.getByRole("main");
      /** 본문의 높이와 위치를 바꾸고 스크롤됐다고 알려요. 보이는 높이는 600이에요 */
      const scrollTo = ({ scrollTop, scrollHeight }: { scrollTop: number; scrollHeight: number }) => {
        Object.defineProperties(root, {
          clientHeight: { value: 600, configurable: true },
          scrollHeight: { value: scrollHeight, configurable: true },
          scrollTop: { value: scrollTop, configurable: true, writable: true },
        });
        fireEvent.scroll(root);
      };
      scrollTo({ scrollTop: 1400, scrollHeight: 2000 });

      return { sendText, scrollTo, scrollIntoView, isFocusMovable };
    };

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("본문이 짧아져 바닥까지 끌려 내려온 것은 위로 스크롤한 것으로 보지 않고 계속 따라간다", async () => {
      const { sendText, scrollTo, scrollIntoView } = await followStreamingAnswer({ pressWith: "mouse" });

      scrollTo({ scrollTop: 1379, scrollHeight: 1979 });
      sendText(" 더 온 글");
      await screen.findByText("받은 글 더 온 글");

      expect(scrollIntoView).toHaveBeenCalledWith({ block: "end" });
    });

    it("위로 스크롤하면 바로 멈추고 더 따라가지 않는다", async () => {
      const { sendText, scrollTo, scrollIntoView } = await followStreamingAnswer({ pressWith: "mouse" });

      scrollTo({ scrollTop: 1300, scrollHeight: 2000 });
      sendText(" 더 온 글");
      await screen.findByText("받은 글 더 온 글");

      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it("이동 버튼을 마우스로 누르면 포커스를 가져오지 않고, 키보드로 누르면 그 답변으로 옮긴다", async () => {
      const { isFocusMovable } = await followStreamingAnswer({ pressWith: "keyboard" });
      const turns = screen.getAllByRole("article");

      // mousedown의 기본 동작을 막아 입력창의 포커스가 그대로예요
      expect(isFocusMovable).toBe(false);
      expect(turns[turns.length - 1]).toHaveFocus();
    });
  });

  it("'기록 N개에서 찾았어요'를 누르면 그 답변의 찾은 기록을 연다 (SEARCH-R2)", async () => {
    const { router } = renderConversation();
    const [, answer] = answersWithEvidence;
    const button = await screen.findByRole("button", {
      name: evidenceButtonName(answer.evidences.length),
    });

    expect(button).toHaveAttribute("aria-pressed", "false");

    await act(async () => {
      fireEvent.click(button);
    });

    expect(router.state.location.search).toBe(`?messageId=${answer.id}`);
    expect(button).toHaveAttribute("aria-pressed", "true");
  });

  it("다른 답변의 버튼을 누르면 찾은 기록이 그 답변으로 바뀐다 (SEARCH-R2)", async () => {
    const { router } = renderConversation();
    const [firstAnswer, secondAnswer] = answersWithEvidence;
    const firstButton = await screen.findByRole("button", {
      name: evidenceButtonName(firstAnswer.evidences.length),
    });
    const secondButton = screen.getByRole("button", {
      name: evidenceButtonName(secondAnswer.evidences.length),
    });

    await act(async () => {
      fireEvent.click(firstButton);
    });
    await act(async () => {
      fireEvent.click(secondButton);
    });

    expect(router.state.location.search).toBe(`?messageId=${secondAnswer.id}`);
    expect(firstButton).toHaveAttribute("aria-pressed", "false");
    expect(secondButton).toHaveAttribute("aria-pressed", "true");
  });
});
