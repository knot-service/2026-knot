import { describe, expect, it } from "vitest";

import {
  getFrameUrl,
  isTypingTarget,
  unwrapMessage,
  wrapMessage,
  type ShellToFrameMessage,
} from "@arche/protocol";

describe("protocol", () => {
  it("감싼 메시지를 그대로 꺼내요", () => {
    const message: ShellToFrameMessage = { type: "pickMode", isEnabled: true };

    expect(unwrapMessage(wrapMessage(message))).toEqual(message);
  });

  it.each([
    null,
    "text",
    { type: "pickMode" },
    { channel: "other", message: {} },
  ])("arche 메시지가 아니면 null이에요 (%j)", (data) => {
    expect(unwrapMessage(data)).toBeNull();
  });

  it("frame 주소의 값을 인코딩해요", () => {
    expect(getFrameUrl("log out", "a&b")).toBe(
      "/frame.html?draft=log%20out&state=a%26b",
    );
  });

  it("입력 중인 칸에서는 단축키를 받지 않아요", () => {
    expect(isTypingTarget(document.createElement("input"))).toBe(true);
    expect(isTypingTarget(document.createElement("div"))).toBe(false);
  });
});
