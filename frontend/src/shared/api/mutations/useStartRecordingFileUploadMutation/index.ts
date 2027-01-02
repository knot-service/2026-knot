import {
  PostRecordingFileUploadRequestDto,
  type PostRecordingFileUploadRequestInput,
} from "@api/dto/recording";
import { startRecordingFileUploadApi } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/fileUploads";
import { useMutation } from "@tanstack/react-query";

interface StartRecordingFileUploadMutationVariables extends PostRecordingFileUploadRequestInput {
  workspaceId: number;
}

/**
 * 녹음 파일 업로드를 시작하고 저장소에 올릴 URL을 받는 뮤테이션 훅.
 *
 * 같은 `requestId`로 다시 부르면 같은 업로드의 URL을 새로 받아요. 아직 녹음이 없어 무효화할 쿼리는 없어요.
 */
const useStartRecordingFileUploadMutation = () => {
  return useMutation({
    mutationFn: ({
      workspaceId,
      ...input
    }: StartRecordingFileUploadMutationVariables) =>
      startRecordingFileUploadApi({
        workspaceId,
        body: new PostRecordingFileUploadRequestDto(input),
      }),
  });
};

export default useStartRecordingFileUploadMutation;
