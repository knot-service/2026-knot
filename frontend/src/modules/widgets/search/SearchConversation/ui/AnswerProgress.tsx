import styled from "@emotion/styled";
import Spinner from "@primitives/ui/Spinner";

import type { SearchTurnLive } from "../types/searchTurn";

interface AnswerProgressProps {
  /** 서버가 질문을 받았는지 */
  isAccepted: boolean;
  /** 서버가 알려 준 단계. 아직 듣지 못했으면 `null`이에요 */
  stage: SearchTurnLive["stage"];
}

const getProgressText = ({ isAccepted, stage }: AnswerProgressProps) => {
  if (!isAccepted) return "질문을 보내고 있어요";

  return stage === "GENERATING"
    ? "근거를 정리해 답변을 쓰고 있어요"
    : "관련 기록을 찾고 있어요";
};

/**
 * 답변 글이 오기 전까지 답변 자리에서 지금 무엇을 하고 있는지 알려 주는 표시.
 *
 * 시간이 지나면 바꾸는 문구가 아니라 서버가 보내는 단계(`progress`)를 그대로 옮겨요.
 */
export default function AnswerProgress(props: AnswerProgressProps) {
  return (
    <Container>
      <Spinner size="1rem" aria-hidden="true" />
      <Text>{getProgressText(props)}</Text>
    </Container>
  );
}

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem; /* 8px */
  color: ${({ theme }) => theme.neutral[500]};
`;

const Text = styled.p`
  ${({ theme }) => theme.text.body01};
  color: ${({ theme }) => theme.neutral[600]};
`;
