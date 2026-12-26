import { prefersReducedMotion } from "@utils/particleMotion";
import { useEffect, useRef, useState } from "react";

interface UseQuestionAnchorParams {
  /** 방금 보내 접수를 기다리는 새 질문인지. 다시 시도한 질문은 읽던 자리에 있으므로 아니에요 */
  isJustSent: boolean;
}

/**
 * 새 질문을 보내면 그 질문을 본문 위쪽으로 올려, 답변이 그 아래에서 위에서 아래로 펼쳐지게 해요.
 *
 * 답변이 아직 없으면 질문 아래에 스크롤할 내용이 없어 위로 올릴 수 없어요. 그래서 이 화면에서 보낸 턴은
 * `isAnchored`로 화면 하나만큼의 높이를 미리 잡아 둬요. 답변이 끝나도 풀지 않아요. 풀면 보던 글이 아래로 밀려요.
 * 저장된 대화를 열었을 때는 잡지 않아요.
 */
export const useQuestionAnchor = ({ isJustSent }: UseQuestionAnchorParams) => {
  const turnRef = useRef<HTMLElement>(null);
  const [isAnchored, setIsAnchored] = useState(isJustSent);

  if (isJustSent && !isAnchored) setIsAnchored(true);

  useEffect(() => {
    if (!isJustSent) return;

    turnRef.current?.scrollIntoView({
      block: "start",
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, [isJustSent]);

  return { turnRef, isAnchored };
};
