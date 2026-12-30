import { httpClient } from "@api/httpClient";

export const RECORDING_FILE_UPLOAD_API_PATH = (
  workspaceId: number,
  uploadId: number,
) => `/api/v1/workspaces/${workspaceId}/recordings/file-uploads/${uploadId}`;

interface CancelRecordingFileUploadApiParams {
  workspaceId: number;
  uploadId: number;
}

/**
 * @description 완료를 확인하기 전의 녹음 파일 업로드를 취소합니다. 취소한 업로드로는 녹음이 만들어지지 않아요
 * @param params - 워크스페이스 ID와 업로드 ID
 * @returns 없음
 * @example
 * await cancelRecordingFileUploadApi({ workspaceId: 1, uploadId: 400 });
 */
export const cancelRecordingFileUploadApi = async ({
  workspaceId,
  uploadId,
}: CancelRecordingFileUploadApiParams) => {
  await httpClient({
    method: "delete",
    url: RECORDING_FILE_UPLOAD_API_PATH(workspaceId, uploadId),
  });
};
