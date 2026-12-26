import useRecentDocumentsQuery from "@api/queries/useRecentDocumentsQuery";
import useSearchAnswerControl from "@hooks/domain/search/useSearchAnswerControl";
import useSearchAnswerStatus from "@hooks/domain/search/useSearchAnswerStatus";
import { useToast } from "@provider/context/toastContext";
import { useSearchDraftStore } from "@store/searchDraftStore";
import { getQuestionSendFailureToast } from "@utils/getQuestionSendFailureToast";
import { useParams } from "react-router";

/** 최근 문서로 만드는 추천 질문 수 */
const DOCUMENT_QUESTION_COUNT = 2;

/**
 * 빈 대화의 추천 질문을 만들고, 누르면 새 대화의 첫 질문으로 바로 보내요.
 *
 * 최근 문서는 탐색 튜토리얼이 레이아웃에서 이미 조회한 것(같은 쿼리 키)을 함께 써서 요청이 늘지 않아요.
 * 문서가 없거나 받지 못했으면 문서 질문만 빠져요.
 * 접수되지 않으면 독에서 보냈을 때처럼 질문을 입력창에 돌려주고 이유를 토스트로 알려요(SEARCH-R4).
 */
export const useSuggestedQuestions = () => {
  const { workspaceId } = useParams();
  const { data, isPending } = useRecentDocumentsQuery({ workspaceId: Number(workspaceId) });
  const { sendQuestion } = useSearchAnswerControl();
  const { isAnswerPending } = useSearchAnswerStatus();
  const fillDraft = useSearchDraftStore((state) => state.fill);
  const { show } = useToast();

  const documentQuestions = (data?.items ?? [])
    .slice(0, DOCUMENT_QUESTION_COUNT)
    .map(({ id, title }) => ({ id, question: `「${title}」 문서 요약해 줘` }));

  const ask = async (question: string) => {
    const { isAcceptFailed, acceptError } = await sendQuestion({
      workspaceId: Number(workspaceId),
      conversationId: undefined,
      content: question,
      entry: "suggestion",
    });
    if (!isAcceptFailed) return;

    fillDraft(question);
    show(getQuestionSendFailureToast(acceptError));
  };

  return { documentQuestions, isDocumentPending: isPending, isAnswerPending, ask };
};
