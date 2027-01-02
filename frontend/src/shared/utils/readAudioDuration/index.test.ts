import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readAudioDuration } from ".";

/** jsdom은 소리를 읽지 못해, 읽은 결과를 테스트가 정하는 가짜 Audio를 써요 */
class FakeAudio {
  static readResult: number | "error" | "hang" = 0;

  duration = NaN;
  preload = "";
  onloadedmetadata: (() => void) | null = null;
  onerror: (() => void) | null = null;

  set src(_: string) {
    const { readResult } = FakeAudio;
    if (readResult === "hang") return;

    queueMicrotask(() => {
      if (readResult === "error") {
        this.onerror?.();
        return;
      }
      this.duration = readResult;
      this.onloadedmetadata?.();
    });
  }

  removeAttribute() {}
}

const FILE = new Blob(["소리"]);

describe("readAudioDuration", () => {
  const revokeObjectURL = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("Audio", FakeAudio);
    URL.createObjectURL = () => "blob:audio";
    URL.revokeObjectURL = revokeObjectURL;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    revokeObjectURL.mockClear();
  });

  it("재생 길이를 ms로 돌려주고 만든 주소를 놓는다", async () => {
    FakeAudio.readResult = 12.5;

    await expect(readAudioDuration(FILE)).resolves.toBe(12_500);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:audio");
  });

  it.each([
    { reason: "길이 정보가 없으면", readResult: Infinity },
    { reason: "브라우저가 읽지 못하는 형식이면", readResult: "error" as const },
  ])("$reason null을 돌려준다", async ({ readResult }) => {
    FakeAudio.readResult = readResult;

    await expect(readAudioDuration(FILE)).resolves.toBeNull();
  });

  it("10초 안에 읽지 못하면 null을 돌려준다", async () => {
    vi.useFakeTimers();
    FakeAudio.readResult = "hang";

    const duration = readAudioDuration(FILE);
    await vi.advanceTimersByTimeAsync(10_000);

    await expect(duration).resolves.toBeNull();
  });
});
