/**
 * 상태 프레임을 그릴 화면 폭이에요. knot의 크기 구분(RESP)과 같은 값이라
 * 프레임 안의 미디어 쿼리가 실제 기기에서처럼 걸려요.
 */
export type ViewportId = "mobile" | "tablet" | "desktop";

export interface Viewport {
  id: ViewportId;
  label: string;
  width: number;
  height: number;
  /** 캔버스에 한 줄로 놓는 프레임 수예요 */
  columns: number;
}

export const VIEWPORTS: Viewport[] = [
  { id: "mobile", label: "모바일", width: 390, height: 680, columns: 3 },
  { id: "tablet", label: "태블릿", width: 834, height: 560, columns: 2 },
  { id: "desktop", label: "데스크톱", width: 1280, height: 560, columns: 2 },
];

export const findViewport = (id: ViewportId) =>
  VIEWPORTS.find((viewport) => viewport.id === id) ?? VIEWPORTS[0];
