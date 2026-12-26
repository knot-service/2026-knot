import styled from "@emotion/styled";
import useClipboard from "@hooks/common/useClipboard";
import useTimeout from "@hooks/common/useTimeout";
import HiddenStatus from "@primitives/ui/HiddenStatus";

import CheckIcon from "@/assets/icons/check.svg";
import CopyIcon from "@/assets/icons/copy.svg";

/** 복사한 뒤 버튼 문구를 「복사됨」으로 보여주는 시간. 문서 복사 버튼과 같아요 */
const COPIED_DURATION_MS = 3000;

interface AnswerCopyButtonProps {
  /** 복사할 답변의 Markdown */
  content: string;
}

/**
 * 답변을 Markdown 그대로 클립보드에 복사하는 버튼. 문서 복사와 같은 규칙이라 붙여 넣은 곳에서 제목과 목록이 살아 있어요.
 *
 * 복사하면 3초 동안 「복사됨」으로 바뀌어요. 실패하면 버튼은 그대로이고 `useClipboard`가 오류 토스트를 띄워요.
 */
export default function AnswerCopyButton({ content }: AnswerCopyButtonProps) {
  const { copy } = useClipboard();
  const { start: startCopiedTimeout, isTimedOut: isCopied } = useTimeout({
    timeout: COPIED_DURATION_MS,
  });

  const handleCopy = () => {
    copy({ text: content, onCopySuccess: startCopiedTimeout });
  };

  return (
    <>
      <Container type="button" onClick={handleCopy}>
        {isCopied ? (
          <CheckIcon size={16} aria-hidden="true" />
        ) : (
          <CopyIcon size={16} aria-hidden="true" />
        )}
        <span>{isCopied ? "복사됨" : "복사"}</span>
      </Container>
      {/* 버튼 글을 그대로 읽게 하면 3초 뒤 「복사」로 돌아올 때 한 번 더 읽어요 */}
      <HiddenStatus message={isCopied ? "답변을 복사했어요" : ""} />
    </>
  );
}

/** 옆에 놓이는 「기록 N개에서 찾았어요」 버튼과 높이와 글자를 맞춰요 */
const Container = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.375rem; /* 6px */
  height: 2rem; /* 32px */
  padding: 0 0.5rem; /* 8px */
  border-radius: 0.5rem; /* 8px */
  color: ${({ theme }) => theme.neutral[600]};
  white-space: nowrap;
  ${({ theme }) => theme.text.caption02};

  &:hover {
    background-color: ${({ theme }) => theme.neutral[100]};
    color: ${({ theme }) => theme.neutral[900]};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.sub.accent[500]};
    outline-offset: 2px;
  }
`;
