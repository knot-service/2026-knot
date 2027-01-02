import type { RecordingFileContentType } from "@/shared/types/recordingFileUpload";

/** 올릴 수 있는 녹음 파일의 최대 크기(500MB, STT-R57). 서버의 상한과 같아요 */
export const MAX_RECORDING_FILE_BYTES = 500 * 1024 * 1024;

/**
 * 올릴 수 있는 확장자와 서버에 보낼 Content-Type(STT-R57).
 *
 * 같은 파일도 브라우저와 OS마다 `file.type`이 달라(`audio/x-m4a`, `video/webm`, 빈 값 등) 확장자로 정해요.
 */
export const RECORDING_FILE_CONTENT_TYPE = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
  webm: "audio/webm",
} as const satisfies Record<string, RecordingFileContentType>;

/** 파일 고르기 창이 보여 줄 형식. `<input accept>`에 넘겨요 */
export const RECORDING_FILE_ACCEPT = Object.keys(RECORDING_FILE_CONTENT_TYPE)
  .map((extension) => `.${extension}`)
  .join(",");
