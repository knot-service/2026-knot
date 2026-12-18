import { describe, expect, it } from "vitest";

import { FRAME_GAP, layoutFrames } from "@arche/shell/model/layout";
import { splitSourcePath } from "@arche/shell/model/sourcePath";
import { findViewport } from "@arche/shell/model/viewports";

describe("layoutFrames", () => {
  it("상태를 열 수만큼 왼쪽 위부터 채워요", () => {
    const viewport = findViewport("desktop");
    const { boxes, size } = layoutFrames(3, viewport);

    expect(boxes.map(({ x, y }) => [x, y])).toEqual([
      [0, 0],
      [viewport.width + FRAME_GAP, 0],
      [0, viewport.height + FRAME_GAP],
    ]);
    expect(size).toEqual({
      width: viewport.width * 2 + FRAME_GAP,
      height: viewport.height * 2 + FRAME_GAP,
    });
  });

  it("상태가 열 수보다 적으면 그만큼만 넓어요", () => {
    const viewport = findViewport("mobile");

    expect(layoutFrames(1, viewport).size.width).toBe(viewport.width);
  });
});

describe("splitSourcePath", () => {
  it("끝의 폴더와 파일을 따로 떼요", () => {
    expect(splitSourcePath("src/a/b/ProfileMenu.tsx")).toEqual({
      directory: "src/a/",
      tail: "b/ProfileMenu.tsx",
    });
  });

  it("짧은 경로는 그대로 끝부분이에요", () => {
    expect(splitSourcePath("a.tsx")).toEqual({ directory: "", tail: "a.tsx" });
  });
});
