import {
  PostRecordingFileUploadCompleteResponseDto,
  type PostRecordingFileUploadCompleteResponseRaw,
} from "@api/dto/recording";
import { httpClient } from "@api/httpClient";

/** 서버가 저장된 파일의 형식과 길이를 읽느라 최대 45초 걸려, 기본 제한(10초)보다 길게 기다려요 */
const COMPLETE_TIMEOUT_MS = 60_000;

export const RECORDING_FILE_UPLOAD_COMPLETE_API_PATH = (
  workspaceId: number,
  uploadId: number,
) =>
  `/api/v1/workspaces/${workspaceId}/recordings/file-uploads/${uploadId}/complete`;

interface CompleteRecordingFileUploadApiParams {
  workspaceId: number;
  uploadId: number;
}

/**
 * @description 저장소에 올린 녹음 파일을 서버에 확인받고 녹음을 만듭니다. 다시 불러도 처음 만든 녹음을 돌려줘요
 * @param params - 워크스페이스 ID와 업로드 ID
 * @returns 만들어진 녹음의 ID와 완료 시각
 * @example
 * const { recordingId } = await completeRecordingFileUploadApi({ workspaceId: 1, uploadId: 400 });
 */
export const completeRecordingFileUploadApi = async ({
  workspaceId,
  uploadId,
}: CompleteRecordingFileUploadApiParams) => {
  const response = await httpClient<PostRecordingFileUploadCompleteResponseRaw>(
    {
      method: "post",
      url: RECORDING_FILE_UPLOAD_COMPLETE_API_PATH(workspaceId, uploadId),
      timeout: COMPLETE_TIMEOUT_MS,
    },
  );

  return new PostRecordingFileUploadCompleteResponseDto(response.data);
};
