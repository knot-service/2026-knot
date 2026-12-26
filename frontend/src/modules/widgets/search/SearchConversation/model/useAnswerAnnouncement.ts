import { useEffect, useRef, useState } from "react";

import type { SearchTurn } from "../types/searchTurn";
import { getAnswerProgressText } from "../utils/getAnswerProgressText";

/** 진행 문구가 이만큼 머물러야 읽어 줘요. 금방 지나간 단계까지 읽으면 안내가 밀려 답변보다 늦게 끝나요 */
const PROGRESS_SETTLE_MS = 1000;

const RESULT_TEXT: Partial<Record<string, string>> = {
  COMPLETED: "답변이 도착했어요",
  STOPPED: "답변을 중지했어요",
};

interface UseAnswerAnnouncementParams {
  turns: SearchTurn[];
}

/**
 * 받고 있는 답변의 진행과 끝을 낭독기에 알릴 문구를 정해요. 답변 글은 담지 않아요.
 *
 * - 진행: 단계 문구가 1초 넘게 머물면 알려요. 글이 흐르는 동안에는 문구가 그대로라 다시 읽지 않아요.
 * - 끝: 도착과 중지를 바로 알려요. 실패는 실패 안내가 스스로 알리므로(`role="alert"`) 비워 둬요.
 *
 * 기다리는 것을 보지 못한 답변은 알리지 않아요. 다른 화면에 다녀왔을 때 이미 끝난 답변을 새로 온 것처럼 읽지 않게 해요.
 */
export const useAnswerAnnouncement = ({ turns }: UseAnswerAnnouncementParams) => {
  const [announcement, setAnnouncement] = useState("");
  const hasWaitedRef = useRef(false);

  const liveTurn = turns.find(({ live }) => live !== null);
  const status = liveTurn?.answer?.status;
  const isPending =
    liveTurn !== undefined && (status === undefined || status === "STREAMING");
  const progressText = isPending
    ? getAnswerProgressText({
        isAccepted: status !== undefined,
        stage: liveTurn.live?.stage ?? null,
      })
    : null;
  const resultText = (status && RESULT_TEXT[status]) ?? "";

  useEffect(() => {
    if (isPending) {
      hasWaitedRef.current = true;
      // 지난 답변과 같은 문구로 끝나도 바뀐 글로 읽히도록 비워 둬요
      setAnnouncement("");
      return;
    }
    if (!hasWaitedRef.current) return;

    hasWaitedRef.current = false;
    setAnnouncement(resultText);
  }, [isPending, resultText]);

  useEffect(() => {
    if (progressText === null) return;

    const timer = setTimeout(() => setAnnouncement(progressText), PROGRESS_SETTLE_MS);

    return () => clearTimeout(timer);
  }, [progressText]);

  return { announcement };
};
