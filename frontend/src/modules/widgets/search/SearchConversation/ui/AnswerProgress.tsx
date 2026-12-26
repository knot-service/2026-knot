import styled from "@emotion/styled";
import Spinner from "@primitives/ui/Spinner";

import type { SearchTurnLive } from "../types/searchTurn";
import { getAnswerProgressText } from "../utils/getAnswerProgressText";

interface AnswerProgressProps {
  /** 서버가 질문을 받았는지 */
  isAccepted: boolean;
  /** 서버가 알려 준 단계. 아직 듣지 못했으면 `null`이에요 */
  stage: SearchTurnLive["stage"];
}

/**
 * 답변 글이 오기 전까지 답변 자리에서 지금 무엇을 하고 있는지 알려 주는 표시.
 *
 * 낭독기에는 이 문구가 아니라 대화 칸의 상태 문구가 알려요(`useAnswerAnnouncement`).
 */
export default function AnswerProgress(props: AnswerProgressProps) {
  return (
    <Container>
      <Spinner size="1rem" aria-hidden="true" />
      <Text>{getAnswerProgressText(props)}</Text>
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
