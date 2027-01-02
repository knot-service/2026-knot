import { completeRecordingFileUploadApi } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/fileUploads/[uploadId]/complete";
import { recordingKeys } from "@api/queryKey/recording";
import { useMutation, useQueryClient } from "@tanstack/react-query";

/**
 * 저장소에 올린 녹음 파일을 서버에 확인받아 녹음을 만드는 뮤테이션 훅.
 *
 * 성공하면 그 워크스페이스의 녹음 기록에 새 행이 생겨 목록을 다시 받아요.
 */
const useCompleteRecordingFileUploadMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: completeRecordingFileUploadApi,
    onSuccess: (_, { workspaceId }) => {
      void queryClient.invalidateQueries({
        queryKey: recordingKeys.list(workspaceId),
      });
      void queryClient.invalidateQueries({
        queryKey: recordingKeys.current(workspaceId),
      });
    },
  });
};

export default useCompleteRecordingFileUploadMutation;
