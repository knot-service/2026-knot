import type { Viewport } from "./viewports";

/**
 * 프레임 사이 간격이에요. 이름 줄은 배율과 상관없이 같은 크기로 그려지므로
 * 이 간격 안에 들어가도록 넉넉히 둬요.
 */
export const FRAME_GAP = 120;

export interface FrameBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 상태 프레임을 격자로 놓아요. 여정 순서대로 왼쪽 위부터 채워요 */
export const layoutFrames = (count: number, viewport: Viewport) => {
  const columns = Math.min(viewport.columns, Math.max(count, 1));

  const boxes = Array.from({ length: count }, (_, index) => ({
    x: (index % columns) * (viewport.width + FRAME_GAP),
    y: Math.floor(index / columns) * (viewport.height + FRAME_GAP),
    width: viewport.width,
    height: viewport.height,
  }));

  const rows = Math.ceil(count / columns);

  return {
    boxes,
    size: {
      width: columns * viewport.width + (columns - 1) * FRAME_GAP,
      height: rows * viewport.height + (rows - 1) * FRAME_GAP,
    },
  };
};
