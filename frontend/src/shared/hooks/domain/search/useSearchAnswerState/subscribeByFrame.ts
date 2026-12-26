import { useSearchAnswerStore } from "@store/searchAnswerStore";

type AnswerListener = Parameters<typeof useSearchAnswerStore.subscribe>[0];

/**
 * 답변 저장소를 구독하되, 글만 이어진 변화는 화면을 그리는 주기(프레임)마다 한 번만 알려요.
 *
 * 글 조각은 한 프레임에도 여러 번 와요. 그때마다 그리면 눈에 보이지도 않는 화면을 그리느라 스크롤과 입력이 밀려요.
 * 접수, 단계, 근거, 끝처럼 글 말고 다른 것이 바뀌면 미루지 않고 바로 알려요. 저장소는 늘 최신이라,
 * 바로 알릴 때 밀린 글도 함께 그려져 마지막 글자가 빠지지 않아요.
 *
 * @param listener - 바뀌었을 때 부를 함수
 * @returns 구독을 끊는 함수
 */
export const subscribeByFrame = (listener: AnswerListener) => {
  let frameId: number | null = null;

  const cancelFrame = () => {
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
  };

  const unsubscribe = useSearchAnswerStore.subscribe((state, previous) => {
    const isOnlyTextChanged =
      state.text !== previous.text && state.status === previous.status;

    if (!isOnlyTextChanged) {
      cancelFrame();
      listener(state, previous);
      return;
    }

    frameId ??= requestAnimationFrame(() => {
      frameId = null;
      listener(useSearchAnswerStore.getState(), previous);
    });
  });

  return () => {
    cancelFrame();
    unsubscribe();
  };
};
