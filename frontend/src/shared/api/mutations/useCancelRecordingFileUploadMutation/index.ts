import { cancelRecordingFileUploadApi } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/fileUploads/[uploadId]";
import { useMutation } from "@tanstack/react-query";

/**
 * 완료를 확인하기 전의 녹음 파일 업로드를 취소하는 뮤테이션 훅.
 *
 * 취소한 업로드는 녹음 기록에 없던 것이라 무효화할 쿼리는 없어요.
 */
const useCancelRecordingFileUploadMutation = () => {
  return useMutation({ mutationFn: cancelRecordingFileUploadApi });
};

export default useCancelRecordingFileUploadMutation;
