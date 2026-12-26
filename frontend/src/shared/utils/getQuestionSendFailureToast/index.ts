import {
  HTTP_ERROR_TYPE,
  type HttpErrorType,
  isHttpError,
  toHttpErrorType,
} from "@api/httpClient/error";
import { SseRequestError } from "@api/sse/requestSseStream";
import { TOAST_MESSAGES } from "@constants/toastMessages";

/** 이미 답변이 끝난 질문을 다시 시도했을 때의 서버 오류 코드 */
const ANSWER_NOT_FAILED_CODE = "ANSWER_NOT_FAILED";

/** 다시 보내면 될 수 있는 실패(429, 5xx, 그 밖의 4xx)는 여기에 두지 않고 기본 안내를 써요 */
const TOAST_BY_TYPE: Partial<
  Record<HttpErrorType, (typeof TOAST_MESSAGES)[keyof typeof TOAST_MESSAGES]>
> = {
  [HTTP_ERROR_TYPE.network]: TOAST_MESSAGES.QUESTION_SEND_OFFLINE,
  [HTTP_ERROR_TYPE.badRequest]: TOAST_MESSAGES.QUESTION_REJECTED,
  [HTTP_ERROR_TYPE.unauthorized]: TOAST_MESSAGES.QUESTION_LOGIN_REQUIRED,
  [HTTP_ERROR_TYPE.forbidden]: TOAST_MESSAGES.QUESTION_ACCESS_DENIED,
  [HTTP_ERROR_TYPE.notFound]: TOAST_MESSAGES.QUESTION_CONVERSATION_NOT_FOUND,
  [HTTP_ERROR_TYPE.conflict]: TOAST_MESSAGES.QUESTION_ANSWER_IN_PROGRESS,
};

const getErrorType = (error: unknown) => {
  if (error instanceof SseRequestError) return toHttpErrorType(error.status);
  // CSRF 토큰은 httpClient로 받아서, 그 요청이 실패하면 httpClient의 오류로 와요
  if (isHttpError(error)) return error.type;

  // 질문은 네이티브 fetch로 보내서, 서버에 닿지 못하면 TypeError가 와요
  return error instanceof TypeError ? HTTP_ERROR_TYPE.network : null;
};

/**
 * 질문이 접수되기 전에 실패한 이유에 맞는 토스트를 골라요.
 *
 * 그대로 다시 보내도 될 수 있는 실패(연결 끊김, 서버 오류)와 질문이나 상황을 바꿔야 하는 실패(4xx)를 나눠,
 * 될 리 없는 요청을 되풀이하지 않게 해요.
 *
 * @example
 * show(getQuestionSendFailureToast(acceptError));
 */
export const getQuestionSendFailureToast = (error: unknown) => {
  if (error instanceof SseRequestError && error.code === ANSWER_NOT_FAILED_CODE) {
    return TOAST_MESSAGES.QUESTION_ALREADY_ANSWERED;
  }

  const type = getErrorType(error);

  return (type && TOAST_BY_TYPE[type]) ?? TOAST_MESSAGES.QUESTION_SEND_FAILED;
};
