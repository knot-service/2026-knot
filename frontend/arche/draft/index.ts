import type { RequestHandler } from "msw";
import type { ReactNode } from "react";

/**
 * 시안 하나예요. knot 소스 옆에 `*.draft.tsx`로 두고, 실제 컴포넌트를 그대로 그려요.
 *
 * 시안은 그림이 아니라 코드라, 컴포넌트가 바뀌면 시안도 함께 바뀌어요.
 * 상태마다 msw 응답과 동작을 따로 줘서 한 화면에 여러 상태를 나란히 놓아요.
 */
export interface Draft {
  id: string;
  title: string;
  /** 시안이 놓인 파일이에요. frontend 기준 경로로 적어요 */
  sourcePath: string;
  /** 이 시안이 지키는 요구사항이에요. 테스트 이름의 ID와 같아요 */
  requirements: { id: string; summary: string }[];
  /** 상태 프레임의 크기예요. 메뉴나 창이 잘리지 않을 만큼 잡아요 */
  frame: { width: number; height: number };
  /** 모든 상태를 감싸는 자리예요. 라우터나 Provider처럼 컴포넌트가 기대는 것을 둬요 */
  wrap?: (children: ReactNode) => ReactNode;
  render: () => ReactNode;
  states: DraftState[];
  /** 상태를 이어 한 사람이 겪는 흐름으로 보여요 */
  journey?: {
    scenarioId: string;
    title: string;
    steps: { stateId: string; caption: string }[];
  };
}

export interface DraftState {
  id: string;
  name: string;
  description: string;
  /** 기본 응답보다 먼저 맞춰 볼 응답이에요 */
  handlers?: RequestHandler[];
  /** 그리기 전에 저장소 같은 전역 상태를 맞춰요 */
  setup?: () => void;
  /** 그린 뒤 사람이 하듯 눌러 상태를 만들어요 */
  act?: (root: HTMLElement) => Promise<void>;
}

/** 시안을 만들어요. 타입만 맞춰 주고 값은 그대로 돌려줘요 */
export const defineDraft = (draft: Draft) => draft;

const ACT_TIMEOUT_MS = 3000;

/** 버튼 이름이에요. 아이콘만 있는 버튼은 안쪽 요소의 aria-label에서 읽어요 */
const readAccessibleName = (element: Element) =>
  (
    element.getAttribute("aria-label") ??
    element.querySelector("[aria-label]")?.getAttribute("aria-label") ??
    element.textContent ??
    ""
  ).trim();

/**
 * 이름이 같은 버튼이 나타날 때까지 기다렸다가 눌러요.
 * 메뉴와 창은 `body`에 그려지므로 문서 전체에서 찾아요.
 */
export const clickButton = async (name: string) => {
  const startedAt = performance.now();

  while (performance.now() - startedAt < ACT_TIMEOUT_MS) {
    const button = [...document.querySelectorAll("button")].find(
      (element) => readAccessibleName(element) === name,
    );

    if (button) {
      button.click();
      await new Promise((resolve) => requestAnimationFrame(resolve));

      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 30));
  }

  throw new Error(`「${name}」 버튼을 ${ACT_TIMEOUT_MS}ms 안에 찾지 못했어요`);
};
