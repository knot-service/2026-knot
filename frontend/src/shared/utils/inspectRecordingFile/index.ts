import { MAX_RECORDING_DURATION_MS } from "@constants/recording";
import {
  MAX_RECORDING_FILE_BYTES,
  RECORDING_FILE_CONTENT_TYPE,
} from "@constants/recordingFile";
import { readAudioDuration } from "@utils/readAudioDuration";

import type {
  RecordingFileContentType,
  RecordingFileRejectReason,
} from "@/shared/types/recordingFileUpload";

const MS_PER_SECOND = 1000;

type RecordingFileInspection =
  | { contentType: RecordingFileContentType; rejectReason: null }
  | { contentType: null; rejectReason: RecordingFileRejectReason };

const reject = (
  rejectReason: RecordingFileRejectReason,
): RecordingFileInspection => ({ contentType: null, rejectReason });

const findContentType = (fileName: string) => {
  const [, extension] = /\.([^.]+)$/.exec(fileName.toLowerCase()) ?? [];

  return Object.entries(RECORDING_FILE_CONTENT_TYPE).find(
    ([supported]) => supported === extension,
  )?.[1];
};

/**
 * @description 고른 파일을 올리기 전에 형식, 크기, 길이를 확인해요(STT-R58)
 * @param file - 기기에서 고른 파일
 * @returns 올릴 수 있으면 서버에 보낼 `contentType`, 아니면 `rejectReason`
 * @example
 * await inspectRecordingFile(file); // { contentType: "audio/mpeg", rejectReason: null }
 *
 * 브라우저마다 읽을 수 있는 형식이 달라, 길이를 읽지 못한 파일은 막지 않고 서버의 확인에 맡겨요.
 */
export const inspectRecordingFile = async (
  file: File,
): Promise<RecordingFileInspection> => {
  const contentType = findContentType(file.name);

  if (contentType === undefined) return reject("unsupportedFormat");
  if (file.size === 0) return reject("unreadable");
  if (file.size > MAX_RECORDING_FILE_BYTES) return reject("tooLarge");

  const durationMs = await readAudioDuration(file);
  // 인코더가 끝에 붙이는 여백 때문에 2시간짜리도 조금 길게 읽혀, 서버처럼 1초 미만은 버리고 견줘요
  if (
    durationMs !== null &&
    durationMs >= MAX_RECORDING_DURATION_MS + MS_PER_SECOND
  ) {
    return reject("tooLong");
  }

  return { contentType, rejectReason: null };
};
