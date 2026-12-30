/** 서버가 받는 녹음 파일의 Content-Type(STT-R57) */
export type RecordingFileContentType =
  | "audio/mpeg"
  | "audio/mp4"
  | "audio/aac"
  | "audio/wav"
  | "audio/ogg"
  | "audio/flac"
  | "audio/webm";

/**
 * 이 파일로는 다시 시도해도 올릴 수 없는 이유(STT-R58).
 *
 * - `unsupportedFormat`: 받지 않는 형식
 * - `tooLarge`: 500MB 초과
 * - `tooLong`: 2시간 초과
 * - `unreadable`: 비었거나 깨져서 소리를 읽을 수 없음
 * - `accessDenied`: 이 워크스페이스에 올릴 수 없음
 * - `loginRequired`: 로그인이 만료됨
 */
export type RecordingFileRejectReason =
  | "unsupportedFormat"
  | "tooLarge"
  | "tooLong"
  | "unreadable"
  | "accessDenied"
  | "loginRequired";

/**
 * 다시 시도하면 올릴 수 있는 실패의 이유(STT-R59).
 *
 * - `network`: 연결이 끊김
 * - `recordingInProgress`: 내가 녹음 중이라 서버가 받지 않음
 * - `unknown`: 그 밖의 실패
 */
export type RecordingFileFailReason =
  "network" | "recordingInProgress" | "unknown";

/**
 * 녹음 파일 업로드의 상태.
 *
 * - `idle`: 올리는 파일이 없음
 * - `uploading`: 파일을 확인하고 저장소에 올리는 중
 * - `confirming`: 다 올린 파일을 서버가 확인하는 중
 * - `failed`: 실패해 다시 시도를 기다림
 * - `rejected`: 올릴 수 없는 파일이라 이유를 알리는 중
 */
export type RecordingFileUploadStatus =
  "idle" | "uploading" | "confirming" | "failed" | "rejected";
