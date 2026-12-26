import { describe, expect, it } from "vitest";

import type { ChatBlock, ChatInline } from "../types/chatMarkdown";
import { parseChatBlocks } from "./parseChatBlocks";
import { parseChatInlines } from "./parseChatInlines";
import { stabilizeStreamingMarkdown } from "./stabilizeStreamingMarkdown";

const inlineText = (inlines: ChatInline[]): string =>
  inlines
    .map((inline) => {
      if (inline.type === "lineBreak") return "\n";
      if ("children" in inline) return inlineText(inline.children);
      // 코드는 기호가 내용이라 기호가 새어 나왔는지 볼 때 빼요
      return inline.type === "code" ? "" : inline.value;
    })
    .join("");

const visibleText = (blocks: ChatBlock[]): string =>
  blocks
    .map((block) => {
      if (block.type === "heading" || block.type === "paragraph") {
        return inlineText(parseChatInlines(block.text));
      }
      if (block.type === "list") return block.items.map(visibleText).join("\n");
      if (block.type === "quote") return visibleText(block.blocks);
      return "";
    })
    .join("\n");

describe("stabilizeStreamingMarkdown", () => {
  it.each([
    ["- **영어 준비", "- **영어 준비**"],
    ["- **영어 준비 부담:*", "- **영어 준비 부담:**"],
    ["앞 글 **", "앞 글 "],
    ["앞 글 *기울", "앞 글 *기울*"],
    ["`mai", "`mai`"],
    ["앞 글 `", "앞 글 "],
    ["[회의록](https://kno", "회의록"],
    ["[회의", "회의"],
  ])("덜 온 꾸밈 %j를 %j로 다듬는다", (source, expected) => {
    expect(stabilizeStreamingMarkdown(source)).toBe(expected);
  });

  it.each(["-", "2.", "##", "**", "`", "``", ">"])(
    "글이 아직 없는 기호 %j만 있는 줄은 숨긴다",
    (marker) => {
      expect(stabilizeStreamingMarkdown(`정리했어요.\n${marker}`)).toBe("정리했어요.");
    },
  );

  it("코드 블록은 코드가 올 때까지 숨기고, 받는 중인 닫는 기호는 코드에 넣지 않는다", () => {
    expect(stabilizeStreamingMarkdown("예시예요.\n```ts")).toBe("예시예요.");
    expect(stabilizeStreamingMarkdown("```ts\nconst a = 1;\n``")).toBe("```ts\nconst a = 1;");
    expect(stabilizeStreamingMarkdown("```ts\nconst a = b * c")).toBe("```ts\nconst a = b * c");
  });

  it("코드 블록을 닫는 줄이 다 온 순간에도 닫는 기호를 코드로 읽지 않는다", () => {
    const answer = "```ts\nconst a = 1;\n```\n끝";

    for (let length = answer.indexOf(";") + 1; length <= answer.length; length += 1) {
      const [block] = parseChatBlocks(stabilizeStreamingMarkdown(answer.slice(0, length)));

      expect(block, `${length}글자까지 받았을 때`).toMatchObject({
        type: "codeBlock",
        code: expect.stringMatching(/^const a = 1;\n?$/),
      });
    }
  });

  it.each(["다 온 **굵은 글**과 `코드`예요.", "3 * 4 = 12", "*기울임* 뒤 글"])(
    "짝이 맞는 글 %j는 바꾸지 않는다",
    (source) => {
      expect(stabilizeStreamingMarkdown(source)).toBe(source);
    },
  );

  it("한 글자씩 받아도 Markdown 기호가 글자로 보이는 순간이 없다", () => {
    const answer = [
      "### 창업팀 결정",
      "- **영어 준비 부담:**은 *크다*고 봤어요.",
      "  - `main`에 [배포](https://knot.team/deploy)해요.",
      "",
      "1. **배포일:** 금요일",
      "2. 담당은 유월",
      "",
      "```ts",
      "const a = 1;",
      "```",
      "끝났어요.",
    ].join("\n");

    for (let length = 1; length <= answer.length; length += 1) {
      const text = visibleText(
        parseChatBlocks(stabilizeStreamingMarkdown(answer.slice(0, length))),
      );

      expect(text, `${length}글자까지 받았을 때`).not.toMatch(/[*`#[\]]/);
    }
  });
});
