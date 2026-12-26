import styled from "@emotion/styled";
import { Fragment, memo } from "react";

import type { ChatInline } from "../types/chatMarkdown";
import { parseChatInlines } from "../utils/parseChatInlines";

interface ChatInlinesProps {
  /** 꾸밈을 아직 나누지 않은 글 */
  text: string;
}

const renderInline = (inline: ChatInline, key: number) => {
  switch (inline.type) {
    case "text":
      return <Fragment key={key}>{inline.value}</Fragment>;
    case "lineBreak":
      return <br key={key} />;
    case "code":
      return <Code key={key}>{inline.value}</Code>;
    case "bold":
      return <Bold key={key}>{inline.children.map(renderInline)}</Bold>;
    case "italic":
      return <em key={key}>{inline.children.map(renderInline)}</em>;
    case "link":
      return (
        <Link key={key} href={inline.href} target="_blank" rel="noopener noreferrer">
          {inline.children.map(renderInline)}
        </Link>
      );
  }
};

/**
 * 한 문단의 글을 꾸밈까지 나눠 그려요.
 *
 * 답변을 받는 동안에는 글이 도착할 때마다 답변 전체가 다시 그려져요. 이미 다 온 문단은 글이 그대로라
 * `memo`가 다시 나누고 그리는 일을 건너뛰어, 긴 답변도 마지막 문단만 바뀌어요.
 */
function ChatInlines({ text }: ChatInlinesProps) {
  // 글 조각은 순서가 바뀌지 않고 뒤에만 이어져 위치를 key로 써요
  return <>{parseChatInlines(text).map(renderInline)}</>;
}

export default memo(ChatInlines);

const Bold = styled.strong`
  font-weight: 600;
`;

const Code = styled.code`
  padding: 0.125rem 0.375rem; /* 2px 6px */
  border-radius: 0.25rem; /* 4px */
  background-color: ${({ theme }) => theme.neutral[100]};
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.875em;
`;

const Link = styled.a`
  color: ${({ theme }) => theme.sub.accent[700]};
  text-decoration: underline;
  text-underline-offset: 0.1875rem; /* 3px */

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.sub.accent[500]};
    outline-offset: 2px;
  }
`;
