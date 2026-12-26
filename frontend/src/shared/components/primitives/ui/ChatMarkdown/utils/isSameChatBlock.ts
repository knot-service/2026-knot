import type { ChatBlock } from "../types/chatMarkdown";

/**
 * 두 블록이 같은 모양으로 그려지는지 알려 줘요.
 *
 * 글이 올 때마다 답변을 처음부터 다시 나눠 내용이 같은 블록도 새 객체가 돼요. 참조 대신 내용을 비교해 그대로인 블록을 가려요.
 *
 * @example
 * isSameChatBlock({ type: "paragraph", text: "글" }, { type: "paragraph", text: "글" }); // true
 */
export const isSameChatBlock = (previous: ChatBlock, next: ChatBlock): boolean => {
  if (previous.type === "heading" && next.type === "heading") {
    return previous.level === next.level && previous.text === next.text;
  }
  if (previous.type === "paragraph" && next.type === "paragraph") {
    return previous.text === next.text;
  }
  if (previous.type === "codeBlock" && next.type === "codeBlock") {
    return previous.code === next.code;
  }
  if (previous.type === "quote" && next.type === "quote") {
    return isSameChatBlocks(previous.blocks, next.blocks);
  }
  if (previous.type === "list" && next.type === "list") {
    return (
      previous.isOrdered === next.isOrdered &&
      previous.start === next.start &&
      previous.items.length === next.items.length &&
      previous.items.every((item, index) => isSameChatBlocks(item, next.items[index]))
    );
  }

  return previous.type === next.type;
};

const isSameChatBlocks = (previous: ChatBlock[], next: ChatBlock[]) =>
  previous.length === next.length &&
  previous.every((block, index) => isSameChatBlock(block, next[index]));
