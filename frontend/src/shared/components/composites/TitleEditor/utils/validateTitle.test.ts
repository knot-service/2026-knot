import { describe, expect, it } from "vitest";

import { normalizeTitle, validateTitle } from "./validateTitle";

describe("제목", () => {
  it("앞뒤 공백을 빼고 줄바꿈과 이어진 공백을 한 칸으로 바꾼다", () => {
    expect(normalizeTitle("  주간\n\t회의   정리 ")).toBe("주간 회의 정리");
  });

  it("정리한 뒤 1~100자만 받는다", () => {
    expect(validateTitle("가")).toBeNull();
    expect(validateTitle(` ${"가".repeat(100)} `)).toBeNull();

    for (const invalid of ["", "  \n ", "가".repeat(101), "가\u0000나"]) {
      expect(validateTitle(invalid)).not.toBeNull();
    }
  });
});
