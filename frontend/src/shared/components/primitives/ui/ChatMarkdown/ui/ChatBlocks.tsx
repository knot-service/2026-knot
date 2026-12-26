import { css, type Theme } from "@emotion/react";
import styled from "@emotion/styled";

import type { ChatBlock, ChatHeadingLevel } from "../types/chatMarkdown";
import ChatInlines from "./ChatInlines";

interface ChatBlocksProps {
  blocks: ChatBlock[];
}

// 답변은 화면 제목(h2) 아래의 내용이라 h3부터 붙여요
const HEADING_TAG = {
  1: "h3",
  2: "h4",
  3: "h5",
} as const satisfies Record<ChatHeadingLevel, string>;

// 문서 본문(20px, 18px)보다 한 단계 작아요. 말풍선 사이에서 제목이 질문보다 커 보이지 않게 해요
const HEADING_TEXT = {
  1: "heading04",
  2: "label01",
  3: "label01",
} as const satisfies Record<ChatHeadingLevel, keyof Theme["text"]>;

/**
 * 답변의 블록을 차례로 그려요. 목록 항목과 인용 안의 블록도 같은 규칙으로 그려요.
 */
export default function ChatBlocks({ blocks }: ChatBlocksProps) {
  // 받는 동안 블록은 뒤에만 이어지고 순서가 바뀌지 않아 위치를 key로 써요
  return (
    <>
      {blocks.map((block, index) => {
        switch (block.type) {
          case "heading":
            return (
              <Heading key={index} as={HEADING_TAG[block.level]} $level={block.level}>
                <ChatInlines text={block.text} />
              </Heading>
            );
          case "paragraph":
            return (
              <Paragraph key={index}>
                <ChatInlines text={block.text} />
              </Paragraph>
            );
          case "codeBlock":
            return (
              // 긴 줄은 줄바꿈하지 않고 상자 안에서 옆으로 스크롤해요. 키보드로도 스크롤하도록 포커스를 받아요
              <CodeBlock key={index} tabIndex={0}>
                <code>{block.code}</code>
              </CodeBlock>
            );
          case "quote":
            return (
              <Quote key={index}>
                <ChatBlocks blocks={block.blocks} />
              </Quote>
            );
          case "divider":
            return <Divider key={index} />;
          case "list": {
            const items = block.items.map((item, itemIndex) => (
              <li key={itemIndex}>
                <ItemContent>
                  <ChatBlocks blocks={item} />
                </ItemContent>
              </li>
            ));

            return block.isOrdered ? (
              <OrderedList key={index} start={block.start}>
                {items}
              </OrderedList>
            ) : (
              <BulletList key={index}>{items}</BulletList>
            );
          }
        }
      })}
    </>
  );
}

const Heading = styled.h3<{ $level: ChatHeadingLevel }>`
  ${({ theme, $level }) => theme.text[HEADING_TEXT[$level]]};
  color: ${({ theme }) => theme.neutral[900]};

  /* 앞 내용과 떨어지고 뒤 내용에 붙어 보이게, 블록 사이 간격 12px에 8px을 더해요 */
  * + & {
    margin-top: 0.5rem; /* 8px */
  }
`;

const Paragraph = styled.p`
  ${({ theme }) => theme.text.body01};
  color: ${({ theme }) => theme.neutral[900]};
`;

const listStyle = css`
  display: flex;
  flex-direction: column;
  gap: 0.375rem; /* 6px */
  padding-left: 1.5rem; /* 24px, 두 자리 번호까지 들어가는 자리 */
`;

const BulletList = styled.ul`
  ${listStyle};
  list-style: disc;

  & > li::marker {
    color: ${({ theme }) => theme.neutral[500]};
  }
`;

const OrderedList = styled.ol`
  ${listStyle};
  list-style: decimal;

  & > li::marker {
    color: ${({ theme }) => theme.neutral[600]};
  }
`;

/** 항목 안의 문단과 하위 목록 사이 간격 */
const ItemContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.375rem; /* 6px */
`;

const Quote = styled.blockquote`
  display: flex;
  flex-direction: column;
  gap: 0.5rem; /* 8px */
  margin: 0;
  padding-left: 0.875rem; /* 14px */
  border-left: 3px solid ${({ theme }) => theme.neutral[300]};
`;

const CodeBlock = styled.pre`
  margin: 0;
  padding: 0.875rem 1rem; /* 14px 16px */
  overflow-x: auto;
  border-radius: 0.75rem; /* 12px */
  background-color: ${({ theme }) => theme.neutral[100]};
  color: ${({ theme }) => theme.neutral[900]};
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.875rem; /* 14px */
  line-height: 1.5;
  overflow-wrap: normal;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.sub.accent[500]};
    outline-offset: 2px;
  }
`;

const Divider = styled.hr`
  width: 100%;
  height: 1px;
  margin: 0;
  border: 0;
  background-color: ${({ theme }) => theme.neutral[200]};
`;
