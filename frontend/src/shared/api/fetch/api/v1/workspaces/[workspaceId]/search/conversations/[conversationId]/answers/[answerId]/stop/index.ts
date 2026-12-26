import {
  PostSearchAnswerStopResponseDto,
  type PostSearchAnswerStopResponseRaw,
} from "@api/dto/search";
import { httpClient } from "@api/httpClient";

export const WORKSPACE_SEARCH_ANSWER_STOP_API_PATH = (
  workspaceId: number,
  conversationId: number,
  answerId: number,
) =>
  `/api/v1/workspaces/${workspaceId}/search/conversations/${conversationId}/answers/${answerId}/stop`;

interface StopSearchAnswerApiParams {
  workspaceId: number;
  conversationId: number;
  /** 중지할 답변 메시지 ID */
  answerId: number;
}

/**
 * @description 만들고 있는 탐색 답변을 중지합니다. 스트림을 끊는 것과 달리 서버의 생성까지 멈춰요
 * @param params - 워크스페이스 ID, 탐색 대화 ID, 답변 메시지 ID
 * @returns 중지한 답변 ID, 상태, 그때까지 저장된 본문. 이미 끝난 답변이면 409(`ANSWER_NOT_RUNNING`)로 실패해요
 * @example
 * const { status } = await stopSearchAnswerApi({ workspaceId: 1, conversationId: 10, answerId: 2 });
 */
export const stopSearchAnswerApi = async ({
  workspaceId,
  conversationId,
  answerId,
}: StopSearchAnswerApiParams) => {
  const response = await httpClient<PostSearchAnswerStopResponseRaw>({
    method: "post",
    url: WORKSPACE_SEARCH_ANSWER_STOP_API_PATH(
      workspaceId,
      conversationId,
      answerId,
    ),
  });

  return new PostSearchAnswerStopResponseDto(response.data);
};
