import { MEDIA_QUERY } from "@constants/breakpoint";
import { SEARCH_TUTORIAL_QUESTION_KINDS } from "@constants/searchTutorial";
import styled from "@emotion/styled";
import QuestionCard from "@primitives/ui/QuestionCard";

import FileIcon from "@/assets/icons/file.svg";

import { useSuggestedQuestions } from "../model/useSuggestedQuestions";

/**
 * 빈 대화에서 무엇을 물을 수 있는지 보여주는 추천 질문. 누르면 바로 보내요.
 *
 * 어느 워크스페이스에서나 물을 수 있는 질문 3개는 카드로, 최근 문서로 만든 질문은 그 아래 한 줄짜리 칩으로 둬요.
 */
export default function SuggestedQuestions() {
  const { documentQuestions, isDocumentPending, isAnswerPending, ask } = useSuggestedQuestions();

  return (
    <Container>
      <Cards aria-label="이렇게 물어볼 수 있어요">
        {SEARCH_TUTORIAL_QUESTION_KINDS.map(({ kind, question, label }) => (
          <li key={kind}>
            <QuestionCard
              question={question}
              label={label}
              disabled={isAnswerPending}
              onClick={() => ask(question)}
            />
          </li>
        ))}
      </Cards>

      {/* 문서를 받는 동안에도 줄 자리를 잡아, 칩이 나타날 때 카드가 움직이지 않게 해요 */}
      {(isDocumentPending || documentQuestions.length > 0) && (
        <Chips aria-label="최근 문서로 물어보기">
          {documentQuestions.map(({ id, question }) => (
            <li key={id}>
              <Chip type="button" disabled={isAnswerPending} onClick={() => ask(question)}>
                <FileIcon size={16} aria-hidden="true" />
                <span>{question}</span>
              </Chip>
            </li>
          ))}
        </Chips>
      )}
    </Container>
  );
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem; /* 12px */
  width: 100%;
`;

const Cards = styled.ul`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem; /* 12px */

  ${MEDIA_QUERY.mobile} {
    grid-template-columns: 1fr;
    gap: 0.5rem; /* 8px */
  }
`;

const Chips = styled.ul`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem; /* 8px */
  min-height: 2.25rem; /* 36px, 칩 한 줄 */

  & > li {
    min-width: 0;
    max-width: 100%;
  }
`;

const Chip = styled.button`
  display: flex;
  align-items: center;
  gap: 0.375rem; /* 6px */
  max-width: 22rem; /* 352px, 두 개가 한 줄에 놓이는 폭 */
  height: 2.25rem; /* 36px */
  padding: 0 0.875rem; /* 14px */
  border: 1px solid ${({ theme }) => theme.neutral[200]};
  border-radius: 6.25rem; /* 100px */
  color: ${({ theme }) => theme.neutral[700]};
  ${({ theme }) => theme.text.caption02};

  & > svg {
    flex-shrink: 0;
  }

  & > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &:hover {
    border-color: ${({ theme }) => theme.neutral[300]};
    color: ${({ theme }) => theme.neutral[900]};
  }

  &:disabled {
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.sub.accent[500]};
    outline-offset: 2px;
  }

  ${MEDIA_QUERY.mobile} {
    max-width: 100%;
  }
`;
