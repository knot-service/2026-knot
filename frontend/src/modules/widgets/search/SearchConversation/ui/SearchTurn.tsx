import { MEDIA_QUERY } from "@constants/breakpoint";
import styled from "@emotion/styled";
import useOpenedEvidenceMessage from "@hooks/domain/search/useOpenedEvidenceMessage";
import { DOCK_GROWTH } from "@primitives/layout/DockColumn";
import ChatBubble from "@primitives/ui/ChatBubble";
import ChatMarkdown from "@primitives/ui/ChatMarkdown";
import EvidenceButton from "@primitives/ui/EvidenceButton";
import { memo, type Ref } from "react";

import { useQuestionAnchor } from "../model/useQuestionAnchor";
import type { SearchTurn as SearchTurnData } from "../types/searchTurn";
import AnswerCopyButton from "./AnswerCopyButton";
import AnswerFailure from "./AnswerFailure";
import AnswerProgress from "./AnswerProgress";

interface SearchTurnProps {
  turn: SearchTurnData;
  /** 답변이 끝나는 자리. 마지막 턴에만 줘요 */
  endRef?: Ref<HTMLDivElement>;
}

/**
 * 질문 하나와 그에 대한 답변 하나를 묶어 보여주는 대화 단위.
 *
 * 질문은 오른쪽 말풍선, 답변은 왼쪽에 Markdown으로 그려요. 저장된 답변과 생성 중인 답변을 같은 모양으로 그려요.
 * 첫 답변 글이 오기 전에는 답변 자리에 지금 단계를 알리는 문구를 두고, 글이 흐르기 시작하면 글이 그 자리를 이어받아요.
 * 끝난 답변 아래에는 찾은 기록을 여는 「기록 N개에서 찾았어요」(근거가 있을 때)와 「복사」 버튼을 둬요.
 * 실패한 답변은 검증되지 않은 글자 대신 이유에 맞는 안내와 할 수 있는 일을 보여줘요(SEARCH-R5).
 * 답변 글은 낭독기에 저절로 읽어 주지 않아요. 글이 올 때마다 끼어들지 않도록 진행과 끝은 대화 칸의 상태 문구가 알려요.
 * 중지한 답변은 그때까지 받은 글 아래에 중지했다고 알려요(SEARCH-R7).
 * 서버가 검증을 마친 글만 보내므로 남겨도 돼요. 검증 전 글을 보내게 되면 중지할 때 숨겨야 해요.
 */
function SearchTurn({ turn, endRef }: SearchTurnProps) {
  const { question, questionId, answer, live } = turn;
  const { openedMessageId, openEvidenceMessage } = useOpenedEvidenceMessage();
  const { turnRef, isAnchored } = useQuestionAnchor({
    isJustSent: live !== null && answer === null && questionId === null,
  });

  const isStreaming = answer?.status === "STREAMING";
  const isFailed = answer?.status === "FAILED";
  const hasContent = !isFailed && (answer?.content.trim() ?? "") !== "";
  const isWaiting = (live !== null && answer === null) || (isStreaming && !hasContent);
  const evidenceCount = isFailed ? 0 : (answer?.evidences.length ?? 0);
  const isCopyable = answer?.status === "COMPLETED" && hasContent;

  return (
    <Container ref={turnRef} $isAnchored={isAnchored}>
      <Content>
        <QuestionRow>
          <ChatBubble>{question}</ChatBubble>
        </QuestionRow>

        {(live !== null || answer !== null) && !isFailed && (
          <Answer>
            {isWaiting && (
              <AnswerProgress isAccepted={answer !== null} stage={live?.stage ?? null} />
            )}

            {answer && hasContent && (
              <ChatMarkdown content={answer.content} isStreaming={isStreaming} />
            )}

            {answer?.status === "STOPPED" && <StoppedText>답변을 중지했어요</StoppedText>}
          </Answer>
        )}

        {isFailed && questionId !== null && (
          <AnswerFailure
            question={question}
            questionId={questionId}
            answerId={answer.id}
            live={live}
          />
        )}

        {answer && (evidenceCount > 0 || isCopyable) && (
          <Actions>
            {evidenceCount > 0 && (
              <EvidenceButton
                count={evidenceCount}
                isOpen={openedMessageId === answer.id}
                onClick={() => openEvidenceMessage(answer.id)}
              />
            )}
            {isCopyable && <AnswerCopyButton content={answer.content} />}
          </Actions>
        )}
      </Content>

      <AnswerEnd ref={endRef} aria-hidden="true" />
    </Container>
  );
}

// 지난 턴이 쌓여도 받고 있는 턴만 다시 그리도록, 그대로인 턴은 건너뛰어요
export default memo(SearchTurn);

/** 새 질문이 놓이는 자리와 본문 위 끝(GNB 아래) 사이의 간격 */
const ANCHOR_TOP_GAP = "1.5rem"; /* 24px */
/** 대화 아래의 독 자리. 독이 자란 높이를 더하면 탐색 화면(`ChatPage`)의 아래 여백과 같아요 */
const DOCK_SPACE = "7rem"; /* 112px */

/**
 * 방금 보낸 질문의 턴은 본문에 보이는 높이만큼 미리 자리를 잡아, 답변이 없어도 질문이 위쪽에 놓이게 해요.
 *
 * 답변이 이보다 길어지면 `min-height`라 저절로 풀려요. 높이를 재는 코드가 없어 글자가 올 때마다 다시 계산하지 않아요.
 * 첫 턴은 이미 위쪽에 있어 잡지 않아요. 잡으면 빈 곳을 스크롤할 수 있게 돼요.
 */
const Container = styled.article<{ $isAnchored: boolean }>`
  scroll-margin-top: ${ANCHOR_TOP_GAP};
  outline: none; /* 이동 버튼이 넘긴 포커스를 받을 뿐 누를 수 있는 곳이 아니에요 */

  article + & {
    min-height: ${({ $isAnchored }) =>
      $isAnchored
        ? `calc(100dvh - 4.25rem - ${ANCHOR_TOP_GAP} - ${DOCK_SPACE} - ${DOCK_GROWTH})` /* 68px, GNB */
        : "auto"};
  }

  ${MEDIA_QUERY.mobile} {
    article + & {
      min-height: ${({ $isAnchored }) =>
        $isAnchored
          ? `calc(100dvh - 3.75rem - ${ANCHOR_TOP_GAP} - ${DOCK_SPACE} - ${DOCK_GROWTH})` /* 60px, 모바일 GNB */
          : "auto"};
    }
  }
`;

const Content = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem; /* 16px */
`;

const QuestionRow = styled.div`
  display: flex;
  justify-content: flex-end;
`;

const Answer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem; /* 12px */
`;

const StoppedText = styled.p`
  ${({ theme }) => theme.text.caption02};
  color: ${({ theme }) => theme.neutral[600]};
`;

/** 버튼이 답변 폭만큼 늘어나지 않고 문구 길이에 맞도록 감싸요 */
const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem; /* 8px */
`;

/** 답변의 끝이 화면에 보이는지 재는 표식. 이곳으로 옮기면 독 위에 끝이 보이도록 여백을 둬요 */
const AnswerEnd = styled.div`
  height: 1px;
  scroll-margin-bottom: ${DOCK_SPACE};
  /* 독이 자란 만큼 표식도 내려, 가려졌는지 재는 자리와 옮겨 갈 자리가 함께 맞아요 */
  transform: translateY(${DOCK_GROWTH});
`;
