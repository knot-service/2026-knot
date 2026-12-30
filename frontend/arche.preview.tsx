import { ThemeProvider } from "@emotion/react";
import { handlers as knotHandlers } from "@api/mock/handlers";
import { GlobalStyle, theme } from "@provider/themeProvider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ArchePreview } from "@vlmbuyd/arche";
import { useState } from "react";

/**
 * arche 시안을 앱 진입점과 같은 테마, 전역 스타일, 쿼리 Provider로 감싸요.
 * 상태마다 화면이 따로 떠서 QueryClient도 따로예요. 캐시가 다른 상태로 새지 않아요.
 * 오류 상태가 재시도 없이 바로 보이도록 스토리북처럼 retry를 꺼요.
 */
export const Wrapper: ArchePreview["Wrapper"] = ({ children }) => {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      }),
  );

  return (
    <ThemeProvider theme={theme}>
      <GlobalStyle />
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  );
};

/** vitest, 스토리북과 같은 기본 응답(항상 로그인된 상태)이에요. 시안 상태의 응답이 먼저예요 */
export const handlers = knotHandlers;

/** 검사 카드가 화면 값을 knot 테마 이름으로 거꾸로 찾아요 */
export const tokens: ArchePreview["tokens"] = {
  colors: { neutral: theme.neutral, sub: theme.sub, brand: theme.brand },
  shadows: {
    shadow01: theme.shadow01,
    shadow02: theme.shadow02,
    shadow03: theme.shadow03,
  },
};
