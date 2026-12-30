import { readAudioDuration } from "@utils/readAudioDuration";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { inspectRecordingFile } from ".";

vi.mock("@utils/readAudioDuration", () => ({ readAudioDuration: vi.fn() }));

const MAX_BYTES = 500 * 1024 * 1024;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

interface CreateFileParams {
  name?: string;
  size?: number;
  type?: string;
}

/** 큰 파일은 실제로 만들지 않고 크기만 바꿔요 */
const createFile = ({
  name = "회의.mp3",
  size = 1,
  type = "",
}: CreateFileParams = {}) =>
  Object.defineProperty(new File(["a"], name, { type }), "size", {
    value: size,
  });

describe("inspectRecordingFile", () => {
  beforeEach(() => {
    vi.mocked(readAudioDuration).mockResolvedValue(60_000);
  });

  it.each([
    ["mp3", "audio/mpeg"],
    ["m4a", "audio/mp4"],
    ["aac", "audio/aac"],
    ["wav", "audio/wav"],
    ["ogg", "audio/ogg"],
    ["flac", "audio/flac"],
    ["webm", "audio/webm"],
  ])("[STT-R57] %s 파일은 %s로 올린다", async (extension, contentType) => {
    const file = createFile({ name: `주간 회의.1차.${extension}` });

    await expect(inspectRecordingFile(file)).resolves.toEqual({
      contentType,
      rejectReason: null,
    });
  });

  it("[STT-R57] 확장자가 대문자이거나 브라우저가 알려 준 형식이 달라도 확장자로 정한다", async () => {
    const file = createFile({ name: "REC.M4A", type: "audio/x-m4a" });

    await expect(inspectRecordingFile(file)).resolves.toMatchObject({
      contentType: "audio/mp4",
    });
  });

  it.each(["회의.mp4", "회의.pdf", "mp3", "회의", "constructor"])(
    "[STT-R58] %s는 받지 않는 형식이다",
    async (name) => {
      await expect(
        inspectRecordingFile(createFile({ name })),
      ).resolves.toMatchObject({ rejectReason: "unsupportedFormat" });
    },
  );

  it.each([
    { size: 0, rejectReason: "unreadable" },
    { size: MAX_BYTES, rejectReason: null },
    { size: MAX_BYTES + 1, rejectReason: "tooLarge" },
  ])(
    "[STT-R57] 크기가 $size byte면 거절 이유는 $rejectReason이다",
    async ({ size, rejectReason }) => {
      await expect(
        inspectRecordingFile(createFile({ size })),
      ).resolves.toMatchObject({ rejectReason });
    },
  );

  it.each([
    { durationMs: TWO_HOURS_MS + 999, rejectReason: null },
    { durationMs: TWO_HOURS_MS + 1000, rejectReason: "tooLong" },
    { durationMs: null, rejectReason: null },
  ])(
    "[STT-R57] 길이가 $durationMs ms면 거절 이유는 $rejectReason이다",
    async ({ durationMs, rejectReason }) => {
      vi.mocked(readAudioDuration).mockResolvedValue(durationMs);

      await expect(inspectRecordingFile(createFile())).resolves.toMatchObject({
        rejectReason,
      });
    },
  );
});
