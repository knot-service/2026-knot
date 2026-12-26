/** 꾸밈 없는 글 조각 */
export interface ChatTextInline {
  type: "text";
  value: string;
}

/** 문단 안의 줄바꿈 */
export interface ChatLineBreakInline {
  type: "lineBreak";
}

/** `` `코드` `` */
export interface ChatCodeInline {
  type: "code";
  value: string;
}

/** `**굵게**`와 `*기울임*`. 안에 다른 꾸밈이 들어올 수 있어요 */
export interface ChatEmphasisInline {
  type: "bold" | "italic";
  children: ChatInline[];
}

/** 열어도 안전한 주소만 담는 링크. 안전하지 않은 주소는 링크가 아니라 글 조각이 돼요 */
export interface ChatLinkInline {
  type: "link";
  href: string;
  children: ChatInline[];
}

export type ChatInline =
  | ChatTextInline
  | ChatLineBreakInline
  | ChatCodeInline
  | ChatEmphasisInline
  | ChatLinkInline;

/** 채팅에서는 제목을 세 단계까지만 구분해요. `####`부터는 3단계로 그려요 */
export type ChatHeadingLevel = 1 | 2 | 3;

export interface ChatHeadingBlock {
  type: "heading";
  level: ChatHeadingLevel;
  /** 아직 꾸밈을 나누지 않은 글. 그릴 때 나눠야 글이 그대로인 블록을 다시 그리지 않아요 */
  text: string;
}

export interface ChatParagraphBlock {
  type: "paragraph";
  text: string;
}

export interface ChatCodeBlock {
  type: "codeBlock";
  code: string;
}

export interface ChatQuoteBlock {
  type: "quote";
  blocks: ChatBlock[];
}

export interface ChatDividerBlock {
  type: "divider";
}

export interface ChatListBlock {
  type: "list";
  isOrdered: boolean;
  /** 순서 목록의 첫 번호. 중간에 끊겼다 이어진 목록도 적힌 번호부터 그려요 */
  start: number;
  /** 항목마다의 내용. 하위 목록도 이 안의 블록이에요 */
  items: ChatBlock[][];
}

export type ChatBlock =
  | ChatHeadingBlock
  | ChatParagraphBlock
  | ChatCodeBlock
  | ChatQuoteBlock
  | ChatDividerBlock
  | ChatListBlock;
