import {
  PatchRecordingTitleRequestDto,
  type GetRecordingDocumentResponseDto,
  type PatchRecordingTitleRequestInput,
} from "@api/dto/recordingDocument";
import { renameRecordingApi } from "@api/fetch/api/v1/workspaces/[workspaceId]/recordings/[recordingId]/title";
import { documentKeys } from "@api/queryKey/document";
import { recordingKeys } from "@api/queryKey/recording";
import { recordingDocumentKeys } from "@api/queryKey/recordingDocument";
import { useMutation, useQueryClient } from "@tanstack/react-query";

interface RenameRecordingMutationVariables extends PatchRecordingTitleRequestInput {
  workspaceId: number;
  recordingId: number;
}

/**
 * 녹음 제목을 고치는 뮤테이션 훅.
 *
 * 저장하면 열려 있는 녹음 문서의 제목을 바로 바꾸고, 그 제목을 보여 주는 홈 녹음 목록과 문서 탭 「녹음별」을 다시 받아요.
 * 목록은 지금 화면에 없어도 바로 받아요. 돌아갔을 때 옛 제목이 잠깐 보이지 않게 하려는 것이에요.
 */
const useRenameRecordingMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      workspaceId,
      recordingId,
      title,
    }: RenameRecordingMutationVariables) =>
      renameRecordingApi({
        workspaceId,
        recordingId,
        body: new PatchRecordingTitleRequestDto({ title }),
      }),
    onSuccess: async ({ title }, { workspaceId, recordingId }) => {
      const detailKey = recordingDocumentKeys.detail({
        workspaceId,
        recordingId,
      });

      // 저장 전에 시작한 조회가 늦게 끝나 옛 제목으로 덮지 않게 먼저 멈춰요
      await queryClient.cancelQueries({ queryKey: detailKey });
      queryClient.setQueryData<GetRecordingDocumentResponseDto>(
        detailKey,
        (old) => (old === undefined ? old : { ...old, title }),
      );

      void queryClient.invalidateQueries({ queryKey: detailKey });
      void queryClient.invalidateQueries({
        queryKey: recordingKeys.list(workspaceId),
        refetchType: "all",
      });
      void queryClient.invalidateQueries({
        queryKey: documentKeys.recordingList({ workspaceId }),
        refetchType: "all",
      });
    },
  });
};

export default useRenameRecordingMutation;
