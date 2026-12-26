import styled from "@emotion/styled";
import Button from "@primitives/ui/Button";

import { useAnswerRecovery } from "../model/useAnswerRecovery";
import type { SearchTurnLive } from "../types/searchTurn";
import { type AnswerRecovery, getAnswerFailure } from "../utils/getAnswerFailure";

interface AnswerFailureProps {
  question: string;
  questionId: number;
  answerId: number;
  live: SearchTurnLive | null;
}

const RECOVERY_LABEL = {
  reconnect: "답변 다시 불러오기",
  retry: "다시 시도",
  edit: "질문 고쳐서 다시 묻기",
} as const satisfies Record<AnswerRecovery, string>;

/**
 * 답변 자리에 두는 실패 안내와, 그 실패에서 통하는 행동 버튼.
 *
 * 방금 실패한 답변만 낭독기에 바로 알려요. 지난 대화의 실패까지 알리면 대화를 열 때마다 끼어들어요.
 */
export default function AnswerFailure({
  question,
  questionId,
  answerId,
  live,
}: AnswerFailureProps) {
  const { isAnswerPending, reconnect, retry, editQuestion } = useAnswerRecovery({
    question,
    questionId,
    answerId,
  });
  const { message, recoveries } = getAnswerFailure(live);

  const handleRecover = { reconnect, retry, edit: editQuestion } satisfies Record<
    AnswerRecovery,
    () => void
  >;

  return (
    <Container>
      <Message {...(live && { role: "alert", "aria-live": "assertive" })}>{message}</Message>

      {recoveries.length > 0 && (
        <Actions>
          {recoveries.map((recovery) => (
            <Button
              key={recovery}
              type="button"
              size="sm"
              variant="outline"
              // 질문을 입력창에 옮기는 일은 다른 답변을 받는 중에도 할 수 있어요
              disabled={isAnswerPending && recovery !== "edit"}
              onClick={handleRecover[recovery]}
            >
              {RECOVERY_LABEL[recovery]}
            </Button>
          ))}
        </Actions>
      )}
    </Container>
  );
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem; /* 12px */
`;

const Message = styled.p`
  overflow-wrap: anywhere;
  ${({ theme }) => theme.text.body01};
  color: ${({ theme }) => theme.neutral[900]};
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem; /* 8px */
`;
