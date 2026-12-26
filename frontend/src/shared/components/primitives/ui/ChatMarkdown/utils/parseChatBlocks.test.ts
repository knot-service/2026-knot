import { describe, expect, it } from "vitest";

import { parseChatBlocks } from "./parseChatBlocks";

const paragraph = (text: string) => ({ type: "paragraph", text });

const bulletList = (...items: unknown[][]) => ({
  type: "list",
  isOrdered: false,
  start: 1,
  items,
});

const orderedList = (start: number, ...items: unknown[][]) => ({
  type: "list",
  isOrdered: true,
  start,
  items,
});

describe("parseChatBlocks", () => {
  it("빈 줄로 문단을 나누고 문단 안의 줄바꿈은 유지한다", () => {
    expect(parseChatBlocks("첫 문단\n이어진 줄\n\n둘째 문단")).toEqual([
      paragraph("첫 문단\n이어진 줄"),
      paragraph("둘째 문단"),
    ]);
  });

  it("제목은 세 단계로 줄여 읽는다", () => {
    expect(parseChatBlocks("# 하나\n## 둘\n##### 다섯")).toEqual([
      { type: "heading", level: 1, text: "하나" },
      { type: "heading", level: 2, text: "둘" },
      { type: "heading", level: 3, text: "다섯" },
    ]);
  });

  it("문단에 바로 이어진 목록도 목록으로 읽는다", () => {
    expect(parseChatBlocks("이유예요.\n- **영어 준비 부담:** 발표\n- 일정")).toEqual([
      paragraph("이유예요."),
      bulletList([paragraph("**영어 준비 부담:** 발표")], [paragraph("일정")]),
    ]);
  });

  it.each([2, 3, 4])("%i칸 들여 쓴 하위 목록을 항목 안에 넣는다", (size) => {
    const indent = " ".repeat(size);

    expect(parseChatBlocks(`1. 결정\n${indent}- 담당\n${indent}- 날짜\n2. 할 일`)).toEqual([
      orderedList(
        1,
        [paragraph("결정"), bulletList([paragraph("담당")], [paragraph("날짜")])],
        [paragraph("할 일")],
      ),
    ]);
  });

  it("항목 사이의 빈 줄과 항목 아래 들여 쓴 문단에도 번호가 끊기지 않는다", () => {
    expect(parseChatBlocks("1. 첫째\n\n   설명\n\n2. 둘째\n\n끝")).toEqual([
      orderedList(1, [paragraph("첫째"), paragraph("설명")], [paragraph("둘째")]),
      paragraph("끝"),
    ]);
  });

  it("중간에 끊긴 순서 목록은 적힌 번호부터 이어 그린다", () => {
    expect(parseChatBlocks("1. 첫째\n- 덧붙임\n2. 둘째")).toEqual([
      orderedList(1, [paragraph("첫째")]),
      bulletList([paragraph("덧붙임")]),
      orderedList(2, [paragraph("둘째")]),
    ]);
  });

  it("코드 블록 안의 기호는 읽지 않고, 닫는 줄이 없으면 끝까지 코드로 읽는다", () => {
    expect(parseChatBlocks("```ts\n# 제목 아님\n- 목록 아님\n```\n끝")).toEqual([
      { type: "codeBlock", code: "# 제목 아님\n- 목록 아님" },
      paragraph("끝"),
    ]);
    expect(parseChatBlocks("```\n받는 중")).toEqual([
      { type: "codeBlock", code: "받는 중" },
    ]);
  });

  it("인용과 구분선을 읽는다", () => {
    expect(parseChatBlocks("> 회의에서 나온 말\n\n---\n\n끝")).toEqual([
      { type: "quote", blocks: [paragraph("회의에서 나온 말")] },
      { type: "divider" },
      paragraph("끝"),
    ]);
  });

  it("인용 기호만 길게 이어져도 멈추지 않고 끝난다", () => {
    expect(() => parseChatBlocks(">".repeat(20_000))).not.toThrow();
    expect(() => parseChatBlocks("- ".repeat(20_000) + "끝")).not.toThrow();
  });
});
