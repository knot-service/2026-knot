import type { Draft } from "@arche/draft";
import { ThemeProvider } from "@emotion/react";
import { GlobalStyle, theme } from "@provider/themeProvider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

interface FrameRootProps {
  draft: Draft;
}

/**
 * knot 앱과 같은 순서로 Provider를 둘러 시안을 그려요.
 * 상태마다 frame이 따로라 QueryClient도 따로예요. 캐시가 다른 상태로 새지 않아요.
 */
export default function FrameRoot({ draft }: FrameRootProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // 오류 상태가 재시도 없이 바로 보이도록 retry를 꺼요. 스토리북과 같은 설정이에요
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      }),
  );

  const content = draft.render();

  return (
    <ThemeProvider theme={theme}>
      <GlobalStyle />
      <QueryClientProvider client={queryClient}>
        {draft.wrap ? draft.wrap(content) : content}
      </QueryClientProvider>
    </ThemeProvider>
  );
}
