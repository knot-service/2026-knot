import { handlers } from "@api/mock/handlers";
import {
  isTypingTarget,
  SHORTCUT_KEYS,
  unwrapMessage,
  wrapMessage,
  type FrameToShellMessage,
  type ShellToFrameMessage,
} from "@arche/protocol";
import { setupWorker } from "msw/browser";
import { createRoot } from "react-dom/client";

import { loadDrafts, toSummary } from "./drafts";
import FrameRoot from "./FrameRoot";
import { installPicker } from "./pick";

/** 그린 뒤 메뉴가 열리고 창이 뜨는 움직임이 끝날 때까지 기다리는 시간(ms)이에요 */
const SETTLE_MS = 360;

const post = (message: FrameToShellMessage) => {
  window.parent.postMessage(wrapMessage(message), window.location.origin);
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const renderState = async (draftId: string, stateId: string) => {
  const draft = loadDrafts().find((candidate) => candidate.id === draftId);
  const state = draft?.states.find((candidate) => candidate.id === stateId);
  if (!draft || !state)
    throw new Error(`시안 ${draftId}의 ${stateId} 상태가 없어요`);

  // msw 워커는 frame마다 하나예요. 요청은 보낸 frame의 핸들러로만 돌아와서 상태끼리 응답이 섞이지 않아요
  const worker = setupWorker(...(state.handlers ?? []), ...handlers);
  await worker.start({ onUnhandledRequest: "bypass", quiet: true });

  state.setup?.();

  const container = document.getElementById("root");
  if (!container) throw new Error("#root 자리가 없어요");
  createRoot(container).render(<FrameRoot draft={draft} />);

  await document.fonts.ready;
  await wait(120);
  await state.act?.(container);
  await wait(SETTLE_MS);

  const picker = installPicker(post);
  window.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (event.origin !== window.location.origin) return;

    const message = unwrapMessage<ShellToFrameMessage>(event.data);
    if (message?.type === "pickMode") picker.setEnabled(message.isEnabled);
    if (message?.type === "highlight") picker.highlight(message.sourceId);
  });

  window.addEventListener(
    "keydown",
    (event) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isTypingTarget(event.target)
      )
        return;
      if (SHORTCUT_KEYS.includes(event.key))
        post({ type: "shortcut", key: event.key });
    },
    true,
  );

  post({
    type: "rendered",
    draftId,
    stateId,
    size: {
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    },
  });
};

const params = new URLSearchParams(window.location.search);
const draftId = params.get("draft");
const stateId = params.get("state");

if (draftId && stateId) {
  renderState(draftId, stateId).catch((error: unknown) => {
    console.error("[arche]", error);
    document.body.textContent =
      error instanceof Error ? error.message : String(error);
  });
} else {
  // 주소에 시안이 없으면 목록만 알려요. shell이 처음에 보이지 않는 frame으로 불러요
  post({ type: "ready", drafts: loadDrafts().map(toSummary) });
}
