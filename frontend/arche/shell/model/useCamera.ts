import { useCallback, useRef, useState } from "react";

import type { FrameBox } from "./layout";

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2;
/** 맞출 때 남기는 여백이에요. 위는 프레임 이름 줄, 아래는 여정 줄 자리예요 */
const FIT_INSETS = { top: 64, right: 48, bottom: 104, left: 48 };

const clampZoom = (zoom: number) =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/**
 * 캔버스를 보는 위치와 배율이에요.
 * 화면 좌표 = 캔버스 좌표 × zoom + (x, y) 예요.
 */
export default function useCamera() {
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 0.5 });
  // 부드럽게 옮길 때만 켜요. 끌거나 휠을 굴릴 때는 바로 따라와야 해요
  const [isGliding, setIsGliding] = useState(false);
  const glideTimer = useRef<number | undefined>(undefined);

  const glideTo = useCallback((next: Camera) => {
    window.clearTimeout(glideTimer.current);
    setIsGliding(true);
    setCamera(next);
    glideTimer.current = window.setTimeout(() => setIsGliding(false), 420);
  }, []);

  const panBy = useCallback((dx: number, dy: number) => {
    setIsGliding(false);
    setCamera((current) => ({
      ...current,
      x: current.x + dx,
      y: current.y + dy,
    }));
  }, []);

  /** 화면의 한 점(px, py)을 고정한 채 배율을 바꿔요 */
  const zoomAt = useCallback((px: number, py: number, factor: number) => {
    setIsGliding(false);
    setCamera((current) => {
      const zoom = clampZoom(current.zoom * factor);
      const ratio = zoom / current.zoom;

      return {
        zoom,
        x: px - (px - current.x) * ratio,
        y: py - (py - current.y) * ratio,
      };
    });
  }, []);

  /** 사각형 하나가 보이는 자리에 꼭 맞게 옮겨요 */
  const fitBox = useCallback(
    (
      box: FrameBox,
      viewportSize: { width: number; height: number },
      maxZoom = 1,
    ) => {
      const width = viewportSize.width - FIT_INSETS.left - FIT_INSETS.right;
      const height = viewportSize.height - FIT_INSETS.top - FIT_INSETS.bottom;
      const zoom = clampZoom(
        Math.min(width / box.width, height / box.height, maxZoom),
      );

      glideTo({
        zoom,
        x: FIT_INSETS.left + (width - box.width * zoom) / 2 - box.x * zoom,
        y: FIT_INSETS.top + (height - box.height * zoom) / 2 - box.y * zoom,
      });
    },
    [glideTo],
  );

  return { camera, isGliding, panBy, zoomAt, fitBox, glideTo };
}
