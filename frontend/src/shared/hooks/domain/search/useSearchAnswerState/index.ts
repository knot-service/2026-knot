import { useSearchAnswerStore } from "@store/searchAnswerStore";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";

import { subscribeByFrame } from "./subscribeByFrame";

/** 읽는 값은 같은 저장소이고, 알림만 프레임에 맞춰요 */
const frameStore = { ...useSearchAnswerStore, subscribe: subscribeByFrame };

/**
 * 도착 중인 탐색 답변 내용을 읽는 도메인 훅. 대화 화면이 진행 중 턴을 그릴 때 써요.
 *
 * delta로 글이 계속 바뀌므로 답변을 그리는 곳에서만 불러요. 글은 한 프레임에 한 번만 새로 읽어요(`subscribeByFrame`).
 * 전송 버튼처럼 진행 여부만 필요하면 `useSearchAnswerStatus`를 써서 delta에 다시 그려지지 않게 해요.
 */
const useSearchAnswerState = () =>
  useStore(
    frameStore,
    useShallow((state) => ({
      status: state.status,
      question: state.question,
      conversationId: state.conversationId,
      questionMessageId: state.questionMessageId,
      answerMessageId: state.answerMessageId,
      text: state.text,
      evidences: state.evidences,
      stage: state.stage,
      excludedDocumentCount: state.excludedDocumentCount,
      failedCode: state.failedCode,
      isRetry: state.isRetry,
    })),
  );

export default useSearchAnswerState;
