import { PostSearchAnswerStopResponseDto } from "@api/dto/search";
import { HTTP_ERROR_TYPE, isHttpError } from "@api/httpClient/error";
import { searchAnswerStopResponse } from "@api/mock/responses/search";
import { mockServer } from "@api/mock/server";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { stopSearchAnswerApi, WORKSPACE_SEARCH_ANSWER_STOP_API_PATH } from ".";

const STOP_PATH = `*${WORKSPACE_SEARCH_ANSWER_STOP_API_PATH(1, 10, 2)}`;

describe("stopSearchAnswerApi", () => {
  it("경로의 답변을 본문 없이 중지하고 중지된 답변을 돌려준다", async () => {
    const bodies: string[] = [];
    mockServer.use(
      http.post(STOP_PATH, async ({ request }) => {
        bodies.push(await request.text());

        return HttpResponse.json({ ...searchAnswerStopResponse, answerId: 2 });
      }),
    );

    const response = await stopSearchAnswerApi({
      workspaceId: 1,
      conversationId: 10,
      answerId: 2,
    });

    expect(response).toEqual(
      new PostSearchAnswerStopResponseDto({ ...searchAnswerStopResponse, answerId: 2 }),
    );
    expect(bodies).toEqual([""]);
  });

  it("이미 끝난 답변이면 conflict로 실패한다", async () => {
    mockServer.use(
      http.post(STOP_PATH, () =>
        HttpResponse.json({ code: "ANSWER_NOT_RUNNING" }, { status: 409 }),
      ),
    );

    const error = await stopSearchAnswerApi({
      workspaceId: 1,
      conversationId: 10,
      answerId: 2,
    }).catch((caught: unknown) => caught);

    expect(isHttpError(error, HTTP_ERROR_TYPE.conflict)).toBe(true);
  });
});
