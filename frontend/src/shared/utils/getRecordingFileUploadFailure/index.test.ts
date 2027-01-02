import { createHttpError, HTTP_ERROR_TYPE } from "@api/httpClient/error";
import { AxiosError, type AxiosResponse } from "axios";
import { describe, expect, it } from "vitest";

import { getRecordingFileUploadFailure } from ".";

describe("getRecordingFileUploadFailure", () => {
  it.each([
    ["UNSUPPORTED_AUDIO_FORMAT", "unsupportedFormat"],
    ["AUDIO_FILE_TOO_LARGE", "tooLarge"],
    ["AUDIO_FILE_TOO_LONG", "tooLong"],
    ["AUDIO_FILE_UNREADABLE", "unreadable"],
  ])("[STT-R58] 서버가 %s로 거절하면 이유는 %s이다", (code, rejectReason) => {
    const error = createHttpError({ type: HTTP_ERROR_TYPE.badRequest, code });

    expect(getRecordingFileUploadFailure(error)).toEqual({ rejectReason });
  });

  it.each([
    [HTTP_ERROR_TYPE.unauthorized, "loginRequired"],
    [HTTP_ERROR_TYPE.forbidden, "accessDenied"],
    [HTTP_ERROR_TYPE.notFound, "accessDenied"],
  ])("%s 실패는 다시 시도할 수 없고 이유는 %s이다", (type, rejectReason) => {
    expect(getRecordingFileUploadFailure(createHttpError({ type }))).toEqual({
      rejectReason,
    });
  });

  it.each([
    {
      code: "RECORDING_FILE_UPLOAD_CLOSED",
      failReason: "unknown",
      retryFrom: "newUpload",
    },
    {
      code: "RECORDING_FILE_UPLOAD_REQUEST_CONFLICT",
      failReason: "unknown",
      retryFrom: "newUpload",
    },
    {
      code: "AUDIO_UPLOAD_NOT_COMPLETED",
      failReason: "unknown",
      retryFrom: "file",
    },
    {
      code: "ACTIVE_RECORDING_ALREADY_EXISTS",
      failReason: "recordingInProgress",
      retryFrom: "sameStep",
    },
  ])(
    "[STT-R59] 서버가 $code로 답하면 $retryFrom부터 다시 시도한다",
    ({ code, failReason, retryFrom }) => {
      const error = createHttpError({ type: HTTP_ERROR_TYPE.conflict, code });

      expect(getRecordingFileUploadFailure(error)).toEqual({
        rejectReason: null,
        failReason,
        retryFrom,
      });
    },
  );

  it.each([
    {
      name: "API 연결 끊김",
      error: createHttpError({ type: HTTP_ERROR_TYPE.network }),
      failReason: "network",
    },
    {
      name: "API 서버 오류",
      error: createHttpError({ type: HTTP_ERROR_TYPE.serverError }),
      failReason: "unknown",
    },
    {
      name: "저장소 연결 끊김",
      error: new AxiosError("Network Error"),
      failReason: "network",
    },
    {
      name: "저장소의 거절 응답",
      error: new AxiosError("403", undefined, undefined, undefined, {
        status: 403,
      } as AxiosResponse),
      failReason: "unknown",
    },
    { name: "모르는 오류", error: new Error("?"), failReason: "unknown" },
  ])(
    "[STT-R59] $name은 $failReason 실패로 그 단계부터 다시 시도한다",
    ({ error, failReason }) => {
      expect(getRecordingFileUploadFailure(error)).toEqual({
        rejectReason: null,
        failReason,
        retryFrom: "sameStep",
      });
    },
  );
});
