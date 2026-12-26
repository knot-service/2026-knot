import type { SearchTurnLive } from "../types/searchTurn";

/**
 * 실패한 답변에서 할 수 있는 일.
 *
 * - `reconnect`: 서버에 남아 있는 답변에 다시 연결해요
 * - `retry`: 같은 질문으로 답변을 다시 만들어요
 * - `edit`: 질문을 고쳐서 물어요
 */
export type AnswerRecovery = "reconnect" | "retry" | "edit";

interface AnswerFailure {
  message: string;
  /** 보여 줄 순서대로예요 */
  recoveries: AnswerRecovery[];
}

const DEFAULT_MESSAGE =
  "지금은 답변을 정리하기 어려워요. 질문을 조금 더 구체적으로 이어서 해주시면 도와드릴게요.";

/**
 * 답변이 실패한 이유에 맞는 안내와, 그 이유에서 통하는 행동을 골라요.
 *
 * 다시 시도해도 실패할 답변에는 다시 시도를 권하지 않아요. 볼 권한이 없으면 아무 행동도 권하지 않고,
 * 이미 한 번 다시 시도했으면 질문을 고치게 해요.
 * 저장된 메시지에는 실패 이유가 없어서(`live`가 `null`) 기본 안내를 써요.
 *
 * @example
 * getAnswerFailure({ stage: null, failedCode: null, isRetry: false });
 * // { message: "연결이 끊겨 …", recoveries: ["reconnect"] }
 */
export const getAnswerFailure = (live: SearchTurnLive | null): AnswerFailure => {
  if (live && live.failedCode === null) {
    return {
      message: "연결이 끊겨 답변을 끝까지 받지 못했어요. 인터넷 연결을 확인하고 다시 불러와 주세요.",
      recoveries: ["reconnect"],
    };
  }

  if (live?.failedCode === "SEARCH_ACCESS_DENIED") {
    return {
      message: "이 워크스페이스의 기록을 볼 수 없어 답변하지 못했어요. 참여 중인지 확인해 주세요.",
      recoveries: [],
    };
  }

  if (live?.isRetry) {
    return {
      message: "다시 시도해도 답변을 만들지 못했어요. 질문을 바꿔서 물어봐 주세요.",
      recoveries: ["edit"],
    };
  }

  if (live?.failedCode === "ANSWER_GENERATION_TIMEOUT") {
    return {
      message: "답변을 만드는 데 시간이 너무 오래 걸렸어요. 주제나 기간을 좁혀서 물어봐 주세요.",
      recoveries: ["edit", "retry"],
    };
  }

  return { message: DEFAULT_MESSAGE, recoveries: ["retry", "edit"] };
};
