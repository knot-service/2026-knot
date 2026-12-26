import useConversationId from "@hooks/domain/search/useConversationId";
import useSearchAnswerControl from "@hooks/domain/search/useSearchAnswerControl";
import useSearchAnswerStatus from "@hooks/domain/search/useSearchAnswerStatus";
import { useToast } from "@provider/context/toastContext";
import { useSearchDraftStore } from "@store/searchDraftStore";
import { getQuestionSendFailureToast } from "@utils/getQuestionSendFailureToast";
import { useParams } from "react-router";

interface UseAnswerRecoveryParams {
  question: string;
  questionId: number;
  answerId: number;
}

/**
 * 실패한 답변 하나를 되살리는 동작을 모아요.
 *
 * - `reconnect`: 연결만 끊긴 답변에 다시 연결해요. 서버에는 답변이 남아 있어 새로 만들게 하면 거절돼요(409).
 * - `retry`: 만들지 못한 답변을 같은 질문으로 다시 만들어요. 접수되지 않으면 이유를 토스트로 알려요.
 * - `editQuestion`: 질문을 독 입력창에 채워 고쳐 물을 수 있게 해요.
 *
 * 다시 연결하거나 다시 만들기 시작하면 그 턴이 바로 진행 상태로 바뀌어 연달아 누를 수 없어요.
 */
export const useAnswerRecovery = ({
  question,
  questionId,
  answerId,
}: UseAnswerRecoveryParams) => {
  const { workspaceId } = useParams();
  const { conversationId } = useConversationId();
  const { retryAnswer, resumeAnswer } = useSearchAnswerControl();
  const { isAnswerPending } = useSearchAnswerStatus();
  const fillDraft = useSearchDraftStore((state) => state.fill);
  const { show } = useToast();

  const reconnect = () => {
    if (conversationId === undefined) return;

    resumeAnswer({
      workspaceId: Number(workspaceId),
      conversationId,
      question,
      questionMessageId: questionId,
      answerMessageId: answerId,
      text: "",
    });
  };

  const retry = async () => {
    if (conversationId === undefined) return;

    const { isAcceptFailed, acceptError } = await retryAnswer({
      workspaceId: Number(workspaceId),
      conversationId,
      question,
      questionMessageId: questionId,
      answerMessageId: answerId,
    });

    if (isAcceptFailed) show(getQuestionSendFailureToast(acceptError));
  };

  return {
    /** 다른 답변을 받는 중. 답변은 한 번에 하나만 받아요 */
    isAnswerPending,
    reconnect,
    retry,
    editQuestion: () => fillDraft(question),
  };
};
