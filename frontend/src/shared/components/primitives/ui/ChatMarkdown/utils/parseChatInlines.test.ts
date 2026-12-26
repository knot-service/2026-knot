import { describe, expect, it } from "vitest";

import { parseChatInlines } from "./parseChatInlines";

const text = (value: string) => ({ type: "text", value });

describe("parseChatInlines", () => {
  it("굵게, 기울임, 코드를 나눈다", () => {
    expect(parseChatInlines("**굵게** *기울임* `코드`")).toEqual([
      { type: "bold", children: [text("굵게")] },
      text(" "),
      { type: "italic", children: [text("기울임")] },
      text(" "),
      { type: "code", value: "코드" },
    ]);
  });

  it.each([
    ["**영어 준비 부담:**은 크다", "영어 준비 부담:", "은 크다"],
    ["**Spring(스프링)**으로 정했다", "Spring(스프링)", "으로 정했다"],
    ['**"배포일"**을 정했다', '"배포일"', "을 정했다"],
  ])("문장 부호로 끝나는 굵은 글에 조사가 붙어도 기호를 남기지 않는다: %s", (source, bold, rest) => {
    expect(parseChatInlines(source)).toEqual([
      { type: "bold", children: [text(bold)] },
      text(rest),
    ]);
  });

  it("굵은 기울임과 굵은 글 안의 코드를 겹쳐 읽는다", () => {
    expect(parseChatInlines("***함께***")).toEqual([
      { type: "bold", children: [{ type: "italic", children: [text("함께")] }] },
    ]);
    expect(parseChatInlines("**`main` 배포**")).toEqual([
      { type: "bold", children: [{ type: "code", value: "main" }, text(" 배포")] },
    ]);
  });

  it.each(["snake_case_name", "3 * 4 * 5", "3*4*5", "**닫지 않은 글", "`닫지 않은 코드", "** 빈칸 **"])(
    "짝이 맞지 않거나 낱말 안에 든 기호는 글자 그대로 둔다: %s",
    (source) => {
      expect(parseChatInlines(source)).toEqual([text(source)]);
    },
  );

  it("역슬래시로 막은 기호는 꾸밈으로 읽지 않는다", () => {
    expect(parseChatInlines("\\*그대로\\*")).toEqual([text("*그대로*")]);
  });

  it("줄바꿈을 유지한다", () => {
    expect(parseChatInlines("첫 줄\n둘째 줄")).toEqual([
      text("첫 줄"),
      { type: "lineBreak" },
      text("둘째 줄"),
    ]);
  });

  it("링크와 글 속 주소를 링크로 바꾸고, 주소 뒤 조사와 마침표는 글로 둔다", () => {
    expect(parseChatInlines("[회의록](https://knot.team/a) 참고")).toEqual([
      { type: "link", href: "https://knot.team/a", children: [text("회의록")] },
      text(" 참고"),
    ]);
    expect(parseChatInlines("https://knot.team/a에서 봐요")).toEqual([
      { type: "link", href: "https://knot.team/a", children: [text("https://knot.team/a")] },
      text("에서 봐요"),
    ]);
    expect(parseChatInlines("https://knot.team/a.")).toEqual([
      { type: "link", href: "https://knot.team/a", children: [text("https://knot.team/a")] },
      text("."),
    ]);
  });

  it.each(["javascript:alert`1`", "JaVaScRiPt:alert`1`", "data:text/html,x", "/relative"])(
    "안전하지 않은 주소(%s)는 링크로 만들지 않고 글만 남긴다",
    (url) => {
      expect(parseChatInlines(`[눌러 보세요](${url})`)).toEqual([text("눌러 보세요")]);
    },
  );

  it("HTML은 해석하지 않고 글자로 둔다", () => {
    const source = '<img src=x onerror="alert(1)">';

    expect(parseChatInlines(source)).toEqual([text(source)]);
  });

  it("기호만 길게 이어져도 멈추지 않고 끝난다", () => {
    expect(() => parseChatInlines("*_".repeat(5_000))).not.toThrow();
    expect(() => parseChatInlines("[".repeat(10_000))).not.toThrow();
  });
});
