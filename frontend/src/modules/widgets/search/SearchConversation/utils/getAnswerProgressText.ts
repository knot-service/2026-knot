import type { SearchTurnLive } from "../types/searchTurn";

interface GetAnswerProgressTextParams {
  /** 서버가 질문을 받았는지 */
  isAccepted: boolean;
  /** 서버가 알려 준 단계. 아직 듣지 못했으면 `null`이에요 */
  stage: SearchTurnLive["stage"];
}

/**
 * 답변을 기다리는 동안 보여주고 읽어 줄 문구를 돌려줘요. 시간이 아니라 서버가 보내는 단계(`progress`)를 따라요.
 *
 * @example
 * getAnswerProgressText({ isAccepted: true, stage: "GENERATING" }); // "근거를 정리해 답변을 쓰고 있어요"
 */
export const getAnswerProgressText = ({ isAccepted, stage }: GetAnswerProgressTextParams) => {
  if (!isAccepted) return "질문을 보내고 있어요";

  return stage === "GENERATING"
    ? "근거를 정리해 답변을 쓰고 있어요"
    : "관련 기록을 찾고 있어요";
};
