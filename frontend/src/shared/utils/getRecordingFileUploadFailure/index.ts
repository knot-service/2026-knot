import { HTTP_ERROR_TYPE, isHttpError } from "@api/httpClient/error";
import axios from "axios";

import type {
  RecordingFileFailReason,
  RecordingFileRejectReason,
} from "@/shared/types/recordingFileUpload";

/** 다시 시도할 때 이어 갈 곳 */
export type RecordingFileRetryFrom =
  /** 새 업로드로 처음부터. 서버가 앞 업로드를 닫았어요 */
  | "newUpload"
  /** 같은 업로드의 URL을 새로 받아 파일부터 */
  | "file"
  /** 실패한 그 단계부터 */
  | "sameStep";

type RecordingFileUploadFailure =
  | { rejectReason: RecordingFileRejectReason }
  | {
      rejectReason: null;
      failReason: RecordingFileFailReason;
      retryFrom: RecordingFileRetryFrom;
    };

const REJECT_REASON_BY_CODE: Record<string, RecordingFileRejectReason> = {
  UNSUPPORTED_AUDIO_FORMAT: "unsupportedFormat",
  AUDIO_FILE_TOO_LARGE: "tooLarge",
  AUDIO_FILE_TOO_LONG: "tooLong",
  AUDIO_FILE_UNREADABLE: "unreadable",
};

const RETRY_FROM_BY_CODE: Record<string, RecordingFileRetryFrom> = {
  RECORDING_FILE_UPLOAD_CLOSED: "newUpload",
  RECORDING_FILE_UPLOAD_REQUEST_CONFLICT: "newUpload",
  AUDIO_UPLOAD_NOT_COMPLETED: "file",
};

/**
 * @description 녹음 파일 업로드의 실패를 안내할 이유와 다시 시도할 곳으로 바꿔요
 * @param error - 업로드 시작, 저장소 PUT, 완료 확인에서 난 오류
 * @returns 다시 해도 올릴 수 없으면 `rejectReason`, 다시 시도할 만하면 `failReason`과 `retryFrom`
 * @example
 * getRecordingFileUploadFailure(error); // { rejectReason: null, failReason: "network", retryFrom: "sameStep" }
 *
 * 저장소 PUT은 httpClient를 거치지 않아 axios 오류 그대로 와요. 응답이 없으면 연결이 끊긴 것으로 봐요.
 */
export const getRecordingFileUploadFailure = (
  error: unknown,
): RecordingFileUploadFailure => {
  if (!isHttpError(error)) {
    const isNetworkError = axios.isAxiosError(error) && !error.response;

    return {
      rejectReason: null,
      failReason: isNetworkError ? "network" : "unknown",
      retryFrom: "sameStep",
    };
  }

  const { type, code = "" } = error;

  if (code in REJECT_REASON_BY_CODE) {
    return { rejectReason: REJECT_REASON_BY_CODE[code] };
  }
  if (type === HTTP_ERROR_TYPE.unauthorized) {
    return { rejectReason: "loginRequired" };
  }
  if (type === HTTP_ERROR_TYPE.forbidden || type === HTTP_ERROR_TYPE.notFound) {
    return { rejectReason: "accessDenied" };
  }

  const isRecording = code === "ACTIVE_RECORDING_ALREADY_EXISTS";
  const isNetworkError = type === HTTP_ERROR_TYPE.network;

  return {
    rejectReason: null,
    failReason: isRecording
      ? "recordingInProgress"
      : isNetworkError
        ? "network"
        : "unknown",
    retryFrom: RETRY_FROM_BY_CODE[code] ?? "sameStep",
  };
};
