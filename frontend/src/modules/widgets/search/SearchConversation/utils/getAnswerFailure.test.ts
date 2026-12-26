import { describe, expect, it } from "vitest";

import type { SearchTurnLive } from "../types/searchTurn";
import { getAnswerFailure } from "./getAnswerFailure";

const live = (overrides: Partial<SearchTurnLive>): SearchTurnLive => ({
  stage: null,
  failedCode: null,
  isRetry: false,
  ...overrides,
});

describe("getAnswerFailure", () => {
  it.each([
    ["연결이 끊긴 답변은 다시 연결만", live({}), ["reconnect"]],
    ["다시 시도하다 연결이 끊긴 답변도 다시 연결만", live({ isRetry: true }), ["reconnect"]],
    ["볼 권한이 없는 답변은 아무것도", live({ failedCode: "SEARCH_ACCESS_DENIED" }), []],
    ["너무 오래 걸린 답변은 질문 고치기를 먼저", live({ failedCode: "ANSWER_GENERATION_TIMEOUT" }), ["edit", "retry"]],
    ["만들지 못한 답변은 다시 시도를 먼저", live({ failedCode: "ANSWER_GENERATION_FAILED" }), ["retry", "edit"]],
    ["다시 시도해도 실패한 답변은 질문 고치기만", live({ failedCode: "ANSWER_GENERATION_FAILED", isRetry: true }), ["edit"]],
    ["이유를 모르는 저장된 답변은 다시 시도를 먼저", null, ["retry", "edit"]],
  ])("%s 권한다", (_, turnLive, recoveries) => {
    expect(getAnswerFailure(turnLive).recoveries).toEqual(recoveries);
  });
});
