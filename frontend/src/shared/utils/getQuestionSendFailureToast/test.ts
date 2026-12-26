import { createHttpError, HTTP_ERROR_TYPE } from "@api/httpClient/error";
import { SseRequestError } from "@api/sse/requestSseStream";
import { TOAST_MESSAGES } from "@constants/toastMessages";
import { describe, expect, it } from "vitest";

import { getQuestionSendFailureToast } from ".";

interface ToSseErrorParams {
  status: number;
  code?: string;
}

const toSseError = ({ status, code = "UNKNOWN" }: ToSseErrorParams) =>
  new SseRequestError({ status, code, message: "" });

describe("getQuestionSendFailureToast", () => {
  it.each([
    [400, TOAST_MESSAGES.QUESTION_REJECTED],
    [401, TOAST_MESSAGES.QUESTION_LOGIN_REQUIRED],
    [403, TOAST_MESSAGES.QUESTION_ACCESS_DENIED],
    [404, TOAST_MESSAGES.QUESTION_CONVERSATION_NOT_FOUND],
    [409, TOAST_MESSAGES.QUESTION_ANSWER_IN_PROGRESS],
    [429, TOAST_MESSAGES.QUESTION_SEND_FAILED],
    [503, TOAST_MESSAGES.QUESTION_SEND_FAILED],
  ])("서버가 %i로 답하면 그 이유에 맞는 안내를 고른다", (status, toast) => {
    expect(getQuestionSendFailureToast(toSseError({ status }))).toBe(toast);
  });

  it("이미 끝난 답변을 다시 시도했으면 저장된 답변이 있다고 알린다", () => {
    expect(
      getQuestionSendFailureToast(toSseError({ status: 409, code: "ANSWER_NOT_FAILED" })),
    ).toBe(TOAST_MESSAGES.QUESTION_ALREADY_ANSWERED);
  });

  it("서버에 닿지 못했으면 연결을 확인하라고 알린다", () => {
    expect(getQuestionSendFailureToast(new TypeError("Failed to fetch"))).toBe(
      TOAST_MESSAGES.QUESTION_SEND_OFFLINE,
    );
    expect(
      getQuestionSendFailureToast(createHttpError({ type: HTTP_ERROR_TYPE.network })),
    ).toBe(TOAST_MESSAGES.QUESTION_SEND_OFFLINE);
  });

  it("이유를 모르는 오류는 기본 안내를 고른다", () => {
    expect(getQuestionSendFailureToast(new Error("알 수 없음"))).toBe(
      TOAST_MESSAGES.QUESTION_SEND_FAILED,
    );
  });
});
