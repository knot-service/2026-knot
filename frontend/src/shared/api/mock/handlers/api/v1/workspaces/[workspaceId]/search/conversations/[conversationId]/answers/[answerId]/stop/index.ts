import { http, HttpResponse } from "msw";

import { searchAnswerStopResponse } from "@api/mock/responses/search";

// 경로 파라미터가 있어 fetch 상수 대신 패턴을 직접 적어요
export const workspaceSearchAnswerStopHandlers = [
  http.post(
    "*/api/v1/workspaces/:workspaceId/search/conversations/:conversationId/answers/:answerId/stop",
    // 실제 서버처럼 중지한 답변의 ID로 답해요
    ({ params }) =>
      HttpResponse.json({
        ...searchAnswerStopResponse,
        answerId: Number(params.answerId),
      }),
  ),
];
