import { stopSearchAnswerApi } from "@api/fetch/api/v1/workspaces/[workspaceId]/search/conversations/[conversationId]/answers/[answerId]/stop";
import { useMutation } from "@tanstack/react-query";

/**
 * 만들고 있는 탐색 답변을 서버에서 중지하는 뮤테이션 훅(SEARCH-R7).
 *
 * 받고 있던 스트림을 끊고 메시지를 다시 조회하는 일은 `useSearchAnswerControl`이 해요.
 */
const useStopSearchAnswerMutation = () => {
  return useMutation({
    mutationFn: stopSearchAnswerApi,
  });
};

export default useStopSearchAnswerMutation;
