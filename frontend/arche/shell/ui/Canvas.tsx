import { getFrameUrl, type DraftSummary } from "@arche/protocol";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

import type { FrameBox } from "../model/layout";
import type { Camera } from "../model/useCamera";
import type { Viewport } from "../model/viewports";

interface CanvasProps {
  draft: DraftSummary;
  viewport: Viewport;
  boxes: FrameBox[];
  camera: Camera;
  isGliding: boolean;
  isPicking: boolean;
  renderedStateIds: ReadonlySet<string>;
  focusedStateId: string | null;
  pickedStateId: string | null;
  /** 빌드가 끝나면 바뀌어요. 프레임을 새 코드로 다시 띄워요 */
  buildKey: number;
  registerFrame: (stateId: string, frame: HTMLIFrameElement | null) => void;
  onPan: (dx: number, dy: number) => void;
  onZoom: (px: number, py: number, factor: number) => void;
  onStateFocus: (stateId: string) => void;
  onResize: (size: { width: number; height: number }) => void;
}

/**
 * 상태 프레임을 늘어놓은 캔버스예요. 프레임마다 iframe 하나라 상태끼리 응답과 저장소가 섞이지 않아요.
 * 바탕을 끌거나 휠을 굴려 옮기고, Ctrl(⌘)과 휠로 확대해요.
 */
export default function Canvas({
  draft,
  viewport,
  boxes,
  camera,
  isGliding,
  isPicking,
  renderedStateIds,
  focusedStateId,
  pickedStateId,
  buildKey,
  registerFrame,
  onPan,
  onZoom,
  onStateFocus,
  onResize,
}: CanvasProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    // 휠은 기본 동작(페이지 스크롤)을 막아야 해서 passive가 아닌 리스너로 받아요
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const bounds = root.getBoundingClientRect();

      if (event.ctrlKey || event.metaKey) {
        onZoom(
          event.clientX - bounds.left,
          event.clientY - bounds.top,
          Math.exp(-event.deltaY * 0.0025),
        );
      } else {
        onPan(-event.deltaX, -event.deltaY);
      }
    };

    const observer = new ResizeObserver(([entry]) => {
      onResize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });

    root.addEventListener("wheel", handleWheel, { passive: false });
    observer.observe(root);

    return () => {
      root.removeEventListener("wheel", handleWheel);
      observer.disconnect();
    };
  }, [onPan, onZoom, onResize]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    if ((event.target as HTMLElement).closest(".a-frame__label")) return;

    dragRef.current = { x: event.clientX, y: event.clientY };
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;

    onPan(event.clientX - dragRef.current.x, event.clientY - dragRef.current.y);
    dragRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  const className = [
    "a-canvas",
    isDragging && "a-canvas--dragging",
    isPicking && "a-canvas--picking",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      ref={rootRef}
      className={className}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{
        // 점 격자도 캔버스와 함께 움직여 어디까지 옮겼는지 느껴지게 해요
        backgroundPosition: `${camera.x}px ${camera.y}px`,
        backgroundSize: `${24 * camera.zoom}px ${24 * camera.zoom}px`,
      }}
    >
      <div
        className={`a-canvas__world${isGliding ? " a-canvas__world--gliding" : ""}`}
        style={{
          transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`,
        }}
      >
        {draft.states.map((state, index) => {
          const box = boxes[index];
          if (!box) return null;

          const isRendered = renderedStateIds.has(state.id);
          const frameClassName = [
            "a-frame",
            state.id === focusedStateId && "a-frame--focused",
            state.id === pickedStateId && "a-frame--picked",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <section
              key={`${viewport.id}-${state.id}`}
              className={frameClassName}
              style={{
                left: box.x,
                top: box.y,
                width: box.width,
                ["--a-enter-delay" as string]: `${index * 70}ms`,
                // 이름 줄은 배율을 되돌려 언제나 같은 크기로 읽혀요
                ["--a-label-scale" as string]: String(1 / camera.zoom),
              }}
              aria-label={state.name}
            >
              <button
                type="button"
                className="a-frame__label"
                onClick={() => onStateFocus(state.id)}
              >
                <span className="a-frame__index">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="a-frame__name">{state.name}</span>
                <span className="a-frame__id">{state.id}</span>
                <span
                  className={`a-frame__status${isRendered ? " a-frame__status--live" : ""}`}
                  aria-hidden="true"
                />
              </button>
              <div
                className="a-frame__surface"
                style={{ width: viewport.width, height: viewport.height }}
              >
                <iframe
                  key={buildKey}
                  ref={(frame) => registerFrame(state.id, frame)}
                  title={`${draft.title}: ${state.name}`}
                  src={getFrameUrl(draft.id, state.id)}
                  width={viewport.width}
                  height={viewport.height}
                />
                {!isRendered && (
                  <div className="a-frame__loading" aria-hidden="true" />
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
