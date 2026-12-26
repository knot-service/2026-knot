import { SEARCH_MARKDOWN_ANSWER, searchAnswerStreamResponse, searchGeneralAnswerStreamResponse, searchMessagesResponse } from "@api/mock/responses/search";
import { toSearchAnswerStreamResponse } from "@api/mock/handlers/api/v1/workspaces/[workspaceId]/search/conversations";
import { http, HttpResponse } from "msw";

const STORAGE_KEY = "knot.mock.searchChat";
const readScenario = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};
interface FrameParams { event: string; data: object; }
const frame = ({ event, data }: FrameParams) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
const stream = (body: string) => new HttpResponse(body, {
  headers: { "Content-Type": "text/event-stream" },
});
/** 단계 안내를 눈으로 볼 수 있게 같은 단계를 되풀이해 보내요. 프레임 간격이 80ms라 단계마다 1초쯤 머물러요 */
const MARKDOWN_STAGES = [...Array(12).fill("SEARCHING"), ...Array(12).fill("GENERATING")];
const toMarkdownStream = (conversationId: number) =>
  toSearchAnswerStreamResponse({
    ...searchAnswerStreamResponse,
    conversationId,
    stages: MARKDOWN_STAGES,
    deltas: SEARCH_MARKDOWN_ANSWER.match(/[\s\S]{1,9}/g) ?? [],
  });
const PARTIAL = "검증되지 않은 임시 답변";

/** 브라우저 QA에서만 정상 대화, 긴 Markdown 답변, 이전 실패, 접수 오류와 연결 끊김을 재현해요. */
export const searchChatHandlers = [
  http.post("*/api/v1/workspaces/:workspaceId/search/conversations", () => {
    const scenario = readScenario();
    if (scenario === "preaccept") return new HttpResponse(null, { status: 503 });
    if (scenario === "general") return toSearchAnswerStreamResponse(searchGeneralAnswerStreamResponse);
    if (scenario === "markdown") return toMarkdownStream(searchAnswerStreamResponse.conversationId);
    if (scenario !== "failed" && scenario !== "disconnected" && scenario !== "resume500") return;
    const { conversationId, questionMessageId, answerMessageId } = searchAnswerStreamResponse;
    return stream(
      frame({ event: "accepted", data: { conversationId, questionMessageId, answerMessageId } }) +
      frame({ event: "delta", data: { answerMessageId, text: PARTIAL } }) +
      (scenario === "failed" ? frame({ event: "failed", data: { answerMessageId, status: "FAILED", code: "ANSWER_GENERATION_FAILED" } }) : ""),
    );
  }),
  http.get("*/api/v1/workspaces/:workspaceId/search/conversations/:conversationId/messages", ({ params }) => {
    const scenario = readScenario();
    // 첫 질문으로 시작한 대화에는 그 질문만 있어요. 받은 답변은 화면이 들고 있어요
    const isNewConversation = Number(params.conversationId) === searchAnswerStreamResponse.conversationId;
    if (scenario === "general" || (scenario === "markdown" && isNewConversation)) return HttpResponse.json({
      ...searchMessagesResponse, conversationId: Number(params.conversationId), items: [],
    });
    if (!["legacy", "failed", "disconnected", "resume500", "recovered"].includes(scenario ?? "")) return;
    const [question, answer] = searchMessagesResponse.items;
    const { questionMessageId, answerMessageId } = searchAnswerStreamResponse;
    return HttpResponse.json({
      ...searchMessagesResponse,
      conversationId: Number(params.conversationId),
      items: [
        { ...question, id: questionMessageId },
        { ...answer, id: answerMessageId, status: ["disconnected", "resume500"].includes(scenario ?? "") ? "STREAMING" : "FAILED", content: PARTIAL, evidences: [] },
      ],
    });
  }),
  http.post("*/api/v1/workspaces/:workspaceId/search/conversations/:conversationId/questions", ({ params }) => {
    if (readScenario() === "markdown") return toMarkdownStream(Number(params.conversationId));
    if (["disconnected", "resume500"].includes(readScenario() ?? "")) localStorage.setItem(STORAGE_KEY, "recovered");
    // The default handler returns the follow-up answer; subsequent reads no longer report an active old execution.
  }),
  http.get("*/api/v1/workspaces/:workspaceId/search/conversations/:conversationId/answers/:answerId/events", ({ params }) => {
    if (readScenario() === "resume500") return new HttpResponse(null, { status: 503 });
    if (readScenario() !== "disconnected") return;
    return stream(frame({ event: "snapshot", data: { answerId: Number(params.answerId), status: "STREAMING", content: PARTIAL } }));
  }),
];
