import { ANALYTICS_SCROLL_ROOT_ATTRIBUTE } from "@constants/analytics";
import { prefersReducedMotion } from "@utils/particleMotion";
import { useEffect, useRef, useState } from "react";

import type { SearchTurnAnswer } from "../types/searchTurn";

/** 브라우저가 소수점 아래를 다르게 반올림해도 바닥으로 보는 오차 */
const BOTTOM_TOLERANCE_PX = 1;

/** 본문 아래쪽에서 독이 가리는 높이. 답변 끝이 독 뒤에 있으면 아직 보이지 않는 것으로 봐요 */
const DOCK_COVER_PX = 96;

const isAtBottom = ({ scrollTop, scrollHeight, clientHeight }: Element) =>
  scrollHeight - clientHeight - scrollTop <= BOTTOM_TOLERANCE_PX;

/** 턴을 잠깐 포커스할 수 있게 바꿔 옮겨요. 늘 받을 수 있게 두면 글을 누를 때마다 입력창의 포커스를 가져가요 */
const focusOnce = (turn: HTMLElement) => {
  turn.tabIndex = -1;
  turn.addEventListener("blur", () => turn.removeAttribute("tabindex"), { once: true });
  turn.focus({ preventScroll: true });
};

interface JumpToEndParams {
  /** 키보드로 눌러 이동 버튼에 포커스가 있는지 */
  isButtonFocused: boolean;
}

interface UseAnswerEndScrollParams {
  /** 마지막 턴의 답변 */
  answer: SearchTurnAnswer | null;
}

/**
 * 마지막 답변의 끝이 화면 아래에 있는지 알려 주고, 누르면 그곳으로 옮겨요.
 *
 * 답변이 도착할 때마다 화면을 끌어내리면 읽던 자리를 잃어서, 스스로 내려가지 않아요.
 * 회원이 「최신 답변으로 이동」을 누른 동안에만 답변 끝을 따라가고, 위로 스크롤하면 바로 멈춰요.
 * 창을 넓히거나 답변이 다시 배치돼 본문이 짧아지면 브라우저가 스크롤을 바닥까지 끌어내려요. 이때는 여전히 바닥이라 계속 따라가요.
 *
 * 스크롤되는 곳은 창이 아니라 레이아웃의 본문이라 그 요소를 기준으로 봐요. 본문 밖에 따로 그리면(스토리) 버튼을 띄우지 않아요.
 */
export const useAnswerEndScroll = ({ answer }: UseAnswerEndScrollParams) => {
  // 마지막 턴이 바뀌면 관찰할 요소도 바뀌어서 ref 대신 상태로 들고 있어요
  const [endElement, setEndElement] = useState<HTMLElement | null>(null);
  const [isEndBelow, setIsEndBelow] = useState(false);
  const isFollowingRef = useRef(false);

  const isStreaming = answer?.status === "STREAMING";
  const content = answer?.content;

  useEffect(() => {
    const root = endElement?.closest(`[${ANALYTICS_SCROLL_ROOT_ATTRIBUTE}]`);
    if (!endElement || !root || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const visibleBottom = entry.rootBounds?.bottom ?? Infinity;
        setIsEndBelow(!entry.isIntersecting && entry.boundingClientRect.top > visibleBottom);
      },
      { root, rootMargin: `0px 0px -${DOCK_COVER_PX}px 0px` },
    );
    observer.observe(endElement);

    let lastScrollTop = root.scrollTop;
    const handleScroll = () => {
      const isScrolledUp = root.scrollTop < lastScrollTop && !isAtBottom(root);
      if (isScrolledUp) isFollowingRef.current = false;
      lastScrollTop = root.scrollTop;
    };
    root.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      observer.disconnect();
      root.removeEventListener("scroll", handleScroll);
      setIsEndBelow(false);
    };
  }, [endElement]);

  useEffect(() => {
    if (!isFollowingRef.current) return;

    endElement?.scrollIntoView({ block: "end" });
    // 끝난 답변 아래의 버튼까지 보여준 뒤에는 따라갈 것이 없어요
    if (!isStreaming) isFollowingRef.current = false;
  }, [content, isStreaming, endElement]);

  const jumpToEnd = ({ isButtonFocused }: JumpToEndParams) => {
    isFollowingRef.current = isStreaming;
    endElement?.scrollIntoView({
      block: "end",
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });

    // 답변 끝이 보이면 버튼이 사라져 포커스를 잃어요. 옮겨 간 답변에서 이어서 읽고 Tab으로 옮겨 다니게 해요
    const turn = endElement?.closest("article");
    if (isButtonFocused && turn) focusOnce(turn);
  };

  return { answerEndRef: setEndElement, isEndBelow, jumpToEnd };
};
