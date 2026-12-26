import {
  DOCK_EXPANDED_HEIGHT_REM,
  DOCK_GROWTH_PROPERTY,
} from "@primitives/layout/DockColumn";
import { useCallback, useRef } from "react";

const toPx = (rem: number) =>
  rem * parseFloat(getComputedStyle(document.documentElement).fontSize);

/**
 * 여러 줄을 적어 독이 자란 높이를 재서 본문 영역의 CSS 변수(`DOCK_GROWTH_PROPERTY`)에 넣어요.
 *
 * 독은 본문 위에 떠 있어 자라도 본문이 밀리지 않아요. 대신 답변의 끝이 독 뒤에 가려지므로,
 * 화면은 이 변수로 아래 여백만 늘려요. 위에 있는 글은 움직이지 않아요.
 * 줄 수가 바뀔 때만 값이 달라져요. React 상태로 두지 않아 레이아웃 전체를 다시 그리지 않아요.
 */
export const useDockGrowth = () => {
  const contentRef = useRef<HTMLDivElement>(null);

  const dockRef = useCallback((dock: HTMLDivElement | null) => {
    if (!dock) return;

    const observer = new ResizeObserver(() => {
      const growth = Math.max(0, dock.offsetHeight - toPx(DOCK_EXPANDED_HEIGHT_REM));

      contentRef.current?.style.setProperty(DOCK_GROWTH_PROPERTY, `${growth}px`);
    });
    observer.observe(dock);

    return () => observer.disconnect();
  }, []);

  return { contentRef, dockRef };
};
