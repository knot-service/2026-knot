import { describe, expect, it } from "vitest";

import { isComposingKey } from "./isComposingKey";

describe("isComposingKey", () => {
  it.each([
    ["Chrome에서 글자를 확정하는 키", { isComposing: true, keyCode: 229 }, true],
    ["Safari에서 글자를 확정하는 키", { isComposing: false, keyCode: 229 }, true],
    ["조립이 끝난 뒤의 Enter", { isComposing: false, keyCode: 13 }, false],
    ["조립이 끝난 뒤의 Esc", { isComposing: false, keyCode: 27 }, false],
  ])("%s를 가려낸다", (_, event, expected) => {
    expect(isComposingKey(event)).toBe(expected);
  });
});
