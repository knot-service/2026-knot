import { SearchStreamAcceptedDto, SearchStreamDeltaDto, SearchStreamProgressDto } from "@api/dto/search";
import { useSearchAnswerStore } from "@store/searchAnswerStore";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { subscribeByFrame } from "./subscribeByFrame";

const ANSWER_MESSAGE_ID = 2;

/** 접수된 답변을 만들고, 글 조각을 보내는 함수를 돌려줘요 */
const startAnswer = () => {
  const store = useSearchAnswerStore.getState();
  const controller = store.start({ question: "질문", conversationId: 10 });
  if (!controller) throw new Error("질문을 시작하지 못했어요");
  store.applyEvent(controller, {
    event: "accepted",
    data: new SearchStreamAcceptedDto({
      conversationId: 10,
      questionMessageId: 1,
      answerMessageId: ANSWER_MESSAGE_ID,
    }),
  });

  return {
    store,
    controller,
    sendText: (text: string) =>
      store.applyEvent(controller, {
        event: "delta",
        data: new SearchStreamDeltaDto({ answerMessageId: ANSWER_MESSAGE_ID, text }),
      }),
  };
};

describe("subscribeByFrame", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    useSearchAnswerStore.getState().abort();
  });

  it("한 프레임에 도착한 글 조각은 모아서 한 번만 알린다", () => {
    const { sendText } = startAnswer();
    const read: string[] = [];
    const unsubscribe = subscribeByFrame(({ text }) => read.push(text));

    sendText("한 ");
    sendText("프레임");
    expect(read).toEqual([]);

    vi.advanceTimersToNextFrame();
    expect(read).toEqual(["한 프레임"]);

    sendText("에");
    vi.advanceTimersToNextFrame();
    expect(read).toEqual(["한 프레임", "한 프레임에"]);
    unsubscribe();
  });

  it("단계가 바뀌거나 답변이 끝나면 밀린 글과 함께 바로 알리고, 다음 프레임에 또 알리지 않는다", () => {
    const { store, controller, sendText } = startAnswer();
    const listener = vi.fn();
    const unsubscribe = subscribeByFrame(listener);

    store.applyEvent(controller, {
      event: "progress",
      data: new SearchStreamProgressDto({ stage: "GENERATING" }),
    });
    expect(listener).toHaveBeenCalledTimes(1);

    sendText("마지막 글");
    store.settle(controller, "COMPLETED");
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener.mock.lastCall?.[0]).toMatchObject({ status: "COMPLETED", text: "마지막 글" });

    vi.advanceTimersToNextFrame();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it("구독을 끊으면 밀린 글도 알리지 않는다", () => {
    const { sendText } = startAnswer();
    const listener = vi.fn();
    const unsubscribe = subscribeByFrame(listener);

    sendText("글");
    unsubscribe();
    vi.advanceTimersToNextFrame();

    expect(listener).not.toHaveBeenCalled();
  });
});
