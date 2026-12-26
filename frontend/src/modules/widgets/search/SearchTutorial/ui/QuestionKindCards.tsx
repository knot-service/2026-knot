import {
  SEARCH_TUTORIAL_QUESTION_KINDS,
  type SearchTutorialQuestionKind,
} from "@constants/searchTutorial";
import styled from "@emotion/styled";
import QuestionCard from "@primitives/ui/QuestionCard";
import type { CSSProperties } from "react";

import { SEARCH_TUTORIAL_TARGET } from "../constants/searchTutorial";

interface QuestionKindCardsProps {
  style?: CSSProperties;
  onChoose: (kind: SearchTutorialQuestionKind, question: string) => void;
}

/**
 * 튜토리얼 마지막 단계에서 독 입력창 위에 띄우는 질문 종류 카드 3개. 누르면 그 질문을 실제로 보내요.
 */
export default function QuestionKindCards({ style, onChoose }: QuestionKindCardsProps) {
  return (
    <List data-search-tutorial={SEARCH_TUTORIAL_TARGET.questionKinds} aria-label="이렇게 물어볼 수 있어요" style={style}>
      {SEARCH_TUTORIAL_QUESTION_KINDS.map(({ kind, question, label }) => (
        <li key={kind}>
          <QuestionCard question={question} label={label} onClick={() => onChoose(kind, question)} />
        </li>
      ))}
    </List>
  );
}

const List = styled.ul`
  position: fixed;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem; /* 12px */
  pointer-events: auto;

  /* 좁은 화면에서는 세로로 쌓아요 */
  @media (max-width: 767px) {
    grid-template-columns: 1fr;
  }
`;
