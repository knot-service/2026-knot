import {
  PatchDocumentTitleRequestDto,
  type GetDocumentResponseDto,
  type PatchDocumentTitleRequestInput,
} from "@api/dto/document";
import { renameDocumentApi } from "@api/fetch/api/v1/workspaces/[workspaceId]/documents/[documentId]/title";
import { documentKeys } from "@api/queryKey/document";
import { searchKeys } from "@api/queryKey/search";
import { useMutation, useQueryClient } from "@tanstack/react-query";

interface RenameDocumentMutationVariables extends PatchDocumentTitleRequestInput {
  workspaceId: number;
  documentId: number;
}

/**
 * 문서 제목을 고치는 뮤테이션 훅.
 *
 * 저장하면 열려 있는 문서의 제목을 바로 바꾸고, 그 제목을 보여 주는 문서 목록(홈 · 문서 탭 · 녹음 문서)과 탐색 근거를 다시 받아요.
 * 문서 목록은 지금 화면에 없어도 바로 받아요. 돌아갔을 때 옛 제목이 잠깐 보이지 않게 하려는 것이에요.
 */
const useRenameDocumentMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      workspaceId,
      documentId,
      title,
    }: RenameDocumentMutationVariables) =>
      renameDocumentApi({
        workspaceId,
        documentId,
        body: new PatchDocumentTitleRequestDto({ title }),
      }),
    onSuccess: async ({ title }, { workspaceId, documentId }) => {
      const detailKey = documentKeys.detail({ workspaceId, documentId });

      // 저장 전에 시작한 조회가 늦게 끝나 옛 제목으로 덮지 않게 먼저 멈춰요
      await queryClient.cancelQueries({ queryKey: detailKey, exact: true });
      queryClient.setQueryData<GetDocumentResponseDto>(detailKey, (old) =>
        old === undefined ? old : { ...old, title },
      );

      void queryClient.invalidateQueries({ queryKey: detailKey, exact: true });
      void queryClient.invalidateQueries({ queryKey: searchKeys.all });
      // 녹음으로 거른 목록(`list`)은 키 뒤에 조건이 붙어, 워크스페이스까지만 적어 모두 잡아요
      for (const queryKey of [
        [...documentKeys.all, "list", workspaceId],
        documentKeys.recordingList({ workspaceId }),
        documentKeys.recentList({ workspaceId }),
        documentKeys.pendingList({ workspaceId }),
      ]) {
        void queryClient.invalidateQueries({ queryKey, refetchType: "all" });
      }
    },
  });
};

export default useRenameDocumentMutation;
