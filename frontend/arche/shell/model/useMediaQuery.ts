import { useSyncExternalStore } from "react";

/** 화면 조건이 맞는지예요. 창 크기가 바뀌면 다시 그려요 */
export default function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);

      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
  );
}

/** shell의 크기 구분이에요. knot와 같은 기준(768, 1024)을 써요 */
export const SHELL_QUERY = {
  compact: "(max-width: 767.98px)",
  medium: "(max-width: 1199.98px)",
} as const;
