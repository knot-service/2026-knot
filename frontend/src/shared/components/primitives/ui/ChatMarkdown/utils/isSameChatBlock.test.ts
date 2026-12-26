import { describe, expect, it } from "vitest";

import { isSameChatBlock } from "./isSameChatBlock";
import { parseChatBlocks } from "./parseChatBlocks";

const parseBlock = (content: string) => parseChatBlocks(content)[0];

describe("isSameChatBlock", () => {
  it.each(["## 제목", "문단", "- 항목\n  - 하위 항목", "2. 둘째", "> 인용", "```\n코드\n```", "---"])(
    "%j를 다시 나눠도 같은 블록으로 본다",
    (content) => {
      expect(isSameChatBlock(parseBlock(content), parseBlock(content))).toBe(true);
    },
  );

  it.each([
    ["## 제목", "### 제목"],
    ["## 제목", "## 제목이"],
    ["문단", "문단이"],
    ["문단", "- 문단"],
    ["- 항목", "- 항목\n- 새 항목"],
    ["- 항목\n  - 하위", "- 항목\n  - 하위가"],
    ["- 항목", "1. 항목"],
    ["1. 항목", "2. 항목"],
    ["> 인용", "> 인용이"],
    ["```\n코드\n```", "```\n코드가\n```"],
  ])("%j와 %j는 다른 블록으로 본다", (previous, next) => {
    expect(isSameChatBlock(parseBlock(previous), parseBlock(next))).toBe(false);
  });
});
