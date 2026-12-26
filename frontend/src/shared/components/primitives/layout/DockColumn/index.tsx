import { MEDIA_QUERY } from "@constants/breakpoint";
import styled from "@emotion/styled";

/** 화면(본문 영역) 바닥에서 독 아래끝까지의 거리 */
export const DOCK_BOTTOM = "1.75rem"; /* 28px */

/**
 * 접힌 독의 높이. 펼친 독은 입력이 여러 줄이면 이보다 늘어나지만,
 * 독이 없는 화면이 맞출 기준은 독의 기본 높이라 이 값을 써요.
 */
export const DOCK_HEIGHT = "3.75rem"; /* 60px */

/** 펼친 독에 한 줄만 적었을 때의 높이. 여러 줄을 적으면 이보다 자라요 */
export const DOCK_EXPANDED_HEIGHT_REM = 4; /* 64px */

/** 여러 줄을 적은 독이 한 줄일 때보다 더 자란 높이를 담는 CSS 변수. 레이아웃이 재서 본문 영역에 넣어요 */
export const DOCK_GROWTH_PROPERTY = "--dock-growth";

/** 독이 자란 높이. 독에 가려지면 안 되는 자리가 이만큼 더 비켜요. 레이아웃 밖에서는 0이에요 */
export const DOCK_GROWTH = `var(${DOCK_GROWTH_PROPERTY}, 0px)`;

/** 독과 그 위 토스트 사이 간격 */
export const DOCK_TOAST_GAP = "1rem"; /* 16px */

/**
 * 하단 독의 폭·위치를 정하는 열. 감싼 영역의 가운데에 양옆 여백을 두고 최대 폭까지만 늘어나요.
 *
 * 독과 같은 폭·위치에 놓여야 하는 탐색 대화 열도 이 열을 써요.
 * 양옆 여백은 태블릿 24px, 모바일 16px로 줄여요(RESP-R8).
 */
export default styled.div`
  width: min(47.5rem, 100% - 5rem); /* 760px, 양옆 40px */
  margin: 0 auto;

  ${MEDIA_QUERY.belowDesktop} {
    width: min(47.5rem, 100% - 3rem); /* 760px, 양옆 24px */
  }

  ${MEDIA_QUERY.mobile} {
    width: calc(100% - 2rem); /* 양옆 16px */
  }
`;
