import type { FrameToShellMessage, PickedElement } from "@arche/protocol";

import { describeElement, findBySourceId, findSourceElement } from "./source";

/**
 * frame 안에서 요소를 고르는 일을 맡아요. 겉선은 frame이 직접 그려서
 * 캔버스를 확대하거나 옮겨도 요소에 꼭 붙어 있어요.
 */
const OVERLAY_STYLE = `
  position: fixed;
  z-index: 2147483647;
  pointer-events: none;
  border-radius: 3px;
  transition: top 120ms cubic-bezier(0.2, 0, 0, 1), left 120ms cubic-bezier(0.2, 0, 0, 1),
    width 120ms cubic-bezier(0.2, 0, 0, 1), height 120ms cubic-bezier(0.2, 0, 0, 1);
`;

const createOverlay = (variant: "hover" | "selected") => {
  const overlay = document.createElement("div");
  overlay.setAttribute("aria-hidden", "true");
  overlay.dataset.archeOverlay = variant;
  overlay.style.cssText =
    OVERLAY_STYLE +
    (variant === "hover"
      ? "box-shadow: 0 0 0 1px rgba(242, 104, 60, 0.9); background: rgba(242, 104, 60, 0.06);"
      : "box-shadow: 0 0 0 1.5px #F2683C, 0 0 0 5px rgba(242, 104, 60, 0.16);");
  overlay.hidden = true;
  document.documentElement.append(overlay);

  return overlay;
};

const placeOverlay = (overlay: HTMLElement, element: HTMLElement | null) => {
  if (!element) {
    overlay.hidden = true;

    return;
  }

  const bounds = element.getBoundingClientRect();
  overlay.hidden = false;
  overlay.style.top = `${bounds.top}px`;
  overlay.style.left = `${bounds.left}px`;
  overlay.style.width = `${bounds.width}px`;
  overlay.style.height = `${bounds.height}px`;
};

export const installPicker = (post: (message: FrameToShellMessage) => void) => {
  const hoverOverlay = createOverlay("hover");
  const selectedOverlay = createOverlay("selected");
  let isEnabled = false;
  let hovered: HTMLElement | null = null;
  let selectedSourceId: string | null = null;

  const pickTarget = (event: Event) => {
    const target = event.target instanceof Element ? event.target : null;

    return findSourceElement(target);
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (!isEnabled) return;

    const element = pickTarget(event);
    if (element === hovered) return;

    hovered = element;
    placeOverlay(hoverOverlay, element);
    post({
      type: "hovered",
      element: element ? describeElement(element) : null,
    });
  };

  // 고르는 동안에는 knot 화면이 누름을 받지 않게 막아요. 바깥 누르기로 메뉴가 닫히는 것도 막아야 해요
  const swallow = (event: Event) => {
    if (!isEnabled) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };

  // 누름이 끝날 때 골라요. click은 pointerdown을 막으면 브라우저마다 오지 않을 수 있어요
  const handlePointerUp = (event: PointerEvent) => {
    if (!isEnabled || event.button !== 0) return;

    swallow(event);
    const element = pickTarget(event);
    const picked: PickedElement | null = element
      ? describeElement(element)
      : null;
    if (picked) post({ type: "picked", element: picked });
  };

  const handlePointerLeave = () => {
    hovered = null;
    placeOverlay(hoverOverlay, null);
  };

  const refreshSelected = () => {
    placeOverlay(
      selectedOverlay,
      selectedSourceId ? findBySourceId(selectedSourceId) : null,
    );
  };

  window.addEventListener("pointermove", handlePointerMove, true);
  window.addEventListener("pointerdown", swallow, true);
  window.addEventListener("mousedown", swallow, true);
  window.addEventListener("pointerup", handlePointerUp, true);
  window.addEventListener("click", swallow, true);
  document.documentElement.addEventListener("pointerleave", handlePointerLeave);
  window.addEventListener("resize", refreshSelected);

  return {
    setEnabled(next: boolean) {
      isEnabled = next;
      document.documentElement.style.cursor = next ? "crosshair" : "";
      if (!next) handlePointerLeave();
    },
    highlight(sourceId: string | null) {
      selectedSourceId = sourceId;
      refreshSelected();
    },
  };
};
