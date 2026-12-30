import {
  PostRecordingFileUploadResponseDto,
  type PostRecordingFileUploadRequestDto,
  type PostRecordingFileUploadResponseRaw,
} from "@api/dto/recording";
import { httpClient } from "@api/httpClient";
import axios from "axios";

export const RECORDING_FILE_UPLOADS_API_PATH = (workspaceId: number) =>
  `/api/v1/workspaces/${workspaceId}/recordings/file-uploads`;

interface StartRecordingFileUploadApiParams {
  workspaceId: number;
  body: PostRecordingFileUploadRequestDto;
}

/**
 * @description 녹음 파일 업로드를 시작하고 파일을 올릴 Presigned PUT URL을 받습니다. 같은 `requestId`면 같은 업로드의 URL을 새로 받아요
 * @param params - 워크스페이스 ID와 요청 ID, 올릴 파일의 Content-Type과 크기
 * @returns 업로드 ID, PUT할 URL, 만료 시각
 * @example
 * const { uploadId, uploadUrl } = await startRecordingFileUploadApi({ workspaceId: 1, body });
 */
export const startRecordingFileUploadApi = async ({
  workspaceId,
  body,
}: StartRecordingFileUploadApiParams) => {
  const response = await httpClient<PostRecordingFileUploadResponseRaw>({
    method: "post",
    url: RECORDING_FILE_UPLOADS_API_PATH(workspaceId),
    data: body,
  });

  return new PostRecordingFileUploadResponseDto(response.data);
};

interface PutRecordingFileApiParams {
  uploadUrl: string;
  file: Blob;
  /** 업로드를 시작할 때 보낸 값과 같아야 해요 */
  contentType: string;
  /** 취소하면 전송을 멈춰요 */
  signal: AbortSignal;
  /** 올린 비율(0~1)이 바뀔 때마다 불러요 */
  onProgress: (ratio: number) => void;
}

/**
 * @description 발급받은 Presigned URL로 녹음 파일을 객체 저장소에 직접 올립니다
 * @param params - 업로드 URL, 올릴 파일과 Content-Type, 취소 신호, 진행 콜백
 * @returns 없음
 * @example
 * await putRecordingFileApi({ uploadUrl, file, contentType: "audio/mpeg", signal, onProgress });
 */
export const putRecordingFileApi = async ({
  uploadUrl,
  file,
  contentType,
  signal,
  onProgress,
}: PutRecordingFileApiParams) => {
  // 저장소는 우리 API가 아니라 httpClient의 인증 쿠키와 CSRF 헤더를 실으면 서명과 CORS가 깨져요
  await axios.put(uploadUrl, file, {
    headers: { "Content-Type": contentType },
    signal,
    onUploadProgress: ({ progress }) => onProgress(progress ?? 0),
  });
};
