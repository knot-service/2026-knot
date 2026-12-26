import styled from "@emotion/styled";
import { memo } from "react";

import ChatBlocks from "./ui/ChatBlocks";
import { parseChatBlocks } from "./utils/parseChatBlocks";
import { stabilizeStreamingMarkdown } from "./utils/stabilizeStreamingMarkdown";

interface ChatMarkdownProps {
  /** 그릴 답변의 Markdown */
  content: string;
  /**
   * 글이 아직 도착하는 중인지. 그동안은 짝이 덜 온 기호가 글자로 보였다 사라지지 않게 마지막 줄을 다듬어 그려요.
   * @default false
   */
  isStreaming?: boolean;
}

/**
 * AI 답변의 Markdown을 채팅에 맞는 크기로 그리는 본문.
 *
 * 제목, 문단과 줄바꿈, 목록(하위 목록 포함), 굵게, 기울임, 코드, 인용, 링크를 그려요. 링크는 새 창으로 열어요.
 * HTML 문자열을 만들지 않고 React 요소로만 그리므로, 답변에 HTML이 섞여 와도 실행되지 않고 글자로 보여요.
 *
 * 문서 본문은 정한 문법만 받고 제목이 더 커서 `DocumentBody`로 그려요.
 */
function ChatMarkdown({ content, isStreaming = false }: ChatMarkdownProps) {
  const blocks = parseChatBlocks(
    isStreaming ? stabilizeStreamingMarkdown(content) : content,
  );

  return (
    <Container>
      <ChatBlocks blocks={blocks} />
    </Container>
  );
}

// 대화에 답변이 쌓여도 새로 받는 답변만 다시 읽도록, 글이 그대로인 답변은 건너뛰어요
export default memo(ChatMarkdown);

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem; /* 12px */
  min-width: 0;
  overflow-wrap: anywhere;
`;
