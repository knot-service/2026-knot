import {
  PatchRecordingTitleResponseDto,
  type PatchRecordingTitleRequestDto,
  type PatchRecordingTitleResponseRaw,
} from "@api/dto/recordingDocument";
import { RECORDING_API_PATH } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/[recordingId]";
import { httpClient } from "@api/httpClient";

export const RECORDING_TITLE_API_PATH = (
  workspaceId: number,
  recordingId: number,
) => `${RECORDING_API_PATH(workspaceId, recordingId)}/title`;

interface RenameRecordingApiParams {
  workspaceId: number;
  recordingId: number;
  body: PatchRecordingTitleRequestDto;
}

/**
 * @description 녹음 제목을 고칩니다. 실패는 `400` 쓸 수 없는 제목 · `401` 미인증 · `403` 워크스페이스 멤버 아님 · `404` 녹음 없음으로 구분해요
 * @param params - 워크스페이스 ID·녹음 ID·요청 본문
 * @returns 서버가 공백을 정리해 저장한 제목
 * @example
 * const { title } = await renameRecordingApi({ workspaceId: 1, recordingId: 101, body });
 */
export const renameRecordingApi = async ({
  workspaceId,
  recordingId,
  body,
}: RenameRecordingApiParams) => {
  const response = await httpClient<PatchRecordingTitleResponseRaw>({
    method: "patch",
    url: RECORDING_TITLE_API_PATH(workspaceId, recordingId),
    data: body,
  });

  return new PatchRecordingTitleResponseDto(response.data);
};
